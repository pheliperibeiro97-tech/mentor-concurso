// Planejamento: ciclo de aprendizado + tarefas/trilhas + próximas revisões.
import { bindActions, toast, header, vazio, confirmar, escolher, imprimir, ligarDropZone, focarItem, iconImprimir, abrirJanelaFluxo, plural, skeletonDoc, md, dicaArquivo, textoComLinks, dicaInfo } from "../ui.js";
import { checkConcluido } from "../componentes.js"; // F73 (A6): o ✓ único do app
import { esc, fmtData, fmtMin, todayISO, daysBetween, addDays, weekdayISO, DIAS_SEMANA, DIAS_SEMANA_CURTO, msgErro } from "../util.js";
import { icone } from "../icones.js";
import { novoPv, pvHTML, pvTexto, pvAcoes, pvIncluidos, pvSalvarEdicao, pvOpcoesHTML, pvValorOpcao } from "../revisao-lote.js";
import { FASES, ORDEM_FASES } from "../ciclo.js";
import { resumoFoco } from "../foco.js";
import { lerArquivoTexto, ligarImportArquivo } from "../pdf.js";

let mostrarConcluidas = false;
let mostrarReplan = false;
let replanItens = null; // sugestões de avulsas em revisão (cópias: editar não mexe no store)
let replanPv = null;
let replanRefino = null; // resposta conferida do «Refinar com IA» das avulsas (uma vez por proposta)
let refinandoAvulsas = false;
let replanIaInfoAberta = false; // «O que a IA recebe?» aberto (sobrevive ao redesenho)
let missSort = "custom";
let tarefasSort = "data"; // redesign C13 (PR 8): ordenação das tarefas DATADAS na visão Tarefas
let missComent = new Set(); // ids de tarefas com o editor de nota aberto
let missComentAberto = new Set(); // ids com a nota EXPANDIDA (por padrão vem recolhida em 2 linhas)
let missEdit = new Set(); // ids de tarefas com o título em edição
let tarefasView = "semana"; // "semana" (grade Seg→Dom) | "soltas" (lista livre)
let addDiaForm = null; // data ISO do dia com o formulário "+ tarefa" aberto
let mostrarRotina = false; // painel de gerenciar a rotina semanal aberto
let focoDiaItem = null; // tarefa com dia recém-movida na ordem do dia (recebe o foco)
let tedFocar = null; // chave do editor de tarefa recém-aberto (recebe o foco no próximo desenho)
let rotinaEdit = null;
let mostrarAtrasadasTodas = false; // cartão das atrasadas: só 3 à vista ou todas // null | "nova" (editor de adicionar aberto) | id do item em edição
let planoPreview = null; // proposta de plano gerada (aguardando aprovação)
let planoDescartados = new Set(); // índices de itens do preview que o usuário desmarcou
let mostrarDiag = false; // formulário de diagnóstico do plano aberto
let diagRasc = null; // rascunho da tela «Ajustar o plano» (nada grava antes de «Salvar e gerar plano»)
let diagFocar = null; // seletor que recebe o foco depois do redesenho (teclado não perde o lugar)
let planoRefino = null; // texto da explicação/refino da IA sobre o plano
let refinandoPlano = false;
let mostrarImport = false; // painel de importar cronograma externo
let importPreview = null; // tarefas estruturadas (aguardando aprovação)
let importDescartados = new Set();
let importando = false;
let importTextoSalvo = ""; // texto colado preservado para "Voltar para editar"
export default function renderPlanejamento(root, app) {
  const { store } = app;
  const st = store.get();
  // Move a tarefa com dia dentro do próprio dia e devolve o foco a ela (teclado e toque).
  const moverNoDia = (id, delta) => {
    const r = store.reordenarNoDia(id, { delta });
    if (!r) return;
    focoDiaItem = id;
    toast(`Tarefa na posição ${r.pos} de ${r.total} entre as tarefas agendadas.`);
    // Sem app.refresh(): o commit já redesenha (microtarefa) e é esse desenho que devolve o foco.
  };
  const plano = store.planoHoje();
  // Vindo do Acompanhamento («Ver nas Tarefas avulsas», no cartão da semana): abre na Lista
  // (antes do desenho: a aba vem de tarefasView).
  if (app.params && app.params.verAvulsas) {
    app.params.verAvulsas = null;
    tarefasView = "soltas";
  }
  // Foco numa tarefa específica (Dossiê): mostra todas e rola até ela.
  let focoMiss = null;
  if (app.params && app.params.focoMissaoId) {
    focoMiss = app.params.focoMissaoId;
    app.params.focoMissaoId = null;
    missSort = "custom";
    // Frente 72: tarefa sem dia mora na Lista; com dia (desta semana ou das próximas) mora na visão Semana, que
    // agora também mostra «Depois desta semana».
    const alvo = st.missoes.find((m) => m.id === focoMiss);
    if (alvo) tarefasView = alvo.data ? "semana" : "soltas";
  }

  const missoes = st.missoes;
  const pendentes = missoes.filter((m) => !m.concluida);
  const opcoesTopico = st.topicos
    .map((t) => `<option value="${t.id}">${esc(nomeTopico(st, t))}</option>`)
    .join("");

  // Próximas revisões agrupadas por data: flashcards + revisões de tópico + revisões de resumo.
  const porData = {};
  const slot = (d) => (porData[d] = porData[d] || { flashcards: 0, topicos: [], resumos: [] });
  for (const f of st.flashcards) slot(f.sm2.dueDate).flashcards++;
  for (const { rev, topico } of [...store.revisoesTopicoVencidas(), ...store.proximasRevisoesTopico(30)]) {
    slot(rev.proxima).topicos.push(topico.nome);
  }
  for (const r of st.resumos) {
    if (r.revisao && r.revisao.proxima) slot(r.revisao.proxima).resumos.push(r.titulo || "resumo");
  }
  // "Proximas" e daqui para a frente E dentro da SEMANA: datas passadas (revisao atrasada)
  // sao assunto da Central de Revisoes, que ja as cobra; e o que vence em 15/30 dias nao e
  // acionavel hoje — sao justamente as faixas que acumulam mais itens (os intervalos do SM-2
  // sao 1/7/15/30) e que dariam a impressao de uma montanha de trabalho. Esta tela e "Sua
  // semana de estudos"; a lista respeita esse recorte. Comparacao de string ISO = cronologica.
  const hojeISO = todayISO();
  const limiteISO = addDays(hojeISO, 7);
  const todasDatas = Object.keys(porData);
  const temAtrasadas = todasDatas.some((d) => d < hojeISO);
  const datasRevisao = todasDatas.filter((d) => d >= hojeISO && d <= limiteISO).sort();

  root.innerHTML = `
    ${header("Planejamento", rotuloSemana(store), cabecalhoAcoesHTML(st, store), { tituloClasse: "plan-h1" })}

    <div class="plano-resumo">
      <span class="plano-resumo-rec">${(() => {
        // Redesign C13 (PR 6): a MESMA resposta do Hoje (src/foco.js). Antes esta faixa mostrava
        // sempre a fase do ciclo e contradizia o foco do Hoje quando havia tarefa ou escolha.
        const f = resumoFoco(store, FASES);
        if (!f) return `Próxima fase sugerida pelo ciclo: <b>${esc(plano.faseInfo.nome)}</b>`;
        if (f.origem === "ciclo") return `Sugestão do ciclo: <b>${esc(f.fase)}</b> em <b>${esc(f.titulo)}</b>`;
        return `Em foco em Hoje: <b>${esc(f.titulo)}</b>${f.fase ? ` · ${esc(f.fase)}` : ""}${f.origem === "escolha" ? " · sua escolha" : ""}`;
      })()}</span>
      <button class="lnk" data-action="ir-hoje">Ir para Hoje →</button>
      <span class="spacer"></span>
      <details class="plano-ciclo-det">
        <summary data-tip-pos="cima-dir" data-tip="Cada fase prepara a próxima. Toque para ver todas.">Ciclo de aprendizado</summary>
        <div class="ciclo-explica">
          ${[...ORDEM_FASES, "Pl"].map((f) => {
            const info = FASES[f];
            return `<div class="ciclo-card ${f === "Pl" ? "ciclo-card-extra" : ""}" style="--cor:${info.cor}">
              <div class="ciclo-card-letra">${info.codigo}</div>
              <div><b>${info.nome}</b><div class="muted small">${info.desc}</div></div>
            </div>`;
          }).join("")}
        </div>
      </details>
    </div>

    ${retaFinalAvisoHTML(store)}
    ${atrasadasHTML(st, store)}
    ${cronogramaCardHTML(st, store, opcoesTopico)}

    <section class="plan-revisoes" aria-labelledby="plan-rev-h">
      <div class="plan-rev-h"><h2 id="plan-rev-h">Próximas revisões</h2>${datasRevisao.length ? `<span class="cnt" aria-label="${plural(datasRevisao.length, "dia com revisão", "dias com revisão")}">${datasRevisao.length}</span>` : ""}${dicaInfo("Flashcards, tópicos e resumos com revisão agendada, agrupados por dia.", { assunto: "Próximas revisões" })}</div>
      ${
        datasRevisao.length
          ? `<ul class="lista-simples">${datasRevisao
              .map((d) => {
                const dif = daysBetween(todayISO(), d);
                const quando = dif === 0 ? "hoje" : dif === 1 ? "amanhã" : `em ${dif} dias`;
                const info = porData[d];
                const partes = [];
                if (info.flashcards) partes.push(`${icone("layers")} ${plural(info.flashcards, "flashcard", "flashcards")}`);
                if (info.topicos.length)
                  partes.push(`${icone("repeat-2")} ${plural(info.topicos.length, "tópico", "tópicos")}${info.topicos.length <= 3 ? ` (${esc(info.topicos.join(", "))})` : ""}`);
                if (info.resumos.length)
                  partes.push(`${icone("file-text")} ${plural(info.resumos.length, "página do Caderno", "páginas do Caderno")}${info.resumos.length <= 3 ? ` (${esc(info.resumos.join(", "))})` : ""}`);
                return `<li class="revprox">
                  <span class="revprox-dia"><b>${quando.charAt(0).toUpperCase() + quando.slice(1)}</b><span class="muted small">${fmtData(d)}</span></span>
                  <span class="revprox-itens">${partes.map((x) => `<span class="chip-sm">${x}</span>`).join("")}</span>
                </li>`;
              })
              .join("")}</ul>`
          : temAtrasadas
            ? `<p class="muted">Nada agendado para os próximos dias. <button class="lnk" data-action="ir-central-atrasadas">Ver na Central de Revisões →</button></p>`
            : `<p class="muted">Nenhuma revisão agendada para os próximos dias.</p>`
      }
    </section>



    

    `;

  // "Adicionar tarefas": carregar texto de um arquivo (PDF/txt) para o campo correspondente.
  // Vale para as duas abas: #extrair-file→#extrair-texto (avulsas) e #import-file→#import-texto (semana).
  const ligarArquivo = (inputId, textareaId, okMsg, contexto) => {
    const el = root.querySelector(inputId);
    if (!el) return;
    ligarDropZone(el);
    ligarImportArquivo(el, {
      getCfg: () => store.get().config,
      contexto,
      onTexto: (texto) => { const ta = root.querySelector(textareaId); if (ta) ta.value = texto; if (texto.trim()) toast(okMsg); },
    });
  };
  ligarArquivo("#import-file", "#import-texto", "Cronograma carregado. Revise e clique em Estruturar.", "um cronograma ou plano de estudos organizado por dias/semanas: extraia as datas/dias, as disciplinas e os assuntos de cada período, preservando a estrutura temporal");

  focarItem(root, focoMiss);
  // Vindo do Acompanhamento (indicador da prova, v0.31): leva ao aviso da reta final.
  if (app.params && app.params.focoReta) {
    app.params.focoReta = null;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const av = root.querySelector(".reta-aviso");
      if (!av) return;
      av.scrollIntoView({ behavior: "smooth", block: "center" });
      av.classList.add("item-foco");
      setTimeout(() => av.classList.remove("item-foco"), 2200);
    }));
  }

  bindActions(root, {
    ...pvAcoes({
      // As sugestões de avulsas moram na Lista; a proposta da semana, na Semana. Cada uma só
      // recebe as ações da revisão quando é ela que está na tela.
      get: () => (mostrarReplan && replanItens && replanPv && tarefasView === "soltas" ? { itens: replanItens, pv: replanPv, ad: adReplan(store) }
        : planoPreview && planoPv && planoPreview.itens.length ? { itens: planoPreview.itens, pv: planoPv, ad: adPlano(store) }
        : importPreview && importPv ? { itens: importPreview, pv: importPv, ad: adCronograma(store) } : null),
      rerender: () => app.refresh(),
      corpo: root,
    }),
    "plano-dia": async (el) => {
      const t = planoPreview && planoPreview.itens[+el.dataset.i];
      if (!t) return;
      pvSalvarEdicao(root, planoPreview.itens, planoPv, adPlano(store));
      const v = await escolher(`Mover “${(t.titulo || "tarefa").slice(0, 60)}” para`, [...store.semanaAtual().map((d) => ({ label: rotuloDia(d), value: d })), { label: "Sem dia", value: "" }]);
      if (v === null || v === undefined) return;
      t.data = v || null;
      app.refresh();
    },
    imprimir: () => imprimir("Planejamento: Mentor Concurso", printPlanejamento(st, plano, datasRevisao, porData)),
    // Atrasadas não aparecem aqui (esta seção é "próximas"). Quando existem, o vazio vira um
    // caminho: abre a Central JÁ no filtro de atrasadas, em vez de deixar o usuário procurar.
    "ir-central-atrasadas": () => app.navigate("revisoes", { status: "atrasada" }),
    "reta-ir": () => app.navigate("hoje", { reta: true }),
    "reta-classificar": () => app.navigate("edital"),
    "reta-inicio": () => app.navigate("config", { aba: "estudo" }),
    "ir-hoje": () => app.navigate("hoje"),
    "edit-coment": (el) => {
      missComent.add(el.getAttribute("data-id"));
      app.refresh();
    },
    "toggle-nota": (el) => {
      const id = el.getAttribute("data-id");
      if (missComentAberto.has(id)) missComentAberto.delete(id);
      else missComentAberto.add(id);
      app.refresh();
    },
    "cancelar-coment": (el) => {
      missComent.delete(el.getAttribute("data-id"));
      app.refresh();
    },
    "salvar-coment": (el) => {
      const id = el.getAttribute("data-id");
      const ta = root.querySelector(`.miss-coment-input[data-id="${id}"]`);
      store.setMissaoComentario(id, ta ? ta.value : "");
      missComent.delete(id);
      toast("Nota salva.");
    },
    // Um editor por vez (v0.28): abrir outro fecha o anterior, também o do «Adicionar tarefa»
    // do dia e o da rotina. Antes um editor esquecido seguia aberto ao voltar à tela.
    "edit-titulo": (el) => {
      missEdit.clear(); addDiaForm = null; rotinaEdit = null;
      missEdit.add(el.getAttribute("data-id"));
      tedFocar = `edit:${el.getAttribute("data-id")}`;
      app.refresh();
    },
    "cancelar-edit": (el) => {
      missEdit.delete(el.getAttribute("data-id"));
      app.refresh();
    },
    "salvar-edit": (el) => {
      const id = el.getAttribute("data-id");
      const v = lerEditor(root, `edit:${id}`);
      if (!v) return;
      if (v.titulo && Number.isNaN(v.estimMin)) return tempoInvalido(root, `edit:${id}`);
      if (v.titulo) soltarFoco();
      if (!v.titulo) { root.querySelector(`.ted[data-ted="edit:${id}"] .ted-titulo`)?.focus(); return toast("O título não pode ficar vazio.", "erro"); }
      store.setMissaoTitulo(id, v.titulo);
      store.setMissaoTopico(id, v.topicoId);
      store.setMissaoCategoria(id, v.categoria);
      store.setMissaoEstim(id, v.estimMin);
      store.setMissaoComentario(id, v.comentario);
      missEdit.delete(id);
      toast("Tarefa atualizada.");
    },
    // Abre as sugestões de avulsas (pode vir do menu «Mentor» na visão Semana: vai para a Lista).
    "toggle-replan": () => {
      mostrarReplan = true;
      tarefasView = "soltas";
      replanItens = store.sugerirPlano().map((x) => ({ titulo: x.titulo, categoria: x.categoria, topicoId: x.topicoId || null }));
      replanPv = null;
      replanRefino = null;
      app.refresh();
    },
    "cancelar-replan": () => {
      mostrarReplan = false;
      replanItens = replanPv = replanRefino = null;
      app.refresh();
    },
    "aplicar-replan": () => {
      if (!replanItens || !replanPv) return;
      pvSalvarEdicao(root, replanItens, replanPv, adReplan(store)); // o que estava sendo editado vale
      let n = 0;
      replanItens.forEach((t, i) => {
        if (replanPv.fora.has(i)) return;
        const titulo = String(t.titulo || "").trim();
        if (!titulo) return;
        store.addMissao({ titulo, categoria: t.categoria, topicoId: t.topicoId, origem: "replan" });
        n++;
      });
      mostrarReplan = false;
      replanItens = replanPv = replanRefino = null;
      toast(n ? `${plural(n, "tarefa adicionada", "tarefas adicionadas")} às avulsas.` : "Nenhuma selecionada.", n ? "ok" : "erro");
    },
    // «Refinar com IA» (v0.30a): a IA só ANOTA a proposta. O que ela sugere tirar ganha a nota com
    // o motivo e continua marcado; o que ela acrescenta entra DESMARCADO, com o selo «IA». Nada é
    // gravado até «Adicionar N tarefas». Uma vez por proposta (os números da lista não mudam).
    "refinar-avulsas": async () => {
      if (!replanItens || !replanItens.length || !replanPv || replanRefino || refinandoAvulsas) return;
      if (!store.iaDisponivel()) return toast("Conecte a IA nas Configurações para refinar.", "erro");
      pvSalvarEdicao(root, replanItens, replanPv, adReplan(store));
      const itens = replanItens, pv = replanPv;
      const foto = itens.map((t) => ({ titulo: t.titulo, categoria: t.categoria, topicoId: t.topicoId }));
      refinandoAvulsas = true;
      app.refresh();
      try {
        const r = await store.refinarAvulsasIA(foto);
        if (replanItens === itens) {
          for (const x of r.tirar) itens[x.i].iaTirar = x.motivo || "sem motivo informado";
          for (const x of r.acrescentar) {
            itens.push({ titulo: x.titulo, categoria: x.categoria, topicoId: x.topicoId, ia: true, iaMotivo: x.motivo });
            pv.fora.add(itens.length - 1);
          }
          replanRefino = r;
        }
      } catch (e) {
        toast(msgErro(e, "Não consegui refinar agora. Verifique a conexão e tente de novo em instantes."), "erro");
      }
      refinandoAvulsas = false;
      app.refresh();
    },
    "toggle-extrair": () => abrirAdicionarTarefas(app, "", { aba: "avulsas" }),
    "del-miss": async (el) => {
      soltarFoco();
      const m = store.get().missoes.find((x) => x.id === el.getAttribute("data-id"));
      const msg = m && m.indicacaoId
        ? "Esta tarefa está vinculada a uma meta de leitura (Lei Seca / Jurisprudência). Remover apaga também a meta na aba correspondente. Continuar?"
        : "Remover esta tarefa?";
      if (await confirmar(msg)) store.removerMissao(el.getAttribute("data-id"));
    },
    mover: (el) => {
      store.moverMissao(el.getAttribute("data-id"), parseInt(el.getAttribute("data-dir"), 10));
    },
    // Reordenar tarefa AVULSA por TOQUE (subir/descer) — mesma operação do arrastar (reordenarMissao).
    // Tarefa de simulado do plano (v0.30d): abre Simulados já filtrado pela prova, quando é uma.
    // Leva os dados da tarefa: prova (se houver), formato e quantidade. Simulados abre já montado.
    "abrir-simulado": (el) => {
      const pid = el.getAttribute("data-prova"), fmt = el.getAttribute("data-fmt") === "ce" ? "ce" : "mc", n = parseInt(el.getAttribute("data-n"), 10) || 0;
      app.navigate("simulados", pid ? { simProva: pid, simFormato: fmt } : { simFormato: fmt, simN: n });
    },
    // Ordem dentro do dia (toque: menu «⋯»). O foco volta para a tarefa movida.
    "dia-ordem": (el) => moverNoDia(el.getAttribute("data-id"), parseInt(el.getAttribute("data-delta"), 10)),
    "miss-sobe": (el) => moverAvulsaOrdem(store, el.getAttribute("data-id"), -1),
    "miss-desce": (el) => moverAvulsaOrdem(store, el.getAttribute("data-id"), 1),
    "toggle-concluidas": () => {
      mostrarConcluidas = !mostrarConcluidas;
      app.refresh();
    },
    // Onda 3: sem diagnóstico, o app ESTIMA (ritmo e nível por disciplina) e monta a semana
    // direto; a grade de 29 campos fica em "corrigir", no aviso que acompanha o plano.
    "pedir-plano": () => {
      tarefasView = "semana";
      if (!store.planoTemDiagnostico()) store.aplicarDiagnosticoEstimado();
      planoPreview = store.gerarPlanoSemana();
      planoDescartados = new Set();
      planoRefino = null;
      mostrarDiag = false;
      app.refresh();
    },
    "ir-folgas": () => {
      toast("Marque a folga no próprio dia (botão folga) ou defina todos os dias em Configurações ▸ Dias de estudo.", "ok", { acaoLabel: "Abrir Configurações", duracao: 7000, onAcao: () => app.navigate("config") });
    },
    "corrigir-diag": () => {
      mostrarDiag = true;
      diagRasc = novoRascunhoDiag(store);
      planoPreview = null;
      app.refresh();
    },
    "adaptar-atrasadas": async () => {
      const n = store.tarefasAtrasadas().length;
      if (!n) return;
      const ok = await confirmar(`Redistribuir ${n === 1 ? "a tarefa atrasada" : `as ${n} tarefas atrasadas`} pelos próximos dias de estudo desta semana, pulando as folgas?`, { perigo: false, ok: "Redistribuir" });
      if (!ok) return;
      const movidas = store.redistribuirAtrasadas();
      toast(`${movidas} ${movidas === 1 ? "tarefa remanejada" : "tarefas remanejadas"} para esta semana.`, "ok");
      app.refresh();
    },
    "cancelar-plano": () => {
      mostrarDiag = false;
      diagRasc = null;
      app.refresh();
    },
    // Tela «Ajustar o plano» (melhoria 4): tempo por escolha rápida ou digitado, nível por
    // disciplina em três botões, «Adiar» como botão de alternar. Tudo num rascunho.
    "diag-tempo": (el) => {
      if (!diagRasc) return;
      diagRasc.disp = parseInt(el.getAttribute("data-min"), 10);
      diagRasc.dispTocado = true;
      diagRasc.dispTxt = "";
      diagRasc.dispErro = "";
      diagRasc.outroMexido = false;
      diagFocar = `[data-action="diag-tempo"][data-min="${diagRasc.disp}"]`;
      app.refresh();
    },
    "diag-nivel": (el) => {
      if (!diagRasc) return;
      const id = el.getAttribute("data-disc"), n = el.getAttribute("data-nivel");
      diagRasc.niveis[id] = n;
      diagRasc.tocados.add(id);
      diagFocar = `[data-action="diag-nivel"][data-disc="${id}"][data-nivel="${n}"]`;
      app.refresh();
    },
    "diag-adiar": (el) => {
      if (!diagRasc) return;
      const id = el.getAttribute("data-disc");
      if (diagRasc.adiadas.has(id)) diagRasc.adiadas.delete(id); else diagRasc.adiadas.add(id);
      diagFocar = `[data-action="diag-adiar"][data-disc="${id}"]`;
      app.refresh();
    },
    "salvar-diag-gerar": () => {
      if (!diagRasc) return;
      const campo = root.querySelector("#diag-tempo-outro");
      // O que está escrito no campo vale (mesmo sem ter saído dele). Se ele foi mexido e ficou
      // vazio, o tempo fica vazio: nada de voltar ao valor antigo e salvá-lo em silêncio.
      if (campo && (diagRasc.outroMexido || campo.value.trim())) lerTempoDiag(campo.value);
      if (diagRasc.dispErro) { diagFocar = "#diag-tempo-outro"; app.refresh(); return; }
      if (!(diagRasc.disp > 0)) { diagRasc.dispErro = "Escolha uma das opções ou digite um tempo válido antes de salvar."; diagFocar = "#diag-tempo-outro"; app.refresh(); return; }
      store.salvarDiagnostico({ disp: diagRasc.disp, dispTocado: diagRasc.dispTocado, niveis: diagRasc.niveis, tocados: [...diagRasc.tocados], adiadas: [...diagRasc.adiadas] });
      mostrarDiag = false;
      diagRasc = null;
      planoPreview = store.gerarPlanoSemana();
      planoDescartados = new Set();
      app.refresh();
    },
    "refazer-diag": () => {
      mostrarDiag = true;
      diagRasc = novoRascunhoDiag(store);
      planoPreview = null;
      app.refresh();
    },
    "refinar-plano": async () => {
      if (!planoPreview) return;
      if (!store.iaDisponivel()) return toast("Conecte a IA nas Configurações para refinar.", "erro");
      const kept = planoPreview.itens.filter((_, i) => !planoDescartados.has(i));
      refinandoPlano = true;
      app.refresh();
      try {
        planoRefino = await store.refinarPlanoIA(kept);
      } catch (e) {
        toast(msgErro(e, "Não consegui refinar o plano agora. Verifique a conexão e tente de novo em instantes."), "erro");
      }
      refinandoPlano = false;
      app.refresh();
    },
    "aplicar-refino": () => {
      if (!planoRefino || !planoPreview) return;
      const marcados = [...root.querySelectorAll(".rf-cb:checked")].map((cb) => planoRefino.ajustes[parseInt(cb.getAttribute("data-i"), 10)]).filter(Boolean);
      if (!marcados.length) return toast("Marque ao menos um ajuste (ou descarte o refino).", "erro");
      const semana = store.semanaAtual();
      const hoje = todayISO();
      const dataDoDia = (dia) => {
        if (dia == null || dia < 0 || dia > 6) return null;
        const d = semana.find((x) => weekdayISO(x) === Number(dia));
        return d && d >= hoje ? d : d ? addDays(d, 7) : null;
      };
      const igual = (a, b) => (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();
      let n = 0;
      for (const a of marcados) {
        if (a.acao === "remover") {
          const antes = planoPreview.itens.length;
          planoPreview.itens = planoPreview.itens.filter((it) => !igual(it.titulo, a.titulo));
          if (planoPreview.itens.length < antes) n++;
        } else if (a.acao === "mover") {
          const it = planoPreview.itens.find((x) => igual(x.titulo, a.titulo));
          if (it) {
            it.data = dataDoDia(a.dia) || it.data;
            n++;
          }
        } else if (a.acao === "adicionar") {
          planoPreview.itens.push({ titulo: (a.titulo || "").trim(), categoria: a.categoria || "Não definida", topicoId: null, data: dataDoDia(a.dia), estimMin: 40 });
          n++;
        }
      }
      // reordena por data (datadas primeiro, na ordem) para o preview ficar coerente
      planoPreview.itens.sort((x, y) => (x.data || "9999").localeCompare(y.data || "9999"));
      planoDescartados = new Set();
      planoRefino = null;
      toast(`${plural(n, "ajuste aplicado", "ajustes aplicados")} ao plano.`);
      app.refresh();
    },
    "abrir-import": () => abrirAdicionarTarefas(app, "", { aba: "semana" }),
    "cancelar-import": () => {
      mostrarImport = false;
      importTextoSalvo = "";
      app.refresh();
    },
    "estruturar-import": async () => {
      const texto = root.querySelector("#import-texto")?.value || "";
      if (!texto.trim()) return toast("Cole o cronograma.", "erro");
      importTextoSalvo = texto; // preserva para "Voltar para editar"
      importando = true;
      app.refresh();
      try {
        importPreview = await store.importarCronograma(texto);
        importDescartados = new Set();
        mostrarImport = false;
      } catch (e) {
        toast(msgErro(e, "Não consegui estruturar o cronograma agora. Verifique a conexão e tente de novo em instantes."), "erro");
      }
      importando = false;
      app.refresh();
    },
    "adaptar-import": async () => {
      const texto = root.querySelector("#import-texto")?.value || "";
      if (!texto.trim()) return toast("Cole o cronograma.", "erro");
      if (!store.iaDisponivel()) return toast("Conecte a IA (Gemini) para adaptar o cronograma.", "erro");
      importTextoSalvo = texto; // preserva para "Voltar para editar"
      importando = true;
      app.refresh();
      try {
        importPreview = await store.adaptarCronograma(texto);
        importDescartados = new Set();
        mostrarImport = false;
      } catch (e) {
        toast(msgErro(e, "Não consegui adaptar o cronograma agora. Verifique a conexão e tente de novo em instantes."), "erro");
      }
      importando = false;
      app.refresh();
    },
    // Volta do preview para o painel, preservando o texto colado para corrigir e reestruturar.
    "voltar-import": () => {
      importPreview = null;
      importDescartados = new Set();
      app.refresh();
      abrirAdicionarTarefas(app, importTextoSalvo, { aba: "semana" });
    },
    "descartar-import": () => {
      importPreview = null;
      importDescartados = new Set();
      importTextoSalvo = "";
      app.refresh();
    },
    "imp-dia": async (el) => {
      const t = importPreview && importPreview[+el.dataset.i];
      if (!t) return;
      pvSalvarEdicao(root, importPreview, importPv, adCronograma(store));
      const v = await escolher(`Mover “${(t.titulo || "tarefa").slice(0, 60)}” para`, [...store.semanaAtual().map((d) => ({ label: rotuloDia(d), value: d })), { label: "Sem dia", value: "" }]);
      if (v === null || v === undefined) return;
      t.data = v || null;
      app.refresh();
    },
    "aceitar-import": () => {
      if (importPv) { pvSalvarEdicao(root, importPreview || [], importPv, adCronograma(store)); importPv.editando = -1; }
      const itens = (importPv ? pvIncluidos(importPreview || [], importPv) : importPreview || []).filter((t) => (t.titulo || "").trim());
      if (!itens.length) return toast("Nenhuma tarefa incluída para lançar.", "erro");
      const n = store.aceitarPlanoSemana(itens);
      importPreview = null;
      importDescartados = new Set();
      importTextoSalvo = "";
      tarefasView = "semana";
      toast(`${plural(n, "tarefa importada", "tarefas importadas")}.`);
    },
    "descartar-plano": () => {
      planoPreview = null;
      planoDescartados = new Set();
      planoRefino = null;
      app.refresh();
    },
    "aceitar-plano": () => {
      if (!planoPreview) return;
      if (planoPv) { pvSalvarEdicao(root, planoPreview.itens, planoPv, adPlano(store)); planoPv.editando = -1; }
      const mantidos = planoPreview.itens.filter((_, i) => !planoDescartados.has(i));
      if (!mantidos.length) return toast("Nenhuma tarefa selecionada.", "erro");
      const n = store.aceitarPlanoSemana(mantidos);
      planoPreview = null;
      planoDescartados = new Set();
      planoRefino = null;
      tarefasView = "semana";
      toast(`${plural(n, "tarefa", "tarefas")} do plano ${n === 1 ? "adicionada" : "adicionadas"} à semana.`);
    },
    "exp-crono-ics": (el) => exportarCronograma(st, "ics", el.getAttribute("data-escopo") || "semana"),
    "exp-crono-csv": (el) => exportarCronograma(st, "csv", el.getAttribute("data-escopo") || "semana"),
    "exp-crono-json": (el) => exportarCronograma(st, "json", el.getAttribute("data-escopo") || "semana"),
    "exp-crono-print": (el) => exportarCronograma(st, "print", el.getAttribute("data-escopo") || "semana"),
    "atrasada-hoje": (el) => {
      store.setMissaoData(el.getAttribute("data-id"), todayISO());
      toast("Tarefa trazida para hoje.");
    },
    "atrasadas-todas": () => { mostrarAtrasadasTodas = !mostrarAtrasadasTodas; app.refresh(); },
    "atrasada-remover": async (el) => {
      if (await confirmar("Remover esta tarefa atrasada?")) store.removerMissao(el.getAttribute("data-id"));
    },
    "ver-soltas": () => {
      tarefasView = "soltas";
      app.refresh();
    },
    // Redesign C13 (PR 8): ordenação das tarefas datadas na visão Tarefas.
    "tarefas-ordem": (el) => { tarefasSort = el.getAttribute("data-ordem") || "data"; app.refresh(); },
    "miss-ordem": (el) => { missSort = el.getAttribute("data-ordem") || "custom"; app.refresh(); },
    // Agendar (F2, aprovado pelo usuário em 30/11): dá um dia a uma tarefa sem data — a mesma
    // gravação do «mover» (store.setMissaoData). Próximos 14 dias, sem as folgas.
    "agendar-miss": async (el) => {
      const id = el.getAttribute("data-id");
      const hojeISO = todayISO();
      const dias = Array.from({ length: 14 }, (_, i) => addDays(hojeISO, i)).filter((d) => !store.diaEhFolga(weekdayISO(d), d));
      const opcoes = dias.map((d, i) => ({ value: d, label: `${i === 0 ? "Hoje" : i === 1 ? "Amanhã" : DIAS_SEMANA[weekdayISO(d)]}`, desc: `${d.slice(8, 10)}/${d.slice(5, 7)}` }));
      const escolhido = await escolher("Em que dia?", opcoes, { lista: true, compacto: true, semBusca: true });
      if (!escolhido) return;
      store.setMissaoData(id, escolhido);
      toast(`Tarefa agendada para ${escolhido.slice(8, 10)}/${escolhido.slice(5, 7)}.`);
      app.refresh();
    },
    "ver-semana": () => {
      tarefasView = "semana";
      app.refresh();
    },
    "toggle-rotina-painel": () => {
      mostrarRotina = !mostrarRotina;
      app.refresh();
    },
    "abrir-add-dia": (el) => {
      missEdit.clear(); rotinaEdit = null;
      addDiaForm = addDiaForm === el.getAttribute("data-data") ? null : el.getAttribute("data-data");
      if (addDiaForm) tedFocar = `dia:${addDiaForm}`;
      app.refresh();
    },
    "cancelar-add-dia": () => {
      addDiaForm = null;
      app.refresh();
    },
    "add-dia": (el) => {
      const data = el.getAttribute("data-data");
      const v = lerEditor(root, `dia:${data}`);
      if (!v || !v.titulo) { root.querySelector(`.ted[data-ted="dia:${data}"] .ted-titulo`)?.focus(); return toast("Escreva a tarefa.", "erro"); }
      if (Number.isNaN(v.estimMin)) return tempoInvalido(root, `dia:${data}`);
      soltarFoco();
      const m = store.addMissao({ titulo: v.titulo, data, origem: "manual", estimMin: v.estimMin, topicoId: v.topicoId, categoria: v.categoria });
      if (m && v.comentario) store.setMissaoComentario(m.id, v.comentario);
      addDiaForm = null;
      toast("Tarefa adicionada ao dia.");
    },
    // Dia da rotina no editor: troca o dia marcado sem redesenhar (o que foi digitado fica).
    "ted-dia": (el) => {
      const ed = el.closest(".ted");
      if (!ed) return;
      ed.querySelectorAll(".ted-dia-btn").forEach((b) => { const on = b === el; b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); });
      const h = ed.querySelector(".ted-dia"); if (h) h.value = el.getAttribute("data-dia");
    },
    "del-dia-miss": async (el) => {
      soltarFoco();
      if (await confirmar("Remover esta tarefa do dia?")) { missEdit.delete(el.getAttribute("data-id")); store.removerMissao(el.getAttribute("data-id")); }
    },
    "toggle-folga": (el) => {
      const dia = el.getAttribute("data-dia");
      store.toggleDiaFolga(dia);
      addDiaForm = null;
      app.refresh();
    },
    // Rotina (v0.28): a lista fica limpa; o editor abre só ao adicionar ou editar um item.
    "rotina-nova": () => { missEdit.clear(); addDiaForm = null; rotinaEdit = "nova"; tedFocar = "rotina:nova"; app.refresh(); },
    "rotina-editar": (el) => { missEdit.clear(); addDiaForm = null; rotinaEdit = el.getAttribute("data-id"); tedFocar = `rotina:${rotinaEdit}`; app.refresh(); },
    "rotina-cancelar": () => { rotinaEdit = null; app.refresh(); },
    "add-rotina": () => {
      const v = lerEditor(root, "rotina:nova");
      if (!v || !v.titulo) { root.querySelector('.ted[data-ted="rotina:nova"] .ted-titulo')?.focus(); return toast("Escreva a tarefa da rotina.", "erro"); }
      if (Number.isNaN(v.estimMin)) return tempoInvalido(root, "rotina:nova");
      soltarFoco();
      rotinaEdit = null;
      store.addRotina({ titulo: v.titulo, dia: v.dia ?? 1, categoria: v.categoria, topicoId: v.topicoId, estimMin: v.estimMin || null, comentario: v.comentario });
      toast("Adicionada à rotina.");
    },
    "salvar-rotina": (el) => {
      const id = el.getAttribute("data-id");
      const v = lerEditor(root, `rotina:${id}`);
      if (!v) return;
      if (!v.titulo) { root.querySelector(`.ted[data-ted="rotina:${id}"] .ted-titulo`)?.focus(); return toast("Escreva a tarefa da rotina.", "erro"); }
      if (Number.isNaN(v.estimMin)) return tempoInvalido(root, `rotina:${id}`);
      soltarFoco();
      rotinaEdit = null;
      store.setRotina(id, { titulo: v.titulo, dia: v.dia, categoria: v.categoria, topicoId: v.topicoId, estimMin: v.estimMin, comentario: v.comentario });
      toast("Rotina atualizada.");
    },
    "del-rotina": async (el) => {
      soltarFoco();
      if (await confirmar("Remover este item da rotina semanal? (some de todas as semanas)")) { rotinaEdit = null; store.removerRotina(el.getAttribute("data-id")); }
    },
    "limpar-concluidas": async () => {
      if (await confirmar("Limpar as tarefas concluídas? (indicações de leitura permanecem nas abas Lei Seca/Jurisprudência)")) {
        const n = store.limparMissoesConcluidas();
        toast(`${plural(n, "tarefa concluída removida", "tarefas concluídas removidas")}.`);
      }
    },
    "limpar-semana": async () => {
      const n = store.get().missoes.filter((m) => m.data && store.semanaAtual().includes(m.data)).length;
      if (!n) return toast("Nenhuma tarefa datada nesta semana.", "erro");
      if (await confirmar(`Limpar as ${plural(n, "tarefa datada", "tarefas datadas")} desta semana (Seg→Dom)? A rotina recorrente e as tarefas avulsas permanecem.`)) {
        const r = store.limparMissoesSemana();
        toast(`${plural(r, "tarefa da semana removida", "tarefas da semana removidas")}.`);
      }
    },
    "limpar-avulsas": async () => {
      const n = store.get().missoes.filter((m) => !m.data).length;
      if (!n) return toast("Nenhuma tarefa avulsa.", "erro");
      if (await confirmar(`Limpar todas as ${plural(n, "tarefa avulsa", "tarefas avulsas")} (sem dia)? As tarefas datadas da semana permanecem.`)) {
        const r = store.limparMissoesAvulsas();
        toast(`${plural(r, "tarefa avulsa removida", "tarefas avulsas removidas")}.`);
      }
    },
  });

  // F73 (A6): o ✓ é o checkConcluido (botão), não mais a caixa nativa: clique, não «change».
  root.querySelectorAll('[data-action="toggle-miss"]').forEach((el) =>
    el.addEventListener("click", () => store.toggleMissao(el.getAttribute("data-id")))
  );
  // Checkboxes da grade da semana: tarefa datada (missao) ou ocorrência de rotina.
  root.querySelectorAll('[data-action="toggle-dia-item"]').forEach((el) =>
    el.addEventListener("click", () => {
      const id = el.getAttribute("data-id");
      if (el.getAttribute("data-tipo") === "rotina") store.toggleRotinaFeita(id, el.getAttribute("data-data"));
      else store.toggleMissao(id);
    })
  );

  // Arrastar tarefas datadas entre dias (mostra o dinamismo do cronograma).
  let dragId = null;
  root.querySelectorAll(".dia-item.arrastavel").forEach((el) => {
    el.addEventListener("dragstart", (e) => {
      dragId = el.getAttribute("data-id");
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", dragId);
      el.classList.add("arrastando");
    });
    el.addEventListener("dragend", () => {
      dragId = null;
      el.classList.remove("arrastando");
      root.querySelectorAll(".drop-alvo").forEach((z) => z.classList.remove("drop-alvo"));
    });
  });
  root.querySelectorAll(".dia-linha[data-dia-data]").forEach((zona) => {
    zona.addEventListener("dragover", (e) => {
      if (!dragId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      zona.classList.add("drop-alvo");
    });
    zona.addEventListener("dragleave", (e) => {
      if (!zona.contains(e.relatedTarget)) zona.classList.remove("drop-alvo");
    });
    zona.addEventListener("drop", (e) => {
      e.preventDefault();
      zona.classList.remove("drop-alvo");
      const id = dragId || e.dataTransfer.getData("text/plain");
      const novaData = zona.getAttribute("data-dia-data");
      if (!id) return;
      const m = store.get().missoes.find((x) => x.id === id);
      if (m && m.data !== novaData) {
        store.setMissaoData(id, novaData);
        toast("Tarefa movida de dia.");
      }
      dragId = null;
    });
  });
  // Checklist da semana da prova: marca/desmarca na hora (sem redesenhar a tela inteira).
  // O ✓ único do app (auditoria F73, V3: era a caixa nativa); o rótulo inteiro marca, como antes.
  root.querySelectorAll("[data-check-prova]").forEach((cb) =>
    cb.addEventListener("click", () => store.marcarChecklistProva(cb.getAttribute("data-check-prova"), cb.getAttribute("aria-checked") !== "true"))
  );
  // Ordem DENTRO do dia (v0.30c): soltar sobre outra tarefa do MESMO dia insere antes dela. Sobre
  // tarefa de outro dia, ou no espaço do dia, vale o arrastar de sempre (muda o dia).
  root.querySelectorAll(".semana-lista .dia-item.arrastavel").forEach((alvo) => {
    const mesmoDia = () => {
      const m = dragId && store.get().missoes.find((x) => x.id === dragId);
      return m && alvo.closest(".dia-linha")?.getAttribute("data-dia-data") === m.data && alvo.getAttribute("data-id") !== dragId;
    };
    alvo.addEventListener("dragover", (e) => {
      if (!mesmoDia()) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = "move";
      alvo.classList.add("drop-antes");
    });
    alvo.addEventListener("dragleave", (e) => { if (!alvo.contains(e.relatedTarget)) alvo.classList.remove("drop-antes"); });
    alvo.addEventListener("drop", (e) => {
      if (!mesmoDia()) return;
      e.preventDefault();
      e.stopPropagation();
      alvo.classList.remove("drop-antes");
      const r = store.reordenarNoDia(dragId, { alvoId: alvo.getAttribute("data-id") });
      if (r) toast(`Tarefa na posição ${r.pos} de ${r.total} entre as tarefas agendadas.`);
      dragId = null;
    });
  });
  if (focoDiaItem) { const alvo = root.querySelector(`.semana-lista .missao-check[data-id="${focoDiaItem}"]`); focoDiaItem = null; alvo?.focus(); }
  // Teclado: Alt+↑ / Alt+↓ numa tarefa com dia muda a ordem dentro do dia.
  root.querySelectorAll('.semana-lista .missao-check.tem-atalho').forEach((cb) => cb.setAttribute("aria-keyshortcuts", "Alt+ArrowUp Alt+ArrowDown"));
  root.querySelectorAll('.semana-lista .missao-check[aria-keyshortcuts]').forEach((cb) =>
    cb.addEventListener("keydown", (e) => {
      if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
      e.preventDefault();
      moverNoDia(cb.getAttribute("data-id"), e.key === "ArrowUp" ? -1 : 1);
    })
  );
  // Arrastar para reordenar as TAREFAS AVULSAS (modo "Minha ordem"): solta antes do alvo.
  let dragMissId = null;
  root.querySelectorAll(".missao-item.arrastavel").forEach((el) => {
    el.addEventListener("dragstart", (e) => {
      dragMissId = el.getAttribute("data-id");
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", dragMissId);
      el.classList.add("arrastando");
    });
    el.addEventListener("dragend", () => {
      dragMissId = null;
      el.classList.remove("arrastando");
      root.querySelectorAll(".drop-antes").forEach((z) => z.classList.remove("drop-antes"));
    });
    el.addEventListener("dragover", (e) => {
      if (!dragMissId || el.getAttribute("data-id") === dragMissId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      el.classList.add("drop-antes");
    });
    el.addEventListener("dragleave", (e) => {
      if (!el.contains(e.relatedTarget)) el.classList.remove("drop-antes");
    });
    el.addEventListener("drop", (e) => {
      e.preventDefault();
      el.classList.remove("drop-antes");
      const alvoId = el.getAttribute("data-id");
      const id = dragMissId || e.dataTransfer.getData("text/plain");
      if (id && alvoId && id !== alvoId) {
        store.reordenarMissao(id, alvoId);
        toast("Tarefa reordenada.");
      }
      dragMissId = null;
    });
  });
  // v0.24 (P2): «mais» da observação só aparece se o texto transborda as duas linhas.
  requestAnimationFrame(() => root.querySelectorAll(".missao-nota:not(.aberta)").forEach((n) => {
    const t = n.querySelector(".mn-txt"); const b = n.querySelector('[data-action="toggle-nota"]');
    if (t && b) b.hidden = t.scrollHeight <= t.clientHeight + 2;
  }));
  // Editor de tarefa (v0.28): Enter no título salva, Esc cancela; a observação cresce com o
  // texto; a bolinha da categoria acompanha a escolha; ao abrir, o foco vai para o título.
  root.querySelectorAll(".ted").forEach((ed) => {
    const obs = ed.querySelector(".ted-obs");
    const crescer = () => { if (!obs) return; obs.style.height = "auto"; obs.style.height = obs.scrollHeight + 2 + "px"; };
    crescer();
    obs?.addEventListener("input", crescer);
    ed.querySelector(".ted-cat")?.addEventListener("change", (e) => {
      const dot = ed.querySelector(".cat-dot");
      if (dot) dot.className = `cat-dot cd-${CAT_CLASSE[e.target.value] || "geral"}`;
    });
    const tempo = ed.querySelector(".ted-estim");
    tempo?.addEventListener("focus", () => ed.querySelector(".ted-ajuda")?.classList.add("ted-ajuda-on"));
    tempo?.addEventListener("input", () => mostrarErroTempo(ed, ""));
    tempo?.addEventListener("blur", () => {
      const r = analisarTempo(tempo.value);
      if (r.erro) mostrarErroTempo(ed, r.erro);
      else tempo.value = r.min ? fmtMin(r.min) : "";
    });
    ed.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); ed.querySelector(".ted-rodape .btn-ghost")?.click(); }
      else if (e.key === "Enter" && (e.target.classList.contains("ted-titulo") || e.target.classList.contains("ted-estim"))) { e.preventDefault(); ed.querySelector(".ted-ok")?.click(); }
    });
  });
  if (tedFocar) {
    const alvo = root.querySelector(`.ted[data-ted="${CSS.escape(tedFocar)}"] .ted-titulo`);
    tedFocar = null;
    if (alvo) requestAnimationFrame(() => { alvo.focus({ preventScroll: true }); alvo.closest(".ted").scrollIntoView({ block: "nearest", behavior: "smooth" }); const n = alvo.value.length; alvo.setSelectionRange(n, n); });
  }
  // v0.24 (P4): alternativa ao arrastar pelo teclado: foco na alça e setas ↑/↓.
  root.querySelectorAll(".miss-grip[data-id]").forEach((g) =>
    g.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      const id = g.getAttribute("data-id");
      moverAvulsaOrdem(store, id, e.key === "ArrowUp" ? -1 : 1);
      requestAnimationFrame(() => document.querySelector(`.miss-grip[data-id="${id}"]`)?.focus());
    })
  );
  // Mover tarefa datada para outro dia por TOQUE (o arrastar não funciona no celular).
  root.querySelectorAll(".dia-mover-sel").forEach((el) =>
    el.addEventListener("change", () => {
      const id = el.getAttribute("data-id");
      if (el.value) {
        store.setMissaoData(id, el.value);
        toast("Tarefa movida de dia.");
      }
    })
  );
  root.querySelector(".replan-ia-recebe")?.addEventListener("toggle", (e) => { replanIaInfoAberta = e.currentTarget.open; });
  const tempoOutro = root.querySelector("#diag-tempo-outro");
  if (tempoOutro) {
    // Sem redesenhar a tela: um redesenho ao sair do campo engoliria o clique em «Salvar».
    tempoOutro.addEventListener("input", () => { if (diagRasc) diagRasc.outroMexido = true; });
    tempoOutro.addEventListener("change", () => { if (!diagRasc) return; lerTempoDiag(tempoOutro.value); atualizarTempoDiag(root); });
    tempoOutro.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); tempoOutro.dispatchEvent(new Event("change")); } });
  }
  if (diagFocar) { const alvo = root.querySelector(diagFocar); diagFocar = null; alvo?.focus(); }
  root.querySelector("#miss-sort")?.addEventListener("change", (e) => {
    missSort = e.target.value;
    app.refresh();
  });
}

function printPlanejamento(st, plano, datasRevisao, porData) {
  const ciclo = ORDEM_FASES.map((f) => `${FASES[f].nome} (${FASES[f].desc})`).join(" → ");
  const rev = datasRevisao.length
    ? `<ul>${datasRevisao
        .map((d) => {
          const info = porData[d];
          const partes = [];
          if (info.flashcards) partes.push(plural(info.flashcards, "flashcard", "flashcards"));
          if (info.topicos.length) partes.push(plural(info.topicos.length, "tópico", "tópicos"));
          if (info.resumos.length) partes.push(plural(info.resumos.length, "página do Caderno", "páginas do Caderno"));
          return `<li>${fmtData(d)} · ${partes.join(" · ")}</li>`;
        })
        .join("")}</ul>`
    : "<p>Nenhuma revisão agendada.</p>";
  const miss = st.missoes.length
    ? st.missoes
        .map((m) => `<div class="print-item">[${m.concluida ? "x" : " "}] ${esc(m.titulo)}${m.topicoId ? ` <span class="print-meta">(${esc(nomeTopicoCurto(st, m.topicoId))})</span>` : ""}</div>`)
        .join("")
    : "<p>Nenhuma tarefa.</p>";
  return `
    <h2>Ciclo de aprendizado</h2><p>${esc(ciclo)}</p>
    <p>Recomendação atual: <b>${esc(plano.faseInfo.nome)}</b>${plano.topico ? ` em ${esc(plano.topico.nome)}` : ""}.</p>
    <h2>Próximas revisões (flashcards e tópicos)</h2>${rev}
    <h2>Agenda de estudos</h2>${miss}`;
}

// SUGESTÕES DE AVULSAS (v0.29): a mesma revisão em lote da proposta da semana, na página.
// Cada sugestão é uma linha de LEITURA que quebra o texto (nada cortado num campo de uma linha);
// editar é sob demanda (✎) e só no item aberto. O aviso de reta final e o «tudo em dia» são
// texto do painel, não itens que se possa salvar.
function replanHTML(store) {
  if (!replanItens) return "";
  const r = store.retaFinal();
  const reta = r.ativo && r.dias > 0
    ? `<p class="replan-reta">${icone("flame")} <span><b>Reta final</b> · mesma regra de <b>Montar a semana</b>, explicada no aviso acima.</span></p>`
    : "";
  if (!replanItens.length) {
    return `<section class="card replan-panel">
      <h3>Sugestões de avulsas</h3>
      ${reta}
      <p class="muted">Tudo em dia: nada a sugerir agora. ${r.ativo ? "Revise o que você já estudou." : "Avance no próximo tópico do edital."}</p>
      <div class="form-acoes"><span class="spacer"></span><button class="btn btn-ghost" data-action="cancelar-replan">Fechar</button></div>
    </section>`;
  }
  if (!replanPv || replanPv.ref !== replanItens) { replanPv = novoPv(); replanPv.ref = replanItens; }
  return `<section class="card pv-card-pagina replan-panel">
    <div class="replan-topo">
      <h3 class="replan-h">Sugestões de avulsas <span class="muted small">você aprova e ajusta; nada é aplicado sozinho</span></h3>
      ${replanRefino ? "" : `<button type="button" class="btn btn-ghost btn-sm" data-action="refinar-avulsas" ${refinandoAvulsas ? "disabled" : ""} data-tip-pos="cima-dir" data-tip="A IA comenta a lista e pode sugerir tirar ou acrescentar tarefas. Você decide cada uma.">${icone("sparkles")} ${refinandoAvulsas ? "Analisando…" : "Refinar com IA"}</button>`}
    </div>
    ${iaRecebeHTML()}
    ${reta}
    ${replanRefino ? refinoAvulsasHTML(replanRefino) : ""}
    ${pvHTML(replanItens, replanPv, adReplan(store), { voltar: null, descartar: "cancelar-replan", aceitar: "aplicar-replan" }, { inline: true })}
  </section>`;
}
// Transparência do refino (v0.30a): o que sai do aparelho quando se pede «Refinar com IA».
// Recolhido por padrão; a lista é exatamente o que store.refinarAvulsasIA monta.
function iaRecebeHTML() {
  return `<details class="cad-como-feito replan-ia-recebe" ${replanIaInfoAberta ? "open" : ""}>
    <summary>${icone("info")} O que a IA recebe?</summary>
    <p>Só quando você clica em <b>Refinar com IA</b>, o app envia ao provedor de IA configurado:</p>
    <ul>
      <li><b>A lista desta proposta</b>, numerada: o texto e a categoria de cada sugestão.</li>
      <li><b>Até 25 tópicos candidatos</b> do seu edital: o identificador técnico interno do tópico, o nome, a relevância, o aproveitamento nas questões, os erros pendentes e se já foi estudado.</li>
      <li><b>Um resumo do progresso</b>: dias até a prova (e se é reta final), cobertura do edital, revisões atrasadas e total de erros no caderno.</li>
    </ul>
    <p>Esses são indicadores do seu estudo e vão como descritos acima. O app não envia os dados do seu perfil (nome, e-mail), nem materiais, anotações ou enunciados de questões. Mas os títulos das tarefas e os nomes dos tópicos vão como você os escreveu: se algum deles tiver um nome, um e-mail ou outro dado, esse texto vai junto. A resposta volta como proposta; nada é gravado sem você.</p>
  </details>`;
}

// O que a IA disse, acima da lista. As sugestões dela ficam nas próprias linhas.
function refinoAvulsasHTML(r) {
  const n = r.tirar.length + r.acrescentar.length;
  const partes = [];
  const um = (n, s1, s2) => (n === 1 ? s1 : s2);
  if (r.tirar.length) partes.push(`sugere tirar ${plural(r.tirar.length, "item", "itens")} (${um(r.tirar.length, "continua marcado", "continuam marcados")})`);
  if (r.acrescentar.length) partes.push(`acrescentou ${plural(r.acrescentar.length, "tarefa", "tarefas")} com o selo IA (${um(r.acrescentar.length, "entra desmarcada", "entram desmarcadas")})`);
  return `<div class="replan-ia" role="status">
    <div class="replan-ia-tit"><span class="orb orb-sm" aria-hidden="true"></span> Refino do Mentor IA <span class="selo selo-amarelo">${icone("bot")} confira</span></div>
    ${r.comentario ? `<p class="replan-ia-txt">${esc(r.comentario)}</p>` : ""}
    <p class="muted small">${n ? `A IA ${partes.join(" e ")}. Marque ou desmarque o que quiser.` : "A IA não sugeriu mudanças na lista."}${r.descartados ? ` ${plural(r.descartados, "sugestão fora da regra foi descartada", "sugestões fora da regra foram descartadas")}.` : ""}</p>
  </div>`;
}

function adReplan() {
  return {
    singular: "sugestão",
    plural: "sugestões",
    verbo: "Adicionar",
    titulo: (t) => t.titulo,
    legenda: () => "Baseado no desempenho, nos erros, nas revisões e nos dias até a prova. Entram <b>sem dia</b>; desmarque o que não quiser ou ajuste o texto pelo ícone de editar.",
    atencao: (t) => (String(t.titulo || "").trim() ? "" : "Sem título"),
    semFiltroAtencao: true,
    rotuloDescartar: "Cancelar",
    rotuloPe: (n) => (n ? `Adicionar ${plural(n, "tarefa", "tarefas")}` : "Adicionar"),
    // Texto inteiro, quebrando em quantas linhas precisar (sem o recorte de 2 linhas da lista).
    linha: (t, i) => `<div class="pv-texto replan-txt-ler" id="pv-txt-${i}">${String(t.titulo || "").trim() ? esc(t.titulo) : '<span class="pv-muted">(sem título)</span>'}</div>
      <div class="pv-meta"><span class="pv-chip">${esc(t.categoria || "Não definida")}</span>${t.ia ? `<span class="pv-chip replan-chip-ia">${icone("sparkles")} IA</span>` : ""}</div>
      ${t.ia && t.iaMotivo ? `<div class="replan-nota-ia">${esc(t.iaMotivo)}</div>` : ""}
      ${t.iaTirar ? `<div class="replan-nota-ia replan-nota-tirar">A IA sugere tirar: ${esc(t.iaTirar)}</div>` : ""}`,
    editor: (t) => `<label class="pv-campo"><span>Tarefa</span><textarea class="pv-inp" data-k="titulo" rows="2">${esc(t.titulo || "")}</textarea></label>`,
    lerEditor: (el, t) => { const v = el.querySelector('[data-k="titulo"]')?.value; if (v !== undefined) t.titulo = v; },
  };
}

// Categorias de tarefa (etiqueta vinculada ao item) e a cor/classe de cada uma.
const CATEGORIAS = ["Materiais", "Lei Seca", "Jurisprudência", "Prática", "Revisão", "Não definida"];

// NOTA da tarefa. Antes vivia na MESMA linha do título, cortada em 340 px, e o texto completo só
// no tooltip — inútil para uma observação de verdade (as tarefas importadas da trilha do cursinho
// trazem a orientação do professor e o link da aula). Agora ocupa a linha de baixo, recolhida em
// duas linhas, com "mais" quando há mais que isso. O link vira clicável: ele é metade do valor da
// nota quando ela veio de uma trilha.
// Mesma regra do resto do app (textoComLinks): inclui «www.…» e deixa a pontuação final fora.
const notaComLinks = (texto) => textoComLinks(texto);
function notaHTML(m, aberta) {
  const bruto = String(m.comentario || "");
  // v0.24 (P2/P3): «mais» só quando o texto DE FATO passa das duas linhas (medido depois de
  // desenhar); a observação se edita pelo ícone Editar da tarefa, junto com o resto.
  return `<div class="missao-nota ${aberta ? "aberta" : ""}">
    <span class="mn-ico">${icone("message-square")}</span>
    <div class="mn-corpo">
      <div class="mn-txt">${notaComLinks(bruto)}</div>
      <div class="mn-acoes"><button class="lnk" data-action="toggle-nota" data-id="${m.id}" ${aberta ? "" : "hidden"}>${aberta ? "menos" : "mais"}</button></div>
    </div>
  </div>`;
}
const CAT_CLASSE = {
  Materiais: "material",
  "Lei Seca": "leiseca",
  Jurisprudência: "juris",
  Prática: "pratica",
  Revisão: "revisao",
  "Não definida": "geral",
};
const ORDEM_CAT = Object.fromEntries(CATEGORIAS.map((c, i) => [c, i]));

// ---- EXPORTAR CRONOGRAMA (dir.1): as tarefas DATADAS nos 4 formatos ----
function baixarArquivo(nome, conteudo, mime) {
  const blob = new Blob([conteudo], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
// Exporta as tarefas no formato escolhido. escopo "semana" = tarefas DATADAS (cronograma);
// escopo "avulsas" = tarefas SEM data. .ics só se aplica ao cronograma datado.
function exportarCronograma(st, formato, escopo = "semana") {
  const avulsas = escopo === "avulsas";
  const fonte = st.missoes
    .filter((m) => (avulsas ? !m.data : !!m.data))
    .sort((a, b) => (avulsas ? (a.ordem ?? 0) - (b.ordem ?? 0) : a.data.localeCompare(b.data)))
    .map((m) => {
      const t = m.topicoId ? st.topicos.find((x) => x.id === m.topicoId) : null;
      return { data: m.data || "", titulo: m.titulo, categoria: m.categoria || "", topico: t ? nomeTopico(st, t) : "", feita: !!m.concluida };
    });
  if (!fonte.length) return toast(avulsas ? "Nenhuma tarefa avulsa para exportar." : "Nenhuma tarefa datada para exportar.", "erro");
  const arq = avulsas ? "tarefas-avulsas" : "cronograma";
  const rotulo = avulsas ? "Tarefas avulsas" : "Cronograma";

  if (formato === "json") {
    baixarArquivo(`${arq}.json`, JSON.stringify(fonte, null, 2), "application/json");
    return toast(`${rotulo} exportado (.json).`);
  }
  if (formato === "csv") {
    const esc2 = (s) => `"${String(s).replace(/"/g, '""')}"`;
    const cabec = avulsas ? ["titulo", "categoria", "topico", "concluida"] : ["data", "titulo", "categoria", "topico", "concluida"];
    const linhas = [cabec.join(",")];
    fonte.forEach((d) => {
      const cols = avulsas
        ? [esc2(d.titulo), esc2(d.categoria), esc2(d.topico), d.feita ? "sim" : "nao"]
        : [d.data, esc2(d.titulo), esc2(d.categoria), esc2(d.topico), d.feita ? "sim" : "nao"];
      linhas.push(cols.join(","));
    });
    baixarArquivo(`${arq}.csv`, "﻿" + linhas.join("\r\n"), "text/csv;charset=utf-8");
    return toast(`${rotulo} exportado (.csv).`);
  }
  if (formato === "ics") {
    if (avulsas) return toast("Tarefas avulsas não têm data: exporte em .csv, .json ou imprima.", "erro");
    const dtstamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
    const linhas = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Mentor Concurso//PT-BR", "CALSCALE:GREGORIAN"];
    fonte.forEach((d, i) => {
      const dia = d.data.replace(/-/g, "");
      const fim = addDays(d.data, 1).replace(/-/g, "");
      linhas.push(
        "BEGIN:VEVENT",
        `UID:crono-${i}-${dia}@mentorconcurso`,
        `DTSTAMP:${dtstamp}`,
        `DTSTART;VALUE=DATE:${dia}`,
        `DTEND;VALUE=DATE:${fim}`,
        `SUMMARY:${icsEsc((d.feita ? "✓ " : "") + d.titulo)}`,
        `DESCRIPTION:${icsEsc([d.categoria, d.topico].filter(Boolean).join(" · "))}`,
        "END:VEVENT"
      );
    });
    linhas.push("END:VCALENDAR");
    baixarArquivo("cronograma.ics", linhas.join("\r\n"), "text/calendar;charset=utf-8");
    return toast("Cronograma exportado (.ics): importe no seu calendário.");
  }
  if (formato === "print") {
    if (avulsas) {
      const html = `<ul style="margin:0">${fonte.map((d) => `<li>${d.feita ? "[x] " : ""}${esc(d.titulo)}${d.categoria ? ` <i>(${esc(d.categoria)})</i>` : ""}</li>`).join("")}</ul>`;
      return imprimir("Tarefas avulsas: Mentor Concurso", html);
    }
    const porData = {};
    fonte.forEach((d) => (porData[d.data] = porData[d.data] || []).push(d));
    const html = Object.keys(porData)
      .sort()
      .map((dt) => `<h3 style="margin:10px 0 2px">${fmtData(dt)}</h3><ul style="margin:0">${porData[dt].map((d) => `<li>${d.feita ? "[x] " : ""}${esc(d.titulo)}${d.categoria ? ` <i>(${esc(d.categoria)})</i>` : ""}</li>`).join("")}</ul>`)
      .join("");
    imprimir("Cronograma: Mentor Concurso", html);
  }
}

// Redesign C14 (PR 9): o cabeçalho diz QUAL semana (sem navegação: a tela é sempre a atual) e
// concentra as ações da agenda — «Montar a semana» à vista e o resto no ⋯ (exportar, imprimir,
// limpar, folgas, legenda das cores). Antes eram 7 controles soltos em 3 linhas acima dos dias.
function rotuloSemana(store) {
  const sem = store.semanaAtual();
  if (!sem || !sem.length) return "Sua semana de estudos";
  const f = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  return `Semana de ${f(sem[0])} a ${f(sem[sem.length - 1])}`;
}
function cabecalhoAcoesHTML(st, store) {
  const avulsas = tarefasView === "soltas";
  const escopo = avulsas ? "avulsas" : "semana";
  const nSoltas = st.missoes.filter((m) => !m.data).length;
  const limpar = avulsas
    ? nSoltas ? `<button class="menu-item menu-item-perigo" data-action="limpar-avulsas">${icone("trash-2")} Limpar tarefas sem data</button>` : ""
    : `<button class="menu-item menu-item-perigo" data-action="limpar-semana">${icone("trash-2")} Limpar semana</button>`;
  return `<div class="plan-acoes no-print">
    <details class="doc-mais plan-mais">
      <summary class="btn btn-ghost btn-sm plan-mais-btn" aria-label="Mais ações da agenda">${icone("ellipsis")}</summary>
      <div class="doc-mais-pop plan-mais-pop">
        <p class="plan-mais-rot">Exportar</p>
        ${avulsas ? "" : `<button class="menu-item" data-action="exp-crono-ics" data-escopo="${escopo}">${icone("calendar")} Calendário (.ics)</button>`}
        <button class="menu-item" data-action="exp-crono-csv" data-escopo="${escopo}">${icone("table")} Planilha (.csv)</button>
        <button class="menu-item" data-action="exp-crono-json" data-escopo="${escopo}">${icone("file-text")} Dados (.json)</button>
        <button class="menu-item" data-action="exp-crono-print" data-escopo="${escopo}">${iconImprimir} Imprimir / PDF</button>
        <hr class="plan-mais-sep" />
        <button class="menu-item" data-action="ir-folgas">${icone("moon")} Dias de folga</button>
        ${limpar}
        <hr class="plan-mais-sep" />
        <p class="plan-mais-rot">Cores das categorias</p>
        <div class="plan-mais-leg">${CATEGORIAS.map((c) => `<span class="cat-leg"><i class="cat-dot cd-${CAT_CLASSE[c]}"></i>${c}</span>`).join("")}</div>
      </div>
    </details>
  </div>`;
}

// RETA FINAL (v0.28b). Saiu o «Modo Reta Final» manual: o interruptor gravava config.retaFinal,
// que nenhuma regra lia (só mudava o próprio cartão). A reta que vale é a automática de
// store.retaFinal() (faixa de config.retaDias). Aqui só um aviso compacto, dizendo com precisão o
// que muda (o mesmo que gerarPlanoSemana e sugerirPlano fazem) e para onde ir.
function retaFinalAvisoHTML(store) {
  const r = store.retaFinal();
  if (!r.ativo) return "";
  const m = store.metas();
  const quando = r.dias === 0 ? "A prova é <b>hoje</b>" : `Faltam <b>${r.dias}</b> ${r.dias === 1 ? "dia" : "dias"} para a prova${m.dataProva ? ` (${fmtData(m.dataProva)})` : ""}`;
  const regra = r.dias === 0
    ? "Boa prova."
    : r.semanaFinal
      ? "Semana da prova: Montar a semana e as sugestões de avulsas só propõem revisão e refazer erros, sem estudo novo e sem simulado. As tarefas que você já tem continuam onde estão."
      : "Na reta final, Montar a semana prioriza o que você já estudou. Tópicos abaixo de Alta ou sem classificação não recebem leitura nem questões novas: só refazer erros pendentes ou treinar onde o aproveitamento está abaixo de 60%. Um simulado por semana, no dia com mais tempo livre; o último até 8 dias antes da prova (na semana da prova, nenhum). As sugestões de avulsas começam pela revisão.";
  // Quantos tópicos estão sem classificação: na reta eles só recebem prática direcionada.
  const semClass = r.dias === 0 ? 0 : store.topicosSemClassificacao().length;
  // role="status" só no texto: os atalhos não fazem parte do que é anunciado.
  return `<div class="reta-aviso">
    <span class="reta-aviso-ico">${icone("flame")}</span>
    <div class="reta-aviso-corpo">
      <div class="reta-aviso-txt" role="status"><b class="reta-aviso-tit">Reta final.</b> ${quando}. <span class="muted">${regra}</span></div>
      ${r.dias === 0 ? "" : `<div class="reta-aviso-acoes">
        <button class="lnk lnk-acao" data-action="pedir-plano">Montar a semana</button>
        <button class="lnk lnk-acao" data-action="reta-ir">Revisar no Hoje →</button>
        ${semClass ? `<button class="lnk lnk-acao" data-action="reta-classificar">Classificar ${semClass} ${semClass === 1 ? "tópico" : "tópicos"} no Edital</button>` : ""}
        <button class="lnk lnk-acao reta-inicio" data-action="reta-inicio" data-tip="Escolha em Configurações ▸ Estudo: 30, 45, 60 ou 90 dias antes da prova.">Começa ${r.inicio} dias antes · mudar</button>
      </div>`}
    </div>
  </div>
  ${r.semanaFinal ? checklistProvaHTML(store) : ""}`;
}

// CHECKLIST DA SEMANA DA PROVA (v0.30d): últimos 7 dias. As marcações ficam presas à data da
// prova (se a data mudar, o checklist recomeça). Lista plana, sem cartão, como a semana.
function checklistProvaHTML(store) {
  const c = store.checklistProva();
  return `<section class="reta-check" aria-labelledby="reta-check-h">
    <div class="reta-check-h"><h3 id="reta-check-h">Semana da prova</h3><span class="cnt" aria-label="${c.feitos} de ${c.total} itens marcados">${c.feitos}/${c.total}</span></div>
    <ul class="reta-check-lista">
      ${c.itens.map((it) => `<li><label class="reta-check-item">${checkConcluido({ on: !!it.ok, rotulo: it.txt, dados: { "check-prova": it.id } })} <span>${esc(it.txt)}</span></label></li>`).join("")}
    </ul>
  </section>`;
}

function icsEsc(s) {
  return String(s).replace(/[\\;,]/g, (m) => "\\" + m).replace(/\n/g, "\\n");
}

// ---- CORREÇÃO DE ROTA (dir.1): tarefas DATADAS no passado e não concluídas ----
// Decisão do usuário: PERGUNTA POR TAREFA (hoje / outro dia / remover). v0.28b: o cartão sobe
// para antes da agenda, diz quantas são, e a ação de redistribuir (que vivia solta na barra da
// Semana como «Adaptar atrasadas») fica aqui, com confirmação. Até 3 tarefas à vista; as demais
// em «Ver todas». «Outro dia» usa a mesma escolha do Agendar (sem o calendário nativo).
function atrasadasHTML(st, store) {
  const atrasadas = store.tarefasAtrasadas().slice().sort((a, b) => a.data.localeCompare(b.data));
  if (!atrasadas.length) return "";
  const n = atrasadas.length;
  const vis = mostrarAtrasadasTodas ? atrasadas : atrasadas.slice(0, 3);
  const linha = (m) => {
    const cls = CAT_CLASSE[m.categoria] || "geral";
    const t = m.topicoId ? st.topicos.find((x) => x.id === m.topicoId) : null;
    return `<li class="atr-item m-${cls}">
      <span class="atr-corpo"><span class="atr-tit">${esc(m.titulo)}</span><span class="atr-meta">era ${DIAS_SEMANA_CURTO[weekdayISO(m.data)].toLowerCase()} ${m.data.slice(8, 10)}/${m.data.slice(5, 7)}${t ? " · " + esc(t.nome) : ""}</span></span>
      <span class="atr-acoes">
        <button class="btn btn-ghost btn-sm" data-action="atrasada-hoje" data-id="${m.id}" aria-label="Fazer hoje: ${esc(m.titulo)}">Hoje</button>
        <button class="btn btn-ghost btn-sm" data-action="agendar-miss" data-id="${m.id}" aria-label="Escolher outro dia: ${esc(m.titulo)}">Outro dia</button>
        <button class="mover-btn mover-del" data-action="atrasada-remover" data-id="${m.id}" data-tip="Remover a tarefa" aria-label="Remover: ${esc(m.titulo)}">${icone("x")}</button>
      </span>
    </li>`;
  };
  return `<section class="atr-card" aria-labelledby="atr-tit">
    <div class="atr-head">
      <span class="atr-ico">${icone("alarm-clock")}</span>
      <h2 id="atr-tit" class="atr-h">${plural(n, "tarefa atrasada", "tarefas atrasadas")}</h2>
      <span class="muted small atr-sub">de dias que já passaram. O Mentor não remarca sozinho.</span>
      <span class="sp"></span>
      <button class="btn btn-soft btn-sm" data-action="adaptar-atrasadas" data-tip="Distribui as atrasadas pelos próximos dias de estudo (pulando folgas). Você confirma antes.">${icone("calendar-days")} Redistribuir ${n === 1 ? "" : "todas"}</button>
    </div>
    <ul class="atr-lista">${vis.map(linha).join("")}</ul>
    ${n > 3 ? `<button class="lnk lnk-acao atr-mais" data-action="atrasadas-todas" aria-expanded="${mostrarAtrasadasTodas}">${mostrarAtrasadasTodas ? "Mostrar só 3" : `Ver todas (${n})`}</button>` : ""}
  </section>`;
}

// ---- CRONOGRAMA DA SEMANA (dir. 1): um só cartão. Primeiro o usuário escolhe o DESTINO
// (aba Semana = com dia · aba Tarefas avulsas = sem dia); dentro de cada aba há 2 botões —
// Mentor IA + Adicionar (digitar/colar/importar) — adaptados ao contexto da aba. ----
function cronogramaCardHTML(st, store, opcoesTopico) {
  return `<section class="card cronograma-card cronograma-protag">
    <div class="plano-h">
      <h2>Agenda de estudos</h2>
      <span class="sp"></span>
      ${dicaInfo(`Duas formas de ver o mesmo plano: Semana (por dia) e Lista (as da semana e, no fim, as avulsas, sem dia). Nada é criado sem a sua aprovação.`, { pos: "cima-dir" })}
    </div>

    <div class="seg u-mb-16" role="group" aria-label="Visão da agenda">
      <button class="${tarefasView === "semana" ? "on" : ""}" aria-pressed="${tarefasView === "semana"}" data-action="ver-semana">${icone("calendar-days")} Semana</button>
      <button class="${tarefasView === "soltas" ? "on" : ""}" aria-pressed="${tarefasView === "soltas"}" data-action="ver-soltas">${icone("list-checks")} Lista</button>
    </div>

    ${tarefasView === "soltas" ? blocoAvulsasHTML(st, store, opcoesTopico) : blocoSemanaHTML(st, store)}
  </section>`;
}

// v0.28: as duas propostas do Mentor num botão só, ao lado de «Adicionar tarefas», nas duas
// visões. Antes «Montar a semana» ficava no cabeçalho da página e «Sugestões do Mentor» só na
// visão de lista, longe uma da outra, embora façam a mesma coisa para destinos diferentes (com
// dia × sem dia), como as duas abas da janela «Adicionar tarefas». Nenhuma das duas usa IA:
// são cálculos do app (desempenho, cobertura, relevância, folgas, dias até a prova).
function mentorMenuHTML() {
  return `<details class="doc-mais mentor-menu">
    <summary class="btn btn-soft btn-sm" aria-label="Propostas do Mentor">${icone("wand-sparkles")} Mentor ${icone("chevron-down")}</summary>
    <div class="doc-mais-pop mentor-menu-pop">
      <button class="menu-item menu-item-2l" data-action="pedir-plano">${icone("calendar-plus")}<span><b>Montar a semana</b><span class="muted small">Distribui tarefas pelos dias, pelo seu tempo, folgas e relevância dos tópicos.</span></span></button>
      <button class="menu-item menu-item-2l" data-action="toggle-replan">${icone("list-checks")}<span><b>Sugerir avulsas</b><span class="muted small">Tarefas sem dia pelo seu desempenho, erros, revisões e dias até a prova.</span></span></button>
      <p class="mentor-menu-nota muted small">Você revê tudo antes de entrar na agenda.</p>
    </div>
  </details>`;
}

// Aba "Semana": tudo entra COM dia. IA = montar a semana inteira; Adicionar = digitar/colar/
// importar (a IA detecta os dias e data as tarefas).
function blocoSemanaHTML(st, store) {
  const fluxoAberto = mostrarDiag || planoPreview || mostrarImport || importPreview || importando;
  return `
    ${
      fluxoAberto
        ? ""
        : `<div class="add-toolbar">
            <button class="btn btn-add btn-sm" data-action="abrir-import" data-tip="Digite, cole (uma por linha) ou importe um arquivo. Com dia ou avulsas.">${icone("square-pen")} Adicionar tarefas</button>
            ${mentorMenuHTML()}
          </div>`
    }
    ${importando ? `<section class="card"><div class="ai-frame">${skeletonDoc(5)}</div></section>` : mostrarDiag ? diagHTML(st) : planoPreview ? previewHTML(st, store) : mostrarImport ? importPanelHTML(st, store) : importPreview ? importPreviewHTML(st, store) : ""}
    ${semanaViewHTML(st, store)}`;
}

// Aba "Tarefas avulsas": tudo entra SEM dia. IA = sugestões rápidas; Adicionar = digitar/colar/
// importar (entram sem dia, opcionalmente vinculadas a um tópico).
function blocoAvulsasHTML(st, store, opcoesTopico) {
  const fluxoAberto = mostrarReplan;
  const iaOn = store.iaDisponivel();
  // Sem IA, "Adicionar tarefas" (offline) é a ação principal; "Sugestões do Mentor IA"
  // (que exige IA) fica de apoio com a nota — assim não parece que sem IA não dá para adicionar.
  return `
    ${
      fluxoAberto
        ? ""
        : `<div class="add-toolbar">
            <button class="btn btn-add btn-sm" data-action="toggle-extrair" data-tip="Digite, cole (uma por linha) ou importe um arquivo. Com dia ou avulsas.">${icone("square-pen")} Adicionar tarefas</button>
            ${mentorMenuHTML()}
          </div>`
    }
    ${mostrarReplan ? replanHTML(store) : ""}
    ${tarefasDatadasHTML(st, store)}
    <h3 class="secao-sem-data">${icone("calendar-x")} Avulsas <span class="muted small">sem dia; agende quando quiser</span></h3>
    ${soltasViewHTML(st, iaOn)}`;
}

// Janela modal "Adicionar tarefas" (avulsas) — fluxo stateful (digitar/colar/importar →
// preview editável → adicionar) com render-loop próprio (abrirJanelaFluxo).
export function abrirAdicionarTarefas(app, textoInicial = "", { aba } = {}) {
  const { store } = app;
  const opcoesTopico = store.get().topicos.map((t) => `<option value="${t.id}">${esc(nomeTopico(store.get(), t))}</option>`).join("");
  // Uma janela só (02/12/2026, auditorias): «Na semana» (com dia) e «Avulsas» (sem dia). Antes,
  // a da semana era um painel dentro da página e a das avulsas, esta janela.
  const abaIni = aba || (tarefasView === "soltas" ? "avulsas" : "semana");
  const estado = { aba: abaIni, preview: null, texto: abaIni === "avulsas" ? textoInicial || "" : "", textoSemana: abaIni === "semana" ? textoInicial || "" : "", top: "", estim: "", extraindo: false, processandoSemana: false };
  const guardarTextos = (corpo) => {
    const a = corpo.querySelector("#extrair-texto"), b = corpo.querySelector("#import-texto");
    if (a) estado.texto = a.value;
    if (b) estado.textoSemana = b.value;
  };
  const semanaCom = async (fn, corpo, rerender, fechar) => {
    guardarTextos(corpo);
    const texto = estado.textoSemana || "";
    if (!texto.trim()) return toast("Cole o cronograma.", "erro");
    estado.processandoSemana = true; rerender();
    try {
      importPreview = await fn(texto);
      importDescartados = new Set();
      importTextoSalvo = texto;
      mostrarImport = false;
      tarefasView = "semana";
      fechar();
      app.navigate("planejamento");
    } catch (e) {
      estado.processandoSemana = false; rerender();
      toast(msgErro(e, "Não consegui montar agora. Verifique a conexão e tente de novo em instantes."), "erro");
    }
  };
  abrirJanelaFluxo({
    titulo: "Adicionar tarefas",
    tamanho: "md",
    semTelaCheia: true,
    render: (corpo, { rerender }) => {
      const st = store.get();
      const abas = () => {
        const b = (v, rot) => `<button type="button" data-tf-aba="${v}" class="${estado.aba === v ? "on" : ""}" aria-pressed="${estado.aba === v}">${rot}</button>`;
        return `<div class="seg mb-abas" role="group" aria-label="Com ou sem dia">${b("semana", "Na semana (com dia)")}${b("avulsas", "Avulsas (sem dia)")}</div>`;
      };
      const ligarAbas = () => corpo.querySelectorAll("[data-tf-aba]").forEach((x) => x.addEventListener("click", () => { guardarTextos(corpo); estado.aba = x.dataset.tfAba; rerender(); }));
      if (!estado.preview && estado.aba === "semana") {
        corpo.innerHTML = abas() + semanaModalHTML(estado.textoSemana, store.iaDisponivel(), estado.processandoSemana);
        ligarAbas();
        const fImp = corpo.querySelector("#import-file");
        if (fImp) {
          ligarDropZone(fImp);
          ligarImportArquivo(fImp, {
            getCfg: () => store.get().config,
            contexto: "um cronograma ou plano de estudos organizado por dias/semanas: extraia as datas/dias, as disciplinas e os assuntos de cada período, preservando a estrutura temporal",
            onTexto: (texto) => { const ta = corpo.querySelector("#import-texto"); if (ta) ta.value = texto; estado.textoSemana = texto; if (texto.trim()) toast("Cronograma carregado. Revise e escolha Fiel ou Adaptar."); },
          });
        }
        return;
      }
      corpo.closest(".mm-modal")?.classList.toggle("mm-modal--pv", !!estado.preview);
      if (estado.preview) {
        if (!estado.pv || estado.pv.ref !== estado.preview) { estado.pv = novoPv(); estado.pv.ref = estado.preview; }
        corpo.innerHTML = pvHTML(estado.preview, estado.pv, adAvulsas(st, estado.preview), { voltar: "voltar-extrair", descartar: "descartar-extrair", aceitar: "aceitar-extrair" });
        return;
      }
      corpo.innerHTML = abas() + extrairBoxHTML(opcoesTopico, store, estado.texto, estado.top, estado.estim, estado.extraindo);
      ligarAbas();
      const fileEl = corpo.querySelector("#extrair-file");
      if (fileEl) {
        ligarDropZone(fileEl);
        ligarImportArquivo(fileEl, {
          getCfg: () => store.get().config,
          contexto: "uma lista de tarefas/atividades de estudo a fazer: extraia cada tarefa, com a disciplina/assunto e a duração ou prazo quando houver",
          onTexto: (texto) => { const ta = corpo.querySelector("#extrair-texto"); if (ta) ta.value = texto; if (texto.trim()) toast("Texto carregado. Revise e adicione as tarefas."); },
        });
      }
    },
    handlers: ({ rerender, fechar, corpo }) => ({
      ...pvAcoes({ get: () => (estado.preview && estado.pv ? { itens: estado.preview, pv: estado.pv, ad: adAvulsas(store.get(), estado.preview) } : null), rerender, corpo }),
      "cancelar-extrair": () => fechar(),
      "semana-fiel": () => semanaCom((t) => store.importarCronograma(t), corpo, rerender, fechar),
      "semana-adaptar": () => {
        if (!store.iaDisponivel()) return toast("Conecte a IA (Gemini) para adaptar o cronograma.", "erro");
        return semanaCom((t) => store.adaptarCronograma(t), corpo, rerender, fechar);
      },
      extrair: async () => {
        const texto = corpo.querySelector("#extrair-texto").value;
        const top = corpo.querySelector("#extrair-top").value || "";
        const estim = corpo.querySelector("#extrair-estim")?.value || "";
        if (!texto.trim()) return toast("Cole o texto da trilha.", "erro");
        estado.texto = texto; estado.top = top; estado.estim = estim;
        estado.extraindo = true;
        rerender();
        try {
          estado.preview = await store.prepararExtracaoTarefas(texto, top || null, estim || null);
        } catch (e) {
          estado.extraindo = false;
          rerender();
          return toast(msgErro(e, "Não consegui extrair as tarefas agora. Verifique a conexão e tente de novo em instantes."), "erro");
        }
        estado.extraindo = false;
        rerender();
      },
      "voltar-extrair": () => { estado.preview = null; rerender(); },
      "descartar-extrair": () => fechar(),
      "aceitar-extrair": () => {
        pvSalvarEdicao(corpo, estado.preview || [], estado.pv, adAvulsas(store.get(), estado.preview || []));
        if (estado.pv) estado.pv.editando = -1;
        const itens = pvIncluidos(estado.preview || [], estado.pv)
          .filter((t) => (t.titulo || "").trim())
          .map((t) => ({ ...t, estimMin: t.estimMin != null && t.estimMin >= 0 && t.estimMin <= 1440 ? t.estimMin : null }));
        if (!itens.length) return toast("Nenhuma tarefa incluída para adicionar.", "erro");
        const n = store.aceitarExtracaoTarefas(itens, estado.top || null);
        tarefasView = "soltas";
        toast(`${plural(n, "tarefa adicionada", "tarefas adicionadas")}.`);
        fechar();
        app.refresh();
      },
    }),
  });
}

// Aba «Na semana» da janela «Adicionar tarefas»: cronograma por dia → a IA (ou o parser
// offline) data as tarefas; a revisão continua na própria aba Semana.
function semanaModalHTML(texto, iaOn, processando) {
  return `<div class="extrair-box">
    <label class="drop-zona u-mb-12" data-tip="${dicaArquivo("PDF ou .txt do cronograma.")}">${icone("paperclip")}<span><b>PDF ou .txt do cronograma</b>: clique ou arraste</span>
      <input id="import-file" type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" hidden /></label>
    <label class="mb-campo">Ou digite/cole: o dia numa linha, as tarefas abaixo
      <textarea id="import-texto" rows="7" placeholder="Ex.:&#10;Segunda&#10;Direito Constitucional. Princípios (50 min)&#10;20 questões de Administrativo (40 min)&#10;Terça&#10;Ler súmulas do STJ (1h) // focar nas de 2024">${esc(texto)}</textarea></label>
    <details class="ed-ajuda"><summary>Formato e as duas formas de montar</summary><div class="ed-ajuda-corpo">
      <p><b>Dia:</b> uma linha só com o dia (“Segunda” ou “Segunda-feira”). <b>Tarefas:</b> uma por linha. <b>Tempo</b> opcional no fim: <code>(50 min)</code>, <code>(1h30)</code>. <b>Observação</b> opcional depois de <code>//</code>.</p>
      <p><b>Fiel:</b> vira tarefas exatamente como está.${iaOn ? "" : " Sem IA, cada linha vira uma tarefa."} <b>Adaptar à minha realidade:</b> a IA redistribui a carga ao seu tempo por dia, folgas, dias até a prova e lacunas.${iaOn ? "" : " <i>(Requer IA.)</i>"}</p>
    </div></details>
    <div class="form-acoes">
      <button class="btn btn-ghost" data-action="cancelar-extrair">Cancelar</button>
      <span class="spacer"></span>
      <button class="btn ${iaOn ? "btn-ghost" : "btn-primary"}" data-action="semana-fiel" ${processando ? "disabled" : ""}>${processando ? "Processando…" : "Fiel"}</button>
      <button class="btn ${iaOn ? "btn-primary" : "btn-ghost"}" data-action="semana-adaptar" ${processando || !iaOn ? "disabled" : ""}>Adaptar à minha realidade</button>
    </div>
  </div>`;
}

// "Adicionar tarefas" da aba AVULSAS: digitar/colar (uma por linha) ou importar arquivo;
// as tarefas entram SEM dia e podem ser vinculadas a um tópico.
function extrairBoxHTML(opcoesTopico, store, texto = "", top = "", estim = "", extraindo = false) {
  const iaOn = store && store.iaDisponivel();
  // Reaplica o tópico escolhido (preserva entre "Voltar para editar").
  const opTop = `<option value="">Nenhum</option>${opcoesTopico}`.replace(
    `value="${esc(top)}"`,
    `value="${esc(top)}" selected`
  );
  return `<div class="extrair-box">
    <div class="muted small u-mb-8">Tarefas <b>avulsas</b> (sem dia): uma por linha. <b>Tempo</b> opcional no fim, ex.: <code>(45 min)</code>, <code>(1h)</code>. <b>Observação</b> opcional após <code>//</code> (ex.: <code>Ler Lei 8.112 // focar arts. 116/117</code>). ${dicaInfo(`Com IA conectada, além do “//”, a observação também é separada automaticamente da frase. Sem IA, use o “//” para separar a observação.`)}${iaOn ? "" : ' <i>(sem IA: cada linha vira uma tarefa; use “//” para a observação)</i>'}</div>
    <label>Tarefas
      <textarea id="extrair-texto" rows="4" placeholder="Ex.: Ler a Lei 8.112 // atenção aos arts. 116 e 117 (45 min)&#10;Resolver 20 questões de licitações // focar na Lei 14.133 (30 min)">${esc(texto)}</textarea>
    </label>
    <label class="drop-zona u-mb-12" data-tip="${dicaArquivo("PDF ou .txt.")}">${icone("paperclip")}<span><b>PDF ou .txt</b>: clique ou arraste</span>
      <input id="extrair-file" type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" hidden /></label>
    <div class="form-row" style="align-items:flex-end; flex-wrap:wrap; gap:10px">
      <label class="inline u-m-0">Vincular ao tópico: <select id="extrair-top">${opTop}</select></label>
      <label class="inline u-m-0" data-tip="Aplica este tempo a cada tarefa, A MENOS que a linha já traga um tempo, ex.: (50 min). Opcional; nunca interrompe nada.">Tempo p/ cada (min): <input id="extrair-estim" type="number" min="0" max="1440" placeholder="opcional" style="width:84px" value="${esc(estim)}" /></label>
    </div>
    <div class="form-acoes">
      <button class="btn btn-ghost" data-action="cancelar-extrair">Cancelar</button>
      <button class="btn btn-primary" data-action="extrair" ${extraindo ? "disabled" : ""}>${extraindo ? "Processando…" : "Revisar tarefas"}</button>
    </div>
  </div>`;
}

// REVISÃO das tarefas avulsas (v0.22 — kit src/revisao-lote.js): título, observação e tempo em
// leitura; ✎ abre só a tarefa. «Sem dia» é o estado NORMAL da avulsa (agenda-se depois, em
// Tarefas) — aparece como etiqueta neutra, não como erro. Atenção sem bloqueio: título vazio,
// tempo inválido, já está nas suas tarefas / repetida na lista (essas começam de fora).
function adAvulsas(st, lista = []) {
  const norm = (x) => String(x || "").replace(/\s+/g, " ").trim().toLowerCase();
  const abertas = new Set(st.missoes.filter((m) => !m.data && !m.feita).map((m) => norm(m.titulo)));
  const dup = (t, i, itens) => {
    const n = norm(t.titulo);
    if (!n) return "";
    if (abertas.has(n)) return "Já está nas suas tarefas";
    return itens.slice(0, i).some((x) => norm(x.titulo) === n) ? "Repetida nesta lista" : "";
  };
  return {
    singular: "tarefa",
    plural: "tarefas",
    verbo: "Adicionar",
    titulo: (t) => t.titulo,
    legenda: () => "Avulsas entram <b>sem dia</b>: você agenda depois, na Lista. Repetidas começam de fora.",
    foraInicial: (t, i, itens) => !!dup(t, i, itens),
    atencao: (t) => {
      if (!norm(t.titulo)) return "Sem título";
      if (t.estimMin != null && (t.estimMin < 0 || t.estimMin > 1440)) return "Tempo inválido";
      return "";
    },
    linha: (t, i, { modo }) => {
      const titulo = String(t.titulo || "").trim();
      const rep = dup(t, i, lista);
      return `${pvTexto(titulo ? esc(titulo) : '<span class="pv-muted">(sem título)</span>', i, modo)}
        ${String(t.observacao || "").trim() ? `<p class="pv-obs-linha">${esc(t.observacao)}</p>` : ""}
        <div class="pv-meta">
          ${t.estimMin ? `<span class="pv-chip pv-mono">${esc(fmtMin(t.estimMin))}</span>` : ""}
          <span class="pv-chip">${icone("calendar-x")} sem dia</span>
          ${rep ? `<span class="pv-chip is-dup">${icone("copy")} ${esc(rep)}</span>` : ""}
        </div>`;
    },
    editor: (t) => `<label class="pv-campo"><span>Tarefa</span><input class="pv-inp" data-k="titulo" value="${esc(t.titulo || "")}" /></label>
      <label class="pv-campo"><span>Observação (opcional)</span><textarea class="pv-inp" data-k="observacao" rows="2">${esc(t.observacao || "")}</textarea></label>
      <label class="pv-campo pv-campo-curto"><span>Tempo (min, opcional)</span><input class="pv-inp" type="number" min="0" max="1440" data-k="estimMin" value="${t.estimMin || ""}" /></label>`,
    lerEditor: (el, t) => {
      const v = (k) => el.querySelector(`[data-k="${k}"]`)?.value;
      if (v("titulo") !== undefined) t.titulo = v("titulo");
      if (v("observacao") !== undefined) t.observacao = v("observacao");
      const m = v("estimMin");
      if (m !== undefined) t.estimMin = m === "" ? null : parseInt(m, 10);
    },
  };
}

// "Adicionar tarefas" da aba SEMANA: digitar/colar (uma por linha) ou importar arquivo;
// a IA estrutura em tarefas DATADAS (detecta os dias da semana). Preview antes de aceitar.
function importPanelHTML(st, store) {
  const iaOn = store.iaDisponivel();
  return `<div class="diag-box">
    <label class="diag-disp-label" for="import-texto"><span class="lbl-info-linha">Adicionar à semana ${dicaInfo(`Dia numa linha (Segunda ou Segunda-feira. Tanto faz). Abaixo, UMA tarefa por linha (não precisa de “•”). Tempo opcional no fim entre parênteses: (50 min), (1h), (1h30). Observação opcional após “//”.`)}</span>
      <span class="muted small" style="display:block; font-weight:400; margin:2px 0 6px">
        <b>Dia:</b> uma linha só com o dia (“Segunda” ou “Segunda-feira”, tanto faz).
        <b>Tarefas:</b> uma por linha abaixo do dia (sem precisar de “•”).
        <b>Tempo:</b> opcional no fim entre parênteses, ex.: <code>(50 min)</code>, <code>(1h)</code>, <code>(1h30)</code>.
        <b>Observação:</b> opcional, depois de <code>//</code> (ex.: <code>Ler Lei 8.112 // focar arts. 116 e 117</code>).
      </span>
      <textarea id="import-texto" rows="7" placeholder="Ex.:&#10;Segunda&#10;Direito Constitucional. Princípios (50 min)&#10;20 questões de Administrativo (40 min)&#10;Revisar Lei 8.112 // atenção aos arts. 116/117&#10;Terça&#10;Resolver 15 questões de Português (30 min)&#10;Ler súmulas do STJ (1h)">${esc(importTextoSalvo)}</textarea>
    </label>
    <div class="form-row" style="align-items:flex-end; flex-wrap:wrap; gap:10px; margin-bottom:8px">
      <label class="btn btn-ghost btn-sm btn-file u-m-0" data-tip="${dicaArquivo("Carregar de um PDF ou .txt.")}">${icone("paperclip")} Importar de arquivo
        <input id="import-file" type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" hidden />
      </label>
    </div>
    <div class="import-modos muted small">
      <p class="u-m-0 u-mb-4"><b>Estruturar (fiel):</b> transforma o que você colou em tarefas exatamente como está, detectando os dias da semana. Não muda a carga nem a ordem.${iaOn ? "" : " Sem IA, cada linha vira uma tarefa solta."}</p>
      <p class="u-m-0"><b>${icone("sparkles")} Adaptar à minha realidade:</b> a IA usa o cronograma como base, mas redistribui a carga ao seu tempo por dia, às suas folgas e aos dias até a prova, priorizando suas lacunas de desempenho.${iaOn ? "" : " <i>(Requer IA conectada.)</i>"}</p>
    </div>
    <div class="form-acoes">
      <button class="btn btn-ghost" data-action="cancelar-import">Cancelar</button>
      <span class="spacer"></span>
      <button class="btn ${iaOn ? "btn-ghost" : "btn-primary"}" data-action="estruturar-import" ${importando ? "disabled" : ""} data-tip-pos="cima-dir" data-tip="Fiel ao texto: vira tarefas como você colou. Funciona sem IA.">${importando ? "Processando…" : "Estruturar (fiel)"}</button>
      <button class="btn ${iaOn ? "btn-primary" : "btn-ghost"}" data-action="adaptar-import" ${importando || !iaOn ? "disabled" : ""} data-tip-pos="cima-dir" data-tip="A IA ajusta o cronograma ao seu tempo, folgas e desempenho.">${importando ? "Processando…" : "Adaptar à minha realidade"}</button>
    </div>
  </div>`;
}

// REVISÃO do cronograma importado/adaptado (v0.21 — kit src/revisao-lote.js): a semana aparece
// COMO SEMANA — agrupada por dia, com o total de horas das tarefas incluídas em cada dia; «Sem
// dia» num grupo próprio. Incluir/fora, uma a uma, ✎ só na tarefa aberta. Mover de dia é o
// ajuste mais comum: a etiqueta do dia troca com 1 clique, sem abrir a edição.
let importPv = null; // estado da revisão; recriado quando chega um importPreview novo

function rotuloDia(d) {
  return d ? `${DIAS_SEMANA_CURTO[weekdayISO(d)]} ${fmtData(d).slice(0, 5)}` : "Sem dia";
}

function adCronograma(store, { acaoDia = "imp-dia" } = {}) {
  return {
    singular: "tarefa",
    plural: "tarefas",
    verbo: "Lançar",
    titulo: (t) => t.titulo,
    atencao: (t) => (!(t.titulo || "").trim() ? "Sem título" : ""),
    grupo: (t) => ({ chave: t.data || "~", rotulo: t.data ? `${DIAS_SEMANA[weekdayISO(t.data)]} ${fmtData(t.data).slice(0, 5)}` : "Sem dia", ordem: t.data || "9999" }),
    resumoGrupo: (ts) => {
      const min = ts.reduce((n, t) => n + (Number(t.estimMin) || 0), 0);
      return `${plural(ts.length, "tarefa", "tarefas")}${min ? ` · ${fmtMin(min)}` : ""}`;
    },
    linha: (t, i, { modo }) => {
      const cls = CAT_CLASSE[t.categoria] || "geral";
      const titulo = (t.titulo || "").trim();
      return `${pvTexto(titulo ? esc(titulo) : `<span class="pv-muted">(sem título)</span>`, i, modo)}
        ${t.simulado && t.simulado.detalhe ? `<p class="pv-sim-det${t.simulado.fora ? " pv-sim-fora" : ""}">${esc(t.simulado.detalhe)}</p>` : ""}
        ${(t.observacao || "").trim() ? `<p class="pv-obs-linha">${esc(t.observacao)}</p>` : ""}
        <div class="pv-meta">
          <span class="pv-chip"><span class="pv-dot m-${cls}" aria-hidden="true"></span>${esc(t.categoria || "Não definida")}</span>
          ${t.estimMin ? `<span class="pv-chip pv-mono">${esc(fmtMin(t.estimMin))}</span>` : ""}
          <button type="button" class="pv-chip pv-chip-acao" data-action="${acaoDia}" data-i="${i}" data-tip="Mover para outro dia" aria-label="${esc(rotuloDia(t.data))}: mover “${esc(t.titulo || "tarefa")}” para outro dia">${icone("calendar-days")} ${esc(rotuloDia(t.data))} ${icone("chevron-down")}</button>
        </div>`;
    },
    editor: (t) => {
      const dias = [{ v: "", rot: "Sem dia" }, ...store.semanaAtual().map((d) => ({ v: d, rot: rotuloDia(d) }))];
      return `<label class="pv-campo"><span>Tarefa</span><input class="pv-inp" data-k="titulo" value="${esc(t.titulo || "")}" /></label>
        <label class="pv-campo"><span>Observação (opcional)</span><textarea class="pv-inp" data-k="observacao" rows="2">${esc(t.observacao || "")}</textarea></label>
        <div class="pv-campo"><span>Dia</span>${pvOpcoesHTML("dia", dias, t.data || "").replace('class="seg pv-seg"', 'class="seg pv-seg is-quebra"')}</div>
        <div class="pv-campo"><span>Categoria</span>${pvOpcoesHTML("cat", CATEGORIAS.map((c) => ({ v: c, rot: c })), t.categoria || "Não definida").replace('class="seg pv-seg"', 'class="seg pv-seg is-quebra"')}</div>
        <label class="pv-campo pv-campo-curto"><span>Tempo (min)</span><input class="pv-inp" type="number" min="0" max="1440" data-k="estimMin" value="${t.estimMin || ""}" /></label>`;
    },
    lerEditor: (el, t) => {
      const v = (k) => el.querySelector(`[data-k="${k}"]`)?.value;
      if (v("titulo") !== undefined) t.titulo = v("titulo");
      if (v("observacao") !== undefined) t.observacao = v("observacao");
      const min = v("estimMin");
      if (min !== undefined) t.estimMin = min === "" ? null : Math.max(0, parseInt(min, 10) || 0);
      const dia = pvValorOpcao(el, "dia");
      if (dia !== null) t.data = dia || null;
      const cat = pvValorOpcao(el, "cat");
      if (cat !== null) t.categoria = cat;
    },
  };
}

function importPreviewHTML(st, store) {
  if (!importPv || importPv.ref !== importPreview) { importPv = novoPv(); importPv.ref = importPreview; }
  return `<section class="card pv-card-pagina">${pvHTML(importPreview, importPv, adCronograma(store), { voltar: "voltar-import", descartar: "descartar-import", aceitar: "aceitar-import" }, { inline: true })}</section>`;
}

// ---- AJUSTAR O PLANO (melhoria 4, v0.30b) ----
// Antes: campo numérico, um seletor e uma caixinha por disciplina. Agora: escolhas rápidas de
// tempo (ou digitar, com a mesma checagem do editor de tarefas), três botões de nível por
// disciplina com a estimativa e o motivo à vista, e «Adiar» como botão de alternar.
const TEMPOS_DIA = [60, 90, 120, 180, 240];
const NIVEIS_DIAG = [["nunca", "Nunca vi"], ["pouco", "Vi pouco"], ["domino", "Domino"]];
function novoRascunhoDiag(store) {
  const c = store.get().config;
  const est = store.estimarDiagnostico();
  const escolhidos = c.niveisDisciplina || {};
  const estimados = c.niveisEstimados || {};
  const niveis = {}, estimado = {};
  for (const d of store.get().disciplinas) {
    niveis[d.id] = escolhidos[d.id] || est.niveis[d.id] || "";
    estimado[d.id] = !escolhidos[d.id] || !!estimados[d.id];
  }
  const temDisp = (c.dispDiariaMin || 0) > 0;
  return {
    disp: temDisp ? c.dispDiariaMin : est.dispDiariaMin,
    dispEstimado: !temDisp || !!c.ritmoEstimado,
    dispOrigem: !temDisp ? (est.semHistorico ? "padrao" : "historico") : c.ritmoEstimado || null,
    dispTocado: false, dispTxt: "", dispErro: "", outroMexido: false,
    niveis, estimado, base: est.base, tocados: new Set(),
    adiadas: new Set(c.disciplinasAdiadas || []),
  };
}
// Mesma leitura do editor de tarefas (analisarTempo), com as mensagens no contexto «por dia».
function lerTempoDiag(txt) {
  const v = String(txt || "").trim();
  diagRasc.dispTxt = v;
  if (!v) {
    diagRasc.dispErro = "";
    // Apagou o que tinha: o tempo fica vazio até uma escolha válida (o valor antigo não volta).
    if (diagRasc.outroMexido) { diagRasc.disp = null; diagRasc.dispTocado = true; }
    return;
  }
  const r = analisarTempo(v);
  if (r.erro) {
    diagRasc.dispErro = /Zero/.test(r.erro) ? "Zero não é um tempo. Escolha uma opção ou digite, por exemplo, 2h30." : r.erro.replace("O tempo de uma tarefa vai até 24h.", "O tempo por dia vai até 24h.");
    return;
  }
  diagRasc.disp = r.min;
  diagRasc.dispTocado = true;
  diagRasc.dispErro = "";
}
// Atualiza no lugar o que depende do tempo (escolhas rápidas, origem, ajuda/erro), sem redesenho.
function atualizarTempoDiag(root) {
  const r = diagRasc;
  root.querySelectorAll('.diag2-tempos [data-action="diag-tempo"]').forEach((b) => {
    const on = !r.dispErro && r.disp === parseInt(b.getAttribute("data-min"), 10);
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
  });
  if (r.dispTocado) root.querySelector("#dg-tempo")?.querySelectorAll(".diag2-est, .muted").forEach((x) => x.remove());
  const aj = root.querySelector("#dg-tempo-ajuda");
  if (aj) {
    aj.textContent = r.dispErro || TEMPO_AJUDA_DIA;
    aj.classList.toggle("is-erro", !!r.dispErro);
    if (r.dispErro) aj.setAttribute("role", "alert"); else aj.removeAttribute("role");
  }
  const campo = root.querySelector("#diag-tempo-outro");
  if (campo) { if (r.dispErro) campo.setAttribute("aria-invalid", "true"); else campo.removeAttribute("aria-invalid"); }
}
const TEMPO_AJUDA_DIA = "Escolha uma opção ou digite: 45, 90 min, 2h ou 2h30.";
function motivoNivel(b) {
  if (!b || (!b.q && b.min < 1)) return "sem questões nem estudo registrados";
  const partes = [];
  if (b.q) partes.push(`${plural(b.q, "questão", "questões")}, ${Math.round((b.ok / b.q) * 100)}% de acerto`);
  if (b.min >= 1) partes.push(`${fmtMin(Math.round(b.min))} de estudo`);
  return partes.join(" · ");
}
function diagHTML(st) {
  const r = diagRasc;
  if (!r) return "";
  const presets = TEMPOS_DIA.includes(r.disp);
  const outroVal = r.dispErro || r.outroMexido ? r.dispTxt : !presets && r.disp ? fmtMin(r.disp) : "";
  const origem = r.dispTocado ? "" : r.dispEstimado
    ? `<span class="diag2-est">${icone("sparkles")} estimado</span> <span class="muted small">${r.dispOrigem === "padrao" ? "padrão: não há sessões nas últimas 4 semanas" : "média dos dias com estudo nas últimas 4 semanas"}</span>`
    : "";
  const disc = st.disciplinas.map((d) => {
    const adiada = r.adiadas.has(d.id);
    const nivel = r.niveis[d.id];
    const est = r.estimado[d.id] && !r.tocados.has(d.id);
    const nomeNivel = (NIVEIS_DIAG.find((x) => x[0] === nivel) || [])[1];
    const linha2 = adiada
      ? `<span class="muted">Adiada: fica fora do plano agora.</span>`
      : est
      ? `<span class="diag2-est">${icone("sparkles")} estimado</span> <span class="muted">${esc(motivoNivel(r.base[d.id]))}</span>`
      : `<span class="muted">${nomeNivel ? "Escolha sua" : "Sem nível"}${r.base[d.id] && r.base[d.id].q ? ` · ${esc(motivoNivel(r.base[d.id]))}` : ""}</span>`;
    return `<li class="diag2-disc${adiada ? " is-adiada" : ""}">
      <div class="diag2-disc-txt"><span class="diag2-disc-nome" id="dg-n-${d.id}">${esc(d.nome)}</span><span class="diag2-disc-motivo small">${linha2}</span></div>
      <div class="diag2-disc-ctl">
        <div class="seg seg-sm diag2-niveis" role="group" aria-labelledby="dg-n-${d.id}">
          ${NIVEIS_DIAG.map(([v, t]) => `<button type="button" class="${nivel === v ? "on" : ""}" aria-pressed="${nivel === v}" data-action="diag-nivel" data-disc="${d.id}" data-nivel="${v}" ${adiada ? "disabled" : ""}>${t}</button>`).join("")}
        </div>
        <button type="button" class="diag2-adiar${adiada ? " on" : ""}" aria-pressed="${adiada}" data-action="diag-adiar" data-disc="${d.id}" aria-label="Adiar ${esc(d.nome)}" data-tip="${adiada ? "Adiada: o plano não inclui esta disciplina. Clique para voltar." : "Tirar esta disciplina do plano por enquanto."}">${icone("circle-pause")} ${adiada ? "Adiada" : "Adiar"}</button>
      </div>
    </li>`;
  }).join("");
  return `<section class="card diag2">
    <h3 class="diag2-h">Ajustar o plano</h3>
    <p class="muted small diag2-intro">O plano usa o seu tempo por dia e o seu nível em cada disciplina. O que está como <b>estimado</b> saiu das suas questões e sessões: mude só o que não bater. Nada é gravado antes de <b>Salvar e gerar plano</b>.</p>
    <div class="diag2-bloco">
      <div class="diag2-rot" id="dg-tempo">Tempo de estudo por dia ${origem}</div>
      <div class="diag2-tempo-linha">
        <div class="seg diag2-tempos" role="group" aria-labelledby="dg-tempo">
          ${TEMPOS_DIA.map((m) => `<button type="button" class="${r.disp === m && !r.dispErro ? "on" : ""}" aria-pressed="${r.disp === m && !r.dispErro}" data-action="diag-tempo" data-min="${m}">${fmtMin(m)}</button>`).join("")}
        </div>
        <label class="diag2-outro"><span>Outro</span><input id="diag-tempo-outro" type="text" inputmode="text" autocomplete="off" value="${esc(outroVal)}" placeholder="ex.: 2h45" aria-describedby="dg-tempo-ajuda" ${r.dispErro ? 'aria-invalid="true"' : ""} /></label>
      </div>
      <p id="dg-tempo-ajuda" class="diag2-ajuda${r.dispErro ? " is-erro" : ""}" ${r.dispErro ? 'role="alert"' : ""}>${r.dispErro ? esc(r.dispErro) : TEMPO_AJUDA_DIA}</p>
    </div>
    <div class="diag2-bloco">
      <div class="diag2-rot">Seu nível em cada disciplina</div>
      <p class="muted small diag2-regra">Define quanto de estudo novo e quanto de prática o plano propõe. Estimativa: <b>Domino</b> com 5 ou mais questões e 80% de acerto; <b>Vi pouco</b> com 3 ou mais questões ou 30 min de estudo; senão, <b>Nunca vi</b>.</p>
      ${st.disciplinas.length ? `<ul class="diag2-lista">${disc}</ul>` : `<p class="muted small">Cadastre disciplinas no Edital primeiro.</p>`}
    </div>
    <div class="form-acoes">
      <button class="btn btn-ghost" data-action="cancelar-plano">Cancelar</button>
      <button class="btn btn-primary" data-action="salvar-diag-gerar">Salvar e gerar plano</button>
    </div>
  </section>`;
}

const mdLevePlano = (txt) => md(txt); // renderizador único de markdown (ui.js)

// Painel do refino da IA: comentário + ajustes ACIONÁVEIS (aceita um a um = parcial).
function refinoHTML(refino) {
  const ajustes = refino.ajustes || [];
  const descr = (a) => {
    const dia = a.dia != null && a.dia >= 0 && a.dia <= 6 ? DIAS_SEMANA_CURTO[a.dia] : null;
    if (a.acao === "remover") return `<span class="rf-acao rf-rem">${icone("minus")} Remover</span> “${esc(a.titulo)}”`;
    if (a.acao === "adicionar") return `<span class="rf-acao rf-add">${icone("plus")} Adicionar</span> “${esc(a.titulo)}”${a.categoria ? ` <span class="mini-tag">${esc(a.categoria)}</span>` : ""}${dia ? ` <span class="muted small">(${dia})</span>` : ""}`;
    if (a.acao === "mover") return `<span class="rf-acao rf-mov">${icone("corner-down-right")} Mover</span> “${esc(a.titulo)}”${dia ? ` <span class="muted small">→ ${dia}</span>` : ""}`;
    return esc(a.acao || "");
  };
  return `<div class="revtop-feedback plano-refino">
    <div class="revtop-feedback-titulo"><span class="orb orb-sm" aria-hidden="true"></span> Refino do Mentor IA <span class="selo selo-amarelo">${icone("bot")} confira</span></div>
    ${refino.comentario ? `<div class="revtop-feedback-corpo">${mdLevePlano(refino.comentario)}</div>` : ""}
    ${
      ajustes.length
        ? `<div class="rf-ajustes">
            <div class="muted small u-mt-8 u-mb-4">Ajustes sugeridos (marque os que quiser aplicar. Você pode aceitar só alguns):</div>
            <ul class="rf-lista">
              ${ajustes.map((a, i) => `<li class="rf-item"><input type="checkbox" class="rf-cb" data-i="${i}" /><span class="rf-txt">${descr(a)}</span>${a.motivo ? `<span class="rf-motivo muted small">${esc(a.motivo)}</span>` : ""}</li>`).join("")}
            </ul>
            <button class="btn btn-primary btn-sm" data-action="aplicar-refino" data-tip-pos="cima-esq" data-tip="Aplica só os ajustes marcados ao plano (recusar = não marcar nada).">Aplicar ajustes selecionados</button>
          </div>`
        : `<p class="muted small u-mt-8">A IA não sugeriu mudanças: o plano já está equilibrado.</p>`
    }
  </div>`;
}

// Aviso que acompanha o plano montado com estimativas: diz de onde vieram e leva à grade.
function avisoEstimativaHTML(st) {
  const est = st.config.niveisEstimados || {};
  const n = Object.keys(est).length;
  if (!n) return "";
  const ritmo = st.config.ritmoEstimado === "padrao"
    ? `<b>${fmtMin(st.config.dispDiariaMin || 0)} por dia</b> (padrão: não há sessões registradas nas últimas 4 semanas)`
    : st.config.ritmoEstimado === "historico"
    ? `o seu ritmo de <b>${fmtMin(st.config.dispDiariaMin || 0)} por dia</b> (média das últimas 4 semanas)`
    : `o seu ritmo de <b>${fmtMin(st.config.dispDiariaMin || 0)} por dia</b>`;
  return `<div class="plano-estimado small">${icone("sparkles")} Montei com ${ritmo} e o nível de ${n === st.disciplinas.length ? "cada disciplina" : `${n} disciplinas`} <b>estimado</b> pelas suas questões e sessões. <button type="button" class="lnk" data-action="corrigir-diag">Ajustar o plano</button></div>`;
}

// PLANO SEMANAL GERADO («Montar a semana», v0.22 — kit src/revisao-lote.js). Mesma revisão do
// cronograma (por dia, total das incluídas, mover de dia pela etiqueta, ✎ na tarefa) + o «Por
// quê» de cada tarefa em uma linha. O topo virou UMA faixa (cobertura, prova, dias × tempo/dia);
// o resto (ritmo, já agendados, adiadas, sobra) fica recolhido em «Como montei».
let planoPv = null;

function adPlano(store) {
  const base = adCronograma(store, { acaoDia: "plano-dia" });
  return {
    ...base,
    verbo: "Aceitar",
    legenda: () => "Proposta do Mentor: desmarque o que não quiser, mova de dia pela etiqueta ou ajuste pelo ícone de editar. Nada entra na semana antes de Aceitar.",
    rotuloPe: (n, total, incl) => {
      const min = incl.reduce((s, t) => s + (Number(t.estimMin) || 0), 0);
      return n ? `Aceitar ${plural(n, "tarefa", "tarefas")}${min ? ` · ${fmtMin(min)}` : ""}` : "Aceitar";
    },
  };
}

function previewHTML(st, store) {
  const p = planoPreview;
  const macro = p.macro;
  const semanasRestantes = macro.diasProva && macro.diasProva > 0 ? Math.ceil(macro.diasProva / 7) : null;
  const pct = macro.coberturaPct || 0;
  const ritmo = macro.ritmo ? `${macro.ritmo.minPorPagina != null ? `~${String(macro.ritmo.minPorPagina).replace(".", ",")} min/página` : "leitura no padrão (registre páginas nas sessões)"} · ~${Math.round(macro.ritmo.segPorQuestao / 6) / 10 > 0 ? String(Math.round(macro.ritmo.segPorQuestao / 6) / 10).replace(".", ",") : "2,5"} min/questão${macro.ritmo.proprioQuestoes ? "" : " (padrão)"}` : "";
  const detalhes = [
    ritmo ? `${icone("gauge")} Ritmo: ${ritmo}` : "",
    macro.jaAgendados ? `${icone("calendar-check")} ${plural(macro.jaAgendados, "tópico já tem", "tópicos já têm")} tarefa nesta semana (não repeti)` : "",
    macro.sobra > 0 ? `${icone("corner-down-right")} ${plural(macro.sobra, "tarefa", "tarefas")} ${macro.sobra === 1 ? "fica" : "ficam"} para as próximas semanas` : "",
    macro.adiadas && macro.adiadas.length ? `${icone("pause")} Adiadas (fora do plano): ${esc(macro.adiadas.join(", "))}` : "",
    // Reta final (v0.30d): o que o plano fez com o simulado e com a semana da prova.
    macro.semanaFinal ? `${icone("flame")} Semana da prova: só revisão e refazer erros (sem estudo novo nem simulado)` : "",
    macro.simulado ? `${icone("clipboard-list")} Simulado da semana em ${esc(fmtData(macro.simulado.dia))}: o dia com mais tempo livre` : "",
    macro.simuladoMotivo ? `${icone("clipboard-list")} ${esc(macro.simuladoMotivo)}` : "",
  ].filter(Boolean);
  const faixa = `<div class="plano-faixa">
      ${macro.totalTopicos
        ? `<div class="plano-faixa-cob" data-tip="Tópico concluído = estudado e com o ciclo fechado no Edital. É o que mede o quanto do edital já foi vencido.">
            <span class="pmc-barra" aria-hidden="true"><span class="pmc-fill" style="width:${pct}%"></span></span>
            <span>Edital: <b class="pv-mono">${macro.cobertos}</b> de <b class="pv-mono">${macro.totalTopicos}</b> tópicos concluídos</span>
          </div>`
        : `<span class="plano-faixa-kpi pv-muted">${icone("library")} Edital sem tópicos ainda</span>`}
      <span class="plano-faixa-kpi">${icone("calendar")} ${macro.dataProva ? `Prova em <b class="pv-mono">${macro.diasProva}</b> ${macro.diasProva === 1 ? "dia" : "dias"}${semanasRestantes ? ` <span class="pv-muted">(~${plural(semanasRestantes, "semana", "semanas")})</span>` : ""}` : "Sem data de prova"}</span>
      <span class="plano-faixa-kpi">${icone("calendar-days")} <b class="pv-mono">${macro.diasEstudo}</b> ${macro.diasEstudo === 1 ? "dia" : "dias"} × ~${fmtMin(macro.capDiaMin)}</span>
      <span class="pv-sp"></span>
      <button class="btn btn-ghost btn-sm" data-action="refazer-diag" data-tip-pos="cima-dir" data-tip="Reabrir tempo/dia e níveis por disciplina.">${icone("sliders-horizontal")} Diagnóstico</button>
      <button class="btn btn-ghost btn-sm" data-action="refinar-plano" ${refinandoPlano ? "disabled" : ""} data-tip-pos="cima-dir" data-tip="A IA comenta o equilíbrio do plano e sugere ajustes.">${icone("sparkles")} ${refinandoPlano ? "Analisando…" : "Refinar com IA"}</button>
    </div>
    ${detalhes.length ? `<details class="plano-como"><summary>${icone("info")} Como montei</summary><ul>${detalhes.map((d) => `<li>${d}</li>`).join("")}</ul></details>` : ""}`;
  if (!p.itens.length) {
    return `<section class="card pv-card-pagina plano-vazio">${avisoEstimativaHTML(st)}${faixa}${planoPreview.semDiaPorProva
      ? `<p class="muted">Não sobrou dia de estudo antes da prova nesta semana: o plano não põe tarefas no dia da prova nem depois dele. Boa prova!</p>`
      : planoPreview.semDiaUtil
      ? `<p class="muted">Não sobrou nenhum dia útil nesta semana: todos os dias restantes estão marcados como folga ou feriado. Ajuste em <b>Configurações</b>, ou espere a semana virar.</p>`
      : `<p class="muted">Sem tarefas a sugerir agora (tudo concluído/dominado, ou faltam tópicos/relevância no Edital). Cadastre tópicos e marque os "que mais caem" no Edital.</p>`}
      <div class="form-acoes"><span class="spacer"></span><button class="btn btn-ghost" data-action="descartar-plano">Fechar</button></div></section>`;
  }
  // A seleção do kit É o planoDescartados (o mesmo Set): refino e aceitar continuam lendo dele.
  if (!planoPv || planoPv.ref !== p.itens || planoPv.fora !== planoDescartados) { planoPv = novoPv(); planoPv.ref = p.itens; planoPv.fora = planoDescartados; }
  return `<section class="card pv-card-pagina">
    ${avisoEstimativaHTML(st)}
    ${faixa}
    ${planoRefino ? refinoHTML(planoRefino) : ""}
    ${pvHTML(p.itens, planoPv, adPlano(store), { voltar: null, descartar: "descartar-plano", aceitar: "aceitar-plano" }, { inline: true })}
  </section>`;
}

// ---- Visão "Soltas": a lista livre de sempre, restrita às tarefas sem dia. ----
function soltasViewHTML(st, iaOn = false) {
  const soltas = st.missoes.filter((m) => !m.data);
  const pendentes = soltas.filter((m) => !m.concluida);
  const concluidas = soltas.filter((m) => m.concluida);
  return `
    ${soltas.length ? `    <div class="missoes-barra">
      <span class="missoes-stats muted">${plural(pendentes.length, "pendente", "pendentes")} · ${plural(concluidas.length, "concluída", "concluídas")}</span>
      <span class="spacer"></span>
      <div class="seg seg-sm" role="group" aria-label="Ordenar as avulsas">${[["custom", "Minha ordem"], ["disciplina", "Disciplina"], ["categoria", "Categoria"], ["alfabetica", "A–Z"]].map(([v, r]) => `<button type="button" class="${missSort === v ? "on" : ""}" aria-pressed="${missSort === v}" data-action="miss-ordem" data-ordem="${v}">${r}</button>`).join("")}</div>
    </div>` : ""}
    ${
      soltas.length
        ? pendentes.length
          ? missoesHTML(st, pendentes, missSort)
          : `<p class="muted" style="padding:10px 0">Nenhuma tarefa avulsa pendente.</p>`
        : vazio(
            "Nenhuma avulsa\nAvulsas são tarefas sem dia: entram aqui e você agenda quando quiser.",
            `<button class="btn btn-add" data-action="toggle-extrair">${icone("square-pen")} Adicionar tarefas</button>
             <button class="btn btn-soft" data-action="toggle-replan">${icone("wand-sparkles")} Sugerir avulsas</button>`,
            ""
          )
    }
    ${
      concluidas.length
        ? `<div class="concluidas-head">
            <button class="lnk" data-action="toggle-concluidas">${mostrarConcluidas ? icone("chevron-down") : icone("chevron-right")} ${icone("check")} Concluídas (${concluidas.length})</button>
            <span class="spacer"></span>
            <button class="btn btn-ghost btn-sm" data-action="limpar-concluidas">${icone("trash-2")} Limpar concluídas</button>
          </div>
          ${mostrarConcluidas ? missoesHTML(st, concluidas, missSort) : ""}`
        : ""
    }`;
}

// ---- Visão "Tarefas" (redesign C13, PR 8): as tarefas DATADAS da semana numa lista contínua,
// com a mesma linha da Semana (diaItemHTML: concluir, mover, editar, remover). A data vira
// metadado; ordena por data (padrão), disciplina ou categoria. Pendentes primeiro; as concluídas
// aparecem com o mesmo «Concluídas» da lista de avulsas. As sem data vêm logo abaixo.
function tarefasDatadasHTML(st, store) {
  const semana = store.semanaAtual();
  const diasMover = semana
    .filter((dd) => !store.diaEhFolga(weekdayISO(dd), dd))
    .map((dd) => ({ data: dd, label: `${DIAS_SEMANA_CURTO[weekdayISO(dd)]} ${dd.slice(8, 10)}/${dd.slice(5, 7)}` }));
  const hoje = todayISO();
  const itens = semana.flatMap((d) => store.tarefasDoDia(d).map((it) => ({ ...it, data: it.data || d })));
  const discDe = (it) => { const t = st.topicos.find((x) => x.id === it.topicoId); const d = t && st.disciplinas.find((x) => x.id === t.disciplinaId); return d ? d.nome : "~"; };
  const ordem = {
    data: (a, b) => a.data.localeCompare(b.data),
    disciplina: (a, b) => discDe(a).localeCompare(discDe(b), "pt-BR") || a.data.localeCompare(b.data),
    categoria: (a, b) => String(a.categoria || "~").localeCompare(String(b.categoria || "~"), "pt-BR") || a.data.localeCompare(b.data),
  }[tarefasSort] || ((a, b) => a.data.localeCompare(b.data));
  const pend = itens.filter((it) => !it.concluida).sort(ordem);
  const feitas = itens.filter((it) => it.concluida).sort(ordem);
  const rotData = (d) => `${DIAS_SEMANA_CURTO[weekdayISO(d)]} ${d.slice(8, 10)}/${d.slice(5, 7)}${d === hoje ? " · hoje" : ""}`;
  const linha = (it) => diaItemHTML(st, { ...it, rotuloData: rotData(it.data) }, diasMover);
  const seg = (v, rot) => `<button type="button" class="${tarefasSort === v ? "on" : ""}" aria-pressed="${tarefasSort === v}" data-action="tarefas-ordem" data-ordem="${v}">${rot}</button>`;
  return `<section class="tarefas-datadas">
    <div class="tarefas-barra">
      <h3>Nesta semana <span class="muted small">${plural(pend.length, "pendente", "pendentes")} · as mesmas do quadro Semana</span></h3>
      <span class="spacer"></span>
      <div class="seg seg-sm" role="group" aria-label="Ordenar as tarefas da semana">${seg("data", "Data")}${seg("disciplina", "Disciplina")}${seg("categoria", "Categoria")}</div>
    </div>
    ${pend.length ? `<ul class="dia-itens">${pend.map(linha).join("")}</ul>` : `<p class="muted small">Nada pendente nesta semana. Adicione tarefas ou peça ao Mentor para montar a semana.</p>`}
    ${feitas.length ? `<button class="lnk tarefas-feitas" data-action="toggle-concluidas">${mostrarConcluidas ? icone("chevron-down") : icone("chevron-right")} ${icone("check")} ${plural(feitas.length, "concluída", "concluídas")} nesta semana</button>
      ${mostrarConcluidas ? `<ul class="dia-itens">${feitas.map(linha).join("")}</ul>` : ""}` : ""}
  </section>`;
}

// ---- Visão "Semana": grade Seg→Dom da semana corrente + rotina recorrente. ----
function semanaViewHTML(st, store) {
  const semana = store.semanaAtual();
  const semDataPend = st.missoes.filter((m) => !m.data && !m.concluida).length;
  const hoje = todayISO();
  // Dias-destino para "mover para…" no toque: dias da semana que NÃO são folga (espelha o alvo do arrastar).
  const diasMover = semana
    .filter((dd) => !store.diaEhFolga(weekdayISO(dd), dd))
    .map((dd) => ({ data: dd, label: `${DIAS_SEMANA_CURTO[weekdayISO(dd)]} ${dd.slice(8, 10)}/${dd.slice(5, 7)}` }));
  const grid = semana
    .map((d) => {
      const wd = weekdayISO(d);
      const [, mm, dd] = d.split("-");
      const ehHoje = d === hoje;
      const folga = store.diaEhFolga(wd, d); // `d` é a data ISO; `dd` acima é só o dia do mês

      // Dia de folga: faixa enxuta, sem tarefas, com link para reativar (na própria linha).
      if (folga) {
        return `<div class="dia-linha dia-folga ${ehHoje ? "dia-hoje" : ""}">
          <div class="dia-rotulo dr-${wd}">
            <div class="dia-rot-top"><b>${DIAS_SEMANA_CURTO[wd]}</b> <span class="muted small">${dd}/${mm}</span></div>
            ${ehHoje ? `<span class="dia-tag">hoje</span>` : ""}
            <button class="lnk dia-folga-btn" data-action="toggle-folga" data-dia="${wd}" data-tip-pos="cima-esq" data-tip="Desmarcar a folga: volta a ser dia de estudo e reaparece na agenda.">estudar neste dia</button>
          </div>
          <div class="dia-conteudo">
            <span class="folga-rotulo">${icone("moon")} Dia de folga <span class="muted small">(sem estudo)</span></span>
          </div>
        </div>`;
      }

      const itens = store.tarefasDoDia(d);
      const totDia = itens.filter((it) => !it.concluida).reduce((a, it) => a + (it.estimMin || 0), 0);
      // Rótulo do dia (esquerda): dia, data, [hoje], tempo sugerido, + tarefa, folga — empilhados.
      const rotulo = `<div class="dia-rotulo dr-${wd}">
          <div class="dia-rot-top"><b>${DIAS_SEMANA_CURTO[wd]}</b> <span class="muted small">${dd}/${mm}</span></div>
          ${ehHoje ? `<span class="dia-tag">hoje</span>` : ""}
          ${totDia > 0 ? `<span class="dia-tempo muted small" data-tip="Tempo sugerido para o dia (estimativa, não é cobrança).">≈ ${fmtMin(totDia)}</span>` : ""}
          <button class="lnk dia-add" data-action="abrir-add-dia" data-data="${d}">Adicionar tarefa</button>
          <button class="lnk dia-folga-set" data-action="toggle-folga" data-dia="${wd}" data-tip-pos="cima-esq" data-tip="Marcar ${DIAS_SEMANA[wd]} como dia de folga (some da agenda). Para desmarcar depois, use 'estudar neste dia' no próprio dia.">${icone("moon")} folga</button>
        </div>`;
      return `<div class="dia-linha ${ehHoje ? "dia-hoje" : ""}" data-dia-data="${d}">
        ${rotulo}
        <div class="dia-conteudo">
          ${
            addDiaForm === d
              ? `<div class="add-dia-box">${editorTarefaHTML(st, { chave: `dia:${d}`, salvar: "add-dia", cancelar: "cancelar-add-dia", dados: `data-data="${d}"`, rotuloSalvar: "Adicionar", placeholder: `Tarefa para ${DIAS_SEMANA[wd].toLowerCase()}` })}</div>`
              : ""
          }
          ${
            itens.length
              ? (() => {
                  // Ordem dentro do dia (v0.30c): posição entre as tarefas com dia (rotina fica fixa).
                  const datadas = itens.filter((x) => x.tipo === "missao").map((x) => x.id);
                  return `<ul class="dia-itens">${itens.map((it) => diaItemHTML(st, it, diasMover, it.tipo === "missao" ? { pos: datadas.indexOf(it.id) + 1, total: datadas.length, temRotina: itens.some((x) => x.tipo !== "missao") } : null)).join("")}</ul>`;
                })()
              : addDiaForm === d
                ? ""
                : `<button class="dia-vazio-add" data-action="abrir-add-dia" data-data="${d}" data-tip="Adicionar uma tarefa neste dia.">Nada planejado. Adicionar tarefa</button>`
          }
        </div>
      </div>`;
    })
    .join("");
  const nRot = st.rotinas.filter((r) => r.ativa !== false).length;
  return `
    ${semDataPend ? `<button class="lnk sem-data-link" data-action="ver-soltas">${icone("calendar-x")} ${plural(semDataPend, "avulsa", "avulsas")} (sem dia) · ver na Lista</button>` : ""}
    <div class="semana-lista">${grid}</div>
    ${depoisDaSemanaHTML(st, semana)}
    <div class="rotina-head">
      <button class="lnk lnk-acao" data-action="toggle-rotina-painel" aria-expanded="${mostrarRotina}">${mostrarRotina ? icone("chevron-down") : icone("chevron-right")} Rotina semanal${nRot ? ` <span class="rot-n">${nRot}</span>` : ""}</button>
      <span class="muted small">repete toda semana, no mesmo dia</span>
    </div>
    ${mostrarRotina ? rotinaPainelHTML(st) : ""}`;
}

// Frente 72: tarefas com dia DEPOIS desta semana (ex.: no domingo, o Mentor agenda para segunda). A grade é só a
// semana corrente e a Lista só as sem dia: sem isto, elas não apareciam em lugar nenhum até a semana chegar.
const DEPOIS_MAX = 20;
function depoisDaSemanaHTML(st, semana) {
  const fim = semana[semana.length - 1];
  const itens = st.missoes.filter((m) => m.data && m.data > fim && !m.concluida).sort((a, b) => a.data.localeCompare(b.data) || (a.ordem || 0) - (b.ordem || 0));
  if (!itens.length) return "";
  const li = (m) => {
    const [, mm, dd] = m.data.split("-");
    // Auditoria F70–F72 (L11): as mesmas ações essenciais da semana — concluir e escolher outro dia.
    return `<li class="plan-depois-it" data-foco-id="${m.id}">${checkConcluido({ on: false, rotulo: m.titulo, acao: "toggle-miss", dados: { id: m.id }, classe: "missao-check" })}<span class="plan-depois-dia">${DIAS_SEMANA_CURTO[weekdayISO(m.data)]} ${dd}/${mm}</span><span class="plan-depois-tit">${esc(m.titulo)}</span>${m.estimMin ? `<span class="plan-depois-min">${fmtMin(m.estimMin)}</span>` : ""}<span class="plan-depois-acoes"><button class="mover-btn miss-agendar" data-action="agendar-miss" data-id="${m.id}" data-tip="Escolher outro dia" aria-label="Escolher outro dia: ${esc(m.titulo)}">${icone("calendar-plus")}</button><button class="mover-btn mover-del" data-action="del-miss" data-id="${m.id}" data-tip="Remover tarefa" aria-label="Remover a tarefa">${icone("x")}</button></span></li>`;
  };
  const resto = itens.length - DEPOIS_MAX;
  return `<section class="plan-depois" aria-labelledby="plan-depois-h">
    <h3 id="plan-depois-h" class="plan-depois-h">Depois desta semana <span class="rot-n">${itens.length}</span></h3>
    <ul class="plan-depois-lista">${itens.slice(0, DEPOIS_MAX).map(li).join("")}</ul>
    ${resto > 0 ? `<p class="muted small u-m-0">e mais ${plural(resto, "tarefa", "tarefas")} adiante.</p>` : ""}
  </section>`;
}

// Seletor "mover para…" que só aparece no TOQUE (CSS .dia-mover-sel): dias-destino da semana,
// exceto o dia atual da tarefa. É a alternativa ao arrastar-entre-dias no celular.
function diasMoverSelectHTML(it, diasMover) {
  if (!Array.isArray(diasMover)) return "";
  const outros = diasMover.filter((x) => x.data !== it.data);
  if (!outros.length) return "";
  return `<select class="dia-mover-sel" data-id="${it.id}" data-tip="Mover para outro dia" aria-label="Mover para outro dia">
    <option value="" selected>mover…</option>
    ${outros.map((x) => `<option value="${x.data}">${esc(x.label)}</option>`).join("")}
  </select>`;
}

// ---- EDITOR DE TAREFA (v0.28) ----
// Um só editor para editar (tarefa com dia ou avulsa), adicionar num dia e montar a rotina.
// Antes eram quatro formulários diferentes (campos com rótulo, selects largos, «salvar» em link).
// Agora: o título e a observação são texto; categoria, tópico, tempo (e o dia, na rotina) viram
// pílulas numa linha; as ações ficam no rodapé, com o principal à direita. Enter salva, Esc
// cancela. Enquanto edita, a linha não mostra o quadradinho de concluir nem os botões da tarefa:
// editar não conclui nada por engano. `data-sem-rerender` segura o redesenho em segundo plano.
// chave: "edit:<id>" | "dia:<data ISO>" | "rotina:nova" | "rotina:<id>"
function editorTarefaHTML(st, { chave, titulo = "", comentario = "", categoria = "Não definida", topicoId = "", estimMin = "", dia = null, salvar, cancelar, rotuloSalvar = "Salvar", remover = null, dados = "", placeholder = "O que fazer" }) {
  const cls = CAT_CLASSE[categoria] || "geral";
  const ajudaId = "ted-aj-" + String(chave).replace(/[^a-z0-9]/gi, "-");
  const catOpts = CATEGORIAS.map((c) => `<option value="${c}" ${c === categoria ? "selected" : ""}>${c === "Não definida" ? "Sem categoria" : c}</option>`).join("");
  const topOpts = `<option value="">Sem tópico</option>` + st.topicos.map((tt) => `<option value="${tt.id}" ${tt.id === topicoId ? "selected" : ""}>${esc(nomeTopico(st, tt))}</option>`).join("");
  let diasHTML = "";
  if (dia !== null) {
    const folga = st.config.diasFolga || [];
    const disp = [1, 2, 3, 4, 5, 6, 0].filter((d) => !folga.includes(d) || d === Number(dia));
    diasHTML = `<div class="ted-dias" role="radiogroup" aria-label="Dia da semana em que se repete">
        ${disp.map((d) => `<button type="button" class="ted-dia-btn${d === Number(dia) ? " on" : ""}" role="radio" aria-checked="${d === Number(dia)}" aria-label="${DIAS_SEMANA[d]}" data-action="ted-dia" data-dia="${d}">${DIAS_SEMANA_CURTO[d]}</button>`).join("")}
        <input type="hidden" class="ted-dia" value="${Number(dia)}" />
      </div>`;
  }
  return `<div class="ted" data-ted="${esc(chave)}" data-sem-rerender>
    <input class="ted-titulo" value="${esc(titulo)}" placeholder="${esc(placeholder)}" aria-label="Título da tarefa" maxlength="300" />
    <textarea class="ted-obs" rows="1" placeholder="Observação (opcional): orientação, link da aula, páginas" aria-label="Observação da tarefa">${esc(comentario || "")}</textarea>
    ${diasHTML}
    <div class="ted-props">
      <label class="ted-prop"><i class="cat-dot cd-${cls}" aria-hidden="true"></i><select class="ted-cat" aria-label="Categoria">${catOpts}</select></label>
      <label class="ted-prop ted-prop-top">${icone("book-open")}<select class="ted-top" aria-label="Tópico">${topOpts}</select></label>
      <label class="ted-prop ted-prop-tempo">${icone("clock-3")}<input type="text" class="ted-estim" value="${estimMin ? fmtMin(estimMin) : ""}" placeholder="tempo" autocomplete="off" spellcheck="false" maxlength="12" aria-label="Tempo sugerido (opcional)" aria-describedby="${ajudaId}" /></label>
    </div>
    <p class="ted-ajuda" id="${ajudaId}" aria-live="polite">${TEMPO_AJUDA}</p>
    <div class="ted-rodape">
      ${remover ? `<button type="button" class="lnk lnk-danger ted-remover" data-action="${remover.acao}" ${remover.dados || ""}>${icone("trash-2")} Remover</button>` : ""}
      <span class="sp"></span>
      <button type="button" class="btn btn-ghost btn-sm" data-action="${cancelar}" ${dados}>Cancelar</button>
      <button type="button" class="btn btn-primary btn-sm ted-ok" data-action="${salvar}" ${dados}>${rotuloSalvar}</button>
    </div>
  </div>`;
}
// Tempo sugerido DIGITADO (v0.28b; na v0.28 era uma lista fechada e o usuário não conseguia pôr
// o tempo que queria). Aceita «45», «45 min», «1h», «1h30», «1h 30min», «1:30», «1,5h».
// Nada é ajustado em silêncio (revisão da v0.28b): «1h90» não vira 2h30, mais de 24h não é
// cortado para 24h e zero não passa por tempo. Esses casos são recusados com o motivo.
// analisarTempo devolve { min } (min null = vazio, sem tempo) ou { erro } com a explicação.
export const TEMPO_MAX = 1440;
export function analisarTempo(txt) {
  const t = String(txt || "").trim().toLowerCase().replace(/\s+/g, "");
  if (!t) return { min: null };
  let m, min = null;
  if ((m = /^(\d{1,5})(m|min|mins|minutos?)?$/.exec(t))) min = +m[1];
  else if ((m = /^(\d{1,3})(?:h|:)(\d{1,2})?(?:m|min)?$/.exec(t))) {
    if (m[2] !== undefined && +m[2] > 59) return { erro: "Depois da hora, os minutos vão até 59. Para 2h30, escreva 2h30 ou 150." };
    min = +m[1] * 60 + (+m[2] || 0);
  } else if ((m = /^(\d{1,3})[,.](\d{1,2})h$/.exec(t))) min = Math.round(parseFloat(m[1] + "." + m[2]) * 60);
  else return { erro: "Não entendi o tempo. Use, por exemplo, 45, 90 min, 1h ou 1h30." };
  if (min === 0) return { erro: "Zero não é um tempo. Deixe em branco para a tarefa ficar sem tempo." };
  if (min > TEMPO_MAX) return { erro: "O tempo de uma tarefa vai até 24h." };
  return { min };
}
// Minutos, null (vazio = sem tempo) ou NaN (recusado: o motivo vem de analisarTempo).
export function lerTempo(txt) {
  const r = analisarTempo(txt);
  return r.erro ? NaN : r.min;
}
// O editor tem `data-sem-rerender` (a gravação em segundo plano não apaga o que se digita). Ao
// salvar, adicionar ou remover, o foco ainda está nele (Enter, clique em Salvar): sem soltá-lo
// antes de gravar, a guarda adiaria o redesenho e o editor ficaria na tela depois de salvo.
function soltarFoco() {
  const ae = document.activeElement;
  if (ae && ae.closest && ae.closest(".ted") && typeof ae.blur === "function") ae.blur();
}
// Tempo que não deu para entender: avisa com exemplos e volta o foco ao campo, sem gravar nada.
// O motivo aparece ESCRITO dentro do editor, logo abaixo das pílulas (antes era um aviso
// flutuante, e a dica longa do campo cobria o editor no celular).
const TEMPO_AJUDA = "Tempo: 45, 90 min, 1h ou 1h30. Em branco, sem tempo.";
function mostrarErroTempo(ed, msg) {
  const aj = ed && ed.querySelector(".ted-ajuda");
  if (!aj) return;
  ed.querySelector(".ted-prop-tempo")?.classList.toggle("ted-prop-erro", !!msg);
  ed.querySelector(".ted-estim")?.setAttribute("aria-invalid", msg ? "true" : "false");
  aj.classList.toggle("ted-ajuda-erro", !!msg);
  aj.textContent = msg || TEMPO_AJUDA;
}
function tempoInvalido(root, chave) {
  const ed = root.querySelector(`.ted[data-ted="${CSS.escape(chave)}"]`);
  const c = ed && ed.querySelector(".ted-estim");
  if (!c) return;
  mostrarErroTempo(ed, analisarTempo(c.value).erro || "Não entendi o tempo.");
  c.focus(); c.select();
}
// Lê o editor pela chave. Devolve null se não estiver na tela.
function lerEditor(root, chave) {
  const ed = root.querySelector(`.ted[data-ted="${CSS.escape(chave)}"]`);
  if (!ed) return null;
  const v = (s) => ed.querySelector(s)?.value ?? "";
  return { titulo: v(".ted-titulo").trim(), comentario: v(".ted-obs").trim(), categoria: v(".ted-cat") || "Não definida", topicoId: v(".ted-top") || null, estimMin: lerTempo(v(".ted-estim")), dia: ed.querySelector(".ted-dia") ? v(".ted-dia") : null };
}

function diaItemHTML(st, it, diasMover, ordem = null) {
  const cls = CAT_CLASSE[it.categoria] || "geral";
  // Edição (só tarefas datadas, tipo "missao"): o editor ocupa a linha inteira.
  if (it.tipo === "missao" && missEdit.has(it.id)) {
    const m = st.missoes.find((x) => x.id === it.id) || it;
    return `<li class="dia-item m-${cls} dia-item-editando" data-id="${it.id}">
      ${editorTarefaHTML(st, { chave: `edit:${it.id}`, titulo: m.titulo, comentario: m.comentario, categoria: m.categoria, topicoId: m.topicoId, estimMin: m.estimMin, salvar: "salvar-edit", cancelar: "cancelar-edit", dados: `data-id="${it.id}"`, remover: { acao: "del-dia-miss", dados: `data-id="${it.id}"` } })}
    </li>`;
  }
  // Só tarefas datadas (missao) são arrastáveis entre dias; ocorrências de rotina ficam fixas.
  const arrastavel = it.tipo === "missao";
  // Redesign PR 2: a tarefa é uma LINHA (grade), não uma pílula. O título ocupa a coluna do meio
  // inteira e quebra por palavra; tempo e categoria descem para a linha de metadados; as ações
  // ficam numa coluna própria. No toque/celular as ações vão para o menu «⋯» — antes, o seletor
  // «mover…» dentro da pílula espremia o título até uma letra por linha.
  const meta = [it.rotuloData ? esc(it.rotuloData) : "", it.estimMin ? `≈ ${fmtMin(it.estimMin)}` : "", it.categoria && it.categoria !== "Não definida" ? esc(it.categoria) : "",
    it.simulado && !it.concluida ? `<button type="button" class="lnk lnk-acao dia-sim-abrir" data-action="abrir-simulado" data-prova="${esc(it.simulado.provaId || "")}" data-fmt="${it.simulado.formato === "ce" ? "ce" : "mc"}" data-n="${Number(it.simulado.n) || 0}">Abrir em Simulados →</button>` : ""].filter(Boolean).join(" · ");
  const acoes = it.tipo === "rotina"
    ? `<span class="rot-badge" role="img" data-tip="Tarefa da sua rotina semanal (gerencie abaixo)" aria-label="Tarefa da rotina semanal">${icone("repeat-2")}</span>`
    : `<span class="dia-item-acoes">
         <button class="mover-btn dia-edit" data-action="edit-titulo" data-id="${it.id}" data-tip="Editar a tarefa" aria-label="Editar a tarefa">${icone("square-pen")}</button>
         <button class="mover-btn mover-del dia-del" data-action="del-dia-miss" data-id="${it.id}" data-tip="Remover tarefa" aria-label="Remover a tarefa">${icone("x")}</button>
       </span>
       <details class="dia-mais">
         <summary class="dia-mais-btn" aria-label="Mais ações: mover, editar, remover">${icone("ellipsis")}</summary>
         <div class="dia-mais-menu">
           ${diasMoverSelectHTML(it, diasMover)}
           ${ordem && ordem.total > 1 ? `${ordem.pos > 1 ? `<button class="lnk" data-action="dia-ordem" data-id="${it.id}" data-delta="-1">${icone("chevron-up")} Subir no dia</button>` : ""}
           ${ordem.pos < ordem.total ? `<button class="lnk" data-action="dia-ordem" data-id="${it.id}" data-delta="1">${icone("chevron-down")} Descer no dia</button>` : ""}
           <p class="dia-mais-nota">${ordem.temRotina ? "A ordem vale entre as tarefas agendadas; a rotina fica fixa no topo." : "A ordem vale entre as tarefas agendadas do dia."}</p>` : ""}
           <button class="lnk" data-action="edit-titulo" data-id="${it.id}">${icone("square-pen")} Editar</button>
           <button class="lnk lnk-danger" data-action="del-dia-miss" data-id="${it.id}">${icone("x")} Remover</button>
         </div>
       </details>`;
  return `<li class="dia-item m-${cls} ${it.concluida ? "feito" : ""} ${arrastavel ? "arrastavel" : ""}" data-id="${it.id}" ${arrastavel ? `draggable="true"` : ""}>
    ${arrastavel ? `<span class="dia-grip" data-tip="${ordem ? "Arraste para mudar a ordem no dia ou para outro dia. Teclado: Alt+↑ / Alt+↓" : "Arraste para outro dia"}" aria-hidden="true">${icone("grip-vertical")}</span>` : `<span class="dia-grip-vazio" aria-hidden="true"></span>`}
    <span class="dia-chk">${checkConcluido({ on: !!it.concluida, rotulo: it.titulo, acao: "toggle-dia-item", dados: { tipo: it.tipo, id: it.id, data: it.data, ...(ordem && ordem.total > 1 ? { ordem: `${ordem.pos}/${ordem.total}` } : {}) }, classe: "missao-check" + (ordem && ordem.total > 1 ? " tem-atalho" : "") })}</span>
    <span class="dia-item-corpo"><span class="dia-item-txt">${esc(it.titulo)}</span>${meta ? `<span class="dia-item-meta">${meta}</span>` : ""}${it.comentario ? notaHTML(it, missComentAberto.has(it.id)) : ""}</span>
    ${acoes}
  </li>`;
}

// Rotina semanal (v0.28): uma lista leve (dia, tarefa, detalhes) com editar e remover por item, e
// «Adicionar à rotina» que abre o mesmo editor das tarefas, com o dia em pílulas. Antes era um
// cartão dentro do cartão, com seis campos empilhados sempre abertos.
function rotinaPainelHTML(st) {
  // Não oferecer dias marcados como folga (a rotina não cai em dia de folga).
  const folga = st.config.diasFolga || [];
  const diasDisp = [1, 2, 3, 4, 5, 6, 0].filter((d) => !folga.includes(d));
  const semDias = diasDisp.length === 0;
  const ativas = st.rotinas
    .filter((r) => r.ativa !== false)
    .slice()
    .sort((a, b) => ((a.dia + 6) % 7) - ((b.dia + 6) % 7) || (a.criadoEm || "").localeCompare(b.criadoEm || ""));
  const item = (r) => {
    const cls = CAT_CLASSE[r.categoria] || "geral";
    if (rotinaEdit === r.id) {
      return `<li class="rot-item rot-editando m-${cls}">${editorTarefaHTML(st, { chave: `rotina:${r.id}`, titulo: r.titulo, comentario: r.comentario, categoria: r.categoria, topicoId: r.topicoId, estimMin: r.estimMin, dia: r.dia, salvar: "salvar-rotina", cancelar: "rotina-cancelar", dados: `data-id="${r.id}"`, remover: { acao: "del-rotina", dados: `data-id="${r.id}"` } })}</li>`;
    }
    const top = r.topicoId ? nomeTopicoCurto(st, r.topicoId) : "";
    const meta = [r.estimMin ? `≈ ${fmtMin(r.estimMin)}` : "", r.categoria && r.categoria !== "Não definida" ? esc(r.categoria) : "", top ? esc(top) : ""].filter(Boolean).join(" · ");
    return `<li class="rot-item m-${cls}">
      <span class="rot-dia" aria-label="${DIAS_SEMANA[r.dia]}">${DIAS_SEMANA_CURTO[r.dia]}</span>
      <span class="rot-corpo"><span class="rot-tit">${esc(r.titulo)}</span>${meta ? `<span class="rot-meta">${meta}</span>` : ""}</span>
      <span class="rot-acoes">
        <button class="mover-btn" data-action="rotina-editar" data-id="${r.id}" data-tip="Editar" aria-label="Editar: ${esc(r.titulo)}">${icone("square-pen")}</button>
        <button class="mover-btn mover-del" data-action="del-rotina" data-id="${r.id}" data-tip="Remover da rotina" aria-label="Remover da rotina: ${esc(r.titulo)}">${icone("x")}</button>
      </span>
    </li>`;
  };
  const novo = semDias
    ? `<p class="muted small rot-vazio">Todos os dias estão marcados como folga. Reative ao menos um dia (na agenda ou em Configurações ▸ Dias de estudo) para criar uma rotina.</p>`
    : rotinaEdit === "nova"
      ? `<div class="rot-novo">${editorTarefaHTML(st, { chave: "rotina:nova", dia: diasDisp[0], salvar: "add-rotina", cancelar: "rotina-cancelar", rotuloSalvar: "Adicionar à rotina", placeholder: "Ex.: Revisar flashcards do dia" })}</div>`
      : `<button class="lnk lnk-acao rot-add" data-action="rotina-nova">${icone("plus")} Adicionar à rotina</button>`;
  return `<div class="rot-painel">
    ${ativas.length ? `<ul class="rot-lista">${ativas.map(item).join("")}</ul>` : `<p class="muted small rot-vazio">Nada na rotina ainda. Ela serve para o que você faz toda semana no mesmo dia: aparece sozinha na agenda.</p>`}
    ${novo}
  </div>`;
}

// Lista ÚNICA de tarefas (ordem livre); a categoria é uma etiqueta no item.
// sortMode: "custom" (minha ordem, com ↑/↓) | "categoria" | "alfabetica" | "disciplina".
function missoesHTML(st, missoes, sortMode) {
  const lista = [...missoes];
  if (sortMode === "categoria") {
    lista.sort((a, b) => (ORDEM_CAT[a.categoria] ?? 9) - (ORDEM_CAT[b.categoria] ?? 9) || (a.ordem ?? 0) - (b.ordem ?? 0));
  } else if (sortMode === "alfabetica") {
    lista.sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));
  } else if (sortMode === "disciplina") {
    const disc = (m) => {
      const t = m.topicoId ? st.topicos.find((x) => x.id === m.topicoId) : null;
      const d = t ? st.disciplinas.find((x) => x.id === t.disciplinaId) : null;
      return d ? d.nome : "zzz";
    };
    lista.sort((a, b) => disc(a).localeCompare(disc(b), "pt-BR") || (a.ordem ?? 0) - (b.ordem ?? 0));
  } else {
    lista.sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
  }

  const podeReordenar = sortMode === "custom";
  const itensHTML = lista
    .map((m, i) => {
      const cls = CAT_CLASSE[m.categoria] || "geral";
      const t = m.topicoId ? st.topicos.find((x) => x.id === m.topicoId) : null;
      const d = t ? st.disciplinas.find((x) => x.id === t.disciplinaId) : null;
      const vinc = t ? `${d ? d.nome + " · " : ""}${t.nome}` : null;
      // v0.28: em edição, a linha é só o editor. Antes o quadradinho de concluir continuava à
      // esquerda e Agendar/Editar/Remover à direita: um toque no quadradinho concluía a tarefa,
      // que pulava para «Concluídas» com o editor aberto.
      if (missEdit.has(m.id)) {
        return `<li class="missao-item missao-editando m-${cls}" data-id="${m.id}" data-foco-id="${m.id}">
          ${editorTarefaHTML(st, { chave: `edit:${m.id}`, titulo: m.titulo, comentario: m.comentario, categoria: m.categoria, topicoId: m.topicoId, estimMin: m.estimMin, salvar: "salvar-edit", cancelar: "cancelar-edit", dados: `data-id="${m.id}"`, remover: { acao: "del-miss", dados: `data-id="${m.id}"` } })}
        </li>`;
      }
      const arrastavel = podeReordenar;
      return `<li class="missao-item m-${cls} ${arrastavel ? "arrastavel" : ""}" data-id="${m.id}" data-foco-id="${m.id}" ${arrastavel ? `draggable="true"` : ""}>
        ${arrastavel ? `<span class="dia-grip miss-grip" tabindex="0" role="button" data-id="${m.id}" data-tip="Arraste para reordenar (ou use as setas do teclado)" aria-label="Reordenar ${esc(m.titulo)}: setas para cima e para baixo">${icone("grip-vertical")}</span>` : ""}
        ${checkConcluido({ on: !!m.concluida, rotulo: m.titulo, acao: "toggle-miss", dados: { id: m.id }, classe: "missao-check" })}
        <div class="missao-corpo">
          <div class="missao-titulo-linha">
            <span class="missao-titulo ${m.concluida ? "feito" : ""}">${esc(m.titulo)}</span>
            ${m.estimMin ? `<span class="tarefa-tempo muted small" data-tip="Tempo só sugerido: nunca interrompe nada.">≈ ${fmtMin(m.estimMin)}</span>` : ""}
            ${vinc ? `<span class="tag-topico" data-tip="Tópico vinculado">${esc(vinc)}</span>` : ""}
          </div>
          ${missComent.has(m.id) || !m.comentario ? "" : notaHTML(m, missComentAberto.has(m.id))}
          ${
            missComent.has(m.id)
              ? `<div class="missao-coment-edit">
                  <textarea class="miss-coment-input" data-id="${m.id}" rows="2" placeholder="Ex.: ler a Lei X. Atenção ao art. tal">${esc(m.comentario || "")}</textarea>
                  <div class="missao-coment-acoes">
                    <button class="lnk" data-action="salvar-coment" data-id="${m.id}">salvar</button>
                    <button class="lnk" data-action="cancelar-coment" data-id="${m.id}">cancelar</button>
                  </div>
                </div>`
              : ""
          }
        </div>
        <div class="missao-acoes">
          ${
            arrastavel
              ? `<button class="lnk toque-reord" data-action="miss-sobe" data-id="${m.id}" ${i === 0 ? "disabled" : ""} data-tip="Subir" data-tip-pos="cima-dir">${icone("chevron-up")}</button>
                 <button class="lnk toque-reord" data-action="miss-desce" data-id="${m.id}" ${i === lista.length - 1 ? "disabled" : ""} data-tip="Descer" data-tip-pos="cima-dir">${icone("chevron-down")}</button>`
              : ""
          }
          ${!m.concluida ? `<button class="mover-btn miss-agendar" data-action="agendar-miss" data-id="${m.id}" data-tip="Agendar: escolher um dia" aria-label="Agendar: ${esc(m.titulo)}">${icone("calendar-plus")}<span class="rot-l">Agendar</span></button>` : ""}
          <button class="mover-btn" data-action="edit-titulo" data-id="${m.id}" data-tip="Editar a tarefa" aria-label="Editar a tarefa">${icone("square-pen")}</button>
          <button class="mover-btn mover-del" data-action="del-miss" data-id="${m.id}" data-tip="Remover tarefa" aria-label="Remover a tarefa">${icone("x")}</button>
        </div>
      </li>`;
    })
    .join("");
  return `<ul class="lista-missoes">${itensHTML}</ul>`;
}

// Sobe/desce (toque) uma tarefa AVULSA uma posição, reusando reordenarMissao (o mesmo
// reordenamento do arrastar: "inserir ANTES de X"). Subir = inserir antes do anterior;
// descer = inserir o próximo antes de mim (equivale a descer uma posição).
function moverAvulsaOrdem(store, id, dir) {
  const m = store.get().missoes.find((x) => x.id === id);
  if (!m) return;
  const lista = store
    .get()
    .missoes.filter((x) => !x.data && x.concluida === m.concluida)
    .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
  const idx = lista.findIndex((x) => x.id === id);
  if (idx < 0) return;
  if (dir === -1) {
    if (idx > 0) store.reordenarMissao(id, lista[idx - 1].id);
  } else if (idx < lista.length - 1) {
    store.reordenarMissao(lista[idx + 1].id, id);
  }
}

function nomeTopico(st, t) {
  const d = st.disciplinas.find((x) => x.id === t.disciplinaId);
  return `${d ? d.nome + " · " : ""}${t.nome}`;
}
function nomeTopicoCurto(st, id) {
  const t = st.topicos.find((x) => x.id === id);
  return t ? t.nome : "";
}

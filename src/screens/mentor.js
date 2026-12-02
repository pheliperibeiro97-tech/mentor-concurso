// Mentor PROATIVO: olha todo o progresso (panorama offline determinístico) e, com a
// IA conectada, propõe um PLANO de ações concretas — metas, missões, flashcards,
// questões e anotações de erro. Nada é aplicado sem APROVAÇÃO (checkbox + botão).
// É o ponto onde o sistema conversa consigo mesmo: lê sessões, erros, observações,
// cobertura, prova e metas, e devolve ações que voltam para as outras telas.
import { bindActions, toast, header, avisoIA, seloBadge, imprimir, botaoImprimir, vazio, skeletonDoc, plural, revelarTexto, md, pedirTexto, confirmar } from "../ui.js";
import { NATUREZAS, USOS } from "../memoria-aluno.js";
import { aplicarItensDoPlano, NIVEIS, TIPOS_PLANO } from "../autonomia.js";
import { esc, fmtMin, humanizarErroIA } from "../util.js";
import { icone } from "../icones.js";
import { FASES } from "../ciclo.js";

let plano = null; // resultado da última análise da IA (aguardando aprovação)
let analiseStreamPlano = null; // objeto-plano cuja análise já foi "digitada" (stream 1x por análise)
let memoriaAtualizadaEm = "";
let memEditando = null; // v0.24: item da memória em edição na linha
// Redesign C13 (PR 7): quais seções recolhidas estão abertas (sobrevive a app.refresh()).
const secoesAbertas = new Set(); // dia da última atualização da memória nesta sessão (Onda 5)

export default function renderMentor(root, app) {
  const { store } = app;
  // Hidrata o plano persistido (ex.: a auto-análise semanal rodou no boot, antes de o
  // usuário abrir esta aba) — assim as sugestões aparecem mesmo sem ter clicado.
  if (plano == null) plano = store.get().config.mentorPlano || null;
  // Memória do aluno: o que os dados mostram e o que venceu, recalculado 1x por dia de uso.
  const hojeMem = new Date().toISOString().slice(0, 10);
  if (memoriaAtualizadaEm !== hojeMem) { memoriaAtualizadaEm = hojeMem; store.atualizarMemoriaAluno(); }
  const snap = store.snapshotMentor();
  const pontos = store.pontosAtencao();
  const ocultas = store.atencaoOcultas();
  const iaOn = store.iaDisponivel();
  const diasAnalise = store.diasDesdeAnaliseMentor();
  // A análise "nasce" com o texto digitando (stream) 1x por análise; nas re-renderizações
  // (aplicar itens, etc.) o texto já aparece inteiro. Respeita reduced-motion (via revelarTexto).
  const streamAnalise = !!(plano && plano.analise && analiseStreamPlano !== plano);

  const recs = store.recomendacoesComEficacia ? store.recomendacoesComEficacia() : [];
  const memPend = store.memoriaAluno().filter((i) => i.status === "vigente" && i.natureza === "inferencia" && !i.confirmado).length;
  const nivelAut = (NIVEIS[store.get().config.mentorAutonomia || "assistido"] || {}).nome || "";
  const secao = (id, titulo, resumo, corpo) => corpo ? `<details class="mentor-sec" data-sec="${id}"${secoesAbertas.has(id) ? " open" : ""}>
      <summary><span class="mentor-sec-chev" aria-hidden="true">${icone("chevron-right")}</span><span class="mentor-sec-tit">${titulo}</span>${resumo ? `<span class="mentor-sec-res">${resumo}</span>` : ""}</summary>
      <div class="mentor-sec-corpo">${corpo}</div>
    </details>` : "";
  const ultima = diasAnalise === null ? "Ainda sem análise" : diasAnalise <= 0 ? "Análise de hoje" : `Última análise há ${plural(diasAnalise, "dia", "dias")}${diasAnalise >= 7 ? " · vale reanalisar" : ""}`;

  root.innerHTML = `
    <div class="mentor-layout">
      <div class="mentor-col">
        <div class="page-head mentor-head">
          <div>
            <div class="hoje-data">${iaOn ? `${esc(ultima)} · gerada pela IA` : "Mentor IA desligado"}</div>
            <h1>Mentor</h1>
          </div>
          <div class="mentor-head-acoes">
            ${iaOn
              ? `<button class="btn" data-action="analisar" aria-label="${plano ? "Reanalisar" : "Analisar meu progresso"}" data-tip="A IA lê o seu progresso e sugere metas, tarefas, flashcards, questões, resumos e leituras para você aprovar.">${plano ? `${icone("refresh-cw")} <span class="rot-l">Reanalisar</span>` : `${icone("sparkles")} <span class="rot-l">Analisar meu progresso</span>`}</button>`
              : `<button class="btn" data-action="ir-kpi" data-rota="config" aria-label="Conectar uma IA">${icone("settings")} <span class="rot-l">Conectar uma IA</span></button>`}
            ${botaoImprimir()}
          </div>
        </div>

        ${iaOn ? "" : `<div class="mentor-sem-ia" role="status"><span class="msi-ico">${icone("plug")}</span><span class="msi-txt"><b>Sem IA conectada.</b> A análise nova precisa de uma IA; o Gemini tem chave gratuita.${plano ? " O último plano salvo continua abaixo." : ""}</span><button class="lnk msi-acao" data-action="ir-kpi" data-rota="config">Conectar →</button></div>`}

        <div id="mentor-plano-slot">${
          plano
            ? planoHTML(plano, streamAnalise, store)
            : iaOn
            ? vazio(
                "Pronto para sua primeira análise\nO mentor lê o seu progresso e propõe metas, tarefas, flashcards, questões e anotações, cada uma com seu selo de origem. Você aprova o que quiser antes de aplicar.",
                `<button class="btn btn-primary" data-action="analisar">${icone("sparkles")} Analisar meu progresso</button>`,
                icone("search")
              )
            : ""
        }</div>

        <div class="mentor-secoes">
          ${secao("panorama", "Panorama", `${plural(pontos.length, "ponto de atenção", "pontos de atenção")}`, panoramaHTML(snap, pontos, ocultas))}
          ${secao("memoria", "O que o Mentor sabe de você", memPend ? plural(memPend, "hipótese para confirmar", "hipóteses para confirmar") : "", memoriaHTML(store))}
          ${secao("historico", "Histórico de sugestões", recs.length ? `${recs.length} · você seguiu ${recs.filter((r) => r.decisao === "seguida").length}` : "", recomendacoesHTML(store))}
          ${secao("autonomia", "Quanto o Mentor faz sozinho", esc(nivelAut), autonomiaHTML(store))}
        </div>
      </div>
    </div>`;

  // Seções recolhidas: lembra o que está aberto.
  root.querySelectorAll("details.mentor-sec").forEach((d) => d.addEventListener("toggle", () => {
    if (d.open) secoesAbertas.add(d.dataset.sec); else secoesAbertas.delete(d.dataset.sec);
  }));
  // Conversa ancorada (≥1200 px): o mesmo #chat-panel numa coluna à direita (chat.js).
  const mqLargo = window.matchMedia("(min-width: 1201px)");
  const ancorar = () => { if (app.ancorarChat) app.ancorarChat(mqLargo.matches); };
  ancorar();
  mqLargo.addEventListener("change", ancorar);

  // Fase 3: abrir a tela COM plano = plano visto (apaga o selo "plano novo" da barra).
  if (plano && store.marcarPlanoVisto) store.marcarPlanoVisto();

  bindActions(root, {
    imprimir: () => imprimir("Mentor IA: Mentor Concurso", printMentor(snap, pontos, plano)),
    "adiar-atencao": (el) => {
      store.adiarAtencao(el.getAttribute("data-key"), parseInt(el.getAttribute("data-dias"), 10) || 7);
      toast("Ponto adiado. Volta em 7 dias.");
    },
    "dispensar-atencao": (el) => {
      store.adiarAtencao(el.getAttribute("data-key"), "sempre");
      toast("Ponto dispensado. Reative quando quiser.");
    },
    "reativar-atencao": () => {
      store.reativarAtencoes();
      toast("Pontos de atenção reexibidos.");
    },
    "reexibir-um": (el) => {
      store.reativarAtencao(el.getAttribute("data-key"));
      toast("Ponto reexibido.");
    },
    "excluir-atencao": (el) => {
      store.adiarAtencao(el.getAttribute("data-key"), "sempre");
      toast("Ponto dispensado de vez.");
    },
    "ponto-acao": (el) => {
      const rota = el.getAttribute("data-rota");
      const disc = el.getAttribute("data-disc");
      const aba = el.getAttribute("data-aba");
      const params = {};
      if (disc) params.focoDisciplinaId = disc;
      if (aba) params.aba = aba;
      app.navigate(rota, params);
    },
    "ir-kpi": (el) => app.navigate(el.getAttribute("data-rota")),
    conversar: () => { if (app.perguntarNoChat) app.perguntarNoChat(); },
    analisar: async (el) => {
      if (!store.iaDisponivel()) return avisoIA(app, "A análise do mentor");
      el.disabled = true;
      el.classList.add("is-generating");
      el.textContent = "Analisando…";
      el.setAttribute("aria-label", "Analisando…"); // o rótulo fixo («Reanalisar») não bate com o texto visível
      el.setAttribute("aria-busy", "true");
      toast("O mentor está analisando todo o seu progresso…");
      // Esqueleto do plano "nascendo" enquanto a IA responde (em vez de tela parada).
      const slot = document.getElementById("mentor-plano-slot");
      if (slot) slot.innerHTML = `<div class="card">${skeletonDoc(6)}</div>`;
      try {
        plano = await store.analisarComMentor();
        app.refresh();
      } catch (e) {
        toast(humanizarErroIA(e), "erro");
        // C14: re-renderiza em vez de esvaziar o slot — antes, uma falha de rede apagava da tela
        // o último plano salvo (o esqueleto tinha tomado o lugar dele) até a próxima navegação.
        app.refresh();
      }
    },
    // Fase 2: fio de conversa — abre o chat do Mentor com o plano no contexto da pergunta.
    "perguntar-plano": () => {
      if (!plano) return;
      const missoes = ((plano.acoes && plano.acoes.missoes) || [])
        .slice(0, 5)
        .map((m) => (m && m.titulo) || m)
        .filter(Boolean)
        .join("; ");
      const resumo = [plano.analise ? `Análise: ${String(plano.analise).slice(0, 400)}` : "", missoes]
        .filter(Boolean)
        .join(" · ");
      if (app.perguntarNoChat) app.perguntarNoChat(`Sobre o plano que você me sugeriu (${resumo.slice(0, 500)}): por que essas prioridades? O que devo fazer primeiro amanhã?`);
    },
    "descartar-plano": () => {
      // Descartar o plano inteiro também é uma decisão: as tarefas ficam como recusadas.
      registrarTarefasDoPlano(store, plano, () => false, (nome) => { const t = store.acharTopicoPorNome(nome); return t ? t.id : null; });
      plano = null;
      store.setMentorPlano(null);
      app.refresh();
    },
    "aplicar-plano": () => aplicar(root, app),
    // v0.24 (M2): o plano chega DESMARCADO; um clique marca (ou desmarca) tudo.
    "sel-todos-plano": (el) => {
      const cbs = [...root.querySelectorAll(".mentor-item input.ap")];
      const marcar = cbs.some((c) => !c.checked);
      cbs.forEach((c) => { c.checked = marcar; });
      el.textContent = marcar ? "Desmarcar todos" : "Selecionar todos";
    },
    // ---- Autonomia (Onda 5) ----
    "aut-nivel": (el) => { store.setConfig({ mentorAutonomia: el.dataset.nivel }); toast(`Autonomia: ${NIVEIS[el.dataset.nivel].nome}.`, "ok"); app.refresh(); },
    "aut-tipo": (el) => {
      const atual = new Set(store.get().config.mentorAutoTipos || ["missoes"]);
      if (el.checked) atual.add(el.dataset.tipo); else atual.delete(el.dataset.tipo);
      store.setConfig({ mentorAutoTipos: [...atual] });
    },
    "aut-desfazer": (el) => {
      const n = store.desfazerAcaoAutomatica(el.dataset.id);
      toast(n ? "Desfeito: o que o Mentor aplicou foi removido." : "Nada a desfazer.", n ? "ok" : "erro");
      app.refresh();
    },
    // ---- Memória do aluno (Onda 5) ----
    "mem-add": () => {
      const texto = (root.querySelector("#mem-texto")?.value || "").trim();
      const natureza = root.querySelector("#mem-natureza")?.value === "temporario" ? "temporario" : "declarado";
      const validoAte = root.querySelector("#mem-ate input")?.value || null;
      try {
        store.addMemoria({ texto, natureza, validoAte });
        toast("Guardado. O Mentor passa a considerar isso.", "ok");
      } catch (e) { return toast(e.message, "erro"); }
      app.refresh();
    },
    "mem-confirmar": (el) => { store.confirmarMemoria(el.dataset.id, true); toast("Confirmado: agora é um fato para o Mentor.", "ok"); app.refresh(); },
    "mem-rejeitar": (el) => { store.confirmarMemoria(el.dataset.id, false); toast("Certo: o Mentor não vai mais supor isso.", "ok"); app.refresh(); },
    // v0.24 (M4): corrigir abre a edição NA LINHA: texto, «vale sempre / só por um tempo» e data.
    "mem-corrigir": (el) => { memEditando = el.dataset.id; app.refresh(); },
    "mem-cancelar": () => { memEditando = null; app.refresh(); },
    "mem-salvar": (el) => {
      const li = el.closest(".mem-item");
      const texto = li.querySelector(".mem-ed-txt").value;
      const nat = li.querySelector(".mem-ed-nat")?.value;
      const ate = li.querySelector(".mem-ed-ate input")?.value || null;
      if (nat === "temporario" && !ate) return toast("Diga até quando isso vale.", "erro");
      if (!store.editarMemoria(el.dataset.id, { texto, natureza: nat, validoAte: nat === "temporario" ? ate : undefined })) return toast("Escreva algo para guardar.", "erro");
      memEditando = null;
      toast("Corrigido.", "ok");
      app.refresh();
    },
    "mem-apagar": async (el) => {
      if (!(await confirmar("Apagar isto do que o Mentor sabe de você? Ele deixa de considerar e, se veio dos seus dados, não volta a sugerir."))) return;
      store.apagarMemoria(el.dataset.id);
      app.refresh();
    },
  });

  root.querySelectorAll(".mem-ed-nat").forEach((sel) => sel.addEventListener("change", () => {
    const l = sel.closest(".mem-item").querySelector(".mem-ed-ate");
    if (l) l.hidden = sel.value !== "temporario";
  }));
  // Memória: a data só aparece para "Só por um tempo".
  root.querySelector("#mem-natureza")?.addEventListener("change", (e) => {
    const d = root.querySelector("#mem-ate");
    if (d) d.style.display = e.target.value === "temporario" ? "" : "none";
  });

  // Stream do texto da análise ("digitando") na 1ª pintura pós-análise; 1x por análise.
  if (streamAnalise) {
    const alvo = root.querySelector(".mentor-analise-txt");
    if (alvo) revelarTexto(alvo, plano.analise, { aoFim: () => { alvo.innerHTML = md(plano.analise); } });
    analiseStreamPlano = plano;
  }

  // Auto-disparo da reanálise quando se chega aqui pelo "Refazer meu plano" (Hoje).
  if (app.params && app.params.autoAnalisar) {
    app.params.autoAnalisar = null;
    if (store.iaDisponivel()) root.querySelector('[data-action="analisar"]')?.click();
    else avisoIA(app, "A análise do mentor");
  }

  return () => {
    mqLargo.removeEventListener("change", ancorar);
    if (app.ancorarChat) app.ancorarChat(false);
  };
}

// ---------- Autonomia do Mentor (Onda 5) ----------
function autonomiaHTML(store) {
  const cfg = store.get().config;
  const nivel = cfg.mentorAutonomia || "assistido";
  const tipos = new Set(cfg.mentorAutoTipos || ["missoes"]);
  const hist = store.acoesAutomaticas().slice(0, 8);
  const data = (iso) => String(iso).slice(0, 16).replace("T", " ").split(" ")[0].split("-").reverse().join("/");
  return `<section class="card mentor-autonomia">
    <div class="plano-h"><h2 class="mentor-sec-t">${icone("sliders-horizontal")} Quanto o Mentor faz sozinho</h2></div>
    <div class="aut-niveis" role="radiogroup" aria-label="Nível de autonomia">
      ${Object.entries(NIVEIS).map(([k, v]) => `<button type="button" role="radio" aria-checked="${k === nivel}" class="aut-nivel${k === nivel ? " on" : ""}" data-action="aut-nivel" data-nivel="${k}"><b>${esc(v.nome)}</b><span class="small muted">${esc(v.desc)}</span></button>`).join("")}
    </div>
    ${nivel === "autonomo" ? `<div class="aut-tipos small"><span class="muted">Pode aplicar sozinho:</span> ${Object.entries(TIPOS_PLANO).map(([k, v]) => `<label class="inline"><input type="checkbox" data-action="aut-tipo" data-tipo="${k}" ${tipos.has(k) ? "checked" : ""}/> ${esc(v)}</label>`).join(" ")}</div>` : ""}
    ${hist.length ? `<div class="aut-hist u-mt-8"><div class="small"><b>O que o Mentor aplicou sozinho</b></div><ul class="mem-lista">${hist.map((h) => `<li class="mem-item"><span class="small">${data(h.em)} · ${h.criados.length} ${h.criados.length === 1 ? "item" : "itens"} (${[...new Set(h.criados.map((c) => TIPOS_PLANO[c.tipo]))].map(esc).join(", ")})${h.resumo ? ` · <span class="muted">${esc(h.resumo)}</span>` : ""}</span>
        <span class="small">${h.desfeitaEm ? `<span class="muted">desfeito em ${data(h.desfeitaEm)}</span>` : `<button type="button" class="lnk" data-action="aut-desfazer" data-id="${esc(h.id)}">desfazer</button>`}</span></li>`).join("")}</ul></div>` : ""}
  </section>`;
}

// ---------- Recomendações: histórico e eficácia (Onda 5) ----------
// As tarefas de um plano viram recomendações (seguidas ou recusadas), com o porquê e o
// acerto do tópico naquele momento. O resultado é dito como INDÍCIO (src/recomendacoes.js).
function registrarTarefasDoPlano(store, p, foiSeguida, topId) {
  const missoes = (p && p.acoes && p.acoes.missoes) || [];
  if (!missoes.length || !store.registrarRecomendacoes) return;
  store.registrarRecomendacoes(missoes.map((m, i) => ({
    titulo: m.titulo,
    topicoId: m.topico ? topId(m.topico) : null,
    justificativa: m.porque || (p.analise ? String(p.analise).slice(0, 200) : null),
    seguida: !!foiSeguida(i),
  })));
}
const ROTULO_EFICACIA = {
  "indicio-melhora": ["trending-up", "indício de que ajudou"],
  "indicio-piora": ["trending-down", "indício de piora"],
  "sem-diferenca": ["minus", "sem diferença clara"],
  "amostra-pequena": ["hourglass", "ainda sem amostra"],
  "sem-topico": ["minus", "sem tópico para medir"],
  "sem-base": ["minus", "sem base anterior"],
};
function recomendacoesHTML(store) {
  const recs = store.recomendacoesComEficacia ? store.recomendacoesComEficacia() : [];
  if (!recs.length) return "";
  const data = (iso) => String(iso).slice(0, 10).split("-").reverse().join("/");
  const seguidas = recs.filter((r) => r.decisao === "seguida").length;
  void seguidas;
  return `<div class="mentor-recs">
      <p class="muted small">Cada tarefa que o Mentor propôs, se você seguiu, e o que aconteceu no tópico depois. É <b>indício</b>, não prova: compara com tópicos de dificuldade parecida no mesmo período e não conclui nada com menos de 10 questões.</p>
      <ul class="mem-lista">${recs.slice(0, 40).map((r) => {
        const [ic, rot] = ROTULO_EFICACIA[r.eficacia.estado] || ["minus", ""];
        return `<li class="mem-item">
          <span class="mem-txt"><b>${esc(r.titulo)}</b> <span class="rec-decisao rec-${r.decisao}">${r.decisao === "seguida" ? "seguida" : "recusada"}</span></span>
          <span class="muted small">${data(r.em)}${r.topicoNome ? ` · ${esc(String(r.topicoNome).slice(0, 80))}` : ""}${r.contexto && r.contexto.acerto !== null && r.contexto.acerto !== undefined ? ` · na época: ${r.contexto.acerto}% em ${r.contexto.questoes} questões` : ""}</span>
          ${r.justificativa ? `<span class="small">Por quê: ${esc(r.justificativa)}</span>` : ""}
          <span class="small rec-efic rec-${r.eficacia.estado}">${icone(ic)} <b>${esc(rot)}.</b> ${esc(r.eficacia.texto)}</span>
        </li>`;
      }).join("")}</ul>
  </div>`;
}

// ---------- "O que o Mentor sabe de você" (Onda 5) ----------
// Cada item mostra a natureza (você disse / seus dados mostram / o Mentor acha / por um tempo)
// e dá para corrigir e apagar. Hipótese só vira fato com «Confirmar».
function memoriaHTML(store) {
  const itens = store.memoriaAluno();
  const data = (iso) => (iso ? String(iso).slice(0, 10).split("-").reverse().join("/") : "");
  const acoes = (it) => `${it.natureza !== "observado" ? `<button type="button" class="lnk" data-action="mem-corrigir" data-id="${esc(it.id)}">corrigir</button> · ` : ""}<button type="button" class="lnk" data-action="mem-apagar" data-id="${esc(it.id)}">apagar</button>`;
  const linha = (it) => memEditando === it.id ? `<li class="mem-item mem-editando">
      <input class="input mem-ed-txt" type="text" maxlength="300" value="${esc(it.texto)}" aria-label="Texto" />
      ${it.natureza === "declarado" || it.natureza === "temporario" ? `<div class="mem-ed-linha">
        <select class="input mem-ed-nat" aria-label="Por quanto tempo vale"><option value="declarado"${it.natureza === "declarado" ? " selected" : ""}>Vale sempre</option><option value="temporario"${it.natureza === "temporario" ? " selected" : ""}>Só por um tempo</option></select>
        <label class="small mem-ed-ate"${it.natureza === "temporario" ? "" : " hidden"}>até <input type="date" class="input" value="${esc(it.validoAte || "")}" /></label>
        <span class="sp"></span>
        <button type="button" class="btn btn-ghost btn-sm" data-action="mem-cancelar">Cancelar</button>
        <button type="button" class="btn btn-primary btn-sm" data-action="mem-salvar" data-id="${esc(it.id)}">Salvar</button>
      </div>` : `<div class="mem-ed-linha"><span class="sp"></span><button type="button" class="btn btn-ghost btn-sm" data-action="mem-cancelar">Cancelar</button><button type="button" class="btn btn-primary btn-sm" data-action="mem-salvar" data-id="${esc(it.id)}">Salvar</button></div>`}
    </li>` : `<li class="mem-item">
      <span class="mem-txt">${esc(it.texto)}</span>
      <span class="muted small mem-meta">${it.natureza === "temporario" && it.validoAte ? `até ${data(it.validoAte)} · ` : ""}${it.natureza === "observado" ? `atualizado em ${data(it.atualizadoEm)}` : `desde ${data(it.criadoEm)}`}${it.status === "desatualizado" && it.motivo ? ` · <b>desatualizado:</b> ${esc(it.motivo)}` : ""} · ${acoes(it)}</span>
    </li>`;
  const vigentes = itens.filter((i) => i.status === "vigente");
  const pendentes = vigentes.filter((i) => i.natureza === "inferencia" && !i.confirmado);
  const grupoDe = (nat) => vigentes.filter((i) => i.natureza === nat && !(nat === "inferencia" && !i.confirmado));
  const antigos = itens.filter((i) => i.status === "desatualizado");
  const grupos = ["declarado", "observado", "inferencia", "temporario"]
    .map((nat) => [nat, grupoDe(nat)])
    .filter(([, l]) => l.length)
    .map(([nat, l]) => `<div class="mem-grupo"><div class="mem-grupo-t">${icone(NATUREZAS[nat].icone)} ${esc(nat === "inferencia" ? "O Mentor deduziu e você confirmou" : NATUREZAS[nat].nome)}</div><ul class="mem-lista">${l.map(linha).join("")}</ul></div>`)
    .join("");
  return `<section class="card mentor-memoria" data-mem>
    <div class="plano-h"><h2 class="mentor-sec-t">${icone("brain")} O que o Mentor sabe de você</h2><span class="muted small mentor-sec-sub">usado em: ${USOS.join(", ")}</span></div>
    ${pendentes.length ? `<div class="mem-pendentes">${pendentes.map((it) => `<div class="mem-pendente">${icone("sparkles")} <span><b>O Mentor acha:</b> ${esc(it.texto)}</span>
        <span class="mem-pendente-acoes"><button type="button" class="btn btn-soft btn-sm" data-action="mem-confirmar" data-id="${esc(it.id)}">Confirmar</button><button type="button" class="btn btn-ghost btn-sm" data-action="mem-rejeitar" data-id="${esc(it.id)}">Não é bem assim</button></span></div>`).join("")}
      <p class="muted small u-m-0">Enquanto você não confirma, o Mentor trata isso como hipótese, nunca como fato.</p></div>` : ""}
    ${grupos || `<p class="muted small">O Mentor ainda não sabe nada sobre você além dos números. Conte abaixo o que ajuda a montar o seu estudo (rotina, horários, trabalho, uma semana diferente).</p>`}
    ${antigos.length ? `<details class="mem-antigos"><summary class="muted small">Desatualizados (${antigos.length}): não vão mais para o Mentor</summary><ul class="mem-lista">${antigos.map(linha).join("")}</ul></details>` : ""}
    <div class="mem-novo u-mt-8">
      <label class="sr-only" for="mem-texto">Conte algo ao Mentor</label>
      <input id="mem-texto" class="input" type="text" maxlength="300" placeholder="Conte algo ao Mentor: «trabalho até as 18 h», «estudo 2 h por dia», «viajo esta semana»…" />
      <select id="mem-natureza" class="input mem-natureza" aria-label="Por quanto tempo vale">
        <option value="declarado">Vale sempre</option>
        <option value="temporario">Só por um tempo</option>
      </select>
      <label id="mem-ate" class="small mem-ate" style="display:none">até <input type="date" class="input" /></label>
      <button type="button" class="btn btn-primary" data-action="mem-add">Guardar</button>
    </div>
  </section>`;
}

// ---------- panorama offline (sempre disponível, sem IA) ----------
function panoramaHTML(snap, pontos, ocultas) {
  const metas = snap.metas;
  const e = snap.cicloTempoMin;
  const obs = snap.observacoes.slice(0, 4);

  const itens = pontos.length
    ? pontos
        .map(
          (p) => `<li>
            <span class="ponto-ico" aria-hidden="true">${icone(p.icone || "triangle-alert")}</span>
            <span class="ponto-txt">${esc(p.txt)}</span>
            <span class="ponto-acoes">
              <span class="ponto-sec">
                <button class="lnk" data-action="adiar-atencao" data-key="${esc(p.key)}" data-dias="7" data-tip-pos="cima-dir" data-tip="Lembrar de novo daqui a 7 dias.">adiar 7 dias</button>
                <button class="lnk lnk-danger" data-action="dispensar-atencao" data-key="${esc(p.key)}" data-tip-pos="cima-dir" data-tip="Não mostrar mais (você pode reexibir depois).">dispensar</button>
              </span>
              ${p.acao ? `<button class="lnk ponto-cta" data-action="ponto-acao" data-rota="${esc(p.acao.rota)}" data-disc="${esc(p.acao.disc || "")}" data-aba="${esc(p.acao.aba || "")}" data-tip="Ir resolver isso agora.">${esc(p.acao.label)} ${icone("arrow-right")}</button>` : ""}
            </span>
          </li>`
        )
        .join("")
    : `<li>Nada urgente no radar. Siga o ciclo de aprendizado e avance no edital.</li>`;

  return `
    <section class="card mentor-panorama">
      <div class="plano-h"><h2 class="mentor-sec-t"><span class="orb orb-sm" aria-hidden="true"></span> Panorama</h2><span class="muted small mentor-sec-sub">(o que precisa de atenção)</span></div>
      <ul class="mentor-alertas">${itens}</ul>
      ${
        ocultas.length
          ? `<details class="mentor-ocultas">
              <summary>${plural(ocultas.length, "ponto adiado/dispensado", "pontos adiados/dispensados")} · gerenciar</summary>
              <ul class="mentor-ocultas-lista">
                ${ocultas
                  .map(
                    (o) => `<li>
                      <span class="ponto-txt">${esc(o.txt)} <span class="mini-tag">${o.dispensado ? "dispensado" : "adiado"}</span></span>
                      <span class="ponto-acoes">
                        <button class="lnk ponto-cta" data-action="reexibir-um" data-key="${esc(o.key)}" data-tip-pos="cima-dir" data-tip="Voltar a mostrar este ponto agora.">reexibir</button>
                        ${o.dispensado ? "" : `<button class="lnk lnk-danger" data-action="excluir-atencao" data-key="${esc(o.key)}" data-tip-pos="cima-dir" data-tip="Dispensar de vez (não volta sozinho).">excluir</button>`}
                      </span>
                    </li>`
                  )
                  .join("")}
              </ul>
              <button class="lnk" data-action="reativar-atencao">Reexibir todos</button>
            </details>`
          : ""
      }
      <div class="mentor-vitals">
        <button class="mv-tile" data-action="ir-kpi" data-rota="diagnostico" data-tip="Quanto do edital você já cobriu: abre o Acompanhamento.">
          <span class="mv-num">${snap.coberturaEdital.pct}<i>%</i></span><span class="mv-lab">Cobertura do edital</span>
        </button>
        <button class="mv-tile" data-action="ir-kpi" data-rota="diagnostico" data-tip="Seu % de acerto nas questões: abre o Acompanhamento.">
          <span class="mv-num">${snap.aproveitamentoGeral === null ? '<span class="sem-dado">Sem dado</span>' : `${snap.aproveitamentoGeral}<i>%</i>`}</span><span class="mv-lab" data-tip="Acertos sobre todas as questões que você já resolveu, desde o início.">Aproveitamento${snap.totalTentativas ? ` · ${snap.totalTentativas} questões` : ""}</span>
        </button>
        <button class="mv-tile" data-action="ir-kpi" data-rota="diagnostico" data-tip="Tempo estudado nesta semana${metas.semanalMin ? " frente à sua meta" : ""}: abre o Acompanhamento.">
          <span class="mv-num">${fmtMin(metas.feitoSemanaMin)}${metas.semanalMin ? `<i> / ${fmtMin(metas.semanalMin)}</i>` : ""}</span><span class="mv-lab">Semana${metas.semanalMin ? " / meta" : ""}</span>
        </button>
      </div>
      <button class="lnk small mv-link" data-action="ir-kpi" data-rota="diagnostico" data-tip="Ver evolução, tempo, calendário e distribuição por etapa.">ver evolução completa no Acompanhamento ${icone("arrow-right")}</button>
      ${
        obs.length
          ? `<div class="mentor-obs"><b class="muted small">Você anotou recentemente:</b>
              <ul>${obs.map((o) => `<li class="muted small">${esc(o.nota)}${o.topico ? ` <i>(${esc(o.topico)})</i>` : ""}</li>`).join("")}</ul></div>`
          : ""
      }
    </section>`;
}

// ---------- impressão ----------
function printMentor(snap, pontos, p) {
  const e = snap.cicloTempoMin;
  let h = `<h2>Panorama</h2><ul>`;
  if (snap.prova) h += `<li>Prova: ${esc(snap.prova.data)} (faltam ${snap.prova.diasRestantes} dias)</li>`;
  h += `<li>Cobertura do edital: ${snap.coberturaEdital.pct}% (${snap.coberturaEdital.cobertos}/${snap.coberturaEdital.total})</li>`;
  h += `<li>Aproveitamento geral: ${snap.aproveitamentoGeral === null ? "sem dado" : snap.aproveitamentoGeral + "%"}</li>`;
  h += `<li>Tempo por fase: ${esc(FASES.E.nome)} ${fmtMin(e.E)} · ${esc(FASES.A.nome)} ${fmtMin(e.A)} · ${esc(FASES.R.nome)} ${fmtMin(e.R)}</li></ul>`;
  h += `<h2>Pontos de atenção</h2>`;
  h += pontos.length ? `<ul>${pontos.map((x) => `<li>${esc(x.txt)}</li>`).join("")}</ul>` : `<p>Nada urgente.</p>`;
  if (snap.observacoes.length)
    h += `<h2>Anotações das sessões</h2><ul>${snap.observacoes.map((o) => `<li>${esc(o.nota)}${o.topico ? ` (${esc(o.topico)})` : ""}</li>`).join("")}</ul>`;
  if (p) {
    h += `<h2>Análise do mentor</h2><div>${md(p.analise)}</div>`;
    if (p.atencao.length) h += `<h3>Atenção</h3><ul>${p.atencao.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
    if (p.melhorar.length) h += `<h3>Melhorar</h3><ul>${p.melhorar.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
    const a = p.acoes;
    if (a.metas) h += `<h3>Metas sugeridas</h3><p>Diária ${fmtMin(a.metas.diariaMin)} · Semanal ${fmtMin(a.metas.semanalMin)}</p>`;
    if (a.missoes.length) h += `<h3>Tarefas</h3><ul>${a.missoes.map((m) => `<li>${esc(m.titulo)}</li>`).join("")}</ul>`;
    if (a.flashcards.length) h += `<h3>Flashcards</h3><ul>${a.flashcards.map((c) => `<li><b>${esc(c.frente)}</b> → ${esc(c.verso)}</li>`).join("")}</ul>`;
    if (a.questoes.length) h += `<h3>Questões</h3><ul>${a.questoes.map((q) => `<li>${esc(q.enunciado)}</li>`).join("")}</ul>`;
    if (a.erros.length) h += `<h3>Caderno de Erros</h3><ul>${a.erros.map((x) => `<li>${esc(x.descricao)}</li>`).join("")}</ul>`;
    if ((a.resumos || []).length) h += `<h3>Resumos</h3><ul>${a.resumos.map((r) => `<li><b>${esc(r.titulo)}</b>: ${esc(r.conteudo)}</li>`).join("")}</ul>`;
    if ((a.indicacoes || []).length) h += `<h3>Lei Seca e Jurisprudência</h3><ul>${a.indicacoes.map((i) => `<li>${esc(i.tipo === "juris" ? "jurisprudência" : "lei seca")}: ${esc(i.referencia)}</li>`).join("")}</ul>`;
  }
  return h;
}

// ---------- plano da IA (com aprovação) ----------
// «Seus dados» de uma tarefa sugerida: fatos lidos do store pelo tópico (sem comparar com o
// texto da IA — redesign C13). Sem tópico reconhecido, não há linha.
function dadosDoTopico(store, nomeTopico) {
  if (!store || !nomeTopico || !store.acharTopicoPorNome) return "";
  const t = store.acharTopicoPorNome(nomeTopico);
  if (!t) return "";
  const partes = [];
  try { const d = store.dossie(t.id); if (d && d.totalTentativas) partes.push(`${d.acertos} ${d.acertos === 1 ? "acerto" : "acertos"} em ${plural(d.totalTentativas, "questão", "questões")}`); } catch (_) {}
  const ses = (store.get().sessoes || []).filter((x) => x.topicoId === t.id).map((x) => x.data).sort().pop();
  if (ses) partes.push(`última sessão em ${ses.slice(8, 10)}/${ses.slice(5, 7)}`);
  try { const rv = store.revisaoTopicoDe(t.id); if (rv && rv.proxima) partes.push(`revisão em ${rv.proxima.slice(8, 10)}/${rv.proxima.slice(5, 7)}`); } catch (_) {}
  return partes.length ? partes.join(" · ") : "nenhuma questão nem sessão neste tópico ainda";
}

function planoHTML(p, stream = false, store = null) {
  const a = p.acoes;
  const blocos = [];

  if (p.analise) blocos.push(`<div class="mentor-analise"><div class="mentor-analise-h">${seloBadge("amarelo")}</div><div class="mentor-analise-txt">${stream ? "" : md(p.analise)}</div></div>`);
  if (p.atencao.length || p.melhorar.length) {
    blocos.push(`<div class="mentor-listas">
      ${p.atencao.length ? `<div class="mentor-grupo"><h4>${icone("triangle-alert")} Atenção</h4><ul>${p.atencao.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
      ${p.melhorar.length ? `<div class="mentor-grupo"><h4>${icone("trending-up")} Melhorar</h4><ul>${p.melhorar.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
    </div>`);
  }

  // Metas sugeridas
  if (a.metas) {
    blocos.push(grupo("Metas sugeridas", `
      <label class="mentor-item">
        <input type="checkbox" class="ap" data-tipo="metas" />
        <span>Meta diária <b>${fmtMin(a.metas.diariaMin)}</b> · semanal <b>${fmtMin(a.metas.semanalMin)}</b>${a.metas.justificativa ? ` · <span class="muted">${esc(a.metas.justificativa)}</span>` : ""}</span>
      </label>`, "target"));
  }
  // Missões
  if (a.missoes.length) {
    blocos.push(grupo("Tarefas sugeridas", a.missoes.map((m, i) => {
      const dados = dadosDoTopico(store, m.topico);
      return `
      <div class="mentor-rec">
        <label class="mentor-item">
          <input type="checkbox" class="ap" data-tipo="missao" data-i="${i}" />
          <span class="mentor-rec-tit">${esc(m.titulo)}</span>
        </label>
        <div class="mentor-rec-meta">${[m.categoria, m.topico].filter(Boolean).map(esc).join(" · ")}</div>
        ${dados || m.porque ? `<dl class="mentor-ev">
          ${dados ? `<dt class="ev-app">${icone("database")} Seus dados</dt><dd>${esc(dados)}</dd>` : ""}
          ${m.porque ? `<dt class="ev-ia">${icone("sparkles")} Motivo da IA</dt><dd>${esc(m.porque)}</dd>` : ""}
        </dl>` : ""}
      </div>`;
    }).join(""), "list-checks", a.missoes.length));
  }
  // Flashcards
  if (a.flashcards.length) {
    blocos.push(grupo("Flashcards", a.flashcards.map((c, i) => `
      <label class="mentor-item">
        <input type="checkbox" class="ap" data-tipo="flashcard" data-i="${i}" />
        <span><b>${esc(c.frente)}</b> <span class="muted">(resposta oculta: você a verá ao revisar)</span>${c.topico ? ` <i class="muted">(${esc(c.topico)})</i>` : ""}</span>
      </label>`).join(""), "layers", a.flashcards.length));
  }
  // Questões
  if (a.questoes.length) {
    blocos.push(grupo("Questões", a.questoes.map((q, i) => `
      <label class="mentor-item">
        <input type="checkbox" class="ap" data-tipo="questao" data-i="${i}" />
        <span>${esc(q.enunciado)} <span class="muted">(gabarito oculto: você responde na prática)</span>${q.topico ? ` <i class="muted">(${esc(q.topico)})</i>` : ""}</span>
      </label>`).join(""), "clipboard-list", a.questoes.length));
  }
  // Caderno de erros
  if (a.erros.length) {
    blocos.push(grupo("Anotações no Caderno de Erros", a.erros.map((e, i) => `
      <label class="mentor-item">
        <input type="checkbox" class="ap" data-tipo="erro" data-i="${i}" />
        <span><b>${esc(e.descricao)}</b>${e.correto ? ` → ${esc(e.correto)}` : ""}${e.motivo ? ` <span class="mini-tag">${esc(e.motivo)}</span>` : ""}${e.topico ? ` <i class="muted">(${esc(e.topico)})</i>` : ""}</span>
      </label>`).join(""), "flag", a.erros.length));
  }
  // Resumos
  const resumos = a.resumos || [];
  if (resumos.length) {
    blocos.push(grupo("Resumos", resumos.map((r, i) => `
      <label class="mentor-item">
        <input type="checkbox" class="ap" data-tipo="resumo" data-i="${i}" />
        <span><b>${esc(r.titulo)}</b>${r.topico ? ` <i class="muted">(${esc(r.topico)})</i>` : ""}<br><span class="muted small">${esc(r.conteudo.slice(0, 160))}${r.conteudo.length > 160 ? "…" : ""}</span></span>
      </label>`).join(""), "file-text", resumos.length));
  }
  // Lei seca / Jurisprudência (leituras)
  const indicacoes = a.indicacoes || [];
  if (indicacoes.length) {
    blocos.push(grupo("Lei Seca e Jurisprudência", indicacoes.map((ind, i) => `
      <label class="mentor-item">
        <input type="checkbox" class="ap" data-tipo="indicacao" data-i="${i}" />
        <span><span class="mini-tag">${ind.tipo === "juris" ? "Jurisprudência" : "Lei Seca"}</span> ${esc(ind.referencia)}${ind.topico ? ` <i class="muted">(${esc(ind.topico)})</i>` : ""} <span class="tag-nao-conferida">${icone("triangle-alert")} Indicação da IA, não conferida</span></span>
      </label>`).join(""), "scale", indicacoes.length));
  }

  const temAcoes = a.metas || a.missoes.length || a.flashcards.length || a.questoes.length || a.erros.length || resumos.length || indicacoes.length;

  return `
    ${blocos.join("")}
    ${
      temAcoes
        ? `<div class="mentor-sel-linha u-mt-12"><p class="muted small">Marque o que você aprova. Ao aplicar, cada item é criado na tela dele (Planejamento, Flashcards, Questões…), com o selo de origem.</p><button type="button" class="lnk small" data-action="sel-todos-plano">Selecionar todos</button></div>
          <div class="form-acoes mentor-acoes">
            <button class="btn btn-primary" data-action="aplicar-plano" data-tip="Cria os itens marcados nas abas (Planejamento, Flashcards, Questões, Caderno de Erros).">${icone("check")} Aplicar selecionados</button>
            <button class="btn" data-action="perguntar-plano" data-tip="Abre a conversa com o Mentor já com este plano no contexto: pergunte o porquê, peça ajustes.">Perguntar sobre o plano</button>
            <button class="btn mentor-conversar" data-action="conversar">${icone("message-circle")} Conversar</button>
            <button class="btn btn-ghost mentor-descartar" data-action="descartar-plano">Descartar</button>
          </div>`
        : `<p class="muted">O mentor não propôs ações novas desta vez. <button class="lnk" data-action="descartar-plano">Fechar</button></p>`
    }`;
}

// Cabeçalho de seção do plano com ícone + contador (dá hierarquia/escaneabilidade ao plano,
// que antes era uma parede de listas com títulos só em negrito).
function grupo(titulo, corpo, ico, n) {
  return `<div class="mentor-grupo"><h4>${ico ? `${icone(ico)} ` : ""}${titulo}${n != null ? ` <span class="mentor-grupo-n">${n}</span>` : ""}</h4>${corpo}</div>`;
}

// ---------- aprovação → aplica nas telas ----------
function aplicar(root, app) {
  const { store } = app;
  if (!plano) return;
  const marcado = (tipo, i) => {
    const sel = i === undefined ? `.ap[data-tipo="${tipo}"]` : `.ap[data-tipo="${tipo}"][data-i="${i}"]`;
    const el = root.querySelector(sel);
    return el && el.checked;
  };
  const topId = (nome) => {
    const t = store.acharTopicoPorNome(nome);
    return t ? t.id : null;
  };
  // Mesmo caminho do aplicar automático (src/autonomia.js). Tipo do plano → checkbox da tela.
  const NA_TELA = { metas: "metas", missoes: "missao", flashcards: "flashcard", questoes: "questao", erros: "erro", resumos: "resumo", indicacoes: "indicacao" };
  const { n } = aplicarItensDoPlano(store, plano, (tipo, i) => (tipo === "metas" ? marcado("metas") : marcado(NA_TELA[tipo], i)));

  if (n) {
    registrarTarefasDoPlano(store, plano, (i) => marcado("missao", i), topId);
    plano = null;
    store.setMentorPlano(null);
    toast(`${plural(n, "item aplicado", "itens aplicados")} nas abas correspondentes.`);
    app.refresh();
  } else {
    toast("Nada selecionado para aplicar.", "erro");
  }
}

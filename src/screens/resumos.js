// Resumos: anotações em texto rico (negrito, itálico, sublinhado, marcador, cores,
// listas), vinculadas a uma disciplina e (opcional) a um tópico. Importa de PDF/texto,
// permite editar e imprimir.
import { TIPOS_RELACAO, relacoesDe } from "../relacoes.js";
import { bindActions, toast, toastCarregando, header, vazio, confirmar, imprimir, botaoImprimir, avisoIA, ligarDropZone, escolher, escolherTopicos, focarItem, iconImprimir, pedirNumero, abrirJanela, iconMapa , plural, skeletonDoc, comOcupado, pedirTexto } from "../ui.js";
import { ligarImportArquivo } from "../pdf.js";
import { gerarEAbrirMapa } from "../mapa-mental.js";
import { esc, fmtData, todayISO, urlSegura } from "../util.js";
import { icone } from "../icones.js";
import { lerArquivoTexto } from "../pdf.js";
import { filtroTopicosBotaoHTML, filtroTopicosPainelHTML, ligarFiltroTopicos, itemNoFiltro } from "./questoes-filtro.js";
import { abrirSeletorEscopo } from "./seletor-escopo.js";
import { montarMarcacao } from "../marcacao.js";
import { toolbarHTML, ligarEditor, htmlDoEditor } from "../editor-rico.js";
import { renderCaderno, abrirPaginaNoCaderno } from "./caderno.js";

let marcarAberto = new Set(); // ids de resumos com a marcação tricromática aberta
const filtroTop = { sel: [], aberto: false }; // multi-tópico (disciplinas/tópicos)
let busca = "";
// Caderno selecionado (Onda 6): "todos", "sem" (sem caderno) ou o id de um caderno (inclui os
// subcadernos dele).
let cadernoSel = "todos";
let revModo = {}; // resumoId -> "reler" | "recordar" (modo da revisão vencida)
let revRevelado = new Set(); // ids revelados no modo "recordar" (active recall)
// Visão da tela (01/12/2026): "caderno" (páginas, árvore, editor direto) | "lista" (cartões,
// revisão espaçada, marcação). Fica no aparelho.
const CHAVE_VISAO = "mentor_resumos_visao";
let visao = (() => { try { return localStorage.getItem(CHAVE_VISAO) || "caderno"; } catch { return "caderno"; } })();
const segVisaoHTML = () => `<div class="seg" role="group" aria-label="Visão dos resumos">
    <button type="button" class="${visao === "caderno" ? "on" : ""}" aria-pressed="${visao === "caderno"}" data-action="res-visao" data-v="caderno">${icone("notebook")} Caderno</button>
    <button type="button" class="${visao === "lista" ? "on" : ""}" aria-pressed="${visao === "lista"}" data-action="res-visao" data-v="lista">${icone("list")} Lista</button>
  </div>`;

// Cores do marca-texto e do texto: src/editor-rico.js (viram classes mk-*/tx-* ao salvar).

export default function renderResumos(root, app) {
  const { store } = app;
  const st = store.get();
  // Foco num resumo específico (Dossiê): limpa busca/filtro e rola até ele.
  let focoRes = null;
  if (app.params && app.params.focoResumoId) {
    focoRes = app.params.focoResumoId;
    app.params.focoResumoId = null;
    busca = "";
    filtroTop.sel = [];
  }
  // Escopo vindo do "Hoje" (Revisar → deste tópico): pré-filtra pelo tópico.
  if (app.params && app.params.topicoId) {
    filtroTop.sel = [app.params.topicoId];
    app.params.topicoId = null;
  }
  // Abrir a marcação direto (vindo do dossiê de marcações).
  if (app.params && app.params.marcarId) {
    marcarAberto.add(app.params.marcarId);
    app.params.marcarId = null;
  }
  // Abertura externa (ex.: Revisão de Tópicos) já com a JANELA de novo resumo pré-vinculada
  // a um tópico — aberta ao final do render.
  let abrirNovoTopico = null;
  if (app.params && app.params.novoResumoTopico) {
    abrirNovoTopico = app.params.novoResumoTopico;
    app.params.novoResumoTopico = null;
  }

  // Abrir uma página no caderno (ex.: resumo recém-gerado → «Abrir no caderno»).
  if (app.params && app.params.abrirPagina) {
    abrirPaginaNoCaderno(app.params.abrirPagina);
    app.params.abrirPagina = null;
    visao = "caderno";
  }
  if (focoRes || abrirNovoTopico) visao = "lista";
  const trocarVisao = (v) => { visao = v; try { localStorage.setItem(CHAVE_VISAO, v); } catch { /* sem espaço */ } app.refresh(); };
  if (visao === "caderno") {
    root.innerHTML = `${header("Caderno", "Seus cadernos, seções e páginas — resumos e anotações", segVisaoHTML())}<div class="cad-host"></div>`;
    renderCaderno(root.querySelector(".cad-host"), app);
    bindActions(root.querySelector(".page-head"), { "res-visao": (el) => trocarVisao(el.dataset.v) });
    return;
  }

  const lista = resumosFiltrados(st);

  root.innerHTML = `
    ${header("Caderno", "Lista dos resumos e notas, com revisão espaçada", segVisaoHTML() + botaoImprimir())}

    <div class="barra-acoes">
      <input id="res-busca" type="search" class="busca-input" placeholder="Buscar nos resumos..." value="${esc(busca)}" data-tip="Busca por texto no título e no conteúdo dos seus resumos (correspondência literal, não semântica)." />
      ${filtroTopicosBotaoHTML(st, filtroTop.sel, filtroTop.aberto)}
      <span class="spacer"></span>
      <button class="btn btn-add btn-sm" data-action="toggle-gerar" data-tip="Compila do seu material/flashcards/erros/lei/juris, ou a IA sintetiza por tópico, aula e subtópico.">${icone("sparkles")} Gerar resumo de…</button>
      <button class="btn btn-add btn-sm" data-action="novo">Novo resumo</button>
    </div>
    ${filtroTopicosPainelHTML(st, filtroTop.sel, filtroTop.aberto)}
    ${cadernosBarraHTML(st)}

    <div class="plano-h"><h2>Resumos</h2>${st.resumos.length ? `<span class="cnt">${st.resumos.length}</span>` : ""}</div>
    <div class="lista-resumos">
      ${
        lista.length
          ? lista.map((r) => resumoHTML(st, r)).join("")
          : st.resumos.length
            ? vazio("Nenhum resumo com esse filtro\nAjuste a busca ou os tópicos selecionados para ver seus resumos.", "", icone("search"))
            : vazio(
                "Comece o seu primeiro resumo\nAnote o essencial de cada tópico para revisar e gerar flashcards depois.",
                `<button class="btn btn-add btn-sm" data-action="novo">Novo resumo</button>`,
                icone("notebook-pen")
              )
      }
    </div>`;

  // busca incremental
  root.querySelector("#res-busca")?.addEventListener("input", (e) => {
    busca = e.target.value;
    const cont = root.querySelector(".lista-resumos");
    const l = resumosFiltrados(st);
    cont.innerHTML = l.length
      ? l.map((r) => resumoHTML(st, r)).join("")
      : vazio("Nenhum resumo com esse filtro\nAjuste a busca ou os tópicos selecionados para ver seus resumos.", "", icone("search"));
  });
  ligarFiltroTopicos(root, app, filtroTop);
  focarItem(root, focoRes);

  // Monta a marcação tricromática nos resumos com o painel aberto (sobre o texto extraído).
  root.querySelectorAll("[data-mk-host]").forEach((host) => {
    const id = host.getAttribute("data-mk-host");
    const r = st.resumos.find((x) => x.id === id);
    const texto = r ? textoPuro(r.conteudoHTML) : "";
    if (texto.trim()) montarMarcacao(host, { store, alvoTipo: "resumo", alvoId: id, texto, topicoId: r.topicoId, tituloFonte: r.titulo });
  });

  // Gerar flashcards / questões / itens C/E a PARTIR de um resumo. Um caminho só para os três,
  // no padrão do resto do app: pergunta a quantidade, abre um lote, mostra o carregando no
  // próprio botão e termina abrindo a tela de destino filtrada pelo que acabou de ser gerado.
  const GER_RESUMO = {
    flashcards: { pergunta: "Quantos flashcards a IA deve gerar deste resumo?", padrao: 6, rota: "flashcards", msg: "Gerando flashcards…",
      fn: (id, n, d) => store.gerarFlashcardsDeResumo(id, n, d), ok: (k) => `${plural(k, "flashcard gerado", "flashcards gerados")} do resumo.`, vazio: "A IA não retornou flashcards." },
    questoes: { pergunta: "Quantas questões a IA deve gerar deste resumo?", padrao: 5, rota: "pratica", msg: "Gerando questões…",
      fn: (id, n, d) => store.gerarQuestoesDeResumo(id, n, d), ok: (k) => `${plural(k, "questão gerada", "questões geradas")} do resumo.`, vazio: "A IA não retornou questões." },
    ce: { pergunta: "Quantas afirmações Certo/Errado a IA deve gerar deste resumo?", padrao: 6, rota: "pratica-ce", msg: "Gerando itens Certo/Errado…",
      fn: (id, n, d) => store.gerarQuestoesCEDeResumo(id, n, d), ok: (k) => `${plural(k, "afirmação Certo/Errado gerada", "afirmações Certo/Errado geradas")} do resumo.`, vazio: "A IA não retornou itens." },
  };

  async function gerarDoResumo(el, tipo, jaEscolhido = null) {
    const cfg = GER_RESUMO[tipo];
    if (!store.iaDisponivel()) return avisoIA(app, "Gerar do resumo");
    if (jaEscolhido) return concluirGeracao(el, cfg, jaEscolhido);
    const r = await pedirNumero(cfg.pergunta, { padrao: cfg.padrao, min: 1, max: 30, nivel: true, formato: tipo === "questoes" });
    if (!r) return;
    if (tipo === "questoes" && r.formato === "ce") return gerarDoResumo(el, "ce", r); // mesmo fluxo, versão C/E
    return concluirGeracao(el, cfg, r);
  }
  async function concluirGeracao(el, cfg, r) {
    const id = el.getAttribute("data-id");
    const res = store.get().resumos.find((x) => x.id === id);
    const rot = `do resumo «${String((res && res.titulo) || "resumo").slice(0, 40)}»`;
    const lote = store.iniciarLoteGeracao(rot);
    const itens = await comOcupado(() => cfg.fn(id, r.n, r.dificuldade), { botao: el, msg: cfg.msg });
    store.encerrarLoteGeracao();
    if (itens == null) return; // erro já sinalizado pelo comOcupado
    toast(itens.length ? cfg.ok(itens.length) : cfg.vazio, itens.length ? "ok" : "erro");
    if (itens.length) app.navigate(cfg.rota, { lote, loteRotulo: rot });
  }

  bindActions(root, {
    "res-visao": (el) => trocarVisao(el.dataset.v),
    novo: () => abrirEditarResumo(app),
    // Clicar no título abre/fecha a leitura do resumo (o mesmo que "Ler resumo").
    "ler-resumo": (el) => {
      const card = el.closest(".resumo-item");
      const det = card && card.querySelector(".resumo-leia");
      if (det) det.open = !det.open;
    },
    "toggle-marcar": (el) => {
      const id = el.getAttribute("data-id");
      if (marcarAberto.has(id)) marcarAberto.delete(id);
      else marcarAberto.add(id);
      app.refresh();
    },
    "toggle-gerar": () => abrirGerarResumo(app),
    editar: (el) => {
      const r = store.get().resumos.find((x) => x.id === el.getAttribute("data-id"));
      if (r) abrirEditarResumo(app, { resumo: r });
    },
    // ---- Ligações entre notas (Onda 6) ----
    "rel-sugerir": async (el) => {
      if (!store.iaDisponivel()) return avisoIA(app, "Sugerir ligações");
      const fim = toastCarregando ? toastCarregando("Procurando notas ligadas a esta…") : null;
      try {
        const novas = await store.sugerirRelacoesDe(el.dataset.id);
        if (fim) fim();
        toast(novas.length ? `${plural(novas.length, "ligação sugerida", "ligações sugeridas")}: confirme ou recuse no cartão.` : "Nenhuma ligação clara com as suas outras notas.", novas.length ? "ok" : undefined);
      } catch (e) { if (fim) fim(); toast(e.message, "erro"); }
      app.refresh();
    },
    "rel-confirmar": (el) => { store.confirmarRelacao(el.dataset.rel); app.refresh(); },
    "rel-rejeitar": (el) => { store.rejeitarRelacao(el.dataset.rel); toast("Ligação desfeita."); app.refresh(); },
    "rel-tipo": async (el) => {
      const opcoes = Object.entries(TIPOS_RELACAO).map(([value, label]) => ({ value, label }));
      const tipo = await escolher("Que tipo de ligação é esta?", opcoes, { lista: true });
      if (tipo) { store.confirmarRelacao(el.dataset.rel, { tipo }); app.refresh(); }
    },
    "rel-abrir": (el) => app.navigate("resumos", { focoResumoId: el.dataset.id }),
    // ---- Cadernos (Onda 6) ----
    "cad-sel": (el) => { cadernoSel = el.dataset.cad; app.refresh(); },
    "cad-novo": async (el) => {
      const pai = el.dataset.pai || null;
      const nome = await pedirTexto(pai ? "Nome do subcaderno:" : "Nome do caderno:", { placeholder: "Ex.: Processo Civil · Recursos" });
      if (!nome) return;
      const c = store.addCaderno(nome, pai);
      if (c) { cadernoSel = c.id; toast(`Caderno «${c.nome}» criado.`, "ok"); }
      app.refresh();
    },
    "cad-renomear": async (el) => {
      const c = store.cadernos().find((x) => x.id === el.dataset.cad);
      if (!c) return;
      const nome = await pedirTexto("Novo nome do caderno:", { valor: c.nome });
      if (nome && store.renomearCaderno(c.id, nome)) app.refresh();
    },
    "cad-apagar": async (el) => {
      const c = store.cadernos().find((x) => x.id === el.dataset.cad);
      if (!c) return;
      if (!(await confirmar(`Apagar o caderno «${c.nome}»? As notas NÃO são apagadas: vão para o caderno de cima (ou ficam sem caderno), e os subcadernos sobem um nível.`))) return;
      store.removerCaderno(c.id);
      cadernoSel = "todos";
      app.refresh();
    },
    "mover-caderno": async (el) => {
      const r = store.get().resumos.find((x) => x.id === el.dataset.id);
      if (!r) return;
      const cads = store.cadernos();
      const caminho = (c) => { const p = []; let x = c; while (x) { p.unshift(x.nome); x = cads.find((y) => y.id === x.paiId); } return p.join(" › "); };
      const opcoes = [{ value: "__sem", label: "Sem caderno" }, ...cads.map((c) => ({ value: c.id, label: caminho(c) })).sort((a, b) => a.label.localeCompare(b.label))];
      const escolhido = await escolher(`Mover «${r.titulo}» para qual caderno?`, opcoes, { lista: true });
      if (!escolhido) return;
      store.moverResumoParaCaderno(r.id, escolhido === "__sem" ? null : escolhido);
      toast("Movido.", "ok");
      app.refresh();
    },
    remover: async (el) => {
      if (await confirmar("Remover este resumo?")) {
        store.removerResumo(el.getAttribute("data-id"));
        toast("Resumo removido.");
      }
    },
    imprimir: (el) => {
      const id = el.getAttribute("data-id");
      if (id) {
        const r = st.resumos.find((x) => x.id === id);
        if (r) imprimir(`Resumo — ${r.titulo}`, `<div class="print-meta">${esc(vinculoNome(st, r))}</div><div class="resumo-corpo">${sanitize(r.conteudoHTML || "")}</div>`);
        return;
      }
      // Botão do topo: imprime os resumos do filtro/busca atuais.
      const l = resumosFiltrados(st);
      if (!l.length) return toast("Nenhum resumo para imprimir com esse filtro.", "erro");
      imprimir("Resumos — Mentor Concurso", printResumos(st, l));
    },
    "mapa-mental": (el) => gerarEAbrirMapa(store, app, () => store.gerarMapaMentalDeResumo(el.getAttribute("data-id"))),
    // Gerar do resumo segue o padrão do app: comOcupado (spinner no botão + toast de
    // carregando), LOTE de geração e, no fim, ABRE a tela do resultado só com o recém-gerado.
    // Antes daqui saía apenas um toast e o botão ficava desabilitado até o próximo render.
    "ger-flashcards": (el) => gerarDoResumo(el, "flashcards"),
    "ger-questoes": (el) => gerarDoResumo(el, "questoes"),
    "ger-questoes-ce": (el) => gerarDoResumo(el, "ce"),
    "ir-dossie": (el) => app.navigate("edital", { dossieTopicoId: el.getAttribute("data-top") }),
    // ---- revisão espaçada do resumo ----
    "prog-rev-resumo": async (el) => {
      const id = el.getAttribute("data-id");
      const dias = await escolher("Quando revisar este resumo pela primeira vez? Depois o intervalo cresce sozinho conforme você lembra.", [
        { label: "Em 24h", value: "1", cls: "btn-primary" },
        { label: "Em 7 dias", value: "7" },
        { label: "Em 15 dias", value: "15" },
        { label: "Em 30 dias", value: "30" },
      ]);
      if (dias) {
        store.agendarRevisaoResumo(id, parseInt(dias, 10));
        toast(`Combinado — aviso você em ${plural(dias, "dia", "dias")}.`);
      }
    },
    "rev-modo-resumo": (el) => {
      const id = el.getAttribute("data-id");
      revModo[id] = el.getAttribute("data-modo");
      revRevelado.delete(id);
      app.refresh();
    },
    "rev-revelar-resumo": (el) => {
      revRevelado.add(el.getAttribute("data-id"));
      app.refresh();
    },
    "rev-resumo": (el) => {
      const id = el.getAttribute("data-id");
      const dias = store.revisarResumo(id, el.getAttribute("data-res"));
      revRevelado.delete(id);
      delete revModo[id];
      toast(dias === 1 ? "Sem problema. Volta amanhã." : `Boa! Próxima revisão em ${plural(dias, "dia", "dias")}.`);
    },
    "cancelar-rev-resumo": (el) => {
      store.cancelarRevisaoResumo(el.getAttribute("data-id"));
      toast("Revisão cancelada.");
    },
  });

  // Abertura externa pré-vinculada a um tópico (ex.: Revisão de Tópicos → "novo resumo").
  if (abrirNovoTopico) abrirEditarResumo(app, { prefill: { topicoId: abrirNovoTopico } });
}

const FONTES_RESUMO = [
  ["material", "Materiais"],
  ["flashcards", "Flashcards"],
  ["erros", "Caderno de erros"],
  ["lei", "Lei Seca"],
  ["juris", "Jurisprudência"],
];
// Janela modal "Gerar resumo de..." — painel de fontes + escopo → Compilar (offline) ou
// Sintetizar (IA). Passo único: aplica e fecha (abrirJanela). No modal não há o "tremido"
// de layout que motivava o toggle por `hidden` na versão inline.
export function abrirGerarResumo(app, { cadernoId = "" } = {}) {
  const { store } = app;
  // "todos" | array de topicoIds — seleção múltipla via escolherTopicos (antes era um <select>
  // de 1 tópico só; sem seleção nenhuma = todos os tópicos, igual ao <select> antigo).
  let escopoSel = "todos";
  abrirJanela({
    titulo: "Gerar resumo do seu conteúdo",
    corpoHTML: gerarPanelHTML(store.get(), true),
    aoMontar: (overlay, fechar) => {
      const corpo = overlay.querySelector(".mm-corpo");
      const atualizarBotaoEscopo = () => {
        const btn = corpo.querySelector("#ger-escopo-btn .escopo-txt");
        if (!btn) return;
        btn.textContent = escopoSel === "todos" ? "Todos os tópicos" : `${plural(escopoSel.length, "tópico selecionado", "tópicos selecionados")}`;
      };
      bindActions(corpo, {
        // Síntese por ESCOPO (tópico → aula → subtópico, ou material): fecha este modal e
        // abre o seletor de escopo unificado (mesmo das outras telas).
        "gerar-escopo": () => { fechar(); abrirSeletorEscopo(app, { tipo: "resumo", titulo: "Sintetizar resumo", cadernoId }); },
        "gerar-varias": () => { fechar(); abrirSeletorEscopo(app, { tipo: "resumo", titulo: "Resumo de várias fontes", varias: true, cadernoId }); },
        "escopo-topicos": async () => {
          const ids = await escolherTopicos(store.get(), "Gerar resumo de quais tópicos? (nenhum marcado = todos)", { pre: Array.isArray(escopoSel) ? escopoSel : [] });
          if (ids === null) return; // cancelou
          escopoSel = ids.length ? ids : "todos";
          atualizarBotaoEscopo();
        },
        gerar: () => {
          const fontes = [...corpo.querySelectorAll(".ger-fonte:checked")].map((c) => c.value);
          if (!fontes.length) return toast("Marque pelo menos uma fonte.", "erro");
          const r = store.gerarResumoMulti(fontes, escopoSel);
          if (r && r.id && cadernoId) store.moverResumoParaCaderno(r.id, cadernoId);
          if (r) { toast("Resumo compilado — abri no caderno para você editar."); fechar(); if (r.id) app.navigate("resumos", { abrirPagina: r.id }); else app.refresh(); }
          else toast("Sem conteúdo nessas fontes/escopo.", "erro");
        },
        "sintetizar-ia": async (el) => {
          if (!store.iaDisponivel()) return avisoIA(app, "Sintetizar resumo com IA");
          const fontes = [...corpo.querySelectorAll(".ger-fonte:checked")].map((c) => c.value);
          if (!fontes.length) return toast("Marque pelo menos uma fonte.", "erro");
          const escopo = escopoSel;
          el.classList.add("lnk-disabled");
          el.setAttribute("disabled", "");
          const skel = document.createElement("div");
          skel.innerHTML = `<div class="ai-frame u-mt-12">${skeletonDoc(4)}</div>`;
          corpo.appendChild(skel);
          const fim = toastCarregando("Sintetizando com a IA…");
          try {
            const r = await store.gerarResumoSinteseIA(fontes, escopo);
            if (r && r.id && cadernoId) store.moverResumoParaCaderno(r.id, cadernoId);
            if (r) { toast("Resumo sintetizado pela IA — abri no caderno para você conferir e ajustar."); fechar(); if (r.id) app.navigate("resumos", { abrirPagina: r.id }); else app.refresh(); }
            else { toast("Sem conteúdo nessas fontes/escopo.", "erro"); skel.remove(); el.classList.remove("lnk-disabled"); el.removeAttribute("disabled"); }
          } catch (e) {
            toast("Não consegui sintetizar o resumo agora. Tente de novo em instantes.", "erro");
            skel.remove();
            el.classList.remove("lnk-disabled");
            el.removeAttribute("disabled");
          } finally { fim(); }
        },
      });
    },
  });
}

function gerarPanelHTML(st, aberto) {
  return `
    <div class="card gerar-panel" ${aberto ? "" : "hidden"}>
      <h3><span class="orb orb-sm" aria-hidden="true" style="display:inline-block;vertical-align:middle"></span> Gerar resumo a partir do seu conteúdo</h3>
      <p class="muted small">Reúne as fontes que você marcar, no escopo escolhido. Escolha como montar: <b>Compilar</b> (offline, fiel ao texto) ou <b>${icone("sparkles")} Sintetizar com IA</b> (condensa e organiza; com selo de origem, confira).</p>
      <div class="ger-fontes">
        ${FONTES_RESUMO.map(([v, n]) => `<label class="ger-fonte-chip"><input type="checkbox" class="ger-fonte" value="${v}" ${v === "material" ? "checked" : ""} /> ${n}</label>`).join("")}
      </div>
      <div class="form-row" style="align-items:flex-end; gap:12px; margin-top:10px">
        <label class="inline">Escopo
          <button type="button" id="ger-escopo-btn" class="rsx-topsel-btn" data-action="escopo-topicos" data-tip="Marque um ou mais tópicos; sem nenhum marcado, considera todos."><span class="escopo-txt">Todos os tópicos</span>${icone("chevron-down")}</button>
        </label>
        <button class="btn btn-primary btn-sm" data-action="gerar" data-tip="Compila um rascunho fiel (offline): apenas concatena o seu conteúdo, sem IA.">Compilar (offline)</button>
        <button class="btn btn-ghost btn-sm" data-action="sintetizar-ia" data-tip="A IA condensa e organiza o MESMO conteúdo num resumo didático (com selo de origem, confira).">${icone("sparkles")} Sintetizar com IA</button>
      </div>
      <div class="add-sep">Ou com a IA, a partir dos seus materiais:</div>
      <div class="u-flex" style="gap:8px; flex-wrap:wrap">
        <button class="btn btn-ia btn-sm" data-action="gerar-varias" data-tip="Junte materiais, resumos, notas, aulas transcritas e arquivos do computador, com um foco.">${icone("sparkles")} De várias fontes (com foco)</button>
        <button class="btn btn-ia btn-sm" data-action="gerar-escopo" data-tip="A IA sintetiza um resumo de um material (ou de subtópicos do índice dele).">${icone("sparkles")} De um material</button>
      </div>
    </div>`;
}

// Janela modal "Novo resumo / Editar" — editor de texto rico (contenteditable + toolbar
// execCommand + importar arquivo). Passo único (sem re-render), então o conteúdo do editor
// fica preservado: uso abrirJanela. Abre em JANELA normal; o botão "⛶ Tela cheia" expande.
export function abrirEditarResumo(app, { resumo = null, prefill = null } = {}) {
  const { store } = app;
  const st = store.get();
  const obj = resumo || prefill || null;
  const ehEdicao = !!(resumo && resumo.id);
  abrirJanela({
    titulo: ehEdicao ? "Editar resumo" : "Novo resumo",
    corpoHTML: formHTML(st, obj),
    aoMontar: (overlay, fechar) => {
      const corpo = overlay.querySelector(".mm-corpo");
      // cascata disciplina -> tópico
      const discEl = corpo.querySelector("#res-disc");
      const topEl = corpo.querySelector("#res-top");
      if (discEl && topEl) discEl.addEventListener("change", () => { topEl.innerHTML = topicoOptions(st, discEl.value || "", null); });
      // editor rico (src/editor-rico.js: blocos, menu «/», atalhos, tarefas, cores que persistem)
      const editor = corpo.querySelector("#res-editor");
      if (editor) {
        if (obj && obj.conteudoHTML) editor.innerHTML = sanitize(obj.conteudoHTML);
        ligarEditor(editor, corpo.querySelector(".rt-toolbar"));
      }
      // importar PDF/txt para o editor
      const fileEl = corpo.querySelector("[data-rt-arquivo]");
      if (fileEl) {
        ligarDropZone(fileEl);
        ligarImportArquivo(fileEl, {
          getCfg: () => store.get().config,
          contexto: "um material de referência para criar um resumo de estudos: extraia o conteúdo principal e a estrutura didática (títulos, tópicos, definições e pontos-chave)",
          onTexto: (texto) => {
            if (!texto.trim()) return;
            const ed = corpo.querySelector("#res-editor");
            ed.innerHTML += texto.split(/\n\s*\n/).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
            toast("Conteúdo importado. Edite e salve.");
          },
        });
      }
      bindActions(corpo, {
        cancelar: () => fechar(),
        salvar: () => {
          const titulo = corpo.querySelector("#res-titulo").value.trim();
          const disciplinaId = corpo.querySelector("#res-disc").value || null;
          const topicoId = corpo.querySelector("#res-top").value || null;
          const conteudoHTML = sanitize(htmlDoEditor(corpo.querySelector("#res-editor")));
          if (!titulo) return toast("Dê um título ao resumo.", "erro");
          // Disciplina e tópico são OPCIONAIS: dá para anotar primeiro e organizar depois
          // (o resumo sem vínculo aparece na lista como "Sem disciplina").
          if (ehEdicao) { store.editarResumo(resumo.id, { titulo, disciplinaId, topicoId, conteudoHTML }); toast("Resumo atualizado."); }
          // (Onda 6) Novo resumo nasce no caderno que está aberto na lista.
          else { store.addResumo({ titulo, disciplinaId, topicoId, conteudoHTML, cadernoId: cadernoSel !== "todos" && cadernoSel !== "sem" ? cadernoSel : null }); toast("Resumo salvo."); }
          fechar();
          app.refresh();
        },
      });
    },
  });
}

function formHTML(st, e) {
  const sel = e || {};
  let discId = sel.disciplinaId || "";
  if (!discId && sel.topicoId) {
    const t = st.topicos.find((x) => x.id === sel.topicoId);
    discId = t ? t.disciplinaId : "";
  }
  const opcoesDisc = `<option value="">— sem disciplina —</option>` + st.disciplinas.map((d) => `<option value="${d.id}" ${d.id === discId ? "selected" : ""}>${esc(d.nome)}</option>`).join("");
  return `
    <div class="card form-resumo">
      <h3>${e && e.id ? "Editar resumo" : "Novo resumo"}</h3>
      <div class="form-row">
        <label class="u-grow-2">Título <input id="res-titulo" type="text" value="${esc(sel.titulo || "")}" placeholder="Ex.: Atributos do ato administrativo" /></label>
        <label>Disciplina <span class="ob-tag-opt">opcional</span> <select id="res-disc">${opcoesDisc}</select></label>
        <label>Tópico <span class="ob-tag-opt">opcional</span> <select id="res-top">${topicoOptions(st, discId, sel.topicoId)}</select></label>
      </div>
      ${toolbarHTML({ arquivo: true })}
      <div id="res-editor" class="rt-editor" contenteditable="true"></div>
      <div class="form-acoes">
        <button class="btn btn-ghost" data-action="cancelar">Cancelar</button>
        <button class="btn btn-primary" data-action="salvar">${e ? "Salvar alterações" : "Salvar resumo"}</button>
      </div>
    </div>`;
}

function resumoHTML(st, r) {
  const topico = r.topicoId ? st.topicos.find((t) => t.id === r.topicoId) : null;
  const vinc = topico
    ? `<button class="tag-topico lnk" data-action="ir-dossie" data-top="${topico.id}">${esc(nomeTopico(st, topico))}</button>`
    : `<span class="tag-topico">${esc(vinculoNome(st, r))}</span>`;
  // (Onda 6) o caderno aparece junto, quando o resumo está num.
  const cadR = r.cadernoId ? (st.cadernos || []).find((c) => c.id === r.cadernoId) : null;
  const vencida = !!(r.revisao && r.revisao.proxima <= todayISO());
  const modo = revModo[r.id] || "reler";
  const revelado = revRevelado.has(r.id);
  const ocultar = vencida && modo === "recordar" && !revelado; // active recall: esconde até revelar
  const temTexto = !!textoPuro(r.conteudoHTML).trim();
  // Prévia compacta do conteúdo (2-3 linhas via line-clamp); o texto completo abre num <details>.
  const previa = temTexto ? esc(previaTexto(r.conteudoHTML)) : "";
  return `
    <div class="card resumo-item ${vencida ? "resumo-revisar" : ""}" data-foco-id="${r.id}">
      <div class="resumo-head">
        <b class="resumo-titulo" data-action="ler-resumo" data-id="${r.id}" role="button" tabindex="0" data-tip="Abrir/fechar a leitura do resumo">${esc(r.titulo)}</b>
        ${r.origem && r.origem.tipo === "ia-sintese" ? `<span class="selo selo-amarelo">${icone("bot")} síntese IA · confira</span>` : r.origem && (r.origem.tipo === "ia" || r.origem.tipo === "compilado") ? `<span class="selo selo-amarelo">${icone("bot")} rascunho · confira</span>` : ""}
        ${vinc}${cadR ? ` <span class="tag-caderno small" data-tip="Caderno">${icone("folder-open")} ${esc(cadR.nome)}</span>` : ""}
        <span class="spacer"></span>
        <span class="muted small">${fmtData(r.data)}</span>
      </div>
      <div class="resumo-acoes">
        <details class="resumo-menu">
          <summary class="lnk" data-tip="Mais ações">${icone("ellipsis")}</summary>
          <div class="resumo-menu-pop">
            ${
              !r.revisao && temTexto
                ? `<button class="lnk" data-action="prog-rev-resumo" data-id="${r.id}" data-tip-pos="cima-dir" data-tip="Programar revisão espaçada deste resumo (curva do esquecimento: 24h/7d/15d/30d…).">${icone("alarm-clock")} Revisar (espaçada)</button>`
                : ""
            }
            <button class="lnk" data-action="ger-flashcards" data-id="${r.id}" data-tip-pos="cima-dir" data-tip="Gera flashcards com IA a partir deste resumo.">${icone("layers")} Flashcards</button>
            <button class="lnk" data-action="ger-questoes" data-id="${r.id}" data-tip-pos="cima-dir" data-tip="Gera questões (IA) a partir deste resumo — múltipla escolha ou Certo/Errado.">${icone("notebook-pen")} Questões</button>
            ${
              temTexto
                ? marcarAberto.has(r.id)
                  ? `<button class="lnk" data-action="toggle-marcar" data-id="${r.id}">${icone("check")} marcando</button>`
                  : `<button class="lnk" data-action="toggle-marcar" data-id="${r.id}" data-tip-pos="cima-dir" data-tip="Grifar palavras-chave e prazos.">${icone("square-pen")} marcar</button>`
                : ""
            }
            <button class="lnk" data-action="mapa-mental" data-id="${r.id}" data-tip-pos="cima-dir" data-tip="Gerar um mapa mental deste resumo (IA).">${iconMapa} Mapa mental</button>
            <button class="lnk" data-action="imprimir" data-id="${r.id}" data-tip-pos="cima-dir" data-tip="Imprimir ou salvar em PDF.">${iconImprimir} Imprimir</button>
            <button class="lnk" data-action="editar" data-id="${r.id}" data-tip-pos="cima-dir" data-tip="Editar este resumo.">${icone("square-pen")} Editar</button>
            <button class="lnk" data-action="rel-sugerir" data-id="${r.id}" data-tip-pos="cima-dir" data-tip="A IA aponta outras notas que complementam, aprofundam, exemplificam ou contradizem esta. Nada muda nas notas: você confirma ou recusa cada ligação.">${icone("link")} Sugerir ligações</button>
            <button class="lnk" data-action="mover-caderno" data-id="${r.id}" data-tip-pos="cima-dir" data-tip="Guardar este resumo num caderno.">${icone("folder-open")} Mover para caderno</button>
            <button class="lnk lnk-danger" data-action="remover" data-id="${r.id}" data-tip-pos="cima-dir" data-tip="Remover este resumo.">${icone("x")} Remover</button>
          </div>
        </details>
      </div>
      ${ligacoesHTML(st, r)}
      ${revisaoResumoHTML(r, vencida, modo, revelado)}
      ${
        marcarAberto.has(r.id)
          ? `<div class="resumo-marcar"><p class="muted small u-m-0 u-mb-8">Marcação sobre o <b>texto extraído</b> do resumo (a formatação rica fica preservada na edição).</p><div class="mk-host" data-mk-host="${r.id}"></div></div>`
          : ocultar
            ? `<div class="resumo-conteudo resumo-oculto muted"><i>Conteúdo oculto — tente recordar o que este resumo traz e toque em “Revelar conteúdo”.</i></div>`
            : temTexto
              ? `<div class="resumo-conteudo">
                  <p class="resumo-previa">${previa}</p>
                  <details class="resumo-leia">
                    <summary class="lnk">Ler resumo</summary>
                    <div class="resumo-corpo">${sanitize(r.conteudoHTML || "")}</div>
                  </details>
                </div>`
              : `<div class="resumo-conteudo"><span class="muted">(vazio)</span></div>`
      }
    </div>`;
}

// Bloco de revisão espaçada do resumo (reusa o visual da memória de lei/juris: ls-rev*).
// Vencida → caixa âmbar com 2 modos (reler · recordar) + notas; agendada → próxima data.
function revisaoResumoHTML(r, vencida, modo, revelado) {
  if (!r.revisao) return "";
  if (!vencida) {
    return `<div class="ls-rev"><span class="muted small">${icone("bell")} Próxima revisão: <b>${fmtData(r.revisao.proxima)}</b></span>
      <button class="lnk lnk-danger" data-action="cancelar-rev-resumo" data-id="${r.id}" data-tip="Tirar do ciclo de revisão.">cancelar</button></div>`;
  }
  const trava = modo === "recordar" && !revelado;
  return `<div class="ls-rev ls-rev-due res-rev">
      <div class="res-rev-topo">
        <span class="rev-chamada">${icone("bell")} Hora de revisar — você ainda lembra deste resumo?</span>
        <span class="res-rev-modos">
          <button class="lnk ${modo === "reler" ? "on" : ""}" data-action="rev-modo-resumo" data-id="${r.id}" data-modo="reler" data-tip="Reler o resumo e se autoavaliar.">${icone("eye")} Reler</button>
          <button class="lnk ${modo === "recordar" ? "on" : ""}" data-action="rev-modo-resumo" data-id="${r.id}" data-modo="recordar" data-tip="Esconde o resumo; tente lembrar antes de revelar (recordação ativa).">${icone("brain")} Recordar</button>
        </span>
      </div>
      ${trava ? `<button class="btn btn-ghost btn-sm" data-action="rev-revelar-resumo" data-id="${r.id}">Revelar conteúdo</button>` : ""}
      <span class="rev-botoes">
        <button class="lnk" data-action="rev-resumo" data-id="${r.id}" data-res="esqueci" ${trava ? "disabled" : ""} data-tip="Reinicia o ciclo (revisa amanhã).">${icone("frown")} Esqueci</button>
        <button class="lnk" data-action="rev-resumo" data-id="${r.id}" data-res="ok" ${trava ? "disabled" : ""} data-tip="Sobe um degrau no intervalo.">${icone("smile")} Lembrei</button>
        <button class="lnk" data-action="rev-resumo" data-id="${r.id}" data-res="facil" ${trava ? "disabled" : ""} data-tip="Sobe dois degraus (consolidando).">${icone("laugh")} Fácil</button>
      </span>
    </div>`;
}

// ---------- helpers ----------
// Resumos após o filtro de disciplina + a busca atuais (fonte única para a lista e a impressão).
// Ligações desta nota com outras (Onda 6): confirmadas e sugestões pendentes.
function ligacoesHTML(st, r) {
  const rels = relacoesDe(st.relacoes || [], r.id);
  if (!rels.length) return "";
  const titulo = (id) => (st.resumos.find((x) => x.id === id) || {}).titulo || "(nota removida)";
  const item = (rel) => {
    const outro = rel.de === r.id ? rel.para : rel.de;
    const rot = TIPOS_RELACAO[rel.tipo] || rel.tipo;
    const frase = rel.de === r.id ? `esta ${esc(rot)} <b>«${esc(titulo(outro))}»</b>` : `<b>«${esc(titulo(outro))}»</b> ${esc(rot)} esta`;
    return `<li class="rel-item rel-${rel.estado}">
      <button type="button" class="lnk" data-action="rel-abrir" data-id="${esc(outro)}">${icone("link")}</button> ${frase}
      ${rel.estado === "sugerida" ? `<span class="muted small">(sugestão da IA${rel.motivo ? `: ${esc(rel.motivo)}` : ""})</span>
        <button type="button" class="btn btn-soft btn-sm" data-action="rel-confirmar" data-rel="${esc(rel.id)}">Confirmar</button>
        <button type="button" class="lnk small" data-action="rel-tipo" data-rel="${esc(rel.id)}">outro tipo</button>
        <button type="button" class="lnk small" data-action="rel-rejeitar" data-rel="${esc(rel.id)}">recusar</button>`
        : `<button type="button" class="lnk small" data-action="rel-tipo" data-rel="${esc(rel.id)}">mudar tipo</button> · <button type="button" class="lnk small" data-action="rel-rejeitar" data-rel="${esc(rel.id)}">desfazer</button>`}
    </li>`;
  };
  return `<ul class="rel-lista small">${rels.map(item).join("")}</ul>`;
}

// Ids do caderno e de todos os subcadernos dele.
function cadernoEDescendentes(st, id) {
  const cads = st.cadernos || [];
  const out = new Set([id]);
  let mudou = true;
  while (mudou) { mudou = false; for (const c of cads) if (c.paiId && out.has(c.paiId) && !out.has(c.id)) { out.add(c.id); mudou = true; } }
  return out;
}
// Barra de cadernos: Todos, Sem caderno e a árvore, com a contagem de cada um.
function cadernosBarraHTML(st) {
  const cads = st.cadernos || [];
  if (cadernoSel !== "todos" && cadernoSel !== "sem" && !cads.some((c) => c.id === cadernoSel)) cadernoSel = "todos";
  const n = (id) => { const ids = cadernoEDescendentes(st, id); return st.resumos.filter((r) => ids.has(r.cadernoId)).length; };
  const semN = st.resumos.filter((r) => !r.cadernoId || !cads.some((c) => c.id === r.cadernoId)).length;
  const chip = (cad, rot, cnt, nivel = 0) => `<button type="button" class="cad-chip${cadernoSel === cad ? " on" : ""}" data-action="cad-sel" data-cad="${esc(cad)}" style="${nivel ? `margin-left:${nivel * 10}px` : ""}">${nivel ? "↳ " : ""}${esc(rot)} <span class="cad-n">${cnt}</span></button>`;
  const filhos = (pai) => cads.filter((c) => (c.paiId || null) === pai).sort((a, b) => (a.entrada ? -1 : b.entrada ? 1 : a.nome.localeCompare(b.nome)));
  const arvore = [];
  const andar = (pai, nivel) => { for (const c of filhos(pai)) { arvore.push(chip(c.id, c.nome, n(c.id), nivel)); andar(c.id, nivel + 1); } };
  andar(null, 0);
  const atual = cads.find((c) => c.id === cadernoSel);
  return `<div class="cadernos-barra" aria-label="Cadernos">
    <span class="cad-rot small muted">${icone("folder-open")} Cadernos:</span>
    ${chip("todos", "Todos", st.resumos.length)}
    ${semN && cads.length ? chip("sem", "Sem caderno", semN) : ""}
    ${arvore.join("")}
    <button type="button" class="lnk small" data-action="cad-novo">+ caderno</button>
    ${atual ? `<span class="cad-acoes small">· <button type="button" class="lnk" data-action="cad-novo" data-pai="${esc(atual.id)}">+ subcaderno</button>${atual.entrada ? "" : ` · <button type="button" class="lnk" data-action="cad-renomear" data-cad="${esc(atual.id)}">renomear</button> · <button type="button" class="lnk lnk-danger" data-action="cad-apagar" data-cad="${esc(atual.id)}">apagar</button>`}</span>` : ""}
  </div>`;
}
function resumosFiltrados(st) {
  // Recém-criados primeiro (padrão), como nos flashcards/questões.
  let l = [...st.resumos].sort((a, b) => (a.data < b.data ? 1 : -1));
  if (cadernoSel === "sem") { const cads = st.cadernos || []; l = l.filter((r) => !r.cadernoId || !cads.some((c) => c.id === r.cadernoId)); }
  else if (cadernoSel !== "todos") { const ids = cadernoEDescendentes(st, cadernoSel); l = l.filter((r) => ids.has(r.cadernoId)); }
  l = l.filter((r) => itemNoFiltro(st, r, filtroTop.sel));
  const q = busca.trim().toLowerCase();
  if (q) l = l.filter((r) => r.titulo.toLowerCase().includes(q) || textoPuro(r.conteudoHTML).toLowerCase().includes(q));
  return l;
}
function printResumos(st, lista) {
  if (!lista.length) return "<p>Nenhum resumo.</p>";
  return lista
    .map(
      (r) => `<div class="print-item">
        <h3 style="margin:0 0 2px">${esc(r.titulo)}</h3>
        <div class="print-meta">${esc(vinculoNome(st, r))} · ${fmtData(r.data)}</div>
        <div class="resumo-corpo">${sanitize(r.conteudoHTML || "")}</div>
      </div>`
    )
    .join("");
}
function topicoOptions(st, disciplinaId, selecionado) {
  const tops = st.topicos.filter((t) => !disciplinaId || t.disciplinaId === disciplinaId);
  return `<option value="">— sem tópico específico —</option>` + tops.map((t) => `<option value="${t.id}" ${t.id === selecionado ? "selected" : ""}>${esc(t.nome)}</option>`).join("");
}
function nomeTopico(st, t) {
  const d = st.disciplinas.find((x) => x.id === t.disciplinaId);
  return `${d ? d.nome + " · " : ""}${t.nome}`;
}
function vinculoNome(st, r) {
  const t = r.topicoId ? st.topicos.find((x) => x.id === r.topicoId) : null;
  if (t) return nomeTopico(st, t);
  const d = r.disciplinaId ? st.disciplinas.find((x) => x.id === r.disciplinaId) : null;
  return d ? d.nome : "Sem disciplina";
}
// <template> parseia em documento inerte: imagens não carregam e handlers on*
// não disparam durante a extração — um div solto executaria onerror de conteúdo hostil.
// Prévia do cartão: separa os blocos (título, parágrafo, item) com espaço — sem isso
// «<h3>Conceito</h3><p>A prescrição…» virava «ConceitoA prescrição…».
export function previaTexto(html) {
  const tpl = document.createElement("template");
  tpl.innerHTML = String(html || "").replace(/<\/(p|h[1-6]|li|div|blockquote|summary|tr|td|th|pre)>|<br\s*\/?>/gi, (m) => m + " ");
  return (tpl.content.textContent || "").replace(/\s+/g, " ").trim();
}
function textoPuro(html) {
  const tpl = document.createElement("template");
  tpl.innerHTML = html || "";
  return tpl.content.textContent || "";
}
// Sanitização de HTML de resumo. Exportada porque precisa rodar também na LEITURA
// (aqui e na Central de Revisões): conteúdo vindo de sync/import antigo pode nunca
// ter passado pelo salvar, então sanitizar só no save não protege o render.
// ALLOWLIST, não lista negra. A versão anterior removia `script,style,iframe,object,embed` e os
// atributos `on*`: cobre o óbvio e deixa passar o resto. `<a href="data:text/html,...">`,
// `<form action>`, `<button formaction>`, `<base href>`, `<svg><use href>` e `<meta refresh>`
// não estavam na lista negra e continuavam vivos.
//
// Isto importa porque o HTML aqui é gerado por IA a partir do MATERIAL do aluno, que é um PDF
// de terceiro. E, no desktop, XSS não é só roubo de conteúdo: o webview tem a ponte do Tauri.
//
// Só o que um resumo precisa passa. Qualquer tag fora da lista é DESEMBRULHADA (o texto dela
// sobrevive), e qualquer atributo fora da lista some.
const TAGS_OK = new Set([
  "p", "br", "hr", "div", "span", "b", "strong", "i", "em", "u", "s", "mark", "small", "sub", "sup",
  "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "dl", "dt", "dd",
  "blockquote", "pre", "code", "kbd", "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption", "a",
  "details", "summary", // bloco recolhível do editor (01/12/2026)
]);
// Classes: só as do editor (rt-*: blocos, rt-mk-* marca-texto, rt-tx-* cor do texto). Uma classe
// do próprio app («modal-overlay», «fc-foco»…) dentro de uma nota mexeria no layout da tela.
const CLASSE_OK = /^rt-[a-z0-9-]+$/;
// `style` fica de fora de propósito: `style="..."` carrega `url()`, `position:fixed` e coisas
// que servem para disfarçar um clique. Cor e negrito vêm das tags.
const ATTRS_OK = new Set(["href", "title", "colspan", "rowspan", "start", "type", "class"]);
const TAGS_APAGAR = new Set(["script", "style", "iframe", "object", "embed", "form", "input", "button", "select", "textarea", "base", "meta", "link", "svg", "math", "template", "noscript"]);

// Só http(s) e mailto. `javascript:` é o clássico; `data:` deixa embutir uma página inteira no
// link; e um href relativo poderia arrastar a navegação para dentro do app.
const hrefSeguro = urlSegura;

export function sanitize(html) {
  const tpl = document.createElement("template");
  tpl.innerHTML = html || "";
  // Some com conteúdo e tudo: o que está aqui dentro não é texto de resumo.
  tpl.content.querySelectorAll([...TAGS_APAGAR].join(",")).forEach((n) => n.remove());
  // Varre de dentro para fora: desembrulhar um pai antes moveria os filhos e a lista viva
  // do querySelectorAll pularia nós.
  for (const n of [...tpl.content.querySelectorAll("*")].reverse()) {
    const tag = n.tagName.toLowerCase();
    if (!TAGS_OK.has(tag)) {
      n.replaceWith(...n.childNodes); // desembrulha: perde a tag, mantém o texto
      continue;
    }
    for (const a of [...n.attributes]) {
      const nome = a.name.toLowerCase();
      if (nome === "open" && tag === "details") continue;
      if (!ATTRS_OK.has(nome)) { n.removeAttribute(a.name); continue; }
      if (nome === "class") {
        const ok = a.value.split(/\s+/).filter((c) => CLASSE_OK.test(c));
        if (ok.length) n.setAttribute("class", ok.join(" ")); else n.removeAttribute("class");
        continue;
      }
      if (nome === "href") {
        const seguro = hrefSeguro(a.value);
        if (seguro) { n.setAttribute("href", seguro); n.setAttribute("rel", "noopener noreferrer"); n.setAttribute("target", "_blank"); }
        else n.removeAttribute("href");
      }
    }
  }
  const div = document.createElement("div");
  div.appendChild(tpl.content.cloneNode(true));
  return div.innerHTML;
}

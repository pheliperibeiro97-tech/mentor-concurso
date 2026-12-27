// Resumos: anotações em texto rico (negrito, itálico, sublinhado, marcador, cores,
// listas), vinculadas a uma disciplina e (opcional) a um tópico. Importa de PDF/texto,
// permite editar e imprimir.
import { TIPOS_RELACAO, relacoesDe } from "../relacoes.js";
import { bindActions, toast, toastCarregando, header, vazio, confirmar, imprimir, botaoImprimir, avisoIA, ligarDropZone, escolher, escolherTopicos, focarItem, iconImprimir, pedirNumero, abrirJanela, iconMapa , plural, skeletonDoc, comOcupado, pedirTexto } from "../ui.js";
import { ligarImportArquivo } from "../pdf.js";
import { gerarEAbrirMapa } from "../mapa-mental.js";
import { esc, fmtData, todayISO, urlSegura } from "../util.js";
import { selecaoComComplementos, textoSimplesDaCopia, tirarRotulosCopiados, RE_ARTIGOS_FONTE } from "../complementos.js";
import { RE_IMG_PAGINA } from "../imagem-pagina.js";
import { matParaLeve } from "../matematica.js";
import { icone } from "../icones.js";
import { lerArquivoTexto } from "../pdf.js";
import { normalizarChips } from "../doc-link.js";
import { filtroTopicosBotaoHTML, filtroTopicosPainelHTML, ligarFiltroTopicos, itemNoFiltro } from "./questoes-filtro.js";
import { abrirSeletorEscopo } from "./seletor-escopo.js";
import { montarMarcacao } from "../marcacao.js";
import { toolbarHTML, ligarEditor, htmlDoEditor } from "../editor-rico.js";
import { latexParaHTML, texValido } from "../colar-matematica.js";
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
    <button type="button" class="${visao === "caderno" ? "on" : ""}" aria-pressed="${visao === "caderno"}" data-action="res-visao" data-v="caderno" data-tip="Cadernos, seções e páginas, com o editor">${icone("notebook")} Cadernos</button>
    <button type="button" class="${visao === "lista" ? "on" : ""}" aria-pressed="${visao === "lista"}" data-action="res-visao" data-v="lista" data-tip="Para estudar o que você já tem: revisão espaçada, gerar flashcards e questões">${icone("list")} Resumos</button>
  </div>`;

// Cores do marca-texto e do texto: src/editor-rico.js (viram classes mk-*/tx-* ao salvar).

// v0.24j: o mesmo selo de origem do Caderno (antes a lista tinha textos próprios e marcava como
// IA a página compilada sem IA).
function seloOrigemLista(r) {
  const o = r.origem || {}; const t = o.tipo || "";
  if (/^ia/.test(t) && o.incompleto) return `<span class="selo selo-vermelho">${icone("triangle-alert")} Resumo INCOMPLETO (IA)</span>`;
  if (/^ia/.test(t)) return `<span class="selo selo-amarelo">${icone("bot")} Resumo gerado pela IA</span>`;
  if (t === "organizado") return `<span class="selo selo-verde">${icone("list-tree")} Organizado sem IA</span>`;
  if (t === "compilado") return `<span class="selo selo-verde">${icone("list-tree")} Compilado sem IA</span>`;
  return "";
}
// Etiqueta do tópico curta: disciplina + começo do nome; o nome inteiro fica na dica.
function nomeTopicoCurtoLista(nome) {
  const partes = String(nome || "").split(" · ");
  const disc = partes.length > 1 ? partes[0] : "";
  const top = (partes.length > 1 ? partes[1] : partes[0]) || "";
  const curto = top.length > 50 ? top.slice(0, 48).replace(/[\s,;:]+\S*$/, "") + "…" : top;
  return disc ? `${disc} · ${curto}` : curto;
}

export default function renderResumos(root, app) {
  // Etapa 5 (§13.3): copiar da leitura da lista leva a identificação dos complementos da IA.
  if (!root._copiaComplemento) {
    root._copiaComplemento = true;
    root.addEventListener("copy", (e) => {
      const s = getSelection();
      if (!s.rangeCount || s.isCollapsed) return;
      const n = s.getRangeAt(0).commonAncestorContainer;
      const el = n.nodeType === 1 ? n : n.parentElement;
      if (!el || !(el.closest(".resumo-corpo") || el.querySelector(".resumo-corpo blockquote.rt-complemento"))) return;
      const d = selecaoComComplementos(s.getRangeAt(0));
      if (!d) return;
      matParaLeve(d);
      e.preventDefault();
      e.clipboardData.setData("text/html", d.innerHTML);
      e.clipboardData.setData("text/plain", textoSimplesDaCopia(d));
    });
  }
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
    root.innerHTML = `${header("Caderno", "Seus resumos e anotações, organizados em cadernos. Todo resumo que você gera (pela IA ou organizado sem IA) vira uma página aqui.", segVisaoHTML())}<div class="cad-host"></div>`;
    // Etapa 1B (auditoria): no celular, a explicação longa dividia uma coluna de ~100 px com as abas
    // e empurrava a folha ~270 px para baixo. A classe deixa o CSS tratar só este cabeçalho.
    root.querySelector(".page-head").classList.add("cad-head");
    renderCaderno(root.querySelector(".cad-host"), app);
    bindActions(root.querySelector(".page-head"), { "res-visao": (el) => trocarVisao(el.dataset.v) });
    return;
  }

  const lista = resumosFiltrados(st);

  root.innerHTML = `
    ${header("Caderno", "As suas páginas em lista, para revisar e treinar a partir delas", segVisaoHTML() + botaoImprimir())}

    <div class="barra-acoes">
      <input id="res-busca" type="search" class="busca-input" placeholder="Buscar nos resumos..." value="${esc(busca)}" data-tip="Busca por texto no título e no conteúdo dos seus resumos (correspondência literal, não semântica)." />
      ${filtroTopicosBotaoHTML(st, filtroTop.sel, filtroTop.aberto)}
      <span class="spacer"></span>
      <button class="btn btn-ia btn-sm" data-action="toggle-gerar" data-tip="Gerar um resumo de um material ou de várias fontes (com a IA ou organizado sem IA).">${icone("sparkles")} Gerar com IA</button>
    </div>
    ${filtroTopicosPainelHTML(st, filtroTop.sel, filtroTop.aberto)}
    ${cadernosBarraHTML(st)}

    <div class="plano-h"><h2>Páginas</h2>${st.resumos.length ? `<span class="cnt">${st.resumos.length}</span>` : ""}</div>
    <div class="lista-resumos">
      ${
        lista.length
          ? lista.map((r) => resumoHTML(st, r)).join("")
          : st.resumos.length
            ? vazio("Nenhum resumo com esse filtro\nAjuste a busca ou os tópicos selecionados para ver seus resumos.", "", icone("search"))
            : vazio(
                "Nenhuma página ainda\nGere um resumo com a IA, ou escreva em Cadernos: tudo aparece aqui para revisar e treinar.",
                `<button class="btn btn-ia btn-sm" data-action="toggle-gerar">${icone("sparkles")} Gerar com IA</button>`,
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
    const rot = `do resumo “${String((res && res.titulo) || "resumo").slice(0, 40)}”`;
    await store.esperarVezDeGerar(rot); // fila: começa quando a geração em andamento terminar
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
    "toggle-gerar": () => abrirSeletorEscopo(app, { tipo: "resumo", titulo: "Gerar com IA", escolherTipo: true, cadernoId: cadernoSel !== "todos" && cadernoSel !== "sem" ? cadernoSel : "" }),
    "abrir-no-caderno": (el) => {
      // Um editor só: a página abre no Caderno (aba Cadernos), com a árvore e o editor completo.
      abrirPaginaNoCaderno(el.getAttribute("data-id"));
      visao = "caderno"; try { localStorage.setItem(CHAVE_VISAO, visao); } catch { /* privado */ }
      app.refresh();
    },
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
      if (c) { cadernoSel = c.id; toast(`Caderno “${c.nome}” criado.`, "ok"); }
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
      if (!(await confirmar(`Apagar o caderno “${c.nome}”? As notas NÃO são apagadas: vão para o caderno de cima (ou ficam sem caderno), e os subcadernos sobem um nível.`))) return;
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
      const escolhido = await escolher(`Mover “${r.titulo}” para qual caderno?`, opcoes, { lista: true });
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
        if (r) imprimir(`Resumo · ${r.titulo}`, `<div class="print-meta">${esc(vinculoNome(st, r))}</div><div class="resumo-corpo">${sanitize(r.conteudoHTML || "")}</div>`);
        return;
      }
      // Botão do topo: imprime os resumos do filtro/busca atuais.
      const l = resumosFiltrados(st);
      if (!l.length) return toast("Nenhum resumo para imprimir com esse filtro.", "erro");
      imprimir("Páginas do Caderno: Mentor Concurso", printResumos(st, l));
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
        toast(`Combinado: aviso você em ${plural(dias, "dia", "dias")}.`);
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

// Janela modal "Novo resumo / Editar" — editor de texto rico (contenteditable + toolbar
// execCommand + importar arquivo). Passo único (sem re-render), então o conteúdo do editor
// fica preservado: uso abrirJanela. Abre em JANELA normal; o botão «Tela cheia» expande.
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
  const opcoesDisc = `<option value="">Sem disciplina</option>` + st.disciplinas.map((d) => `<option value="${d.id}" ${d.id === discId ? "selected" : ""}>${esc(d.nome)}</option>`).join("");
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
    ? `<button class="tag-topico lnk" data-action="ir-dossie" data-top="${topico.id}" data-tip="${esc(nomeTopico(st, topico))}">${esc(nomeTopicoCurtoLista(nomeTopico(st, topico)))}</button>`
    : disciplinaDe(st, r) ? `<span class="tag-topico">${esc(disciplinaDe(st, r).nome)}</span>` : ""; // Etapa 5 (M7): sem vínculo (pelo id), sem selo
  // (Onda 6) o caderno aparece junto, quando o resumo está num.
  const cadR = r.cadernoId ? (st.cadernos || []).find((c) => c.id === r.cadernoId) : null;
  const vencida = !!(r.revisao && r.revisao.proxima <= todayISO());
  const modo = revModo[r.id] || "reler";
  const revelado = revRevelado.has(r.id);
  const ocultar = vencida && modo === "recordar" && !revelado; // active recall: esconde até revelar
  const temTexto = !!textoPuro(r.conteudoHTML).trim();
  const nImg = (String(r.conteudoHTML || "").match(/<img\b/gi) || []).length; // página só com imagem não é vazia
  // Prévia compacta do conteúdo (2-3 linhas via line-clamp); o texto completo abre num <details>.
  const previa = temTexto ? esc(previaTexto(r.conteudoHTML, { separarTitulos: true })) : "";
  return `
    <div class="card resumo-item ${vencida ? "resumo-revisar" : ""}" data-foco-id="${r.id}">
      <div class="resumo-head">
        <b class="resumo-titulo" data-action="ler-resumo" data-id="${r.id}" role="button" tabindex="0" data-tip="Abrir/fechar a leitura do resumo">${esc(r.titulo)}</b>
        ${seloOrigemLista(r)}
        ${vinc}${cadR ? ` <span class="tag-caderno small" data-tip="Caderno">${icone("folder-open")} ${esc(cadR.nome)}</span>` : ""}
        <span class="spacer"></span>
        ${r.revisao && r.revisao.proxima && !vencida ? `<span class="muted small" data-tip="Próxima revisão espaçada desta página">${icone("alarm-clock")} Revisar em ${fmtData(r.revisao.proxima)}</span>` : `<span class="muted small" data-tip="Criada em">${fmtData(r.data)}</span>`}
      <div class="resumo-acoes">
        <details class="resumo-menu">
          <summary class="lnk" data-tip="Mais ações">${icone("ellipsis")}</summary>
          <div class="resumo-menu-pop">
            ${
              !r.revisao && (temTexto || nImg)
                ? `<button class="lnk" data-action="prog-rev-resumo" data-id="${r.id}" data-tip-pos="cima-dir" data-tip="Programar revisão espaçada deste resumo (curva do esquecimento: 24h/7d/15d/30d…).">${icone("alarm-clock")} Revisar (espaçada)</button>`
                : r.revisao && !vencida
                  ? `<button class="lnk" data-action="cancelar-rev-resumo" data-id="${r.id}" data-tip-pos="cima-dir" data-tip="Tirar esta página do ciclo de revisão.">${icone("alarm-clock-off")} Cancelar revisão</button>`
                  : ""
            }
            <button class="lnk" data-action="ger-flashcards" data-id="${r.id}" data-tip-pos="cima-dir" data-tip="Gera flashcards com IA a partir deste resumo.">${icone("layers")} Flashcards</button>
            <button class="lnk" data-action="ger-questoes" data-id="${r.id}" data-tip-pos="cima-dir" data-tip="Gera questões (IA) a partir deste resumo: múltipla escolha ou Certo/Errado.">${icone("notebook-pen")} Questões</button>
            <button class="lnk" data-action="mapa-mental" data-id="${r.id}" data-tip-pos="cima-dir" data-tip="Gerar um mapa mental deste resumo (IA).">${iconMapa} Mapa mental</button>
            <button class="lnk" data-action="imprimir" data-id="${r.id}" data-tip-pos="cima-dir" data-tip="Imprimir ou salvar em PDF.">${iconImprimir} Imprimir</button>
            <button class="lnk" data-action="abrir-no-caderno" data-id="${r.id}" data-tip-pos="cima-dir" data-tip="Abre a página no Caderno, com o editor.">${icone("square-pen")} Abrir no Caderno</button>
            <button class="lnk" data-action="rel-sugerir" data-id="${r.id}" data-tip-pos="cima-dir" data-tip="A IA aponta outras notas que complementam, aprofundam, exemplificam ou contradizem esta. Nada muda nas notas: você confirma ou recusa cada ligação.">${icone("link")} Sugerir ligações</button>
            <button class="lnk" data-action="mover-caderno" data-id="${r.id}" data-tip-pos="cima-dir" data-tip="Guardar este resumo num caderno.">${icone("folder-open")} Mover para caderno</button>
            <button class="lnk lnk-danger" data-action="remover" data-id="${r.id}" data-tip-pos="cima-dir" data-tip="Remover este resumo.">${icone("x")} Remover</button>
          </div>
        </details>
      </div>
      </div>
      ${ligacoesHTML(st, r)}
      ${revisaoResumoHTML(r, vencida, modo, revelado)}
      ${
        marcarAberto.has(r.id)
          ? `<div class="resumo-marcar"><p class="muted small u-m-0 u-mb-8">Marcação sobre o <b>texto extraído</b> do resumo (a formatação rica fica preservada na edição).</p><div class="mk-host" data-mk-host="${r.id}"></div></div>`
          : ocultar
            ? `<div class="resumo-conteudo resumo-oculto muted"><i>Conteúdo oculto: tente recordar o que este resumo traz e toque em “Revelar conteúdo”.</i></div>`
            : temTexto || nImg
              ? `<div class="resumo-conteudo">
                  <p class="resumo-previa">${previa || `<span class="muted">${plural(nImg, "imagem", "imagens")}</span>`}</p>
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
  if (!vencida) return ""; // a data fica no topo do cartão («Revisar em dd/mm»); cancelar, no menu
  const trava = modo === "recordar" && !revelado;
  return `<div class="ls-rev ls-rev-due res-rev">
      <div class="res-rev-topo">
        <span class="rev-chamada">${icone("bell")} Hora de revisar: você ainda lembra deste resumo?</span>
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
    const frase = rel.de === r.id ? `esta ${esc(rot)} <b>“${esc(titulo(outro))}”</b>` : `<b>“${esc(titulo(outro))}”</b> ${esc(rot)} esta`;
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
  return `<option value="">Sem tópico específico</option>` + tops.map((t) => `<option value="${t.id}" ${t.id === selecionado ? "selected" : ""}>${esc(t.nome)}</option>`).join("");
}
function nomeTopico(st, t) {
  const d = st.disciplinas.find((x) => x.id === t.disciplinaId);
  return `${d ? d.nome + " · " : ""}${t.nome}`;
}
// Etapa 5 (M7): a disciplina vinculada pelo id (existe o registro); null se não houver vínculo.
function disciplinaDe(st, r) {
  return r.disciplinaId ? (st.disciplinas || []).find((x) => x.id === r.disciplinaId) || null : null;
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
// Etapa 5 (M5): `separarTitulos` põe « · » depois de cada título (só no cartão da lista). Sem a opção,
// a saída é a de sempre: a busca da árvore do Caderno procura o termo neste texto.
export function previaTexto(html, { separarTitulos = false } = {}) {
  const tpl = document.createElement("template");
  tpl.innerHTML = String(html || "").replace(/<\/(p|h[1-6]|li|div|blockquote|summary|tr|td|th|pre)>|<br\s*\/?>/gi, (m) => m + (separarTitulos && /^<\/h[1-6]/i.test(m) ? " · " : " "));
  const t = (tpl.content.textContent || "").replace(/\s+/g, " ").trim();
  return separarTitulos ? t.replace(/^(?:·\s*)+/, "").replace(/(?:\s*·)+\s*$/, "").replace(/(\s·)(?:\s·)+/g, "$1") : t;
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
  "img", // só data:image (F76), conferida abaixo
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
  tirarRotulosCopiados(tpl.content); // Etapa 5 (§13.3): o rótulo vem do CSS, nunca do HTML guardado
  // Etapa 3: fórmula desenhada. O conteúdo de .rt-math / .rt-math-block é SEMPRE recalculado a
  // partir de data-tex (um fallback forjado, que diga outra coisa, não sobrevive; o DOM do KaTeX
  // não é gravado). Acima de 2.000 caracteres, ou sem LaTeX, o nó vira texto comum.
  tpl.content.querySelectorAll(".rt-math, .rt-math-block").forEach((n) => {
    const tex = n.getAttribute("data-tex");
    const ok = tex != null && texValido(tex) && ((n.tagName === "SPAN" && n.classList.contains("rt-math")) || (n.tagName === "DIV" && n.classList.contains("rt-math-block")));
    if (ok) { n.innerHTML = latexParaHTML(tex); return; }
    n.removeAttribute("data-tex");
    n.classList.remove("rt-math", "rt-math-block");
  });
  // Etapa 4 (M5): material vinculado. data-doc-id só em span.rt-doc-link e com id válido
  // (/^[a-z0-9_-]{4,64}$/i); o conteúdo vira só o texto (o título). Fora disso, texto comum.
  normalizarChips(tpl.content);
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
    // Imagem da página: só a embutida (data:). Endereço de fora avisaria um site a cada leitura.
    if (tag === "img" && !RE_IMG_PAGINA.test(n.getAttribute("src") || "")) { n.remove(); continue; }
    for (const a of [...n.attributes]) {
      const nome = a.name.toLowerCase();
      if (tag === "img" && (nome === "src" || nome === "alt")) continue;
      if (nome === "open" && tag === "details") continue;
      // data-tex: só no nó de fórmula (já validado acima); em qualquer outra tag, some.
      if (nome === "data-tex" && ((tag === "span" && n.classList.contains("rt-math")) || (tag === "div" && n.classList.contains("rt-math-block")))) continue;
      // data-doc-id: só no chip (já validado por normalizarChips). contenteditable nunca passa.
      if (nome === "data-doc-id" && tag === "span" && n.classList.contains("rt-doc-link")) continue;
      // F74 E3: página do material no atalho («abrir na pág. N» do bloco de grifos), só número.
      if (nome === "data-doc-pag" && tag === "span" && n.classList.contains("rt-doc-link") && /^\d{1,5}$/.test(a.value)) continue;
      // Frente 67 (D-67g): a nota «também está no seu material», só no complemento e só com números de artigo.
      if (nome === "data-artigos-fonte" && tag === "blockquote" && n.classList.contains("rt-complemento") && RE_ARTIGOS_FONTE.test(a.value)) continue;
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
  // v0.24 (G12): toda tabela vira tabela do editor (borda, cabeçalho, rolagem), venha ela da IA,
  // de uma colagem do Word/Excel ou de uma nota antiga.
  tpl.content.querySelectorAll("table").forEach((t) => t.classList.add("rt-tabela"));
  const div = document.createElement("div");
  div.appendChild(tpl.content.cloneNode(true));
  return div.innerHTML;
}

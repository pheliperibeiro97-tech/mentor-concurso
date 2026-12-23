// Base documental: importar conteúdo das aulas (PDF em blocos, foto/escaneado, .txt
// ou texto colado), visualizar, vincular a tópico e buscar (busca textual; semântica
// fica na v2).
//
// OCR/Visão (econômico): o texto sai SEMPRE do pdf.js (grátis, offline). A Visão do
// Gemini só entra nas PÁGINAS-LACUNA (sem camada de texto) e SOB CLIQUE — nunca
// transcreve o PDF inteiro. Offline, as páginas sem texto ficam como pendência
// registrada até a IA estar conectada.
import { ehDocx, docxParaTexto } from "../docx.js";
import { abrirSeletorEscopo } from "./seletor-escopo.js";
import { bindActions, toast, toastCarregando, header, seloBadge, vazio, confirmar, escolher, escolherVarios, avisoIA, ligarDropZone, focarItem, pedirNumero, pedirTexto, abrirJanela, iconMapa, plural, comOcupado, campoEscolhaHTML } from "../ui.js";
import { ajudaTitulo } from "./pecas-comuns.js";
import { barraControles, checkSelecao, faixaMentor } from "./edital-pecas.js";
import { esc, fmtData, msgErro } from "../util.js";
import { abasMateriaisHTML, ligarAbasMateriais } from "../materiais-abas.js";
import { icone } from "../icones.js";
import { extrairPdfPaginas, rasterizarPaginas, rasterizarPaginasStream, arquivoParaBase64, ehExportQuestoes } from "../pdf.js";
import { extrairTextoArquivo } from "../ia-provider.js";
import { abrirVisualizadorPdf } from "../pdfviewer.js";
import { gerarEAbrirMapa } from "../mapa-mental.js";
import { adiar, limparAdiados, ligarAdiados } from "../adiado.js";
import { detectarEstrutura, limparRuidoDePaginas, ehEstruturaForte, disciplinaDoDocumento, tituloCurtoDoc, ordenarDocumentos, cursosConhecidos, GRUPO_AVULSOS } from "../estrutura.js";

// Grupos (disciplina/tópico) RECOLHIDOS na lista de materiais. Vive na sessão, como o
// equivalente do Plano do cursinho: com uma aula por PDF, uma disciplina sozinha ocupa dezenas
// de cartões e chegar à seguinte é rolagem pura.
const gruposRecolhidos = new Set();

// DESEMPENHO (Onda 4, 29/11/2026): com 495 materiais a tela montava 3.969 botões e 49.600 nós,
// e cada clique redesenhava tudo (~280 ms no computador; de 3 a 5 vezes isso no celular). O
// conteúdo de um <details> FECHADO — os dois menus do cartão, a lista de tópicos, um grupo
// inteiro — só entra no DOM quando ele é aberto (src/adiado.js). Com muitos materiais, os
// grupos começam recolhidos; sem agrupar, a lista mostra 60 por vez.
let gruposIniciados = false;
const MUITOS_MATERIAIS = 40;
let limiteLista = 60;

// Mini-diálogo de FAIXA DE PÁGINAS (de–até) para gerar/extrair de um trecho por número de página.
// Devolve { de, ate } (validado, 1..maxPag) ou null se cancelar.
function pedirFaixaPaginas(maxPag) {
  return new Promise((resolve) => {
    const ov = document.createElement("div");
    ov.className = "modal-overlay";
    ov.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <p class="modal-msg">Gerar de quais páginas? (1 a ${maxPag})</p>
        <div class="num-linha" style="gap:8px">
          Da página <input class="fp-de num-input" type="number" min="1" max="${maxPag}" value="1" style="width:80px" />
          até <input class="fp-ate num-input" type="number" min="1" max="${maxPag}" value="${maxPag}" style="width:80px" />
        </div>
        <div class="modal-acoes">
          <button class="btn btn-ghost" data-c="cancel">Cancelar</button>
          <button class="btn btn-primary" data-c="ok">Gerar</button>
        </div>
      </div>`;
    document.body.appendChild(ov);
    const fechar = (v) => { ov.remove(); resolve(v); };
    const ler = () => {
      let de = parseInt(ov.querySelector(".fp-de").value, 10);
      let ate = parseInt(ov.querySelector(".fp-ate").value, 10);
      if (isNaN(de) || isNaN(ate)) return null;
      de = Math.max(1, Math.min(maxPag, de));
      ate = Math.max(de, Math.min(maxPag, ate));
      return { de, ate };
    };
    ov.addEventListener("click", (e) => {
      if (e.target === ov || e.target.closest('[data-c="cancel"]')) return fechar(null);
      if (e.target.closest('[data-c="ok"]')) return fechar(ler());
    });
    ov.querySelector(".fp-de").focus();
  });
}

let busca = "";
let abertoId = null;
let detectDoc = null; // docId com o painel de "detectar tópicos" aberto
let detectResultado = null; // [{topico, paginas}] detectados
let detectando = false;
let topicosDocAberto = null; // docId com o editor de "tópicos que este material cobre" aberto
let pendingPdf = null; // data URL do PDF escolhido, p/ salvar junto ao documento
let pendingImg = null; // data URL da imagem (foto/escaneado) escolhida
let pendingPaginas = null; // [{n,texto,vazia,temImagem,ocr}] da extração por página
let pendingEstrutura = null; // estrutura detectada (blocos) do PDF importado, p/ salvar junto
let estruturaEditando = new Set(); // docIds com o painel de estrutura em modo EDIÇÃO (F3)
let textoBrutoAberto = new Set(); // docIds mostrando o texto bruto em vez do sumário navegável
let ocrAberto = new Set(); // docIds com a ferramenta manual de Visão por página aberta (via menu)
let ocrEmCurso = false;
let semQuery = ""; // busca semântica
let semResultados = null; // null = ainda não buscou; [] = buscou e nada
let semBuscando = false;
// F74 E2: modo Selecionar (ações em lote) e a ordem da lista.
let selDocs = false;
const docSel = new Set();
const ORDEM_DOCS = [
  { v: "titulo", nome: "Título", tip: "Pelo título, com a numeração em ordem (Aula 2 antes de Aula 10)." },
  { v: "recentes", nome: "Mais recentes", tip: "Os importados ou atualizados por último primeiro." },
  { v: "topico", nome: "Tópico do edital", tip: "Pelo primeiro tópico do edital vinculado; os sem tópico no fim." },
];
function ordemDocs(st) { const v = st.config && st.config.materialOrdem; return ORDEM_DOCS.some((o) => o.v === v) ? v : "titulo"; }
function ordenarLista(st, docs) {
  const ordem = ordemDocs(st);
  const natural = (a, b) => String(a.titulo || "").localeCompare(String(b.titulo || ""), "pt", { numeric: true });
  if (ordem === "recentes") return [...docs].sort((a, b) => String(b.atualizadoEm || b.criadoEm || "").localeCompare(String(a.atualizadoEm || a.criadoEm || "")) || natural(a, b));
  if (ordem === "topico") {
    const nome = (d) => { const id = (d.topicoIds && d.topicoIds[0]) || d.topicoId; const t = id && st.topicos.find((x) => x.id === id); return t ? nomeTopico(st, t) : null; };
    return [...docs].sort((a, b) => { const na = nome(a), nb = nome(b); if (!na !== !nb) return na ? -1 : 1; return (na && nb ? na.localeCompare(nb, "pt", { numeric: true }) : 0) || natural(a, b); });
  }
  return [...docs].sort(natural);
}
// Última página lida neste aparelho (a mesma chave do leitor, src/leitor.js: CHAVE_ULTIMA). Lida
// aqui direto para não carregar o leitor inteiro só para mostrar «parou na pág. N» no cartão.
function ultimaPaginaDoc(docId) {
  try { const u = (JSON.parse(localStorage.getItem("mentor_leitor_ultima_v1") || "{}") || {})[docId]; return u && Number(u.n) > 0 ? Number(u.n) : null; } catch (_) { return null; }
}
// Fase 6 — Materiais indexa só material/resumo; Lei Seca/Jurisprudência têm índice no próprio módulo.
const SEM_ESCOPO_MAT = { tipos: ["material", "resumo"] };

// Realça (em <mark>) as ocorrências de um termo num texto (após escapar HTML).
function realcar(textoEsc, termo) {
  const t = (termo || "").trim();
  if (t.length < 2) return textoEsc;
  const re = new RegExp("(" + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "gi");
  return textoEsc.replace(re, "<mark>$1</mark>");
}
// Realça cada palavra relevante (>=4 letras) de uma consulta.
function realcarTermos(texto, consulta) {
  let h = esc(texto);
  const palavras = [...new Set((consulta || "").toLowerCase().split(/\s+/).filter((w) => w.length >= 4))];
  for (const p of palavras) h = realcar(h, p);
  return h;
}
// Trecho do material em volta da 1ª ocorrência do termo (para mostrar no resultado textual).
function trechoBusca(texto, termo) {
  const low = (texto || "").toLowerCase();
  const i = low.indexOf((termo || "").toLowerCase());
  if (i < 0) return "";
  const ini = Math.max(0, i - 70);
  const fim = Math.min(texto.length, i + termo.length + 110);
  return (ini > 0 ? "…" : "") + texto.slice(ini, fim).trim() + (fim < texto.length ? "…" : "");
}

// Converte o PDF para data URL SEM montar a string gigante byte a byte na thread principal.
// A versão antiga fazia `binary += String.fromCharCode(byte)` num laço: uma apostila de 30 MB
// virava ~60 MB de string UTF-16 + ~40 MB de base64, tudo de uma vez e travando a interface
// (no celular, a aba costuma ser encerrada por falta de memória). O FileReader faz o mesmo
// trabalho em código nativo, fora da thread de layout.
function abToDataUrl(ab) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(new Blob([ab], { type: "application/pdf" }));
  });
}

// Teto de tamanho do PDF guardado para visualização. No celular guardar 50 MB em IndexedDB
// (e recarregá-lo a cada abertura do material) é inviável — o TEXTO extraído continua salvo
// normalmente, só a cópia do arquivo original é dispensada.
function tetoPdfGuardado() {
  const toque = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  return (toque ? 12 : 50) * 1024 * 1024;
}

function fileToDataUrl(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

function ehImagem(f) {
  return /^image\//.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name);
}

function resetPendentes() {
  pendingPdf = null;
  pendingImg = null;
  pendingPaginas = null;
  pendingEstrutura = null;
}

// Painel EDITÁVEL da ESTRUTURA (F3): por bloco, edita título, tópico do edital, faixa de páginas,
// remove e vê a miniatura da página. Usado no import (docId vazio → pendingEstrutura) e no card
// do material salvo (docId → d.estrutura). `store` permite o select de tópicos e o "Aplicar".
function estruturaResumoHTML(est, store, docId) {
  if (!est || !Array.isArray(est.blocos) || !est.blocos.length) return "";
  const st = store ? store.get() : null;
  const topOpts = (sel) =>
    `<option value="">Sem tópico</option>` +
    (st ? st.topicos.map((t) => `<option value="${t.id}" ${sel === t.id ? "selected" : ""}>${esc(nomeTopico(st, t))}</option>`).join("") : "");
  const comTopico = est.blocos.filter((b) => b.topicoId).length;
  const dAttr = docId ? ` data-doc="${docId}"` : "";
  const linhas = est.blocos
    .map((b, i) => {
      const ind = "margin-left:" + ((b.nivel || 1) - 1) * 12 + "px";
      const tipoTag = b.tipo !== "teoria" ? `<span class="mini-tag">${esc(b.tipo)}${b.banca ? " " + esc(b.banca) : ""}</span>` : "";
      const aviso = (b.confianca || 1) < 0.6 ? `<span class="estr-aviso" data-tip="Baixa confiança: confira o título e as páginas.">${icone("triangle-alert")}</span>` : "";
      return `<li class="estr-edit" style="${ind}" data-i="${i}">
        <div class="estr-edit-l1">
          <span class="estr-num">${esc(b.numero || "")}</span>${aviso}
          <input class="prev-inp estr-titulo" data-i="${i}" value="${esc(b.titulo)}" />
          <button class="prev-remover" data-action="estr-remover" data-i="${i}"${dAttr} data-tip="Remover este tópico do material">${icone("x")}</button>
        </div>
        <div class="estr-edit-l2">
          <label class="inline small">Tópico <select class="estr-topico" data-i="${i}"${dAttr}>${topOpts(b.topicoId)}</select></label>
          <label class="inline small">págs <input type="number" min="1" class="estr-pini" data-i="${i}"${dAttr} value="${b.pIni || ""}" /> a <input type="number" min="1" class="estr-pfim" data-i="${i}"${dAttr} value="${b.pFim || ""}" /></label>
          ${tipoTag}
          <button class="lnk" data-action="estr-thumb" data-i="${i}" data-pag="${b.pIni}"${dAttr} data-tip="Ver a página inicial deste tópico">${icone("eye")} pág. ${b.pIni}</button>
        </div>
        <div class="estr-thumb-host" data-i="${i}"></div>
      </li>`;
    })
    .join("");
  // aulaTitulo às vezes é ruído (marca d'água "111", número solto) — só exibe se parecer um título real.
  const aulaTit = est.aulaTitulo && !/^[\d\s.\-–]+$/.test(est.aulaTitulo) && est.aulaTitulo.length >= 4 ? est.aulaTitulo : "";
  const aula = est.aulaNome ? ` · aula do cursinho: <b>${esc(est.aulaNome)}</b>` : (aulaTit ? ` · ${esc(aulaTit)}` : "");
  const baixaConf = est.blocos.filter((b) => (b.confianca || 1) < 0.6).length;
  const avisoConf = baixaConf ? ` · <span class="estr-aviso">${icone("triangle-alert")} ${baixaConf} a conferir</span>` : "";
  const refino = store && store.iaDisponivel()
    ? `<button class="btn btn-ghost btn-sm" data-action="refinar-estrutura-ia"${dAttr} data-tip="A IA casa cada título com o tópico do edital (manda só os títulos).">${icone("sparkles")} Refinar vínculos (IA)</button>`
    : "";
  const temPdf = docId && st && store.temPdfDoc((st.documentos || []).find((x) => x.id === docId));
  const caprichar = temPdf && store.iaDisponivel()
    ? `<button class="btn btn-ghost btn-sm" data-action="caprichar-estrutura" data-doc="${docId}" data-tip="A IA relê a página do sumário (imagem) e reconstrói os tópicos com fidelidade.">${icone("wand-sparkles")} Refazer tópicos pelo sumário (IA)</button>`
    : "";
  const aplicar = docId
    ? `<button class="btn btn-primary btn-sm" data-action="aplicar-estrutura" data-doc="${docId}" data-tip="Vincula o material aos tópicos do sumário (com as faixas de página).">${icone("check")} Aplicar tópicos ao material</button>`
    : `<span class="muted small">Os tópicos são aplicados ao salvar o material.</span>`;
  const nB = est.blocos.length;

  // MODO "PRONTO" (import, sem docId): lista LIMPA e legível dos tópicos, com o editor técnico
  // (título/tópico/páginas/miniatura/confiança) recolhido em "Ajustar (avançado)". Reduz o ruído
  // que o usuário apontou ("tópicos feios na importação") sem perder a edição fina.
  if (!docId) {
    const listaLimpa = est.blocos
      .map((b) => {
        const ind = "margin-left:" + ((b.nivel || 1) - 1) * 14 + "px";
        const tag = b.tipo !== "teoria" ? ` <span class="mini-tag">${esc(b.tipo)}${b.banca ? " " + esc(b.banca) : ""}</span>` : "";
        const pg = b.pIni ? `<span class="estr-prev-pg">${b.pFim && b.pFim > b.pIni ? `págs ${b.pIni} a ${b.pFim}` : `pág. ${b.pIni}`}</span>` : "";
        const dot = (b.confianca || 1) < 0.6 ? `<span class="estr-aviso" data-tip="Baixa confiança: confira no avançado.">${icone("triangle-alert")}</span>` : "";
        return `<li class="estr-prev-item" style="${ind}">
          <span class="estr-num">${esc(b.numero || "")}</span>
          <span class="estr-prev-t">${esc(b.titulo)}</span>${tag}${dot}${pg}
        </li>`;
      })
      .join("");
    return `<div class="estr-card estr-pronto">
      <div class="estr-pronto-head">${icone("list-tree")} Sumário: <b>${nB}</b> ${nB === 1 ? "tópico do material" : "tópicos do material"}${aula} <span class="muted small">(${esc(rotuloOrigem(est.origem))})</span>${avisoConf}</div>
      <ul class="estr-preview">${listaLimpa}</ul>
      <details class="estr-avancado">
        <summary>${icone("sliders-horizontal")} Ajustar tópicos (avançado)</summary>
        <p class="muted small u-mt-8 u-mb-8">Ajuste título, tópico do edital e faixa de páginas; remova o que não quiser. ${icone("eye")} confere a página.</p>
        <ul class="estr-lista">${linhas}</ul>
        ${refino ? `<div class="estr-acoes u-mt-8 u-flex u-wrap">${refino}</div>` : ""}
      </details>
      <p class="muted small u-mt-8">Os tópicos são aplicados ao salvar o material.</p>
    </div>`;
  }

  // MODO COMPLETO (card do material salvo): editor técnico direto, com aplicar/caprichar.
  return `<details class="estr-card" open>
    <summary>${icone("files")} Sumário: <b>${nB}</b> ${nB === 1 ? "tópico do material" : "tópicos do material"} · ${comTopico}/${nB} vinculado${comTopico === 1 ? "" : "s"} ao edital${aula}${avisoConf} <span class="muted small">(${esc(rotuloOrigem(est.origem))})</span></summary>
    <p class="muted small u-mt-8 u-mb-8">Revise: ajuste título, tópico e páginas, remova o que não quiser. Toque ${icone("eye")} para conferir a página.</p>
    <ul class="estr-lista">${linhas}</ul>
    <div class="estr-acoes u-mt-8 u-flex u-wrap">${caprichar}${refino}${aplicar}</div>
  </details>`;
}

// Rótulo amigável de como a estrutura foi detectada.
function rotuloOrigem(o) {
  return { "ia-sumario": "sumário lido pela IA", indice: "Índice/Sumário", outline: "marcadores do PDF", numeracao: "numeração das seções", marcador: "marcadores #NN", fonte: "tamanho de fonte" }[o] || o || "";
}

// Trecho de texto de um bloco = recortado das páginas (modelo "faixa de páginas"); usa override
// manual se houver; cai no texto inteiro quando não há páginas.
function textoDoBloco(d, b) {
  if (b && b.textoOverride) return b.textoOverride;
  if (Array.isArray(d.paginas) && d.paginas.length && b) {
    const t = d.paginas.filter((p) => p.n >= b.pIni && p.n <= b.pFim).map((p) => p.texto || "").join("\n\n").trim();
    if (t) return t;
  }
  return (d.texto || "").trim();
}

// Dias até uma data ISO (yyyy-mm-dd), em relação a hoje. Negativo = atrasada.
function diasAteISO(iso) {
  if (!iso) return null;
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const alvo = new Date(iso + "T00:00:00");
  return Math.round((alvo - hoje) / 86400000);
}
// Rótulo curto do estado de revisão de um tópico (ou "" se não agendado).
function rotuloRevisao(st, topicoId) {
  if (!topicoId) return "";
  const r = (st.revisoesTopico || []).find((x) => x.topicoId === topicoId);
  if (!r) return "";
  const d = diasAteISO(r.proxima);
  const txt = d == null ? "revisão agendada" : d < 0 ? "revisão atrasada" : d === 0 ? "revisar hoje" : `revisão em ${d} d`;
  return `<span class="sum-rev-badge ${d != null && d <= 0 ? "due" : ""}" data-tip="Revisão espaçada deste tópico (Central de Revisões).">${icone("repeat")} ${txt}</span>`;
}

// O corpo do cartão quando o material tem sumário: "Ver sumário" — ÁRVORE recolhível aninhada por
// nível (pais contêm filhos). Cada seção: lê o trecho daquelas páginas, gera deste bloco, e ENTRA na
// REVISÃO POR TÓPICOS (revisão espaçada). Botão "abrir pág." leva ao PDF na página.
function sumarioNavegavelHTML(d, store) {
  const st = store.get();
  const nomeTop = (id) => { if (!id) return null; const t = st.topicos.find((x) => x.id === id); return t ? nomeTopico(st, t) : null; };
  const temIA = store.iaDisponivel();
  const blocos = d.estrutura.blocos || [];

  // Aninha a lista plana por `nivel`: um bloco é filho do último bloco de nível menor.
  const nodes = blocos.map((b, i) => ({ b, i, filhos: [] }));
  const raiz = [], pilha = [];
  for (const nd of nodes) {
    const niv = nd.b.nivel || 1;
    while (pilha.length && (pilha[pilha.length - 1].b.nivel || 1) >= niv) pilha.pop();
    if (pilha.length) pilha[pilha.length - 1].filhos.push(nd); else raiz.push(nd);
    pilha.push(nd);
  }

  const render = (nd) => {
    const { b, i } = nd;
    const tn = nomeTop(b.topicoId);
    // Mesmo tratamento do chip de "tópicos vinculados" do cartão (topicosVinculadosHTML):
    // rótulo curto + tooltip com o nome inteiro só quando truncar — senão o sumário vira
    // uma parede de texto com o nome completo do item do edital em cada linha.
    const tnCurto = tn ? rotuloCurtoTopico(tn) : null;
    const tipoTag = b.tipo !== "teoria" ? `<span class="mini-tag">${esc(b.tipo)}${b.banca ? " " + esc(b.banca) : ""}</span>` : "";
    const verPdf = store.temPdfDoc(d) ? `<button class="lnk" data-action="ler-pdf-pag" data-id="${d.id}" data-pag="${b.pIni}" data-tip="Abrir esta página no PDF">${icone("file-text")} abrir pág. ${b.pIni}</button>` : "";
    const ehQuestoes = b.tipo === "questoes" || b.tipo === "lista";
    const gerar = temIA
      ? `<details class="doc-mais sum-gerar-menu">
           <summary class="lnk" data-tip="Gera a partir DESTE conteúdo (págs. ${b.pIni} a ${b.pFim}).">${icone("sparkles")} Gerar deste tópico ${icone("chevron-down")}</summary>
           <div class="doc-mais-pop" role="menu">
             <button class="menu-item" data-action="bloco-flashcards" data-id="${d.id}" data-bi="${i}">${icone("layers")} Flashcards</button>
             <button class="menu-item" data-action="bloco-questoes" data-id="${d.id}" data-bi="${i}">${icone("notebook-pen")} Questões</button>
             <button class="menu-item" data-action="bloco-questoes-ce" data-id="${d.id}" data-bi="${i}">${icone("check")} Questões C/E</button>
             <button class="menu-item" data-action="bloco-mapa" data-id="${d.id}" data-bi="${i}">${iconMapa} Mapa mental</button>
             ${ehQuestoes ? `<button class="menu-item" data-action="bloco-extrair" data-id="${d.id}" data-bi="${i}" data-tip="Extrai as questões já prontas deste tópico do material (não inventa).">${icone("clipboard-list")} Extrair questões prontas</button>` : ""}
           </div>
         </details>`
      : "";
    // Revisão por tópicos: só quando o bloco está vinculado a um tópico do edital.
    const revBtn = b.topicoId
      ? `<button class="lnk" data-action="sum-revisar-topico" data-top="${b.topicoId}" data-tip="Programa uma revisão espaçada deste tópico (aparece na Central de Revisões).">${icone("repeat")} Revisar este tópico</button>`
      : "";
    const aviso = (b.confianca || 1) < 0.6 ? `<span class="estr-aviso" data-tip="Baixa confiança: confira no Sumário (menu do material).">${icone("triangle-alert")}</span> ` : "";
    const filhosHTML = nd.filhos.length ? `<div class="sum-filhos">${nd.filhos.map(render).join("")}</div>` : "";
    return `<details class="sum-bloco" data-niv="${b.nivel || 1}">
      <summary>${icone("chevron-right")}<span class="estr-num">${esc(b.numero || "")}</span> ${aviso}<span class="sum-titulo">${esc(b.titulo)}</span> <span class="muted small">p.${b.pIni} a ${b.pFim}</span> ${tipoTag} ${tn ? `<span class="estr-top"${tnCurto !== tn ? ` data-tip="${esc(tn)}" data-tip-pos="cima-esq"` : ""}>→ ${esc(tnCurto)}</span>` : ""} ${rotuloRevisao(st, b.topicoId)}</summary>
      <div class="sum-corpo">
        <div class="sum-corpo-acoes">${verPdf}${revBtn}${gerar}</div>
        <div class="doc-corpo">${esc(textoDoBloco(d, b)) || "<i>vazio</i>"}</div>
        ${filhosHTML}
      </div>
    </details>`;
  };

  const temTopicos = blocos.some((b) => b.topicoId);
  const revTodos = temTopicos
    ? `<button class="btn btn-ghost btn-sm" data-action="sum-revisar-todos" data-id="${d.id}" data-tip="Programa revisão espaçada de todos os tópicos vinculados deste material.">${icone("repeat")} Programar revisão dos tópicos</button>`
    : "";
  // Convite para a IA reler o sumário — só quando o determinístico NÃO resolveu.
  //
  // A regra era o contrário: qualquer sumário que não viesse da IA (`origem !== "ia-sumario"`)
  // ganhava o aviso de "método antigo". Depois da v0.8.3 isso ficou de cabeça para baixo: o
  // sumário lido do ÍNDICE do próprio PDF é o mais fiel (medido: 339/339 blocos na página
  // certa, contra 260 pela IA), e o app pedia para trocá-lo justamente pelo caminho que erra.
  // Agora o convite aparece só onde a Visão ganha mesmo: estrutura fraca (fonte/marcador/
  // outline, ou blocos sem página) — tipicamente PDF escaneado ou sem índice legível.
  const fraca = !ehEstruturaForte(d.estrutura);
  const semPagina = blocos.filter((b) => b.pIni == null).length;
  const estruturaFraca = fraca && store.temPdfDoc(d) && store.iaDisponivel()
    ? `<div class="sum-nudge">
         ${icone("wand-sparkles")}
         <span>Este sumário saiu de um sinal fraco (${esc(rotuloOrigem(d.estrutura.origem) || "sem índice legível")}${semPagina ? `, ${plural(semPagina, "bloco sem página", "blocos sem página")}` : ""}). Se o PDF tiver um índice em imagem, a IA consegue lê-lo.</span>
         <button class="btn btn-primary btn-sm" data-action="caprichar-estrutura" data-doc="${d.id}">${icone("wand-sparkles")} Refazer tópicos pelo sumário (IA)</button>
       </div>`
    : "";
  return `<div class="sum-nav">
    <div class="sum-nav-head">
      <span class="muted small">${icone("list-tree")} Sumário: selecione um tópico para ler o trecho e revisar por partes.</span>
      ${revTodos}
    </div>
    ${estruturaFraca}
    ${raiz.map(render).join("")}
  </div>`;
}

// Lê as edições do painel de estrutura de volta do DOM para os blocos (sem perder o foco).
function lerEstruturaDoDOM(root, est) {
  if (!est || !est.blocos) return est;
  for (let i = 0; i < est.blocos.length; i++) {
    const tit = root.querySelector(`.estr-titulo[data-i="${i}"]`);
    const top = root.querySelector(`.estr-topico[data-i="${i}"]`);
    const pi = root.querySelector(`.estr-pini[data-i="${i}"]`);
    const pf = root.querySelector(`.estr-pfim[data-i="${i}"]`);
    if (tit) est.blocos[i].titulo = tit.value.trim();
    if (top) est.blocos[i].topicoId = top.value || null;
    if (pi && pi.value) est.blocos[i].pIni = Math.max(1, parseInt(pi.value, 10) || est.blocos[i].pIni);
    if (pf && pf.value) est.blocos[i].pFim = Math.max(est.blocos[i].pIni, parseInt(pf.value, 10) || est.blocos[i].pFim);
  }
  return est;
}

// Os rótulos do menu do material («Abrir no programa», «Trocar arquivo vinculado») dependem de o arquivo existir
// NESTE computador. Confere uma vez por visita (no máximo a cada 15 s) e só redesenha se algo mudou.
let ultimaConferenciaPdfs = 0;
const assinaturaPdfs = (store) => store.get().documentos.map((d) => (d.caminhoOriginal ? store.pdfConferidoAqui(d.id) : "-")).join("");

// F74 E9 (§10): faixa do Mentor em Materiais. Material sem tópico (o plano e o Mentor não sabem o que ele cobre) e
// material com páginas escaneadas sem texto (o Mentor só lê o que tem texto). Cada aviso leva à ação.
function faixaMateriais(st) {
  const docs = st.documentos || [];
  const semTop = docs.filter((d) => !(Array.isArray(d.topicoIds) && d.topicoIds.length) && !d.topicoId);
  const semTexto = docs.filter((d) => Array.isArray(d.paginas) && d.paginas.some((p) => p.vazia && !p.ocr));
  if (!st.topicos.length && !semTexto.length) return "";
  return faixaMentor([
    st.topicos.length && semTop.length ? { tipo: "relevancia", html: `<b>${semTop.length}</b> ${semTop.length === 1 ? "material está" : "materiais estão"} sem tópico do edital. Sem o vínculo, o plano e o Mentor não sabem o que ${semTop.length === 1 ? "ele cobre" : "eles cobrem"}.`, acoes: `<button type="button" class="btn btn-ghost btn-sm" data-action="faixa-vincular" data-id="${semTop[0].id}">Vincular ${semTop.length === 1 ? "" : "o primeiro"}</button>` } : null,
    semTexto.length ? { tipo: "lacunas", html: `<b>${semTexto.length}</b> ${semTexto.length === 1 ? "material tem" : "materiais têm"} páginas escaneadas, sem texto. O Mentor só lê o que tem texto.`, acoes: `<button type="button" class="btn btn-ghost btn-sm" data-action="ir-ocr" data-id="${semTexto[0].id}">Ver</button>` } : null,
  ]);
}

export default function renderDocumentos(root, app) {
  const { store } = app;
  const st = store.get();
  if (store.podeVincularArquivo() && Date.now() - ultimaConferenciaPdfs > 15000) {
    ultimaConferenciaPdfs = Date.now();
    const antes = assinaturaPdfs(store);
    store.situacaoPdfsLocais().then(() => { if (root.isConnected && assinaturaPdfs(store) !== antes) app.refresh(); }).catch(() => {});
  }
  // Foco num material específico (Dossiê): limpa a busca, expande o texto e rola até ele.
  let focoDoc = null;
  if (app.params && app.params.focoDocId) {
    focoDoc = app.params.focoDocId;
    app.params.focoDocId = null;
    busca = "";
    abertoId = focoDoc;
  }
  // Material não tem mais marcação; vindo do dossiê, basta focar o item.
  if (app.params && app.params.marcarId) app.params.marcarId = null;
  const docs = docsFiltrados(store, st);

  const opcoesTopico = st.topicos
    .map((t) => `<option value="${t.id}">${esc(nomeTopico(st, t))}</option>`)
    .join("");

  // "topico" saiu do seletor (agrupava pelo tópico primário e escondia o material dos demais
  // que ele cobre). Quem tinha essa preferência gravada volta ao padrão em vez de ficar num
  // modo sem opção correspondente na tela.
  const agrup = st.config.materialAgrupamento === "nenhum" ? "nenhum" : "disciplina";
  if (!gruposIniciados && docs.length) {
    gruposIniciados = true;
    if (docs.length > MUITOS_MATERIAIS && agrup === "disciplina") for (const g of agruparDocs(st, docs, agrup)) if (g.titulo) gruposRecolhidos.add(g.titulo);
  }

  root.innerHTML = `
    ${header("Materiais", "Importe o conteúdo das aulas (PDF, Word, imagem ou texto), leia, anote e pesquise por dentro dele.", `${abasMateriaisHTML("documentos")}<button class="btn btn-add btn-sm doc-add-cel" data-action="toggle-form" data-tip="Adicionar uma aula ou conteúdo à sua base de estudo.">Adicionar material</button><button class="btn btn-ia btn-sm" data-action="gerar-varias" data-tip="Juntar vários materiais, resumos, notas e aulas (ou arquivos do computador) e gerar um resumo, questões, flashcards ou um mapa sobre um foco.">${icone("sparkles")} Gerar com IA</button>`, {
      // F74 E2 (D-74g): a faixa fixa «Em Gerar com IA, junte…» virou o «i» do título.
      ajuda: ajudaTitulo("Cada material tem Ler, Gerar e o ···.\nGerar (no cartão): resumo, questões, flashcards ou mapa mental só deste material.\nGerar com IA (no alto): junta vários materiais, resumos, notas e aulas gravadas sobre um foco.\nNo ···: grifos e notas, perguntar ao Mentor, extrair o que já está no material (questões prontas, leis e julgados) e dois grupos que abrem ali mesmo: Organizar (edital, disciplina, nome) e Gerenciar arquivo e sumário.", { assunto: "os Materiais", guia: "materiais" }),
    })}

    ${faixaMateriais(st)}
    <details class="card buscas-card buscas-recolhida"${busca || semResultados !== null ? " open" : ""}>
      <summary class="buscas-summary">${icone("search")} Buscar nos materiais</summary>
      <div class="buscas-corpo">
        <div class="field"><span class="field-ico">${icone("search")}</span><input id="busca" type="search" placeholder="Busque por palavra exata, ou por significado (IA) no botão abaixo…" value="${esc(busca)}" class="busca-input has-ico" /></div>
        <p class="muted small u-mt-8 u-mb-8">Filtra os materiais conforme você digita (palavra em destaque). Para buscar por <b>significado</b>, use o botão abaixo.</p>
        ${buscaSemanticaHTML(store)}
      </div>
    </details>

    ${barraControles({
      classe: "doc-barra-74",
      esquerda: `<button class="btn btn-add btn-sm doc-add-comp" data-action="toggle-form" data-tip-pos="cima-esq" data-tip="Adicionar uma aula ou conteúdo à sua base de estudo.">Adicionar material</button>`,
      direita: (st.documentos || []).length ? `${campoEscolhaHTML({ acao: "doc-ordenar", rotulo: "Ordenar os materiais", texto: `Ordenar: ${(ORDEM_DOCS.find((o) => o.v === ordemDocs(st)) || ORDEM_DOCS[0]).nome}` })}
      ${agrup !== "nenhum" ? `<button class="btn btn-ghost btn-sm" data-action="doc-grupos-toggle" data-tip="${gruposRecolhidos.size ? "Abrir todas as disciplinas." : "Fechar todas as disciplinas e ver só os títulos dos grupos."}" data-tip-pos="cima-dir">${icone(gruposRecolhidos.size ? "chevron-down" : "chevron-up")} ${gruposRecolhidos.size ? "Expandir" : "Recolher"}</button>` : ""}
      <button type="button" class="btn btn-ghost btn-sm${selDocs ? " on" : ""}" data-action="doc-selmode" aria-pressed="${selDocs}" data-tip="${selDocs ? "Sair da seleção." : "Marcar vários materiais para vincular ao edital, definir a disciplina ou remover de uma vez."}" data-tip-pos="cima-dir">${selDocs ? "Sair da seleção" : "Selecionar"}</button>
      <span class="seg seg-sm" role="group" aria-label="Agrupar os materiais">
        <button type="button" data-action="doc-agrupar" data-v="disciplina" class="${agrup === "disciplina" ? "on" : ""}" aria-pressed="${agrup === "disciplina"}" data-tip="Materiais separados por disciplina." data-tip-pos="cima-dir">Por disciplina</button>
        <button type="button" data-action="doc-agrupar" data-v="nenhum" class="${agrup === "nenhum" ? "on" : ""}" aria-pressed="${agrup === "nenhum"}" data-tip="Todos os materiais numa lista só, sem separar por disciplina." data-tip-pos="cima-dir">Lista única</button>
      </span>` : "",
    })}
    ${selBarDocsHTML(st, docs)}
    ${figurasNudgeHTML(store, st)}
    ${buscaParcialHTML(store)}
    ${visaoNudgeHTML(store, st)}

    <div class="lista-docs">
      ${listaDocsHTML(store, st, docs, agrup, busca)}
    </div>`;


  // Abrir/fechar um grupo à mão: guarda sem re-renderizar (re-render fecharia o que acabou de abrir).
  // Também roda depois da busca, que reescreve a lista inteira sem passar pelo render da tela.
  // Um ouvinte na lista (fase de captura: `toggle` não borbulha) serve aos grupos e aos menus,
  // inclusive aos que a busca reescreve. Abrir: põe no DOM o conteúdo adiado.
  ligarAdiados(root.querySelector(".lista-docs"), (det) => {
    // Auditoria R6-2: fechar o ⋯ recolhe os grupos; ao reabrir, o menu volta enxuto.
    if (!det.open && det.matches("details.doc-mais")) {
      det.querySelectorAll(".menu-grupo").forEach((g) => g.setAttribute("aria-expanded", "false"));
      det.querySelectorAll(".menu-sub").forEach((x) => { x.hidden = true; });
      return;
    }
    if (!det.matches("details.doc-grupo[data-grupo]")) return;
    const nome = det.getAttribute("data-grupo");
    if (det.open) gruposRecolhidos.delete(nome);
    else gruposRecolhidos.add(nome);
  });

  const buscaEl = root.querySelector("#busca");
  buscaEl?.addEventListener("input", (e) => {
    busca = e.target.value;
    const lista = root.querySelector(".lista-docs");
    lista.innerHTML = listaDocsHTML(store, st, docsFiltrados(store, st), agrup, busca);
  });


  root.querySelectorAll('[data-action="doc-agrupar"]').forEach((b) => b.addEventListener("click", () => {
    if (b.classList.contains("on")) return;
    store.setConfig({ materialAgrupamento: b.dataset.v });
    app.refresh();
  }));

  // Editor de tópicos do material (muitos‑para‑muitos): aplica na hora ao marcar/desmarcar.
  root.querySelectorAll(".doc-top-chk").forEach((chk) => {
    chk.addEventListener("change", () => {
      const docId = chk.getAttribute("data-doc");
      const ids = [...root.querySelectorAll(`.doc-top-chk[data-doc="${docId}"]:checked`)].map((c) => c.value);
      store.setDocumentoTopicos(docId, ids);
    });
  });
  // Fase 6: faixa de páginas por tópico (salva ao sair do campo).
  root.querySelectorAll(".doc-pag").forEach((inp) => {
    inp.addEventListener("change", () => {
      const docId = inp.getAttribute("data-doc");
      const tid = inp.getAttribute("data-topico");
      const ini = root.querySelector(`.doc-pag[data-doc="${docId}"][data-topico="${tid}"][data-end="ini"]`)?.value;
      const fim = root.querySelector(`.doc-pag[data-doc="${docId}"][data-topico="${tid}"][data-end="fim"]`)?.value;
      store.setDocumentoTopicoPaginas(docId, tid, [ini, fim]);
    });
  });

  focarItem(root, focoDoc);

  // Grifar material saiu daqui: esta tela é para trazer o documento, extrair o texto, gerar
  // com IA e dividir por tópico. Grifar continua onde importa — na Lei Seca, sobre o artigo
  // (`marcacao.js` segue intacto, com alvoTipo "indicacao"). As marcações de material que já
  // existiam ficam guardadas no estado; só não são mais exibidas.

  // F5: gera/extrai a partir de UM bloco do sumário (herda tópico + páginas + banca).
  async function gerarDoBloco(el, tipo) {
    if (!store.iaDisponivel()) return avisoIA(app, "Gerar deste tópico");
    const id = el.getAttribute("data-id");
    const bi = parseInt(el.getAttribute("data-bi"), 10);
    const d = store.get().documentos.find((x) => x.id === id);
    const bloco = d && d.estrutura && d.estrutura.blocos[bi];
    if (!bloco) return;
    const rotulo = `${bloco.numero || ""} ${bloco.titulo}`.trim();
    if (tipo === "mapa") return gerarEAbrirMapa(store, app, () => store.gerarMapaMentalDeMaterial(id, bloco));
    if (tipo === "extrair") {
      const rotEx = `de “${rotulo}”`;
      await store.esperarVezDeGerar(rotEx); // fila: começa quando a geração em andamento terminar
      const loteEx = store.iniciarLoteGeracao(rotEx); // extrair também abre só o recém-criado
      const qs = await comOcupado(() => store.extrairQuestoesDeDoc(id, bloco), { botao: el, msg: `Extraindo questões de "${rotulo}"…` });
      store.encerrarLoteGeracao();
      if (qs == null) return;
      toast(qs.length ? `${plural(qs.length, "questão extraída", "questões extraídas")} de "${rotulo}".` : "Não encontrei questões prontas neste tópico do material.", qs.length ? "ok" : "erro");
      if (qs.length) app.navigate("pratica", { lote: loteEx, loteRotulo: rotEx });
      return;
    }
    const perguntas = {
      flashcards: ["Quantos flashcards a IA deve gerar deste tópico?", 6],
      questoes: ["Quantas questões a IA deve gerar deste tópico?", 5],
      ce: ["Quantos itens Certo/Errado a IA deve gerar deste tópico?", 6],
    }[tipo];
    const r = await pedirNumero(perguntas[0], { padrao: perguntas[1], min: 1, max: 30, nivel: true });
    if (!r) return;
    const { n, dificuldade } = r;
    const rotLote = `de “${rotulo}”`;
    await store.esperarVezDeGerar(rotLote); // fila: começa quando a geração em andamento terminar
    const lote = store.iniciarLoteGeracao(rotLote);
    const res = await comOcupado(() => (
      tipo === "flashcards" ? store.gerarFlashcardsDeDoc(id, n, dificuldade, bloco)
        : tipo === "questoes" ? store.gerarQuestoesDeDoc(id, n, dificuldade, bloco)
          : store.gerarQuestoesCEDeDoc(id, n, dificuldade, bloco)
    ), { botao: el, msg: `Gerando de "${rotulo}"…` });
    store.encerrarLoteGeracao();
    if (res == null) return;
    if (res.length && res.geradasPeloTema) toast(`${plural(res.length, "item criado", "itens criados")} sobre “${String(res.geradasPeloTema).slice(0, 80)}”. "${rotulo}" só tem questões de prova; elas não são copiadas, então a IA elaborou pelo tema.`, "ok", { duracao: 9000 });
    else toast(res.length ? `${plural(res.length, "item criado", "itens criados")} de "${rotulo}".` : "Nada gerado.", res.length ? "ok" : "erro");
    if (res.length) app.navigate(tipo === "flashcards" ? "flashcards" : tipo === "ce" ? "pratica-ce" : "pratica", { lote, loteRotulo: rotLote }); // abre só os recém-gerados
  }

  // Q7: se o material foi extraído em BLOCOS (sumário), pergunta de qual PARTE gerar — todo o
  // material ou um ou MAIS subtópicos específicos (marca vários — pedido do usuário: "e se eu
  // quiser dois?"). Retorna { bloco } (1 ou nenhum) ou { blocos } (2+, cada geração por-contagem
  // divide N entre eles — ver distribuirN), ou null (cancelou).
  async function escolherEscopoGeracao(id) {
    const d = store.get().documentos.find((x) => x.id === id);
    const blocos = (d && d.estrutura && d.estrutura.blocos) || [];
    const nPag = ((d && d.paginas) || []).length;
    if (blocos.length < 2 && nPag < 2) return { bloco: null }; // nada a escolher → material inteiro
    if (blocos.length < 2) {
      // Sem sumário (ou só 1 bloco): mantém o fluxo simples de antes (lista de 1 escolha).
      const opcoes = [
        { label: "Todo o material", value: "-1", cls: "btn-soft" },
        ...blocos.map((b, i) => ({ label: `${b.numero || ""} ${b.titulo}`.trim() || `Tópico ${i + 1}`, value: String(i) })),
        { label: `Escolher páginas… (1 a ${nPag})`, value: "pag" },
      ];
      const v = await escolher("Gerar a partir de qual parte do material?", opcoes, { lista: true });
      if (v === null || v === undefined) return null;
      if (v === "pag") {
        const faixa = await pedirFaixaPaginas(nPag);
        if (!faixa) return null;
        return { bloco: { numero: "", titulo: `págs ${faixa.de} a ${faixa.ate}`, pIni: faixa.de, pFim: faixa.ate, nivel: 1, topicoId: null, banca: null, tipo: "teoria" } };
      }
      const idx = parseInt(v, 10);
      return { bloco: idx >= 0 ? blocos[idx] : null };
    }
    // 2+ blocos: pergunta o MODO primeiro, depois abre o checkbox múltiplo se for por subtópico.
    const modoOpcoes = [
      { label: "Todo o material", value: "inteiro" },
      { label: "Um ou mais subtópicos do índice", value: "sub" },
    ];
    if (nPag >= 2) modoOpcoes.push({ label: `Escolher páginas… (1 a ${nPag})`, value: "pag" });
    const modoV = await escolher("Gerar a partir de quê?", modoOpcoes);
    if (!modoV) return null;
    if (modoV === "inteiro") return { bloco: null };
    if (modoV === "pag") {
      const faixa = await pedirFaixaPaginas(nPag);
      if (!faixa) return null;
      return { bloco: { numero: "", titulo: `págs ${faixa.de} a ${faixa.ate}`, pIni: faixa.de, pFim: faixa.ate, nivel: 1, topicoId: null, banca: null, tipo: "teoria" } };
    }
    const opcoes = blocos.map((b, i) => ({ label: `${b.numero || ""} ${b.titulo}`.trim() || `Tópico ${i + 1}`, value: String(i) }));
    const vals = await escolherVarios("De quais subtópicos? (marque um ou mais)", opcoes);
    if (!vals || !vals.length) return null;
    const idxs = vals.map((v) => parseInt(v, 10));
    if (idxs.length === 1) return { bloco: blocos[idxs[0]] };
    return { blocos: idxs.map((i) => blocos[i]).filter(Boolean) };
  }
  // Gera por-contagem (flashcards/questões/CE) considerando VÁRIOS blocos: divide N entre eles
  // (distribuirN) e chama `gerarUm` uma vez por bloco — garante que todo bloco marcado entra de
  // fato na geração (não só o primeiro), mesmo raciocínio já aplicado a tópicos/escopo.
  async function gerarPorBlocos(id, blocos, n, dificuldade, gerarUm) {
    const fatias = store.distribuirN(n, blocos.length);
    const out = [];
    for (let i = 0; i < blocos.length; i++) {
      if (!fatias[i]) continue;
      out.push(...await gerarUm(id, fatias[i], dificuldade, blocos[i]));
    }
    return out;
  }
  // Rótulo do lote de geração (para o filtro "só os recém-gerados" na tela de destino).
  const rotuloDoc = (id, bloco, blocos) => {
    const d = store.get().documentos.find((x) => x.id === id);
    const t = (d && d.titulo) || "material";
    if (blocos && blocos.length) return `de “${blocos.map((b) => (b.titulo || "").trim()).filter(Boolean).join(" + ") || t}”`;
    return bloco ? `de “${(bloco.titulo || "").trim() || t}”` : `do material “${t}”`;
  };

  // CONTEÚDO SOB DEMANDA (sync v3): num aparelho que entrou num cofre já cheio, o material
  // chega como ficha — título, disciplina, sumário e vínculos — e o texto das páginas só é
  // buscado quando alguém precisa dele. Este invólucro é o ponto único onde isso acontece:
  // envolver as ações que leem o conteúdo evita espalhar `await garantirConteudoDoc` por
  // dezenas de lugares e esquecer justamente o que faltar.
  // Baixa vários materiais mostrando progresso. Confirma antes quando o volume é grande: num
  // celular no 4G, "baixar tudo" pode ser 40 MB, e isso tem de ser escolha, não surpresa.
  async function baixarLote(el, alvo, rotulo) {
    if (!alvo.n) return toast("Todo o conteúdo já está neste aparelho.", "ok");
    if (alvo.mb >= 5 && !(await confirmar(`Baixar o conteúdo de ${alvo.n} ${alvo.n === 1 ? "material" : "materiais"} (${rotulo}). Cerca de ${alvo.mb} MB. Continuar?`))) return;
    if (el) el.disabled = true;
    const fim = toastCarregando(`Baixando 0 de ${alvo.n}…`);
    let feitos = 0;
    for (const d of alvo.docs) {
      try {
        const r = await store.garantirConteudoDoc(d.id);
        if (r && r.ok) feitos++;
      } catch (_) { /* um material que falha não interrompe a fila */ }
      fim(`Baixando ${feitos} de ${alvo.n}…`);
    }
    fim();
    if (el) el.disabled = false;
    toast(
      feitos === alvo.n
        ? `Pronto: ${feitos} ${feitos === 1 ? "material baixado" : "materiais baixados"}. Já entram na busca.`
        : `Baixei ${feitos} de ${alvo.n}. O resto pode ser tentado de novo (sem conexão?).`,
      feitos ? "ok" : "erro"
    );
    app.refresh();
  }

  const exigeConteudo = (fn) => async (el, ...resto) => {
    const id = el && el.getAttribute && el.getAttribute("data-id");
    const doc = id && store.get().documentos.find((d) => d.id === id);
    if (doc && store.conteudoPendente(doc)) {
      const fim = toastCarregando("Baixando o conteúdo deste material…");
      try {
        const r = await store.garantirConteudoDoc(id);
        fim();
        if (!r || !r.ok) {
          return toast(
            r && r.motivo === "sem-senha"
              ? "Este material está na nuvem. Conecte a sincronização para baixá-lo."
              : "Não consegui baixar o conteúdo deste material agora.",
            "erro"
          );
        }
      } catch (e) {
        fim();
        return toast("Não consegui baixar o conteúdo deste material: " + e.message, "erro");
      }
    }
    return fn(el, ...resto);
  };

  ligarAbasMateriais(root, app, "documentos");
  bindActions(root, {
    // F75: os dois grupos do ⋯ enxuto.
    // Abre um grupo do ⋯ (e fecha o outro), sem redesenhar: o menu continua aberto.
    "doc-grupo-menu": (el) => {
      const pop = el.closest(".doc-mais-pop");
      const abrir = el.getAttribute("aria-expanded") !== "true";
      pop.querySelectorAll(".menu-grupo").forEach((g) => g.setAttribute("aria-expanded", "false"));
      pop.querySelectorAll(".menu-sub").forEach((x) => { x.hidden = true; });
      if (abrir) {
        el.setAttribute("aria-expanded", "true");
        const sub = pop.querySelector(`.menu-sub[data-sub="${el.getAttribute("data-g")}"]`);
        if (sub) {
          sub.hidden = false;
          // O grupo aberto não pode passar da borda de baixo: rola só o necessário (o menu da folha do celular rola por dentro).
          requestAnimationFrame(() => { const r = pop.getBoundingClientRect(); const nav = document.querySelector(".mobile-bottombar"); const fundo = nav && getComputedStyle(nav).display !== "none" ? nav.getBoundingClientRect().top : innerHeight;
            if (r.bottom > fundo - 8) { const c = document.getElementById("content"); const passo = r.bottom - fundo + 16; if (c && c.scrollHeight > c.clientHeight) c.scrollBy({ top: passo }); else scrollBy({ top: passo }); }
            sub.lastElementChild?.scrollIntoView({ block: "nearest" }); });
        }
      }
    },
    // Várias fontes → resumo/questões/C-E/flashcards/mapa (src/fontes-multi.js).
    // Estúdio direto: o resultado (resumo, questões, flashcards, mapa) é escolhido dentro dele.
    "gerar-varias": () => abrirSeletorEscopo(app, { tipo: "resumo", titulo: "Gerar com IA", varias: true, escolherTipo: true }),
    "toggle-form": () => abrirImportarMaterial(app),
    // F74 E2: «Gerar ▾ › Com outros materiais…» abre o Estúdio de vários já com este marcado.
    "doc-com-outros": (el) => {
      el.closest("details.doc-mais")?.removeAttribute("open");
      abrirSeletorEscopo(app, { tipo: "resumo", titulo: "Gerar com IA", varias: true, escolherTipo: true, preSel: ["doc:" + el.getAttribute("data-id")] });
    },
    "doc-grifos": async (el) => {
      el.closest("details.doc-mais")?.removeAttribute("open");
      const { abrirLeitor } = await import("../leitor.js");
      abrirLeitor(app, el.getAttribute("data-id"), null, { grifos: true });
    },
    "doc-mentor": (el) => {
      el.closest("details.doc-mais")?.removeAttribute("open");
      perguntarSobreMaterial(app, el.getAttribute("data-id"));
    },
    "doc-ordenar": async () => {
      const atual = ordemDocs(store.get());
      const v = await escolher("Ordenar os materiais", ORDEM_DOCS.map((o) => ({ value: o.v, label: o.nome, desc: o.tip, cls: o.v === atual ? "btn-soft" : "btn-ghost" })));
      if (v && v !== atual) { store.setConfig({ materialOrdem: v }); app.refresh(); }
    },
    "doc-selmode": () => { selDocs = !selDocs; if (!selDocs) docSel.clear(); app.refresh(); },
    "doc-sel": (el) => {
      const id = el.getAttribute("data-id");
      if (docSel.has(id)) docSel.delete(id); else docSel.add(id);
      // Sem refazer a tela: troca a caixa, o cartão e a barra.
      const on = docSel.has(id);
      const item = el.closest(".doc-item");
      const chk = item && item.querySelector(".chk-sel");
      if (chk) { chk.classList.toggle("on", on); chk.setAttribute("aria-checked", String(on)); }
      item?.classList.toggle("is-sel", on);
      const bar = root.querySelector(".doc-sel-74");
      if (bar) { const t = document.createElement("div"); t.innerHTML = selBarDocsHTML(store.get(), docsFiltrados(store, store.get())); bar.replaceWith(t.firstElementChild); }
    },
    "docsel-todos": () => {
      const vis = docsFiltrados(store, store.get());
      if (vis.length && vis.every((d) => docSel.has(d.id))) docSel.clear(); else vis.forEach((d) => docSel.add(d.id));
      app.refresh();
    },
    "docsel-disciplina": async () => {
      if (!docSel.size) return;
      const st0 = store.get();
      if (!st0.disciplinas.length) return toast("Cadastre as disciplinas do edital primeiro.", "erro");
      const r = await escolherDisciplinaMaterial(st0, `Disciplina de ${plural(docSel.size, "material", "materiais")}:`);
      if (!r) return;
      for (const id of docSel) store.setDocumentoDisciplina(id, r.discId, r.curso);
      toast(`${plural(docSel.size, "material atualizado", "materiais atualizados")}.`, "ok");
      app.refresh();
    },
    "docsel-vincular": async () => {
      if (!docSel.size) return;
      const st0 = store.get();
      if (!st0.topicos.length) return toast("Cadastre o edital primeiro (Edital › Adicionar ao edital).", "erro");
      const disc = st0.disciplinas.length > 1
        ? await escolher("Tópicos de qual disciplina?", st0.disciplinas.map((x) => ({ value: x.id, label: x.nome })), { lista: true })
        : (st0.disciplinas[0] || {}).id;
      if (!disc) return;
      const tops = st0.topicos.filter((t) => t.disciplinaId === disc);
      if (!tops.length) return toast("Esta disciplina ainda não tem tópicos.", "erro");
      const vals = await escolherVarios(`Vincular ${plural(docSel.size, "material", "materiais")} a quais tópicos? Os vínculos que já existem continuam.`, tops.map((t) => ({ value: t.id, label: t.nome })));
      if (!vals || !vals.length) return;
      for (const id of docSel) {
        const d = store.get().documentos.find((x) => x.id === id);
        if (!d) continue;
        const atuais = d.topicoIds && d.topicoIds.length ? d.topicoIds : d.topicoId ? [d.topicoId] : [];
        store.setDocumentoTopicos(id, [...new Set([...atuais, ...vals])]);
      }
      toast(`${plural(docSel.size, "material vinculado", "materiais vinculados")} a ${plural(vals.length, "tópico", "tópicos")}.`, "ok");
      app.refresh();
    },
    "docsel-remover": async () => {
      if (!docSel.size) return;
      const n = docSel.size;
      if (!(await confirmar(`Remover ${plural(n, "material", "materiais")} da base? O texto, o sumário e os grifos deles saem junto. Questões, flashcards e resumos já gerados continuam.`, { perigo: true, ok: `Remover ${n}` }))) return;
      for (const id of [...docSel]) store.removerDocumento(id);
      docSel.clear();
      toast(`${plural(n, "material removido", "materiais removidos")}.`);
      app.refresh();
    },
    // Baixar em LOTE: tudo, ou só a matéria que está sendo estudada.
    "baixar-todos-conteudos": async (el) => baixarLote(el, store.pendentesParaBaixar(), "todos os materiais"),
    "baixar-disciplina": async (el) => {
      const chave = el.getAttribute("data-chave");
      const st2 = store.get();
      const ehId = (st2.disciplinas || []).some((x) => x.id === chave);
      const alvo = store.pendentesParaBaixar(ehId ? { disciplinaId: chave } : { cursoNome: chave });
      baixarLote(el, alvo, nomeDaDisciplinaOuCurso(st2, chave));
    },
    // Baixar o conteúdo por vontade própria (ex.: antes de ficar sem rede).
    "baixar-conteudo": exigeConteudo(async () => {
      toast("Conteúdo baixado: o material já pode ser lido e buscado neste aparelho.", "ok");
      app.refresh();
    }),
    abrir: (el) => {
      const id = el.getAttribute("data-id");
      abertoId = abertoId === id ? null : id;
      app.refresh();
    },
    // F2: refina o casamento bloco→tópico com IA (manda só os títulos). data-id = material salvo;
    // sem data-id = estrutura ainda no formulário de importação (pendingEstrutura).
    "refinar-estrutura-ia": async (el) => {
      if (!store.iaDisponivel()) return avisoIA(app, "Refinar vínculos com IA");
      const id = el.getAttribute("data-id");
      el.disabled = true;
      el.textContent = "Refinando…";
      try {
        if (id) {
          await store.refinarEstruturaDocIA(id);
          toast("Vínculos refinados pela IA (confira).", "ok");
          app.refresh();
        } else if (pendingEstrutura) {
          lerEstruturaDoDOM(root, pendingEstrutura); // preserva edições de título/páginas
          // Âncora: a disciplina escolhida na tela. Sem ela a IA recebe o edital inteiro e o
          // refino desfaz o vínculo de matéria que o import tinha acabado de acertar.
          const discSel = root.querySelector("#doc-disc")?.value || "";
          await store.casarEstruturaComEditalIA(pendingEstrutura, discSel && !discSel.startsWith("__") && !discSel.startsWith("curso:") ? discSel : null);
          const cont = root.querySelector("#doc-estrutura");
          if (cont) cont.innerHTML = estruturaResumoHTML(pendingEstrutura, store);
          toast("Vínculos refinados pela IA (confira).", "ok");
        }
      } catch (e) {
        console.error(e);
        toast(msgErro(e, "A IA não conseguiu refinar agora. Tente de novo em instantes."), "erro");
        el.disabled = false;
        el.textContent = "Refinar vínculos (IA)";
      }
    },
    // F3: remove um bloco da estrutura (import = pendingEstrutura; salvo = d.estrutura + commit).
    "estr-remover": (el) => {
      const i = parseInt(el.getAttribute("data-i"), 10);
      const id = el.getAttribute("data-doc");
      const est = id ? (store.get().documentos.find((x) => x.id === id) || {}).estrutura : pendingEstrutura;
      if (!est) return;
      lerEstruturaDoDOM(root, est);
      est.blocos.splice(i, 1);
      if (id) { store.aplicarEstruturaAoMaterial(id, est); app.refresh(); }
      else { const cont = root.querySelector("#doc-estrutura"); if (cont) cont.innerHTML = estruturaResumoHTML(pendingEstrutura, store); }
    },
    // F3: miniatura da página inicial de um bloco (rasteriza sob demanda).
    "estr-thumb": async (el) => {
      const i = el.getAttribute("data-i");
      const pag = parseInt(el.getAttribute("data-pag"), 10);
      const id = el.getAttribute("data-doc");
      const fonte = id ? (await store.binarioDoc(id)).pdfData : pendingPdf;
      const host = root.querySelector(`.estr-thumb-host[data-i="${i}"]`);
      if (!host) return;
      if (host.dataset.aberto === "1") { host.innerHTML = ""; host.dataset.aberto = "0"; return; }
      if (!fonte) { host.innerHTML = `<span class="muted small">PDF não guardado (não dá para pré-visualizar).</span>`; return; }
      host.innerHTML = `<span class="muted small">carregando página ${pag}…</span>`;
      host.dataset.aberto = "1";
      try {
        const [img] = await rasterizarPaginas(fonte, [pag], 1.4);
        host.innerHTML = img ? `<img class="estr-thumb-img" src="${img.dataUrl}" alt="página ${pag}" />` : `<span class="muted small">página ${pag} indisponível.</span>`;
      } catch (_) { host.innerHTML = `<span class="muted small">não consegui renderizar a página.</span>`; }
    },
    // F2: a IA relê a IMAGEM do sumário e reconstrói os tópicos com fidelidade (contorna texto
    // colado/leaders). Manda só 1-2 imagens (a página do sumário), não o documento.
    "caprichar-estrutura": async (el) => {
      if (!store.iaDisponivel()) return avisoIA(app, "Refazer tópicos pelo sumário");
      const id = el.getAttribute("data-doc");
      if (!id) return;
      const rotulo = el.textContent;
      el.disabled = true;
      const fim = toastCarregando("A IA está relendo o sumário e refazendo os tópicos…");
      try {
        const r = await store.caprichaEstruturaDoc(id);
        fim();
        if (r && r.ok) { toast(`Tópicos refeitos pela IA: ${plural(r.blocos, "tópico", "tópicos")}.`, "ok"); app.refresh(); }
        else { toast("Não encontrei um sumário legível neste material (ou a IA não retornou tópicos). Os tópicos atuais foram mantidos.", "erro"); el.disabled = false; el.textContent = rotulo; }
      } catch (e) {
        fim(); console.error(e);
        toast(msgErro(e, "A IA não conseguiu refazer os tópicos agora. Os tópicos atuais foram mantidos."), "erro");
        el.disabled = false; el.textContent = rotulo;
      }
    },
    // F3: aplica os tópicos da estrutura (com faixas de página) ao material salvo.
    "aplicar-estrutura": (el) => {
      const id = el.getAttribute("data-doc");
      const d = store.get().documentos.find((x) => x.id === id);
      if (!d || !d.estrutura) return;
      lerEstruturaDoDOM(root, d.estrutura);
      const n = store.aplicarEstruturaAoMaterial(id, d.estrutura);
      toast(`Material vinculado a ${plural(n, "tópico", "tópicos")} (com as páginas).`, "ok");
      app.refresh();
    },
    "detectar-topicos": exigeConteudo(async (el) => {
      const id = el.getAttribute("data-id");
      detectDoc = id;
      detectResultado = null;
      detectando = true;
      app.refresh();
      try {
        detectResultado = await store.detectarTopicosDoMaterial(id);
      } catch (e) {
        console.error(e);
        toast(msgErro(e, "Não consegui detectar os tópicos agora. Tente de novo em instantes."), "erro");
      }
      detectando = false;
      app.refresh();
    }),
    "detect-fechar": () => {
      detectDoc = null;
      detectResultado = null;
      app.refresh();
    },
    "detect-agendar": () => {
      const sel = [...root.querySelectorAll(".detect-cb:checked")].map((cb) => detectResultado[parseInt(cb.getAttribute("data-i"), 10)]).filter(Boolean);
      if (!sel.length) return toast("Marque ao menos um tópico.", "erro");
      sel.forEach((x) => store.agendarRevisaoTopico(x.topico.id));
      detectDoc = null;
      detectResultado = null;
      toast(`${plural(sel.length, "tópico", "tópicos")} na curva de revisão (24h).`);
    },
    "detect-vincular": async () => {
      const sel = [...root.querySelectorAll(".detect-cb:checked")].map((cb) => detectResultado[parseInt(cb.getAttribute("data-i"), 10)]).filter(Boolean);
      if (!sel.length) return toast("Marque ao menos um tópico.", "erro");
      // Fase 6: já leva as PÁGINAS detectadas por tópico (precisão por página).
      await store.vincularTopicosComPaginas(detectDoc, sel.map((x) => ({ topicoId: x.topico.id, paginas: x.paginas })));
      const comPag = sel.filter((x) => (x.paginas || []).length).length;
      detectDoc = null;
      detectResultado = null;
      toast(`${plural(sel.length, "tópico vinculado", "tópicos vinculados")}${comPag ? ` (${comPag} com faixa de páginas)` : ""}.`);
    },
    // Recolher/expandir TODOS os grupos de uma vez. O estado de cada um também é lembrado
    // quando o usuário abre ou fecha à mão (listener logo abaixo do render).
    "ler-anotar": async (el) => {
      el.closest("details.doc-mais")?.removeAttribute("open");
      const { abrirLeitor } = await import("../leitor.js");
      abrirLeitor(app, el.getAttribute("data-id")); // v0.27: na última página lida neste aparelho
    },
    "doc-mostrar-mais": () => {
      limiteLista += 100;
      app.refresh();
    },
    "doc-grupos-toggle": () => {
      const titulos = [...root.querySelectorAll("details.doc-grupo")].map((d) => d.getAttribute("data-grupo"));
      if (gruposRecolhidos.size) gruposRecolhidos.clear();
      else titulos.forEach((t) => gruposRecolhidos.add(t));
      app.refresh();
    },
    "doc-disciplina": async (el) => {
      const id = el.getAttribute("data-id");
      const st0 = store.get();
      const d = st0.documentos.find((x) => x.id === id);
      if (!d) return;
      if (!st0.disciplinas.length) return toast("Cadastre as disciplinas do edital primeiro.", "erro");
      const r = await escolherDisciplinaMaterial(st0, `Disciplina de "${d.titulo}":`, (disciplinaDoDocumento(st0, d) || {}).nome || "");
      if (!r) return;
      const { discId, curso } = r;
      store.setDocumentoDisciplina(id, discId, curso);
      const n = (store.get().documentos.find((x) => x.id === id) || {}).topicoIds || [];
      toast(discId
        ? `Disciplina definida: ${plural(n.length, "tópico do edital vinculado", "tópicos do edital vinculados")} dentro dela.`
        : curso ? `Curso "${curso}" definido (os vínculos seguem livres, como convém a curso fora do edital).` : "Material marcado como avulso.");
      app.refresh();
    },
    "extrair-citacoes": async (el) => {
      const { abrirExtrairCitacoes } = await import("./extrair-citacoes.js");
      abrirExtrairCitacoes(app, el.getAttribute("data-id"));
    },
    "doc-renomear": async (el) => {
      const id = el.getAttribute("data-id");
      const d = store.get().documentos.find((x) => x.id === id);
      if (!d) return;
      const nome = await pedirTexto("Renomear material:", { valor: d.titulo });
      if (nome && nome.trim()) { store.renomearDocumento(id, nome); app.refresh(); }
    },
    // F74 E9 (§10): da faixa do Mentor, abre o vínculo do material (com a sugestão da IA) e rola até ele.
    "faixa-vincular": (el) => {
      const id = el.getAttribute("data-id");
      topicosDocAberto = id;
      app.refresh();
      setTimeout(() => document.querySelector(`[data-foco-id="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
    },
    "editar-topicos": (el) => {
      const id = el.getAttribute("data-id");
      topicosDocAberto = topicosDocAberto === id ? null : id;
      app.refresh();
    },
    "vincular-original": async (el) => {
      const id = el.getAttribute("data-id");
      const caminho = await store.vincularArquivoOriginal(id);
      if (caminho) { toast("Arquivo vinculado neste computador. O app guarda só o caminho, e só aqui: em outro computador o vínculo é feito lá.", "ok"); app.refresh(); }
    },
    "abrir-original": async (el) => {
      const r = await store.abrirArquivoOriginal(el.getAttribute("data-id"));
      if (!r.ok) toast(r.erro || "Não consegui abrir o arquivo.", "erro");
    },
    "ler-pdf": async (el) => {
      const d = store.get().documentos.find((x) => x.id === el.getAttribute("data-id"));
      if (!store.temPdfDoc(d)) return;
      const { pdfData } = await store.binarioDoc(d.id);
      if (pdfData) abrirVisualizadorPdf(pdfData, d.titulo);
    },
    // F4: abre o PDF já na página inicial do bloco.
    "ler-pdf-pag": async (el) => {
      const d = store.get().documentos.find((x) => x.id === el.getAttribute("data-id"));
      const pag = parseInt(el.getAttribute("data-pag"), 10) || 1;
      if (!store.temPdfDoc(d)) return;
      const { pdfData } = await store.binarioDoc(d.id);
      if (pdfData) abrirVisualizadorPdf(pdfData, d.titulo, pag);
      else toast("O PDF deste material foi descartado; não dá para abrir a página.", "erro");
    },
    // F4 — revisão por tópicos: programa a revisão espaçada de UM tópico da seção do sumário.
    "sum-revisar-topico": (el) => {
      const topId = el.getAttribute("data-top");
      const r = store.agendarRevisaoTopico(topId);
      if (r) { toast("Revisão programada: acompanhe na Central de Revisões.", "ok"); app.refresh(); }
      else toast("Não consegui programar a revisão deste tópico.", "erro");
    },
    // F4 — programa a revisão de TODOS os tópicos vinculados do material de uma vez.
    "sum-revisar-todos": (el) => {
      const d = store.get().documentos.find((x) => x.id === el.getAttribute("data-id"));
      if (!d || !d.estrutura) return;
      const tops = [...new Set((d.estrutura.blocos || []).map((b) => b.topicoId).filter(Boolean))];
      if (!tops.length) return toast("Nenhum tópico vinculado para revisar.", "erro");
      tops.forEach((t) => store.agendarRevisaoTopico(t));
      toast(`${plural(tops.length, "tópico programado", "tópicos programados")} para revisão (Central de Revisões).`, "ok");
      app.refresh();
    },
    // F4: alterna o painel de estrutura entre LEITURA (sumário) e EDIÇÃO (F3).
    "estr-edit-toggle": (el) => {
      const id = el.getAttribute("data-id");
      if (estruturaEditando.has(id)) estruturaEditando.delete(id);
      else { estruturaEditando.add(id); textoBrutoAberto.delete(id); }
      app.refresh();
    },
    // Menu "···": "Atualizar material" — traz a versão nova do arquivo PARA ESTE material
    // (destino explícito, sem depender do casamento por título, que falha justamente quando o
    // cursinho renomeia o arquivo entre uma versão e outra).
    "atualizar-doc": async (el) => {
      const id = el.getAttribute("data-id");
      const d = store.get().documentos.find((x) => x.id === id);
      // "Atualizar material" RELÊ o arquivo e substitui o texto — inclusive o que a Visão
      // transcreveu das páginas escaneadas. Num material cujo conteúdo não abriu nesta sessão
      // isso é destrutivo por engano: o conteúdo está no disco, só não foi lido agora.
      if (d && d.leituraFalhou) {
        const segue = await confirmar(
          `Não consegui abrir o conteúdo guardado de “${d.titulo}” nesta sessão: ele está no disco, só não foi lido agora. ` +
          `Atualizar com o arquivo novo SUBSTITUI o texto, e o que a Visão transcreveu das páginas escaneadas se perde. ` +
          `O certo é fechar e abrir o app primeiro. Atualizar assim mesmo?`
        );
        if (!segue) return;
      }
      abrirImportarMaterial(app, id);
    },
    // Menu "···": abre o material e mostra o TEXTO CORRIDO (alterna com o sumário).
    "menu-texto-corrido": (el) => {
      const id = el.getAttribute("data-id");
      abertoId = id;
      if (textoBrutoAberto.has(id)) textoBrutoAberto.delete(id);
      else { textoBrutoAberto.add(id); estruturaEditando.delete(id); }
      app.refresh();
    },
    // Menu "···": abre o material direto no editor de estrutura (F3).
    "menu-revisar-estrutura": (el) => {
      const id = el.getAttribute("data-id");
      abertoId = id;
      estruturaEditando.add(id);
      textoBrutoAberto.delete(id);
      app.refresh();
    },
    // Menu "···": abre o material e expande a ferramenta de Visão por página.
    "menu-reprocessar-pagina": (el) => {
      const id = el.getAttribute("data-id");
      abertoId = id;
      if (ocrAberto.has(id)) ocrAberto.delete(id);
      else ocrAberto.add(id);
      app.refresh();
    },
    // Etiqueta "N páginas escaneadas" do cartão: abre o material e rola até o aviso, que traz
    // o botão de ler as páginas. Antes a etiqueta não fazia nada — informava um problema e
    // deixava o usuário sem saída.
    "ir-ocr": (el) => {
      const id = el.getAttribute("data-id");
      abertoId = id;
      app.refresh();
      setTimeout(() => {
        const alvo = document.querySelector(`[data-foco-id="${id}"] .ocr-alerta`);
        if (alvo) {
          alvo.scrollIntoView({ behavior: "smooth", block: "center" });
          alvo.classList.add("realce-momento");
          setTimeout(() => alvo.classList.remove("realce-momento"), 1600);
        }
      }, 60);
    },
    // Descrever FIGURAS com a IA, sob demanda: UM comando descreve todas as que faltam no
    // material (uma requisição por página com figura). Deixou de ser automático na importação
    // em fila porque 17 apostilas seguidas estouravam a cota.
    "descrever-figuras": exigeConteudo(async (el) => {
      const id = el.getAttribute("data-id");
      if (!store.iaDisponivel()) return avisoIA(app, "Descrever figuras");
      const d = store.get().documentos.find((x) => x.id === id);
      const faltam = store.figurasPendentes(d).length;
      if (!faltam) return toast("As figuras deste material já estão descritas.", "ok");
      const fim = toastCarregando(`Lendo figuras… 0 de ${faltam}`, { aoCancelar: () => store.pararLeituraFiguras() });
      let r = null;
      store.iniciarLeituraFiguras();
      try {
        // `toastCarregando` devolve uma função: com texto ATUALIZA o rótulo, sem texto FECHA.
        r = await store.descreverFigurasDeDoc(id, {
          onProgresso: ({ feitas, total }) => fim(`Lendo figuras… ${feitas} de ${total}`),
        });
      } finally { fim(); }
      const restam = store.figurasPendentes(store.get().documentos.find((x) => x.id === id)).length;
      toast(mensagemFiguras(r, faltam - restam, restam), r && r.parou ? "erro" : "ok");
      store.indexarFonteAuto(id);
      app.refresh();
    }),
    // Páginas escaneadas de TODOS os materiais, em sequência (mesmo caminho do botão que já
    // existe dentro do cartão, só que sem obrigar a abrir material por material).
    "ocr-todos": async () => {
      if (!store.iaDisponivel()) return avisoIA(app, "Reconhecer texto por Visão (OCR)");
      const alvos = (store.get().documentos || [])
        .map((d) => ({ d, ns: store.paginasPendentes(d).map((p) => p.n) }))
        .filter((x) => x.ns.length);
      if (!alvos.length) return toast("Não há páginas escaneadas pendentes.", "ok");
      for (const { d, ns } of alvos) {
        await processarOcr(app, store, d, ns);
        // Alguma sobrou (cota/erro/cancelamento)? Não insiste nos materiais seguintes.
        if (store.paginasPendentes(store.get().documentos.find((x) => x.id === d.id) || d).length) break;
      }
      app.refresh();
    },
    // O mesmo, para TODOS os materiais com figura pendente, em sequência.
    "figuras-todos": async (el) => {
      if (!store.iaDisponivel()) return avisoIA(app, "Descrever figuras");
      const alvos = (store.get().documentos || [])
        .map((d) => ({ d, faltam: store.figurasPendentes(d).length }))
        .filter((x) => x.faltam);
      if (!alvos.length) return toast("Não há figuras pendentes.", "ok");
      const totalPaginas = alvos.reduce((a, x) => a + x.faltam, 0);
      store.iniciarLeituraFiguras();
      let jaFeitas = 0; // fechadas nos materiais anteriores
      let parou = false;
      let ultimo = null; // resultado do último material (traz o motivo de parar e a contagem)
      // Acompanhamento no padrão da casa: botão ocupado + toast de carregando com a contagem
      // (é o bastante para saber que está andando) e Cancelar, como na leitura de páginas
      // escaneadas. Erro e resultado saem no toast do fim.
      if (el) el.disabled = true;
      const fim = toastCarregando(`Lendo figuras… 0 de ${totalPaginas}`, { aoCancelar: () => store.pararLeituraFiguras() });
      try {
        for (const { d, faltam } of alvos) {
          const r = await store.descreverFigurasDeDoc(d.id, {
            onProgresso: ({ feitas }) => fim(`Lendo figuras… ${jaFeitas + feitas} de ${totalPaginas}`),
          });
          jaFeitas += faltam - store.figurasPendentes(store.get().documentos.find((x) => x.id === d.id) || d).length;
          store.indexarFonteAuto(d.id);
          ultimo = r;
          if (r && r.parou) { parou = true; break; }
        }
      } finally {
        fim();
        if (el) el.disabled = false;
      }
      const restam = (store.get().documentos || []).reduce((a, d) => a + store.figurasPendentes(d).length, 0);
      toast(mensagemFiguras(ultimo, totalPaginas - restam, restam), parou || restam ? "erro" : "ok");
      app.refresh();
    },
    // Opcional 2: re-detecta a estrutura a partir do texto atual das páginas (ex.: após OCR).
    "redetectar-estrutura": async (el) => {
      const id = el.getAttribute("data-id");
      const est = await store.redetectarEstruturaDoc(id);
      if (est && est.limpou) { textoBrutoAberto.delete(id); estruturaEditando.delete(id); toast("Sumário removido: o que havia tinha vindo do tamanho de fonte e não era um sumário de verdade. O texto do material continua inteiro.", "ok"); }
      else if (est) { textoBrutoAberto.delete(id); estruturaEditando.delete(id); toast(`Sumário refeito: ${plural(est.blocos.length, "tópico do material", "tópicos do material")}.`, "ok"); }
      else toast("Não consegui montar um sumário do texto atual (sem Índice/numeração).", "erro");
      app.refresh();
    },
    // F4: alterna entre o sumário navegável e o texto bruto completo.
    "texto-bruto-toggle": (el) => {
      const id = el.getAttribute("data-id");
      if (textoBrutoAberto.has(id)) textoBrutoAberto.delete(id);
      else textoBrutoAberto.add(id);
      app.refresh();
    },
    "del-doc": async (el) => {
      if (await confirmar("Remover este material da base?")) {
        store.removerDocumento(el.getAttribute("data-id"));
        toast("Material removido.");
      }
    },
    "descartar-pdf": async (el) => {
      const dd = store.get().documentos.find((x) => x.id === el.getAttribute("data-id"));
      const vinculado = !!(dd && dd.caminhoOriginal && /\.pdf$/i.test(dd.caminhoOriginal) && store.podeVincularArquivo());
      const aviso = vinculado
        ? "Descartar a cópia do PDF guardada no app? O texto, o sumário e as anotações ficam. O Ler continua mostrando o PDF pelo arquivo original vinculado no computador; Abrir PDF e a leitura de página pela Visão deixam de funcionar."
        : "Descartar o PDF original deste material? O texto extraído e as anotações ficam, mas você perde a vista PDF do Ler, o Abrir PDF e a leitura de página pela Visão.";
      if (await confirmar(aviso)) {
        store.descartarBinarioDoc(el.getAttribute("data-id"));
        toast("PDF original descartado (texto mantido).");
      }
    },
    "ir-pratica": (el) => app.navigate("pratica", { topicoId: el.getAttribute("data-top") }),

    // Gerar a partir do material (pergunta o escopo: inteiro × tópico do sumário × faixa de páginas).
    "doc-estudio": (el) => {
      el.closest("details.doc-mais")?.removeAttribute("open");
      const tipo = el.getAttribute("data-tipo");
      const tit = { resumo: "Resumo do material", questoes: "Questões do material", flashcards: "Flashcards do material", mapa: "Mapa mental do material" }[tipo] || "Gerar com IA";
      abrirSeletorEscopo(app, { tipo, titulo: tit, docId: el.getAttribute("data-id") });
    },
    "doc-mapa": exigeConteudo(async (el) => {
      el.closest("details.doc-mais")?.removeAttribute("open");
      if (!store.iaDisponivel()) return avisoIA(app, "Gerar mapa mental");
      const id = el.getAttribute("data-id");
      const escopo = await escolherEscopoGeracao(id);
      if (!escopo) return;
      if (escopo.blocos) {
        // Mapa é UMA árvore só (sem "quantidade" pra dividir): junta o conteúdo dos blocos
        // marcados num bloco SINTÉTICO (textoOverride), fatia igual por bloco no orçamento de
        // caracteres — mesmo raciocínio de gerarMapaMentalDeTopicos, pra nenhum ficar de fora.
        const cota = Math.floor(8000 / escopo.blocos.length);
        const partes = escopo.blocos.map((b) => { const t = (b.textoOverride || b.titulo || "").toString(); return t.length > cota ? t.slice(0, cota) + "\n[...]" : t; });
        const sintetico = { numero: "", titulo: escopo.blocos.map((b) => (b.titulo || "").trim()).filter(Boolean).join(" + "), textoOverride: partes.join("\n\n---\n\n"), topicoId: null, banca: null };
        gerarEAbrirMapa(store, app, () => store.gerarMapaMentalDeMaterial(id, sintetico));
        return;
      }
      gerarEAbrirMapa(store, app, () => store.gerarMapaMentalDeMaterial(id, escopo.bloco));
    }),
    "doc-flashcards": exigeConteudo(async (el) => {
      el.closest("details.doc-mais")?.removeAttribute("open");
      if (!store.iaDisponivel()) return avisoIA(app, "Gerar flashcards");
      const id = el.getAttribute("data-id");
      const escopo = await escolherEscopoGeracao(id);
      if (!escopo) return;
      const r = await pedirNumero("Quantos flashcards a IA deve gerar?", { padrao: 6, min: 1, max: 30, nivel: true });
      if (!r) return;
      const { n, dificuldade } = r;
      const rot = rotuloDoc(id, escopo.bloco, escopo.blocos);
      await store.esperarVezDeGerar(rot); // fila: começa quando a geração em andamento terminar
      const lote = store.iniciarLoteGeracao(rot);
      const cards = await comOcupado(
        // Várias partes: UMA decisão para o conjunto (não uma janela por parte).
        () => escopo.blocos ? store.gerarFlashcardsDecidindo({ pedidos: n, dificuldade, origem: { preSel: ["doc:" + id] } }, () => gerarPorBlocos(id, escopo.blocos, n, dificuldade, store.gerarFlashcardsDeDoc.bind(store))) : store.gerarFlashcardsDeDoc(id, n, dificuldade, escopo.bloco),
        { botao: el, msg: "Gerando flashcards…" }
      );
      store.encerrarLoteGeracao();
      if (cards == null) return; // erro já sinalizado
      toast(cards.length ? `${plural(cards.length, "flashcard criado", "flashcards criados")}.` : "Nada gerado: confira se este material tem texto.", cards.length ? "ok" : "erro");
      if (cards.length) app.navigate("flashcards", { lote, loteRotulo: rot }); // abre mostrando SÓ os recém-gerados
    }),
    "doc-questoes": exigeConteudo(async (el) => {
      el.closest("details.doc-mais")?.removeAttribute("open");
      if (!store.iaDisponivel()) return avisoIA(app, "Gerar questões");
      const id = el.getAttribute("data-id");
      const escopo = await escolherEscopoGeracao(id);
      if (!escopo) return;
      const r = await pedirNumero("Quantas questões a IA deve gerar?", { padrao: 5, min: 1, max: 30, nivel: true, formato: true });
      if (!r) return;
      const { n, dificuldade } = r;
      const ce = r.formato === "ce";
      const fn = ce ? store.gerarQuestoesCEDeDoc.bind(store) : store.gerarQuestoesDeDoc.bind(store);
      const rot = rotuloDoc(id, escopo.bloco, escopo.blocos);
      await store.esperarVezDeGerar(rot); // fila: começa quando a geração em andamento terminar
      const lote = store.iniciarLoteGeracao(rot);
      const qs = await comOcupado(
        () => escopo.blocos ? store.gerarQuestoesDecidindo({ pedidos: n, formato: ce ? "ce" : "mc", dificuldade, origem: { preSel: ["doc:" + id] } }, () => gerarPorBlocos(id, escopo.blocos, n, dificuldade, fn)) : fn(id, n, dificuldade, escopo.bloco),
        { botao: el, msg: ce ? "Gerando itens Certo/Errado…" : "Gerando questões…" }
      );
      store.encerrarLoteGeracao();
      if (qs == null) return;
      toast(qs.length ? (ce ? `${plural(qs.length, "item C/E criado", "itens C/E criados")}.` : `${plural(qs.length, "questão criada", "questões criadas")}.`) : "Nada gerado.", qs.length ? "ok" : "erro");
      if (qs.length) app.navigate(ce ? "pratica-ce" : "pratica", { lote, loteRotulo: rot });
    }),
    "doc-questoes-ce": exigeConteudo(async (el) => {
      el.closest("details.doc-mais")?.removeAttribute("open");
      if (!store.iaDisponivel()) return avisoIA(app, "Gerar itens Certo/Errado");
      const id = el.getAttribute("data-id");
      const escopo = await escolherEscopoGeracao(id);
      if (!escopo) return;
      const r = await pedirNumero("Quantos itens Certo/Errado a IA deve gerar?", { padrao: 6, min: 1, max: 30, nivel: true });
      if (!r) return;
      const { n, dificuldade } = r;
      const rot = rotuloDoc(id, escopo.bloco, escopo.blocos);
      await store.esperarVezDeGerar(rot); // fila: começa quando a geração em andamento terminar
      const lote = store.iniciarLoteGeracao(rot);
      const itens = await comOcupado(
        () => escopo.blocos ? store.gerarQuestoesDecidindo({ pedidos: n, formato: "ce", dificuldade, origem: { preSel: ["doc:" + id] } }, () => gerarPorBlocos(id, escopo.blocos, n, dificuldade, store.gerarQuestoesCEDeDoc.bind(store))) : store.gerarQuestoesCEDeDoc(id, n, dificuldade, escopo.bloco),
        { botao: el, msg: "Gerando itens Certo/Errado…" }
      );
      store.encerrarLoteGeracao();
      if (itens == null) return;
      toast(itens.length ? `${plural(itens.length, "item C/E criado", "itens C/E criados")}.` : "Nada gerado.", itens.length ? "ok" : "erro");
      if (itens.length) app.navigate("pratica-ce", { lote, loteRotulo: rot });
    }),
    "doc-extrair": exigeConteudo(async (el) => {
      el.closest("details.doc-mais")?.removeAttribute("open");
      if (!store.iaDisponivel()) return avisoIA(app, "Extrair questões do material");
      const id = el.getAttribute("data-id");
      const escopo = await escolherEscopoGeracao(id);
      if (!escopo) return;
      const rotEx = rotuloDoc(id, escopo.bloco, escopo.blocos);
      await store.esperarVezDeGerar(rotEx); // fila: começa quando a geração em andamento terminar
      const loteEx = store.iniciarLoteGeracao(rotEx); // extrair também abre só o recém-criado
      // Extração não tem "quantidade" pra dividir — cada bloco marcado é varrido por inteiro.
      const qs = await comOcupado(
        () => escopo.blocos
          ? (async () => { const out = []; for (const b of escopo.blocos) out.push(...await store.extrairQuestoesDeDoc(id, b)); return out; })()
          : store.extrairQuestoesDeDoc(id, escopo.bloco),
        { botao: el, msg: "Extraindo do material…" }
      );
      store.encerrarLoteGeracao();
      if (qs == null) return;
      toast(qs.length ? `${plural(qs.length, "questão extraída", "questões extraídas")} (quando o gabarito estava no material).` : "Não encontrei questões prontas neste material.", qs.length ? "ok" : "erro");
      if (qs.length) app.navigate("pratica", { lote: loteEx, loteRotulo: rotEx });
    }),

    // ---- F5: geração/extração POR BLOCO (a partir do sumário navegável) ----
    "bloco-flashcards": (el) => gerarDoBloco(el, "flashcards"),
    "bloco-questoes": (el) => gerarDoBloco(el, "questoes"),
    "bloco-questoes-ce": (el) => gerarDoBloco(el, "ce"),
    "bloco-mapa": (el) => gerarDoBloco(el, "mapa"),
    "bloco-extrair": (el) => gerarDoBloco(el, "extrair"),

    // ---- OCR / Visão ----
    "detectar-paginas": async (el) => {
      const d = store.get().documentos.find((x) => x.id === el.getAttribute("data-id"));
      if (!d || !store.temPdfDoc(d)) return toast("Sem PDF salvo para reanalisar.", "erro");
      const paginas = await comOcupado(async () => {
        const { pdfData: pdfSalvo } = await store.binarioDoc(d.id);
        if (!pdfSalvo) return toast("Sem PDF salvo para reanalisar.", "erro");
        const r = await extrairPdfPaginas(pdfSalvo);
        store.setPaginasDocumento(d.id, r.paginas);
        return r.paginas;
      }, { botao: el, msg: "Analisando páginas…" });
      if (paginas == null) return;
      const pend = paginas.filter((p) => p.vazia).length;
      toast(pend ? `${plural(pend, "página sem texto encontrada", "páginas sem texto encontradas")}.` : "Todas as páginas têm texto.", "ok");
    },
    "ocr-doc": async (el) => {
      if (!store.iaDisponivel()) return avisoIA(app, "Reconhecer texto por Visão (OCR)");
      const d = store.get().documentos.find((x) => x.id === el.getAttribute("data-id"));
      if (!d) return;
      const ns = store.paginasPendentes(d).map((p) => p.n);
      await processarOcr(app, store, d, ns);
    },
    "ocr-pagina-sel": async (el) => {
      if (!store.iaDisponivel()) return avisoIA(app, "Reconhecer texto por Visão (OCR)");
      const id = el.getAttribute("data-id");
      const d = store.get().documentos.find((x) => x.id === id);
      if (!d) return;
      const sel = root.querySelector(`.ocr-pag-sel[data-id="${id}"]`);
      const n = sel ? parseInt(sel.value, 10) : NaN;
      if (!n) return toast("Escolha uma página.", "erro");
      await processarOcr(app, store, d, [n]);
    },

    // ---- busca inteligente (semântica) ----
    // Reprocessa em LOTE os materiais pendentes/desatualizados do índice. Depois disto,
    // salvar/atualizar material mantém o índice em dia sozinho (indexarFonteAuto).
    "atualizar-indice": exigeConteudo(async (el) => {
      if (!store.iaDisponivel()) return avisoIA(app, "Busca inteligente");
      const pend = store.fontesIndice(SEM_ESCOPO_MAT).filter((f) => !f.indexada).map((f) => f.id);
      if (!pend.length) return toast("A busca inteligente já está em dia.", "ok");
      el.disabled = true;
      const fim = toastCarregando("Preparando os materiais para a busca inteligente…");
      try {
        const r = await store.indexarSemantica((feito, total, titulo) =>
          fim(`Preparando a busca… ${feito} de ${total} trechos${total ? ` (${Math.round((feito / total) * 100)}%)` : ""} · ${titulo}`), { ids: pend });
        fim();
        toast(`Busca inteligente atualizada (${plural(r.feitos, "material", "materiais")}).`, "ok");
      } catch (e) {
        fim();
        console.error(e);
        // Cota estourada não se resolve "em instantes" — e o que já foi indexado ficou
        // gravado, então dizer isso evita a impressão de que o trabalho se perdeu.
        if (e && e.code === "COTA") toast(e.message, "erro");
        else if (e && e.code === "EMB_SEM_GEMINI") toast(e.message, "erro");
        else toast(msgErro(e, "Não consegui atualizar o índice agora. Tente de novo em instantes."), "erro");
      }
      app.refresh();
    }),
    "result-flashcards": async (el) => {
      if (!store.iaDisponivel()) return avisoIA(app, "Gerar flashcards");
      const r = semResultados && semResultados[+el.getAttribute("data-idx")];
      if (!r) return;
      const pg = await pedirNumero("Quantos flashcards a IA deve gerar deste trecho?", { padrao: 5, min: 1, max: 30, nivel: true });
      if (!pg) return;
      const { n, dificuldade } = pg;
      const rot = `do trecho “${(r.titulo || "busca").slice(0, 40)}”`;
      await store.esperarVezDeGerar(rot); // fila: começa quando a geração em andamento terminar
      const lote = store.iniciarLoteGeracao(rot);
      const cards = await comOcupado(() => store.gerarFlashcardsDeTrecho({ texto: r.trecho, contexto: r.titulo, fonteId: r.fonteId, tipo: r.tipo, pagina: r.pagina, n, dificuldade }), { botao: el, msg: "Gerando flashcards…" });
      store.encerrarLoteGeracao();
      if (cards == null) return;
      toast(cards.length ? `${plural(cards.length, "flashcard criado", "flashcards criados")}.` : "Nada gerado.", cards.length ? "ok" : "erro");
      if (cards.length) app.navigate("flashcards", { lote, loteRotulo: rot });
    },
    "result-questoes": async (el) => {
      if (!store.iaDisponivel()) return avisoIA(app, "Gerar questões");
      const r = semResultados && semResultados[+el.getAttribute("data-idx")];
      if (!r) return;
      const pg = await pedirNumero("Quantas questões a IA deve gerar deste trecho?", { padrao: 3, min: 1, max: 30, nivel: true });
      if (!pg) return;
      const { n, dificuldade } = pg;
      const rot = `do trecho “${(r.titulo || "busca").slice(0, 40)}”`;
      await store.esperarVezDeGerar(rot); // fila: começa quando a geração em andamento terminar
      const lote = store.iniciarLoteGeracao(rot);
      const qs = await comOcupado(() => store.gerarQuestoesDeTrecho({ texto: r.trecho, contexto: r.titulo, fonteId: r.fonteId, tipo: r.tipo, pagina: r.pagina, n, dificuldade }), { botao: el, msg: "Gerando questões…" });
      store.encerrarLoteGeracao();
      if (qs == null) return;
      toast(qs.length ? `${plural(qs.length, "questão criada", "questões criadas")}.` : "Nada gerado.", qs.length ? "ok" : "erro");
      if (qs.length) app.navigate("pratica", { lote, loteRotulo: rot });
    },
    "buscar-sem": async () => {
      const q = (root.querySelector("#busca")?.value || "").trim();
      semQuery = q;
      if (!q) return toast("Digite o que procurar.", "erro");
      if (!store.iaDisponivel()) return avisoIA(app, "Busca semântica");
      if (!store.statusIndice().temIndice) return toast("Ative a busca inteligente primeiro (botão “Atualizar índice”).", "erro");
      semBuscando = true;
      app.refresh();
      try {
        semResultados = await store.buscaSemantica(q, { k: 8 });
      } catch (e) {
        console.error(e);
        toast(msgErro(e, "A busca por significado falhou agora. Tente de novo em instantes."), "erro");
        semResultados = [];
      }
      semBuscando = false;
      app.refresh();
    },
  });
}

// Fase 4 — Painel de ETAPAS do import (a narrativa do processamento, no lugar de toasts
// que se atropelavam). Cada etapa: pendente (dim) → ativa (spinner) → ok (check c/ nota)
// | pulada | erro. O painel entra logo abaixo da linha de status do arquivo.
function criarPainelEtapas(depoisDe, etapas) {
  const ant = depoisDe.parentElement.querySelector(".import-etapas");
  if (ant) ant.remove(); // trocou de arquivo: recomeça a narrativa
  const el = document.createElement("div");
  el.className = "import-etapas";
  el.innerHTML = etapas
    .map((e2) => `<div class="imp-et" data-et="${e2.id}"><span class="imp-et-ico"></span><span class="imp-et-txt">${esc(e2.rotulo)}</span><span class="imp-et-nota muted small"></span></div>`)
    .join("");
  depoisDe.insertAdjacentElement("afterend", el);
  const ICO = {
    ativa: `<span class="import-spin">${icone("refresh-cw")}</span>`,
    ok: icone("check"),
    pulada: icone("minus"),
    erro: icone("x"),
  };
  const set = (id, estado, nota) => {
    const li = el.querySelector(`[data-et="${id}"]`);
    if (!li) return;
    li.className = `imp-et is-${estado}`;
    li.querySelector(".imp-et-ico").innerHTML = ICO[estado] || "";
    if (nota != null) li.querySelector(".imp-et-nota").textContent = nota;
  };
  const erroAtiva = (nota) => {
    const li = el.querySelector(".imp-et.is-ativa");
    if (li) set(li.getAttribute("data-et"), "erro", nota || "falhou aqui");
  };
  return { el, set, erroAtiva };
}

// Rasteriza e transcreve uma lista de páginas, uma a uma (1 página = 1 requisição).
// Mostra progresso e PARA sem perder o já feito se a cota/IA falhar.
async function processarOcr(app, store, doc, listaN) {
  if (ocrEmCurso) return toast("Já há uma leitura em andamento.", "erro");
  if (!listaN || !listaN.length) return toast("Nenhuma página pendente.", "erro");
  ocrEmCurso = true;
  // Fase 4: UM toast persistente com progresso real + Cancelar (antes: um toast POR página,
  // que se atropelavam; e não dava para interromper um lote grande).
  let cancelado = false;
  const fim = toastCarregando("Preparando as páginas…", { aoCancelar: () => { cancelado = true; } });
  try {
    let ok = 0;
    let erroPag = null;
    // Transcreve UMA página por vez (rasterizarPaginasStream) em vez de rasterizar todas antes.
    // Antes, "Ler páginas escaneadas (40+)" gerava dezenas de canvas de página inteira e
    // guardava todas as imagens no array ao mesmo tempo — no celular isso mata a aba.
    const transcrever = async (img, i, total) => {
      if (cancelado) return false;
      fim(`Lendo páginas escaneadas… ${i + 1}/${total} (pág. ${img.n})`);
      try {
        await store.ocrPagina(doc.id, img.n, img.dataUrl);
        ok++;
        return true;
      } catch (e) {
        console.error(e);
        erroPag = img.n;
        return false; // interrompe o fluxo; o que já foi transcrito está salvo
      }
    };

    const bin = await store.binarioDoc(doc.id);
    if (bin.imgData && !bin.pdfData) {
      if (listaN.includes(1)) await transcrever({ n: 1, dataUrl: bin.imgData }, 0, 1);
    } else if (bin.pdfData) {
      await rasterizarPaginasStream(bin.pdfData, listaN, transcrever);
    } else {
      fim();
      return toast("Sem PDF/imagem salvos para processar (arquivo grande não foi guardado).", "erro");
    }

    fim();
    if (erroPag != null) {
      toast(`A leitura parou na página ${erroPag}. O que já foi transcrito está salvo; tente as restantes em instantes.`, "erro");
      app.refresh();
      return;
    }
    if (cancelado) toast(`Leitura interrompida: ${plural(ok, "página transcrita ficou salva", "páginas transcritas ficaram salvas")}.`, "ok");
    else if (ok) toast(`${plural(ok, "página transcrita", "páginas transcritas")}: confira o texto.`, "ok");
    app.refresh();
  } finally {
    ocrEmCurso = false;
  }
}

// Materiais filtrados pela busca textual E pelo filtro multi-tópico.
function docsFiltrados(store, st) {
  // Só a busca por texto: o "quais materiais cobrem o tópico X" mora no Dossiê do tópico, que
  // responde melhor (lista os materiais COM as páginas). O filtro daqui olhava só o tópico
  // primário do material — com uma aula cobrindo 30 tópicos, quase nunca achava nada.
  return store.buscarDocumentos(busca);
}

// Busca por SIGNIFICADO (semântica/IA) — sem campo próprio: usa o MESMO termo digitado no
// campo unificado (#busca). Sem aparato: 1 linha de status + "Atualizar índice" quando há
// pendências. Material salvo/atualizado entra sozinho no índice (indexarFonteAuto) depois
// que a busca foi ativada uma vez.
function buscaSemanticaHTML(store) {
  const s = store.statusIndice(SEM_ESCOPO_MAT); // status só de material/resumo (este módulo)
  const g = store.statusIndice(); // busca consulta TODO o índice (inclui Lei Seca/Jurisprudência)
  if (!s.online && !g.temIndice) {
    // Mesmo sem IA, o botão APARECE (suspenso) para não contradizer o texto "use o botão abaixo".
    return `
    <div class="busca-sem-barra">
      <button class="btn btn-ia btn-sm" data-action="buscar-sem" disabled data-tip="Conecte uma IA em Configurações para buscar por significado (não só palavra exata).">${icone("sparkles")} Buscar por significado (IA)</button>
      <span class="sem-status muted small">Conecte uma IA em Configurações para habilitar a busca por <b>significado</b>.</span>
    </div>`;
  }
  // Onda 3c (A2/C5): o índice se prepara sozinho, em segundo plano (store.iniciarIndiceAuto). Aqui, só quanto já
  // está pronto; nada de cota (o ritmo é problema do sistema, não do aluno).
  const auto = store.indiceAutoInfo();
  const deY = `${s.fontes} ${s.fontes === 1 ? "material" : "materiais"}`;
  const statusTxt = !s.fontes
    ? "Busca por significado: sem materiais ainda."
    : !s.pendentes
    ? `Busca por significado: pronta em <b>${s.indexadas}</b> de ${deY}.`
    : auto.ligado && s.online
    ? `Busca por significado: <b>${s.indexadas}</b> de ${deY} prontos; os demais se preparam sozinhos, aos poucos.`
    : s.temIndice
    ? `Busca por significado: pronta em <b>${s.indexadas}</b> de ${deY}.`
    : `Busca por significado: ainda não preparada. Toque em “Atualizar índice”.`;
  const btnAtualizar = s.online && s.pendentes
    ? `<button class="btn btn-ghost btn-sm" data-action="atualizar-indice" data-tip="Prepara os materiais novos ou alterados para a busca por significado. Depois, novos materiais entram sozinhos.">${icone("refresh-cw")} Atualizar índice (${s.pendentes})</button>`
    : "";
  return `
    <div class="busca-sem-barra">
      <button class="btn btn-ia btn-sm" data-action="buscar-sem" ${s.online && g.temIndice ? "" : "disabled"} data-tip="${g.temIndice ? "Busca por significado (IA) usando o que você digitou acima." : "Ative a busca inteligente (Atualizar índice) antes de buscar por significado."}">${semBuscando ? "Buscando…" : `${icone("sparkles")} Buscar por significado (IA)`}</button>
      ${btnAtualizar}
      <span class="sem-status muted small">${statusTxt}</span>
    </div>
    ${semResultados !== null ? resultadosSemHTML(semResultados) : ""}`;
}

// Escolha da disciplina (ou curso fora do edital) de um ou mais materiais. Devolve { discId, curso } ou null.
async function escolherDisciplinaMaterial(st0, titulo, valorOutro = "") {
  const cursos = cursosConhecidos(st0);
  const grupos = [
    { rotulo: "Disciplinas do edital", aberto: true, itens: st0.disciplinas.map((x) => ({ label: x.nome, value: x.id })) },
    ...(cursos.length ? [{ rotulo: "Cursos fora do edital", itens: cursos.map((c) => ({ label: c, value: `curso:${c}` })) }] : []),
    { rotulo: "Outros", itens: [{ label: "Outro curso (digitar o nome)…", value: "__outro" }, { label: `${GRUPO_AVULSOS}`, value: "" }] },
  ];
  const escolhida = await escolher(titulo, [], { grupos });
  if (escolhida === null || escolhida === undefined) return null;
  let discId = null, curso = null;
  if (escolhida === "__outro") {
    curso = (await pedirTexto("Nome do curso (fora do edital):", { valor: valorOutro }) || "").trim();
    if (!curso) return null;
  } else if (escolhida.startsWith("curso:")) curso = escolhida.slice(6);
  else if (escolhida) discId = escolhida;
  return { discId, curso };
}

// F74 E2: modo Selecionar. Uma barra com o que fazer com os marcados (como a do Edital, F73 A5).
function selBarDocsHTML(st, docs) {
  for (const id of [...docSel]) if (!(st.documentos || []).some((d) => d.id === id)) docSel.delete(id);
  if (!selDocs) return "";
  const n = docSel.size;
  return `<div class="ed-sel-73 doc-sel-74" role="toolbar" aria-label="Materiais selecionados">
    <span class="ed-sel-conta">${n ? plural(n, "material selecionado", "materiais selecionados") : "Marque os materiais na caixa à esquerda do nome"}</span>
    <button type="button" class="btn btn-ghost btn-sm" data-action="docsel-todos">${n && docs.every((d) => docSel.has(d.id)) ? "Desmarcar todos" : "Marcar todos"}</button>
    ${n ? `<button type="button" class="btn btn-ghost btn-sm" data-action="docsel-vincular">Vincular ao edital</button>
    <button type="button" class="btn btn-ghost btn-sm" data-action="docsel-disciplina">Definir disciplina</button>
    <button type="button" class="btn btn-ghost btn-sm doc-sel-del" data-action="docsel-remover">${icone("x")} Remover</button>` : ""}
  </div>`;
}

// «Perguntar ao Mentor» do ··· (F74 E2): o que vai junto com cada mensagem enquanto a etiqueta está ativa.
const LIMITE_RESUMO_MATERIAL = 1800;
function resumoMaterialParaChat(store, docId) {
  const st = store.get();
  const d = (st.documentos || []).find((x) => x.id === docId);
  if (!d) return "";
  const disc = disciplinaDoDocumento(st, d);
  const tops = (d.topicoIds && d.topicoIds.length ? d.topicoIds : d.topicoId ? [d.topicoId] : []).map((id) => st.topicos.find((t) => t.id === id)).filter(Boolean);
  const blocos = (d.estrutura && d.estrutura.blocos) || [];
  const nPag = (d.paginas || []).length || (d.conteudo && d.conteudo.n) || 0;
  const nGrifos = store.anotacoesDoDoc(docId).length;
  const parou = ultimaPaginaDoc(docId);
  const partes = [
    `Material: ${d.titulo}${disc ? ` (disciplina ${disc.nome})` : ""}.`,
    nPag ? `${nPag} ${nPag === 1 ? "página" : "páginas"}.` : "",
    tops.length ? `Tópicos do edital vinculados: ${tops.slice(0, 8).map((t) => t.nome).join("; ")}${tops.length > 8 ? ` e mais ${tops.length - 8}` : ""}.` : "Sem tópico do edital vinculado.",
    blocos.length ? `Sumário: ${blocos.slice(0, 30).map((b) => `${b.numero ? b.numero + " " : ""}${b.titulo}`.trim()).join("; ")}${blocos.length > 30 ? "…" : ""}.` : "",
    nGrifos ? `O aluno fez ${nGrifos} ${nGrifos === 1 ? "grifo" : "grifos"} neste material.` : "",
    parou ? `Parou a leitura na página ${parou}.` : "",
  ].filter(Boolean);
  return partes.join(" ").slice(0, LIMITE_RESUMO_MATERIAL);
}
function perguntarSobreMaterial(app, docId) {
  const { store } = app;
  const d = (store.get().documentos || []).find((x) => x.id === docId);
  if (!d) return;
  if (!app.conversarSobre) { if (app.perguntarNoChat) app.perguntarNoChat(); return; }
  const destino = store.get().config.iaProvider === "gemini" ? "ao Google" : "à IA";
  const nome = tituloCurtoDoc(d.titulo, "");
  const chip = (q, rot, ico) => `<button class="chat-chip" data-q="${esc(q)}">${icone(ico)}<span>${esc(rot)}</span></button>`;
  app.conversarSobre({
    id: "material-" + docId,
    rotulo: `o material ${nome}`,
    envia: "o resumo do material",
    resumo: () => resumoMaterialParaChat(store, docId),
    limite: LIMITE_RESUMO_MATERIAL,
    saudacao: () => `<div class="chat-boas chat-ctx">
      <p class="chat-ctx-t">Sobre ${esc(nome)}</p>
      <p class="chat-ctx-p">Vejo o que este material cobre: os tópicos do edital, o sumário e onde você parou. Pergunte o que quiser sobre ele.</p>
      <p class="chat-ctx-s">Perguntas comuns</p>
      <div class="chat-sugestoes">
        ${chip(`Por onde começo a estudar o material ${nome}?`, "Por onde começo?", "list-ordered")}
        ${chip(`Quais partes do material ${nome} mais caem em prova?`, "O que mais cai?", "target")}
        ${chip(`O que vale gerar do material ${nome}: questões, flashcards ou resumo?`, "O que gerar?", "sparkles")}
      </div>
      <p class="chat-ctx-n">Enquanto a etiqueta estiver ativa, vão ${destino} com cada mensagem: a sua pergunta, as últimas mensagens, o panorama do seu estudo e este resumo do material (cerca de ${LIMITE_RESUMO_MATERIAL} caracteres). Tire a etiqueta no × para parar de enviar o resumo.</p>
    </div>`,
  });
}

// Lista de materiais agrupada (por disciplina/tópico) ou plana.
function listaDocsHTML(store, st, docs, modo, busca) {
  limparAdiados(); // a lista anterior saiu do DOM: o que ela guardava não serve mais
  if (!docs.length) {
    if (busca) {
      return vazio("Nada encontrado para a busca\nTente outra palavra, ou limpe o campo de busca.", "", icone("search"));
    }
    return vazio(
      "Importe sua primeira aula\nPDF, foto ou texto: depois você pesquisa por dentro.",
      `<button class="btn btn-add" data-action="toggle-form">Adicionar material</button>`,
      icone("library")
    );
  }
  const grupos = agruparDocs(st, docs, modo);
  if (grupos.length === 1 && grupos[0].titulo === null) {
    // Sem agrupar: 60 por vez; o material aberto sempre entra. Na ordem escolhida (F74 E2).
    docs = grupos[0].docs;
    let lim = limiteLista;
    const iAberto = abertoId ? docs.findIndex((d) => d.id === abertoId) : -1;
    if (iAberto >= lim) lim = iAberto + 1;
    const resto = docs.length - lim;
    return docs.slice(0, lim).map((d) => docHTML(store, st, d, busca)).join("") +
      (resto > 0 ? `<button class="btn btn-ghost btn-sm doc-mostrar-mais" data-action="doc-mostrar-mais">${icone("chevron-down")} Mostrar mais ${Math.min(resto, 100)} (faltam ${resto})</button>` : "");
  }
  return grupos
    .map((g) => {
      // O grupo do material aberto (vindo do Dossiê, por exemplo) nunca fica recolhido.
      if (abertoId && g.docs.some((d) => d.id === abertoId)) gruposRecolhidos.delete(g.titulo);
      const aberto = busca || !gruposRecolhidos.has(g.titulo);
      const cartoes = () => g.docs.map((d) => docHTML(store, st, d, busca, modo === "disciplina" ? g.titulo : "")).join("");
      return `
      <details class="doc-grupo" data-grupo="${esc(g.titulo)}" ${aberto ? "open" : `data-adiado="${adiar(cartoes)}"`}>
        <summary class="doc-grupo-head"><span class="doc-grupo-seta">${icone("chevron-right")}</span>${esc(g.titulo)} <span class="doc-grupo-n">${g.docs.length}</span></summary>
        ${aberto ? cartoes() : ""}
      </details>`;
    })
    .join("");
}

// Disciplina de um material que cobre VÁRIOS tópicos (uma apostila cobre a disciplina
// inteira): a que tem mais blocos do sumário. Antes valia só `d.topicoId` — o primeiro tópico
// vinculado —, então uma apostila de 47 blocos era arquivada pela disciplina do bloco 1, e
// bastava o primeiro capítulo ser de outra matéria para ela sumir do grupo certo.
// Rótulo curto para o "chip" de tópico do cartão. No edital do 192º, 1 tópico = 1 item
// inteiro do edital, com todas as subdivisões separadas por "·" — o item (11) de Bens
// Públicos tem 18 delas, e o cartão do material virava um parágrafo. Mostra
// "Disciplina · (11) primeiro pedaço…" e deixa o nome completo no tooltip.
function rotuloCurtoTopico(nome, max = 64) {
  const partes = String(nome || "").split(" · ");
  let curto = partes.length > 2 ? `${partes[0]} · ${partes[1]}` : String(nome || "");
  if (curto.length > max) curto = curto.slice(0, max - 1).trimEnd();
  return curto.length < String(nome || "").length ? `${curto}…` : curto;
}

function disciplinaDoDoc(st, d) {
  return disciplinaDoDocumento(st, d);
}

function agruparDocs(st, docs, modo) {
  if (modo === "nenhum") return [{ titulo: null, docs: ordenarLista(st, docs) }];
  const grupos = new Map();
  for (const d of docs) {
    const t = d.topicoId ? st.topicos.find((x) => x.id === d.topicoId) : null;
    let nome;
    if (modo === "topico") {
      nome = t ? nomeTopico(st, t) : "Sem tópico";
    } else {
      const disc = disciplinaDoDoc(st, d);
      nome = disc ? disc.nome : GRUPO_AVULSOS;
    }
    if (!grupos.has(nome)) grupos.set(nome, []);
    grupos.get(nome).push(d);
  }
  // Dentro do grupo, ordem natural pelo título ("Aula 2" antes de "Aula 10") — e não a ordem
  // de importação, que espalhava os PDFs de uma mesma matéria conforme a data de cada lote.
  for (const [k, v] of grupos) grupos.set(k, ordenarLista(st, v));
  return [...grupos.entries()]
    .sort((a, b) => {
      const sa = a[0] === GRUPO_AVULSOS || /^Sem /.test(a[0]);
      const sb = b[0] === GRUPO_AVULSOS || /^Sem /.test(b[0]);
      if (sa !== sb) return sa ? 1 : -1;
      return a[0].localeCompare(b[0], "pt");
    })
    .map(([titulo, docs]) => ({ titulo, docs }));
}

function resultadosSemHTML(res) {
  if (!res.length) {
    return `<div class="muted small u-mt-12">Nada relevante encontrado. Tente outras palavras, ou indexe mais material.</div>`;
  }
  return `
    <div class="sem-res">
      ${res
        .map(
          (r, i) => `
        <div class="sem-item">
          <div class="sem-item-trecho">${realcarTermos(r.trecho.length > 320 ? r.trecho.slice(0, 320) + "…" : r.trecho, semQuery)}</div>
          <div class="sem-item-meta" data-recusa-aqui>
            <span class="tag-topico">${esc(r.origem)}</span>
            <span class="muted small">afinidade <span class="num">${(r.score * 100).toFixed(0)}%</span></span>
            <span class="spacer"></span>
            <button class="lnk" data-action="result-flashcards" data-idx="${i}" data-tip="Criar flashcards (IA) a partir deste trecho.">${icone("layers")} Flashcards</button>
            <button class="lnk" data-action="result-questoes" data-idx="${i}" data-tip="Criar questões (IA) a partir deste trecho.">${icone("notebook-pen")} Questões</button>
          </div>
        </div>`
        )
        .join("")}
    </div>`;
}

// `alvo` = material que está sendo ATUALIZADO (veio de "Atualizar com arquivo novo"). Nesse
// modo o destino é explícito: não se procura material de mesmo título, então renomear o
// arquivo no cursinho não cria mais uma cópia solta.
function formHTML(opcoesTopico, alvo, opcoesDisciplina = "", discSelecionada = "", cursoSelecionado = "") {
  // IMPORTAÇÃO EM ETAPAS (v0.23; parecer técnico, item 3): 1 arquivo ou texto → 2 conferir o
  // conteúdo (etapas do PDF, texto extraído editável, sumário) → 3 organizar (título, disciplina,
  // tópico) → confirmar. A etapa visível vem de data-etapa no .form-doc (entrada | conferir |
  // fila); os campos e ids são os mesmos de antes — a leitura e a gravação não mudaram.
  return `
    <div class="card form-doc" data-etapa="entrada">
      ${alvo ? `<div class="doc-atualiza">
        <p class="u-m-0"><b>Atualizar “${esc(alvo.titulo)}”</b> com a versão nova do arquivo.</p>
        <ul class="doc-atualiza-lista">
          <li><span class="doc-atualiza-rot">Substitui</span> o texto e o sumário.</li>
          <li><span class="doc-atualiza-rot is-fica">Preserva</span> questões, flashcards e mapas gerados daqui, os tópicos do edital já vinculados e o histórico de estudo.</li>
          ${alvo.temPdf || alvo.temImg ? `<li class="doc-atualiza-pdf"><span class="doc-atualiza-rot is-fica">Arquivo</span> o ${alvo.temPdf ? "PDF" : "arquivo de imagem"} anterior só é trocado se a versão nova vier como ${alvo.temPdf ? "PDF" : "imagem ou PDF"}. Atualizando só com texto (colado ou .txt), ele <b>continua anexado</b>.</li>` : ""}
        </ul>
      </div>` : ""}
      <section class="doc-etapa doc-etapa-entrada" aria-labelledby="doc-et1">
        <h3 class="doc-etapa-tit" id="doc-et1"><span class="doc-etapa-n">1</span> ${alvo ? "O arquivo novo" : "Arquivo ou texto"}</h3>
        <label class="drop-zona" data-tip="PDF, Word (.docx), imagem ou texto (.txt)${alvo ? "" : ". Vários de uma vez entram em fila, e cada um é salvo por si"}.">${icone("paperclip")}<span><b>${alvo ? "Escolha o arquivo novo" : "PDF, Word, imagem ou .txt"}</b>: clique ou arraste${alvo ? "" : " (vários de uma vez entram em fila)"}</span>
          <input id="doc-file" type="file" accept=".pdf,.docx,.txt,.md,.jpg,.jpeg,.png,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,image/jpeg,image/png,image/webp" ${alvo ? "" : "multiple"} hidden />
        </label>
        <p class="doc-ou muted small">ou <button type="button" class="lnk" data-action="doc-colar">colar o texto</button></p>
        <ol class="doc-fila" hidden></ol>
      </section>
      <section class="doc-etapa doc-etapa-conferir" aria-labelledby="doc-et2">
        <h3 class="doc-etapa-tit" id="doc-et2"><span class="doc-etapa-n">2</span> Conferir o conteúdo</h3>
        <p class="doc-et2-vazio muted small u-m-0">O texto extraído aparece aqui, para você conferir e corrigir antes de salvar.</p>
        <label class="mb-campo doc-texto-campo"><span class="doc-campo-rot">Texto extraído <span class="muted small">: corrija ou complete à vontade</span></span>
          <textarea id="doc-texto" rows="7" placeholder="Ex.: Atos administrativos são toda manifestação unilateral de vontade da Administração… Atributos: presunção de legitimidade, imperatividade, autoexecutoriedade…"></textarea></label>
        <div id="doc-estrutura"></div>
      </section>
      <section class="doc-etapa doc-etapa-org" aria-labelledby="doc-et3">
        <h3 class="doc-etapa-tit" id="doc-et3"><span class="doc-etapa-n">3</span> Organizar <span class="muted small doc-fila-so">: vale para todos os arquivos da fila</span></h3>
        <div class="form-row doc-org-item">
          <label class="u-grow-2">Título <input id="doc-titulo" type="text" value="${alvo ? esc(alvo.titulo) : ""}" placeholder="Ex.: Aula 3: Atos administrativos" /></label>
          <label class="u-grow">Tópico <select id="doc-top"><option value="">Sem tópico</option>${opcoesTopico}</select></label>
        </div>
        <div class="form-row">
          <label class="u-grow" data-tip="Vale para TODOS os arquivos desta importação. É o que agrupa a lista, organiza os seletores de Gerar com IA e limita a quais tópicos do edital o sumário pode se vincular." data-tip-pos="cima-esq">Disciplina
            <select id="doc-disc"><option value="">Deduzir pelo nome do arquivo</option>${opcoesDisciplina}</select>
          </label>
          <label class="u-grow" id="doc-curso-wrap" ${discSelecionada === "__outro" ? "" : "hidden"}>Nome do curso
            <input id="doc-curso" type="text" value="${esc(cursoSelecionado)}" placeholder="Ex.: Legislação Penal Especial" />
          </label>
        </div>
      </section>
      <details class="ed-ajuda"><summary>Como a importação funciona</summary>
        <ul class="u-m-0">
          <li>De PDFs e imagens, o texto é extraído automaticamente. Páginas escaneadas ou com tabelas e organogramas ficam pendentes e podem ser lidas com a Visão (IA) depois, só nelas.</li>
          <li>Com vários arquivos, cada um é lido e salvo por si; o que falhar não impede os outros, e um material de mesmo título é atualizado (vínculos preservados).</li>
          <li>Curso que não é disciplina do edital (Legislação Penal Especial, Difusos e Coletivos) entra pelo nome dele e ganha grupo próprio. Material geral pode ficar sem disciplina: vai para <b>Avulsos</b>.</li>
          <li>O conteúdo fica só neste dispositivo. PDFs protegidos por senha/DRM não são abertos.</li>
        </ul>
      </details>
      <div class="form-acoes">
        <button class="btn btn-ghost" data-action="cancelar-form">Cancelar</button>
        <button class="btn btn-primary" data-action="add-doc">${alvo ? "Atualizar material" : "Adicionar material"}</button>
      </div>
    </div>`;
}

// Janela modal "Adicionar material" — fluxo stateful (arquivo/colar → texto + estrutura
// editável → salvar). Diferente dos outros: o painel de estrutura re-renderiza
// CIRURGICAMENTE em #doc-estrutura (sem recriar o form, p/ não apagar título/texto),
// então NÃO uso o render-loop completo; uso abrirJanela + estado local `pend`.
// Os pendentes (pdf/img/paginas/estrutura) vivem em `pend` (não nos globais), p/ não
// interferir nos handlers inline de estrutura dos materiais JÁ SALVOS.
export function abrirImportarMaterial(app, alvoId = null, { arquivosIniciais = null } = {}) {
  const { store } = app;
  const st0 = store.get();
  const alvo = alvoId ? st0.documentos.find((d) => d.id === alvoId) || null : null;
  const opcoesTopico = st0.topicos.map((t) => `<option value="${t.id}">${esc(nomeTopico(st0, t))}</option>`).join("");
  // Disciplina do material: a do material que está sendo atualizado, ou nada (o campo oferece
  // "deduzir pelo nome do arquivo", que é o comportamento antigo).
  const dAlvo = alvo ? disciplinaDoDocumento(st0, alvo) : null;
  const discAtual = dAlvo ? (dAlvo.tipo === "edital" ? dAlvo.id : "__outro") : "";
  const cursoAtual = dAlvo && dAlvo.tipo === "curso" ? dAlvo.nome : "";
  const cursos = cursosConhecidos(st0).filter((c) => c !== cursoAtual);
  const opcoesDisciplina =
    `<optgroup label="Disciplinas do edital">${st0.disciplinas.map((x) => `<option value="${x.id}" ${x.id === discAtual ? "selected" : ""}>${esc(x.nome)}</option>`).join("")}</optgroup>` +
    (cursos.length || cursoAtual
      ? `<optgroup label="Cursos fora do edital">${[cursoAtual, ...cursos].filter(Boolean).map((c) => `<option value="curso:${esc(c)}" ${c === cursoAtual ? "selected" : ""}>${esc(c)}</option>`).join("")}</optgroup>`
      : "") +
    `<option value="__outro">Outro curso (digitar o nome)…</option>` +
    `<option value="__nenhuma">Sem disciplina (material geral)</option>`;
  const pend = { pdf: null, img: null, paginas: null, estrutura: null };
  abrirJanela({
    titulo: alvo ? "Atualizar material" : "Adicionar material",
    tamanho: "md",
    semTelaCheia: true,
    corpoHTML: formHTML(opcoesTopico, alvo, opcoesDisciplina, discAtual, cursoAtual),
    aoMontar: (overlay, fechar) => {
      const corpo = overlay.querySelector(".mm-corpo");
      const reEstrutura = () => { const c = corpo.querySelector("#doc-estrutura"); if (c) c.innerHTML = pend.estrutura ? estruturaResumoHTML(pend.estrutura, store) : ""; };
      // Etapa visível (entrada → conferir; fila para vários arquivos). Só muda o que aparece.
      const form = corpo.querySelector(".form-doc");
      const setEtapa = (e) => { if (form) form.dataset.etapa = e; };

      // ---- upload de arquivo (#doc-file): mesma lógica do importador inline antigo,
      // escopada ao corpo da janela e gravando em `pend`. ----
      // Aviso de direitos: uma vez por aparelho, e ANTES de uma fila começar (não no meio).
      const confirmarAvisoDireitos = async () => {
        if (store.get().config.materialAvisoAceito) return true;
        const ok = await confirmar("Importe apenas material que você tem direito de usar. Ele fica só neste dispositivo.", { perigo: false, ok: "Continuar" });
        if (ok) store.setConfig({ materialAvisoAceito: true });
        return ok;
      };

      // Salva o que está na janela (campos + `pend`). É o mesmo caminho do botão "Salvar na
      // base" e de cada arquivo da fila — daí estar fora do handler.
      // Um só lugar traduz o seletor: "" = deduzir pelo nome (comportamento antigo),
      // id = disciplina do edital, "curso:Nome" ou "__outro" = curso fora do edital,
      // "__nenhuma" = material geral, que fica sem disciplina de propósito.
      const lerEscolhaDisciplina = () => {
        const v = corpo.querySelector("#doc-disc")?.value || "";
        if (!v) return { deduzir: true, disciplinaId: null, cursoNome: null };
        if (v === "__nenhuma") return { deduzir: false, disciplinaId: null, cursoNome: null, semDisciplina: true };
        if (v === "__outro") return { deduzir: false, disciplinaId: null, cursoNome: (corpo.querySelector("#doc-curso")?.value || "").trim() || null };
        if (v.startsWith("curso:")) return { deduzir: false, disciplinaId: null, cursoNome: v.slice(6) };
        return { deduzir: false, disciplinaId: v, cursoNome: null };
      };

      // A disciplina só é REGRAVADA quando muda de fato: regravar re-casa o sumário e tira os
      // vínculos fora da matéria (é o objetivo quando o usuário troca). Reaplicar a mesma, ou uma
      // deduzida do nome do arquivo novo, apagava tópicos confirmados em silêncio (conferência da
      // v0.23, verificado no banco).
      const mudaDisciplina = (doc, e) => {
        if (!doc || e.deduzir) return false;
        if (e.semDisciplina) return !!(doc.disciplinaId || doc.cursoNome) || !doc.semDisciplina;
        if (e.disciplinaId) return e.disciplinaId !== (doc.disciplinaId || null);
        return (e.cursoNome || null) !== (doc.disciplinaId ? null : doc.cursoNome || null);
      };
      // Valor com que o campo ABRIU: no «Atualizar» ele vem deduzido dos vínculos do material, e
      // gravar essa dedução como escolha re-casava o sumário e apagava tópicos. Só a troca feita
      // pelo usuário conta.
      const discInicial = corpo.querySelector("#doc-disc")?.value || "";
      const salvarPendente = async ({ silencioso, perguntarExistente } = {}) => {
        const titulo = corpo.querySelector("#doc-titulo").value.trim();
        const texto = corpo.querySelector("#doc-texto").value.trim();
        const topicoId = corpo.querySelector("#doc-top").value;
        const esc0 = lerEscolhaDisciplina();
        if (pend.estrutura) lerEstruturaDoDOM(corpo, pend.estrutura);
        // Veio de "Atualizar com arquivo novo": o destino já é conhecido, não se pergunta
        // nem se procura por título — é justamente o caso em que o cursinho renomeia o
        // arquivo e o casamento por nome falharia, criando uma cópia solta em silêncio.
        if (alvo) {
          const trocouCampo = (corpo.querySelector("#doc-disc")?.value || "") !== discInicial;
          if (trocouCampo && mudaDisciplina(store.get().documentos.find((x) => x.id === alvo.id), esc0)) store.setDocumentoDisciplina(alvo.id, esc0.disciplinaId, esc0.cursoNome);
          store.atualizarMaterialDeImport(alvo.id, { titulo, texto, paginas: pend.paginas, pdfData: pend.pdf, imgData: pend.img, estrutura: pend.estrutura });
          if (!silencioso) store.indexarFonteAuto(alvo.id);
          if (!silencioso) toast("Material atualizado. Questões, flashcards e vínculos preservados.", "ok");
          await store.aguardarGravacao();
          return "atualizado";
        }
        const existente = (pend.pdf || pend.img) ? store.acharDocPorTitulo(titulo) : null;
        if (existente) {
          // Na fila, reimportar a apostila de mesmo nome SEMPRE atualiza: é o que "trouxe a
          // versão nova do cursinho" quer dizer, e ninguém quer 17 perguntas seguidas.
          const atualizar = perguntarExistente
            ? await confirmar(`Já existe um material chamado "${titulo}". Atualizar ele com esta importação (mantém as questões/flashcards/marcações e os tópicos já confirmados)? Escolha Cancelar para criar um novo.`)
            : true;
          if (atualizar) {
            if (mudaDisciplina(existente, esc0)) store.setDocumentoDisciplina(existente.id, esc0.disciplinaId, esc0.cursoNome);
            store.atualizarMaterialDeImport(existente.id, { texto, paginas: pend.paginas, pdfData: pend.pdf, imgData: pend.img, estrutura: pend.estrutura });
            if (!silencioso) store.indexarFonteAuto(existente.id); // na fila não: estoura a cota (ver acima)
            if (!silencioso) toast("Material atualizado (mesmo id; vínculos preservados).", "ok");
            await store.aguardarGravacao();
            return "atualizado";
          }
        }
        const topsEstr = pend.estrutura ? [...new Set(pend.estrutura.blocos.map((b) => b.topicoId).filter(Boolean))] : [];
        const doc = store.addDocumento({
          titulo,
          texto,
          topicoId: topicoId || null,
          topicoIds: topsEstr.length ? topsEstr : topicoId ? [topicoId] : [],
          disciplinaId: esc0.disciplinaId,
          cursoNome: esc0.cursoNome,
          semDisciplina: !!esc0.semDisciplina,
          origem: "importado",
          pdfData: pend.pdf,
          imgData: pend.img,
          paginas: pend.paginas,
          estrutura: pend.estrutura,
        });
        if (doc && pend.estrutura) store.aplicarEstruturaAoMaterial(doc.id, pend.estrutura);
        // Busca inteligente: indexa o material novo em background (silencioso; no-op se a
        // busca nunca foi ativada ou a IA está desconectada). Na FILA não: uma apostila rende
        // ~1.300 trechos e 17 delas estouram a cota do Gemini na hora (HTTP 429 já no 2º
        // arquivo, medido). Fica para o "Indexar" de Materiais, que faz todos de uma vez.
        if (doc && !silencioso) store.indexarFonteAuto(doc.id);
        // F1 — descrever FIGURAS de conteúdo com a IA, automático e em BACKGROUND (não bloqueia).
        // Na FILA isso não roda: uma apostila tem dezenas de figuras e 17 arquivos seguidos
        // estouram a cota do Gemini (medido: HTTP 429 já no 3º arquivo, limite de 15 req/min
        // do plano grátis). Fica para o botão "Descrever figuras" de cada material.
        const temFig = !silencioso && doc && store.iaDisponivel() && Array.isArray(pend.paginas) && pend.paginas.some((p) => p.temImagem);
        if (temFig) {
          const fim = toastCarregando("Descrevendo as figuras do material com a IA…");
          store.descreverFigurasDeDoc(doc.id).then((r) => { fim(); if (r && r.descritas) toast(`${plural(r.descritas, "figura descrita", "figuras descritas")} pela IA (já entram na busca).`, "ok"); store.indexarFonteAuto(doc.id); /* o texto ganhou as descrições → reindexa */ }).catch(() => fim());
        }
        if (store.get().config.descartarPdfAposImport && doc && store.temBinario(doc) && store.paginasPendentes(doc).length === 0 && !temFig) {
          store.descartarBinarioDoc(doc.id);
        }
        if (!silencioso) toast("Material adicionado à base.");
        // Espera a gravação REAL terminar (debounce + escrita): é o que impede a próxima
        // janela de abrir enquanto o app ainda escreve dezenas de MB.
        await store.aguardarGravacao();
        return "novo";
      };

      // "Outro curso…" revela o campo de texto; qualquer outra escolha o esconde.
      const discSel = corpo.querySelector("#doc-disc");
      const cursoWrap = corpo.querySelector("#doc-curso-wrap");
      discSel?.addEventListener("change", () => {
        const outro = discSel.value === "__outro";
        if (cursoWrap) {
          cursoWrap.hidden = !outro;
          if (outro) corpo.querySelector("#doc-curso")?.focus();
        }
        // O sumário já lido foi casado com a disciplina de ANTES. Trocar a disciplina e salvar
        // sem re-casar guardaria vínculos da matéria errada — justamente o que este campo veio
        // evitar. Re-casa na hora e repinta o preview, para a correção ficar à vista.
        if (!pend.estrutura) return;
        const e = lerEscolhaDisciplina();
        store.casarEstruturaComEdital(pend.estrutura, corpo.querySelector("#doc-titulo")?.value || "", { disciplinaId: e.disciplinaId, ignorarTitulo: !e.deduzir && !e.disciplinaId, limparSemMatch: true });
        reEstrutura();
      });

      corpo.querySelector("#doc-curso")?.addEventListener("change", () => {
        if (!pend.estrutura) return;
        const e = lerEscolhaDisciplina();
        store.casarEstruturaComEdital(pend.estrutura, corpo.querySelector("#doc-titulo")?.value || "", { disciplinaId: e.disciplinaId, ignorarTitulo: true, limparSemMatch: true });
        reEstrutura();
      });

      const fileInput = corpo.querySelector("#doc-file");
      if (fileInput) {
        ligarDropZone(fileInput);
        const docStatus = document.createElement("span");
        docStatus.className = "import-status";
        (fileInput.closest("label") || fileInput).insertAdjacentElement("afterend", docStatus);
        // Linha de progresso da FILA (fica vazia quando é um arquivo só).
        const fila = document.createElement("div");
        fila.className = "muted small u-mt-8";
        docStatus.insertAdjacentElement("afterend", fila);
        let emFila = false;
        const lerArquivo = async (f) => {
          if (!f) return;
          if (!emFila) setEtapa("conferir");
          const tituloEl = corpo.querySelector("#doc-titulo");
          if (!tituloEl.value) tituloEl.value = f.name.replace(/\.[^.]+$/, "");
          // Pré-seleciona a disciplina pelo nome do arquivo, sem passar por cima da escolha
          // feita à mão (o campo em branco é "deduzir", então preencher aqui é ganho puro).
          const discEl = corpo.querySelector("#doc-disc");
          // Atualizando um material: a disciplina é a DELE — nada de deduzir pelo arquivo novo.
          if (discEl && !discEl.value && !alvo) {
            const sug = disciplinaDoDocumento(store.get(), { titulo: f.name.replace(/\.[^.]+$/, "") }, { herdarDeVinculos: false });
            if (sug && sug.tipo === "edital") discEl.value = sug.id;
            else if (sug && sug.tipo === "curso") {
              // Curso fora do edital: usa a opção já existente, ou abre o campo de texto com
              // o nome que veio do arquivo — em nenhum caso o usuário digita de novo.
              const opt = [...discEl.options].find((o) => o.value === `curso:${sug.nome}`);
              if (opt) discEl.value = opt.value;
              else {
                discEl.value = "__outro";
                const inp = corpo.querySelector("#doc-curso");
                if (inp && !inp.value) inp.value = sug.nome;
                if (cursoWrap) cursoWrap.hidden = false;
              }
            }
          }
          const iaOn = store.iaDisponivel();
          docStatus.className = "import-status lendo";
          docStatus.innerHTML = `<span class="import-spin">${icone("refresh-cw")}</span> <span class="import-nome"></span>`;
          const ehImgDoc = (f.type || "").startsWith("image/");
          docStatus.querySelector(".import-nome").textContent = `${f.name}: lendo${ehImgDoc && iaOn ? " com a IA" : ""}…`;
          let painel = null;
          try {
            let texto = "";
            pend.pdf = null; pend.img = null; pend.paginas = null; pend.estrutura = null;
            if (f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")) {
              // Fase 4 — PAINEL DE ETAPAS no lugar da metralhadora de toasts: o momento mais
              // "mágico" do app (PDF → sumário navegável) agora é uma cena com narrativa,
              // dentro do próprio modal. Toast só para avisos excepcionais.
              painel = criarPainelEtapas(docStatus, [
                { id: "ler", rotulo: "Lendo o PDF" },
                // Rótulo neutro: só se sabe se a IA entrou depois de o determinístico rodar
                // (ela virou rede, não padrão). O detalhe da etapa diz qual caminho valeu.
                { id: "sumario", rotulo: "Montando o sumário" },
                { id: "texto", rotulo: "Preparando o texto" },
              ]);
              painel.set("ler", "ativa");
              const ab = await f.arrayBuffer();
              const teto = tetoPdfGuardado();
              if (ab.byteLength <= teto) pend.pdf = await abToDataUrl(ab);
              else toast(`PDF acima de ${Math.round(teto / 1024 / 1024)} MB: não será guardado para visualização; o texto extraído continua salvo normalmente.`, "erro");
              const { paginas: paginasBrutas, numPaginas, outline, linhasPorPagina } = await extrairPdfPaginas(
                new File([ab], f.name, { type: "application/pdf" }),
                // Progresso real: 1.289 páginas levam minutos, e a etapa ficava só "Lendo o PDF".
                { onProgresso: (feita, total) => painel.set("ler", "ativa", `página ${feita} de ${total}`) }
              );
              // Exportação de caderno de questões (Qconcursos, TEC): texto BRUTO, como em extrairPdf.
              const paginas = ehExportQuestoes(paginasBrutas.map((p) => p.texto || "").join(" ")) ? paginasBrutas : limparRuidoDePaginas(paginasBrutas);
              texto = paginas.map((p) => p.texto || "").join("\n\n").trim();
              painel.set("ler", "ok", `${plural(numPaginas || paginas.length, "página", "páginas")}${(numPaginas || 0) > 400 ? ". Material grande, gerações podem demorar" : ""}`);
              painel.set("sumario", "ativa");
              try {
                let est = detectarEstrutura({ paginas: paginasBrutas, outline, numPaginas: numPaginas || paginasBrutas.length, linhasPorPagina });
                // A IA é REDE, não padrão. A regra "IA por cima do determinístico" é da F2, quando o
                // leitor determinístico ainda era fraco; depois da v0.8.1 ela passou a trocar o certo
                // pelo errado. Medido nas 17 apostilas do cursinho (339 blocos, gabarito = a página em
                // que o cabeçalho "N.M" abre linha no corpo): índice 316/339, IA por cima 260/339. A IA
                // erra lendo o índice de duas colunas como imagem (no Ambiental, 36→13, 64→32, 90→39).
                // Então só chama a IA quando o determinístico NÃO resolveu: sem sumário, sumário de
                // fonte fraca (outline/fonte/marcador) ou com buraco de página — que é o caso real de
                // apostila escaneada, para o qual a Visão foi feita.
                const estForte = ehEstruturaForte(est);
                let viaIA = false;
                if (iaOn && pend.pdf && !estForte) {
                  try {
                    const estIA = await store.estruturarPorSumarioIA({ paginas: paginasBrutas, pdfData: pend.pdf, numPaginas: numPaginas || paginasBrutas.length });
                    if (estIA && estIA.blocos.length) { est = estIA; viaIA = true; }
                  } catch (_) {}
                }
                pend.estrutura = est && est.blocos.length ? est : null;
                if (pend.estrutura) store.casarEstruturaComEdital(pend.estrutura, corpo.querySelector("#doc-titulo")?.value || f.name, { disciplinaId: lerEscolhaDisciplina().disciplinaId });
                const casados = pend.estrutura ? pend.estrutura.blocos.filter((b) => b.topicoId).length : 0;
                painel.set(
                  "sumario",
                  pend.estrutura ? "ok" : "pulada",
                  pend.estrutura
                    ? `${plural(pend.estrutura.blocos.length, "tópico", "tópicos")}${viaIA ? " pela IA" : ""}${casados ? ` · ${casados} vinculados ao edital` : ""}`
                    : "sem sumário detectável: o texto corrido segue valendo"
                );
              } catch (_) { pend.estrutura = null; painel.set("sumario", "pulada", "não deu desta vez"); }
              reEstrutura();
              painel.set("texto", "ativa");
              if ((!texto || texto.length < 40) && iaOn && f.size <= 14 * 1024 * 1024) {
                painel.set("texto", "ativa", "PDF escaneado: lendo com a IA…");
                try {
                  const t = await extrairTextoArquivo(store.get().config, { dataB64: await arquivoParaBase64(f), mimeType: "application/pdf", nomeArquivo: f.name, contexto: "o conteúdo de um material de estudo (apostila, aula, artigo ou anotações): extraia o conteúdo de estudo na íntegra, na ordem de leitura" });
                  if (t && t.trim()) texto = t.trim();
                } catch (_) {}
              }
              const pendN = paginas.filter((p) => p.vazia).length;
              pend.paginas = pend.pdf ? paginas : null;
              corpo.querySelector("#doc-texto").value = texto;
              painel.set("texto", "ok", pendN ? `${plural(pendN, "página escaneada fica", "páginas escaneadas ficam")} para ler com IA depois` : "pronto para conferir e salvar");
            } else if (ehImagem(f)) {
              pend.img = await fileToDataUrl(f);
              pend.paginas = [{ n: 1, texto: "", vazia: true, temImagem: true, ocr: false }];
              corpo.querySelector("#doc-texto").value = "";
              if (!emFila) toast(iaOn ? "Imagem carregada. Salve e toque em “Ler páginas escaneadas” para extrair o texto." : "Imagem carregada. O texto será extraído por Visão quando você conectar a IA (fica pendente).", "ok");
            } else {
              texto = ehDocx(f) ? await docxParaTexto(f) : await f.text();
              corpo.querySelector("#doc-texto").value = texto;
              if (!emFila) toast("Texto carregado. Confira e salve.", "ok"); // na fila não há o que conferir: cada linha diz o resultado
            }
            docStatus.className = "import-status ok";
            docStatus.innerHTML = `${icone("check")} ${esc(f.name)} · pronto`;
          } catch (err) {
            console.error(err);
            if (painel) painel.erroAtiva(err.code === "PDF_PROTEGIDO" ? "PDF protegido por senha" : "não consegui ler");
            docStatus.className = "import-status erro";
            docStatus.innerHTML = err.code === "PDF_PROTEGIDO" ? "PDF protegido: cole o texto." : `${icone("x")} ${esc(f.name)}: não consegui ler.`;
            if (emFila) throw err; // na fila, quem trata é o laço (segue para o próximo arquivo)
            toast(err.code === "PDF_PROTEGIDO" ? err.message : "Não consegui ler este arquivo. Confira se ele não está protegido por senha e tente de novo, ou cole o texto manualmente.", "erro");
          }
        };

        // FILA: importar a biblioteca inteira de uma vez. O caminho de um arquivo só continua
        // igual (ler → conferir o sumário na tela → salvar); com vários, conferir 17 sumários
        // numa janela não faz sentido, então cada arquivo é lido e salvo em sequência e o
        // relatório vem no fim. Material de mesmo título é ATUALIZADO (mesmo id, vínculos e
        // histórico preservados), que é o que "reimportei a apostila nova" quer dizer.
        const importarFila = async (arquivos) => {
          if (!(await confirmarAvisoDireitos())) return;
          // Sem disciplina — nem escolhida, nem dedutível do nome do arquivo — o sumário casa
          // contra o edital INTEIRO, e é daí que sai vínculo em outra matéria. Avisar antes é
          // barato; descobrir depois custa uma revisão material a material.
          const escFila = lerEscolhaDisciplina();
          const semEscolha = escFila.deduzir; // "— deduzir pelo nome do arquivo —"
          // `every`, não `some`. Com `some`, bastava UM nome de arquivo entre 33 "parecer" uma
          // disciplina para os outros 32 entrarem sem aviso e casarem o sumário contra o edital
          // INTEIRO, que é de onde saem os vínculos em outra matéria.
          const semPista = arquivos.filter((f) => !disciplinaDoDocumento(store.get(), { titulo: f.name.replace(/\.[^.]+$/, "") }, { herdarDeVinculos: false }));
          if (semEscolha && semPista.length) {
            const todos = semPista.length === arquivos.length;
            const segue = await confirmar(
              `Nenhuma disciplina escolhida, e ${todos ? `o nome destes ${arquivos.length} arquivos não indica uma` : `o nome de ${semPista.length} de ${arquivos.length} arquivos não indica uma (${semPista.slice(0, 3).map((f) => f.name).join(", ")}${semPista.length > 3 ? ", …" : ""})`}. ` +
              `Para esses, os tópicos do sumário vão ser procurados em TODO o edital, o que costuma gerar vínculo na matéria errada. Importar assim mesmo?`
            );
            if (!segue) return;
          }
          emFila = true;
          setEtapa("fila");
          // Uma linha POR ARQUIVO com o estado real (não uma caixa de texto que pareça de todos).
          const lista = corpo.querySelector(".doc-fila");
          const ESTADO = { espera: ["clock-3", "na fila"], lendo: ["refresh-cw", "lendo e salvando…"], novo: ["check", "adicionado"], atualizado: ["check", "atualizado (vínculos preservados)"], erro: ["x", "falhou"] };
          const marcar = (i, est, nota) => {
            const li = lista && lista.children[i];
            if (!li) return;
            li.className = `doc-fila-item is-${est}`;
            const [ico, rot] = ESTADO[est];
            li.querySelector(".doc-fila-ico").innerHTML = est === "lendo" ? `<span class="import-spin">${icone(ico)}</span>` : icone(ico);
            li.querySelector(".doc-fila-est").textContent = nota ? `${rot}: ${nota}` : rot;
          };
          if (lista) {
            lista.hidden = false;
            lista.innerHTML = arquivos.map((f) => `<li class="doc-fila-item is-espera"><span class="doc-fila-ico"></span><span class="doc-fila-nome">${esc(f.name)}</span><span class="doc-fila-est muted small"></span></li>`).join("");
            arquivos.forEach((_, i) => marcar(i, "espera"));
          }
          const tituloEl = corpo.querySelector("#doc-titulo");
          const botaoSalvar = corpo.querySelector('[data-action="add-doc"]');
          if (botaoSalvar) botaoSalvar.disabled = true;
          const feitos = [], falhos = [];
          // Um `await` que NUNCA volta não é pego pelo try/catch: a fila fica parada para
          // sempre no mesmo arquivo, sem erro, sem toast, com o contador congelado. Aconteceu
          // na importação do curso completo (parou no 7º de 33 e ficou 20 min ali; o PDF
          // seguinte estava íntegro e entrou normalmente na retomada). O teto é generoso de
          // propósito — um PDF de 250 páginas com o app carregado já levou 16 minutos.
          const TETO_POR_ARQUIVO = 15 * 60 * 1000;
          const comTeto = (promessa, nome) => Promise.race([
            promessa,
            new Promise((_, rej) => setTimeout(() => rej(new Error(`"${nome}" passou de 15 minutos e foi pulado`)), TETO_POR_ARQUIVO)),
          ]);
          for (let i = 0; i < arquivos.length; i++) {
            const f = arquivos[i];
            fila.textContent = `Importando ${i + 1} de ${arquivos.length} · ${f.name}`;
            tituloEl.value = ""; // cada arquivo traz o próprio nome
            marcar(i, "lendo");
            try {
              await comTeto(lerArquivo(f), f.name);
              const r = await comTeto(salvarPendente({ silencioso: true }), f.name);
              feitos.push(f.name);
              marcar(i, r === "atualizado" ? "atualizado" : "novo");
            } catch (err) {
              console.error(err);
              falhos.push(f.name);
              marcar(i, "erro", err && err.code === "PDF_PROTEGIDO" ? "PDF protegido por senha" : err && /15 minutos/.test(err.message || "") ? "passou de 15 minutos" : "não consegui ler");
            }
          }
          emFila = false;
          if (botaoSalvar) botaoSalvar.disabled = false;
          fila.textContent = `${plural(feitos.length, "material importado", "materiais importados")}${falhos.length ? ` · ${plural(falhos.length, "falhou", "falharam")}` : ""}`;
          toast(
            `${plural(feitos.length, "material importado", "materiais importados")}${falhos.length ? `; ${plural(falhos.length, "arquivo falhou", "arquivos falharam")}` : ""}.` +
              (store.iaDisponivel() ? " A busca por significado e a descrição de figuras ficam para quando você pedir (evita estourar a cota da IA de uma vez)." : ""),
            falhos.length ? "erro" : "ok"
          );
          app.refresh();
          if (!falhos.length) fechar();
        };

        fileInput.addEventListener("change", async (e) => {
          const arquivos = [...(e.target.files || [])];
          if (!arquivos.length) return;
          if (arquivos.length > 1) return importarFila(arquivos);
          await lerArquivo(arquivos[0]);
        });
        // Arquivos que chegaram de fora (a entrada única do Hoje): entram pelo mesmo caminho.
        if (arquivosIniciais && arquivosIniciais.length) {
          const dt = new DataTransfer();
          arquivosIniciais.forEach((f) => dt.items.add(f));
          fileInput.files = dt.files;
          fileInput.dispatchEvent(new Event("change"));
        }
      }

      bindActions(corpo, {
        "cancelar-form": () => fechar(),
        "doc-colar": () => { setEtapa("conferir"); corpo.querySelector("#doc-texto")?.focus(); },
        "add-doc": async (el) => {
          const texto = corpo.querySelector("#doc-texto").value.trim();
          if (!texto && !pend.pdf && !pend.img) return toast("O conteúdo está vazio.", "erro");
          if (!(await confirmarAvisoDireitos())) return;
          // "Salvando…" com o botão travado: gravar uma apostila é escrever dezenas de MB no
          // disco, e antes disso a janela ficava viva mas surda — o clique seguinte se perdia.
          const r = await comOcupado(() => salvarPendente({ perguntarExistente: true }), { botao: el, msg: "Salvando o material…" });
          if (r === null) return;
          fechar();
          app.refresh();
        },
        // Estrutura no contexto de IMPORTAÇÃO (sem data-doc): opera no `pend.estrutura`
        // e re-renderiza só o #doc-estrutura da janela (preserva título/texto digitados).
        "refinar-estrutura-ia": async (el) => {
          if (!store.iaDisponivel()) return avisoIA(app, "Refinar vínculos com IA");
          if (!pend.estrutura) return;
          lerEstruturaDoDOM(corpo, pend.estrutura);
          const r = await comOcupado(() => store.casarEstruturaComEditalIA(pend.estrutura, lerEscolhaDisciplina().disciplinaId || null), { botao: el, msg: "Refinando os vínculos com a IA…" });
          if (r === null) return;
          reEstrutura();
          toast("Vínculos refinados pela IA (confira).", "ok");
        },
        "estr-remover": (el) => {
          if (!pend.estrutura) return;
          const i = parseInt(el.getAttribute("data-i"), 10);
          lerEstruturaDoDOM(corpo, pend.estrutura);
          pend.estrutura.blocos.splice(i, 1);
          reEstrutura();
        },
        "estr-thumb": async (el) => {
          const i = el.getAttribute("data-i");
          const pag = parseInt(el.getAttribute("data-pag"), 10);
          const host = corpo.querySelector(`.estr-thumb-host[data-i="${i}"]`);
          if (!host) return;
          if (host.dataset.aberto === "1") { host.innerHTML = ""; host.dataset.aberto = "0"; return; }
          if (!pend.pdf) { host.innerHTML = `<span class="muted small">PDF não guardado (não dá para pré-visualizar).</span>`; return; }
          host.innerHTML = `<span class="muted small">carregando página ${pag}…</span>`;
          host.dataset.aberto = "1";
          try {
            const [img] = await rasterizarPaginas(pend.pdf, [pag], 1.4);
            host.innerHTML = img ? `<img class="estr-thumb-img" src="${img.dataUrl}" alt="página ${pag}" />` : `<span class="muted small">página ${pag} indisponível.</span>`;
          } catch (_) { host.innerHTML = `<span class="muted small">não consegui renderizar a página.</span>`; }
        },
      });
    },
  });
}

// Mensagem do fim da leitura de figuras: quantas foram lidas e, se parou, por quê.
function mensagemFiguras(r, feitas, restam) {
  const via = "";
  const puladas = r && r.puladas ? ` ${r.puladas} ${r.puladas === 1 ? "página o Gemini não conseguiu ler" : "páginas o Gemini não conseguiu ler"} (ficaram pendentes).` : "";
  if (r && r.parou === "usuario") {
    return `Parado por você em ${plural(restam, "página pendente", "páginas pendentes")}${via}. O que foi lido está salvo: clicar de novo retoma daqui.`;
  }
  if (r && r.parou === "cota") {
    return `Parei em ${plural(restam, "página pendente", "páginas pendentes")}: a cota gratuita de hoje acabou em todas as chaves e modelos${via}. O que foi lido ficou salvo. É só clicar de novo amanhã (o app retoma de onde parou).`;
  }
  if (r && r.parou) {
    return `Parei em ${plural(restam, "página pendente", "páginas pendentes")}${via}. O que foi lido ficou salvo; é só clicar de novo mais tarde.`;
  }
  return `${plural(feitas, "página lida", "páginas lidas")}${via}: o que havia de figura e tabela entrou na busca e nas gerações.${puladas}`;
}

// Tópicos do edital que o material cobre. Uma apostila cobre a disciplina inteira: o
// Administrativo vincula 22 tópicos, e cada tópico do 192º é um item do edital com todas as
// subdivisões. Em etiquetas soltas, o cartão virava uma parede de texto e escondia o resto
// (título, ações, avisos). Vira um resumo de uma linha que ABRE sob demanda; o rótulo curto e
// o tooltip com o nome inteiro continuam valendo lá dentro.
function topicosVinculadosHTML(st, d) {
  const tops = (d.topicoIds && d.topicoIds.length ? d.topicoIds : d.topicoId ? [d.topicoId] : [])
    .map((id) => st.topicos.find((t) => t.id === id))
    .filter(Boolean);
  if (!tops.length) return "";
  const chip = (t) => {
    const pg = d.topicoPaginas && d.topicoPaginas[t.id];
    const nome = nomeTopico(st, t);
    const curto = rotuloCurtoTopico(nome);
    return `<span class="tag-topico"${curto !== nome ? ` data-tip="${esc(nome)}" data-tip-pos="cima-esq"` : ""}>${esc(curto)}${pg ? ` <span class="tag-pag">págs. ${pg[0]} a ${pg[1]}</span>` : ""}</span>`;
  };
  // Um tópico só não justifica o clique a mais.
  if (tops.length === 1) return chip(tops[0]);
  const discs = [...new Set(tops.map((t) => (st.disciplinas.find((x) => x.id === t.disciplinaId) || {}).nome).filter(Boolean))];
  const resumoDiscs = discs.slice(0, 2).join(", ") + (discs.length > 2 ? ` +${discs.length - 2}` : "");
  return `<details class="doc-topicos" data-adiado="${adiar(`<div class="doc-topicos-lista">${tops.map(chip).join("")}</div>`)}">
    <summary class="lnk" data-tip="Ver os tópicos do edital que este material cobre, com as páginas de cada um." data-tip-pos="cima-esq">
      ${icone("list-checks")} ${plural(tops.length, "tópico do edital", "tópicos do edital")}${resumoDiscs ? ` · ${esc(resumoDiscs)}` : ""} ${icone("chevron-down")}
    </summary>
  </details>`;
}

// "Ler figuras e tabelas" de TODOS os materiais que ainda têm páginas com imagem sem
// descrição. Mora na barra da busca inteligente, junto de "Atualizar índice": as duas são a
// mesma família (preparar o material com IA para ele render busca e geração), e ali a ação
// fica discreta — ao lado de "Adicionar material" ela competia com a ação principal da tela
// e anunciava um número que ninguém pediu. A contagem vive no tooltip, não no rótulo.
function figurasPendentesGeral(store, st) {
  let paginas = 0;
  let materiais = 0;
  for (const d of st.documentos || []) {
    const n = store.figurasPendentes(d).length;
    if (n) { paginas += n; materiais++; }
  }
  return { paginas, materiais };
}

// Aparece só quando há figura por ler, e some sozinho quando acaba. É um AVISO com uma saída
// (o mesmo componente do convite do sumário), não um botão fixo competindo com "Adicionar
// material": diz por que aquilo importa e oferece a ação, sem número no rótulo.
// Busca textual num aparelho que só tem o esqueleto: ela varre o texto que ESTÁ aqui, e o
// resto do acervo continua no cofre. Dizer isso é obrigatório — busca que devolve menos sem
// avisar faz o usuário concluir que o material não tem aquele assunto.
function buscaParcialHTML(store) {
  const tudo = store.pendentesParaBaixar();
  if (!tudo.n) return "";
  // Por disciplina: com 17 disciplinas e 496 materiais, "baixar tudo" quase nunca é o que a
  // pessoa quer — ela está estudando UMA matéria. O botão do meio existe para isso.
  const porDisc = new Map();
  for (const d of tudo.docs) {
    const chave = d.disciplinaId || d.cursoNome || "";
    if (!chave) continue;
    porDisc.set(chave, (porDisc.get(chave) || 0) + 1);
  }
  const disc = [...porDisc.entries()].sort((a, b) => b[1] - a[1])[0];
  const nomeDisc = disc ? nomeDaDisciplinaOuCurso(store.get(), disc[0]) : "";
  const btnDisc = disc && porDisc.size > 1
    ? `<button class="btn btn-ghost btn-sm u-nowrap" data-action="baixar-disciplina" data-chave="${esc(disc[0])}" data-tip="Baixa o conteúdo só desta matéria: o suficiente para buscar dentro dela.">${icone("cloud")} Baixar “${esc(nomeDisc)}” (${disc[1]})</button>`
    : "";
  const mb = tudo.mb.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  return `<div class="sum-nudge">
    ${icone("cloud")}
    <span>A busca por palavra alcança o título e o sumário de tudo, mas o texto só de quem já foi baixado: faltam <b>${tudo.n}</b> ${tudo.n === 1 ? "material" : "materiais"} aqui.</span>
    ${btnDisc}
    <button class="btn btn-primary btn-sm" data-action="baixar-todos-conteudos" data-tip="Baixa o texto de todos os materiais que faltam neste aparelho: depois disso eles entram na busca por palavra e funcionam sem internet. Dá para usar o app enquanto baixa.">Baixar tudo (${mb} MB)</button>
  </div>`;
}

// Nome legível de uma disciplina (por id) ou de um curso fora do edital (pelo próprio nome).
function nomeDaDisciplinaOuCurso(st, chave) {
  const d = (st.disciplinas || []).find((x) => x.id === chave);
  return d ? d.nome : chave;
}

function figurasNudgeHTML(store, st) {
  if (!store.iaDisponivel()) return "";
  const { paginas, materiais } = figurasPendentesGeral(store, st);
  if (!paginas) return "";
  const onde = materiais === 1 ? "deste material" : `de ${materiais} materiais`;
  return `<div class="sum-nudge">
    ${icone("image")}
    <span>As figuras e tabelas ${onde} ainda não foram lidas: o que está dentro delas não entra na busca nem nas gerações.</span>
    <button class="btn btn-primary btn-sm" data-action="figuras-todos" data-tip="A IA lê cada página com figura ou tabela e escreve o que ela mostra. São ${paginas} ${paginas === 1 ? "página" : "páginas"}: dá para parar no meio e retomar depois de onde parou.">${icone("image")} Ler figuras e tabelas</button>
  </div>`;
}

// Mesmo molde do aviso de figuras, para o outro conteúdo que fica invisível ao app: página
// que veio ESCANEADA (sem texto selecionável). Aparece só quando há pendência e some sozinho.
function visaoNudgeHTML(store, st) {
  if (!store.iaDisponivel()) return "";
  let paginas = 0;
  let materiais = 0;
  for (const d of st.documentos || []) {
    const n = store.paginasPendentes(d).length;
    if (n) { paginas += n; materiais++; }
  }
  if (!paginas) return "";
  const onde = materiais === 1 ? "deste material" : `de ${materiais} materiais`;
  return `<div class="sum-nudge">
    ${icone("search")}
    <span>${plural(paginas, "página", "páginas")} ${onde} ${paginas === 1 ? "veio escaneada" : "vieram escaneadas"} (sem texto): o que está nelas não entra na busca nem nas gerações.</span>
    <button class="btn btn-primary btn-sm" data-action="ocr-todos" data-tip="A IA transcreve o texto dessas páginas. Uma requisição por página: dá para parar no meio; o que for transcrito fica salvo.">${icone("search")} Ler páginas escaneadas</button>
  </div>`;
}

// F75 (D5, D-75b): grupos «Organizar» e «Gerenciar arquivo e sumário», que expandem dentro do ⋯. Cada linha é a própria ação (o nome
// clicável, o que faz na dica), dentro do ⋯ do cartão: dispara a MESMA ação de sempre. Sem verde forte.
function linhasDoMaterial(store, d, qual) {
  const ia = store.iaDisponivel();
  const sp = ` <span class="menu-ia" aria-hidden="true">${icone("sparkles")}</span>`;
  const L = (acao, rot, frase, { ico = "", attr = "data-id", perigo = false, comIA = false } = {}) => ({ acao, rot, frase, ico, attr, perigo, comIA });
  if (qual === "organizar") return [{ titulo: "", linhas: [
    L("editar-topicos", "Vincular ao edital", "Escolher quais tópicos do edital este material cobre (a IA pode sugerir lá dentro).", { ico: "link" }),
    L("doc-disciplina", "Disciplina", "Agrupa a lista, organiza o Gerar com IA e limita os tópicos do sumário.", { ico: "library" }),
    L("doc-renomear", "Renomear", "Muda só o nome; o arquivo e os vínculos continuam.", { ico: "square-pen" }),
  ] }];
  const nTop = d.estrutura && d.estrutura.blocos ? d.estrutura.blocos.length : 0;
  const temPag = (d.paginas || []).length && !d.binarioDescartado;
  const nFig = store.figurasPendentes(d).length;
  const pdf = store.temPdfDoc(d);
  const vinc = store.podeVincularArquivo();
  const arquivo = [
    vinc && d.caminhoOriginal && store.pdfConferidoAqui(d.id) !== false && pdf ? L("abrir-original", "Arquivo original", "Abre o arquivo vinculado no programa padrão do computador.", { ico: "external-link" }) : null,
    L("atualizar-doc", "Atualizar com arquivo novo", "Traz a versão nova do arquivo. Questões, flashcards, mapas e vínculos continuam; o texto e o sumário são substituídos.", { ico: "refresh-cw" }),
    vinc ? L("vincular-original", d.caminhoOriginal ? (store.pdfConferidoAqui(d.id) === false ? "Vincular o arquivo neste computador" : "Trocar arquivo vinculado") : "Vincular original", "O app guarda só o caminho do arquivo, sem outra cópia. Vale neste computador.", { ico: "paperclip" }) : null,
    pdf ? L("descartar-pdf", "Descartar PDF", "Apaga só o PDF para liberar espaço; o texto, o sumário e as anotações ficam.", { ico: "file-text", perigo: true }) : null,
  ].filter(Boolean);
  const texto = [
    abertoId === d.id
      ? L("abrir", "Fechar material", "Fecha o material aberto no cartão.", { ico: "chevron-down" })
      : L("abrir", nTop ? "Sumário no cartão" : "Texto extraído", nTop ? "Abre o material no cartão, no sumário navegável." : "Abre no cartão o texto que o app leu do arquivo.", { ico: "chevron-right" }),
    nTop && (d.texto || "").trim() ? (textoBrutoAberto.has(d.id)
      ? L("menu-texto-corrido", "Sumário no cartão", "Volta o cartão para o sumário navegável.", { ico: "list-tree" })
      : L("menu-texto-corrido", "Texto extraído", "O texto que o app leu do arquivo. É ele que alimenta a busca e a IA.", { ico: "file-text" })) : null,
    // Com páginas escaneadas, a Visão já sobe para o topo do ⋯ (D-75a): aqui não repete.
    temPag && !store.paginasPendentes(d).length ? L("menu-reprocessar-pagina", "Ler página com a Visão", "Para a página escaneada (sem texto) ou a que saiu fora de ordem.", { ico: "search", comIA: true }) : null,
    temPag && nFig && ia ? L("descrever-figuras", `Descrever ${plural(nFig, "figura", "figuras")}`, "A IA escreve o que as figuras e tabelas mostram; entra na busca e nas gerações.", { ico: "image", comIA: true }) : null,
  ].filter(Boolean);
  const sumario = [
    nTop ? L("menu-revisar-estrutura", "Editar o sumário", "Títulos, tópicos do edital e faixas de páginas.", { ico: "list-tree" }) : null,
    nTop ? L("redetectar-estrutura", "Refazer o sumário", "Monta de novo a partir do texto que já está aqui, sem reler o arquivo.", { ico: "refresh-cw" }) : null,
    pdf && ia ? L("caprichar-estrutura", "Montar o sumário com IA", "A IA lê a página de sumário do próprio PDF.", { ico: "wand-sparkles", attr: "data-doc", comIA: true }) : null,
  ].filter(Boolean);
  return [{ titulo: "Arquivo", linhas: arquivo }, { titulo: "Texto", linhas: texto }, { titulo: "Sumário", linhas: sumario }].filter((g) => g.linhas.length);
}
// Pedido do usuário (23/12/2026): nada de janela nem de botão repetindo o nome. «Organizar» e «Gerenciar arquivo e
// sumário» expandem DENTRO do ⋯ (um de cada vez); cada item é a própria ação, com a explicação na dica.
function grupoMenuHTML(store, d, qual) {
  const grupos = linhasDoMaterial(store, d, qual).filter((g) => g.linhas.length);
  if (!grupos.length) return "";
  const sp = ` <span class="menu-ia" aria-hidden="true">${icone("sparkles")}</span>`;
  const item = (l) => `<button class="menu-item menu-subitem${l.perigo ? " menu-item-danger" : ""}" data-action="${l.acao}" ${l.attr}="${d.id}" data-tip="${esc(l.frase)}" data-tip-pos="cima-esq"><span class="menu-ico">${l.ico ? icone(l.ico) : ""}</span> ${esc(l.rot)}${l.comIA ? sp : ""}</button>`;
  const corpo = grupos.map((g) => g.linhas.map(item).join("")).join(`<div class="menu-sep menu-sep-sub"></div>`);
  const rot = qual === "organizar" ? "Organizar" : "Gerenciar arquivo e sumário";
  const tip = qual === "organizar" ? "Vincular ao edital, disciplina e nome do material." : "Atualizar o arquivo, texto extraído, Visão e sumário.";
  return `<button type="button" class="menu-item menu-grupo" data-action="doc-grupo-menu" data-g="${qual}" aria-expanded="false" data-tip="${tip}" data-tip-pos="cima-esq"><span class="menu-ico">${icone(qual === "organizar" ? "link" : "sliders-horizontal")}</span> ${rot}<span class="menu-seta" aria-hidden="true">${icone("chevron-right")}</span></button>
              <div class="menu-sub" data-sub="${qual}" hidden>${corpo}</div>`;
}
function docHTML(store, st, d, busca, grupoNome = "") {
  const topicosDoc = (d.topicoIds && d.topicoIds.length ? d.topicoIds : d.topicoId ? [d.topicoId] : [])
    .map((id) => st.topicos.find((t) => t.id === id))
    .filter(Boolean);
  const topico = topicosDoc[0] || null; // primário (para "Praticar este tópico")
  const aberto = abertoId === d.id;
  const pend = store.paginasPendentes(d).length;
  // Trecho com a palavra buscada em destaque (só quando o match está no conteúdo).
  const trecho = busca && busca.trim().length >= 2 ? trechoBusca(d.texto || "", busca.trim()) : "";
  const tipo = store.temPdfDoc(d) ? { ic: "file-text", lb: "PDF" } : (d.temImg || d.imgData) ? { ic: "image", lb: "Imagem" } : { ic: "file-text", lb: "Texto" };
  // Material que veio do cofre mas cujo conteúdo ainda não foi baixado (sync v3): a ficha diz
  // quantas páginas e figuras existem, então o cartão não fica mentindo "0 páginas".
  const naNuvem = store.conteudoPendente(d);
  const ficha = (naNuvem && d.conteudo) || null;
  const nPag = ficha ? ficha.n || 0 : (d.paginas || []).length;
  const nTop = d.estrutura && d.estrutura.blocos ? d.estrutura.blocos.length : 0;
  const nFig = ficha ? ficha.figuras || 0 : (d.figuras || []).filter((f) => f.descricao).length; // as "vazias" são só marcação de página conferida
  // Data de ENTRADA do material: responde "quando trouxe isto?" e "já está velho?" meses
  // depois, sem precisar abrir nada. Reimportar o arquivo atualiza a data (e o tooltip guarda
  // a da primeira importação).
  const dEntrada = d.atualizadoEm || d.criadoEm;
  const dataTxt = dEntrada
    ? `<span class="doc-data" data-tip="${d.atualizadoEm ? `Arquivo atualizado em ${fmtData(d.atualizadoEm)}${d.criadoEm ? ` · importado pela 1ª vez em ${fmtData(d.criadoEm)}` : ""}` : `Importado em ${fmtData(d.criadoEm)}`}" data-tip-pos="cima-esq">${icone("calendar")} ${d.atualizadoEm ? "atualizado" : "importado"} em ${fmtData(dEntrada)}</span>`
    : "";
  // Não consegui LER o conteúdo deste material nesta sessão (a chave `pag:` continua no
  // disco). Precisa aparecer: o material vazio na tela convida a "Atualizar com arquivo
  // novo", que RELÊ o arquivo e apaga o que a Visão transcreveu.
  const selo = d.leituraFalhou
    ? `<span class="doc-data doc-ilegivel" data-tip="Não consegui abrir o conteúdo guardado deste material nesta sessão. Ele NÃO foi perdido. Feche e abra o app. Não use Atualizar com arquivo novo agora: isso apagaria o que a Visão já transcreveu." data-tip-pos="cima-esq">${icone("alert-triangle")} conteúdo não abriu</span>`
    : naNuvem
    ? `<span class="doc-data" data-tip="O texto deste material está no seu cofre e ainda não foi baixado NESTE aparelho. Ele desce sozinho quando você usar o material, ou clique para baixar agora." data-tip-pos="cima-esq"><a href="#" class="lnk" data-action="baixar-conteudo" data-id="${d.id}">${icone("cloud")} baixar conteúdo</a></span>`
    : "";
  // Conteúdo dos dois menus: só vai ao DOM quando o menu é aberto (ver `adiar`).
  // Cada saída abre o Estúdio de geração já com ESTE material (um passo só, com ajustes recolhidos).
  // F74 E2 (D-74f): «Gerar ▾» só gera (deste material ou com outros); o que TRANSCREVE o que já existe
  // foi para «Extrair do material», no ···. IA marcada com ✦ em todo item que a usa.
  const ia = store.iaDisponivel();
  const sp = `<span class="menu-ia" aria-hidden="true">${icone("sparkles")}</span>`;
  const temConteudo = (d.texto || "").trim() || (d.paginas || []).length || naNuvem;
  const nGrifos = store.anotacoesDoDoc(d.id).length;
  // Auditoria externa (X7): o contador conta grifos e notas (as da página e as antigas ainda soltas).
  const nNotas = store.notasDoMaterial(d.id).length + store.notasAntigasDoMaterial(d.id).length;
  const nMarc = nGrifos + nNotas;
  const popGerar = `
                   <div class="doc-mais-pop" role="menu">
                     <div class="menu-rotulo">Deste material</div>
                     <button class="menu-item" data-action="doc-estudio" data-tipo="resumo" data-id="${d.id}" data-tip="Um resumo deste material, que abre como página editável no Caderno." data-tip-pos="cima-esq"><span class="menu-ico">${icone("file-text")}</span> Resumo</button>
                     <button class="menu-item" data-action="doc-estudio" data-tipo="questoes" data-id="${d.id}" data-tip="Questões novas a partir do conteúdo: múltipla escolha ou Certo/Errado." data-tip-pos="cima-esq"><span class="menu-ico">${icone("notebook-pen")}</span> Questões</button>
                     <button class="menu-item" data-action="doc-estudio" data-tipo="flashcards" data-id="${d.id}" data-tip="Flashcards (frente/verso) a partir do conteúdo." data-tip-pos="cima-esq"><span class="menu-ico">${icone("layers")}</span> Flashcards</button>
                     <button class="menu-item" data-action="doc-estudio" data-tipo="mapa" data-id="${d.id}" data-tip="Um mapa mental do conteúdo." data-tip-pos="cima-esq"><span class="menu-ico">${iconMapa}</span> Mapa mental</button>
                     <div class="menu-sep"></div>
                     <button class="menu-item" data-action="doc-com-outros" data-id="${d.id}" data-tip="Abre o Gerar com IA de vários materiais já com este marcado: junte outros materiais, resumos, notas e aulas." data-tip-pos="cima-esq"><span class="menu-ico">${icone("library")}</span> Com outros materiais…</button>
                   </div>`;
  // F75 (D5, D-75a, D-75b): o ⋯ fica com o que se usa estudando (até 8 itens). Vincular, Disciplina e Renomear vão
  // para «Organizar…»; arquivo, texto e sumário para «Gerenciar arquivo e sumário…» (grupos expansíveis do ⋯).
  // Exceção (D-75a): com páginas escaneadas sem texto, «Ler página com a Visão» sobe para o ⋯.
  const temPaginas = (d.paginas || []).length || naNuvem;
  const popMais = `
            <div class="doc-mais-pop doc-mais-pop-75" role="menu">
              ${temPaginas ? `<button class="menu-item" data-action="doc-grifos" data-id="${d.id}" data-tip="Só o que você grifou e anotou neste material, página a página. Dá para filtrar por cor e imprimir." data-tip-pos="cima-esq"><span class="menu-ico">${icone("highlighter")}</span> Grifos e notas${nMarc ? ` <span class="menu-n">${nMarc}</span>` : ""}</button>` : ""}
              <button class="menu-item" data-action="doc-mentor" data-id="${d.id}" data-tip="Abre a conversa com o Mentor já sobre este material: o que ele cobre, por onde estudar, o que gerar." data-tip-pos="cima-esq"><span class="menu-ico">${icone("message-circle-question")}</span> Perguntar ao Mentor</button>
              ${temConteudo ? `<button class="menu-item" data-action="doc-extrair" data-id="${d.id}" data-tip="TRANSCREVE as questões que JÁ existem no material (ex.: 'Questões Comentadas'), com o gabarito quando está no texto. Não inventa." data-tip-pos="cima-esq"><span class="menu-ico">${icone("clipboard-list")}</span> Questões prontas ${sp}</button>
              <button class="menu-item" data-action="extrair-citacoes" data-id="${d.id}" data-tip="Procura artigos de lei, súmulas, temas e processos citados no texto. Você revisa cada um antes de entrar em Lei Seca/Jurisprudência." data-tip-pos="cima-esq"><span class="menu-ico">${icone("scale")}</span> Leis e julgados citados</button>` : ""}
              ${pend && (d.paginas || []).length && !d.binarioDescartado ? `<button class="menu-item" data-action="menu-reprocessar-pagina" data-id="${d.id}" data-tip="Este material tem páginas escaneadas, sem texto: a Visão lê a página escolhida." data-tip-pos="cima-esq"><span class="menu-ico">${icone("search")}</span> Ler página com a Visão ${sp}</button>` : ""}
              ${store.temPdfDoc(d) ? `<button class="menu-item" data-action="ler-pdf" data-id="${d.id}" data-tip="O PDF inteiro no leitor completo: busca, zoom, miniaturas, imprimir e baixar." data-tip-pos="cima-esq"><span class="menu-ico">${icone("file-text")}</span> Abrir o PDF</button>`
                : store.podeVincularArquivo() && d.caminhoOriginal && store.pdfConferidoAqui(d.id) !== false ? `<button class="menu-item" data-action="abrir-original" data-id="${d.id}" data-tip="Abre o arquivo vinculado, onde ele está, no programa padrão do computador (fora do app)." data-tip-pos="cima-esq"><span class="menu-ico">${icone("external-link")}</span> Abrir o arquivo original</button>` : ""}
              <div class="menu-sep"></div>
              ${grupoMenuHTML(store, d, "organizar")}
              ${grupoMenuHTML(store, d, "gerenciar")}
              <div class="menu-sep"></div>
              <button class="menu-item menu-item-danger" data-action="del-doc" data-id="${d.id}"><span class="menu-ico">${icone("x")}</span> Remover</button>
            </div>`;
  // «parou na pág. N» (último lugar lido NESTE aparelho; o leitor reabre ali).
  const parou = (d.paginas || []).length ? ultimaPaginaDoc(d.id) : null;
  const parouTxt = parou && parou > 1 ? `<button type="button" class="doc-data doc-parou lnk" data-action="ler-anotar" data-id="${d.id}" data-tip="Última página lida neste aparelho: o Ler abre nela." data-tip-pos="cima-esq">${icone("bookmark")} parou na pág. ${parou}</button>` : "";
  const sub = [tipo.lb, nPag ? `${nPag} ${nPag === 1 ? "página" : "páginas"}` : "", nTop ? `${nTop} ${nTop === 1 ? "tópico" : "tópicos"}` : "", nFig ? `${nFig} ${nFig === 1 ? "figura" : "figuras"}` : "", selo, parouTxt, dataTxt].filter(Boolean).join(" · ");
  return `
    <div class="card doc-item${selDocs && docSel.has(d.id) ? " is-sel" : ""}" data-foco-id="${d.id}">
      <div class="doc-head">
        <div class="doc-ident">
          ${selDocs ? checkSelecao({ on: docSel.has(d.id), rotulo: d.titulo, id: d.id }).replace('data-action="sel-top"', 'data-action="doc-sel"') : `<span class="doc-tipo-ico" data-tip="${tipo.lb}">${icone(tipo.ic)}</span>`}
          <div class="doc-ident-txt">
            <span class="doc-titulo" data-action="${selDocs ? "doc-sel" : "abrir"}" data-id="${d.id}" role="button" tabindex="0" data-tip="${esc(d.titulo)}">${esc(tituloCurtoDoc(d.titulo, grupoNome))}</span>
            <div class="doc-sub muted small">${sub}</div>
          </div>
        </div>
        <div class="doc-meta">
          ${topicosVinculadosHTML(st, d)}
          ${pend ? `<button class="tag-ocr" data-action="ir-ocr" data-id="${d.id}" data-tip="Abrir o material e ler estas páginas com a Visão (elas vieram escaneadas, sem texto)." data-tip-pos="cima-dir">${icone("hourglass")} ${plural(pend, "página escaneada", "páginas escaneadas")}</button>` : ""}
          ${d.binarioDescartado ? `<span class="muted small" data-tip="O PDF original foi descartado; o texto extraído foi mantido." data-tip-pos="cima-dir">${icone("file-text")} PDF descartado</span>` : ""}
          ${nMarc ? `<button type="button" class="doc-chip-grifos" data-action="doc-grifos" data-id="${d.id}" data-tip="Ver só o que você grifou e anotou neste material." data-tip-pos="cima-dir">${icone("highlighter")} ${nGrifos && nNotas ? plural(nMarc, "marcação", "marcações") : nGrifos ? plural(nGrifos, "grifo", "grifos") : plural(nNotas, "nota", "notas")}</button>` : ""}
          ${(d.paginas || []).length || naNuvem ? `<button type="button" class="lnk doc-ler" data-action="ler-anotar" data-id="${d.id}" data-tip="Ler página a página, em texto ou no PDF, grifando e anotando." data-tip-pos="cima-dir">${icone("book-open")} Ler</button>` : ""}
          ${
            // No aparelho leve o material chega SEM texto — e a condição por texto escondia o
            // menu inteiro, deixando o usuário sem caminho para gerar a partir de um material
            // que ele tem. O conteúdo desce sozinho quando ele escolhe uma das opções.
            (d.texto || "").trim() || naNuvem
              ? `<details class="doc-mais doc-gerar-menu" data-adiado="${adiar(popGerar)}">
                   <summary class="lnk" data-tip-pos="cima-dir" data-tip="Criar resumo, questões, flashcards ou mapa mental a partir deste material (ou dele com outros).">${icone("sparkles")} Gerar ${icone("chevron-down")}</summary>
                 </details>`
              : ""
          }
          <details class="doc-mais" data-adiado="${adiar(popMais)}">
            <summary class="lnk" data-tip-pos="cima-dir" data-tip="Mais ações para este material." aria-label="Mais ações: ${esc(d.titulo)}">${icone("ellipsis")}</summary>
          </details>
        </div>
      </div>
      ${trecho ? `<div class="doc-snippet">${realcar(esc(trecho), busca.trim())}</div>` : ""}
      ${topicosDocAberto === d.id ? topicosEditorHTML(store, st, d) : ""}
      ${detectDoc === d.id ? detectPainelHTML() : ""}
      ${
        aberto
            ? `${ocrAlertaHTML(store, d)}
               ${ocrAberto.has(d.id) ? ocrManualHTML(store, d) : ""}
               ${
                 d.estrutura && d.estrutura.blocos && d.estrutura.blocos.length
                   ? estruturaEditando.has(d.id)
                     ? `${estruturaResumoHTML(d.estrutura, store, d.id)}
                        <button class="btn btn-ghost btn-sm u-mt-8" data-action="estr-edit-toggle" data-id="${d.id}">${icone("check")} concluir revisão do sumário</button>`
                     : textoBrutoAberto.has(d.id)
                       ? `<div class="doc-corpo"><div class="muted small u-mb-8">${icone("file-text")} Texto extraído do arquivo, completo: é o que alimenta a <b>busca</b> e a <b>IA</b> (não precisa estar bonito). <button class="lnk" data-action="menu-texto-corrido" data-id="${d.id}">voltar ao sumário</button></div>${esc(d.texto) || "<i>vazio</i>"}</div>`
                       : sumarioNavegavelHTML(d, store)
                   : `<div class="doc-corpo">
                        <div class="muted small u-mb-8">${icone("file-text")} Texto extraído do material: é o que alimenta a <b>busca</b> e a <b>IA</b> (não precisa estar bonito).</div>
                        ${esc(d.texto) || "<i>vazio</i>"}
                      </div>`
               }
               ${topico ? `<button class="btn btn-ghost btn-sm" data-action="ir-pratica" data-top="${topico.id}">Praticar este tópico →</button>` : ""}`
            : ""
      }
    </div>`;
}

// Editor dos tópicos que um material COBRE (Fase 1: muitos‑para‑muitos). Uma aula pode
// cobrir vários assuntos — marque todos. Aplica na hora (sem botão de salvar).
// O "Sugerir com IA" dispara a detecção existente (detectar-topicos) — o painel de
// sugestões abre logo abaixo e o usuário confirma o que vincular.
function topicosEditorHTML(store, st, d) {
  const sel = new Set(d.topicoIds && d.topicoIds.length ? d.topicoIds : d.topicoId ? [d.topicoId] : []);
  const maxPag = (d.paginas || []).length || 9999;
  // Disciplina = <details> recolhido, e só abre sozinha a que já tem tópico marcado. Listar os
  // 400 tópicos do edital de uma vez era o mesmo paredão que o cartão do material já resolveu.
  const grupos = st.disciplinas
    .map((disc) => {
      const tops = st.topicos.filter((t) => t.disciplinaId === disc.id);
      if (!tops.length) return "";
      const marcados = tops.filter((t) => sel.has(t.id)).length;
      return `<details class="ft-grupo" ${marcados ? "open" : ""}><summary class="ft-disc-h"><b>${esc(disc.nome)}</b>${marcados ? ` <span class="muted small">(${marcados} marcado${marcados > 1 ? "s" : ""})</span>` : ""}</summary>
        ${tops
          .map((t) => {
            const checked = sel.has(t.id);
            const pg = d.topicoPaginas && d.topicoPaginas[t.id];
            // Fase 6: quando o tópico está marcado, dá para dizer QUAIS páginas o cobrem.
            const pagInputs = checked
              ? ` <span class="doc-pag-wrap muted small">págs <input type="number" class="doc-pag" data-doc="${d.id}" data-topico="${t.id}" data-end="ini" min="1" max="${maxPag}" value="${pg ? pg[0] : ""}" /> a <input type="number" class="doc-pag" data-doc="${d.id}" data-topico="${t.id}" data-end="fim" min="1" max="${maxPag}" value="${pg ? pg[1] : ""}" /> <span class="muted">(vazio = tudo)</span></span>`
              : "";
            return `<label class="ft-top"><input type="checkbox" class="doc-top-chk" data-doc="${d.id}" value="${t.id}" ${checked ? "checked" : ""} /> ${esc(t.nome)}${pagInputs}</label>`;
          })
          .join("")}
      </details>`;
    })
    .join("");
  const sugerirIA = (d.texto || "").trim() && store.iaDisponivel()
    ? `<button class="btn btn-ia btn-sm" data-action="detectar-topicos" data-id="${d.id}" data-tip="A IA lê o material e sugere quais tópicos do edital ele aborda (você confere e confirma).">${icone("sparkles")} Sugerir com IA</button>`
    : "";
  return `<div class="card doc-top-editor">
    <div class="muted small u-mb-8">${icone("files")} <b>Tópicos que este material cobre</b>: marque todos (uma aula pode cobrir vários). Em cada um, opcionalmente diga <b>quais páginas</b> o cobrem (deixe vazio = a aula inteira). Salva automaticamente.</div>
    ${grupos || `<p class="muted small u-m-0">Nenhum tópico cadastrado. Adicione no Edital.</p>`}
    <div class="form-acoes">${sugerirIA}<button class="btn btn-ghost btn-sm" data-action="editar-topicos" data-id="${d.id}">Fechar</button></div>
  </div>`;
}

// Painel "detectar tópicos" (precisão por página, dir.2): tópicos do edital abordados → revisão.
function detectPainelHTML() {
  if (detectando) return `<div class="card detect-painel"><p class="muted small u-m-0">${icone("search")} A IA está lendo o material e detectando os tópicos…</p></div>`;
  const res = detectResultado || [];
  return `<div class="card detect-painel">
    <h3 class="u-mb-4">${icone("sparkles")} Tópicos do edital sugeridos pela IA</h3>
    ${
      res.length
        ? `<p class="muted small u-m-0 u-mb-8">A IA identificou estes tópicos do edital. Marque os que quer colocar na <b>curva de revisão</b> (você confirma):</p>
           <ul class="detect-lista">
             ${res
               .map(
                 (x, i) => `<li class="detect-item">
                   <input type="checkbox" class="detect-cb" data-i="${i}" checked />
                   <span class="detect-nome">${esc(x.topico.nome)}</span>
                   ${x.paginas.length ? `<span class="muted small">págs. ${x.paginas.join(", ")}</span>` : ""}
                 </li>`
               )
               .join("")}
           </ul>
           <div class="form-acoes">
             <button class="btn btn-ghost btn-sm" data-action="detect-fechar">Fechar</button>
             <button class="btn btn-ghost btn-sm" data-action="detect-vincular" data-tip="Vincula os tópicos marcados a este material (ele passa a cobrir todos).">${icone("link")} Vincular ao material</button>
             <button class="btn btn-primary btn-sm" data-action="detect-agendar">Agendar revisão dos selecionados</button>
           </div>`
        : `<p class="muted small u-m-0">Nenhum tópico do edital foi detectado neste material. <button class="lnk" data-action="detect-fechar">Fechar</button></p>`
    }
  </div>`;
}

// ALERTA de OCR: só aparece quando SOBRAM páginas escaneadas/sem texto (a extração já é automática).
function ocrAlertaHTML(store, d) {
  if (d.binarioDescartado || !Array.isArray(d.paginas)) return "";
  const iaOn = store.iaDisponivel();
  const pend = d.paginas.filter((p) => p.vazia && !p.ocr);
  if (!pend.length) return "";
  const lista = pend.map((p) => p.n).join(", ");
  return `<div class="ocr-painel ocr-alerta">
    <div class="ocr-linha">
      <span>${icone("hourglass")} <b>${pend.length}</b> ${pend.length === 1 ? "página escaneada" : "páginas escaneadas"}/sem texto (pág. ${lista})</span>
      ${
        iaOn
          ? `<button class="btn btn-primary btn-sm" data-action="ocr-doc" data-id="${d.id}">${icone("sparkles")} Ler páginas escaneadas (${pend.length})</button>`
          : `<span class="muted small">Conecte o Gemini em Configurações para processar (fica pendente até lá).</span>`
      }
    </div>
  </div>`;
}

// Ferramenta MANUAL de Visão por página — aberta sob demanda pelo menu "···" (Reprocessar página).
function ocrManualHTML(store, d) {
  const iaOn = store.iaDisponivel();
  if (d.binarioDescartado) {
    return `<div class="ocr-painel"><p class="muted small u-m-0">${icone("search")} Visualizador e Visão por página indisponíveis: o PDF original foi descartado. O texto extraído foi mantido.</p></div>`;
  }
  if (!Array.isArray(d.paginas)) {
    if (!store.temPdfDoc(d)) return "";
    return `<div class="ocr-painel">
      <div class="ocr-titulo">${icone("search")} Reconhecimento de imagem (Visão)</div>
      <p class="muted small">Prepare as páginas para reprocessar com Visão as que têm tabela/organograma ou estão escaneadas.</p>
      <button class="btn btn-ghost btn-sm" data-action="detectar-paginas" data-id="${d.id}">Analisar páginas (Visão)</button>
    </div>`;
  }
  const feitas = d.paginas.filter((p) => p.ocr).length;
  const feitasLinha = feitas ? `<div class="ocr-linha"><span>${icone("check")} ${plural(feitas, "página transcrita", "páginas transcritas")} por Visão ${seloBadge("amarelo")}.</span></div>` : "";
  return `<div class="ocr-painel">
    <div class="ocr-titulo">${icone("search")} Reprocessar uma página com a Visão</div>
    <div class="ocr-linha">
      <span>O texto de uma página saiu fora de ordem (tabela/organograma)? Reprocesse <b>uma</b> página:</span>
      ${
        iaOn
          ? `<select class="ocr-pag-sel" data-id="${d.id}" aria-label="Página para Visão">
               ${d.paginas.map((p) => `<option value="${p.n}">página ${p.n}${p.temImagem ? " figura" : ""}${p.ocr ? " (Visão)" : ""}</option>`).join("")}
             </select>
             <button class="btn btn-ghost btn-sm" data-action="ocr-pagina-sel" data-id="${d.id}" data-tip-pos="cima-dir" data-tip="Substitui o texto da página escolhida pela transcrição da Visão (tabelas em Markdown, organogramas descritos).">${icone("search")} Visão nesta página</button>`
          : `<span class="muted small">Conecte o Gemini em Configurações para usar a Visão.</span>`
      }
    </div>
    <div class="ocr-linha muted small">${icone("image")} marca páginas com figura/tabela grande. Logos de cabeçalho são ignorados de propósito.</div>
    ${feitasLinha}
  </div>`;
}

function nomeTopico(st, t) {
  const d = st.disciplinas.find((x) => x.id === t.disciplinaId);
  return `${d ? d.nome + " · " : ""}${t.nome}`;
}

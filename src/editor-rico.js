// EDITOR RICO das notas e resumos (01/12/2026) — um só, usado na página do Caderno e na janela
// de edição. Inspirado nos editores de blocos (Notion e afins), sem dependência externa:
//  - barra: tipo do bloco (texto, títulos 1–3), negrito, itálico, sublinhado, tachado,
//    marca-texto e cor do texto, listas (tópicos, numerada, TAREFAS), citação, destaque,
//    divisória, bloco recolhível, tabela, código, link, recuo, desfazer/refazer, limpar;
//  - menu «/» no começo de um bloco (filtra enquanto digita; Enter aplica);
//  - atalhos de digitação: «# », «## », «### », «- », «* », «1. », «[] », «> », «! », «---»;
//  - Ctrl+B/I/U (nativos), Ctrl+K (link), Tab/Shift+Tab (recuo);
//  - lista de tarefas: clicar no quadradinho marca/desmarca.
// As CORES viram CLASSES (rt-mk-*/rt-tx-*): o sanitizador apaga `style` e `<font>` — por isso o
// marca-texto e a cor do texto sumiam ao salvar (defeito antigo, achado em 01/12/2026).
import { icone } from "./icones.js";
import { esc } from "./util.js";

export const CORES_MARCA = [["amarelo", "#fff3a0"], ["verde", "#bbf7d0"], ["azul", "#bfdbfe"], ["rosa", "#fbcfe8"]];
export const CORES_TEXTO = [["vermelho", "#ef4444"], ["azul", "#3b82f6"], ["verde", "#16a34a"], ["roxo", "#a855f7"]];

// Blocos (menu «/» e seletor da barra). `chave` = palavras para o filtro do menu.
export const BLOCOS = [
  { id: "p", rot: "Texto", ico: "pilcrow", chave: "texto paragrafo normal" },
  { id: "h1", rot: "Título 1", ico: "heading-1", chave: "titulo 1 h1 grande" },
  { id: "h2", rot: "Título 2", ico: "heading-2", chave: "titulo 2 h2 medio" },
  { id: "h3", rot: "Título 3", ico: "heading-3", chave: "titulo 3 h3 pequeno secao" },
  { id: "ul", rot: "Lista com tópicos", ico: "list", chave: "lista topicos marcadores bullet" },
  { id: "ol", rot: "Lista numerada", ico: "list-ordered", chave: "lista numerada numeros" },
  { id: "check", rot: "Lista de tarefas", ico: "list-todo", chave: "tarefas checklist todo caixa marcar" },
  { id: "quote", rot: "Citação", ico: "quote", chave: "citacao quote lei artigo" },
  { id: "callout", rot: "Destaque", ico: "message-square-quote", chave: "destaque callout aviso atencao importante caixa" },
  { id: "toggle", rot: "Bloco recolhível", ico: "list-collapse", chave: "recolhivel toggle sanfona esconder resposta" },
  { id: "hr", rot: "Divisória", ico: "separator-horizontal", chave: "divisoria linha separador" },
  { id: "table", rot: "Tabela", ico: "table", chave: "tabela quadro comparativo" },
  { id: "code", rot: "Bloco de código", ico: "code", chave: "codigo code monoespacado" },
];

const btn = (cmd, ico, dica, extra = "") => `<button type="button" class="rt-btn" data-rt="${cmd}" ${extra} data-tip="${esc(dica)}" aria-label="${esc(dica)}">${icone(ico)}</button>`;

export function toolbarHTML({ arquivo = false } = {}) {
  return `<div class="rt-toolbar" role="toolbar" aria-label="Formatação">
    <select class="rt-bloco" data-rt-bloco aria-label="Tipo do bloco">
      ${BLOCOS.filter((b) => ["p", "h1", "h2", "h3", "quote", "code"].includes(b.id)).map((b) => `<option value="${b.id}">${b.rot}</option>`).join("")}
    </select>
    <span class="rt-sep"></span>
    ${btn("bold", "bold", "Negrito (Ctrl+B)")}${btn("italic", "italic", "Itálico (Ctrl+I)")}${btn("underline", "underline", "Sublinhado (Ctrl+U)")}${btn("strikeThrough", "strikethrough", "Tachado")}
    <span class="rt-sep"></span>
    <span class="rt-grupo" aria-label="Marca-texto">${icone("highlighter")}
      ${CORES_MARCA.map(([n, c]) => `<button type="button" class="rt-swatch" data-rt="marca" data-val="${n}" data-tip="Marca-texto ${n}" aria-label="Marca-texto ${n}" style="background:${c}"></button>`).join("")}
    </span>
    <span class="rt-grupo" aria-label="Cor do texto">${icone("baseline")}
      ${CORES_TEXTO.map(([n, c]) => `<button type="button" class="rt-swatch" data-rt="cor" data-val="${n}" data-tip="Texto ${n}" aria-label="Texto ${n}" style="background:${c}"></button>`).join("")}
    </span>
    <span class="rt-sep"></span>
    ${btn("ul", "list", "Lista com tópicos  ( - )")}${btn("ol", "list-ordered", "Lista numerada  ( 1. )")}${btn("check", "list-todo", "Lista de tarefas  ( [] )")}
    ${btn("callout", "message-square-quote", "Destaque  ( ! )")}${btn("toggle", "list-collapse", "Bloco recolhível")}${btn("hr", "separator-horizontal", "Divisória  ( --- )")}${btn("table", "table", "Tabela")}
    ${btn("link", "link", "Link (Ctrl+K)")}
    <span class="rt-sep"></span>
    ${btn("al-esq", "align-left", "Alinhar à esquerda")}${btn("al-centro", "align-center", "Centralizar")}${btn("al-direita", "align-right", "Alinhar à direita")}${btn("al-just", "align-justify", "Justificar")}
    ${btn("recuo1", "pilcrow-right", "Recuo da primeira linha (liga/desliga)")}
    ${btn("outdent", "indent-decrease", "Menos recuo do parágrafo (Shift+Tab)")}${btn("indent", "indent-increase", "Mais recuo do parágrafo (Tab)")}
    ${btn("undo", "undo-2", "Desfazer (Ctrl+Z)")}${btn("redo", "redo-2", "Refazer (Ctrl+Y)")}${btn("removeFormat", "eraser", "Limpar formatação")}
    ${arquivo ? `<span class="spacer"></span><label class="btn btn-ghost btn-sm btn-file" data-tip="Importar texto de um PDF ou arquivo .txt para o editor.">${icone("paperclip")} Importar de arquivo<input data-rt-arquivo type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" hidden /></label>` : ""}
    <span class="rt-dica muted small">Digite <kbd>/</kbd> para inserir blocos</span>
  </div>`;
}

// ---------------------------------------------------------------- utilidades de seleção
function blocoAtual(ed) {
  const sel = getSelection();
  if (!sel.rangeCount) return null;
  let n = sel.anchorNode;
  if (n && n.nodeType === 3) n = n.parentNode;
  while (n && n !== ed && !/^(P|H1|H2|H3|H4|LI|BLOCKQUOTE|PRE|DIV|SUMMARY|TD|TH)$/.test(n.tagName)) n = n.parentNode;
  return n && n !== ed ? n : null;
}
function textoAteCursor(bloco) {
  const sel = getSelection();
  if (!sel.rangeCount || !bloco) return "";
  const r = sel.getRangeAt(0).cloneRange();
  r.selectNodeContents(bloco);
  r.setEnd(sel.anchorNode, sel.anchorOffset);
  return r.toString();
}
// Apaga os `n` caracteres antes do cursor (o «/título» ou o «## » digitados).
function apagarAntes(n) { for (let i = 0; i < n; i++) document.execCommand("delete", false, null); }

// ---------------------------------------------------------------- aplicar blocos
export function aplicarBloco(ed, id) {
  ed.focus();
  document.execCommand("styleWithCSS", false, false);
  switch (id) {
    case "p": case "h1": case "h2": case "h3": document.execCommand("formatBlock", false, id); break;
    case "quote": document.execCommand("formatBlock", false, "blockquote"); limparClasse(ed, "blockquote", "rt-callout", false); break;
    case "code": document.execCommand("formatBlock", false, "pre"); break;
    case "ul": case "ol": case "check": {
      const b = blocoAtual(ed);
      const lista = b && b.closest("ul, ol");
      // Já numa lista: troca o tipo dela. Num parágrafo: cria uma lista NOVA no lugar dele —
      // o comando do navegador fundia com a lista vizinha (tarefas viravam tópicos e vice-versa).
      if (lista && ed.contains(lista)) trocarTipoLista(lista, id);
      else criarLista(ed, b, id);
      break;
    }
    case "callout": document.execCommand("formatBlock", false, "blockquote"); limparClasse(ed, "blockquote", "rt-callout", true); break;
    case "hr": document.execCommand("insertHTML", false, "<hr><p><br></p>"); break;
    case "toggle": document.execCommand("insertHTML", false, `<details class="rt-toggle" open><summary>Título do bloco</summary><p>Conteúdo (fica escondido ao recolher)</p></details><p><br></p>`); break;
    case "table": document.execCommand("insertHTML", false, `<table class="rt-tabela"><tbody><tr><th>Coluna 1</th><th>Coluna 2</th></tr><tr><td><br></td><td><br></td></tr><tr><td><br></td><td><br></td></tr></tbody></table><p><br></p>`); break;
    default: break;
  }
}
function criarLista(ed, bloco, id) {
  const lista = document.createElement(id === "ol" ? "ol" : "ul");
  if (id === "check") lista.className = "rt-check";
  const li = document.createElement("li");
  if (bloco && bloco !== ed && /^(P|DIV|H1|H2|H3)$/.test(bloco.tagName)) {
    li.append(...bloco.childNodes);
    if (!li.textContent.length && !li.querySelector("br")) li.appendChild(document.createElement("br"));
    bloco.replaceWith(lista);
  } else {
    li.appendChild(document.createElement("br"));
    const sel = getSelection();
    if (sel.rangeCount) { const r = sel.getRangeAt(0); r.collapse(false); r.insertNode(lista); } else ed.appendChild(lista);
  }
  lista.appendChild(li);
  const r = document.createRange();
  r.selectNodeContents(li); r.collapse(false);
  const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
}
function trocarTipoLista(lista, id) {
  const tag = id === "ol" ? "OL" : "UL";
  let alvo = lista;
  if (lista.tagName !== tag) { alvo = document.createElement(tag.toLowerCase()); alvo.append(...lista.childNodes); lista.replaceWith(alvo); }
  alvo.classList.toggle("rt-check", id === "check");
  if (!alvo.className) alvo.removeAttribute("class");
}
// O Chrome cria a lista DENTRO do parágrafo (<p><ul>…</ul></p>, HTML inválido): tira o invólucro.
function desembrulharLista() {
  const sel = getSelection();
  let n = sel.anchorNode;
  if (n && n.nodeType === 3) n = n.parentNode;
  const lista = n && n.closest && n.closest("ul, ol");
  const pai = lista && lista.parentElement;
  if (!pai || !/^(P|DIV)$/.test(pai.tagName) || pai.hasAttribute("contenteditable")) return;
  if ([...pai.childNodes].some((c) => c !== lista && (c.nodeType !== 3 || c.textContent.trim()))) return;
  const off = sel.anchorOffset, no = sel.anchorNode;
  pai.replaceWith(lista);
  try { sel.collapse(no, off); } catch (_) { /* seleção some: o usuário clica de novo */ }
}
function marcarLista(check) {
  const sel = getSelection();
  let n = sel.anchorNode;
  if (n && n.nodeType === 3) n = n.parentNode;
  const ul = n && n.closest && n.closest("ul");
  if (ul) ul.classList.toggle("rt-check", check);
}
function limparClasse(ed, tag, cls, por) {
  const b = blocoAtual(ed);
  const el = b && (b.tagName.toLowerCase() === tag ? b : b.closest(tag));
  if (el) el.classList.toggle(cls, por);
}

// ---------------------------------------------------------------- cores → classes
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function corMaisProxima(css, tabela) {
  const m = String(css || "").match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/) || String(css || "").match(/#([0-9a-f]{6})/i);
  if (!m) return null;
  const rgb = m.length === 4 ? [+m[1], +m[2], +m[3]] : hexRgb("#" + m[1]);
  let melhor = null, dist = Infinity;
  for (const [nome, hex] of tabela) {
    const c = hexRgb(hex);
    const d = (c[0] - rgb[0]) ** 2 + (c[1] - rgb[1]) ** 2 + (c[2] - rgb[2]) ** 2;
    if (d < dist) { dist = d; melhor = nome; }
  }
  return dist < 9000 ? melhor : null;
}
// Converte o que o navegador produz (span style / font color) nas classes que sobrevivem.
export function normalizarCores(raiz) {
  raiz.querySelectorAll("[style]").forEach((el) => {
    const bg = el.style.backgroundColor;
    const fg = el.style.color;
    const mk = bg && corMaisProxima(bg, CORES_MARCA);
    const tx = fg && corMaisProxima(fg, CORES_TEXTO);
    if (mk || tx) {
      let alvo = el;
      if (mk) { const m = document.createElement("mark"); m.className = "rt-mk-" + mk; m.append(...el.childNodes); el.replaceWith(m); alvo = m; }
      if (tx) { const s = document.createElement("span"); s.className = "rt-tx-" + tx; s.append(...alvo.childNodes); alvo.append(s); }
    }
  });
  raiz.querySelectorAll("font[color]").forEach((f) => {
    const tx = corMaisProxima(f.getAttribute("color"), CORES_TEXTO);
    const s = document.createElement("span");
    if (tx) s.className = "rt-tx-" + tx;
    s.append(...f.childNodes);
    f.replaceWith(s);
  });
}
// HTML pronto para salvar (antes do sanitize).
export function htmlDoEditor(ed) {
  const c = ed.cloneNode(true);
  normalizarCores(c);
  c.querySelectorAll(".rt-slash").forEach((x) => x.remove());
  return c.innerHTML;
}

// ---------------------------------------------------------------- menu «/»
function abrirMenuSlash(ed, aoMudar, antes) {
  fecharMenuSlash();
  const sel = getSelection();
  if (!sel.rangeCount) return;
  const rect = sel.getRangeAt(0).getBoundingClientRect();
  const menu = document.createElement("div");
  menu.className = "rt-slash-menu";
  menu.setAttribute("role", "listbox");
  menu.setAttribute("aria-label", "Inserir bloco");
  document.body.appendChild(menu);
  let filtro = "", idx = 0;
  const visiveis = () => BLOCOS.filter((b) => !filtro || (b.rot + " " + b.chave).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(filtro));
  const desenhar = () => {
    const l = visiveis();
    if (idx >= l.length) idx = Math.max(0, l.length - 1);
    menu.innerHTML = l.length
      ? l.map((b, i) => `<button type="button" class="rt-slash-item${i === idx ? " on" : ""}" role="option" aria-selected="${i === idx}" data-bloco="${b.id}">${icone(b.ico)}<span>${esc(b.rot)}</span></button>`).join("")
      : `<div class="rt-slash-vazio muted small">Nenhum bloco com «${esc(filtro)}»</div>`;
  };
  const top = Math.min(rect.bottom + 6, innerHeight - 320);
  menu.style.left = Math.max(8, Math.min(rect.left, innerWidth - 260)) + "px";
  menu.style.top = Math.max(8, top) + "px";
  desenhar();
  const aplicar = (id) => { antes && antes(); apagarAntes(filtro.length + 1); aplicarBloco(ed, id); fecharMenuSlash(); aoMudar && aoMudar(); };
  menu.addEventListener("mousedown", (e) => { const b = e.target.closest("[data-bloco]"); if (b) { e.preventDefault(); aplicar(b.dataset.bloco); } });
  estadoSlash = {
    tecla(e) {
      const l = visiveis();
      if (e.key === "ArrowDown") { e.preventDefault(); idx = (idx + 1) % Math.max(1, l.length); desenhar(); return true; }
      if (e.key === "ArrowUp") { e.preventDefault(); idx = (idx - 1 + l.length) % Math.max(1, l.length); desenhar(); return true; }
      if (e.key === "Enter" || e.key === "Tab") { if (l[idx]) { e.preventDefault(); aplicar(l[idx].id); return true; } fecharMenuSlash(); return false; }
      if (e.key === "Escape") { e.preventDefault(); fecharMenuSlash(); return true; }
      return false;
    },
    texto() {
      const b = blocoAtual(ed);
      const t = textoAteCursor(b);
      const i = t.lastIndexOf("/");
      if (i < 0) return fecharMenuSlash();
      filtro = t.slice(i + 1).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
      if (filtro.length > 20 || /\s{2}/.test(filtro)) return fecharMenuSlash();
      idx = 0; desenhar();
    },
  };
}
let estadoSlash = null;
function fecharMenuSlash() {
  document.querySelectorAll(".rt-slash-menu").forEach((m) => m.remove());
  estadoSlash = null;
}

// ---------------------------------------------------------------- atalhos de digitação
const ATALHOS = [
  [/^###$/, "h3"], [/^##$/, "h2"], [/^#$/, "h1"], [/^[-*]$/, "ul"], [/^1[.)]$/, "ol"],
  [/^\[\s?\]$/, "check"], [/^>$/, "quote"], [/^!$/, "callout"],
];

// ---------------------------------------------------------------- parágrafo
// Blocos tocados pela seleção (os mais internos). Texto solto direto no editor vira <p> antes.
function blocosDaSelecao(ed) {
  const sel = getSelection();
  if (!sel.rangeCount) return [];
  if (!blocoAtual(ed)) document.execCommand("formatBlock", false, "p");
  const r = sel.getRangeAt(0);
  const todos = [...ed.querySelectorAll("p, h1, h2, h3, li, blockquote, pre, summary")].filter((b) => r.intersectsNode(b));
  const internos = todos.filter((b) => !todos.some((o) => o !== b && b.contains(o) && o.tagName !== "LI"));
  return internos.length ? internos : [blocoAtual(ed)].filter(Boolean);
}
const ALINHAMENTOS = { "al-esq": null, "al-centro": "rt-al-centro", "al-direita": "rt-al-direita", "al-just": "rt-al-just" };
function alinhar(ed, cmd) {
  for (const b of blocosDaSelecao(ed)) {
    b.classList.remove("rt-al-centro", "rt-al-direita", "rt-al-just");
    if (ALINHAMENTOS[cmd]) b.classList.add(ALINHAMENTOS[cmd]);
    if (!b.className) b.removeAttribute("class");
  }
}
function recuoPrimeiraLinha(ed) {
  const bs = blocosDaSelecao(ed).filter((b) => b.tagName !== "LI");
  const ligar = !bs.every((b) => b.classList.contains("rt-recuo1"));
  for (const b of bs) { b.classList.toggle("rt-recuo1", ligar); if (!b.className) b.removeAttribute("class"); }
}
// Recuo do parágrafo inteiro: em lista, o recuo nativo (sublista); fora dela, níveis rt-ind-1..4.
// (O recuo nativo fora de lista vira <blockquote style="margin…">; sem o style, que o
// sanitizador apaga, o parágrafo virava CITAÇÃO depois de salvar.)
function recuarParagrafo(ed, delta) {
  const b = blocoAtual(ed);
  if (b && b.closest("li")) { document.execCommand(delta > 0 ? "indent" : "outdent", false, null); return; }
  for (const x of blocosDaSelecao(ed)) {
    const atual = Number((x.className.match(/rt-ind-(\d)/) || [0, 0])[1]);
    const novo = Math.max(0, Math.min(4, atual + delta));
    x.classList.remove("rt-ind-1", "rt-ind-2", "rt-ind-3", "rt-ind-4");
    if (novo) x.classList.add("rt-ind-" + novo);
    if (!x.className) x.removeAttribute("class");
  }
}

// ---------------------------------------------------------------- histórico (desfazer/refazer)
// Próprio, e não o do navegador: as operações do editor (lista de tarefas, atalhos, recuo,
// alinhamento) mexem no HTML direto e ficavam FORA do Ctrl+Z nativo. Cada passo guarda o HTML
// e a posição do cursor; a digitação é agrupada por pausa (como nos editores de texto).
function posicaoCursor(ed) {
  const sel = getSelection();
  if (!sel.rangeCount || !ed.contains(sel.anchorNode)) return null;
  const r = document.createRange();
  r.selectNodeContents(ed);
  r.setEnd(sel.anchorNode, sel.anchorOffset);
  return r.toString().length;
}
function porCursor(ed, pos) {
  if (pos == null) return;
  const w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
  let n, resto = pos, ultimo = null;
  while ((n = w.nextNode())) {
    ultimo = n;
    if (resto <= n.length) { const s = getSelection(); s.collapse(n, resto); return; }
    resto -= n.length;
  }
  const s = getSelection();
  if (ultimo) s.collapse(ultimo, ultimo.length); else s.collapse(ed, ed.childNodes.length);
}
function criarHistorico(ed, aoRestaurar) {
  const pilha = [{ html: ed.innerHTML, pos: null }];
  let i = 0, tm = null;
  const gravar = () => {
    clearTimeout(tm); tm = null;
    const html = ed.innerHTML;
    if (html === pilha[i].html) { pilha[i].pos = posicaoCursor(ed); return; }
    pilha.splice(i + 1);
    pilha.push({ html, pos: posicaoCursor(ed) });
    if (pilha.length > 300) pilha.shift();
    i = pilha.length - 1;
  };
  const restaurar = () => { ed.innerHTML = pilha[i].html; ed.focus(); porCursor(ed, pilha[i].pos); aoRestaurar(); };
  return {
    digitou() { clearTimeout(tm); tm = setTimeout(gravar, 500); },
    marco: gravar, // antes e depois de uma operação estrutural
    desfazer() { gravar(); if (i > 0) { i--; restaurar(); } },
    refazer() { gravar(); if (i < pilha.length - 1) { i++; restaurar(); } },
  };
}

// ---------------------------------------------------------------- ligar
export function ligarEditor(ed, barra, { aoMudar } = {}) {
  // Enter cria <p> (o padrão do navegador é <div>, que embrulhava listas e quebrava os atalhos).
  ed.addEventListener("focus", () => { try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch (_) { /* navegador antigo */ } });
  const mudou = () => { atualizarSeletorBloco(); aoMudar && aoMudar(); };
  const hist = criarHistorico(ed, () => mudou());
  // Operação estrutural: estado de antes no histórico, operação, estado de depois.
  const op = (fn) => { hist.marco(); fn(); hist.marco(); mudou(); };
  const sel = barra && barra.querySelector("[data-rt-bloco]");
  function atualizarSeletorBloco() {
    if (!sel) return;
    const b = blocoAtual(ed);
    const t = b ? b.tagName.toLowerCase() : "p";
    sel.value = t === "blockquote" ? "quote" : t === "pre" ? "code" : ["h1", "h2", "h3"].includes(t) ? t : "p";
  }
  if (barra) {
    barra.querySelectorAll("[data-rt]").forEach((b) => b.addEventListener("mousedown", (ev) => {
      ev.preventDefault();
      ed.focus();
      const cmd = b.dataset.rt;
      const val = b.dataset.val;
      if (cmd === "undo") return hist.desfazer();
      if (cmd === "redo") return hist.refazer();
      op(() => {
        document.execCommand("styleWithCSS", false, false);
        if (cmd === "marca") document.execCommand("hiliteColor", false, (CORES_MARCA.find((c) => c[0] === val) || [])[1]);
        else if (cmd === "cor") document.execCommand("foreColor", false, (CORES_TEXTO.find((c) => c[0] === val) || [])[1]);
        else if (cmd === "link") pedirLink();
        else if (cmd in ALINHAMENTOS) alinhar(ed, cmd);
        else if (cmd === "recuo1") recuoPrimeiraLinha(ed);
        else if (cmd === "indent" || cmd === "outdent") recuarParagrafo(ed, cmd === "indent" ? 1 : -1);
        else if (BLOCOS.some((x) => x.id === cmd)) aplicarBloco(ed, cmd);
        else document.execCommand(cmd, false, null);
      });
    }));
    sel && sel.addEventListener("change", () => op(() => aplicarBloco(ed, sel.value)));
  }
  function pedirLink() {
    const url = prompt("Endereço do link (https://…):", "https://");
    if (url && /^https?:\/\//i.test(url.trim())) {
      if (getSelection().isCollapsed) document.execCommand("insertHTML", false, `<a href="${esc(url.trim())}">${esc(url.trim())}</a>`);
      else document.execCommand("createLink", false, url.trim());
    }
  }
  ed.addEventListener("keydown", (e) => {
    if (estadoSlash && estadoSlash.tecla(e)) return;
    const mod = e.ctrlKey || e.metaKey;
    // Desfazer/refazer pelo histórico do editor (Ctrl+Z; Ctrl+Y ou Ctrl+Shift+Z).
    if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) hist.refazer(); else hist.desfazer(); return; }
    if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); hist.refazer(); return; }
    if (e.key === "Tab") { e.preventDefault(); op(() => recuarParagrafo(ed, e.shiftKey ? -1 : 1)); return; }
    if (mod && e.key.toLowerCase() === "k") { e.preventDefault(); op(pedirLink); return; }
    // Negrito/itálico/sublinhado pelo teclado também entram no histórico.
    if (mod && ["b", "i", "u"].includes(e.key.toLowerCase())) { e.preventDefault(); op(() => document.execCommand({ b: "bold", i: "italic", u: "underline" }[e.key.toLowerCase()], false, null)); return; }
    if (e.key === " ") {
      const b = blocoAtual(ed) || ed;
      const t = textoAteCursor(b);
      for (const [re, id] of ATALHOS) {
        if (re.test(t) && (b === ed || b.tagName === "P" || b.tagName === "DIV")) { e.preventDefault(); op(() => { apagarAntes(t.length); aplicarBloco(ed, id); }); return; }
      }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      const b = blocoAtual(ed);
      if (b && /^-{3,}$/.test((b.textContent || "").trim()) && b.tagName === "P") { e.preventDefault(); op(() => { b.textContent = ""; aplicarBloco(ed, "hr"); }); }
    }
  });
  ed.addEventListener("input", (e) => {
    if (e.data === "/") {
      const b = blocoAtual(ed) || ed;
      const t = textoAteCursor(b);
      if (/(^|\s)\/$/.test(t)) abrirMenuSlash(ed, () => { hist.marco(); mudou(); }, () => hist.marco());
    } else if (estadoSlash) estadoSlash.texto();
    if (e.inputType !== "historyUndo" && e.inputType !== "historyRedo") hist.digitou();
    mudou();
  });
  // Desfazer pelo menu do botão direito / menu Editar também usa o histórico do editor.
  ed.addEventListener("beforeinput", (e) => {
    if (e.inputType === "historyUndo") { e.preventDefault(); hist.desfazer(); }
    else if (e.inputType === "historyRedo") { e.preventDefault(); hist.refazer(); }
  });
  ed.addEventListener("blur", () => setTimeout(() => { if (!ed.contains(document.activeElement)) fecharMenuSlash(); }, 150));
  // Lista de tarefas: o quadradinho é o ::before do <li> (clique na margem esquerda).
  ed.addEventListener("mousedown", (e) => {
    const li = e.target.closest && e.target.closest("ul.rt-check > li");
    if (!li || e.target !== li) return;
    const r = li.getBoundingClientRect();
    if (e.clientX - r.left <= 26) { e.preventDefault(); op(() => li.classList.toggle("rt-ok")); }
  });
  ed.addEventListener("keyup", atualizarSeletorBloco);
  ed.addEventListener("mouseup", atualizarSeletorBloco);
}

// Marcar/desmarcar tarefa fora do editor (leitura): devolve o HTML novo ou null.
export function alternarTarefa(html, indice) {
  const tpl = document.createElement("template");
  tpl.innerHTML = html || "";
  const li = tpl.content.querySelectorAll("ul.rt-check > li")[indice];
  if (!li) return null;
  li.classList.toggle("rt-ok");
  const d = document.createElement("div");
  d.appendChild(tpl.content.cloneNode(true));
  return d.innerHTML;
}

// EDITOR RICO das notas e resumos (01/12/2026) — um só, usado na página do Caderno e na janela
// de edição. Inspirado nos editores de blocos (Notion e afins), sem dependência externa:
//  - barra: tipo do bloco (texto, títulos 1–3), negrito, itálico, sublinhado, tachado,
//    marca-texto e cor do texto, listas (tópicos, numerada, TAREFAS), citação, destaque,
//    divisória, bloco recolhível, tabela, código, link, recuo, desfazer/refazer, limpar;
//  - menu «/» no começo de um bloco (filtra enquanto digita; Enter aplica);
//  - atalhos de digitação: «# », «## », «### », «* », «1. », «[] », «> », «---»;
//    «- » NÃO é atalho (v0.27c): é o sinal de menos de quem escreve conta («- 3 + 5»). «! » também
//    não é atalho (colidia com exclamação normal); Destaque entra por «/destaque» ou pela barra.
//  - Ctrl+B/I/U (nativos), Ctrl+K (link), Tab/Shift+Tab (recuo);
//  - lista de tarefas: clicar no quadradinho marca/desmarca;
//  - EXPRESSÃO MATEMÁTICA (v0.27): expoente (x²), índice (x₂) e símbolos (− × ÷ √ π ≤ ≥…), pela
//    barra, pelo menu «/» ou por Ctrl + . e Ctrl + , ;
//  - Backspace logo depois de um atalho de digitação desfaz o atalho (volta ao texto digitado).
// As CORES viram CLASSES (rt-mk-*/rt-tx-*): o sanitizador apaga `style` e `<font>` — por isso o
// marca-texto e a cor do texto sumiam ao salvar (defeito antigo, achado em 01/12/2026).
import { icone } from "./icones.js";
import { esc } from "./util.js";
import { ommlParaHTML, mathmlParaHTML, normalizarLetrasMat, textoComFormulasParaHTML, formulasEmLinha, texValido, noMatHTML, semFormulasDesenhadas, formulasLongas, MAX_TEX } from "./colar-matematica.js";
import { RE_IMG_PAGINA, ehImagem, imagemParaPagina } from "./imagem-pagina.js";
import { matParaLeve, hidratarMat, carregarKatex, OPCOES_KATEX, avisarCompatibilidade, SELETOR_MAT } from "./matematica.js";
import { SELETOR_DOC, desenharChips, chipParaLeve, normalizarChips, docIdValido } from "./doc-link.js";
import { complementoDaSelecao, rotularComplementos, textoSimplesDaCopia, tirarRotulosCopiados } from "./complementos.js";

export const CORES_MARCA = [["amarelo", "#fff3a0"], ["verde", "#bbf7d0"], ["azul", "#bfdbfe"], ["rosa", "#fbcfe8"]];
// Frente 68 (A6, D-68e): cores da caixa de Destaque. «verde» é o padrão (sem classe; usa a cor do app);
// as outras viram a classe rt-callout-<nome>. O hex só pinta a amostra e a borda; o fundo é misturado
// com a superfície do tema no CSS, então o texto fica na cor normal do tema nos dois temas.
export const CORES_DESTAQUE = [["verde", ""], ["azul", "#3b82f6"], ["amarelo", "#d4a106"], ["laranja", "#ea7a1a"], ["vermelho", "#e5484d"], ["roxo", "#9b5de5"], ["cinza", "#8a94a3"]];
export const CORES_TEXTO = [["vermelho", "#ef4444"], ["azul", "#3b82f6"], ["verde", "#16a34a"], ["roxo", "#a855f7"]];

// v0.24 (K6): tamanho da letra do trecho (classes rt-fs-*, que o sanitizador preserva).
export const TAMANHOS = [["", "Letra normal"], ["p", "Pequena"], ["g", "Grande"], ["gg", "Muito grande"]];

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
  { id: "image", rot: "Imagem", ico: "image", chave: "imagem foto print figura esquema" },
  { id: "code", rot: "Bloco de código", ico: "code", chave: "codigo code monoespacado" },
  { id: "math", rot: "Expressão matemática", ico: "sigma", chave: "matematica conta formula expressao equacao simbolo expoente potencia indice raiz fracao menos sinal" },
];

// Símbolos do painel de expressão matemática (v0.27): contas, comparação, conjuntos e lógica
// (Raciocínio Lógico e Matemática de concurso). O «−» é o sinal de menos de verdade (U+2212).
// Etapa 3: modelos da aba «Fórmula». `sel`: o trecho selecionado depois de inserir (o primeiro espaço).
export const MODELOS_MAT = [
  { rot: "a/b", nome: "Fração", tex: "\\frac{a}{b}", sel: [6, 1] },
  { rot: "√x", nome: "Raiz quadrada", tex: "\\sqrt{x}", sel: [6, 1] },
  { rot: "ⁿ√x", nome: "Raiz de índice n", tex: "\\sqrt[n]{x}", sel: [6, 1] },
  { rot: "xⁿ", nome: "Potência", tex: "x^{n}", sel: [0, 1] },
  { rot: "xᵢ", nome: "Índice", tex: "x_{i}", sel: [0, 1] },
  { rot: "∑", nome: "Somatório", tex: "\\sum_{i=1}^{n} a_i", sel: [6, 3] },
  { rot: "∫", nome: "Integral", tex: "\\int_{a}^{b} f(x)\\,dx", sel: [6, 1] },
  { rot: "lim", nome: "Limite", tex: "\\lim_{x \\to 0} f(x)", sel: [6, 1] },
  { rot: "[ ]", nome: "Matriz 2 × 2", tex: "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}", sel: [16, 1] },
  { rot: "{", nome: "Sistema", tex: "\\begin{cases} x + y = 1 \\\\ x - y = 0 \\end{cases}", sel: [14, 9] },
];
export const SIMBOLOS_MAT = [
  ["−", "Menos"], ["+", "Mais"], ["×", "Vezes"], ["÷", "Dividido por"], ["±", "Mais ou menos"], ["·", "Ponto (multiplicação)"], ["=", "Igual"], ["≠", "Diferente"],
  ["≈", "Aproximadamente"], ["<", "Menor que"], [">", "Maior que"], ["≤", "Menor ou igual"], ["≥", "Maior ou igual"], ["√", "Raiz quadrada"], ["∛", "Raiz cúbica"], ["π", "Pi"],
  ["∞", "Infinito"], ["°", "Grau"], ["½", "Um meio"], ["⅓", "Um terço"], ["¼", "Um quarto"], ["¾", "Três quartos"], ["∑", "Somatório"], ["Δ", "Delta"],
  ["α", "Alfa"], ["β", "Beta"], ["θ", "Teta"], ["λ", "Lambda"], ["μ", "Mi"], ["σ", "Sigma"], ["→", "Se… então (condicional)"], ["↔", "Se e somente se"],
  ["¬", "Negação (não)"], ["∧", "E (conjunção)"], ["∨", "Ou (disjunção)"], ["⊻", "Ou exclusivo"], ["∈", "Pertence"], ["∉", "Não pertence"], ["⊂", "Está contido"], ["∪", "União"],
  ["∩", "Interseção"], ["∅", "Conjunto vazio"], ["∀", "Para todo"], ["∃", "Existe"], ["∴", "Portanto"], ["‰", "Por mil"],
];

const btn = (cmd, ico, dica, extra = "") => `<button type="button" class="rt-btn" data-rt="${cmd}" ${extra} data-tip="${esc(dica)}" aria-label="${esc(dica)}">${icone(ico)}</button>`;

export function toolbarHTML({ arquivo = false } = {}) {
  return `<div class="rt-toolbar" role="toolbar" aria-label="Formatação">
    <select class="rt-bloco" data-rt-bloco aria-label="Tipo do bloco">
      ${BLOCOS.filter((b) => ["p", "h1", "h2", "h3", "quote", "code", "toggle"].includes(b.id)).map((b) => `<option value="${b.id}">${b.rot}</option>`).join("")}
    </select>
    <select class="rt-bloco rt-tam" data-rt-tam aria-label="Tamanho da letra" data-tip="Tamanho da letra do trecho selecionado">
      ${TAMANHOS.map(([v, r]) => `<option value="${v}">${r}</option>`).join("")}
    </select>
    <span class="rt-sep"></span>
    ${btn("bold", "bold", "Negrito (Ctrl+B)")}${btn("italic", "italic", "Itálico (Ctrl+I)")}${btn("underline", "underline", "Sublinhado (Ctrl+U)")}${btn("strikeThrough", "strikethrough", "Tachado")}
    <span class="rt-sep"></span>
    <span class="rt-grupo" aria-label="Marca-texto">${icone("highlighter")}
      <button type="button" class="rt-swatch rt-swatch-nenhum" data-rt="marca" data-val="" data-tip="Sem grifo" aria-label="Sem grifo"></button>
      ${CORES_MARCA.map(([n, c]) => `<button type="button" class="rt-swatch" data-rt="marca" data-val="${n}" data-tip="Marca-texto ${n}" aria-label="Marca-texto ${n}" style="background:${c}"></button>`).join("")}
    </span>
    <span class="rt-grupo" aria-label="Cor do texto">${icone("palette")}
      <button type="button" class="rt-swatch rt-swatch-nenhum" data-rt="cor" data-val="" data-tip="Cor padrão do texto" aria-label="Cor padrão do texto"></button>
      ${CORES_TEXTO.map(([n, c]) => `<button type="button" class="rt-swatch" data-rt="cor" data-val="${n}" data-tip="Texto ${n}" aria-label="Texto ${n}" style="background:${c}"></button>`).join("")}
    </span>
    <span class="rt-sep"></span>
    ${btn("ul", "list", "Lista com tópicos  ( * )")}${btn("ol", "list-ordered", "Lista numerada  ( 1. )")}${btn("check", "list-todo", "Lista de tarefas  ( [] )")}
    ${btn("callout", "message-square-quote", "Destaque")}
    <span class="rt-grupo rt-ctx rt-ctx-destaque" data-rt-ctx="destaque" role="group" aria-label="Cor do destaque" hidden>
      ${CORES_DESTAQUE.map(([n, c]) => `<button type="button" class="rt-swatch" data-rt="destaque-cor" data-val="${n}" data-tip="Destaque ${n}" aria-label="Destaque ${n}" aria-pressed="false" style="background:${c || "var(--primary)"}"></button>`).join("")}
    </span>
    ${btn("toggle", "list-collapse", "Bloco recolhível")}${btn("hr", "separator-horizontal", "Divisória  ( --- )")}${btn("table", "table", "Tabela. Com o cursor numa célula, aparecem os botões de linha e coluna; Tab na última célula cria uma linha.")}
    <span class="rt-grupo rt-ctx rt-ctx-tabela" data-rt-ctx="tabela" role="group" aria-label="Linhas e colunas da tabela" hidden>
      ${btn("tab-linha-acima", "between-horizontal-start", "Inserir linha acima")}${btn("tab-linha-abaixo", "between-horizontal-end", "Inserir linha abaixo")}${btn("tab-col-esq", "between-vertical-start", "Inserir coluna à esquerda")}${btn("tab-col-dir", "between-vertical-end", "Inserir coluna à direita")}
      <button type="button" class="rt-btn rt-btn-txt" data-rt="tab-excl-linha" data-tip="Excluir a linha do cursor" aria-label="Excluir a linha do cursor">− linha</button><button type="button" class="rt-btn rt-btn-txt" data-rt="tab-excl-col" data-tip="Excluir a coluna do cursor" aria-label="Excluir a coluna do cursor">− coluna</button>${btn("tab-excl-tabela", "trash-2", "Excluir a tabela")}
    </span>
    ${btn("image", "image", "Imagem: escolha o arquivo, cole um print (Ctrl+V) ou arraste para a página. Clique na imagem para mudar o tamanho.")}
    <span class="rt-grupo rt-ctx rt-ctx-imagem" data-rt-ctx="imagem" role="group" aria-label="Tamanho da imagem" hidden>
      ${[["p", "Pequena"], ["m", "Média"], ["g", "Inteira"]].map(([v, r]) => `<button type="button" class="rt-btn rt-btn-txt" data-rt="img-${v}" aria-pressed="false" data-tip="Imagem ${r.toLowerCase()}">${r}</button>`).join("")}${btn("img-excl", "trash-2", "Remover a imagem")}
    </span>
    ${btn("link", "link", "Link (Ctrl+K). Clique num link do texto para abrir no navegador; com o cursor nele, Ctrl+K edita.")}${btn("math", "sigma", "Expressão matemática: expoente (x²), índice (x₂) e símbolos como − × ÷ √ π ≤ ≥. Atalhos: Ctrl + . (expoente) e Ctrl + , (índice).", 'aria-haspopup="dialog"')}
    <span class="rt-sep"></span>
    ${btn("al-esq", "align-left", "Alinhar à esquerda")}${btn("al-centro", "align-center", "Centralizar")}${btn("al-direita", "align-right", "Alinhar à direita")}${btn("al-just", "align-justify", "Justificar")}
    ${btn("recuo1", "pilcrow-right", "Recuo da primeira linha (liga/desliga)")}
    ${btn("outdent", "indent-decrease", "Menos recuo do parágrafo (Shift+Tab)")}${btn("indent", "indent-increase", "Mais recuo do parágrafo (Tab)")}
    ${btn("undo", "undo-2", "Desfazer (Ctrl+Z)")}${btn("redo", "redo-2", "Refazer (Ctrl+Y)")}${btn("removeFormat", "eraser", "Limpar formatação do trecho selecionado (ou do parágrafo): negrito, cores, marca-texto, tamanho, alinhamento e recuo")}
    <span class="rt-dica muted small" data-tip="Digite / no texto para inserir títulos, listas, tabela e outros blocos"><kbd>/</kbd> para blocos</span>
    ${arquivo ? `<label class="btn btn-ghost btn-sm btn-file" tabindex="0" role="button" data-rt-arquivo-btn data-tip="Trazer o conteúdo de um Word (.docx, com tabelas), PDF ou .txt para a página.">${icone("paperclip")} Importar arquivo<input data-rt-arquivo type="file" accept=".docx,.pdf,.txt,.md,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf,text/plain" hidden /></label>` : ""}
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
  // v0.24 (K7): cursor no título de um bloco recolhível + outro tipo = desfaz o recolhível,
  // preservando o título (no tipo escolhido) e o conteúdo (logo abaixo).
  const atual = blocoAtual(ed);
  const det = atual && atual.closest && atual.closest("details.rt-toggle");
  if (det && ed.contains(det) && atual.tagName === "SUMMARY" && id !== "toggle") {
    const tag = { h1: "h1", h2: "h2", h3: "h3", quote: "blockquote", code: "pre" }[id] || "p";
    const novo = document.createElement(tag);
    novo.append(...atual.childNodes);
    if (!novo.textContent.length) novo.appendChild(document.createElement("br"));
    const resto = [...det.childNodes].filter((n) => n !== atual);
    det.replaceWith(novo, ...resto);
    colocarCursorNoFim(novo);
    if (["ul", "ol", "check"].includes(id)) criarLista(ed, novo, id);
    return;
  }
  if (id === "toggle" && atual && atual !== ed && /^(P|H1|H2|H3)$/.test(atual.tagName) && atual.textContent.trim()) {
    const d = document.createElement("details");
    d.className = "rt-toggle"; d.open = true;
    const sm = document.createElement("summary");
    sm.append(...atual.childNodes);
    const p = document.createElement("p"); p.appendChild(document.createElement("br"));
    d.append(sm, p);
    atual.replaceWith(d);
    colocarCursorNoFim(p);
    return;
  }
  const CLASSES_LAYOUT = ["rt-ind-1", "rt-ind-2", "rt-ind-3", "rt-ind-4", "rt-recuo1", "rt-al-centro", "rt-al-direita", "rt-al-just"];
  const bqAnt = atual && atual.closest && atual.closest("blockquote");
  const fontesCls = [atual, bqAnt && ed.contains(bqAnt) ? bqAnt : null].filter(Boolean);
  const classesSalvas = CLASSES_LAYOUT.filter((c) => fontesCls.some((el) => el.classList && el.classList.contains(c)));
  const restaurarClassesBloco = () => {
    if (!classesSalvas.length) return;
    const nb = blocoAtual(ed);
    const alvo = nb && (id === "quote" || id === "callout" ? (nb.tagName === "BLOCKQUOTE" ? nb : nb.closest("blockquote")) : nb);
    if (alvo && ed.contains(alvo)) alvo.classList.add(...classesSalvas);
  };
  switch (id) {
    case "p": case "h1": case "h2": case "h3": document.execCommand("formatBlock", false, id); restaurarClassesBloco(); break;
    case "quote": document.execCommand("formatBlock", false, "blockquote"); limparClasse(ed, "blockquote", "rt-callout", false); restaurarClassesBloco(); break;
    case "code": document.execCommand("formatBlock", false, "pre"); break;
    case "ul": case "ol": case "check": {
      const b = blocoAtual(ed);
      const lista = b && b.closest("ul, ol");
      // Já numa lista: troca o tipo dela. Num parágrafo: cria uma lista NOVA no lugar dele —
      // o comando do navegador fundia com a lista vizinha (tarefas viravam tópicos e vice-versa).
      if (lista && ed.contains(lista)) trocarTipoLista(lista, id);
      else criarLista(ed, b, id, true);
      break;
    }
    case "callout": document.execCommand("formatBlock", false, "blockquote"); limparClasse(ed, "blockquote", "rt-callout", true); restaurarClassesBloco(); break;
    case "hr": document.execCommand("insertHTML", false, "<hr><p><br></p>"); break;
    case "toggle": document.execCommand("insertHTML", false, `<details class="rt-toggle" open><summary>Título do bloco</summary><p>Conteúdo (fica escondido ao recolher)</p></details><p><br></p>`); break;
    case "table": document.execCommand("insertHTML", false, `<table class="rt-tabela"><tbody><tr><th>Coluna 1</th><th>Coluna 2</th></tr><tr><td><br></td><td><br></td></tr><tr><td><br></td><td><br></td></tr></tbody></table><p><br></p>`); break;
    case "image": if (ed._rtEscolherImagem) ed._rtEscolherImagem(); break; // janela de arquivos (ligarEditor)
    case "math": if (ed._rtAbrirMat) ed._rtAbrirMat(null); break; // painel, não bloco (ligarEditor)
    default: break;
  }
}
function colocarCursorNoFim(el) {
  const r = document.createRange();
  r.selectNodeContents(el); r.collapse(false);
  const s = getSelection(); s.removeAllRanges(); s.addRange(r);
}
// v0.24 (K5): LIMPAR FORMATAÇÃO de verdade. O comando do navegador não tira as classes do editor
// (marca-texto rt-mk-*, cor rt-tx-*, tamanho rt-fs-*), nem alinhamento/recuo, então «não fazia
// nada». Com seleção: limpa o que está dentro dela. Sem seleção: o parágrafo do cursor inteiro.
// Títulos, listas e citações continuam o que são (isso se troca no seletor de bloco).
const TAGS_INLINE = /^(B|STRONG|I|EM|U|S|STRIKE|DEL|MARK|SPAN|FONT|SUB|SUP|CODE|KBD|SMALL)$/;
function limparFormatacao(ed) {
  const sel = getSelection();
  if (!sel.rangeCount) return;
  let r = sel.getRangeAt(0);
  const blocos = blocosDaSelecao(ed);
  if (sel.isCollapsed) { const b = blocos[0]; if (!b) return; r = document.createRange(); r.selectNodeContents(b); }
  else {
    // separa o trecho selecionado das pontas, para limpar só ele
    document.execCommand("removeFormat", false, null);
    r = sel.getRangeAt(0);
  }
  const raiz = r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer : r.commonAncestorContainer.parentNode;
  const alvo = raiz === ed || ed.contains(raiz) ? raiz : ed;
  const els = [...alvo.querySelectorAll("*")].filter((el) => r.intersectsNode(el) && TAGS_INLINE.test(el.tagName));
  if (alvo !== ed && TAGS_INLINE.test(alvo.tagName)) els.push(alvo);
  for (const el of els.reverse()) if (el.isConnected) el.replaceWith(...el.childNodes);
  for (const b of blocos) {
    b.classList.remove("rt-al-centro", "rt-al-direita", "rt-al-just", "rt-recuo1", "rt-ind-1", "rt-ind-2", "rt-ind-3", "rt-ind-4");
    if (!b.className) b.removeAttribute("class");
    b.normalize();
  }
}
// v0.24 (K6): tamanho da letra no trecho selecionado (ou no parágrafo, sem seleção).
function aplicarTamanho(ed, v) {
  const sel = getSelection();
  if (!sel.rangeCount) return;
  if (sel.isCollapsed) {
    for (const b of blocosDaSelecao(ed)) {
      b.classList.remove("rt-fs-p", "rt-fs-g", "rt-fs-gg");
      b.querySelectorAll("[class*='rt-fs-']").forEach((x) => { x.classList.remove("rt-fs-p", "rt-fs-g", "rt-fs-gg"); if (!x.className) x.removeAttribute("class"); });
      if (v) b.classList.add("rt-fs-" + v);
      if (!b.className) b.removeAttribute("class");
    }
    return;
  }
  // O navegador embrulha a seleção em <font size>; viramos classe (o sanitizador apaga <font>).
  document.execCommand("styleWithCSS", false, false);
  document.execCommand("fontSize", false, "7");
  ed.querySelectorAll('font[size="7"]').forEach((f) => {
    f.querySelectorAll("[class*='rt-fs-']").forEach((x) => { x.classList.remove("rt-fs-p", "rt-fs-g", "rt-fs-gg"); if (!x.className) x.replaceWith(...x.childNodes); });
    const sp = document.createElement("span");
    if (v) sp.className = "rt-fs-" + v;
    sp.append(...f.childNodes);
    if (v) f.replaceWith(sp); else f.replaceWith(...sp.childNodes);
  });
}
// Frente 68 (A4, R4e): linhas de um bloco separadas por <br> do 1º nível. O texto importado (.txt, PDF
// extraído) entra como UM parágrafo com <br> entre as linhas; a lista pegava o parágrafo inteiro e
// transformava todas as linhas num único item. Um <br> final (que o navegador põe para manter a última
// linha visível) não abre linha vazia.
const BLOCO_TEXTO = /^(P|DIV|H1|H2|H3)$/;
const CLASSES_ALINHAR = ["rt-al-centro", "rt-al-direita", "rt-al-just"];
function linhasDoBloco(b) {
  const linhas = []; let nos = [];
  for (const ch of [...b.childNodes]) {
    if (ch.nodeName === "BR") { linhas.push({ nos, br: ch }); nos = []; } else nos.push(ch);
  }
  linhas.push({ nos, br: null });
  const ult = linhas[linhas.length - 1];
  if (linhas.length > 1 && !ult.nos.some((n) => n.nodeType === 1 || n.textContent.length)) linhas.pop();
  return linhas;
}
// Índice da linha onde está o ponto (container, offset) dentro do bloco `b`.
function linhaDoPonto(b, linhas, container, offset) {
  let no;
  if (container === b) no = b.childNodes[offset] || null;
  else { no = container; while (no && no.parentNode !== b) no = no.parentNode; }
  if (!no) return linhas.length - 1;
  const i = linhas.findIndex((l) => l.br === no || l.nos.includes(no));
  return i < 0 ? linhas.length - 1 : i;
}
// Bloco de texto mais interno (P, DIV, H1–H3) que contém o nó; null fora deles ou dentro de lista/tabela.
function blocoTextoDe(ed, n) {
  if (n && n.nodeType === 3) n = n.parentNode;
  while (n && n !== ed && !(n.nodeType === 1 && BLOCO_TEXTO.test(n.tagName))) {
    if (n.nodeType === 1 && /^(LI|TD|TH|PRE|SUMMARY)$/.test(n.tagName)) return null;
    n = n.parentNode;
  }
  if (!n || n === ed || (n.tagName === "DIV" && n.querySelector("p, div, h1, h2, h3, ul, ol, table, blockquote"))) return null;
  return n;
}
// Cria a lista com cada LINHA selecionada virando um item (cursor sem seleção: só a linha dele). As linhas
// de fora da seleção continuam parágrafos, com as classes que tinham (alinhamento, recuo). A seleção pode
// cobrir vários parágrafos irmãos. Devolve false quando não se aplica (a lista segue o caminho antigo).
function criarListaDeLinhas(ed, id) {
  const sel = getSelection();
  if (!sel.rangeCount) return false;
  const r = sel.getRangeAt(0);
  const b1 = blocoTextoDe(ed, r.startContainer), b2 = sel.isCollapsed ? b1 : blocoTextoDe(ed, r.endContainer);
  if (!b1 || !b2 || b1.parentNode !== b2.parentNode) return false;
  const blocos = [b1];
  for (let x = b1; x !== b2; ) { x = x.nextElementSibling; if (!x || !BLOCO_TEXTO.test(x.tagName)) return false; blocos.push(x); }
  if (blocos.length === 1 && linhasDoBloco(b1).length < 2) return false; // uma linha só: caminho antigo
  const lista = document.createElement(id === "ol" ? "ol" : "ul");
  if (id === "check") lista.className = "rt-check";
  const antes = [], depois = [];
  let liCursor = null;
  blocos.forEach((b, k) => {
    const linhas = linhasDoBloco(b);
    const ini = k === 0 ? linhaDoPonto(b, linhas, r.startContainer, r.startOffset) : 0;
    const fim = k === blocos.length - 1 ? (sel.isCollapsed ? ini : linhaDoPonto(b, linhas, r.endContainer, r.endOffset)) : linhas.length - 1;
    const resto = (ls) => {
      if (!ls.length) return null;
      const p = document.createElement(b.tagName.toLowerCase());
      if (b.className) p.className = b.className;
      ls.forEach((l, j) => { if (j) p.appendChild(document.createElement("br")); p.append(...l.nos); });
      if (!p.childNodes.length) p.appendChild(document.createElement("br"));
      return p;
    };
    if (k === 0) { const p = resto(linhas.slice(0, ini)); if (p) antes.push(p); }
    for (let i = ini; i <= fim; i++) {
      const li = document.createElement("li");
      const al = CLASSES_ALINHAR.filter((c) => b.classList.contains(c));
      if (al.length) li.classList.add(...al); // R4b: o alinhamento do parágrafo passa para o item
      li.append(...linhas[i].nos);
      if (!li.textContent.length && !li.querySelector("br, img, .rt-mat")) li.appendChild(document.createElement("br"));
      lista.appendChild(li);
      liCursor = li;
    }
    if (k === blocos.length - 1) { const p = resto(linhas.slice(fim + 1)); if (p) depois.push(p); }
  });
  b1.before(...antes, lista, ...depois);
  for (const b of blocos) b.remove();
  if (liCursor) colocarCursorNoFim(liCursor);
  return true;
}
function criarLista(ed, bloco, id, porLinhas = false) {
  if (porLinhas && criarListaDeLinhas(ed, id)) return;
  const lista = document.createElement(id === "ol" ? "ol" : "ul");
  if (id === "check") lista.className = "rt-check";
  const li = document.createElement("li");
  if (bloco && bloco !== ed && /^(P|DIV|H1|H2|H3)$/.test(bloco.tagName)) {
    const al = CLASSES_ALINHAR.filter((c) => bloco.classList.contains(c));
    if (al.length) li.classList.add(...al); // R4b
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
// v0.36 (Etapa 1B): o casamento é por MATIZ, não pela cor mais próxima. Pela distância RGB, um
// laranja virava vermelho e o #FF0000 do Word caía fora. Agora a cor só ganha a classe se o matiz
// ficar a até 15° do matiz da cor da paleta (distância circular, por causa do vermelho em 0°/360°),
// com saturação e luminosidade mínimas; fora disso perde só a formatação (texto na cor padrão).
// O canal alfa é ignorado: o grifo exibido no tema escuro (rgba(250,204,21,.32)) é amarelo.
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export function rgbDeCor(css) {
  const s = String(css || "").trim().toLowerCase();
  let m = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/);
  if (m) {
    const a = m[4] == null ? 1 : m[4].endsWith("%") ? parseFloat(m[4]) / 100 : +m[4];
    return a === 0 ? null : [+m[1], +m[2], +m[3]].map((v) => Math.round(Math.min(255, v)));
  }
  m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (m) return hexRgb("#" + (m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1]));
  // Nome de cor («yellow» do Word) ou outro formato CSS: o navegador resolve (fora dele, não há como).
  if (!/^[a-z]+$/.test(s) || s === "transparent" || typeof document === "undefined") return null;
  const ctx = (rgbDeCor._c ||= document.createElement("canvas").getContext("2d"));
  if (!ctx) return null;
  ctx.fillStyle = "#010203"; ctx.fillStyle = s;
  const r = ctx.fillStyle;
  return r === "#010203" ? null : rgbDeCor(r);
}
export function hslDeRgb([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = M === r ? 60 * (((g - b) / d) % 6) : M === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
  if (h < 0) h += 360;
  return [h, s, l];
}
export const distMatiz = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
const REGRA_COR = { texto: { tabela: CORES_TEXTO, sMin: 0.4, lMin: 0.2, lMax: 0.88 }, marca: { tabela: CORES_MARCA, sMin: 0.4, lMin: 0.3, lMax: 0.95 } };
export function classeDeCor(css, tipo) {
  const rgb = rgbDeCor(css);
  if (!rgb) return null;
  const [h, s, l] = hslDeRgb(rgb);
  const { tabela, sMin, lMin, lMax } = REGRA_COR[tipo];
  if (s < sMin || l < lMin || l > lMax) return null;
  let melhor = null, dist = Infinity;
  for (const [nome, hex] of tabela) {
    const d = distMatiz(h, hslDeRgb(hexRgb(hex))[0]);
    if (d < dist) { dist = d; melhor = nome; }
  }
  return dist <= 15 ? melhor : null;
}
// Fundo e cor que ficam no BLOCO (parágrafo, Destaque, item de lista…) são do tema, não do usuário:
// o Chrome copia o estilo computado, e era assim que o Destaque virava grifo rosa e a tarefa
// concluída ficava verde ao colar (D17, D18).
const BLOCO_COR = /^(P|DIV|BLOCKQUOTE|LI|H[1-6]|TD|TH|UL|OL|TABLE|THEAD|TBODY|TFOOT|TR|PRE|SUMMARY|DETAILS|DL|DT|DD|CAPTION|BODY|HTML)$/;
const classeRt = (el, pref) => [...el.classList].find((c) => c.startsWith(pref)) || null;
// Classe rt-tx-*/rt-mk-* mais próxima (o próprio elemento ou um ancestral, dentro da raiz).
function classeVigente(el, pref, raiz) {
  for (let n = el; n && n !== raiz && n.nodeType === 1; n = n.parentElement) { const c = classeRt(n, pref); if (c) return c; }
  return null;
}
function envolverFilhos(el, tag, cls) {
  const w = document.createElement(tag);
  w.className = cls;
  w.append(...el.childNodes);
  el.append(w);
  return w;
}
// Converte o que o navegador produz (span style / font color / mark) nas classes que sobrevivem.
// NENHUM elemento é trocado: cor e grifo entram como elementos novos DENTRO dele, então <b>, <a href>,
// <code>, <sub>, <sup> e os blocos ficam como estão (D7: o <font color> com fundo perdia a cor).
// Cor e grifo são decididos separadamente; só não se repete a classe que já vale ali (D19).
export function normalizarCores(raiz) {
  const els = [...raiz.querySelectorAll("[style], font[color], mark:not([class*='rt-mk-'])")];
  for (const el of els.reverse()) { // de dentro para fora
    const tag = el.tagName.toUpperCase();
    const bloco = BLOCO_COR.test(tag);
    const bg = el.style ? el.style.backgroundColor : "";
    const fg = (el.style && el.style.color) || (tag === "FONT" ? el.getAttribute("color") : "");
    if (el.style) { el.style.removeProperty("background-color"); el.style.removeProperty("background"); el.style.removeProperty("color"); }
    if (tag === "FONT") el.removeAttribute("color");
    if (el.getAttribute("style") === "") el.removeAttribute("style");
    if (bloco) continue;
    let mk = bg ? classeDeCor(bg, "marca") : null;
    if (tag === "MARK" && !mk && !bg) mk = classeDeCor("#fff3a0", "marca"); // <mark> puro = amarelo
    const tx = fg ? classeDeCor(fg, "texto") : null;
    const cMk = mk && "rt-mk-" + mk, cTx = tx && "rt-tx-" + tx;
    if (cTx && classeVigente(el, "rt-tx-", raiz) !== cTx) envolverFilhos(el, "span", cTx);
    if (cMk && classeVigente(el, "rt-mk-", raiz) !== cMk) {
      if (tag === "MARK" && !classeRt(el, "rt-mk-")) el.classList.add(cMk);
      else envolverFilhos(el, "mark", cMk);
    }
    if (tag === "MARK" && !classeRt(el, "rt-mk-")) { el.replaceWith(...el.childNodes); continue; }
    // span/font que só existiam para carregar a cor saem; com outra coisa (classe, tamanho) ficam
    if ((tag === "SPAN" || tag === "FONT") && !el.attributes.length) el.replaceWith(...el.childNodes);
  }
  raiz.querySelectorAll("font[size]:not([color])").forEach((f) => f.replaceWith(...f.childNodes));
  // O que ainda for <font> (sem cor reconhecida) vira texto comum.
  raiz.querySelectorAll("font").forEach((f) => f.replaceWith(...f.childNodes));
}
// Espaço de largura zero que o editor usa para pôr o cursor FORA de um trecho colorido/grifado
// (botões «Padrão» e «Sem grifo»). Não pode sair do editor: some ao salvar, colar e copiar.
export const ZWSP = "\u200B";
export function semZwsp(raiz) {
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  const vazios = [];
  while (w.nextNode()) {
    const t = w.currentNode;
    if (t.nodeValue.includes(ZWSP)) { t.nodeValue = t.nodeValue.replaceAll(ZWSP, ""); if (!t.nodeValue) vazios.push(t); }
  }
  for (const t of vazios) {
    let pai = t.parentElement;
    t.remove();
    while (pai && pai !== raiz && /^(SPAN|MARK|B|STRONG|I|EM|U|S)$/.test(pai.tagName) && !pai.textContent.length && !pai.querySelector("br, img")) { const prox = pai.parentElement; pai.remove(); pai = prox; }
  }
}
// ---------------------------------------------------------------- cor/grifo na seleção (Etapa 1B)
// Ponto (nó de texto, deslocamento) que sobrevive a desembrulhar elementos: o nó de texto muda de
// pai, não de identidade. Um ponto dentro de elemento desce ao texto mais próximo.
function pontoDeTexto(no, off) {
  if (no.nodeType === 3) return { no, off };
  const filho = no.childNodes[off];
  const w = (raiz) => document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  if (filho) { const t = filho.nodeType === 3 ? filho : w(filho).nextNode(); if (t) return { no: t, off: 0 }; }
  const antes = no.childNodes[off - 1];
  if (antes) {
    if (antes.nodeType === 3) return { no: antes, off: antes.length };
    const tw = w(antes); let t = null; while (tw.nextNode()) t = tw.currentNode;
    if (t) return { no: t, off: t.length };
  }
  return { no, off };
}
// D10: o grifo e a cor recém-aplicados viram classe NA HORA (antes só ao salvar). Com a classe vale
// o CSS do tema; no escuro o grifo deixava de ser amarelo claro com letra clara (1,04:1).
function normalizarAoVivo(ed, blocos) {
  const s = getSelection();
  const r = s.rangeCount && ed.contains(s.getRangeAt(0).commonAncestorContainer) ? s.getRangeAt(0) : null;
  const a = r && pontoDeTexto(r.startContainer, r.startOffset), b = r && pontoDeTexto(r.endContainer, r.endOffset);
  const alvos = (blocos && blocos.length ? blocos : blocosDaSelecao(ed)).filter((x) => x && ed.contains(x));
  for (const bl of alvos.length ? alvos : [ed]) normalizarCores(bl);
  if (a && a.no.isConnected && b.no.isConnected && ed.contains(a.no) && ed.contains(b.no)) {
    const nr = document.createRange();
    nr.setStart(a.no, Math.min(a.off, a.no.length ?? a.off)); nr.setEnd(b.no, Math.min(b.off, b.no.length ?? b.off));
    s.removeAllRanges(); s.addRange(nr);
  }
}
const SEL_TIPO = { cor: '[class*="rt-tx-"]', marca: '[class*="rt-mk-"]' };
const PREF_TIPO = { cor: "rt-tx-", marca: "rt-mk-" };
// Divide `anc` no marcador: o que vem depois do marcador vai para um clone logo após `anc`, e o
// marcador sai para ENTRE as duas metades (fora de `anc`).
function dividirNoMarcador(anc, marcador) {
  const r = document.createRange();
  r.setStartAfter(marcador); r.setEnd(anc, anc.childNodes.length);
  const resto = r.extractContents();
  const clone = anc.cloneNode(false);
  clone.append(resto);
  anc.after(marcador, clone);
}
function ancestraisDoTipo(no, ed, tipo) {
  const out = [];
  for (let n = no.parentElement; n && n !== ed; n = n.parentElement) if (classeRt(n, PREF_TIPO[tipo])) out.push(n);
  return out; // do mais interno ao mais externo
}
const semTexto = (el) => !el.textContent.length && !el.querySelector("br, img, hr, table");
// Tira a cor (tipo "cor") ou o grifo (tipo "marca") da seleção, sem mexer no resto (negrito,
// itálico, tamanho, link, recuo, alinhamento). Cursor colapsado: o cursor sai do trecho e o texto
// digitado em seguida vem sem a cor/o grifo (D8). Devolve false se não havia seleção no editor.
function removerCorOuGrifo(ed, tipo) {
  const s = getSelection();
  if (!s.rangeCount || !ed.contains(s.getRangeAt(0).commonAncestorContainer)) return false;
  let r = s.getRangeAt(0);
  // Cursor logo DEPOIS de um trecho colorido/grifado: a seleção aponta para o início do texto
  // seguinte, mas o navegador digita DENTRO do trecho (era o D8). Conta como fim do trecho.
  if (r.collapsed) {
    const pt = pontoDeTexto(r.startContainer, r.startOffset);
    if (pt.no.nodeType === 3 && pt.off === 0 && !ancestraisDoTipo(pt.no, ed, tipo).length) {
      const w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
      w.currentNode = pt.no;
      let ant = w.previousNode();
      while (ant && !ant.nodeValue.length) ant = w.previousNode(); // a barra deixa nós de texto vazios no caminho
      const bloco = (n) => n.parentElement && n.parentElement.closest("p, h1, h2, h3, h4, li, blockquote, pre, summary, td, th");
      if (ant && ancestraisDoTipo(ant, ed, tipo).length && bloco(ant) === bloco(pt.no)) {
        r = document.createRange(); r.setStart(ant, ant.length); r.collapse(true);
      }
    }
  }
  const mk = () => { const m = document.createElement("span"); m.setAttribute("data-rt-marcador", ""); return m; };
  // cursor colapsado fora de qualquer trecho do tipo: nada a fazer
  if (r.collapsed && !ancestraisDoTipo(pontoDeTexto(r.startContainer, r.startOffset).no, ed, tipo).length) return true;
  const ini = mk(), fim = r.collapsed ? null : mk();
  if (fim) { const rf = r.cloneRange(); rf.collapse(false); rf.insertNode(fim); }
  const ri = r.cloneRange(); ri.collapse(true); ri.insertNode(ini);
  // Cursor colapsado: a formatação que está DENTRO do trecho removido e não é do tipo (o grifo
  // dentro da cor, o negrito…) continua valendo para o texto novo: guarda a cadeia para refazer.
  const manter = [];
  if (!fim) {
    const tipos = ancestraisDoTipo(ini, ed, tipo), ext = tipos[tipos.length - 1];
    for (let n = ini.parentElement; n && n !== ext; n = n.parentElement) if (!classeRt(n, PREF_TIPO[tipo])) manter.unshift(n.cloneNode(false));
  }
  for (const m of [ini, fim].filter(Boolean)) {
    // divide do mais interno para o mais externo: o marcador vai subindo até ficar fora de todos
    for (const anc of ancestraisDoTipo(m, ed, tipo)) dividirNoMarcador(anc, m);
  }
  if (fim) {
    // agora todo trecho do tipo que toca a seleção está inteiro entre os marcadores: desembrulha
    const entre = (el) => (ini.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) && (el.compareDocumentPosition(fim) & Node.DOCUMENT_POSITION_FOLLOWING) && !el.contains(ini) && !el.contains(fim);
    for (const el of [...ed.querySelectorAll(SEL_TIPO[tipo])].filter(entre)) {
      const c = classeRt(el, PREF_TIPO[tipo]);
      el.classList.remove(c);
      if (!el.classList.length) el.removeAttribute("class");
      if (!el.attributes.length && /^(SPAN|MARK|FONT)$/.test(el.tagName)) el.replaceWith(...el.childNodes);
    }
  }
  // metades vazias que a divisão deixou (cursor no início ou no fim do trecho)
  for (const el of [...ed.querySelectorAll(SEL_TIPO[tipo])]) if (semTexto(el)) el.remove();
  const nr = document.createRange();
  if (fim) {
    nr.setStartAfter(ini); nr.setEndBefore(fim);
    s.removeAllRanges(); s.addRange(nr);
    const a = pontoDeTexto(nr.startContainer, nr.startOffset), b = pontoDeTexto(nr.endContainer, nr.endOffset);
    ini.remove(); fim.remove();
    try { nr.setStart(a.no, a.off); nr.setEnd(b.no, b.off); s.removeAllRanges(); s.addRange(nr); } catch (_) { /* seleção some, o conteúdo fica certo */ }
  } else {
    // cursor colapsado: um espaço de largura zero fora do trecho recebe o texto digitado
    const t = document.createTextNode(ZWSP);
    let dentro = t;
    for (const c of manter.reverse()) { c.append(dentro); dentro = c; } // de dentro para fora
    ini.replaceWith(dentro);
    nr.setStart(t, 1); nr.collapse(true);
    s.removeAllRanges(); s.addRange(nr);
  }
  return true;
}
// Aplica uma cor/grifo da paleta: primeiro tira a anterior do trecho (não aninha span em span) e
// converte para classe na hora (D10).
function aplicarCorOuGrifo(ed, tipo, nome) {
  const tabela = tipo === "cor" ? CORES_TEXTO : CORES_MARCA;
  const hex = (tabela.find((c) => c[0] === nome) || [])[1];
  if (!hex) return;
  const blocos = blocosDaSelecao(ed);
  normalizarAoVivo(ed, blocos);
  const s = getSelection();
  if (s.rangeCount && !s.isCollapsed) removerCorOuGrifo(ed, tipo);
  document.execCommand("styleWithCSS", false, false);
  document.execCommand(tipo === "cor" ? "foreColor" : "hiliteColor", false, hex);
  normalizarAoVivo(ed, blocosDaSelecao(ed));
}
// Etapa 3: o insertHTML do navegador funde o 1º e o último bloco colados ao parágrafo do cursor; se
// esse bloco é uma fórmula em destaque, ela perde o nó (vira texto). Um espaço de largura zero antes
// e um parágrafo depois deixam a fórmula como bloco próprio; o espaço sai ao salvar (semZwsp).
function protegerBlocoMat(html) {
  const t = String(html || "").trim();
  let r = t;
  if (/^<div class="rt-math-block"/.test(t)) r = ZWSP + r;
  if (/<div class="rt-math-block"[^>]*>(?:(?!<div)[\s\S])*<\/div>$/.test(t)) r += `<p>${ZWSP}</p>`;
  return r;
}

// HTML pronto para salvar (antes do sanitize).
export function htmlDoEditor(ed) {
  const c = ed.cloneNode(true);
  matParaLeve(c); // Etapa 3: sem o DOM do KaTeX; fallback recalculado a partir de data-tex
  chipParaLeve(c); // Etapa 4: o chip volta a <span class="rt-doc-link" data-doc-id>título</span>
  normalizarCores(c);
  semZwsp(c);
  c.querySelectorAll(".rt-slash").forEach((x) => x.remove());
  c.querySelectorAll("img[data-img-sel]").forEach((x) => x.removeAttribute("data-img-sel"));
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
      : `<div class="rt-slash-vazio muted small">Nenhum bloco com “${esc(filtro)}”</div>`;
    const ativo = menu.querySelector(".rt-slash-item.on");
    if (idx === 0) menu.scrollTop = 0;
    else if (idx === l.length - 1) menu.scrollTop = menu.scrollHeight;
    else if (ativo && ativo.scrollIntoView) ativo.scrollIntoView({ block: "nearest" });
  };
  const nav = document.querySelector(".mobile-bottombar");
  const rn = nav && nav.getClientRects().length ? nav.getBoundingClientRect() : null;
  const pe = Math.min(innerHeight, rn && rn.height ? rn.top : innerHeight) - 8;
  if (pe - 16 < 310) menu.style.maxHeight = Math.max(140, pe - 16) + "px";
  desenhar();
  const h = menu.offsetHeight || 310;
  const w = menu.offsetWidth || 250;
  const abaixo = rect.bottom + 6 + h <= pe;
  const top = abaixo ? rect.bottom + 6 : rect.top >= h + 14 ? rect.top - h - 6 : pe - h;
  menu.style.left = Math.max(8, Math.min(rect.left, innerWidth - w - 8)) + "px";
  menu.style.top = Math.max(8, top) + "px";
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
      // «/» seguido de espaço é divisão («x / 2»), não comando: antes o Enter aplicava «Título 2».
      if (/^\s/.test(filtro) || filtro.length > 20 || /\s{2}/.test(filtro)) return fecharMenuSlash();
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
  [/^###$/, "h3"], [/^##$/, "h2"], [/^#$/, "h1"], [/^\*$/, "ul"], [/^1[.)]$/, "ol"],
  [/^\[\s?\]$/, "check"], [/^>$/, "quote"],
];

function celulaAtual(ed) {
  const sel = getSelection();
  if (!sel.rangeCount) return null;
  let n = sel.anchorNode;
  if (n && n.nodeType === 3) n = n.parentElement;
  const cel = n && n.closest ? n.closest("td, th") : null;
  return cel && ed.contains(cel) ? cel : null;
}
function focarCelula(cel) {
  const r = document.createRange();
  const w = document.createTreeWalker(cel, NodeFilter.SHOW_TEXT);
  let ultTexto = null, n;
  while ((n = w.nextNode())) if (n.nodeValue.length) ultTexto = n;
  // Cursor sempre colapsado (nunca seleciona o texto existente para não apagá-lo ao digitar):
  // em célula preenchida fica no fim do texto; em célula vazia (<td><br></td>), no início.
  if (ultTexto && (cel.textContent || "").trim()) {
    r.setStart(ultTexto, ultTexto.nodeValue.length);
    r.collapse(true);
  } else {
    r.selectNodeContents(cel);
    r.collapse(true);
  }
  const s = getSelection();
  s.removeAllRanges();
  s.addRange(r);
}
// Frente 68 (A7): linhas e colunas da tabela pela barra (antes só o Tab na última célula criava linha, e
// não havia como criar coluna). Grade simples: a coluna é a posição da célula na linha; células mescladas
// (colspan/rowspan, que só chegam por colagem do Word) fazem a coluna seguir a posição, sem quebrar nada.
function celulaNova(tag) { const c = document.createElement(tag); c.appendChild(document.createElement("br")); return c; }
export function operarTabela(ed, acao) {
  const cel = celulaAtual(ed);
  const tab = cel && cel.closest("table");
  if (!tab || !ed.contains(tab)) return false;
  const tr = cel.parentElement;
  const linhas = [...tab.rows];
  const col = [...tr.cells].indexOf(cel);
  const sairDaTabela = () => {
    let prox = tab.nextElementSibling;
    if (!prox) { prox = document.createElement("p"); prox.appendChild(document.createElement("br")); tab.after(prox); }
    tab.remove();
    colocarCursorNoFim(prox);
  };
  if (acao === "tab-excl-tabela") { sairDaTabela(); return true; }
  if (acao === "tab-linha-acima" || acao === "tab-linha-abaixo") {
    const nova = document.createElement("tr");
    const cabecalho = [...tr.cells].every((c) => c.tagName === "TH");
    // Linha nova abaixo do cabeçalho é de dados (td); acima dele, também cabeçalho.
    const tag = cabecalho && acao === "tab-linha-acima" ? "th" : "td";
    const n = Math.max(...linhas.map((l) => l.cells.length), 1);
    for (let k = 0; k < n; k++) nova.appendChild(celulaNova(tag));
    if (acao === "tab-linha-acima") tr.before(nova); else tr.after(nova);
    focarCelula(nova.cells[Math.min(col, n - 1)]);
    return true;
  }
  if (acao === "tab-col-esq" || acao === "tab-col-dir") {
    let alvo = null;
    for (const l of linhas) {
      const ref = l.cells[Math.min(col, l.cells.length - 1)];
      const tag = ref && ref.tagName === "TH" ? "th" : "td";
      const c = celulaNova(tag);
      if (!ref) l.appendChild(c); else if (acao === "tab-col-esq") ref.before(c); else ref.after(c);
      if (l === tr) alvo = c;
    }
    if (alvo) focarCelula(alvo);
    return true;
  }
  if (acao === "tab-excl-linha") {
    if (linhas.length <= 1) { sairDaTabela(); return true; }
    const i = linhas.indexOf(tr);
    const prox = linhas[i + 1] || linhas[i - 1];
    tr.remove();
    focarCelula(prox.cells[Math.min(col, prox.cells.length - 1)]);
    return true;
  }
  if (acao === "tab-excl-col") {
    if (Math.max(...linhas.map((l) => l.cells.length)) <= 1) { sairDaTabela(); return true; }
    for (const l of linhas) { const c = l.cells[Math.min(col, l.cells.length - 1)]; if (c) c.remove(); }
    for (const l of linhas) if (!l.cells.length) l.remove();
    const dest = tr.isConnected && tr.cells.length ? tr.cells[Math.min(col, tr.cells.length - 1)] : tab.rows[0] && tab.rows[0].cells[0];
    if (dest) focarCelula(dest);
    return true;
  }
  return false;
}
// Frente 68 (A6): cor da caixa de Destaque onde está o cursor. «verde» (padrão) tira a classe.
export function corDoDestaque(ed, nome) {
  const b = blocoAtual(ed);
  const q = b && (b.tagName === "BLOCKQUOTE" ? b : b.closest("blockquote"));
  if (!q || !ed.contains(q) || !q.classList.contains("rt-callout")) return false;
  for (const [n] of CORES_DESTAQUE) q.classList.remove("rt-callout-" + n);
  if (nome && nome !== "verde" && CORES_DESTAQUE.some(([n]) => n === nome)) q.classList.add("rt-callout-" + nome);
  return true;
}
function destaqueAtual(ed) {
  const b = blocoAtual(ed);
  const q = b && (b.tagName === "BLOCKQUOTE" ? b : b.closest("blockquote"));
  return q && ed.contains(q) && q.classList.contains("rt-callout") ? q : null;
}
function navegarTabela(ed, cel, delta, op) {
  const tab = cel.closest("table");
  if (!tab || !ed.contains(tab)) return;
  const cels = [...tab.querySelectorAll("th, td")].filter((c) => c.closest("table") === tab);
  const i = cels.indexOf(cel);
  if (i < 0) return;
  const prox = cels[i + delta];
  if (prox) { focarCelula(prox); return; }
  if (delta > 0 && i === cels.length - 1) {
    const trAtual = cel.parentElement;
    const nCols = trAtual ? trAtual.children.length : 2;
    const corpo = tab.tBodies[0] || tab;
    op(() => {
      const tr = document.createElement("tr");
      for (let k = 0; k < nCols; k++) {
        const td = document.createElement("td");
        td.appendChild(document.createElement("br"));
        tr.appendChild(td);
      }
      corpo.appendChild(tr);
      focarCelula(tr.children[0]);
    });
  }
}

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
  if (b && b.closest("li")) {
    document.execCommand(delta > 0 ? "indent" : "outdent", false, null);
    // Frente 68 (A5): o recuo nativo cria a sublista SEM a classe; dentro de um checklist, o subnível
    // também é checklist (antes virava lista com tópicos a partir do 2º nível).
    if (delta > 0) {
      const s = getSelection();
      let n = s.rangeCount ? s.anchorNode : null;
      if (n && n.nodeType === 3) n = n.parentNode;
      const sub = n && n.closest && n.closest("ul");
      const mae = sub && sub.parentElement && sub.parentElement.closest("ul, ol");
      if (sub && ed.contains(sub) && mae && mae.classList.contains("rt-check")) sub.classList.add("rt-check");
    }
    return;
  }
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
  // A imagem mora no HTML (data:): guardar até 300 cópias dela encheria a memória. O histórico guarda uma marca
  // curta, e cada imagem uma vez só.
  const imgs = [], idImg = new Map();
  const ler = () => ed.innerHTML.replace(/ data-img-sel=""/g, "").replace(/data:image\/[^"]+/g, (d) => { if (!idImg.has(d)) { idImg.set(d, imgs.length); imgs.push(d); } return `rt-img:${idImg.get(d)}:`; });
  const inteiro = (h) => h.replace(/rt-img:(\d+):/g, (m, n) => imgs[n] || m);
  const pilha = [{ html: ler(), pos: null }];
  let i = 0, tm = null;
  const gravar = () => {
    clearTimeout(tm); tm = null;
    const html = ler();
    if (html === pilha[i].html) { pilha[i].pos = posicaoCursor(ed); return; }
    pilha.splice(i + 1);
    pilha.push({ html, pos: posicaoCursor(ed) });
    if (pilha.length > 300) pilha.shift();
    i = pilha.length - 1;
  };
  const restaurar = () => { ed.innerHTML = inteiro(pilha[i].html); ed.focus(); porCursor(ed, pilha[i].pos); aoRestaurar(); };
  return {
    digitou() { clearTimeout(tm); tm = setTimeout(gravar, 500); },
    marco: gravar, // antes e depois de uma operação estrutural
    desfazer() { gravar(); if (i > 0) { i--; restaurar(); } },
    refazer() { gravar(); if (i < pilha.length - 1) { i++; restaurar(); } },
  };
}

// ---------------------------------------------------------------- ligar
// ---------------------------------------------------------------- Etapa 4: chip na colagem
const MARCA_CHIP = /\uE000(\d+)\uE001/g;
function chipsParaMarcas(html) {
  if (!/rt-doc-link/.test(html)) return { html, chips: [] };
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  const chips = [];
  tpl.content.querySelectorAll(SELETOR_DOC).forEach((c) => {
    chips.push({ id: c.getAttribute("data-doc-id"), titulo: c.textContent });
    c.replaceWith(document.createTextNode(`\uE000${chips.length - 1}\uE001`));
  });
  const d = document.createElement("div");
  d.appendChild(tpl.content.cloneNode(true));
  return { html: d.innerHTML, chips };
}
function restaurarChips(ed, chips) {
  const s = getSelection();
  const cur = s.rangeCount ? { n: s.anchorNode, o: s.anchorOffset } : null;
  const w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
  const alvos = [];
  while (w.nextNode()) if (w.currentNode.nodeValue.includes("\uE000")) alvos.push(w.currentNode);
  let caretEm = null;
  for (const t of alvos) {
    const v = t.nodeValue;
    const frag = document.createDocumentFragment();
    let i = 0, pos = 0;
    for (const m of v.matchAll(MARCA_CHIP)) {
      if (m.index > i) frag.append(document.createTextNode(v.slice(i, m.index)));
      const c = chips[Number(m[1])];
      if (c && docIdValido(c.id)) {
        const sp = document.createElement("span");
        sp.className = "rt-doc-link";
        sp.setAttribute("data-doc-id", c.id);
        sp.textContent = c.titulo || "Material";
        frag.append(sp);
      } else if (c) frag.append(document.createTextNode(c.titulo || ""));
      i = m.index + m[0].length;
      pos = i;
    }
    const resto = document.createTextNode(v.slice(i));
    frag.append(resto);
    // O cursor estava neste texto: fica no mesmo ponto, contado a partir do fim do texto.
    if (cur && cur.n === t) caretEm = { n: resto, o: Math.max(0, cur.o - pos) };
    t.replaceWith(frag);
  }
  if (caretEm) { const rg = document.createRange(); rg.setStart(caretEm.n, Math.min(caretEm.o, caretEm.n.length)); rg.collapse(true); s.removeAllRanges(); s.addRange(rg); }
}

// ---------------------------------------------------------------- Etapa 4: inserir no ponto
// Bloco do 1º nível do editor que contém o ponto (o parágrafo, a lista, a tabela…); null se o ponto
// não está no editor.
function blocoDoTopo(ed, rg) {
  if (!rg || !ed.contains(rg.startContainer)) return null;
  let n = rg.startContainer;
  if (n === ed) return ed.childNodes[Math.max(0, rg.startOffset - 1)] || null;
  while (n && n.parentNode !== ed) n = n.parentNode;
  return n || null;
}
function cursorNoFimDe(no) {
  const s = getSelection(), rg = document.createRange();
  rg.selectNodeContents(no.nodeType === 1 && !/^(TABLE|UL|OL|HR)$/.test(no.tagName) ? no : no.parentNode);
  if (!(no.nodeType === 1 && !/^(TABLE|UL|OL|HR)$/.test(no.tagName))) { rg.setStartAfter(no); rg.setEndAfter(no); }
  rg.collapse(false);
  s.removeAllRanges(); s.addRange(rg);
}
// Conteúdo importado (parágrafos, listas, tabelas): entra DEPOIS do bloco do cursor; sem ponto
// válido, no fim. Devolve { noPonto, indice } (índice do 1º bloco inserido entre os filhos do editor).
export function inserirBlocosNoPonto(ed, html, rg) {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  const nos = [...tpl.content.childNodes];
  if (!nos.length) return { noPonto: false, indice: -1 };
  const bloco = blocoDoTopo(ed, rg);
  // Página vazia (só um <p><br></p>): o conteúdo ocupa o lugar dele.
  const vazio = (b) => b && b.nodeType === 1 && b.tagName === "P" && !b.textContent.replace(/\u200B/g, "").trim() && !b.querySelector("img, .rt-math, .rt-math-block, .rt-doc-link");
  if (bloco) bloco.after(...nos); else ed.append(...nos);
  if (!bloco && ed.childNodes.length === nos.length + 1 && vazio(ed.firstChild)) ed.firstChild.remove();
  cursorNoFimDe(nos[nos.length - 1]);
  return { noPonto: !!bloco, indice: [...ed.childNodes].indexOf(nos[0]) };
}
// Chip (em linha): entra NO cursor (seleção estendida: logo depois dela), seguido de um espaço para o
// cursor ter onde ficar; sem ponto válido, num parágrafo novo no fim.
export function inserirChipNoPonto(ed, id, titulo, rg) {
  const tpl = document.createElement("template");
  tpl.innerHTML = `<span class="rt-doc-link" data-doc-id=""></span>`;
  const chip = tpl.content.firstChild;
  chip.setAttribute("data-doc-id", id);
  chip.textContent = titulo || "Material";
  const esp = document.createTextNode("\u00a0");
  const noPonto = !!(rg && ed.contains(rg.startContainer));
  if (noPonto) {
    const r = rg.cloneRange();
    r.collapse(false);
    // Dentro de outra fórmula ou chip: logo depois dele.
    const dentro = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
    const obj = dentro && dentro.closest && dentro.closest(".rt-math, .rt-math-block, .rt-doc-link");
    if (obj && ed.contains(obj)) { r.setStartAfter(obj); r.collapse(true); }
    r.insertNode(esp);
    r.insertNode(chip);
    // Colado a uma palavra ou pontuação («cursor.[chip]»): um espaço antes, para o chip não encostar.
    const ant = chip.previousSibling;
    const txtAnt = ant && ant.nodeType === 3 ? ant.nodeValue : ant && ant.nodeType === 1 ? ant.textContent : "";
    if (txtAnt && !/[\s\u00a0\u200B]$/.test(txtAnt)) chip.before(document.createTextNode(" "));
  } else {
    const p = document.createElement("p");
    p.append(chip, esp);
    ed.append(p);
  }
  const s = getSelection(), c = document.createRange();
  c.setStart(esp, 1); c.collapse(true);
  s.removeAllRanges(); s.addRange(c);
  return { noPonto, chip };
}

// v0.27e: o aviso inicial da fórmula colada cabe numa linha ao lado de «Detalhes» até em 360 px
// (o e2e mede cada um); o texto completo fica no aviso que «Detalhes» abre.
export const AVISO_CURTO = {
  "fração": "Fração colada em linha.",
  matriz: "Matriz colada numa linha.",
  "sistema ou equações alinhadas": "Equações coladas em linha.",
  empilhado: "Índices da fórmula movidos.",
  chave: "Chave e rótulo em linha.",
  varios: "Fórmula colada com ajustes.",
};

// Frente 68 (B3/B4): `aoImportar(abrirArquivo)`, se dado, decide o que o botão «Importar arquivo» faz (o Caderno
// pergunta «Dos Materiais» ou «Do computador»; `abrirArquivo()` abre a janela de arquivos). `docs.menu(id)`, se
// dado, é o que o CLIQUE no atalho de material faz (o Caderno mostra «Ler e anotar» e «Gerar»); o Alt+Enter
// continua abrindo o material direto (`docs.abrir`).
export function ligarEditor(ed, barra, { aoMudar, docs = null, aoImportar = null } = {}) {
  // Enter cria <p> (o padrão do navegador é <div>, que embrulhava listas e quebrava os atalhos).
  ed.addEventListener("focus", () => { try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch (_) { /* navegador antigo */ } });
  // Etapa 4 (M5): o chip do material vinculado ganha contenteditable=false, papel de link e o título
  // atual a cada mudança (colagem, importação, desfazer). `docs`: { titulo(id), abrir(id) }.
  let imgSel = null; // imagem clicada: mostra o grupo de tamanho na barra
  const marcarImg = (im) => {
    ed.querySelectorAll("img[data-img-sel]").forEach((x) => x !== im && x.removeAttribute("data-img-sel"));
    imgSel = im || null;
    if (im) im.setAttribute("data-img-sel", "");
  };
  function imagemAtual() {
    if (imgSel && !ed.contains(imgSel)) imgSel = null;
    return imgSel;
  }
  const desenharDocs = () => { if (ed.querySelector(".rt-doc-link")) desenharChips(ed, docs && docs.titulo); };
  const mudou = () => { desenharDocs(); atualizarSeletorBloco(); aoMudar && aoMudar(); };
  desenharDocs();
  const hist = criarHistorico(ed, () => mudou());
  // Operação estrutural: estado de antes no histórico, operação, estado de depois.
  const op = (fn) => { hist.marco(); fn(); hist.marco(); mudou(); };
  const sel = barra && barra.querySelector("[data-rt-bloco]");
  function atualizarSeletorBloco() {
    if (!sel) return;
    const b = blocoAtual(ed);
    const t = b ? b.tagName.toLowerCase() : "p";
    sel.value = t === "blockquote" ? "quote" : t === "pre" ? "code" : t === "summary" ? "toggle" : ["h1", "h2", "h3"].includes(t) ? t : "p";
    // Frente 68 (A6/A7): grupos que só aparecem no contexto (cursor num Destaque; cursor numa tabela).
    if (barra) {
      // A barra é aderente (sticky): se os grupos de contexto mudarem a altura dela enquanto está presa no
      // topo, o texto logo abaixo ficaria coberto (ou sobraria um vão). Compensa a rolagem pela diferença.
      const h0 = barra.getBoundingClientRect().height, e0 = ed.getBoundingClientRect().top;
      const compensar = () => {
        const dh = barra.getBoundingClientRect().height - h0;
        if (Math.abs(dh) < 1) return;
        const falta = dh - (ed.getBoundingClientRect().top - e0);
        if (Math.abs(falta) < 1) return;
        for (let p = ed.parentElement; p && p !== document.body; p = p.parentElement) {
          const cs = getComputedStyle(p);
          if (/(auto|scroll)/.test(cs.overflowY) && p.scrollHeight > p.clientHeight + 1) { const a = p.scrollTop; p.scrollTop -= falta; if (p.scrollTop !== a) return; }
        }
        window.scrollBy(0, -falta);
      };
      const q = destaqueAtual(ed);
      const gD = barra.querySelector('[data-rt-ctx="destaque"]');
      if (gD) {
        const era = gD.hidden; gD.hidden = !q;
        const cor = q ? ((CORES_DESTAQUE.find(([n]) => n && q.classList.contains("rt-callout-" + n)) || ["verde"])[0]) : "";
        gD.querySelectorAll("[data-val]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.val === cor)));
        if (era && q) gD.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
      const gT = barra.querySelector('[data-rt-ctx="tabela"]');
      if (gT) { const era = gT.hidden; gT.hidden = !celulaAtual(ed); if (era && !gT.hidden) gT.scrollIntoView({ block: "nearest", inline: "nearest" }); }
      const gI = barra.querySelector('[data-rt-ctx="imagem"]');
      if (gI) {
        const im = imagemAtual(), era = gI.hidden; gI.hidden = !im;
        const tam = im ? (im.classList.contains("rt-img-p") ? "p" : im.classList.contains("rt-img-m") ? "m" : "g") : "";
        gI.querySelectorAll("[aria-pressed]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.rt === `img-${tam}`)));
        if (era && im) gI.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
      compensar();
    }
    // v0.24c: o seletor de tamanho mostra o tamanho ONDE está o cursor (antes voltava sempre a
    // «Letra normal», mesmo dentro de um trecho pequeno ou grande).
    const tamSel = barra && barra.querySelector("[data-rt-tam]");
    if (tamSel) {
      const s = getSelection();
      const rg = s.rangeCount ? s.getRangeAt(0) : null;
      let n = rg && ed.contains(rg.startContainer) ? rg.startContainer : null;
      // Seleção que começa num elemento (ex.: logo depois de aplicar o tamanho ela abraça o <span>):
      // desce ao filho onde ela começa.
      if (n && n.nodeType === 1 && n.childNodes[rg.startOffset]) n = n.childNodes[rg.startOffset];
      if (n && n.nodeType === 3) n = n.parentElement;
      const comTam = n && n.closest && n.closest(".rt-fs-p, .rt-fs-g, .rt-fs-gg");
      tamSel.value = comTam && ed.contains(comTam) ? (comTam.className.match(/rt-fs-(gg|g|p)/) || ["", ""])[1] : "";
    }
  }
  // Etapa 4 (M2): ponto do cursor para a importação. Vale o do momento do clique no botão (pointerdown)
  // ou o da saída do editor pelo teclado; foco em outro campo da página (título, busca) o descarta.
  let selImport = null;
  // F76: imagem na página. Converte tudo primeiro e insere de uma vez, no ponto guardado antes da janela de arquivos.
  async function inserirImagens(arquivos, rg) {
    const fs = [...(arquivos || [])].filter(ehImagem);
    if (!fs.length) return 0;
    const { toast, toastCarregando } = await import("./ui.js");
    const fim = toastCarregando(fs.length > 1 ? `Preparando ${fs.length} imagens…` : "Preparando a imagem…");
    const htmls = [], erros = [];
    try {
      for (const f of fs) {
        try {
          const nome = String(f.name || "").replace(/\.[a-z0-9]+$/i, "");
          htmls.push(`<p><img class="rt-img" src="${await imagemParaPagina(f)}" alt="${esc(!nome || /^image$/i.test(nome) ? "Imagem" : nome)}"></p>`);
        } catch (e) { erros.push(`“${f.name || "imagem"}”: ${(e && e.message) || "não consegui ler"}`); }
      }
    } finally { fim(); }
    if (htmls.length && ed.isConnected) {
      ed.focus({ preventScroll: true });
      op(() => {
        inserirBlocosNoPonto(ed, htmls.join(""), rg && ed.contains(rg.startContainer) ? rg : null);
        // Sempre há onde continuar escrevendo depois da imagem.
        const b = blocoDoTopo(ed, getSelection().rangeCount ? getSelection().getRangeAt(0) : null) || ed.lastChild;
        let prox = b && b.nextSibling;
        if (!prox) { prox = document.createElement("p"); prox.appendChild(document.createElement("br")); ed.append(prox); }
        const r = document.createRange(); r.setStart(prox, 0); r.collapse(true);
        const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      });
      const ims = ed.querySelectorAll("img"); ims.length && getSelection().anchorNode?.parentElement?.scrollIntoView?.({ block: "nearest" });
      import("./store.js").then((m) => avisarCompatibilidade(m.store && m.store.get ? m.store.get().config : null, "material")).catch(() => {});
    }
    if (erros.length) toast(`Não consegui pôr ${erros.join("; ")}.`, "erro", { duracao: 7000 });
    return htmls.length;
  }
  function escolherImagem() {
    const rg = selNoEditor() || (ultimaSel && ed.contains(ultimaSel.startContainer) ? ultimaSel : null);
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = "image/*"; inp.multiple = true; inp.hidden = true; inp.setAttribute("data-rt-imagem", "");
    document.body.appendChild(inp);
    const sair = () => inp.remove();
    inp.addEventListener("change", () => { inserirImagens(inp.files, rg); sair(); });
    inp.addEventListener("cancel", sair);
    inp.click();
  }
  ed._rtEscolherImagem = escolherImagem;
  ed.addEventListener("click", (e) => {
    const im = e.target && e.target.tagName === "IMG" && ed.contains(e.target) ? e.target : null;
    if (im === imgSel && !im) return;
    marcarImg(im);
    if (im) { const r = document.createRange(); r.selectNode(im); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
    atualizarSeletorBloco();
  });
  ed.addEventListener("keydown", (e) => { if (imgSel && !["Shift", "Control", "Alt", "Meta"].includes(e.key)) { marcarImg(null); setTimeout(atualizarSeletorBloco, 0); } });
  const selNoEditor = () => { const s = getSelection(); return s.rangeCount && ed.contains(s.anchorNode) && ed.contains(s.focusNode) ? s.getRangeAt(0).cloneRange() : null; };
  ed.addEventListener("focusout", () => { selImport = selNoEditor(); });
  const aoFocoFora = (ev) => {
    if (!ed.isConnected) { document.removeEventListener("focusin", aoFocoFora, true); return; }
    const t = ev.target;
    if (ed.contains(t) || (barra && barra.contains(t))) return;
    selImport = null;
  };
  document.addEventListener("focusin", aoFocoFora, true);
  let ultimaSel = null;
  const guardarUltimaSel = () => { const s = getSelection(); if (s.rangeCount && ed.contains(s.anchorNode)) ultimaSel = s.getRangeAt(0).cloneRange(); };
  if (barra) {
    barra.addEventListener("focusin", (ev) => { ev.target?.scrollIntoView?.({ block: "nearest", inline: "nearest" }); });
    const acionarBotaoBarra = (b) => {
      ed.focus();
      const s = getSelection();
      if (ultimaSel && !(s.rangeCount && ed.contains(s.anchorNode)) && ed.contains(ultimaSel.commonAncestorContainer)) {
        s.removeAllRanges();
        s.addRange(ultimaSel);
      }
      const cmd = b.dataset.rt;
      const val = b.dataset.val;
      if (cmd === "image") return escolherImagem();
      if (cmd.startsWith("img-")) {
        const im = imagemAtual();
        if (!im) return;
        return op(() => {
          if (cmd !== "img-excl") { im.classList.remove("rt-img-p", "rt-img-m"); if (cmd !== "img-g") im.classList.add("rt-" + cmd); return; }
          const pai = im.parentElement; marcarImg(null); im.remove();
          if (pai && pai !== ed && !pai.childNodes.length) pai.appendChild(document.createElement("br"));
        });
      }
      if (cmd === "math") return abrirMat(b);
      if (cmd === "undo") return hist.desfazer();
      if (cmd === "redo") return hist.refazer();
      if (cmd === "link") return pedirLink();
      op(() => {
        document.execCommand("styleWithCSS", false, false);
        if (cmd === "marca" || cmd === "cor") {
          // «Padrão» e «Sem grifo» têm valor vazio: tiram a cor/o grifo; os outros aplicam
          if (val) aplicarCorOuGrifo(ed, cmd, val);
          else { normalizarAoVivo(ed); removerCorOuGrifo(ed, cmd); }
        }
        else if (cmd in ALINHAMENTOS) alinhar(ed, cmd);
        else if (cmd === "recuo1") recuoPrimeiraLinha(ed);
        else if (cmd === "indent" || cmd === "outdent") recuarParagrafo(ed, cmd === "indent" ? 1 : -1);
        else if (BLOCOS.some((x) => x.id === cmd)) aplicarBloco(ed, cmd);
        else if (cmd === "removeFormat") limparFormatacao(ed);
        else if (cmd === "destaque-cor") corDoDestaque(ed, val);
        else if (cmd.startsWith("tab-")) operarTabela(ed, cmd);
        else document.execCommand(cmd, false, null);
      });
    };
    barra.querySelectorAll("[data-rt]").forEach((b) => {
      // A janela de arquivos só abre com segurança no «click» (no iPhone, o «mousedown» não vale como gesto).
      if (b.dataset.rt === "image") { b.addEventListener("mousedown", (ev) => ev.preventDefault()); b.addEventListener("click", () => acionarBotaoBarra(b)); return; }
      b.addEventListener("mousedown", (ev) => { ev.preventDefault(); acionarBotaoBarra(b); });
      b.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); acionarBotaoBarra(b); } });
    });
    sel && sel.addEventListener("change", () => op(() => aplicarBloco(ed, sel.value)));
    // Etapa 4 (M8): «Importar arquivo» pelo teclado (Enter e Espaço abrem o seletor, como no clipe do chat).
    const arqBtn = barra.querySelector("[data-rt-arquivo-btn]");
    if (arqBtn) {
      const inp = arqBtn.querySelector("input[type=file]");
      const abrirArquivo = () => { if (inp) inp.click(); };
      arqBtn.addEventListener("keydown", (ev) => {
        if (ev.key !== "Enter" && ev.key !== " ") return;
        ev.preventDefault();
        if (aoImportar) aoImportar(abrirArquivo); else abrirArquivo();
      });
      // O clique no rótulo abriria a janela de arquivos direto; com `aoImportar`, ele decide antes. O clique
      // que o próprio `abrirArquivo` dispara no <input> passa adiante.
      if (aoImportar) arqBtn.addEventListener("click", (ev) => { if (ev.target === inp) return; ev.preventDefault(); aoImportar(abrirArquivo); });
      // M2: guarda o ponto do cursor ANTES de o clique ou o toque tirarem a seleção do editor.
      arqBtn.addEventListener("pointerdown", () => { const r = selNoEditor(); if (r) selImport = r; });
    }
    // Tamanho: o <select> rouba a seleção do editor; guardamos o intervalo ao abrir e devolvemos.
    const tam = barra.querySelector("[data-rt-tam]");
    let guardado = null;
    tam && tam.addEventListener("mousedown", () => { const s = getSelection(); guardado = s.rangeCount && ed.contains(s.anchorNode) ? s.getRangeAt(0).cloneRange() : null; });
    tam && tam.addEventListener("change", () => {
      ed.focus();
      if (guardado) { const s = getSelection(); s.removeAllRanges(); s.addRange(guardado); }
      op(() => aplicarTamanho(ed, tam.value));
    });
  }
  // v0.24l: link pela janela do app (não a caixa nativa do navegador). Com o cursor num link,
  // edita o endereço; endereço vazio tira o link. «www.site» ganha o https:// sozinho.
  async function pedirLink() {
    const s0 = getSelection();
    const guardado = s0.rangeCount && ed.contains(s0.anchorNode) ? s0.getRangeAt(0).cloneRange() : null;
    let no = guardado && guardado.startContainer;
    if (no && no.nodeType === 3) no = no.parentNode;
    const atual = no && no.closest ? no.closest("a[href]") : null;
    const dentro = atual && ed.contains(atual) ? atual : null;
    const { pedirTexto, toast } = await import("./ui.js");
    const v = await pedirTexto(dentro ? "Endereço do link (apague para tirar o link):" : "Endereço do link:", { valor: dentro ? dentro.getAttribute("href") : "", placeholder: "https://…", rotuloOk: dentro ? "Salvar" : "Inserir" });
    if (v === null || v === undefined) return;
    let url = String(v).trim();
    if (/^www\./i.test(url)) url = "https://" + url;
    ed.focus();
    const s = getSelection();
    if (guardado) { s.removeAllRanges(); s.addRange(guardado); }
    op(() => {
      if (dentro) {
        if (!url) { const r = document.createRange(); r.selectNodeContents(dentro); s.removeAllRanges(); s.addRange(r); document.execCommand("unlink", false, null); return; }
        if (/^https?:\/\//i.test(url)) dentro.setAttribute("href", url);
        return;
      }
      if (!url) return;
      if (!/^https?:\/\//i.test(url)) { toast("Use um endereço que comece com https:// (ou www.).", "erro"); return; }
      const feito = s.isCollapsed ? document.execCommand("insertHTML", false, `<a href="${esc(url)}">${esc(url)}</a>&nbsp;`) : document.execCommand("createLink", false, url);
      // Sem foco na janela (voltou de outra), o comando pode ser recusado: monta o link direto.
      if (!feito && guardado && ed.contains(guardado.commonAncestorContainer)) {
        const a = document.createElement("a");
        a.setAttribute("href", url);
        if (guardado.collapsed) a.textContent = url; else a.appendChild(guardado.extractContents());
        guardado.insertNode(a);
      }
    });
  }
  // v0.24l: clicar num link do texto abre o navegador (no app e na versão web); Ctrl+K sobre ele edita.
  ed.addEventListener("click", (e) => {
    const a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a || !ed.contains(a) || e.defaultPrevented) return;
    const href = a.getAttribute("href") || "";
    if (!/^https?:\/\//i.test(href)) return;
    e.preventDefault();
    import("./abrir-link.js").then(({ abrirLinkExterno }) => abrirLinkExterno(href));
  });
  // ---------------------------------------------------------- expressão matemática (v0.27)
  // Painel junto do botão (ou do cursor, vindo do «/»): expoente e índice ligam/desligam como o
  // negrito (digita-se a base, liga x², digita o expoente, desliga), e os símbolos entram no
  // cursor. O painel fica aberto enquanto se digita a conta; Esc ou clique fora fecha.
  let painelMat = null;
  let selMat = null; // onde o cursor estava no editor (o painel pode ter o foco, no teclado)
  function guardarSelMat() { const s = getSelection(); if (s.rangeCount && ed.contains(s.anchorNode)) selMat = s.getRangeAt(0).cloneRange(); }
  function voltarAoEditor() {
    ed.focus();
    const s = getSelection();
    // Etapa 3: com o foco no campo LaTeX, ed.focus() põe o cursor no início do editor; por isso a
    // posição guardada ao abrir o painel vale sempre que ainda estiver no editor.
    if (selMat && ed.contains(selMat.startContainer)) { s.removeAllRanges(); s.addRange(selMat); }
  }
  function atualizarEstadoMat() {
    if (!painelMat) return;
    for (const b of painelMat.querySelectorAll("[data-mat]")) {
      let on = false;
      try { on = document.queryCommandState(b.dataset.mat === "sup" ? "superscript" : "subscript"); } catch (_) { /* navegador antigo */ }
      b.setAttribute("aria-pressed", String(!!on));
      b.classList.toggle("on", !!on);
    }
  }
  function foraDoMat(e) {
    if (!painelMat || painelMat.contains(e.target) || (e.target.closest && e.target.closest('[data-rt="math"]'))) return;
    fecharMat(false);
  }
  function fecharMat(devolver) {
    if (!painelMat) return;
    painelMat._rtSair && painelMat._rtSair();
    painelMat.remove();
    alvoMat = null;
    painelMat = null;
    document.removeEventListener("pointerdown", foraDoMat, true);
    barra && barra.querySelector('[data-rt="math"]')?.setAttribute("aria-expanded", "false");
    if (devolver) voltarAoEditor();
  }
  // Etapa 3: o painel Σ tem duas abas. «Fórmula» escreve LaTeX com prévia ao vivo (KaTeX) e modelos;
  // «Símbolos» é o painel de antes (expoente, índice e símbolos). `alvoMat`: a fórmula em edição.
  let alvoMat = null;
  const CHAVE_ABA_MAT = "mentor_rt_mat_aba_v1";
  function abrirMat(ancora, { focarPainel = false, alvo = null } = {}) {
    if (painelMat) { fecharMat(!alvo); if (!alvo) return; }
    guardarSelMat();
    alvoMat = alvo;
    let aba = alvo ? "formula" : (() => { try { return localStorage.getItem(CHAVE_ABA_MAT) || "formula"; } catch (_) { return "formula"; } })();
    const texInicial = alvo ? alvo.getAttribute("data-tex") || "" : "";
    const blocoInicial = alvo ? alvo.classList.contains("rt-math-block") : false;
    const p = document.createElement("div");
    p.className = "rt-mat";
    p.setAttribute("role", "dialog");
    p.setAttribute("aria-label", "Expressão matemática");
    p.innerHTML = `<div class="rt-mat-cab"><b>Expressão matemática</b><button type="button" class="rt-mat-x" data-mat-fechar aria-label="Fechar" title="Fechar (Esc)">${icone("x")}</button></div>
      <div class="rt-mat-abas" role="tablist" aria-label="Modo">
        <button type="button" role="tab" class="rt-mat-aba" data-aba="formula" id="rt-mat-aba-f" aria-controls="rt-mat-pf">Fórmula</button>
        <button type="button" role="tab" class="rt-mat-aba" data-aba="simbolos" id="rt-mat-aba-s" aria-controls="rt-mat-ps">Símbolos</button>
      </div>
      <div class="rt-mat-painel" data-painel="formula" role="tabpanel" id="rt-mat-pf" aria-labelledby="rt-mat-aba-f">
        <div class="rt-mat-modelos" role="group" aria-label="Modelos">${MODELOS_MAT.map((m, i) => `<button type="button" class="rt-mat-modelo" data-modelo="${i}" title="${esc(m.nome)}" aria-label="${esc(m.nome)}">${esc(m.rot)}</button>`).join("")}</div>
        <label class="rt-mat-rot" for="rt-mat-tex">LaTeX</label>
        <textarea id="rt-mat-tex" class="rt-mat-tex" rows="3" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="Ex.: \\frac{a+b}{c}">${esc(texInicial)}</textarea>
        <div class="rt-mat-previa" aria-live="polite" aria-label="Prévia"></div>
        <p class="rt-mat-msg" aria-live="polite"></p>
        <div class="rt-mat-linha">
          <div class="rt-mat-onde" role="radiogroup" aria-label="Posição">
            <button type="button" role="radio" class="rt-mat-onde-b" data-onde="linha">Em linha</button>
            <button type="button" role="radio" class="rt-mat-onde-b" data-onde="bloco">Em destaque</button>
          </div>
          <div class="rt-mat-acoes">
            ${alvo ? `<button type="button" class="btn ghost sm" data-mat-remover>Remover</button>` : ""}
            <button type="button" class="btn sm" data-mat-inserir>${alvo ? "Atualizar" : "Inserir"}</button>
          </div>
        </div>
      </div>
      <div class="rt-mat-painel" data-painel="simbolos" role="tabpanel" id="rt-mat-ps" aria-labelledby="rt-mat-aba-s">
        <div class="rt-mat-modos" role="group" aria-label="Posição do número">
          <button type="button" class="rt-mat-modo" data-mat="sup" aria-pressed="false" title="Expoente: liga e desliga (Ctrl + .)"><span class="rt-mat-ex" aria-hidden="true">x<sup>2</sup></span>Expoente</button>
          <button type="button" class="rt-mat-modo" data-mat="sub" aria-pressed="false" title="Índice: liga e desliga (Ctrl + ,)"><span class="rt-mat-ex" aria-hidden="true">x<sub>2</sub></span>Índice</button>
        </div>
        <div class="rt-mat-grade" role="group" aria-label="Símbolos">${SIMBOLOS_MAT.map(([c, nome]) => `<button type="button" class="rt-mat-sim" data-sim="${esc(c)}" title="${esc(nome)}" aria-label="${esc(nome)}">${esc(c)}</button>`).join("")}</div>
        <p class="rt-mat-dica">Expoente: digite a base, ligue <b>x²</b>, digite o número e desligue. Também vale com o trecho selecionado. <kbd>Ctrl</kbd> + <kbd>.</kbd> expoente · <kbd>Ctrl</kbd> + <kbd>,</kbd> índice</p>
      </div>`;
    document.body.appendChild(p);
    painelMat = p;
    ancora && ancora.setAttribute && ancora.setAttribute("aria-expanded", "true");
    const ta = p.querySelector(".rt-mat-tex");
    const previa = p.querySelector(".rt-mat-previa");
    const msg = p.querySelector(".rt-mat-msg");
    const btIns = p.querySelector("[data-mat-inserir]");
    let onde = blocoInicial ? "bloco" : "linha";
    const pintarOnde = () => p.querySelectorAll("[data-onde]").forEach((b) => { const on = b.dataset.onde === onde; b.setAttribute("aria-checked", String(on)); b.classList.toggle("on", on); });
    const pintarAba = () => {
      p.querySelectorAll("[data-aba]").forEach((b) => { const on = b.dataset.aba === aba; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; b.classList.toggle("on", on); });
      p.querySelectorAll("[data-painel]").forEach((x) => { x.hidden = x.dataset.painel !== aba; });
    };
    let tmPrev = null, vezPrev = 0;
    const atualizarPrevia = () => {
      const tex = ta.value;
      const minha = ++vezPrev;
      if (!tex.trim()) { previa.innerHTML = ""; msg.textContent = ""; btIns.disabled = true; return; }
      if (tex.length > MAX_TEX) { previa.innerHTML = ""; msg.textContent = `Até ${MAX_TEX} caracteres (agora: ${tex.length}).`; btIns.disabled = true; return; }
      carregarKatex().then((k) => {
        if (minha !== vezPrev || !painelMat) return;
        let html = "";
        try { html = k.renderToString(tex, { ...OPCOES_KATEX, displayMode: onde === "bloco" }); } catch (_) { html = ""; }
        const erro = !html || /class="katex-error"/.test(html);
        previa.innerHTML = erro ? "" : html;
        msg.textContent = erro ? "Fórmula com erro: confira o LaTeX." : "";
        btIns.disabled = erro;
      }).catch(() => { if (minha !== vezPrev) return; previa.textContent = ""; msg.textContent = "Prévia indisponível agora; a fórmula fica em linha até o desenho carregar."; btIns.disabled = false; });
    };
    pintarOnde(); pintarAba(); atualizarPrevia();
    // Junto do botão ou do cursor; nunca fora da janela (nem atrás do teclado do celular).
    const r = (ancora && ancora.getBoundingClientRect()) || (alvo && alvo.getBoundingClientRect()) || (selMat && selMat.getBoundingClientRect()) || ed.getBoundingClientRect();
    const pe = () => {
      const vv = window.visualViewport;
      const baseV = vv ? vv.offsetTop + vv.height : innerHeight;
      const nav = document.querySelector(".mobile-bottombar");
      const rn = nav && nav.getClientRects().length ? nav.getBoundingClientRect() : null;
      return Math.min(baseV, rn && rn.height ? rn.top : baseV) - 8;
    };
    const topoV = () => (window.visualViewport ? window.visualViewport.offsetTop : 0) + 8;
    const posicionar = () => {
      if (!painelMat) return;
      p.style.maxHeight = Math.max(160, pe() - topoV()) + "px";
      const w = p.offsetWidth || 320, h = p.offsetHeight || 300;
      const abaixo = r.bottom + 6 + h <= pe();
      let top = abaixo ? r.bottom + 6 : r.top - h - 6;
      top = Math.max(topoV(), Math.min(top, pe() - h));
      p.style.top = top + "px";
      p.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + "px";
    };
    posicionar();
    const aoVV = () => posicionar();
    window.visualViewport && window.visualViewport.addEventListener("resize", aoVV);
    p._rtSair = () => { window.visualViewport && window.visualViewport.removeEventListener("resize", aoVV); };
    atualizarEstadoMat();
    ta.addEventListener("input", () => { clearTimeout(tmPrev); tmPrev = setTimeout(atualizarPrevia, 120); });
    ta.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (!btIns.disabled) btIns.click(); }
    });
    // Clique no painel não tira o cursor do editor (mouse); no teclado o foco anda no painel.
    p.addEventListener("mousedown", (e) => { if (e.target.closest("button, summary") && !e.target.closest("[data-painel='formula']")) e.preventDefault(); });
    p.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.hasAttribute("data-mat-fechar")) return fecharMat(true);
      if (b.dataset.aba) { aba = b.dataset.aba; try { localStorage.setItem(CHAVE_ABA_MAT, aba); } catch (_) { /* sem armazenamento */ } pintarAba(); posicionar(); if (aba === "formula") ta.focus(); return; }
      if (b.dataset.onde) { onde = b.dataset.onde; pintarOnde(); atualizarPrevia(); return; }
      if (b.dataset.modelo != null) {
        const m = MODELOS_MAT[+b.dataset.modelo];
        const ini = ta.selectionStart ?? ta.value.length, fim = ta.selectionEnd ?? ini;
        ta.value = ta.value.slice(0, ini) + m.tex + ta.value.slice(fim);
        ta.focus();
        ta.setSelectionRange(ini + m.sel[0], ini + m.sel[0] + m.sel[1]); // o primeiro espaço do modelo, selecionado
        atualizarPrevia();
        return;
      }
      if (b.hasAttribute("data-mat-remover")) {
        const alvoX = alvoMat;
        fecharMat(false);
        if (alvoX && alvoX.isConnected) op(() => alvoX.remove());
        ed.focus();
        return;
      }
      if (b.hasAttribute("data-mat-inserir")) {
        const tex = ta.value.trim();
        if (!texValido(tex)) return;
        const html = noMatHTML(tex, onde === "bloco");
        const alvoX = alvoMat;
        fecharMat(false);
        if (alvoX && alvoX.isConnected) {
          op(() => { const t = document.createElement("template"); t.innerHTML = html; const novoNo = t.content.firstElementChild; alvoX.replaceWith(novoNo); });
        } else {
          voltarAoEditor();
          op(() => document.execCommand("insertHTML", false, onde === "bloco" ? protegerBlocoMat(html) : html + "​"));
          aoInserirFormula();
        }
        hidratarMat(ed);
        return;
      }
      const doTeclado = p.contains(document.activeElement);
      voltarAoEditor();
      if (b.dataset.mat) op(() => document.execCommand(b.dataset.mat === "sup" ? "superscript" : "subscript", false, null));
      else if (b.dataset.sim) op(() => document.execCommand("insertText", false, b.dataset.sim));
      guardarSelMat();
      atualizarEstadoMat();
      if (doTeclado) b.focus();
    });
    p.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return fecharMat(true); }
      if (e.target === ta) return;
      if (e.target.closest("[role='tablist']") && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
        e.preventDefault();
        aba = aba === "formula" ? "simbolos" : "formula";
        pintarAba();
        p.querySelector(`[data-aba="${aba}"]`).focus();
        return;
      }
      const bs = [...p.querySelectorAll("[data-painel='simbolos'] button")];
      const i = bs.indexOf(document.activeElement);
      if (i < 0) return;
      const passo = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 8, ArrowUp: -8 }[e.key];
      if (!passo) return;
      e.preventDefault();
      bs[Math.max(0, Math.min(bs.length - 1, i + passo))].focus();
    });
    document.addEventListener("pointerdown", foraDoMat, true);
    if (focarPainel || alvo) {
      if (aba === "formula") { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
      else p.querySelector("[data-mat]")?.focus();
    }
  }
  // ---- Etapa 3: a fórmula desenhada é um objeto só no editor.
  // Clique (ou Enter com ela focada) abre o painel na aba «Fórmula» com o LaTeX dela.
  const noMatDe = (n) => (n && n.nodeType === 1 && n.matches && n.matches(SELETOR_MAT) ? n : n && n.closest ? n.closest(SELETOR_MAT) : null);
  // Etapa 4: objeto inteiro do editor (fórmula ou chip de material) — apaga em um passo.
  const SELETOR_OBJ = `${SELETOR_MAT}, ${SELETOR_DOC}`;
  const noObjDe = (n) => (n && n.nodeType === 1 && n.matches && n.matches(SELETOR_OBJ) ? n : n && n.closest ? n.closest(SELETOR_OBJ) : null);
  const noDocDe = (n) => { const o = noObjDe(n); return o && o.matches(SELETOR_DOC) ? o : null; };
  ed.addEventListener("click", (e) => {
    const c = e.target.closest && e.target.closest(SELETOR_DOC);
    if (c && ed.contains(c)) { e.preventDefault(); const id = c.getAttribute("data-doc-id"); const pag = Number(c.getAttribute("data-doc-pag")) || null; if (pag && docs && docs.abrir) docs.abrir(id, pag); else if (docs && docs.menu) docs.menu(id, c); else if (docs && docs.abrir) docs.abrir(id); return; }
    const m = e.target.closest && e.target.closest(SELETOR_MAT);
    if (!m || !ed.contains(m)) return;
    e.preventDefault();
    abrirMat(null, { alvo: m });
  });
  // Chip junto do cursor (logo antes ou logo depois) ou selecionado: Alt+Enter o abre (M5).
  function chipNoCursor() {
    const s = getSelection();
    if (!s.rangeCount || !ed.contains(s.anchorNode)) return null;
    if (!s.isCollapsed) {
      const rg = s.getRangeAt(0);
      const c0 = noDocDe(rg.commonAncestorContainer.nodeType === 1 ? rg.commonAncestorContainer : rg.commonAncestorContainer.parentElement);
      if (c0) return c0;
      const frag = rg.cloneContents();
      const so = frag.querySelectorAll ? frag.querySelectorAll(SELETOR_DOC) : [];
      if (so.length === 1) return [...ed.querySelectorAll(SELETOR_DOC)].find((x) => rg.intersectsNode(x)) || null;
      return null;
    }
    return noDocDe(vizinhoObj(true)) || noDocDe(vizinhoObj(false)) || noDocDe(s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement);
  }
  ed.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || !e.altKey || e.ctrlKey || e.metaKey) return;
    const c = chipNoCursor();
    if (!c) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (docs && docs.abrir) docs.abrir(c.getAttribute("data-doc-id"), Number(c.getAttribute("data-doc-pag")) || null);
  });
  // Backspace logo depois da fórmula (ou Delete logo antes) apaga a fórmula inteira em UM passo do
  // histórico; Ctrl+Z a traz de volta.
  function vizinhoObj(paraTras) {
    const s = getSelection();
    if (!s.rangeCount || !s.isCollapsed) return null;
    let n = s.anchorNode, o = s.anchorOffset;
    if (!ed.contains(n)) return null;
    const pularVazios = (x, tras) => { while (x && x.nodeType === 3 && !x.nodeValue.replace(/\u200B/g, "").length) x = tras ? x.previousSibling : x.nextSibling; return x; };
    let cand = null;
    if (n.nodeType === 3) {
      const antes = n.nodeValue.slice(0, o).replace(/\u200B/g, ""), depois = n.nodeValue.slice(o).replace(/\u200B/g, "");
      if (paraTras && !antes.length) cand = pularVazios(n.previousSibling, true);
      if (!paraTras && !depois.length) cand = pularVazios(n.nextSibling, false);
    } else {
      cand = pularVazios(paraTras ? n.childNodes[o - 1] : n.childNodes[o], paraTras);
    }
    return noObjDe(cand);
  }
  ed.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Enter") { const m = noMatDe(document.activeElement); if (m && ed.contains(m)) { e.preventDefault(); abrirMat(null, { alvo: m }); } return; }
    if (e.key !== "Backspace" && e.key !== "Delete") return;
    const m = vizinhoObj(e.key === "Backspace");
    if (!m) return;
    e.preventDefault();
    op(() => {
      const pai = m.parentNode, prox = m.nextSibling;
      m.remove();
      const s = getSelection(), rg = document.createRange();
      if (prox && pai.contains(prox)) rg.setStartBefore(prox); else rg.setStart(pai, pai.childNodes.length);
      rg.collapse(true); s.removeAllRanges(); s.addRange(rg);
    });
  });
  // Copiar e recortar: o HTML vai leve (a fórmula colada em outra página do app continua desenhada)
  // e o texto puro leva o fallback linear (D-3c), legível em qualquer lugar.
  function aoCopiar(e, recortar) {
    const s = getSelection();
    if (!s.rangeCount || s.isCollapsed || !ed.contains(s.anchorNode)) return;
    const frag = s.getRangeAt(0).cloneContents();
    const d = document.createElement("div");
    d.appendChild(frag);
    // A seleção dentro de um desenho (parte do KaTeX) leva a fórmula inteira.
    const dentro = noMatDe(s.getRangeAt(0).commonAncestorContainer.nodeType === 1 ? s.getRangeAt(0).commonAncestorContainer : s.getRangeAt(0).commonAncestorContainer.parentElement);
    if (dentro) { d.innerHTML = ""; d.appendChild(dentro.cloneNode(true)); }
    // Etapa 5 (§13.3): seleção dentro de um complemento volta embrulhada nele (para levar o rótulo).
    const compl = !dentro && complementoDaSelecao(s.getRangeAt(0));
    if (compl && !d.querySelector("blockquote.rt-complemento")) { const b = document.createElement("blockquote"); b.className = "rt-complemento"; b.append(...d.childNodes); d.appendChild(b); }
    const temCompl = !!d.querySelector("blockquote.rt-complemento");
    if (!d.querySelector(".rt-math, .rt-math-block") && !temCompl) return; // sem fórmula nem complemento: o navegador copia sozinho
    matParaLeve(d);
    semZwsp(d); // o espaço invisível do «Padrão»/«Sem grifo» e o que segue a fórmula em linha não vão junto
    if (temCompl) rotularComplementos(d);
    e.preventDefault();
    e.clipboardData.setData("text/html", d.innerHTML);
    e.clipboardData.setData("text/plain", temCompl ? textoSimplesDaCopia(d) : (d.innerText || d.textContent || "").replace(/\u200B/g, ""));
    if (recortar) op(() => document.execCommand("delete"));
  }
  ed.addEventListener("copy", (e) => aoCopiar(e, false));
  ed.addEventListener("cut", (e) => aoCopiar(e, true));

  // Pelo menu «/» (teclado): o painel abre junto do cursor, já com o foco nele.
  ed._rtAbrirMat = () => setTimeout(() => abrirMat(null, { focarPainel: true }), 0);
  // Etapa 4: a importação (caderno) insere pelo histórico do editor e usa o ponto guardado (M2).
  ed._rtImport = {
    selecao: () => (selImport && ed.contains(selImport.startContainer) ? selImport : null),
    esquecer: () => { selImport = null; },
    // Devolve o ponto guardado antes de uma janela (a escolha da origem rouba o foco e o descartaria).
    guardar: (r) => { if (r && ed.contains(r.startContainer)) selImport = r; },
    inserirBlocos: (html, rg) => { let res = null; op(() => { res = inserirBlocosNoPonto(ed, html, rg); }); return res; },
    inserirImagens: (arquivos, rg) => inserirImagens(arquivos, rg),
    inserirChip: (id, titulo, rg) => { let res = null; op(() => { res = inserirChipNoPonto(ed, id, titulo, rg); }); return res; },
  };

  // Atalho de digitação recém-aplicado («* » virou lista): Backspace logo em seguida volta ao texto.
  let atalhoRecente = false;
  const NOME_ATALHO = { ul: "lista com tópicos", ol: "lista numerada", check: "lista de tarefas", quote: "citação", callout: "destaque", h1: "título", h2: "título", h3: "título" };
  function avisarAtalho(id) {
    let n = 0;
    try { n = Number(localStorage.getItem("mentor_rt_dica_atalho_v1")) || 0; } catch (_) { /* sem armazenamento */ }
    if (n >= 3) return;
    try { localStorage.setItem("mentor_rt_dica_atalho_v1", String(n + 1)); } catch (_) { /* sem armazenamento */ }
        import("./ui.js").then(({ toast }) => toast(`Virou ${NOME_ATALHO[id] || "outro bloco"}. Aperte Backspace para voltar ao que você digitou.`, "ok", { duracao: 4000, grupo: "editor", acaoLabel: "Entendi", onAcao: () => {} }));
  }

  ed.addEventListener("keydown", (e) => {
    if (estadoSlash && estadoSlash.tecla(e)) return;
    const mod = e.ctrlKey || e.metaKey;
    if (atalhoRecente && e.key === "Backspace" && !mod && !e.shiftKey && !e.altKey && getSelection().isCollapsed) {
      atalhoRecente = false;
      e.preventDefault();
      hist.desfazer(); // volta ao texto de antes do atalho («*»)…
      document.execCommand("insertText", false, " "); // …com o espaço que disparou o atalho
      return;
    }
    if (!["Shift", "Control", "Alt", "Meta"].includes(e.key)) atalhoRecente = false;
    if (e.key === "Escape" && painelMat) { e.preventDefault(); fecharMat(true); return; }
    // Expoente e índice (os atalhos do Google Docs): ligam/desligam como o negrito.
    if (mod && !e.shiftKey && !e.altKey && (e.key === "." || e.key === ",")) {
      e.preventDefault();
      op(() => document.execCommand(e.key === "." ? "superscript" : "subscript", false, null));
      atualizarEstadoMat();
      return;
    }
    // Desfazer/refazer pelo histórico do editor (Ctrl+Z; Ctrl+Y ou Ctrl+Shift+Z).
    if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) hist.refazer(); else hist.desfazer(); return; }
    if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); hist.refazer(); return; }
    if (e.key === "Tab") {
      const cel = celulaAtual(ed);
      if (cel) { e.preventDefault(); navegarTabela(ed, cel, e.shiftKey ? -1 : 1, op); return; }
      e.preventDefault(); op(() => recuarParagrafo(ed, e.shiftKey ? -1 : 1)); return;
    }
    if (mod && !e.altKey && e.key.toLowerCase() === "k") { e.preventDefault(); e.stopPropagation(); pedirLink(); return; }
    // Negrito/itálico/sublinhado pelo teclado também entram no histórico.
    if (mod && ["b", "i", "u"].includes(e.key.toLowerCase())) { e.preventDefault(); op(() => document.execCommand({ b: "bold", i: "italic", u: "underline" }[e.key.toLowerCase()], false, null)); return; }
    if (e.key === " ") {
      const b = blocoAtual(ed) || ed;
      const t = textoAteCursor(b);
      for (const [re, id] of ATALHOS) {
        if (re.test(t) && (b === ed || b.tagName === "P" || b.tagName === "DIV")) { e.preventDefault(); op(() => { apagarAntes(t.length); aplicarBloco(ed, id); }); atalhoRecente = true; avisarAtalho(id); return; }
      }
    }
    // v0.24 (K3): no bloco de código, Enter SAI (parágrafo novo abaixo) e Shift+Enter quebra a
    // linha dentro dele. Antes não havia como sair sem desfazer o bloco.
    if (e.key === "Enter") {
      const b0 = blocoAtual(ed);
      const pre = b0 && b0.closest && b0.closest("pre");
      if (pre && ed.contains(pre)) {
        e.preventDefault();
        if (e.shiftKey) op(() => document.execCommand("insertText", false, "\n"));
        else op(() => { const p = document.createElement("p"); p.appendChild(document.createElement("br")); pre.after(p); colocarCursorNoFim(p); });
        return;
      }
      // Enter no título de um bloco recolhível vai para o conteúdo dele (não cria outro título).
      if (b0 && b0.tagName === "SUMMARY" && !e.shiftKey) {
        e.preventDefault();
        const det = b0.parentElement; det.open = true;
        let alvo = b0.nextElementSibling;
        if (!alvo) { alvo = document.createElement("p"); alvo.appendChild(document.createElement("br")); det.appendChild(alvo); }
        colocarCursorNoFim(alvo);
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      const b = blocoAtual(ed);
      if (b && /^-{3,}$/.test((b.textContent || "").trim()) && b.tagName === "P") {
        e.preventDefault();
        op(() => {
          const hr = document.createElement("hr"), p = document.createElement("p");
          p.appendChild(document.createElement("br"));
          b.replaceWith(hr, p);
          colocarCursorNoFim(p);
        });
      }
    }
  });
  ed.addEventListener("input", (e) => {
    if (e.data === "/") {
      const b = blocoAtual(ed) || ed;
      const t = textoAteCursor(b);
      if (/(^|\s)\/$/.test(t)) abrirMenuSlash(ed, () => { hist.marco(); mudou(); }, () => hist.marco());
    } else if (estadoSlash) estadoSlash.texto();
    // Etapa 1B: o espaço de largura zero do «Padrão»/«Sem grifo» sai assim que há texto de verdade
    // ao lado dele; e cor/grifo que o navegador aplicou ao digitar viram classe na hora (D10).
    const sx = getSelection();
    const tn = sx.rangeCount && sx.anchorNode && sx.anchorNode.nodeType === 3 ? sx.anchorNode : null;
    if (tn && ed.contains(tn) && tn.nodeValue.includes(ZWSP) && tn.nodeValue.length > 1) {
      const off = sx.anchorOffset - (tn.nodeValue.slice(0, sx.anchorOffset).split(ZWSP).length - 1);
      tn.nodeValue = tn.nodeValue.replaceAll(ZWSP, "");
      sx.collapse(tn, Math.max(0, Math.min(off, tn.length)));
    }
    const bl = blocoAtual(ed);
    if (bl && bl.querySelector("font, [style*='color'], [style*='background']")) normalizarAoVivo(ed, [bl]);
    if (e.inputType !== "historyUndo" && e.inputType !== "historyRedo") hist.digitou();
    mudou();
  });
  // Copiar um trecho com o espaço de largura zero do «Padrão»/«Sem grifo»: o editor monta o que vai
  // para a área de transferência, sem ele. Sem esse caractere na seleção, a cópia é a do navegador.
  ed.addEventListener("copy", (e) => {
    const s = getSelection();
    if (e.defaultPrevented || !s.rangeCount || !e.clipboardData) return; // a cópia com fórmula já foi montada (aoCopiar)
    const frag = s.getRangeAt(0).cloneContents();
    const d = document.createElement("div");
    d.append(frag);
    if (!d.textContent.includes(ZWSP)) return;
    semZwsp(d);
    e.preventDefault();
    e.clipboardData.setData("text/html", d.innerHTML);
    e.clipboardData.setData("text/plain", s.toString().replaceAll(ZWSP, ""));
  });
  // Desfazer pelo menu do botão direito / menu Editar também usa o histórico do editor.
  ed.addEventListener("beforeinput", (e) => {
    if (e.inputType === "historyUndo") { e.preventDefault(); hist.desfazer(); }
    else if (e.inputType === "historyRedo") { e.preventDefault(); hist.refazer(); }
  });
  // v0.24 (G12): COLAR. Do Word/Excel/navegador vem HTML com estilos, classes «mso», comentários
  // condicionais e <o:p>. Limpamos aqui e inserimos só a estrutura (títulos, listas, negrito,
  // links e TABELAS, já com o estilo do editor). Texto puro segue o caminho normal.
  // v0.27b: texto puro com fórmula em LaTeX ($…$, \[…\]; é o que o «Copiar» do ChatGPT e do Gemini
  // dá) também é convertido; sem fórmula, o navegador cola sozinho.
  // Frente 67 (D-67i, junção O1 registrada desde a frente 59): colar MAIS DE UM BLOCO com o cursor no FIM de um
  // parágrafo não vazio juntava o 1º bloco colado ao parágrafo («Anotações.Bhaskara:»), num <span> sem classe.
  // Agora a colagem começa num parágrafo novo (e o <span> deixa de ser criado: medido no E2E da frente 67).
  // Uma linha só, ou colar no meio do texto, continua juntando (como em qualquer editor). Tudo dentro do mesmo
  // op(): um passo só de desfazer.
  function abrirParagrafoParaColagem(nBlocos) {
    if (nBlocos < 2) return;
    const sel = getSelection();
    if (!sel.rangeCount || !sel.isCollapsed) return;
    const r = sel.getRangeAt(0);
    let b = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
    while (b && b.parentElement !== ed) b = b.parentElement;
    if (!b || b.tagName !== "P" || !b.textContent.replace(/\u200b/g, "").trim()) return;
    const resto = document.createRange();
    resto.setStart(r.endContainer, r.endOffset);
    resto.setEnd(b, b.childNodes.length);
    if (resto.toString().replace(/\u200b/g, "").trim()) return; // cursor no meio: junta, como sempre
    const novo = document.createElement("p");
    novo.appendChild(document.createElement("br"));
    b.after(novo);
    const nr = document.createRange();
    nr.setStart(novo, 0);
    nr.collapse(true);
    sel.removeAllRanges();
    sel.addRange(nr);
  }
  // A colagem com fórmula deixava o cursor DENTRO da última fórmula (no texto-fonte, antes de ela ser desenhada);
  // ele passa para logo depois dela, que é o fim do trecho colado.
  function cursorAposFormula() {
    const sel = getSelection();
    const f = sel.focusNode;
    const el = f && (f.nodeType === 1 ? f : f.parentElement);
    const m = el && el.closest(".rt-math, .rt-math-block");
    if (!m || !ed.contains(m)) return;
    const r = document.createRange();
    r.setStartAfter(m);
    r.collapse(true);
    sel.removeAllRanges();
    sel.addRange(r);
  }
  const contarBlocosHTML = (h) => (String(h || "").match(/<(p|div|h[1-6]|ul|ol|blockquote|table|pre|hr)\b/gi) || []).length;
  ed.addEventListener("paste", (e) => {
    const dt = e.clipboardData;
    const htmlColado = dt && dt.getData("text/html");
    // Print ou imagem copiada: o navegador manda o arquivo (e às vezes um HTML só com o <img> do site).
    const imagens = dt ? [...(dt.files || [])].filter(ehImagem) : [];
    if (imagens.length && !(dt.getData("text/plain") || "").trim() && !textoDoHTML(htmlColado)) {
      e.preventDefault();
      inserirImagens(imagens, selNoEditor());
      return;
    }
    if (!htmlColado) {
      const txt = dt && dt.getData("text/plain");
      const comFormula = textoComFormulasParaHTML(txt, { desenhar: true });
      if (comFormula == null) return;
      e.preventDefault();
      const linhas = String(txt || "").split(/\r?\n/).filter((l) => l.trim()).length;
      op(() => { abrirParagrafoParaColagem(linhas); document.execCommand("insertHTML", false, protegerBlocoMat(comFormula)); cursorAposFormula(); });
      if (/rt-math/.test(comFormula)) aoInserirFormula();
      avisarFormaEmLinha(semFormulasDesenhadas(txt), formulasLongas(txt));
      return;
    }
    e.preventDefault();
    const limpo = limparColagem(htmlColado);
    // Etapa 4: o insertHTML do Chromium desfaz o <span> do chip (tira a classe e o data-doc-id e põe
    // estilo em linha). O chip passa como marca de texto e volta a ser chip no mesmo passo.
    const { html: semChips, chips } = chipsParaMarcas(limpo);
    op(() => { abrirParagrafoParaColagem(contarBlocosHTML(semChips)); document.execCommand("insertHTML", false, protegerBlocoMat(semChips)); if (chips.length) restaurarChips(ed, chips); cursorAposFormula(); });
    if (/rt-math/.test(limpo)) aoInserirFormula();
    // O aviso considera só o que ficou em linha: MathML com anotação LaTeX válida e nós do app
    // viraram fórmula desenhada e saem da conta.
    let longas = 0;
    const restoHTML = htmlColado
      .replace(/<math\b[\s\S]*?<\/math>/gi, (m) => {
        const an = m.match(/<annotation[^>]*encoding=["']application\/x-tex["'][^>]*>([\s\S]*?)<\/annotation>/i);
        if (!an) return m;
        const tex = an[1].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();
        if (tex.length > MAX_TEX) { longas++; return m; }
        return texValido(tex) ? " " : m;
      })
      .replace(/\sdata-tex="[^"]*"/g, "");
    avisarFormaEmLinha(restoHTML, longas);
  });
  // Etapa 3 (D-3f): a 1ª fórmula desenhada com a sync ligada mostra o aviso de compatibilidade.
  function aoInserirFormula() {
    import("./store.js").then((m) => avisarCompatibilidade(m.store && m.store.get ? m.store.get().config : null)).catch(() => avisarCompatibilidade(null));
  }
  // Fração, matriz ou sistema colados: diz o que mudou de forma (o resto da fórmula fica fiel).
  function avisarFormaEmLinha(fonte, longas = 0) {
    if (longas) import("./ui.js").then(({ toast }) => toast(longas > 1 ? `${longas} fórmulas longas demais (mais de ${MAX_TEX} caracteres) ficaram em linha.` : `Fórmula longa demais (mais de ${MAX_TEX} caracteres): ficou em linha.`, "ok", { duracao: 6000, grupo: "editor" }));
    const em = formulasEmLinha(fonte);
    if (!em.length) return;
    const partes = [];
    if (em.includes("fração")) partes.push("a fração ficou em linha, como (a + b)/c");
    const blocos = em.filter((x) => x === "matriz" || x === "sistema ou equações alinhadas");
    if (blocos.length) partes.push(`${blocos.map((x) => (x === "matriz" ? "a matriz" : "o sistema (ou as equações alinhadas)")).join(" e ")} ${blocos.length > 1 ? "ficaram" : "ficou"} numa linha só, com ponto e vírgula entre as linhas (o caderno ainda não desenha essas estruturas)`);
    if (em.includes("empilhado")) partes.push("o que estava escrito acima ou abaixo de um símbolo virou expoente, índice ou ficou lado a lado");
    if (em.includes("chave")) partes.push("a chave horizontal sobre ou sob o termo foi simplificada, e o rótulo dela, quando há, foi mantido entre colchetes depois do termo, como (a + b) [n]");
    // v0.27e (auditoria do #140): no celular o aviso completo ocupava ~200 px por 6 s sobre o caderno.
    // Agora o aviso é de uma linha, com «Detalhes» para quem quiser o texto completo; e a fórmula
    // recém-colada é trazida para cima do aviso, para não ficar escondida.
    const curto = em.length === 1 ? AVISO_CURTO[em[0]] : AVISO_CURTO.varios;
    const completo = `Fórmula colada: ${partes.join("; ")}. Confira se ficou legível.`;
    import("./ui.js").then(({ toast }) => {
      const t = toast(curto, "ok", { duracao: 5000, grupo: "editor", acaoLabel: "Detalhes", onAcao: () => mostrarAcimaDoAviso(toast(completo, "ok", { duracao: 15000, grupo: "editor", acaoLabel: "Entendi", onAcao: () => {} })) });
      mostrarAcimaDoAviso(t);
    });
  }
  // A fórmula recém-colada fica no ponto do cursor: se o aviso a cobre, rola até ela ficar acima dele.
  // Onde terminou a colagem, medido a partir do topo do editor: ao clicar «Detalhes» o cursor sai
  // do editor, e o bloco colado pode ser redesenhado; a distância ao topo continua valendo.
  let fimColagem = null;
  function mostrarAcimaDoAviso(aviso) {
    // Mede depois da entrada do aviso (ele sobe ao aparecer), com ele já no lugar final.
    setTimeout(() => {
      if (!aviso || !aviso.isConnected) return;
      // O caderno redesenha a página ao gravar com o foco fora do editor (o clique em «Detalhes»):
      // vale então o editor novo, do mesmo tipo, no lugar do antigo.
      const vivo = ed.isConnected ? ed : [...document.querySelectorAll(".rt-editor[contenteditable]")].find((e) => e.className === ed.className && e.getAttribute("aria-label") === ed.getAttribute("aria-label"));
      if (!vivo) return;
      const sel = getSelection();
      const topoEd = vivo.getBoundingClientRect().top;
      if (sel.rangeCount && vivo.contains(sel.anchorNode)) {
        let r = sel.getRangeAt(0).getBoundingClientRect();
        if (!r.height) { const el = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement; r = el.getBoundingClientRect(); }
        if (r.height) fimColagem = r.bottom - topoEd;
      }
      if (fimColagem == null) return;
      const r = { bottom: topoEd + fimColagem };
      const topoAviso = aviso.getBoundingClientRect().top;
      const sobra = r.bottom + 16 - topoAviso;
      if (sobra <= 0) return;
      let rolavel = vivo.parentElement;
      while (rolavel && rolavel !== document.body && !(rolavel.scrollHeight > rolavel.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(rolavel).overflowY))) rolavel = rolavel.parentElement;
      const alvo = rolavel && rolavel !== document.body ? rolavel : document.scrollingElement;
      // No fim do caderno não há o que rolar: uma folga no pé do editor, só enquanto houver aviso.
      const falta = sobra - (alvo.scrollHeight - alvo.clientHeight - alvo.scrollTop);
      if (falta > 0) {
        vivo.style.marginBottom = `${(parseFloat(vivo.style.marginBottom) || 0) + Math.ceil(falta) + 8}px`;
        const cont = aviso.parentElement;
        const obs = new MutationObserver(() => { if (!cont || !cont.querySelector('.toast[data-grupo="editor"]')) { vivo.style.marginBottom = ""; obs.disconnect(); } });
        if (cont) obs.observe(cont, { childList: true }); else setTimeout(() => { vivo.style.marginBottom = ""; }, 6000);
      }
      alvo.scrollBy({ top: sobra });
    }, 360);
  }
  ed.addEventListener("blur", () => setTimeout(() => { if (!ed.contains(document.activeElement)) fecharMenuSlash(); }, 150));
  // Lista de tarefas: o quadradinho é o ::before do <li> (clique na margem esquerda).
  // Frente 68 (A5): a caixa passou a 13 px. No mouse, vale a margem do item (até 22 px da borda). No toque,
  // um alvo de 44 × 44 centrado na caixa; entre itens vizinhos, vale a caixa mais próxima do toque.
  const caixaDoPonto = (e) => {
    const toque = matchMedia("(pointer: coarse)").matches;
    if (!toque) {
      const li = e.target.closest && e.target.closest("ul.rt-check > li");
      if (!li || e.target !== li) return null;
      return e.clientX - li.getBoundingClientRect().left <= 22 ? li : null;
    }
    let melhor = null, dist = Infinity;
    for (const li of ed.querySelectorAll("ul.rt-check > li")) {
      const r = li.getBoundingClientRect();
      const fs = parseFloat(getComputedStyle(li).fontSize) || 16;
      const cx = r.left + 2 + 6.5, cy = r.top + 0.3 * fs + 6.5;
      const dx = Math.abs(e.clientX - cx), dy = Math.abs(e.clientY - cy);
      if (dx <= 22 && dy <= 22 && dx + dy < dist) { melhor = li; dist = dx + dy; }
    }
    return melhor;
  };
  ed.addEventListener("mousedown", (e) => {
    const li = caixaDoPonto(e);
    if (li) { e.preventDefault(); op(() => li.classList.toggle("rt-ok")); }
  });
  ed.addEventListener("keyup", () => { guardarUltimaSel(); atualizarSeletorBloco(); });
  ed.addEventListener("mouseup", () => { guardarUltimaSel(); atualizarSeletorBloco(); });
  ed.addEventListener("focusout", guardarUltimaSel);
  // Painel de expressão aberto: acompanha o cursor (onde os símbolos entram e o estado do x²).
  const seguirMat = () => { if (painelMat) { guardarSelMat(); atualizarEstadoMat(); } };
  ed.addEventListener("keyup", seguirMat);
  ed.addEventListener("mouseup", seguirMat);
  ed.addEventListener("mousedown", () => { atalhoRecente = false; });
}

// HTML colado → estrutura limpa. Cores e realces viram as classes do editor quando casam com a
// paleta (normalizarCores); o resto de estilo cai.
const textoDoHTML = (h) => { if (!h) return ""; const t = document.createElement("template"); t.innerHTML = h; t.content.querySelectorAll("style, script, title").forEach((n) => n.remove()); return t.content.textContent.trim(); };
const COLAR_TAGS = /^(P|IMG|BR|H1|H2|H3|H4|H5|H6|UL|OL|LI|B|STRONG|I|EM|U|S|A|TABLE|THEAD|TBODY|TFOOT|TR|TH|TD|BLOCKQUOTE|PRE|CODE|HR|SUB|SUP|MARK|SPAN)$/;
export function limparColagem(html) {
  const tpl = document.createElement("template");
  const novoTpl = () => document.createElement("template");
  // v0.27b: equação do Word = OMML dentro de <!--[if gte msEquation 12]>, mais uma imagem de reserva
  // em <![if !msEquation]>. Antes os dois eram apagados e a equação sumia: agora o OMML vira texto
  // (colar-matematica.js) e só a reserva sai.
  let fonte = String(html || "").replace(/<!--\[if gte msEquation \d+\]>([\s\S]*?)<!\[endif\]-->/gi, (_, omml) => `<span data-formula>${ommlParaHTML(omml, novoTpl)}</span>`);
  fonte = removerBlocoCondicional(fonte, "!msEquation");
  tpl.innerHTML = fonte.replace(/<!--[\s\S]*?-->/g, "");
  // Restos de comentário condicional (<![if !vml]>) viram nós de comentário: saem também.
  const comentarios = document.createTreeWalker(tpl.content, NodeFilter.SHOW_COMMENT);
  const lixo = [];
  while (comentarios.nextNode()) lixo.push(comentarios.currentNode);
  lixo.forEach((n) => n.remove());
  // Etapa 3: fórmula do próprio app (copiada de outra página) volta a ser o nó leve, com o fallback
  // recalculado; e MathML com a anotação LaTeX (Wikipédia, páginas com KaTeX ou MathJax) vira
  // fórmula desenhada. Acima do limite, ou sem anotação, segue o caminho linear de antes.
  const noDe = (tex, bloco) => { const t = document.createElement("template"); t.innerHTML = noMatHTML(tex, bloco); return t.content; };
  tpl.content.querySelectorAll(".rt-math[data-tex], .rt-math-block[data-tex]").forEach((n) => {
    const tex = n.getAttribute("data-tex") || "";
    n.replaceWith(texValido(tex) ? noDe(tex, n.classList.contains("rt-math-block")) : document.createTextNode(n.textContent));
  });
  tpl.content.querySelectorAll("math").forEach((m) => {
    if (!m.isConnected && !tpl.content.contains(m)) return;
    const an = [...m.getElementsByTagName("annotation")].find((a) => (a.getAttribute("encoding") || "").toLowerCase() === "application/x-tex");
    const tex = an ? an.textContent.trim() : "";
    if (!texValido(tex)) return;
    const bloco = m.getAttribute("display") === "block" || !!m.closest(".katex-display, mjx-container[display='true']");
    const alvo = m.closest(".katex-display") || m.closest(".katex") || m.closest("mjx-container") || m;
    alvo.replaceWith(noDe(tex, bloco));
  });
  // KaTeX e MathJax trazem a fórmula duas vezes (MathML escondido + camada visual): fica a MathML,
  // convertida. Sem MathML (raro), a camada visual fica como está.
  tpl.content.querySelectorAll(".katex").forEach((k) => { if (k.querySelector("math")) k.querySelectorAll(".katex-html").forEach((n) => n.remove()); });
  tpl.content.querySelectorAll("mjx-container").forEach((c) => { if (c.querySelector("math")) c.querySelectorAll("mjx-math").forEach((n) => n.remove()); });
  tpl.content.querySelectorAll(".MathJax_Preview, .mwe-math-fallback-image-inline, .mwe-math-fallback-image-display").forEach((n) => n.remove());
  tpl.content.querySelectorAll("math").forEach((m) => {
    const s = document.createElement("span");
    s.innerHTML = mathmlParaHTML(m);
    m.replaceWith(s);
  });
  // Letras matemáticas (𝑥) viram letras comuns; parágrafo só de quebras de linha do código sai.
  const textos = document.createTreeWalker(tpl.content, NodeFilter.SHOW_TEXT);
  while (textos.nextNode()) { const t = textos.currentNode; if (/[\u{1D400}-\u{1D7FF}]/u.test(t.nodeValue)) t.nodeValue = normalizarLetrasMat(t.nodeValue); }
  tpl.content.querySelectorAll("style, script, meta, link, title, xml, o\\:p").forEach((n) => n.remove());
  normalizarCores(tpl.content);
  semZwsp(tpl.content);
  normalizarChips(tpl.content); // Etapa 4: o chip copiado de uma página do app volta como chip
  tirarRotulosCopiados(tpl.content); // Etapa 5 (§13.3): o rótulo copiado sai; a tela já o desenha
  for (const n of [...tpl.content.querySelectorAll("*")].reverse()) {
    const tag = n.tagName.toUpperCase();
    const noMat = n.hasAttribute("data-tex") && ((tag === "SPAN" && n.classList.contains("rt-math")) || (tag === "DIV" && n.classList.contains("rt-math-block")));
    // Só a imagem já guardada numa página (data:); a de um site ficaria presa ao site e à internet.
    if (tag === "IMG" && !RE_IMG_PAGINA.test(n.getAttribute("src") || "")) { n.remove(); continue; }
    if (!COLAR_TAGS.test(tag) && !noMat) { n.replaceWith(...n.childNodes); continue; }
    for (const at of [...n.attributes]) {
      const nome = at.name.toLowerCase();
      const fica = (nome === "href" && tag === "A") || ((nome === "src" || nome === "alt") && tag === "IMG") || ((nome === "colspan" || nome === "rowspan") && /^T[DH]$/.test(tag)) || (nome === "class" && /^rt-/.test(at.value)) || (nome === "data-tex" && noMat)
        || (nome === "data-doc-id" && tag === "SPAN" && n.classList.contains("rt-doc-link") && docIdValido(at.value))
        || (nome === "data-doc-pag" && tag === "SPAN" && n.classList.contains("rt-doc-link") && /^\d{1,5}$/.test(at.value));
      if (!fica) n.removeAttribute(at.name);
    }
    if (tag === "SPAN" && !n.attributes.length) n.replaceWith(...n.childNodes);
  }
  tpl.content.querySelectorAll("table").forEach((t) => t.classList.add("rt-tabela"));
  // Célula vazia do Word vem sem nada: o cursor não entra nela.
  tpl.content.querySelectorAll("td, th").forEach((c) => { if (!c.textContent.trim() && !c.querySelector("br")) c.appendChild(document.createElement("br")); });
  // Quebras de linha do código-fonte ENTRE os parágrafos (o Word separa cada <p> com «\n\n»): o
  // navegador as juntava num parágrafo novo, cheio de linhas em branco. O parágrafo vazio de verdade
  // do Word vem com &nbsp; e fica.
  for (const n of [...tpl.content.childNodes]) if (n.nodeType === 3 && /^[\r\n\t ]*$/.test(n.nodeValue) && n.nodeValue.includes("\n")) n.remove();
  const d = document.createElement("div");
  d.appendChild(tpl.content.cloneNode(true));
  return d.innerHTML;
}

// Tira um bloco <![if cond]> … <![endif]> do HTML do Word, contando os blocos aninhados
// (<![if !vml]> dentro de <![if !msEquation]>). O <![endif]--> de comentário não conta.
function removerBlocoCondicional(html, cond) {
  const abre = `<![if ${cond}]>`;
  let out = "";
  let i = 0;
  for (;;) {
    const a = html.indexOf(abre, i);
    if (a < 0) { out += html.slice(i); break; }
    out += html.slice(i, a);
    const re = /<!\[if [^\]]*\]>|<!\[endif\]>/g;
    re.lastIndex = a + abre.length;
    let prof = 1, m, j = html.length;
    while (prof && (m = re.exec(html))) { prof += m[0].startsWith("<![if") ? 1 : -1; if (!prof) j = re.lastIndex; }
    i = j;
  }
  return out;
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

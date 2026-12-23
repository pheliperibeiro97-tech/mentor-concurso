// Etapa 4 (M5) — material vinculado dentro da página: o «chip».
//
// Forma GRAVADA (banco, sync, busca, IA):   <span class="rt-doc-link" data-doc-id="doc_…">Título</span>
// O texto é o título do material no momento da gravação; é também o fallback para quem não desenha
// (versão antiga, busca, prévia). `contenteditable`, `role` e o rótulo acessível NUNCA vêm do HTML
// salvo: o sanitize os descarta, e é o editor que os põe ao desenhar (desenharChips), como a Etapa 3
// faz com a fórmula. O ícone é do CSS (::before), então não é gravado nem copiado.

export const DOC_ID_OK = /^[a-z0-9_-]{4,64}$/i;
export const SELETOR_DOC = "span.rt-doc-link[data-doc-id]";
export const docIdValido = (v) => typeof v === "string" && DOC_ID_OK.test(v);

const escH = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const chipHTML = (id, titulo) => `<span class="rt-doc-link" data-doc-id="${escH(id)}">${escH(titulo || "Material")}</span>`;

// Atributos que só existem no editor (nunca gravados).
const ATTRS_DESENHO = ["contenteditable", "role", "aria-label", "title", "tabindex", "data-tip", "data-excluido", "data-desenhado"];

// Desenha os chips de `raiz`: contenteditable=false (só dentro de um editor), papel de link, rótulo
// com o atalho e o título ATUAL do material (`tituloDe(id)` devolve null se ele foi excluído).
export function desenharChips(raiz, tituloDe) {
  if (!raiz || !raiz.querySelectorAll) return 0;
  let n = 0;
  for (const c of raiz.querySelectorAll(".rt-doc-link")) {
    const id = c.getAttribute("data-doc-id");
    if (c.tagName !== "SPAN" || !docIdValido(id)) continue;
    const t = tituloDe ? tituloDe(id) : null;
    // F74 E3: atalho para uma PÁGINA do material (bloco de grifos): o texto é «abrir na pág. N».
    const pag = /^\d{1,5}$/.test(c.getAttribute("data-doc-pag") || "") ? Number(c.getAttribute("data-doc-pag")) : null;
    const titulo = t || (pag ? "" : c.textContent) || "Material";
    const texto = pag ? `abrir na pág. ${pag}` : t;
    if (texto && c.textContent !== texto) c.textContent = texto;
    const noEditor = !!(c.parentElement && c.parentElement.closest('[contenteditable="true"]'));
    const rotulo = t ? (pag ? `Abrir ${titulo} na pág. ${pag}` : `Material: ${titulo} (Alt+Enter para abrir)`) : `Material excluído: ${titulo}`;
    if (noEditor && c.getAttribute("contenteditable") !== "false") c.setAttribute("contenteditable", "false");
    if (c.getAttribute("role") !== "link") c.setAttribute("role", "link");
    if (c.getAttribute("aria-label") !== rotulo) c.setAttribute("aria-label", rotulo);
    const dica = t ? (noEditor ? "Abrir o material (clique ou Alt+Enter)" : "Abrir o material") : "Este material foi excluído.";
    if (c.getAttribute("data-tip") !== dica) c.setAttribute("data-tip", dica);
    if (t) c.removeAttribute("data-excluido"); else c.setAttribute("data-excluido", "");
    n++;
  }
  return n;
}

// Volta cada chip à forma gravada (antes do sanitize): sem os atributos do editor, só o título.
export function chipParaLeve(raiz) {
  if (!raiz || !raiz.querySelectorAll) return;
  for (const c of raiz.querySelectorAll(".rt-doc-link")) {
    for (const a of ATTRS_DESENHO) c.removeAttribute(a);
    const t = c.textContent;
    if (c.childNodes.length !== 1 || c.firstChild.nodeType !== 3) c.textContent = t;
  }
}

// Usado pelo sanitize e pela colagem: chip válido fica (só com o texto); inválido vira texto comum.
export function normalizarChips(raiz) {
  if (!raiz || !raiz.querySelectorAll) return;
  for (const c of raiz.querySelectorAll(".rt-doc-link, [data-doc-id]")) {
    const id = c.getAttribute("data-doc-id");
    const ok = c.tagName === "SPAN" && c.classList.contains("rt-doc-link") && docIdValido(id);
    if (ok) { const t = c.textContent; c.textContent = t; continue; }
    c.removeAttribute("data-doc-id");
    c.classList.remove("rt-doc-link");
  }
}

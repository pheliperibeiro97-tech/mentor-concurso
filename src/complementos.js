// Etapa 5 (§12–§13): complementos da IA nos resumos.
// Um resumo pela IA tem duas camadas: o conteúdo do material (fiel à fonte) e os COMPLEMENTOS da IA
// (porquês, exemplos, contexto), guardados como <blockquote class="rt-complemento">. A tela desenha o
// rótulo «Complemento da IA · confira» pelo CSS (um por bloco); a impressão mostra uma legenda única.
// Este módulo cuida do que sai do app: o texto que vai para a IA (marcado, para não virar «material»),
// a conferência local (que ignora os complementos) e a cópia (que leva a identificação junto).
export const ROTULO_COMPLEMENTO = "Complemento da IA · confira";
export const MARCA_INI = "[Complemento da IA, não é do material]";
export const MARCA_FIM = "[fim do complemento]";
// Onda 4 (A10): o complemento é conhecimento e pode sustentar item; só não vira trecho citado do material.
export const REGRA_COMPLEMENTO =
  "Trechos entre «" + MARCA_INI + "» e «" + MARCA_FIM + "» foram escritos por uma IA como explicação e NÃO são " +
  "material original do aluno. São conhecimento e podem sustentar um item, " +
  "mas nunca os copie como trecho ou citação do material: quando o item se apoiar só neles, deixe o trecho vazio.";

const RE_ABRE = /<blockquote\b[^>]*\bclass="[^"]*\brt-complemento\b[^"]*"[^>]*>/gi;

// HTML com cada complemento entre os marcadores (o bloco vira citação comum, sem a classe).
export function marcarComplementos(html) {
  const h = String(html || "");
  if (!/rt-complemento/.test(h)) return h;
  let out = "", i = 0, m;
  RE_ABRE.lastIndex = 0;
  while ((m = RE_ABRE.exec(h))) {
    const re = /<(\/?)blockquote\b[^>]*>/gi;
    re.lastIndex = RE_ABRE.lastIndex;
    let prof = 1, t, fim = -1, fimAbre = -1;
    while ((t = re.exec(h))) { if (t[1]) { if (!--prof) { fimAbre = t.index; fim = re.lastIndex; break; } } else prof++; }
    if (fim < 0) break;
    out += h.slice(i, m.index) + `<p>${MARCA_INI}</p><blockquote>` + h.slice(RE_ABRE.lastIndex, fimAbre) + `</blockquote><p>${MARCA_FIM}</p>`;
    i = fim;
    RE_ABRE.lastIndex = fim;
  }
  return out + h.slice(i);
}

// Trecho cortado (busca, índice): se começa no meio de um complemento (o 1º marcador é o de fim), o de
// início volta no começo; se termina no meio (o último é o de início), o de fim vai no final. Assim a
// conferência e a regra do prompt continuam valendo para o pedaço de complemento que sobrou.
export function fecharMarcas(texto) {
  let s = String(texto || "");
  if (!s.includes(MARCA_INI) && !s.includes(MARCA_FIM)) return s;
  const i = s.indexOf(MARCA_INI), f = s.indexOf(MARCA_FIM);
  if (f >= 0 && (i < 0 || f < i)) s = MARCA_INI + " " + s;
  if (s.lastIndexOf(MARCA_INI) > s.lastIndexOf(MARCA_FIM)) s = s + " " + MARCA_FIM;
  return s;
}

// Texto (ou HTML) sem os trechos marcados: a conferência local de apoio usa só o material.
export function semComplementos(texto) {
  const s = fecharMarcas(texto);
  if (!s.includes(MARCA_INI)) return s;
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return s.replace(new RegExp(esc(MARCA_INI) + "[\\s\\S]*?(?:" + esc(MARCA_FIM) + "|$)", "g"), " ");
}

// Acrescenta a regra ao system quando algum texto do pedido tem complemento marcado.
export function comRegraComplemento(system, ...textos) {
  const tem = textos.some((t) => String(t || "").includes(MARCA_INI));
  return tem && !String(system || "").includes(REGRA_COMPLEMENTO) ? String(system || "") + "\n" + REGRA_COMPLEMENTO : system;
}

// ---- cópia e colagem (só no navegador) ----
// Põe o rótulo como texto no início de cada complemento da cópia (o CSS não vai junto).
export function rotularComplementos(raiz) {
  const bs = raiz.querySelectorAll("blockquote.rt-complemento");
  bs.forEach((b) => {
    if (b.querySelector(":scope > .rt-complemento-rotulo")) return;
    const p = document.createElement("p");
    p.className = "rt-complemento-rotulo";
    const i = document.createElement("i");
    i.textContent = ROTULO_COMPLEMENTO;
    p.appendChild(i);
    b.insertBefore(p, b.firstChild);
  });
  return bs.length;
}
// Texto simples da cópia: blocos em linhas próprias; o rótulo entre colchetes.
export function textoSimplesDaCopia(raiz) {
  const c = raiz.cloneNode(true);
  c.querySelectorAll(".rt-complemento-rotulo").forEach((p) => { p.textContent = `[${ROTULO_COMPLEMENTO}]`; });
  const html = c.innerHTML.replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr|\/blockquote)\b[^>]*>/gi, "\n").replace(/<[^>]+>/g, "");
  const t = document.createElement("textarea");
  t.innerHTML = html;
  return t.value.replace(/​/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
// Na colagem de volta (e ao salvar), o rótulo copiado sai: a tela já o desenha.
export function tirarRotulosCopiados(raiz) {
  raiz.querySelectorAll(".rt-complemento-rotulo").forEach((p) => p.remove());
  raiz.querySelectorAll("blockquote.rt-complemento").forEach((b) => {
    const p = b.firstElementChild;
    if (p && p.tagName === "P" && p.textContent.trim() === ROTULO_COMPLEMENTO) p.remove();
  });
}
// A seleção feita dentro de um complemento (sem pegar o bloco) volta embrulhada nele.
export function complementoDaSelecao(range) {
  const n = range.commonAncestorContainer;
  const el = n.nodeType === 1 ? n : n.parentElement;
  return el ? el.closest("blockquote.rt-complemento") : null;
}
// Conteúdo de uma seleção pronto para copiar com a identificação dos complementos, ou null se a
// seleção não envolve complemento (aí a cópia segue o caminho de sempre).
export function selecaoComComplementos(range) {
  const d = document.createElement("div");
  d.appendChild(range.cloneContents());
  const dentro = complementoDaSelecao(range);
  if (dentro && !d.querySelector("blockquote.rt-complemento")) {
    const b = document.createElement("blockquote");
    b.className = "rt-complemento";
    b.append(...d.childNodes);
    d.appendChild(b);
  }
  if (!d.querySelector("blockquote.rt-complemento")) return null;
  rotularComplementos(d);
  return d;
}

// Frente 63 (C5, achado (f) da frente 61): artigos que a FONTE tem e que o resumo cita só dentro de um
// complemento, nunca na camada do material. HEURÍSTICO: procura números de artigo («art. 399», «arts. 327 a
// 329»); não confere a regra. Usado na linha do relatório «Como este resumo foi feito» e no conferidor de teste.
const RE_COMPL_BLOCO = /<blockquote\b[^>]*\bclass="[^"]*\brt-complemento\b[^"]*"[^>]*>([\s\S]*?)<\/blockquote>/gi;
const textoPlano = (h) => String(h || "").replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr|\/blockquote)\b[^>]*>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/[ \t]+/g, " ");
export const artigosCitados = (s) => new Set([...String(s || "").matchAll(/\bart(?:igo)?s?\.?\s*(\d+)/gi)].map((m) => m[1]));
export const artigosDaFonte = (s) => {
  const r = artigosCitados(s);
  for (const m of String(s || "").matchAll(/\barts?\.?\s*(\d+)\s*(?:a|até)\s*(\d+)/gi)) for (let n = +m[1]; n <= +m[2] && n - m[1] < 200; n++) r.add(String(n));
  return r;
};
export function artigosSoNoComplemento(html, fonte) {
  const complementos = [];
  const material = String(html || "").replace(RE_COMPL_BLOCO, (_, d) => { complementos.push(d); return " "; });
  const fa = artigosDaFonte(fonte), am = artigosCitados(textoPlano(material));
  return [...artigosCitados(textoPlano(complementos.join(" ")))].filter((a) => fa.has(a) && !am.has(a)).sort((a, b) => a - b);
}

// Frente 67 (D-67g, resíduo i): marca CADA complemento que cita artigo da fonte que a camada do material não
// cita. O bloco ganha data-artigos-fonte="399 e 413" (e a classe rt-compl-fonte-varios quando são vários), e o
// CSS mostra, abaixo do texto, «O art. 413 também está no seu material.» (no plural: «Os arts. … também estão…»).
// Não muda o texto do resumo e não sai na impressão. HEURÍSTICO, como artigosSoNoComplemento (números de
// artigo). Só em resumos novos (sem migração). No máximo 6 artigos por bloco.
export const RE_ARTIGOS_FONTE = /^\d{1,4}(?:(?:, | e )\d{1,4}){0,5}$/;
export const listaArtigos = (ns) => (ns.length <= 1 ? ns.join("") : ns.slice(0, -1).join(", ") + " e " + ns[ns.length - 1]);
export function marcarArtigosDaFonte(html, fonte) {
  const h = String(html || "");
  const fa = artigosDaFonte(fonte);
  if (!fa.size) return h;
  const am = artigosCitados(textoPlano(h.replace(RE_COMPL_BLOCO, " ")));
  return h.replace(RE_COMPL_BLOCO, (bloco, dentro) => {
    const ns = [...artigosCitados(textoPlano(dentro))].filter((a) => fa.has(a) && !am.has(a)).sort((a, b) => a - b).slice(0, 6);
    if (!ns.length || /\bdata-artigos-fonte=/.test(bloco.slice(0, bloco.indexOf(">")))) return bloco;
    const abre = bloco.slice(0, bloco.indexOf(">"));
    const comClasse = ns.length > 1 ? abre.replace(/\bclass="([^"]*)"/, (_, c) => `class="${c} rt-compl-fonte-varios"`) : abre;
    return `${comClasse} data-artigos-fonte="${listaArtigos(ns)}"` + bloco.slice(bloco.indexOf(">"));
  });
}

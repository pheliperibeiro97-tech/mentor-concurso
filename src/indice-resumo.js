// ÍNDICE «NESTE RESUMO» (v0.24l).
//
// Montado na ABERTURA da página, a partir do que já está no texto: títulos (h1–h4) e blocos
// navegáveis: quadros (tabelas), exemplos, perguntas, mnemônicos («Para lembrar») e alertas
// («Atenção», «Importante», «Cuidado», «Pegadinha» e as caixas de destaque). Nada é gravado e o
// conteúdo NÃO muda: nenhum id ou atributo é posto no texto; o índice guarda referências aos
// elementos e é refeito quando o texto muda.
//
// Aparece só com 3 destinos ou mais; recolhido por padrão; não vai para a impressão (a impressão
// usa só o conteúdo da página). Ir até um destino o posiciona abaixo das barras fixas (a barra
// do editor, o topo do app), e títulos repetidos ganham «(2 de 3)».
import { icone } from "./icones.js";
import { esc } from "./util.js";

const GRUPOS = [
  ["quadro", "Quadros", "Quadro"],
  ["exemplo", "Exemplos", "Exemplo"],
  ["pergunta", "Perguntas", "Perguntas"],
  ["mnemonico", "Para lembrar", "Para lembrar"],
  ["alerta", "Atenção", "Alerta"],
];
export const MIN_DESTINOS = 3;

const txt = (el) => (el.textContent || "").replace(/\s+/g, " ").trim();

// Rótulo inicial em negrito («Exemplo:», «Atenção:»), se o bloco começar por ele.
function rotuloInicial(el) {
  const b = el.querySelector("b, strong");
  if (!b) return "";
  const r = document.createRange();
  r.setStart(el, 0);
  r.setEndBefore(b);
  if (r.toString().trim()) return "";
  return txt(b);
}
function classe(rot) {
  if (/^exemplos?\b/i.test(rot)) return "exemplo";
  if (/^(para lembrar|mnem[oô]nico)/i.test(rot)) return "mnemonico";
  if (/^(aten[cç][aã]o|importante|cuidado|pegadinha|alerta|observa[cç][aã]o)/i.test(rot)) return "alerta";
  return "";
}
const ehPerguntas = (t) => /perguntas|quest[õo]es para|teste-se|se testar|autoavalia/i.test(t);

// Lê o conteúdo e devolve { titulos: [{el, texto, nivel, rotulo}], grupos: {chave: [{el, secao}]}, total }.
export function destinosDoResumo(raiz) {
  const titulos = [];
  const grupos = Object.fromEntries(GRUPOS.map(([k]) => [k, []]));
  if (!raiz) return { titulos, grupos, total: 0 };
  let secao = "";
  const vistos = new Set();
  for (const el of raiz.querySelectorAll("h1, h2, h3, h4, table, blockquote, p, li")) {
    if (/^H[1-4]$/.test(el.tagName)) {
      const t = txt(el);
      if (!t) continue;
      secao = t;
      titulos.push({ el, texto: t, nivel: +el.tagName[1] });
      vistos.add(el);
      if (ehPerguntas(t)) grupos.pergunta.push({ el, secao: t });
      continue;
    }
    if (el.tagName === "TABLE") { grupos.quadro.push({ el, secao }); vistos.add(el); continue; }
    if (el.closest("table")) continue;
    // um bloco dentro de uma caixa já contada (o <p> do <blockquote>) não conta de novo
    const caixa = el.parentElement && el.parentElement.closest("blockquote");
    if (caixa && vistos.has(caixa)) continue;
    const rot = rotuloInicial(el);
    const k = classe(rot);
    if (k) { grupos[k].push({ el, secao }); vistos.add(el); continue; }
    if (el.tagName === "BLOCKQUOTE" && txt(el)) {
      const k2 = classe(rotuloInicial(el.firstElementChild || el)) || "alerta";
      grupos[k2].push({ el, secao }); vistos.add(el);
    }
  }
  // títulos repetidos: «(2 de 3)»
  const cont = new Map();
  for (const t of titulos) cont.set(t.texto.toLowerCase(), (cont.get(t.texto.toLowerCase()) || 0) + 1);
  const vez = new Map();
  for (const t of titulos) {
    const k = t.texto.toLowerCase(), n = cont.get(k);
    vez.set(k, (vez.get(k) || 0) + 1);
    t.rotulo = n > 1 ? `${t.texto} (${vez.get(k)} de ${n})` : t.texto;
  }
  return { titulos, grupos, total: vistos.size };
}

// HTML do painel (aberto ou não), com os destinos numerados na ordem: data-ind="t3" / "g:quadro:1".
function painelHTML(d) {
  const nivelMin = Math.min(...d.titulos.map((t) => t.nivel), 9);
  const tits = d.titulos.length
    ? `<ol class="ind-titulos">${d.titulos.map((t, i) => `<li class="ind-n${Math.min(3, t.nivel - nivelMin)}"><button type="button" class="ind-ir" data-ind="t${i}">${esc(t.rotulo)}</button></li>`).join("")}</ol>`
    : "";
  const blocos = GRUPOS.filter(([k]) => d.grupos[k].length).map(([k, nome, um]) => {
    const itens = d.grupos[k];
    return `<div class="ind-grupo"><span class="ind-grupo-rot">${esc(nome)}</span>${itens.map((x, i) => {
      const onde = x.secao ? `, em “${x.secao.slice(0, 80)}”` : "";
      return `<button type="button" class="ind-num" data-ind="g:${k}:${i}" aria-label="${esc(`${um} ${i + 1}${onde}`)}" data-tip="${esc(`${um} ${i + 1}${onde}`)}">${i + 1}</button>`;
    }).join("")}</div>`;
  }).join("");
  return `<nav class="ind-nav" aria-label="Índice da página">${tits}${blocos ? `<div class="ind-blocos">${blocos}</div>` : ""}</nav>`;
}

// Posiciona o destino abaixo do que estiver fixo/aderente sobre ele (barra do editor, topo do app).
export function rolarAte(el) {
  if (!el || !el.isConnected) return;
  el.scrollIntoView({ block: "start", behavior: "instant" });
  for (let i = 0; i < 4; i++) {
    const r = el.getBoundingClientRect();
    const x = Math.min(Math.max(r.left + 8, 1), innerWidth - 2);
    let cobre = 0;
    for (const y of [r.top + 2, r.top + Math.min(12, r.height / 2)]) {
      if (y < 0 || y > innerHeight) continue;
      let topo = document.elementFromPoint(x, y);
      if (!topo || el === topo || el.contains(topo) || topo.contains(el)) continue;
      // sobe até o elemento fixo/aderente que está por cima
      while (topo && topo !== document.body && !/^(sticky|fixed)$/.test(getComputedStyle(topo).position)) topo = topo.parentElement;
      if (topo && topo !== document.body) cobre = Math.max(cobre, topo.getBoundingClientRect().bottom);
    }
    const falta = (cobre ? cobre + 10 : r.top < 0 ? 10 : 0) - r.top;
    if (falta <= 1) break;
    rolarPor(el, -falta);
  }
}
function rolarPor(el, dy) {
  let p = el.parentElement;
  while (p && p !== document.body) {
    const cs = getComputedStyle(p);
    if (/(auto|scroll)/.test(cs.overflowY) && p.scrollHeight > p.clientHeight + 1) {
      const antes = p.scrollTop; p.scrollTop += dy;
      if (p.scrollTop !== antes) return;
    }
    p = p.parentElement;
  }
  window.scrollBy(0, dy);
}

// Liga o índice ao contêiner `<details class="cad-indice">` e ao conteúdo. Devolve { atualizar }.
// Em conteúdo editável, ir a um destino põe o cursor no começo dele (o teclado continua de lá);
// em leitura, foca o destino sem marcar o texto. O anúncio vai para a região viva do índice.
export function ligarIndice(det, conteudo) {
  if (!det || !conteudo) return { atualizar() {} };
  let d = { titulos: [], grupos: {}, total: 0 };
  const sumario = det.querySelector("summary");
  const corpo = det.querySelector("[data-ind-corpo]");
  const vivo = det.querySelector("[data-ind-vivo]");
  const montar = () => {
    d = destinosDoResumo(conteudo);
    det.hidden = d.total < MIN_DESTINOS;
    if (det.hidden) { det.open = false; return; }
    // Frente 68 (B2): «Neste resumo» não dizia o que era; agora «Índice da página», com dica.
    sumario.innerHTML = `${icone("list-tree")} Índice da página <span class="ind-qtd">${d.total}</span>`;
    sumario.setAttribute("data-tip", "Atalhos para os títulos e quadros desta página");
    if (det.open) corpo.innerHTML = painelHTML(d);
  };
  det.addEventListener("toggle", () => { if (det.open) corpo.innerHTML = painelHTML(d); });
  corpo.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ind]");
    if (!b) return;
    const k = b.getAttribute("data-ind");
    let alvo = null, nome = "";
    if (k[0] === "t") { const t = d.titulos[+k.slice(1)]; alvo = t && t.el; nome = t ? t.rotulo : ""; }
    else { const [, g, i] = k.split(":"); const x = (d.grupos[g] || [])[+i]; alvo = x && x.el; nome = b.getAttribute("aria-label") || ""; }
    if (!alvo || !alvo.isConnected) { montar(); return; }
    rolarAte(alvo);
    if (conteudo.isContentEditable) {
      const pos = alvo.tagName === "TABLE" ? alvo.querySelector("th, td") || alvo : alvo;
      conteudo.focus({ preventScroll: true });
      const r = document.createRange(); r.selectNodeContents(pos); r.collapse(true);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    }
    if (vivo) vivo.textContent = `Indo para: ${nome}`;
  });
  montar();
  return { atualizar: montar };
}

export function indiceHTML() {
  return `<details class="cad-indice" hidden><summary></summary><div data-ind-corpo></div><span class="sr-only" data-ind-vivo aria-live="polite"></span></details>`;
}

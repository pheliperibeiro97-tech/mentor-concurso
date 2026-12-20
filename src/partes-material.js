// DE QUE PARTE DO MATERIAL SAEM AS QUESTÕES. Cada pedido à IA lê até 6.000 caracteres; o material
// mediano tem 160 mil. Antes ia sempre o começo, muitas vezes o sumário. Aqui o código (não a IA) tira o
// sumário, divide o resto em partes e escolhe partes distantes entre si, de preferência ainda não usadas.
// O que já foi usado sai das próprias questões guardadas (o `trecho` de apoio): nada novo é gravado.
// Puro: usado pelo store, por fontes-multi e pelos testes.
import { temTeoria } from "./questoes-reais.js";
import { pontuar } from "./relevancia.js";

// Partes por lote (um pedido à IA para cada): espalha as 5 questões do padrão e cabe na chave gratuita.
export const MAX_PARTES = 10; // Onda 4 (5.3): eram 5 (com 6.000 cada, a IA via no máximo 30 mil do material)

// ---------- sumário ----------
const CABECALHO = /^(sum[áa]rio|[íi]ndice|conte[úu]do program[áa]tico)(\s+(geral|anal[íi]tico))?\s*:?$/i;
const PONTILHADO = /(?:[.…_]\s?){5,}\s*\d{0,4}$/;
const NUM_PAGINA = /^\d{1,2}(?:\.\d{1,2})*[.)]?\s+\d{1,4}$/; // «11.6.3 67»: o PDF separou o título
const TITULO_PAGINA = /^(?!(?:arts?|s[úu]mulas?|temas?|leis?|enunciados?)\b)(?:[\dIVX]+(?:\.\d+)*[.)]?\s+)?\p{L}[^.;:!?]{2,90}\s\d{1,4}$/iu;
const TITULO_NUMERADO = /^\d{1,2}(?:\.\d{1,2})*[.)]{0,2}\s+\p{Lu}[^;!?]{1,100}[^.;:!?]$/u;

export function semSumario(texto) {
  const linhas = String(texto || "").split("\n"), L = linhas.map((l) => l.trim());
  const vezes = new Map();
  for (const l of L) if (l) vezes.set(l, (vezes.get(l) || 0) + 1);
  const forte = (l) => PONTILHADO.test(l) || NUM_PAGINA.test(l);
  const sai = new Set();
  // Com cabeçalho: sai enquanto parecer entrada, ou título que volta a aparecer adiante, no corpo.
  L.forEach((l, i) => {
    if (!CABECALHO.test(l)) return;
    let j = i + 1, n = 0;
    const vistos = new Set();
    for (; j < L.length; j++) {
      if (!L[j]) continue;
      // O título que se repete dentro da sequência já é o do corpo.
      if (vistos.has(L[j])) break;
      vistos.add(L[j]);
      if (!(forte(L[j]) || TITULO_PAGINA.test(L[j]) || TITULO_NUMERADO.test(L[j]) || (L[j].length <= 90 && vezes.get(L[j]) === 2 && !/[.;:]$/.test(L[j])))) break;
      n++;
    }
    if (n >= 2) for (let k = i; k < j; k++) sai.add(k);
  });
  // Sem cabeçalho: sequência de linhas pontilhadas (3) ou de «Título 12» (5), com até 2 intrusas.
  for (const [entrada, minimo] of [[forte, 3], [(l) => forte(l) || TITULO_PAGINA.test(l), 5]]) {
    let ini = -1, fim = -1, n = 0, vao = 0;
    const fechar = () => { if (n >= minimo) for (let k = ini; k <= fim; k++) sai.add(k); ini = -1; n = 0; vao = 0; };
    L.forEach((l, i) => {
      if (!l) return;
      if (entrada(l)) { if (ini < 0) ini = i; fim = i; n++; vao = 0; } else if (ini >= 0 && (++vao > 2 || l.length > 90)) fechar();
    });
    fechar();
  }
  return sai.size ? linhas.filter((_, i) => !sai.has(i)).join("\n").replace(/\n{3,}/g, "\n\n").trim() : String(texto || "");
}

// ---------- divisão ----------
// Cobre o texto inteiro, sem sobra nem sobreposição. Corta, na ordem de preferência: antes de um título
// numerado, entre parágrafos, entre linhas, depois de ponto.
export function dividir(texto, max) {
  const t = String(texto || "").trim(), out = [];
  let i = 0;
  while (t.length - i > max) {
    const resta = t.length - i;
    const ate = resta < max * 2 ? Math.ceil(resta / 2) + Math.floor(max * 0.1) : max; // as duas últimas por igual
    const teto = Math.min(ate, max), min = Math.floor(teto * 0.6), j = t.slice(i, i + teto);
    let corte = -1;
    for (const re of [/\n(?=\d{1,2}(?:\.\d{1,2})+\.?\s+\p{Lu})/gu, /\n\s*\n/g, /[.;:!?]\n/g, /\n/g, /[.!?]\s/g, /\s/g]) {
      for (const m of j.matchAll(re)) if (m.index >= min) corte = m.index + m[0].length;
      if (corte > 0) break;
    }
    if (corte <= 0) corte = teto;
    out.push(t.slice(i, i + corte));
    i += corte;
  }
  if (i < t.length) out.push(t.slice(i));
  return out;
}

// ---------- o que já foi usado ----------
const compacto = (t) => String(t || "").normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
// Quantas questões guardadas saíram de cada parte, pelo trecho de apoio. O começo do trecho decide; se
// ele não aparece (cópia com deslize), o fim.
export function usosPorParte(partes, questoes) {
  const usos = partes.map(() => 0), fins = [];
  let tudo = "";
  for (const p of partes) { tudo += compacto(p); fins.push(tudo.length); }
  for (const q of questoes || []) {
    const c = compacto(q && q.trecho);
    if (c.length < 20) continue;
    let em = tudo.indexOf(c.slice(0, 50));
    if (em < 0) em = tudo.indexOf(c.slice(-50));
    if (em >= 0) usos[fins.findIndex((f) => em < f)]++;
  }
  return usos;
}

// ---------- sinal fraco de questão ----------
// Frases comuns em enunciado, mas que a teoria também usa: não bastam para cortar. A parte que as tem
// perde a vez para outra do mesmo material.
const FRACO = /\b(assinale|marque a|julgue)\b|\b(in)?corret[ao]s?( o que se afirma| afirmar)[^.]{0,60}[:.]?$|\b(ness[ea]|diante dess[ea]) (caso|situação|hipótese)( hipotétic[ao])?,[^.]{0,200}[:?]$|\b(qual|quais) d[ao]s\b[^.?]{5,200}\?$/im;
export const pareceQuestao = (t) => FRACO.test(String(t || ""));

// ---------- escolha ----------
// `k` índices em ordem. Critério, nesta ordem:
//  1. parte sem teoria (capa, links) só se não houver outra;
//  2. com `termos` (do tópico pedido) que casam com alguma parte: SÓ as partes que falam dele (pode voltar
//     menos que `k`: quem chama divide as questões entre elas); sem casamento, todas as partes;
//  3. as menos usadas (sinal fraco de questão vale um uso);
//  4. no mesmo uso: com termos, as que mais falam do tópico; sem termos, espalhadas do começo ao fim.
// Partes que não entram neste lote não são descartadas: ficam menos usadas e vêm antes no próximo.
export function escolherPartes(partes, k, questoes = [], termos = []) {
  const usos = usosPorParte(partes, questoes);
  const nota = partes.map((p) => (termos.length ? pontuar(p, termos) : 0));
  const relevancia = nota.some((x) => x > 0);
  const niveis = new Map();
  partes.forEach((p, i) => {
    const v = temTeoria(p) ? usos[i] + (pareceQuestao(p) ? 1 : 0) + (relevancia && !nota[i] ? 1000 : 0) : Infinity;
    if (!niveis.has(v)) niveis.set(v, []);
    niveis.get(v).push(i);
  });
  const sel = [];
  for (const v of [...niveis.keys()].sort((a, b) => a - b)) {
    if ((v === Infinity || (relevancia && v >= 1000)) && sel.length) break;
    const g = niveis.get(v), falta = k - sel.length;
    if (falta <= 0) break;
    if (g.length <= falta) sel.push(...g);
    else if (relevancia) sel.push(...[...g].sort((a, b) => nota[b] - nota[a] || a - b).slice(0, falta));
    else for (let i = 0; i < falta; i++) sel.push(g[Math.floor(((i + 0.5) * g.length) / falta)]);
  }
  return sel.sort((a, b) => a - b);
}
// Houve tópico que casou com alguma parte? (diz à tela por que estas partes e não outras)
export const escolhaPorTopico = (partes, termos) => !!termos.length && partes.some((p) => pontuar(p, termos) > 0);

// BUSCA LEXICAL por página + fusão com a semântica (Onda 2 da reconstrução, 29/11/2026).
//
// Puro: recebe páginas e devolve resultados. Quem monta as páginas e guarda o índice é o store.
//
// Por que existe (achado A3): quando havia índice semântico, `recuperarTrechos` JOGAVA FORA a
// busca textual dos materiais e ficava só com a semântica — que cobria 2 dos 496 materiais. O
// chat dizia "baseado nos seus materiais" sem ter olhado para eles. E a busca textual que
// existia pontuava o MATERIAL inteiro (quantas palavras aparecem em algum lugar das 700
// páginas), devolvia a primeira frase com uma palavra e nenhuma página.
//
// Agora:
//   - índice invertido por PÁGINA (BM25), montado uma vez por sessão. Medido com a biblioteca
//     real (58.764 páginas, 118 M caracteres): busca em 2–19 ms;
//   - referência jurídica na pergunta (súmula, artigo, tema, informativo, lei) e expressão entre
//     aspas são conferidas LITERALMENTE no texto da página, e a página que cita vem antes —
//     "Súmula 385" não pode empatar com uma página que só tem o número 385 solto;
//   - o trecho devolvido é a janela da página com mais termos da pergunta, com o número da
//     página, para a citação abrir no lugar certo;
//   - a semântica, quando existe, é FUNDIDA (RRF), nunca substitui.

// ---- texto ---------------------------------------------------------------------------------
export const dobrar = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

// Palavras que aparecem em quase toda página e não distinguem nada. Tirá-las do índice corta a
// memória (são as listas mais longas) sem mudar o ranking (o IDF delas já é quase zero).
const VAZIAS = new Set(("de da do das dos a o as os e em no na nos nas um uma uns umas para por pelo pela pelos pelas com sem que se ao aos " +
  "como mais mas ou ser sua seu suas seus sao foi ha nao este esta isso esse essa entre sobre quando qual quais tambem ja so pode deve " +
  "art arts paragrafo inciso alinea lei").split(" "));
// "art", "lei" etc. são vazias como PALAVRA solta (aparecem em milhares de páginas), mas a
// referência inteira ("art. 300", "Lei 8.078") é tratada à parte, literalmente.

export function tokens(s) {
  const out = [];
  for (const w of dobrar(s).match(/[a-z0-9]+/g) || []) {
    if (w.length < 2 || VAZIAS.has(w)) continue;
    out.push(w);
  }
  return out;
}

// ---- referências jurídicas -----------------------------------------------------------------
// Cada uma vira uma expressão regular aplicada ao texto ORIGINAL da página (com acentos e
// pontuação), tolerante às grafias comuns: "Súmula 385", "súmula nº 385", "Sum. 385 do STJ";
// "art. 300", "artigo 300"; "Tema 1.199"; "Lei 8.078/90", "Lei nº 8.078".
const num = (n) => String(n).replace(/\D/g, "").replace(/\B(?=(\d{3})+(?!\d))/g, "\\.?");
export function referenciasDaPergunta(q) {
  const s = String(q || "");
  const refs = [];
  const add = (rotulo, re) => refs.push({ rotulo, re });
  let m;
  const rSum = /s[uú]m(?:ula)?\.?\s*(vinculante\s*)?(?:n[º°o.]*\s*)?(\d{1,4})/gi;
  while ((m = rSum.exec(s))) add(`Súmula ${m[1] ? "Vinculante " : ""}${m[2]}`, new RegExp(`s[uú]m(?:ula)?\\.?\\s*${m[1] ? "vinculante\\s*" : "(?:vinculante\\s*)?"}(?:n[º°o.]*\\s*)?${num(m[2])}(?!\\d)`, "i"));
  const rArt = /\bart(?:igo)?s?\.?\s*(\d{1,3}\.\d{3}(?!\d)|\d{1,4})\s*(?:[º°o])?(?:\s*[-–]\s*([a-z]))?/gi;
  while ((m = rArt.exec(s))) add(`art. ${m[1]}${m[2] ? "-" + m[2].toUpperCase() : ""}`, new RegExp(`\\bart(?:igo)?s?\\.?\\s*${num(m[1])}\\s*(?:[º°o])?${m[2] ? `\\s*[-–]\\s*${m[2]}` : "(?![\\d\\-–])"}`, "i"));
  const rTema = /\btema\s*(?:n[º°o.]*\s*)?(\d{1,4}(?:\.\d{3})?)/gi;
  while ((m = rTema.exec(s))) add(`Tema ${m[1]}`, new RegExp(`\\btema\\s*(?:n[º°o.]*\\s*)?${num(m[1])}(?!\\d)`, "i"));
  const rInfo = /\binf(?:ormativo)?\.?\s*(?:n[º°o.]*\s*)?(\d{2,4})/gi;
  while ((m = rInfo.exec(s))) add(`Informativo ${m[1]}`, new RegExp(`\\binf(?:ormativo)?\\.?\\s*(?:n[º°o.]*\\s*)?${num(m[1])}(?!\\d)`, "i"));
  const rLei = /\blei\s*(?:complementar\s*)?(?:n[º°o.]*\s*)?(\d{1,2}\.?\d{3})/gi;
  while ((m = rLei.exec(s))) add(`Lei ${m[1]}`, new RegExp(`\\blei\\s*(?:complementar\\s*)?(?:n[º°o.]*\\s*)?${num(m[1])}(?!\\d)`, "i"));
  // Expressão entre aspas: literal, sem acento e sem diferença de caixa.
  const rAsp = /["“”«»]([^"“”«»]{3,120})["“”«»]/g;
  while ((m = rAsp.exec(s))) refs.push({ rotulo: `"${m[1]}"`, frase: dobrar(m[1]).replace(/\s+/g, " ").trim() });
  return refs;
}
function citaReferencia(texto, ref) {
  if (ref.re) return ref.re.test(texto);
  return dobrar(texto).replace(/\s+/g, " ").includes(ref.frase);
}

// ---- índice --------------------------------------------------------------------------------
// paginas: [{ docId, titulo, n, texto }]. Devolve um índice compacto: por termo, um Uint32Array
// de páginas e um Uint8Array de frequências (o tf satura no BM25; 255 basta).
export function construirIndice(paginas) {
  const c = construtor(paginas);
  c.passo(paginas.length);
  return c.fim();
}
// A mesma construção em FATIAS, devolvendo a vez entre uma e outra: com a biblioteca inteira são
// ~3,5 s de trabalho, e de uma vez só a tela congelaria. `pausa` é chamada entre as fatias.
export async function construirIndiceAos(paginas, { fatia = 1500, pausa = () => new Promise((r) => setTimeout(r, 0)) } = {}) {
  const c = construtor(paginas);
  while (!c.passo(fatia)) await pausa();
  return c.fim();
}
function construtor(paginas) {
  const lista = new Map();
  const tam = new Uint32Array(paginas.length);
  let soma = 0;
  let i = 0;
  return {
    passo(n) {
      const fim = Math.min(paginas.length, i + n);
      for (; i < fim; i++) {
        const ts = tokens(paginas[i].texto);
        tam[i] = ts.length;
        soma += ts.length;
        const tf = new Map();
        for (const w of ts) tf.set(w, (tf.get(w) || 0) + 1);
        for (const [w, c] of tf) {
          let a = lista.get(w);
          if (!a) lista.set(w, (a = { p: [], f: [] }));
          a.p.push(i);
          a.f.push(c > 255 ? 255 : c);
        }
      }
      return i >= paginas.length;
    },
    fim() {
      const termos = new Map();
      for (const [w, a] of lista) termos.set(w, { p: Uint32Array.from(a.p), f: Uint8Array.from(a.f) });
      lista.clear();
      return { paginas, termos, tam, media: paginas.length ? soma / paginas.length : 0 };
    },
  };
}

// BM25 (k1 = 1,2; b = 0,75) + reforço para quem cita literalmente a referência da pergunta.
// Devolve [{ docId, titulo, n, score, citaRef, trecho }], melhores primeiro.
export function buscarLexico(indice, pergunta, { k = 10, filtroDoc = null } = {}) {
  if (!indice || !indice.paginas.length) return [];
  const qt = [...new Set(tokens(pergunta))];
  const refs = referenciasDaPergunta(pergunta);
  if (!qt.length && !refs.length) return [];
  const N = indice.paginas.length;
  const sc = new Map();
  for (const w of qt) {
    const a = indice.termos.get(w);
    if (!a) continue;
    const df = a.p.length;
    const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
    for (let i = 0; i < df; i++) {
      const pg = a.p[i], f = a.f[i];
      const L = indice.tam[pg] || 1;
      sc.set(pg, (sc.get(pg) || 0) + (idf * f * 2.2) / (f + 1.2 * (0.25 + (0.75 * L) / (indice.media || 1))));
    }
  }
  // Referência literal: confere no texto das páginas candidatas (as que têm os termos dela) e
  // põe na frente quem cita. Sem candidatas pelo BM25 (referência só com número), varre.
  let candidatas = [...sc.keys()];
  if (refs.length && !candidatas.length) candidatas = indice.paginas.map((_, i) => i);
  const resultado = [];
  for (const pg of candidatas) {
    const p = indice.paginas[pg];
    if (filtroDoc && !filtroDoc(p.docId)) continue;
    let s = sc.get(pg) || 0;
    let citaRef = false;
    if (refs.length) {
      const citadas = refs.filter((r) => citaReferencia(p.texto, r)).length;
      citaRef = citadas > 0;
      // Quem cita vem antes de quem não cita, qualquer que seja o BM25; entre os que citam,
      // vale citar mais referências e depois o BM25.
      s += citadas * 1000;
    }
    if (s > 0) resultado.push({ pg, s, citaRef });
  }
  resultado.sort((a, b) => b.s - a.s);
  return resultado.slice(0, k).map(({ pg, s, citaRef }) => {
    const p = indice.paginas[pg];
    // Subtrecho (C6): já é curto e foi escolhido pelo conteúdo; vai inteiro, sem recortar outra janela.
    const trecho = p.sub != null ? String(p.texto || "").replace(/\s+/g, " ").trim() : melhorJanela(p.texto, qt, refs);
    return { docId: p.docId, titulo: p.titulo, n: p.n, sub: p.sub != null ? p.sub : null, score: s, citaRef, trecho };
  });
}

// Frente 63 (C6): página LONGA de material vira subtrechos de ~`alvo` caracteres, por parágrafo ou por
// «Art.», para a busca achar o ponto certo (antes, um material sem paginação era UMA página e só a melhor
// janela de 600 caracteres saía; a P1 da frente 62 perdeu o art. 413 assim). Página curta fica inteira.
export const LIMIAR_FATIA = 1200, ALVO_FATIA = 900;
export function fatiarPagina(texto, { alvo = ALVO_FATIA, limiar = LIMIAR_FATIA } = {}) {
  const t = String(texto || "");
  if (t.length <= limiar) return [t];
  const partes = t.split(/\n\s*\n|\n(?=\s*Art\.\s*\d)/).map((x) => x.trim()).filter(Boolean);
  const out = [];
  let buf = "";
  const fecha = () => { if (buf) out.push(buf); buf = ""; };
  for (const p of partes) {
    if (buf && buf.length + p.length + 1 > alvo) fecha();
    buf = buf ? buf + "\n" + p : p;
    while (buf.length > alvo * 2) { // parágrafo enorme: corta num espaço perto do alvo
      let c = buf.lastIndexOf(" ", alvo); if (c < alvo / 2) c = alvo;
      out.push(buf.slice(0, c).trim()); buf = buf.slice(c).trim();
    }
  }
  fecha();
  return out.length ? out : [t];
}

// A janela de ~600 caracteres da página com mais termos da pergunta (e a referência, se houver).
export function melhorJanela(texto, qt, refs = [], tam = 600) {
  const t = String(texto || "").replace(/\s+/g, " ").trim();
  if (t.length <= tam) return t;
  const d = dobrar(t);
  let alvo = -1;
  for (const r of refs) {
    if (r.re) { const m = r.re.exec(t); if (m) { alvo = m.index; break; } }
    else { const i = d.indexOf(r.frase); if (i >= 0) { alvo = i; break; } }
  }
  if (alvo < 0) {
    // Ponto com mais termos distintos num raio de meia janela.
    const pos = [];
    for (const w of qt) { let i = d.indexOf(w); while (i >= 0 && pos.length < 400) { pos.push([i, w]); i = d.indexOf(w, i + w.length); } }
    pos.sort((a, b) => a[0] - b[0]);
    let melhor = 0, ini = 0;
    for (let j = 0; j < pos.length; j++) {
      while (pos[j][0] - pos[ini][0] > tam) ini++;
      const distintos = new Set(pos.slice(ini, j + 1).map((x) => x[1])).size;
      if (distintos > melhor) { melhor = distintos; alvo = pos[ini][0]; }
    }
  }
  if (alvo < 0) alvo = 0;
  let a = Math.max(0, alvo - Math.floor(tam / 4));
  const esp = t.lastIndexOf(" ", a);
  if (a > 0 && esp > a - 40) a = esp + 1;
  const b = Math.min(t.length, a + tam);
  return (a > 0 ? "…" : "") + t.slice(a, b).trim() + (b < t.length ? "…" : "");
}

// ---- fusão ---------------------------------------------------------------------------------
// Reciprocal Rank Fusion (k = 60): cada lista vota 1/(60 + posição) em cada item; o item que
// aparece bem em mais de uma lista sobe. Não depende da escala das notas, que não se comparam
// (BM25 e cosseno). `chave(item)` identifica o mesmo trecho nas duas listas (material+página).
export function fundirRRF(listas, chave, k = 60) {
  const acc = new Map();
  for (const lista of listas) {
    lista.forEach((item, i) => {
      const c = chave(item);
      const atual = acc.get(c) || { item, s: 0, fontes: 0 };
      atual.s += 1 / (k + i + 1);
      atual.fontes++;
      acc.set(c, atual);
    });
  }
  return [...acc.values()].sort((a, b) => b.s - a.s).map((x) => ({ ...x.item, rrf: x.s, emQuantas: x.fontes }));
}

// Frente 63 (C6, revisão da auditora): no máximo TETO_POR_DOC trechos do mesmo documento entre os que vão à
// IA, para um material longo (agora fatiado) não expulsar outro material relevante. Sobrou vaga e não há mais
// ninguém? Completa com os seguintes do mesmo documento, na ordem.
export const TETO_POR_DOC = 3;
export function comTetoPorDocumento(ordem, n, teto = TETO_POR_DOC) {
  const cont = new Map(), dentro = [], fora = [];
  for (const x of ordem) {
    const id = x.fonteId || null;
    const c = id ? cont.get(id) || 0 : 0;
    if (id && c >= teto) { fora.push(x); continue; }
    if (id) cont.set(id, c + 1);
    dentro.push(x);
  }
  return [...dentro, ...fora].slice(0, n);
}

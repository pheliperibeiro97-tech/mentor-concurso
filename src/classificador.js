// CLASSIFICADOR de conteúdo no edital (Onda 3 da reconstrução, 29/11/2026).
//
// Puro: entra um texto livre (uma questão colada, uma anotação, uma página de apostila, um
// erro) e sai a disciplina, o tópico do edital e o GRAU DE CONFIANÇA, com alternativas.
//
// Por que existe (achado A7): todo formulário começava com os seletores de disciplina e de
// tópico — 401 tópicos num <select>. Este módulo é a peça única que a entrada única e os
// formulários usam para PROPOR ("Classifiquei em X · mudar") em vez de PERGUNTAR.
//
// Desenho, decidido por medição (ferramentas/avaliar-classificador.mjs, gabarito de 200
// vínculos julgados à mão):
//   - TÓPICO pelos NOMES do edital (BM25 do texto contra o nome de cada tópico). Os vínculos que
//     o app já fez entre seções de apostila e tópicos estão ERRADOS em ~1/3 dos casos (títulos
//     genéricos como "Requisitos" caindo em "Petição inicial"); usados como exemplos, ensinam
//     errado — o acerto do tópico caía de 57% para 23%.
//   - DISCIPLINA pelos EXEMPLOS (vizinhos mais próximos entre as seções já vinculadas): para a
//     disciplina eles acertam mais que os nomes (o erro do vínculo raramente troca a matéria).
//   - Os exemplos passam antes por uma LIMPEZA: fica só o que os nomes do edital não contradizem.
// A confiança sai da distância entre o 1º e o 2º tópico.
// Medido em 111 casos com gabarito conferido: texto longo (seção de apostila) → tópico certo em
// 1º 61%, entre 3 74%, disciplina 84%; texto curto (400 caracteres) → tópico 25%/38%, disciplina
// 72%. Por isso a interface PROPÕE o tópico de conteúdo longo e PERGUNTA (3 opções) no curto.

import { construirIndice, tokens } from "./busca.js";

const MAX_EXEMPLO = 4000;
export const VIZINHOS = 20;
export const LIMIARES = { alta: 0.35, media: 0.15 };
// Abaixo disto (em termos úteis, sem palavras vazias), o texto é "curto": ~400 caracteres dão ~45.
export const PALAVRAS_TEXTO_LONGO = 150;

function pontuar(indice, texto, max = 60) {
  const N = indice.paginas.length;
  const tf = new Map();
  for (const w of tokens(texto)) tf.set(w, (tf.get(w) || 0) + 1);
  const termos = [];
  for (const [w, f] of tf) {
    const a = indice.termos.get(w);
    if (!a) continue;
    const idf = Math.log(1 + (N - a.p.length + 0.5) / (a.p.length + 0.5));
    termos.push({ a, tfq: 1 + Math.log(f), idf });
  }
  termos.sort((x, y) => y.tfq * y.idf - x.tfq * x.idf);
  const sc = new Float64Array(N);
  for (const { a, tfq, idf } of termos.slice(0, max)) {
    for (let i = 0; i < a.p.length; i++) {
      const pg = a.p[i], f = a.f[i];
      const L = indice.tam[pg] || 1;
      sc[pg] += tfq * (idf * f * 2.2) / (f + 1.2 * (0.25 + (0.75 * L) / (indice.media || 1)));
    }
  }
  return sc;
}

// Ranking de tópicos só pelos nomes. Devolve [{ topicoId, disciplinaId, nota }].
function rankingPorNomes(m, texto, disciplinaId = null) {
  const sc = pontuar(m.nomes, texto);
  const out = [];
  for (let i = 0; i < sc.length; i++) {
    if (sc[i] <= 0) continue;
    const t = m.topicos.get(m.nomes.paginas[i].docId);
    if (disciplinaId && t.disciplinaId !== disciplinaId) continue;
    out.push({ topicoId: t.id, disciplinaId: t.disciplinaId, nota: sc[i] });
  }
  return out.sort((a, b) => b.nota - a.nota);
}

// exemplos: [{ topicoId, texto }] — seções/itens já vinculados (podem conter erros).
export function treinarClassificador({ disciplinas = [], topicos = [], exemplos = [], limpar = true }) {
  const nomeDisc = new Map(disciplinas.map((d) => [d.id, d.nome]));
  const m = { topicos: new Map(topicos.map((t) => [t.id, t])), nomeDisc };
  m.nomes = construirIndice(topicos.map((t) => ({ docId: t.id, titulo: t.nome, n: null, texto: `${t.nome} ${nomeDisc.get(t.disciplinaId) || ""}` })));
  // Limpeza: o exemplo só fica se o tópico dele estiver entre os 5 que os NOMES apontam para o
  // texto. Vínculo que nem o nome do tópico sustenta é, na maioria, vínculo errado.
  const validos = [];
  for (const e of exemplos) {
    if (!m.topicos.has(e.topicoId) || !String(e.texto || "").trim()) continue;
    const texto = String(e.texto).slice(0, MAX_EXEMPLO);
    if (limpar && !rankingPorNomes(m, texto).slice(0, 5).some((r) => r.topicoId === e.topicoId)) continue;
    validos.push({ docId: e.topicoId, titulo: "", n: null, texto });
  }
  m.exemplos = validos.length ? construirIndice(validos) : null;
  m.nExemplos = validos.length;
  return m;
}

// Votos de disciplina pelos vizinhos mais próximos. Devolve Map(disciplinaId → peso 0..1).
function disciplinaPorExemplos(m, texto) {
  if (!m.exemplos) return new Map();
  const sc = pontuar(m.exemplos, texto);
  const viz = [];
  for (let i = 0; i < sc.length; i++) if (sc[i] > 0) viz.push([i, sc[i]]);
  viz.sort((a, b) => b[1] - a[1]);
  const votos = new Map();
  let total = 0;
  for (const [i, s] of viz.slice(0, VIZINHOS)) {
    const d = m.topicos.get(m.exemplos.paginas[i].docId).disciplinaId;
    votos.set(d, (votos.get(d) || 0) + s);
    total += s;
  }
  for (const [d, v] of votos) votos.set(d, v / (total || 1));
  return votos;
}

// Devolve { topicoId, disciplinaId, confianca, margem, alternativas:[...], disciplinas:[...] }
// ou null. `disciplinaId` (opcional) fixa a disciplina (o usuário já disse qual é).
export function classificar(m, texto, { disciplinaId = null, k = 3, modo = "hibrido" } = {}) {
  if (!m || !String(texto || "").trim()) return null;
  let disc = disciplinaId;
  let disciplinas = [];
  if (!disc && modo !== "nomes") {
    // Disciplina = votos dos exemplos + votos dos nomes (os 10 melhores tópicos), normalizados.
    const porEx = disciplinaPorExemplos(m, texto);
    const porNome = new Map();
    let tot = 0;
    for (const r of rankingPorNomes(m, texto).slice(0, 10)) { porNome.set(r.disciplinaId, (porNome.get(r.disciplinaId) || 0) + r.nota); tot += r.nota; }
    const soma = new Map();
    for (const [d, v] of porEx) soma.set(d, (soma.get(d) || 0) + 0.6 * v);
    for (const [d, v] of porNome) soma.set(d, (soma.get(d) || 0) + 0.4 * (v / (tot || 1)));
    disciplinas = [...soma].map(([disciplinaId, nota]) => ({ disciplinaId, nota })).sort((a, b) => b.nota - a.nota);
    disc = disciplinas.length ? disciplinas[0].disciplinaId : null;
  }
  let ranking = rankingPorNomes(m, texto, disc);
  if (!ranking.length) ranking = rankingPorNomes(m, texto); // a disciplina não tem nada parecido
  if (!ranking.length) return null;
  const [p1, p2] = ranking;
  const margem = p2 ? (p1.nota - p2.nota) / p1.nota : 1;
  let confianca = margem >= LIMIARES.alta ? "alta" : margem >= LIMIARES.media ? "media" : "baixa";
  // Texto CURTO (questão, anotação) não sustenta o tópico: medido, acerta ~1 em 4 no 1º lugar e
  // ~4 em 10 entre os 3. Nunca sai "alta": a interface pergunta com as alternativas.
  const curto = tokens(texto).length < PALAVRAS_TEXTO_LONGO;
  if (curto && confianca === "alta") confianca = "media";
  return { topicoId: p1.topicoId, disciplinaId: p1.disciplinaId, confianca, margem, curto, alternativas: ranking.slice(0, k), disciplinas: disciplinas.slice(0, 3) };
}

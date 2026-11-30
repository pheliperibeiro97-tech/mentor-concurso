// TRANSCRIÇÃO DAS AULAS GRAVADAS (Onda 8, parte 2, 29/11/2026).
//
// Motor: Gemini com a chave do aluno, por escolha dele e só com faturamento ativo (na chave
// gratuita o Google usa o áudio para treino, e aula de cursinho é material protegido). Cada
// bloco de 1 minuto da gravação é transcrito sozinho: a transcrição é RETOMÁVEL bloco a bloco
// e uma falha perde só aquele bloco.
//
// Onde mora: blob `trans:<gravação>` NESTE aparelho (como o áudio), com cópia em memória para
// a busca do chat. O estado guarda só o resumo (quantos blocos, se há trecho duvidoso).
// Formato do blob: { v: 1, blocos: { "<n>": [{ t, texto, duvidoso, editado }] } }, `t` em
// segundos desde o início da AULA (não do bloco).
//
// A parte pura (tempos, segmentos, trechos para a busca, custo) não toca em nada do navegador
// e é testada em dev/teste-transcricao.mjs.

// ---- Tempo ---------------------------------------------------------------------------------
// "MM:SS", "H:MM:SS", "75", 75 → segundos. Inválido: null.
export function lerTempo(v) {
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? v : null;
  const s = String(v || "").trim();
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  const m = s.match(/^(?:(\d+):)?(\d{1,3}):(\d{1,2})(?:\.\d+)?$/);
  if (!m) return null;
  return (Number(m[1] || 0) * 3600) + Number(m[2]) * 60 + Number(m[3]);
}
// 75 → "1:15"; 3725 → "1:02:05".
export function fmtTempo(seg) {
  const s = Math.max(0, Math.floor(Number(seg) || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const dd = (x) => String(x).padStart(2, "0");
  return h ? `${h}:${dd(m)}:${dd(r)}` : `${m}:${dd(r)}`;
}

// Início de cada bloco, em segundos, a partir das durações (`durBlocos`). Gravação antiga sem
// as durações: 60 s por bloco (o tamanho do bloco do gravador).
export function iniciosDosBlocos(g) {
  const n = (g && g.blocos) || 0;
  const durs = Array.isArray(g && g.durBlocos) ? g.durBlocos : [];
  const out = [];
  let acc = 0;
  for (let i = 0; i < n; i++) { out.push(acc); acc += Number(durs[i]) > 0 ? Number(durs[i]) : 60; }
  return out;
}

// ---- Resposta da IA → segmentos ------------------------------------------------------------
const INAUDIVEL = /\[(inaud[íi]vel|incompreens[íi]vel|ininteligível)[^\]]*\]/i;
// `resp`: { segmentos: [{ inicio: "MM:SS", texto, duvidoso }] } (tempo RELATIVO ao bloco).
// Devolve segmentos com `t` ABSOLUTO (offset + relativo), em ordem, sem texto vazio, com o
// tempo preso dentro do bloco (a IA às vezes devolve tempo além do fim).
export function normalizarSegmentos(resp, { offset = 0, duracao = null } = {}) {
  const lista = Array.isArray(resp) ? resp : resp && Array.isArray(resp.segmentos) ? resp.segmentos : [];
  const out = [];
  let ultimo = 0;
  for (const s of lista) {
    const texto = String((s && (s.texto || s.text)) || "").replace(/\s+/g, " ").trim();
    if (!texto) continue;
    let rel = lerTempo(s.inicio ?? s.t ?? s.start);
    if (rel === null || rel < ultimo) rel = ultimo; // sem tempo ou fora de ordem: cola no anterior
    if (duracao !== null && rel > duracao) rel = Math.max(ultimo, duracao);
    ultimo = rel;
    out.push({ t: Math.round((offset + rel) * 10) / 10, texto, duvidoso: !!(s.duvidoso || s.incerto) || INAUDIVEL.test(texto) });
  }
  return out;
}

// Todos os segmentos de uma transcrição, em ordem de tempo.
export function segmentosEmOrdem(dados) {
  const blocos = (dados && dados.blocos) || {};
  return Object.keys(blocos).map(Number).sort((a, b) => a - b).flatMap((n) => blocos[n] || []);
}

// Trechos de ~90 s para a busca (cada trecho é uma "página" da aula, com o tempo de início).
// Um segmento nunca é cortado no meio.
export function trechosParaBusca(dados, alvoSeg = 90) {
  const segs = segmentosEmOrdem(dados);
  const out = [];
  let atual = null;
  for (const s of segs) {
    if (!atual || s.t - atual.t >= alvoSeg) { atual = { t: s.t, texto: "" }; out.push(atual); }
    atual.texto += (atual.texto ? " " : "") + s.texto;
  }
  return out.filter((x) => x.texto.trim().length >= 20);
}

// Situação da transcrição para a tela: quantos blocos feitos de quantos, e se há duvidoso.
export function situacao(g, dados) {
  const total = (g && g.blocos) || 0;
  const feitos = dados && dados.blocos ? Object.keys(dados.blocos).filter((n) => Number(n) < total).length : 0;
  const duvidosos = segmentosEmOrdem(dados).filter((s) => s.duvidoso).length;
  return { total, feitos, completa: total > 0 && feitos >= total, duvidosos };
}

// ---- Custo estimado (o medidor real conta pelos tokens que o Google devolve) ----------------
// Áudio no Gemini: 32 tokens por segundo. Saída: ~6 tokens por segundo de fala (texto em JSON).
// Preço do Flash-Lite (src/ia-uso.js): US$ 0,30 entrada e 2,50 saída por milhão.
export function custoEstimadoUSD(segundos, { entrada = 0.3, saida = 2.5 } = {}) {
  const s = Math.max(0, Number(segundos) || 0);
  return (s * 32 * entrada + s * 6 * saida) / 1e6;
}

// ---- Cache em memória + blob ----------------------------------------------------------------
const cache = new Map(); // id → dados
let versao = 0; // muda a cada alteração: entra na assinatura do índice de busca
export const versaoTranscricoes = () => versao;
export const transcricaoEmMemoria = (id) => cache.get(id) || null;
export function transcricoesEmMemoria() { return cache; }

let blobs = null; // { getBlob, setBlob, delBlob } injetados (o teste roda sem persistência)
export function usarArmazenamento(b) { blobs = b; }
const chave = (id) => `trans:${id}`;

export async function carregarTranscricao(id) {
  if (cache.has(id)) return cache.get(id);
  if (!blobs) return null;
  try {
    const v = await blobs.getBlob(chave(id));
    if (v && v.blocos) { cache.set(id, v); versao++; return v; }
  } catch (_) {}
  return null;
}
export async function salvarBlocoTranscrito(id, n, segmentos) {
  const d = cache.get(id) || { v: 1, blocos: {} };
  d.blocos[n] = segmentos;
  cache.set(id, d);
  versao++;
  if (blobs) await blobs.setBlob(chave(id), d);
  return d;
}
// Edição à mão de um segmento (bloco n, posição i). Texto vazio apaga o segmento.
export async function editarSegmento(id, n, i, texto) {
  const d = cache.get(id);
  const seg = d && d.blocos[n] && d.blocos[n][i];
  if (!seg) return false;
  const t = String(texto || "").replace(/\s+/g, " ").trim();
  if (!t) d.blocos[n].splice(i, 1);
  else { seg.texto = t; seg.editado = true; seg.duvidoso = false; }
  versao++;
  if (blobs) await blobs.setBlob(chave(id), d);
  return true;
}
export async function apagarTranscricao(id) {
  cache.delete(id);
  versao++;
  if (blobs) { try { await blobs.delBlob(chave(id)); } catch (_) {} }
}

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

// ---- Lotes: vários trechos num pedido só ----------------------------------------------------
// A cota GRATUITA do Gemini conta pedidos por dia: 1 hora de aula em trechos de 1 minuto seriam
// 60 pedidos. Num pedido vão até 5 trechos SEGUIDOS (no máximo 5 minutos de áudio), cada um
// rotulado; 1 hora vira 12 pedidos. Trecho importado de 5 minutos vai sozinho.
export const LOTE_MAX_PARTES = 5;
export const LOTE_MAX_SEG = 300;
export function planejarLotes(pendentes, durBlocos = [], { maxPartes = LOTE_MAX_PARTES, maxSeg = LOTE_MAX_SEG } = {}) {
  const dur = (n) => (Number(durBlocos[n]) > 0 ? Number(durBlocos[n]) : 60);
  const lotes = [];
  let atual = null, seg = 0;
  for (const n of [...pendentes].sort((a, b) => a - b)) {
    const cabe = atual && atual[atual.length - 1] === n - 1 && atual.length < maxPartes && seg + dur(n) <= maxSeg;
    if (!cabe) { atual = [n]; seg = dur(n); lotes.push(atual); }
    else { atual.push(n); seg += dur(n); }
  }
  return lotes;
}

// Resposta de um lote → segmentos por trecho, com tempo ABSOLUTO. `partes`: [{ n, offset, dur }]
// na ordem enviada. Cada segmento deveria trazer `parte` (1..N) e o tempo contado do começo
// DAQUELA parte; quando a IA conta o tempo do começo do LOTE (tempo maior que a parte) ou não
// diz a parte, o tempo decide a qual trecho ele pertence. Devolve Map n → segmentos (todo
// trecho do lote aparece, nem que seja vazio: silêncio também é trecho transcrito).
export function distribuirSegmentos(resp, partes) {
  const lista = Array.isArray(resp) ? resp : resp && Array.isArray(resp.segmentos) ? resp.segmentos : [];
  const inicioNoLote = [];
  let acc = 0;
  for (const p of partes) { inicioNoLote.push(acc); acc += p.dur || 0; }
  const total = acc;
  const porTempoNoLote = (t) => {
    let i = 0;
    for (let k = 0; k < partes.length; k++) if (inicioNoLote[k] <= t) i = k;
    return { i, rel: t - inicioNoLote[i] };
  };
  const brutos = new Map(partes.map((p) => [p.n, []]));
  for (const s of lista) {
    const t = lerTempo(s && (s.inicio ?? s.t ?? s.start));
    let i = Number(s && s.parte) - 1;
    let rel = t;
    if (!(i >= 0 && i < partes.length)) {
      if (t === null) i = partes.length === 1 ? 0 : -1;
      else ({ i, rel } = porTempoNoLote(t));
    } else if (t !== null && partes.length > 1 && t > (partes[i].dur || 0) + 2 && t <= total + 2 && t >= inicioNoLote[i]) {
      rel = t - inicioNoLote[i]; // a IA contou do começo do lote
    }
    if (i < 0) i = 0;
    brutos.get(partes[i].n).push({ ...s, inicio: rel === null ? undefined : rel });
  }
  const out = new Map();
  for (const p of partes) out.set(p.n, normalizarSegmentos(brutos.get(p.n), { offset: p.offset, duracao: p.dur || null }));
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

// ---- Sincronização (só o TEXTO; o áudio fica no aparelho que gravou) ----------------------
// A assinatura da transcrição vai no estado da gravação (`g.transcricao.hash`), que sincroniza.
// O aparelho que tem o texto com a assinatura vencedora sobe o texto cifrado para o cofre
// (src/sync-nuvem.js, objeto `t_<gravação>`); o aparelho cuja cópia não bate busca de lá.
export function assinatura(dados) {
  const s = Object.keys((dados && dados.blocos) || {}).map(Number).sort((a, b) => a - b)
    .map((n) => n + ":" + (dados.blocos[n] || []).map((x) => `${x.t}|${x.texto}|${x.duvidoso ? 1 : 0}|${x.editado ? 1 : 0}`).join("\u0001"))
    .join("\u0002");
  // cyrb53: 53 bits, rápido e estável (não é criptográfico; só identifica a versão).
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
let remoto = null; // async (id) => dados | null — registrado pelo src/sync-nuvem.js
export function usarRemoto(fn) { remoto = fn; }
// Última busca no cofre por versão (id#hash): no máximo uma a cada minuto, para não martelar o
// cofre a cada redesenho — e sem desistir para sempre se o outro aparelho ainda não subiu.
const ultimaBusca = new Map();
const INTERVALO_BUSCA = 60000;

// Traz a transcrição para a memória. `hashEsperado` (o do estado): se a cópia daqui não bate
// (outro aparelho transcreveu ou corrigiu), busca no cofre e guarda a nova aqui. Pedidos
// simultâneos da mesma versão esperam a MESMA busca: antes, o segundo (a tela redesenhando
// enquanto o chat carregava) via "já tentei" e devolvia a cópia velha.
const emCurso = new Map();
export function carregarTranscricao(id, hashEsperado = null) {
  const k = id + "#" + (hashEsperado || "");
  if (emCurso.has(k)) return emCurso.get(k);
  const p = carregarAgora(id, hashEsperado).finally(() => emCurso.delete(k));
  emCurso.set(k, p);
  return p;
}
async function carregarAgora(id, hashEsperado) {
  const bate = (v) => !hashEsperado || assinatura(v) === hashEsperado;
  if (cache.has(id) && bate(cache.get(id))) return cache.get(id);
  let local = cache.get(id) || null;
  if (!local && blobs) {
    try {
      const v = await blobs.getBlob(chave(id));
      if (v && v.blocos) local = v;
    } catch (_) {}
  }
  if (local && bate(local)) { cache.set(id, local); versao++; return local; }
  const kBusca = id + "#" + hashEsperado;
  if (hashEsperado && remoto && Date.now() - (ultimaBusca.get(kBusca) || 0) > INTERVALO_BUSCA) {
    ultimaBusca.set(kBusca, Date.now());
    try {
      const v = await remoto(id);
      if (v && v.blocos) {
        cache.set(id, v);
        versao++;
        if (blobs) await blobs.setBlob(chave(id), v);
        return v;
      }
    } catch (_) {}
  }
  if (local) { cache.set(id, local); versao++; }
  return local;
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

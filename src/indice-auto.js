// ÍNDICE POR SIGNIFICADO AUTOMÁTICO (Onda 3c, README A2 e AUDITORIA C5).
//
// Antes o índice só existia se o usuário apertasse «Atualizar índice» em Materiais: na prática cobria 2 dos
// ~490 materiais, e o chat buscava só por palavras («não acha» o que está escrito de outro jeito). Agora ele se
// prepara sozinho, em segundo plano, por PRIORIDADE (o que o aluno estuda agora vem antes), no RITMO da cota de
// embeddings (90 por minuto, ia-provider) e com um orçamento do DIA por chave (a cota é ~1.000 por dia; o resto
// fica para as buscas do próprio chat). Acabou o do dia: continua amanhã, sem aviso nenhum ao usuário.
//
// O vetor passa a ser guardado em 8 bits (base64): ~1 KB por trecho em vez de ~6 KB do JSON de números. O
// cosseno não depende da escala, então basta guardar a direção; a perda da quantização é desprezível para
// ranquear trechos. Os itens antigos (`vetor` em números) continuam valendo.
//
// Puro (sem DOM nem store): testado em dev/teste-indice-auto.mjs.

export const INDICE_AUTO = Object.freeze({
  atrasoInicialMs: 60000, // começa um minuto depois de abrir o app (não disputa a abertura)
  porChavePorDia: 850, // de ~1.000 por dia por chave; o resto fica para as buscas do chat
  tetoTrechos: 30000, // ~60 MB no disco com o vetor em 8 bits; contra o índice crescer sem fim
  trechosPorRodada: 300, // ~3 min no ritmo de 90/min; grava ao fim de cada rodada
  pausaEntreRodadasMs: 3000,
  esperaSemTrabalhoMs: 5 * 60000, // em dia, sem IA ou sem internet: olha de novo em 5 min
  esperaErroMs: 10 * 60000,
});

// ---- vetor em 8 bits ------------------------------------------------------------------------------------
const paraBase64 = (bytes) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
export function quantizar(vals) {
  const v = Array.from(vals || []);
  let max = 0;
  for (const x of v) { const a = Math.abs(x); if (a > max) max = a; }
  const q = new Int8Array(v.length);
  if (max > 0) for (let i = 0; i < v.length; i++) q[i] = Math.round((v[i] / max) * 127);
  return paraBase64(new Uint8Array(q.buffer));
}
export function desquantizar(b64) {
  const s = atob(String(b64 || ""));
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return new Int8Array(u.buffer);
}
// O vetor do item, decodificado uma vez só por sessão (propriedade não enumerável: não vai ao disco).
export function vetorDoItem(it) {
  if (!it) return [];
  if (it.v8) {
    if (!it._v || it._vDe !== it.v8) {
      Object.defineProperty(it, "_v", { value: desquantizar(it.v8), enumerable: false, configurable: true, writable: true });
      Object.defineProperty(it, "_vDe", { value: it.v8, enumerable: false, configurable: true, writable: true });
    }
    return it._v;
  }
  return it.vetor || [];
}
export function cosseno(a, b) {
  let d = 0, na = 0, nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? d / Math.sqrt(na * nb) : 0;
}
export const cossenoItem = (qv, it) => cosseno(qv, vetorDoItem(it));

// ---- prioridade -----------------------------------------------------------------------------------------
// pesoDe(fonte) → número (maior = antes). Empate: a fonte MENOR primeiro (mais materiais ficam prontos cedo, e o
// «X de Y» anda), depois o título, para a ordem ser estável.
export function ordenarPorPrioridade(fontes, pesoDe, trechosDe) {
  return [...(fontes || [])]
    .map((f) => ({ f, p: Number(pesoDe(f)) || 0, n: Number(trechosDe(f)) || 0 }))
    .sort((a, b) => b.p - a.p || a.n - b.n || String(a.f.titulo || "").localeCompare(String(b.f.titulo || "")))
    .map((x) => x.f);
}
// Peso de uma fonte: o que o aluno fez à mão (resumo, lei, súmula) é pequeno e muito consultado; material dos
// tópicos estudados nos últimos 30 dias, ou importado na última semana, vem logo depois; o resto, por último.
export function pesoDaFonte(f, { recenciaTopico = new Map(), criadoEm = null, agora = Date.now() } = {}) {
  if (f.tipo === "resumo" || f.tipo === "leiseca" || f.tipo === "juris") return 1000; // sempre antes de material
  const dia = 86400000;
  let p = f.tipo === "aula" ? 120 : 100;
  let maisRecente = 0;
  for (const t of f.topicoIds || []) maisRecente = Math.max(maisRecente, recenciaTopico.get(t) || 0);
  if (maisRecente && agora - maisRecente <= 30 * dia) p += 100 + Math.round(60 * (1 - (agora - maisRecente) / (30 * dia)));
  const c = criadoEm ? Date.parse(criadoEm) : 0;
  if (c && agora - c <= 7 * dia) p += 80;
  return p;
}

// ---- orçamento do dia -----------------------------------------------------------------------------------
export const hojeLocal = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export function orcamentoRestante(registro, nChaves, hoje = hojeLocal()) {
  const usados = registro && registro.dia === hoje ? Number(registro.usados) || 0 : 0;
  return Math.max(0, INDICE_AUTO.porChavePorDia * Math.max(1, nChaves) - usados);
}
export function somarUso(registro, n, hoje = hojeLocal()) {
  const usados = registro && registro.dia === hoje ? Number(registro.usados) || 0 : 0;
  return { dia: hoje, usados: usados + Math.max(0, n) };
}
// Milissegundos até a meia-noite local seguinte (mais um minuto de folga).
export function msAteAmanha(agora = new Date()) {
  const a = new Date(agora); a.setHours(24, 1, 0, 0);
  return Math.max(60000, a - agora);
}

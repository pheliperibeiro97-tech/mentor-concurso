// HISTÓRICO DE CLASSIFICAÇÃO por item (29/11/2026, pendência da Onda 3).
//
// Questão, erro, flashcard e resumo guardam QUEM pôs o tópico e QUANDO, em
// `item.classificacoes = [{ topicoId, por, em }]` (as últimas 6 trocas). Serve para duas coisas:
// o usuário saber se o tópico foi escolha dele ou do Mentor, e medir o classificador na vida
// real — quantas classificações automáticas o usuário depois corrigiu.
//
// `por`:
//   "mentor"   — o Mentor aplicou sozinho (confiança alta) e o usuário manteve;
//   "sugestao" — o usuário escolheu entre as opções que o Mentor propôs (formulário ou fila);
//   "usuario"  — o usuário escolheu na lista completa;
//   "contexto" — veio de onde o item nasceu (tela do tópico, material, erro de origem, importação).
//
// Como a origem chega ao store sem mudar as 18 chamadas de addQuestao: o componente de
// classificação (classificacao-ui.js) anota aqui a última escolha; o store, ao gravar o item,
// confere se o tópico é o mesmo da anotação.

const JANELA_MS = 3 * 3600 * 1000;
const MAX_HIST = 6;
let ultima = null;

export function anotarClassificacao(topicoId, por) {
  ultima = topicoId ? { topicoId, por, t: Date.now() } : null;
}

export function origemDe(topicoId) {
  if (ultima && ultima.topicoId === topicoId && Date.now() - ultima.t < JANELA_MS) return ultima.por;
  return "contexto";
}

// Acrescenta a entrada quando o tópico muda (ou na criação, se houver tópico). Mutável: o
// chamador já está dentro de uma alteração do estado e faz o commit.
export function registrarClassificacao(item, topicoId, agoraISO = new Date().toISOString()) {
  if (!item) return;
  const hist = Array.isArray(item.classificacoes) ? item.classificacoes : [];
  const anterior = hist[hist.length - 1];
  const novo = topicoId || null;
  if (!novo && !anterior) return;
  if (anterior && anterior.topicoId === novo) return;
  hist.push({ topicoId: novo, por: novo ? origemDe(novo) : "usuario", em: agoraISO });
  item.classificacoes = hist.slice(-MAX_HIST);
}

// Quem classificou por último ("mentor", "sugestao", "usuario", "contexto") ou null.
export function ultimaOrigem(item) {
  const h = item && item.classificacoes;
  return h && h.length ? h[h.length - 1].por : null;
}

// Acerto do classificador na vida real: dos itens que o Mentor classificou sozinho, quantos o
// usuário depois mudou de tópico.
export function estatisticaClassificacao(listas) {
  const r = { mentor: 0, mentorCorrigido: 0, sugestao: 0, usuario: 0, contexto: 0 };
  for (const lista of listas) {
    for (const it of lista || []) {
      const h = it.classificacoes;
      if (!h || !h.length) continue;
      const primeira = h.find((e) => e.topicoId);
      if (!primeira) continue;
      r[primeira.por] = (r[primeira.por] || 0) + 1;
      if (primeira.por === "mentor" && h.some((e) => e !== primeira && e.por !== "mentor" && e.topicoId !== primeira.topicoId)) r.mentorCorrigido++;
    }
  }
  return r;
}

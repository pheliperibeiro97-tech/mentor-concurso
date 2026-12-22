// Frente 73, E5: AULA CONCLUÍDA (dado novo). Puro: recebe o estado e o altera; quem chama faz o commit.
//
// Dado: `aula.concluida` (true) e `aula.concluidaEm` (ISO). Ausente vale «não concluída»: não há
// migração, e a mesclagem do sync é campo a campo dentro da aula (mesclagem.js), então dois aparelhos
// que concluem aulas diferentes ficam com as duas, e os dois concluindo a mesma aula não é conflito.
//
// A aula concluída é independente dos tópicos: concluir a aula não conclui tópico nenhum sozinho
// (quem escolhe é o usuário, na janela «Concluir a Aula 01»), e reabrir a aula não reabre tópico
// nenhum (o tópico pode ter sido concluído por outra aula ou pela Estrutura; desmarcar progresso é a
// ação perigosa, e por isso só acontece com um clique a mais).

import { definirConcluido } from "./projecao.js";

// Os tópicos da aula que existem no edital, na ordem da aula.
export function topicosDaAula(state, aula) {
  const porId = new Map((state.topicos || []).map((t) => [t.id, t]));
  return (aula.topicoIds || []).map((id) => porId.get(id)).filter(Boolean);
}

// Estado do ✓ da aula: concluída; «pronta» (todos os tópicos concluídos em outro lugar, a aula
// ainda não: o ✓ espera o clique, D4); ou aberta. Aula sem tópico nunca fica «pronta».
export function estadoAula(state, aula) {
  const tops = topicosDaAula(state, aula);
  const feitos = tops.filter((t) => t.concluido).length;
  const concluida = !!aula.concluida;
  return { concluida, pronta: !concluida && tops.length > 0 && feitos === tops.length, tops, feitos, pendentes: tops.filter((t) => !t.concluido) };
}

// As OUTRAS aulas em que o tópico também está (para «também na Aula 03»).
export function outrasAulasDoTopico(state, topicoId, aulaId) {
  return (state.aulas || []).filter((a) => a.id !== aulaId && (a.topicoIds || []).includes(topicoId));
}

// Conclui a aula e, junto, os tópicos escolhidos (só os que são dela). Devolve quantos tópicos mudaram.
export function concluirAulaEm(state, aulaId, { topicos = [], agora = new Date().toISOString() } = {}) {
  const a = (state.aulas || []).find((x) => x.id === aulaId);
  if (!a) return null;
  a.concluida = true;
  a.concluidaEm = agora;
  const daAula = new Set(a.topicoIds || []);
  let n = 0;
  for (const t of state.topicos || []) if (topicos.includes(t.id) && daAula.has(t.id) && definirConcluido(t, true, agora)) n++;
  return { aula: a, topicos: n };
}

// Reabre a aula e, se pedido, desmarca os tópicos escolhidos (só os que são dela).
export function desconcluirAulaEm(state, aulaId, { topicos = [] } = {}) {
  const a = (state.aulas || []).find((x) => x.id === aulaId);
  if (!a) return null;
  a.concluida = false; // explícito (não apaga o campo): na mesclagem, «reaberta» é uma mudança clara
  a.concluidaEm = null;
  const daAula = new Set(a.topicoIds || []);
  let n = 0;
  for (const t of state.topicos || []) if (topicos.includes(t.id) && daAula.has(t.id) && definirConcluido(t, false)) n++;
  return { aula: a, topicos: n };
}

// Contagem para a barra do cursinho (D20) e para o Mentor: aulas concluídas sobre o total.
export function contagemAulas(aulas) {
  const lista = aulas || [];
  return { concluidas: lista.filter((a) => a.concluida).length, total: lista.length };
}

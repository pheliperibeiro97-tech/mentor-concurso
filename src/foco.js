// FOCO COMPARTILHADO (redesign Ciclo 13, PR 6) — «o que estudar agora», a MESMA resposta em
// Hoje e no Planejamento. Antes a regra vivia dentro de screens/hoje.js (variável de módulo
// `sel`) e o Planejamento mostrava outra coisa («Agora: <fase do ciclo>»), contradizendo o Hoje
// sempre que havia tarefa planejada ou escolha manual.
//
// Prioridade (a mesma que o Hoje já usava):
//   1) escolha manual feita no Hoje (sel.manual);
//   2) tarefa que já está em foco, se ainda existe e não foi concluída;
//   3) primeira tarefa do dia não concluída (semente do plano);
//   4) sugestão do ciclo (store.planoHoje → ciclo.planoDeHoje).
// Limpeza: ao concluir ou remover a tarefa (ela some do foco no próximo cálculo); na virada do
// dia; na troca de perfil; ao recarregar o app (o estado é SÓ de interface, em memória — nada
// é gravado no store, na persistência ou no sync).
import { todayISO } from "./util.js";

// Categoria da tarefa → fase do estudo (único uso funcional da categoria no app).
export const CAT_FASE = { "Prática": "A", "Revisão": "R", "Materiais": "E", "Lei Seca": "E", "Jurisprudência": "E" };

const vazio = () => ({ fase: null, topicoId: null, blocoMin: null, missaoId: null, tarefaId: null, tarefaTipo: null, faseDeTarefa: null, manual: false, dia: null, perfil: null });

// Objeto único e mutável: as telas leem e alteram os MESMOS campos (nunca é substituído, só
// zerado no lugar), para que handlers e renders sempre vejam o estado atual.
export const sel = vazio();

function zerar(dia, perfil) {
  Object.assign(sel, vazio(), { dia, perfil });
}

// Põe uma tarefa no foco (semente do plano ou clique na tarefa).
export function aplicarTarefaAoFoco(t, st) {
  sel.tarefaId = t.id;
  sel.tarefaTipo = t.tipo;
  sel.missaoId = t.tipo === "missao" ? t.id : null;
  sel.blocoMin = t.estimMin || null;
  // Tópico é OPCIONAL: tarefa sem tópico (lei seca, informativo, importada de cronograma) vira
  // foco do mesmo jeito e não arrasta um tópico velho junto, que confundiria o registro.
  sel.topicoId = t.topicoId && (st.topicos || []).some((x) => x.id === t.topicoId) ? t.topicoId : null;
  // A fase vem da categoria a cada troca de tarefa; trocar de aba depois continua livre.
  if (CAT_FASE[t.categoria] && sel.faseDeTarefa !== t.id) { sel.fase = CAT_FASE[t.categoria]; sel.faseDeTarefa = t.id; }
}

// Recalcula o foco a partir do store (idempotente: pode ser chamado por qualquer tela).
export function resolverFoco(store, plano = store.planoHoje(), hojeISO = todayISO()) {
  const st = store.get();
  const perfil = typeof store.perfilAtivoId === "function" ? store.perfilAtivoId() : null;
  if (sel.dia !== hojeISO || sel.perfil !== perfil) zerar(hojeISO, perfil);
  const tarefasDia = store.tarefasDoDia(hojeISO);
  const tarefasTodas = [...tarefasDia, ...store.tarefasAvulsasHoje()];
  // A tarefa em foco é relida a cada cálculo: concluída, apagada ou de outro dia, ela cai sozinha.
  let tarefaFoco = sel.tarefaId ? tarefasTodas.find((t) => t.id === sel.tarefaId && t.tipo === sel.tarefaTipo && !t.concluida) : null;
  if (sel.tarefaId && !tarefaFoco) {
    sel.tarefaId = null; sel.tarefaTipo = null; sel.missaoId = null; sel.blocoMin = null;
    // A tarefa saiu (concluída/removida) e não há escolha manual: o tópico e a fase DELA também
    // saem, para a próxima regra (próxima tarefa ou ciclo) valer. Antes o Hoje ficava com o tópico
    // da tarefa concluída rotulado «sua escolha», e o Planejamento mostrava outra coisa.
    if (!sel.manual) { sel.topicoId = null; sel.fase = null; sel.faseDeTarefa = null; }
  }
  if (!tarefaFoco && !sel.manual) {
    tarefaFoco = tarefasDia.find((t) => !t.concluida) || null;
    if (tarefaFoco) aplicarTarefaAoFoco(tarefaFoco, st);
  }
  if (!sel.fase) sel.fase = plano.fase;
  // Sem tarefa em foco, o tópico do ciclo assume. COM tarefa, não: tarefa sem tópico fica sem tópico.
  if (!sel.topicoId && !tarefaFoco && plano.topico) sel.topicoId = plano.topico.id;
  return { tarefaFoco: tarefaFoco || null, tarefasDia, tarefasTodas, plano };
}

// Resumo para as outras telas: o que está em foco e DE ONDE veio.
//   origem "plano"   → tarefa do dia (semente do plano ou clicada)
//   origem "escolha" → tópico escolhido à mão no Hoje
//   origem "ciclo"   → sugestão do ciclo (nada planejado nem escolhido)
export function resumoFoco(store, fases = {}) {
  const plano = store.planoHoje();
  const { tarefaFoco } = resolverFoco(store, plano);
  const st = store.get();
  const fase = fases[sel.fase] ? fases[sel.fase].nome : "";
  if (tarefaFoco) return { origem: "plano", titulo: tarefaFoco.titulo, fase };
  const top = st.topicos.find((t) => t.id === sel.topicoId);
  if (sel.manual && top) return { origem: "escolha", titulo: top.nome, fase };
  if (plano.topico) return { origem: "ciclo", titulo: plano.topico.nome, fase: plano.faseInfo ? plano.faseInfo.nome : fase };
  return null;
}

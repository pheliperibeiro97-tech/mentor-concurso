// NÍVEIS DE AUTONOMIA DO MENTOR (Onda 5, 29/11/2026).
//
//   - Assistido (padrão, como sempre foi): nada é aplicado sem você marcar e clicar.
//   - Colaborativo: depois de cada análise, o Mentor já põe as TAREFAS na sua agenda; o resto
//     (metas, flashcards, questões, anotações) continua esperando a sua aprovação.
//   - Autônomo: aplica sozinho os tipos que você pré-autorizou.
// Tudo o que o Mentor aplica sozinho fica num HISTÓRICO, com DESFAZER, que remove exatamente o
// que ele criou e devolve as metas anteriores.
//
// Este módulo é também o ÚNICO caminho de aplicar um plano: o botão "Aplicar" da tela e o
// automático usam a mesma função, então o que se desfaz é o que se aplicou.
import { esc } from "./util.js";

export const NIVEIS = {
  assistido: { nome: "Assistido", desc: "Nada é aplicado sem você aprovar." },
  colaborativo: { nome: "Colaborativo", desc: "As tarefas do plano entram sozinhas na agenda; o resto espera a sua aprovação." },
  autonomo: { nome: "Autônomo", desc: "Aplica sozinho o que você autorizar abaixo. Tudo fica no histórico, com desfazer." },
};
export const TIPOS_PLANO = {
  metas: "metas diária e semanal",
  missoes: "tarefas na agenda",
  flashcards: "flashcards",
  questoes: "questões",
  erros: "anotações no caderno de erros",
  resumos: "resumos",
  indicacoes: "lei seca e jurisprudência",
};

// Que tipos o nível deixa aplicar sozinho.
export function tiposAutomaticos(cfg) {
  const nivel = (cfg && cfg.mentorAutonomia) || "assistido";
  if (nivel === "colaborativo") return new Set(["missoes"]);
  if (nivel === "autonomo") return new Set((cfg.mentorAutoTipos && cfg.mentorAutoTipos.length ? cfg.mentorAutoTipos : ["missoes"]).filter((t) => TIPOS_PLANO[t]));
  return new Set();
}

// Aplica os itens escolhidos. `escolhido(tipo, i)` diz se o item i daquele tipo entra.
// Devolve { n, criados: [{ tipo, id }], metasAntes }.
export function aplicarItensDoPlano(store, plano, escolhido) {
  const a = (plano && plano.acoes) || {};
  const topId = (nome) => { if (!nome) return null; const t = store.acharTopicoPorNome(nome); return t ? t.id : null; };
  const fonte = { tipo: "mentor", titulo: "Mentor (sugestão)" };
  const criados = [];
  let metasAntes = null;
  const cfg = store.get().config;
  if (a.metas && escolhido("metas")) {
    metasAntes = { metaDiariaMin: cfg.metaDiariaMin, metaSemanalMin: cfg.metaSemanalMin };
    store.setConfig({ metaDiariaMin: a.metas.diariaMin, metaSemanalMin: a.metas.semanalMin });
    criados.push({ tipo: "metas", id: null });
  }
  (a.missoes || []).forEach((m, i) => {
    if (!escolhido("missoes", i)) return;
    const r = store.addMissao({ titulo: m.titulo, categoria: m.categoria, topicoId: topId(m.topico), origem: "mentor" });
    if (r) criados.push({ tipo: "missoes", id: r.id });
  });
  (a.flashcards || []).forEach((c, i) => {
    if (!escolhido("flashcards", i)) return;
    const r = store.addFlashcard({ frente: c.frente, verso: c.verso, topicoId: topId(c.topico), selo: "amarelo", fonte });
    if (r) criados.push({ tipo: "flashcards", id: r.id });
  });
  (a.questoes || []).forEach((q, i) => {
    if (!escolhido("questoes", i)) return;
    // A IA às vezes devolve a questão sem `correta`: addQuestao recusa, e não conta.
    const r = store.addQuestao({ enunciado: q.enunciado, alternativas: q.alternativas, gabarito: q.correta, topicoId: topId(q.topico), selo: "amarelo", fonte });
    if (r) criados.push({ tipo: "questoes", id: r.id });
  });
  (a.erros || []).forEach((e, i) => {
    if (!escolhido("erros", i)) return;
    const tid = topId(e.topico);
    const t = tid ? store.get().topicos.find((x) => x.id === tid) : null;
    const r = store.addErroManual({ descricao: e.descricao, correto: e.correto, motivoErro: e.motivo || null, topicoId: tid, disciplinaId: t ? t.disciplinaId : null });
    if (r) criados.push({ tipo: "erros", id: r.id });
  });
  (a.resumos || []).forEach((r0, i) => {
    if (!escolhido("resumos", i)) return;
    const r = store.addResumo({ titulo: r0.titulo, conteudoHTML: `<p>${esc(r0.conteudo)}</p>`, topicoId: topId(r0.topico), origem: { tipo: "ia", fonte: "Mentor (sugestão)" } });
    if (r) criados.push({ tipo: "resumos", id: r.id });
  });
  (a.indicacoes || []).forEach((ind, i) => {
    if (!escolhido("indicacoes", i)) return;
    const r = store.addIndicacao({ tipo: ind.tipo, modo: "meta", referencia: ind.referencia, topicoId: topId(ind.topico) });
    if (r) criados.push({ tipo: "indicacoes", id: r.id });
  });
  return { n: criados.length, criados, metasAntes };
}

// Desfaz uma aplicação: remove o que ela criou e devolve as metas.
export function desfazerAplicacao(store, reg) {
  const remover = {
    missoes: (id) => store.removerMissao(id),
    flashcards: (id) => store.removerFlashcard(id),
    questoes: (id) => store.removerQuestao(id),
    erros: (id) => store.removerErroManual(id),
    resumos: (id) => store.removerResumo(id),
    indicacoes: (id) => store.removerIndicacao(id),
  };
  let n = 0;
  for (const c of reg.criados || []) {
    if (c.tipo === "metas") continue;
    try { if (remover[c.tipo]) { remover[c.tipo](c.id); n++; } } catch (_) {}
  }
  if (reg.metasAntes) { store.setConfig(reg.metasAntes); n++; }
  return n;
}

// NÍVEIS DE AUTONOMIA DO MENTOR (Onda 5, 29/11/2026).
//
//   - Assistido (padrão, como sempre foi): nada é aplicado sem você marcar e clicar.
//   - Colaborativo: depois de cada análise, o Mentor já põe as TAREFAS na sua agenda; o resto
//     (metas, flashcards, questões, anotações) continua esperando a sua aprovação.
//   - Autônomo: aplica sozinho os tipos que você pré-autorizou.
// Nos dois últimos, o que REPETE a agenda ou PASSA do tempo do dia não entra sozinho: fica na
// proposta para o aluno revisar (store.aplicarPlanoAutomatico).
// Tudo o que o Mentor aplica sozinho fica num HISTÓRICO, com DESFAZER, que remove exatamente o
// que ele criou e devolve as metas anteriores.
//
// Este módulo é também o ÚNICO caminho de aplicar um plano: o botão "Aplicar" da tela e o
// automático usam a mesma função, então o que se desfaz é o que se aplicou.
import { esc, todayISO } from "./util.js";
import { dataDoDia } from "./mentor-proposta.js";

export const NIVEIS = {
  assistido: { nome: "Assistido", desc: "Nada entra nos destinos sem você aplicar." },
  colaborativo: { nome: "Colaborativo", desc: "As tarefas de cada análise nova entram direto na agenda, menos as que repetem o que já está marcado ou passam do tempo do dia; o resto espera você aplicar." },
  autonomo: { nome: "Autônomo", desc: "Aplica direto o que você autorizar abaixo, com as mesmas exceções da agenda. Tudo fica no histórico, com desfazer." },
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
// opcoes (tela nova do Mentor): `diaDe(i)` → data da tarefa i ("yyyy-mm-dd" ou null; sem ele,
// vale o dia que a IA propôs) e `baralho` → id da disciplina escolhida para os flashcards.
// Devolve { n, criados: [{ tipo, id }], metasAntes, falhas: [{ tipo, i, titulo }] }.
export function aplicarItensDoPlano(store, plano, escolhido, opcoes = {}) {
  const a = (plano && plano.acoes) || {};
  const topId = (nome) => { if (!nome) return null; const t = store.acharTopicoPorNome(nome); return t ? t.id : null; };
  const fonte = { tipo: "mentor", titulo: "Mentor (sugestão)" };
  const criados = [];
  const falhas = [];
  const falhou = (tipo, i, titulo) => falhas.push({ tipo, i, titulo: String(titulo || "").slice(0, 90) });
  const hoje = todayISO();
  const discDoTopico = (tid) => { const t = tid ? store.get().topicos.find((x) => x.id === tid) : null; return t ? t.disciplinaId : null; };
  let metasAntes = null;
  const cfg = store.get().config;
  if (a.metas && escolhido("metas")) {
    metasAntes = { metaDiariaMin: cfg.metaDiariaMin, metaSemanalMin: cfg.metaSemanalMin };
    store.setConfig({ metaDiariaMin: a.metas.diariaMin, metaSemanalMin: a.metas.semanalMin });
    criados.push({ tipo: "metas", id: null });
  }
  (a.missoes || []).forEach((m, i) => {
    if (!escolhido("missoes", i)) return;
    const data = opcoes.diaDe ? opcoes.diaDe(i) : dataDoDia(m.dia, hoje);
    const r = store.addMissao({ titulo: m.titulo, categoria: m.categoria, topicoId: topId(m.topico), origem: "mentor", data: data || null, estimMin: parseInt(m.minutos, 10) || null });
    if (r) criados.push({ tipo: "missoes", id: r.id }); else falhou("missoes", i, m.titulo);
  });
  (a.flashcards || []).forEach((c, i) => {
    if (!escolhido("flashcards", i)) return;
    // Baralho escolhido: o card entra nele; o tópico só fica se for da mesma disciplina.
    let tid = topId(c.topico);
    if (opcoes.baralho && discDoTopico(tid) !== opcoes.baralho) tid = null;
    const r = store.addFlashcard({ frente: c.frente, verso: c.verso, topicoId: tid, disciplinaId: opcoes.baralho || null, selo: "amarelo", fonte });
    if (r) criados.push({ tipo: "flashcards", id: r.id }); else falhou("flashcards", i, c.frente);
  });
  (a.questoes || []).forEach((q, i) => {
    if (!escolhido("questoes", i)) return;
    // A IA às vezes devolve a questão sem `correta`: addQuestao recusa, e não conta.
    const r = store.addQuestao({ enunciado: q.enunciado, alternativas: q.alternativas, gabarito: q.correta, topicoId: topId(q.topico), selo: "amarelo", fonte });
    if (r) criados.push({ tipo: "questoes", id: r.id }); else falhou("questoes", i, q.enunciado);
  });
  (a.erros || []).forEach((e, i) => {
    if (!escolhido("erros", i)) return;
    const tid = topId(e.topico);
    const t = tid ? store.get().topicos.find((x) => x.id === tid) : null;
    const r = store.addErroManual({ descricao: e.descricao, correto: e.correto, motivoErro: e.motivo || null, topicoId: tid, disciplinaId: t ? t.disciplinaId : null });
    if (r) criados.push({ tipo: "erros", id: r.id }); else falhou("erros", i, e.descricao);
  });
  (a.resumos || []).forEach((r0, i) => {
    if (!escolhido("resumos", i)) return;
    const r = store.addResumo({ titulo: r0.titulo, conteudoHTML: `<p>${esc(r0.conteudo)}</p>`, topicoId: topId(r0.topico), origem: { tipo: "ia", fonte: "Mentor (sugestão)" } });
    if (r) criados.push({ tipo: "resumos", id: r.id }); else falhou("resumos", i, r0.titulo);
  });
  (a.indicacoes || []).forEach((ind, i) => {
    if (!escolhido("indicacoes", i)) return;
    const r = store.addIndicacao({ tipo: ind.tipo, modo: "meta", referencia: ind.referencia, topicoId: topId(ind.topico) });
    if (r) criados.push({ tipo: "indicacoes", id: r.id }); else falhou("indicacoes", i, ind.referencia);
  });
  return { n: criados.length, criados, metasAntes, falhas };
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

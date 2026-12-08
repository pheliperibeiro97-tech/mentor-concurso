// RESUMO DA SEMANA (v0.31, Acompanhamento). O app calcula a semana (store.resumoSemana) e mostra
// num cartão, sem IA. «Explicar com IA» envia EXATAMENTE o texto de textoResumoSemana — nada além
// disso — e a resposta passa por validarExplicacaoSemana antes de aparecer:
// - no máximo 3 ajustes, cada um com texto curto;
// - cada ajuste aponta para um lugar do app de uma lista fechada (ONDE); o resto vira Planejamento;
// - texto vazio é descartado e contado.
// Nada aqui grava nem muda o plano: os ajustes são sugestões com link.

import { fmtMin, fmtData } from "./util.js";

export const MAX_AJUSTES_SEMANA = 3;
// Lugares para onde um ajuste pode levar. O rótulo é do app, nunca da IA.
export const ONDE = {
  planejamento: { rota: "planejamento", label: "Abrir o Planejamento" },
  revisoes: { rota: "revisoes", label: "Abrir as revisões" },
  erros: { rota: "erros", label: "Abrir o caderno de erros" },
  pratica: { rota: "pratica", label: "Abrir a Prática" },
  edital: { rota: "edital", label: "Abrir o Edital" },
};
const limpar = (s, max) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, max);
const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);

// Linhas do cartão e do texto da IA: o mesmo conteúdo, para o usuário ver o que vai.
export function linhasResumoSemana(r) {
  const L = [];
  const min = Math.round(r.tempoSeg / 60), minAnt = Math.round(r.tempoAntSeg / 60);
  const meta = r.metaSemanalMin;
  L.push({
    k: "tempo",
    rot: "Tempo",
    txt: `${fmtMin(min)}${meta ? ` de ${fmtMin(meta)} da meta (${pct(min, meta)}%)` : " (sem meta semanal)"}`,
    det: minAnt || min ? `semana passada, até o mesmo dia: ${fmtMin(minAnt)}` : "",
  });
  // Tarefas: o denominador é o que estava previsto ATÉ HOJE. As dos próximos dias aparecem à
  // parte e nunca contam como atraso; atrasada = dia anterior a hoje, sem concluir.
  const t = r.tarefas;
  const n = (v, um, varios) => `${v} ${v === 1 ? um : varios}`;
  L.push({
    k: "tarefas",
    rot: "Tarefas",
    txt: !t.planejadas
      ? "nenhuma tarefa com dia nesta semana"
      : t.previstasAteHoje
        ? `${t.concluidasAteHoje} de ${t.previstasAteHoje} ${t.previstasAteHoje === 1 ? "concluída (prevista até hoje)" : "concluídas (previstas até hoje)"}`
        : "nenhuma prevista até hoje",
    det: !t.planejadas
      ? (t.avulsasFeitas ? n(t.avulsasFeitas, "avulsa feita", "avulsas feitas") : "")
      : [
          t.atrasadas ? `${n(t.atrasadas, "atrasada", "atrasadas")} de dias anteriores` : t.previstasAteHoje ? "nenhuma atrasada" : "",
          t.paraHoje ? `${t.paraHoje} ainda para hoje` : "",
          t.futuras ? `${t.futuras} nos próximos dias` : "",
          t.adiantadas ? n(t.adiantadas, "adiantada", "adiantadas") : "",
          t.avulsasFeitas ? n(t.avulsasFeitas, "avulsa feita", "avulsas feitas") : "",
        ].filter(Boolean).join(" · "),
    alerta: t.atrasadas > 0,
    // Pendentes sem dia: à parte, sem entrar na contagem nem no atraso. O cartão mostra um link
    // para a lista de avulsas (onde se dá dia a elas).
    semDia: t.semDia ? `${n(t.semDia, "pendente sem dia", "pendentes sem dia")} (fora da contagem)` : "",
  });
  const q = r.questoes;
  L.push({
    k: "questoes",
    rot: "Questões",
    txt: q.total ? `${q.total} ${q.total === 1 ? "resolvida" : "resolvidas"}, ${q.pct}% de acerto` : "nenhuma nesta semana",
    det: q.total && q.pctAnterior != null ? `semana passada: ${q.pctAnterior}%` : "",
  });
  const rv = r.revisoes;
  L.push({
    k: "revisoes",
    rot: "Revisões",
    txt: `${rv.feitas} ${rv.feitas === 1 ? "feita" : "feitas"}`,
    det: rv.atrasadas ? `${rv.atrasadas} ${rv.atrasadas === 1 ? "atrasada" : "atrasadas"} agora` : "nenhuma atrasada",
    alerta: rv.atrasadas > 0,
  });
  const e = r.erros;
  L.push({
    k: "erros",
    rot: "Caderno de erros",
    txt: `${e.novos} ${e.novos === 1 ? "erro novo" : "erros novos"}, ${e.resolvidos} ${e.resolvidos === 1 ? "resolvido" : "resolvidos"}`,
    det: `${e.pendentes} no caderno`,
  });
  const d = r.disciplinas;
  if (d.total) {
    L.push({
      k: "disciplinas",
      rot: "Disciplinas",
      txt: d.mais ? `mais estudada: ${d.mais.nome} (${fmtMin(Math.round(d.mais.seg / 60))})` : "nenhuma estudada nesta semana",
      det: d.menos ? (d.menos.seg ? `menos estudada: ${d.menos.nome} (${fmtMin(Math.round(d.menos.seg / 60))})` : `sem estudo: ${d.menos.nome}${d.semEstudo > 1 ? ` e mais ${d.semEstudo - 1}` : ""}`) : "",
    });
  }
  const p = r.prova;
  L.push({
    k: "prova",
    rot: "Prova",
    txt: p.dias == null ? "sem data definida" : p.dias < 0 ? "a data já passou" : p.dias === 0 ? "é hoje" : `em ${p.dias} ${p.dias === 1 ? "dia" : "dias"}`,
    det: p.reta && p.reta.ativo ? (p.reta.semanaFinal ? "semana da prova: só revisão e refazer erros" : "reta final") : "",
  });
  return L;
}

// Período mostrado no título do cartão e enviado à IA (o mesmo texto nos dois).
export function periodoSemana(r) {
  return `${fmtData(r.ini)} a ${fmtData(r.fim)} · ${r.diaDaSemana}º dia de 7`;
}

// O texto que vai para a IA: o período do título e as mesmas linhas do cartão. Nada além disso.
export function textoResumoSemana(r) {
  const cab = `Sua semana: ${periodoSemana(r)}.`;
  return [cab, ...linhasResumoSemana(r).map((l) => `- ${l.rot}: ${l.txt}${l.det ? ` (${l.det})` : ""}${l.semDia ? `; ${l.semDia}` : ""}.`)].join("\n");
}

// resposta: { comentario, ajustes: [{ texto, onde }] }
export function validarExplicacaoSemana(resposta) {
  const r = resposta && typeof resposta === "object" ? resposta : {};
  const brutos = Array.isArray(r.ajustes) ? r.ajustes : [];
  const ajustes = [];
  let descartados = 0;
  for (const a of brutos) {
    const texto = limpar(a && (a.texto || a.acao || a.titulo), 220);
    if (texto.length < 4 || ajustes.length >= MAX_AJUSTES_SEMANA) { descartados++; continue; }
    const onde = ONDE[String((a && a.onde) || "").toLowerCase()] ? String(a.onde).toLowerCase() : "planejamento";
    ajustes.push({ texto, onde });
  }
  return { comentario: limpar(r.comentario, 700), ajustes, descartados };
}

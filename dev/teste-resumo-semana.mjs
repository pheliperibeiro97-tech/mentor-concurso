// Teste do resumo da semana (src/resumo-semana.js, v0.31): linhas do cartão, texto enviado à IA e
// conferência da resposta. Uso: node dev/teste-resumo-semana.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const R = await import(pathToFileURL(resolve(aqui, "..", "src/resumo-semana.js")).href);
const erros = [];
const ok = (c, m) => { if (!c) erros.push(m); };

const base = {
  ini: "2026-12-07", fim: "2026-12-13", hoje: "2026-12-09", diaDaSemana: 3,
  tempoSeg: 225 * 60, tempoAntSeg: 90 * 60, sessoes: 5, metaSemanalMin: 600,
  // quarta: 6 previstas até hoje (3 feitas, 2 de dias anteriores abertas, 1 de hoje aberta), 3 nos próximos dias, 1 adiantada
  tarefas: { planejadas: 10, concluidas: 4, atrasadas: 2, previstasAteHoje: 6, concluidasAteHoje: 3, paraHoje: 1, futuras: 3, adiantadas: 1, avulsasFeitas: 1 },
  questoes: { total: 40, acertos: 26, pct: 65, pctAnterior: 58 },
  revisoes: { feitas: 4, atrasadas: 3 },
  erros: { novos: 14, resolvidos: 2, pendentes: 30 },
  disciplinas: { mais: { id: "d1", nome: "Direito Civil", seg: 8100 }, menos: { id: "d2", nome: "Direito Penal", seg: 0 }, semEstudo: 3, total: 5 },
  prova: { dias: 25, data: "2027-01-02", reta: { ativo: true, semanaFinal: false } },
};

// 1. Linhas: tempo × meta, tarefas com atraso, revisões, erros, disciplinas e prova.
const L = R.linhasResumoSemana(base);
const por = Object.fromEntries(L.map((l) => [l.k, l]));
ok(por.tempo.txt === "3h45min de 10h da meta (38%)", "tempo × meta: " + por.tempo.txt);
ok(por.tempo.det === "semana passada, até o mesmo dia: 1h30min", "comparação com a semana anterior: " + por.tempo.det);
ok(por.tarefas.txt === "3 de 6 concluídas (previstas até hoje)", "tarefas, denominador até hoje: " + por.tarefas.txt);
ok(por.tarefas.det === "2 atrasadas de dias anteriores · 1 ainda para hoje · 3 nos próximos dias · 1 adiantada · 1 avulsa feita" && por.tarefas.alerta, "tarefas, detalhe: " + por.tarefas.det);
// Começo da semana: nada atrasado, tarefas futuras não viram atraso nem alerta.
const seg = R.linhasResumoSemana({ ...base, tarefas: { planejadas: 14, concluidas: 1, atrasadas: 0, previstasAteHoje: 2, concluidasAteHoje: 1, paraHoje: 1, futuras: 12, adiantadas: 0, avulsasFeitas: 0 } }).find((l) => l.k === "tarefas");
ok(seg.txt === "1 de 2 concluídas (previstas até hoje)" && seg.det === "nenhuma atrasada · 1 ainda para hoje · 12 nos próximos dias" && !seg.alerta, "começo da semana: " + seg.txt + " | " + seg.det);
// Só tarefas futuras (nada previsto até hoje).
const fut = R.linhasResumoSemana({ ...base, tarefas: { planejadas: 3, concluidas: 0, atrasadas: 0, previstasAteHoje: 0, concluidasAteHoje: 0, paraHoje: 0, futuras: 3, adiantadas: 0, avulsasFeitas: 0 } }).find((l) => l.k === "tarefas");
ok(fut.txt === "nenhuma prevista até hoje" && fut.det === "3 nos próximos dias" && !fut.alerta, "só futuras: " + fut.txt + " | " + fut.det);
// Singular.
const um = R.linhasResumoSemana({ ...base, tarefas: { planejadas: 1, concluidas: 1, atrasadas: 0, previstasAteHoje: 1, concluidasAteHoje: 1, paraHoje: 0, futuras: 0, adiantadas: 0, avulsasFeitas: 0 } }).find((l) => l.k === "tarefas");
ok(um.txt === "1 de 1 concluída (prevista até hoje)", "singular: " + um.txt);
ok(por.questoes.txt === "40 resolvidas, 65% de acerto" && por.questoes.det === "semana passada: 58%", "questões");
ok(por.revisoes.txt === "4 feitas" && por.revisoes.det === "3 atrasadas agora" && por.revisoes.alerta, "revisões");
ok(por.erros.txt === "14 erros novos, 2 resolvidos" && por.erros.det === "30 no caderno", "erros");
ok(por.disciplinas.txt === "mais estudada: Direito Civil (2h15min)" && por.disciplinas.det === "sem estudo: Direito Penal e mais 2", "disciplinas: " + por.disciplinas.det);
ok(por.prova.txt === "em 25 dias" && por.prova.det === "reta final", "prova na reta");

// 2. Casos de borda: sem meta, sem tarefas, sem questões, sem data de prova, uma disciplina só.
const vazio = { ...base, tempoSeg: 0, tempoAntSeg: 0, metaSemanalMin: 0, tarefas: { planejadas: 0, concluidas: 0, atrasadas: 0, previstasAteHoje: 0, concluidasAteHoje: 0, paraHoje: 0, futuras: 0, adiantadas: 0, avulsasFeitas: 0 }, questoes: { total: 0, acertos: 0, pct: null, pctAnterior: null }, revisoes: { feitas: 0, atrasadas: 0 }, disciplinas: { mais: null, menos: null, semEstudo: 1, total: 1 }, prova: { dias: null, data: null, reta: { ativo: false } } };
const V = Object.fromEntries(R.linhasResumoSemana(vazio).map((l) => [l.k, l]));
ok(V.tempo.txt === "0 min (sem meta semanal)" && V.tempo.det === "", "sem tempo e sem meta");
ok(V.tarefas.txt === "nenhuma tarefa com dia nesta semana" && !V.tarefas.alerta, "sem tarefas");
ok(V.questoes.txt === "nenhuma nesta semana" && V.questoes.det === "", "sem questões");
ok(V.revisoes.det === "nenhuma atrasada" && !V.revisoes.alerta, "sem revisões atrasadas");
ok(V.disciplinas.txt === "nenhuma estudada nesta semana" && V.disciplinas.det === "", "nenhuma disciplina estudada");
ok(V.prova.txt === "sem data definida" && V.prova.det === "", "sem data de prova");
ok(!R.linhasResumoSemana({ ...vazio, disciplinas: { mais: null, menos: null, semEstudo: 0, total: 0 } }).some((l) => l.k === "disciplinas"), "sem disciplinas, a linha some");
ok(R.linhasResumoSemana({ ...base, prova: { dias: 5, reta: { ativo: true, semanaFinal: true } } }).find((l) => l.k === "prova").det === "semana da prova: só revisão e refazer erros", "semana da prova");
ok(R.linhasResumoSemana({ ...base, prova: { dias: 1, reta: { ativo: true } } }).find((l) => l.k === "prova").txt === "em 1 dia", "singular de dia");

// 3. O texto da IA é exatamente o cartão: o período do título + uma linha por item, nada além.
const T = R.textoResumoSemana(base).split("\n");
ok(R.periodoSemana(base) === "07/12/2026 a 13/12/2026 · 3º dia de 7", "período do título: " + R.periodoSemana(base));
ok(T[0] === "Sua semana: 07/12/2026 a 13/12/2026 · 3º dia de 7.", "cabeçalho = título do cartão: " + T[0]);
ok(T.length === L.length + 1 && T[1] === "- Tempo: 3h45min de 10h da meta (38%) (semana passada, até o mesmo dia: 1h30min).", "uma linha por item: " + T[1]);
ok(!R.textoResumoSemana(base).includes("d1") && !R.textoResumoSemana(base).includes("@"), "sem identificadores internos");

// 4. Conferência da resposta: até 3 ajustes, onde só da lista, textos vazios descartados.
const v = R.validarExplicacaoSemana({
  comentario: "  Boa   semana.  ",
  ajustes: [
    { texto: "Reserve 30 min para as revisões atrasadas.", onde: "revisoes" },
    { texto: "Refaça os erros de Penal.", onde: "ERROS" },
    { texto: "  ", onde: "pratica" },
    { texto: "Mova as tarefas atrasadas.", onde: "em-qualquer-lugar" },
    { texto: "Quarto ajuste que passa do limite.", onde: "edital" },
  ],
});
ok(v.comentario === "Boa semana.", "comentário limpo");
ok(v.ajustes.length === 3 && v.descartados === 2, `3 ajustes, 2 descartados (${v.ajustes.length}/${v.descartados})`);
ok(v.ajustes[0].onde === "revisoes" && v.ajustes[1].onde === "erros" && v.ajustes[2].onde === "planejamento", "onde fora da lista vira Planejamento");
ok(R.validarExplicacaoSemana(null).ajustes.length === 0 && R.validarExplicacaoSemana({ ajustes: "x" }).descartados === 0, "resposta inválida não quebra");
ok(Object.values(R.ONDE).every((o) => o.rota && o.label), "todo destino tem rota e rótulo do app");

// 4. Pendentes sem dia: à parte, fora da contagem e do atraso; vão no texto da IA como no cartão.
const sd0 = R.linhasResumoSemana({ ...vazio, tarefas: { ...vazio.tarefas, semDia: 5 } }).find((l) => l.k === "tarefas");
ok(sd0.txt === "nenhuma tarefa com dia nesta semana" && sd0.semDia === "5 pendentes sem dia (fora da contagem)" && !sd0.alerta, "só avulsas: linha separada, sem alerta: " + sd0.semDia);
const sd1 = R.linhasResumoSemana({ ...base, tarefas: { ...base.tarefas, semDia: 1 } }).find((l) => l.k === "tarefas");
const sdBase = R.linhasResumoSemana(base).find((l) => l.k === "tarefas");
ok(sd1.txt === sdBase.txt && sd1.det === sdBase.det && sd1.alerta === sdBase.alerta, "sem dia não muda a contagem nem o atraso");
ok(sd1.semDia === "1 pendente sem dia (fora da contagem)", "singular: " + sd1.semDia);
ok(!sdBase.semDia, "sem pendentes sem dia, nada a mostrar");
ok(R.textoResumoSemana({ ...vazio, tarefas: { ...vazio.tarefas, semDia: 5 } }).includes("- Tarefas: nenhuma tarefa com dia nesta semana; 5 pendentes sem dia (fora da contagem)."), "texto da IA = cartão");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("teste-resumo-semana: ok");

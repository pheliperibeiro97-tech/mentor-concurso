// Teste da lógica da tela nova do Mentor (src/mentor-proposta.js): dia das tarefas, ajustes
// (tirar, mudar o dia), composição, prioridades, regra do baralho dos flashcards, destinos da
// confirmação, resumo para o chat e os critérios de amostra do acerto e da tendência.
// Uso: node dev/teste-mentor-proposta.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

const aqui = dirname(fileURLToPath(import.meta.url));
const P = await import(pathToFileURL(resolve(aqui, "..", "src/mentor-proposta.js")).href);
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };
const HOJE = "2026-12-09"; // quarta-feira

// ---------- dias ----------
ok(P.dataDoDia("qua", HOJE) === "2026-12-09", "qua em uma quarta = hoje");
ok(P.dataDoDia("sex", HOJE) === "2026-12-11", "sex = 11/12");
ok(P.dataDoDia("seg", HOJE) === "2026-12-14", "seg que já passou vai para a próxima segunda");
ok(P.dataDoDia("sáb", HOJE) === "2026-12-12" && P.dataDoDia("sabado", HOJE) === "2026-12-12", "sáb com e sem acento");
ok(P.dataDoDia("", HOJE) === null && P.dataDoDia("xyz", HOJE) === null, "sem dia = null");
ok(P.proximosDias(HOJE).length === 7 && P.proximosDias(HOJE)[6] === "2026-12-15", "sete próximos dias");
ok(P.somarDias("2026-12-30", 3) === "2027-01-02", "virada de ano");

// ---------- plano ----------
const DISC = { "Prescrição": { id: "civ", nome: "Direito Civil" }, "Contratos": { id: "civ", nome: "Direito Civil" }, "Controle": { id: "con", nome: "Direito Constitucional" } };
const disc = (n) => DISC[n] || null;
const TODAS = [{ id: "civ", nome: "Direito Civil" }, { id: "con", nome: "Direito Constitucional" }, { id: "pen", nome: "Direito Penal" }, { id: "pro", nome: "Processo Civil" }];
const plano = (fc = ["Prescrição", "Prescrição"], extra = {}) => ({
  analise: "x",
  acoes: {
    metas: null,
    missoes: [
      { titulo: "Teoria de controle", categoria: "Materiais", topico: "Controle", dia: "qua", minutos: 50, porque: "caiu" },
      { titulo: "Simulado curto", categoria: "Prática", topico: "Controle", dia: "qui", minutos: 40, porque: "medir" },
      { titulo: "Ler súmulas", categoria: "Jurisprudência", topico: "", dia: "", minutos: null, porque: "" },
    ],
    flashcards: fc.map((t, i) => ({ frente: `F${i}`, verso: "v", topico: t })),
    questoes: [{ enunciado: "Q", alternativas: ["a", "b"], correta: 0, topico: "Controle" }],
    erros: [], resumos: [], indicacoes: [],
  },
  ...extra,
});
let pl = plano();
let itens = P.itensDaProposta(pl, HOJE);
ok(itens.length === 6, "6 itens: 3 tarefas, 2 flashcards, 1 questão");
ok(itens[0].quando === "Qua 09/12" && itens[0].min === 50 && itens[2].quando === "Sem dia", "dia e tempo de cada tarefa");
ok(P.composicao(itens) === "3 tarefas · 2 flashcards · 1 questão", "composição: " + P.composicao(itens));
ok(P.prioridades(pl).length === 3 && P.prioridades(pl)[0].titulo === "Teoria de controle", "sem prioridades da IA: as três primeiras tarefas");
ok(P.prioridades({ ...pl, prioridades: [{ titulo: "A", motivo: "m" }, { titulo: "" }] }).length === 1, "prioridades da IA, sem as vazias");

// tirar e mudar o dia (imutável: o original não muda)
const pl2 = P.comAjuste(pl, (a) => { a.fora["missoes:1"] = true; a.dias["missoes:0"] = "2026-12-11"; a.dias["missoes:2"] = "2026-12-10"; });
ok(!pl.ajustes, "comAjuste não altera o plano original");
itens = P.itensQueEntram(pl2, HOJE);
ok(itens.length === 5 && !itens.some((x) => x.k === "missoes:1"), "item tirado não entra");
ok(P.diaDaTarefa(pl2, 0, HOJE) === "2026-12-11" && P.diaDaTarefa(pl2, 2, HOJE) === "2026-12-10", "dia escolhido à mão vale");
const pl2b = P.comAjuste(pl2, (a) => { a.dias["missoes:0"] = ""; });
ok(P.diaDaTarefa(pl2b, 0, HOJE) === null, "«Sem dia» à mão vira null (não volta ao dia da IA)");

// ---------- baralho ----------
let b = P.destinoFlashcards(pl, HOJE, disc, TODAS);
ok(b.modo === "auto" && b.disc.nome === "Direito Civil" && b.origem === "do tópico «Prescrição»", "uma disciplina: baralho dela, dito");
b = P.destinoFlashcards(plano(["Prescrição", "Contratos"]), HOJE, disc, TODAS);
ok(b.modo === "auto" && /dos tópicos «Prescrição» e «Contratos»/.test(b.origem), "dois tópicos da mesma disciplina: automático");
let plV = plano(["Prescrição", "Controle", "Controle"]);
b = P.destinoFlashcards(plV, HOJE, disc, TODAS);
ok(b.modo === "escolher" && b.opcoes.length === 2 && /2 disciplinas/.test(b.motivo), "várias disciplinas: escolher entre elas");
let d = P.destinos(plV, HOJE, disc, TODAS);
ok(d.falta === true, "sem baralho escolhido, a confirmação não libera");
plV = P.comAjuste(plV, (a) => { a.baralho = "con"; });
b = P.destinoFlashcards(plV, HOJE, disc, TODAS);
ok(b.modo === "escolhido" && b.disc.id === "con" && b.semTopicoAoEntrar === 1, "escolhido: o de outra disciplina entra sem tópico");
ok(P.destinos(plV, HOJE, disc, TODAS).falta === false, "com baralho, libera");
b = P.destinoFlashcards(plano(["", ""]), HOJE, disc, TODAS);
ok(b.modo === "escolher" && b.opcoes.length === 3 && /não têm tópico/.test(b.motivo), "sem tópico: escolher entre as disciplinas");
b = P.destinoFlashcards(plano(["Prescrição", ""]), HOJE, disc, TODAS);
ok(b.modo === "escolher" && /um não tem tópico/.test(b.motivo), "um sem tópico e outro com: escolher");
// tirar os cards de outra disciplina resolve o destino
const plT = P.comAjuste(plano(["Prescrição", "Controle"]), (a) => { a.fora["flashcards:1"] = true; });
ok(P.destinoFlashcards(plT, HOJE, disc, TODAS).modo === "auto", "tirar o card de outra disciplina volta ao automático");
ok(P.destinoFlashcards(plano([]), HOJE, disc, TODAS) === null, "sem flashcards, sem linha");

// ---------- destinos ----------
d = P.destinos(pl2, HOJE, disc, TODAS);
const plan = d.linhas.find((l) => l.tipo === "missoes");
ok(d.n === 5 && plan.qtd === "2 tarefas" && plan.detalhe === "qui 10/12 a sex 11/12 · 50 min no total", "Planejamento: " + plan.detalhe);
const q = d.linhas.find((l) => l.tipo === "questoes");
ok(q && /escritas/.test(q.detalhe), "questões no feminino");

// ---------- resumo para o chat ----------
const longo = plano(["Prescrição"], { prioridades: Array.from({ length: 3 }, (_, i) => ({ titulo: "Prioridade muito longa ".repeat(4) + i, motivo: "motivo ".repeat(12) })) });
longo.acoes.missoes = Array.from({ length: 6 }, (_, i) => ({ titulo: "Tarefa com um título bem comprido para estourar ".repeat(2) + i, dia: "sex", minutos: 40 }));
const r = P.resumoParaChat(longo, HOJE);
ok(r.length <= P.LIMITE_RESUMO_CHAT && r.length > 300, "resumo cabe em 600 caracteres: " + r.length);
ok(/^Proposta da semana com 8 itens/.test(r), "resumo começa pelo tamanho da proposta");
ok(P.resumoParaChat(null, HOJE) === "", "sem plano, sem resumo");
ok(!/Ler súmulas/.test(P.resumoParaChat(P.comAjuste(pl, (a) => { a.fora["missoes:2"] = true; }), HOJE)), "tarefa tirada não vai ao chat");

// ---------- acerto e tendência ----------
const reg = (data, discId, acertos, total) => ({ data, discId, discNome: discId === "con" ? "Direito Constitucional" : "Direito Civil", acertos, total });
ok(P.acertoRecente([reg(HOJE, "civ", 20, 29)], HOJE).medido === false && P.acertoRecente([reg(HOJE, "civ", 20, 29)], HOJE).faltam === 1, "29 questões: ainda sem medida");
ok(P.acertoRecente([reg(HOJE, "civ", 15, 30)], HOJE).pct === 50, "30 questões: mede");
ok(P.acertoRecente([reg("2026-11-09", "civ", 30, 30)], HOJE).n === 0, "fora dos 30 dias não conta");
// quinzenas: atual 26/11 a 09/12; anterior 12/11 a 25/11
let t = P.tendencia([reg("2026-12-01", "con", 22, 41), reg("2026-11-20", "con", 25, 38)], HOJE);
ok(t.tipo === "queda" && t.de === 66 && t.para === 54 && t.nAtual === 41 && t.nAnt === 38, "queda de 66% para 54%");
ok(t.periodos.atual === "26/11 a 09/12" && t.periodos.anterior === "12/11 a 25/11", "períodos: " + JSON.stringify(t.periodos));
t = P.tendencia([reg("2026-12-01", "con", 5, 9), reg("2026-11-20", "con", 9, 10)], HOJE);
ok(t.tipo === "sem-amostra" && t.nAtualTotal === 9 && t.nAntTotal === 10, "9 questões na quinzena: sem tendência");
t = P.tendencia([reg("2026-12-01", "con", 61, 100), reg("2026-11-20", "con", 70, 100)], HOJE);
ok(t.tipo === "estavel", "9 pontos: estável");
t = P.tendencia([reg("2026-12-01", "con", 60, 100), reg("2026-11-20", "con", 70, 100)], HOJE);
ok(t.tipo === "queda", "10 pontos: tendência");
t = P.tendencia([reg("2026-12-01", "civ", 9, 10), reg("2026-11-20", "civ", 5, 10), reg("2026-12-01", "con", 5, 10), reg("2026-11-20", "con", 7, 10)], HOJE);
ok(t.tipo === "queda" && t.nome === "Direito Constitucional" && t.outras === 1, "a queda vem antes da alta, mesmo menor");
t = P.tendencia([reg("2026-11-25", "civ", 5, 10), reg("2026-11-26", "civ", 9, 10)], HOJE);
ok(t.tipo === "alta", "25/11 é da quinzena anterior; 26/11, da atual");

// ---------- agenda: repetição e tempo do dia (revisão 1 do #166) ----------
{
  // Agenda com tarefas FUTURAS já marcadas: quinta e sábado; tempo diário de 2h.
  const agenda = { capacidadeMin: 120, dias: {
    "2026-12-09": [{ titulo: "Revisão — Recursos", min: 50, topico: "Recursos", categoria: "Revisão" }],
    "2026-12-10": [{ titulo: "Questões de Controle de constitucionalidade", min: 60, topico: "Controle de constitucionalidade", categoria: "Prática" }, { titulo: "Leitura — Tutela provisória", min: 40, topico: "Tutela provisória", categoria: "Materiais" }],
    "2026-12-11": [], "2026-12-12": [{ titulo: "Simulado de Penal", min: 60, topico: "", categoria: "Prática" }], "2026-12-13": [], "2026-12-14": [], "2026-12-15": [] } };
  const pl = { acoes: { missoes: [
    { titulo: "Revisar Recursos", categoria: "Revisão", topico: "Recursos", dia: "sab", minutos: 30 },          // 0: repete a revisão de hoje
    { titulo: "Bateria de questões de controle", categoria: "Prática", topico: "Controle de constitucionalidade", dia: "sex", minutos: 40 }, // 1: repete as questões de quinta
    { titulo: "Teoria de Direitos fundamentais", categoria: "Materiais", topico: "Direitos fundamentais", dia: "qui", minutos: 30 }, // 2: qui 100+30 = 130 > 120
    { titulo: "Teoria de Prescrição", categoria: "Materiais", topico: "Prescrição e decadência", dia: "sex", minutos: 50 },     // 3: cabe
    { titulo: "Simulado de Penal", categoria: "Prática", topico: "", dia: "dom", minutos: 60 },                    // 4: mesmo título que sábado
  ] } };
  const c = P.conflitosAgenda(pl, agenda, HOJE);
  ok(c.porItem["missoes:0"]?.repete?.titulo === "Revisão — Recursos" && c.porItem["missoes:0"].repete.rotulo === "qua 09/12", "revisão do mesmo tópico já marcada hoje: repete");
  ok(c.porItem["missoes:1"]?.repete?.dia === "2026-12-10", "questões do mesmo tópico marcadas para quinta: repete");
  ok(!c.porItem["missoes:2"]?.repete && c.porItem["missoes:2"]?.excede?.totalMin === 130 && c.porItem["missoes:2"].excede.capacidadeMin === 120, "quinta passa do tempo do dia: 1h40 marcadas + 30 min");
  ok(!c.porItem["missoes:3"], "sexta com 40 + 50 min cabe em 2h e não repete nada");
  ok(c.porItem["missoes:4"]?.repete?.rotulo === "sáb 12/12", "mesmo título em outro dia: repete");
  ok(c.repetem === 3 && c.diasExcedidos.length === 1 && c.diasExcedidos[0].dia === "2026-12-10", "contagem: 3 repetidas, 1 dia excedido");
  // Mudar o dia muda a conta: a tarefa 2 para sexta passa a caber? 40+50+30 = 120 cabe.
  const pl2 = P.comAjuste(pl, (a) => { a.dias["missoes:2"] = "2026-12-11"; });
  ok(!P.conflitosAgenda(pl2, agenda, HOJE).porItem["missoes:2"], "mudar para sexta: 2h cabe");
  // Tirada pelo aluno não conta.
  const pl3 = P.comAjuste(pl, (a) => { a.fora["missoes:2"] = true; });
  ok(!P.conflitosAgenda(pl3, agenda, HOJE).porItem["missoes:2"] && P.conflitosAgenda(pl3, agenda, HOJE).diasExcedidos.length === 0, "tirada não conta no tempo do dia");
  // Sem tempo diário: só a repetição.
  ok(P.conflitosAgenda(pl, { ...agenda, capacidadeMin: 0 }, HOJE).diasExcedidos.length === 0, "sem tempo diário: não acusa excesso");
  // tirarRepetidas: só as repetidas saem, com o motivo; a excedida fica.
  const t = P.tirarRepetidas(pl, agenda, HOJE);
  const it = P.itensDaProposta(t, HOJE);
  ok(it.filter((x) => x.fora).map((x) => x.i).join() === "0,1,4", "saem as 3 repetidas");
  ok(it[0].tiradoPeloApp === "repete «Revisão — Recursos», já agendada para qua 09/12", "motivo do app à vista: " + it[0].tiradoPeloApp);
  ok(!it[2].fora, "a que passa do tempo fica, com aviso");
  // Destinos: o Planejamento avisa.
  const d = P.destinos(pl, HOJE, () => null, [], agenda);
  ok(/3 repetem tarefas já agendadas/.test(d.linhas[0].alerta) && d.linhas[0].alerta.includes("qui 10/12 passa do seu tempo do dia (2h10 de 2h)"), "confirmação avisa: " + d.linhas[0].alerta);
  // semItens reindexa os ajustes.
  const t2 = P.semItens(P.comAjuste(t, (a) => { a.dias["missoes:3"] = "2026-12-13"; }), "missoes", [2]);
  ok(t2.acoes.missoes.length === 4 && t2.ajustes.dias["missoes:2"] === "2026-12-13" && t2.ajustes.fora["missoes:3"] && !t2.ajustes.fora["missoes:4"], "semItens: índices remapeados");
  // Mesmo tópico, tipo diferente: não repete (falso positivo do teste real de 09/12).
  const ag2 = { capacidadeMin: 0, dias: { "2026-12-13": [{ titulo: "Prática — Responsabilidade civil", min: 40, topico: "Responsabilidade civil", categoria: "Prática" }] } };
  const pl4 = { acoes: { missoes: [{ titulo: "Revisão — Responsabilidade civil", categoria: "Revisão", topico: "Responsabilidade civil", dia: "sex", minutos: 30 }, { titulo: "Prática — Responsabilidade civil", categoria: "Prática", topico: "Responsabilidade civil", dia: "", minutos: 40 }] } };
  const c4 = P.conflitosAgenda(pl4, ag2, HOJE);
  ok(!c4.porItem["missoes:0"] && c4.porItem["missoes:1"]?.repete, "revisão x prática do mesmo tópico: só a prática repete");
  ok(P.tipoTarefa("Revisão — Recursos") === "revisao" && P.tipoTarefa("Simulado curto") === "questoes" && P.tipoTarefa("x", "Jurisprudência") === "juris", "tipo da tarefa");
}

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("teste-mentor-proposta: tudo ok");

// Frente 73, E9 (M1): a relevância que o Mentor propõe (src/relevancia-mentor.js). Puro, em memória.
// Uso: node dev/teste-relevancia-mentor.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const imp = (f) => import(pathToFileURL(resolve(aqui, "..", f)).href);
const R = await imp("src/relevancia-mentor.js");
const { mesclar } = await imp("src/mesclagem.js");

const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };

// Régua única: acumulado dentro da disciplina, empates juntos, o maior grupo sempre Altíssima.
{
  const n = R.niveisPorAcumulado(new Map([["a", 10], ["b", 5], ["c", 5], ["d", 3], ["e", 1], ["f", 0]]));
  ok(n.get("a") === "altissima", "o maior é Altíssima");
  ok(n.get("b") === n.get("c"), "empate recebe o mesmo nível");
  ok(n.get("b") === "alta", `b e c (meio do grupo em 62%) ficam em Alta; veio ${n.get("b")}`);
  ok(!n.has("f"), "zero não recebe nível (sem evidência)");
  const um = R.niveisPorAcumulado(new Map([["x", 1]]));
  ok(um.get("x") === "altissima", "disciplina com um tópico só não vira Baixa");
  const pct = R.niveisPorAcumulado(new Map([["a", 30], ["b", 20], ["c", 20], ["d", 15], ["e", 10], ["f", 5]]));
  ok(pct.get("a") === "altissima" && pct.get("d") === "media" && pct.get("e") === "baixa", `régua do material: ${JSON.stringify([...pct])}`);
}

// Confiança e teto da disciplina.
ok(R.confiancaProvas(1) === "baixa" && R.confiancaProvas(2) === "media" && R.confiancaProvas(4) === "alta", "confiança pelas provas");
{
  const pesos = new Map([["d1", 3], ["d2", 7], ["d3", 90]]);
  ok(R.tetoDaDisciplina("d1", pesos).nivel === "media", "disciplina com 3% fica em Média");
  ok(R.tetoDaDisciplina("d2", pesos).nivel === "alta", "disciplina com 7% fica em Alta");
  ok(R.tetoDaDisciplina("d3", pesos) === null, "disciplina grande sem teto");
  ok(R.tetoDaDisciplina("d1", new Map()) === null, "sem pesos, sem teto");
}

// A escolha manual vence; ausência não é Baixa; fonte mais forte vence.
{
  const topicos = [
    { id: "t1", disciplinaId: "d", nome: "Recursos", peso: 15, maisCai: true },          // manual Baixa
    { id: "t2", disciplinaId: "d", nome: "Tutela", peso: 0 },                              // sem classificação
    { id: "t3", disciplinaId: "d", nome: "Execução", peso: 0 },                            // sem evidência
    { id: "t4", disciplinaId: "d", nome: "Competência", peso: 0 },                         // só web
    { id: "t5", disciplinaId: "d", nome: "Prova", peso: 70, maisCai: true, relOrigem: "provas" }, // do Mentor
    { id: "t6", disciplinaId: "d", nome: "Nulidades", peso: 0, naoCai: true },             // Não cai (manual)
  ];
  const provas = new Map([["t1", { n: 9, provas: 4 }], ["t2", { n: 3, provas: 2 }], ["t5", { n: 1, provas: 1 }], ["t6", { n: 1, provas: 1 }]]);
  const web = new Map([["t2", { nota: 10, confianca: "media" }], ["t4", { nota: 80, confianca: "alta" }]]);
  const props = R.proporRelevancia({ topicos, provas, web });
  const de = (id) => props.find((p) => p.topicoId === id);
  ok(de("t1") && de("t1").divergencia && de("t1").nivel === "altissima" && /Você marcou Baixa; 9 questões em 4 provas indicam Altíssima/.test(de("t1").motivo), `divergência forte aparece: ${JSON.stringify(de("t1"))}`);
  ok(de("t2") && de("t2").fonte === "provas", "provas vencem a internet");
  ok(!de("t3"), "sem evidência: nenhuma proposta (ausência não é Baixa)");
  ok(de("t4") && de("t4").fonte === "web" && de("t4").confianca === "media", "internet entra sem passar de confiança média");
  ok(de("t5") && de("t5").fonte === "provas", "relevância vinda do Mentor pode ser atualizada");
  ok(!de("t6"), "Não cai manual com evidência fraca: nada");
  // Divergência pequena ou evidência fraca não incomoda.
  const fraca = R.proporRelevancia({ topicos: [{ id: "m", disciplinaId: "d", peso: 40, maisCai: true }], provas: new Map([["m", { n: 5, provas: 2 }]]) });
  ok(!fraca.length, "manual com 2 provas não recebe proposta");
  const perto = R.proporRelevancia({ topicos: [{ id: "m", disciplinaId: "d", peso: 70, maisCai: true }, { id: "o", disciplinaId: "d", peso: 0 }], provas: new Map([["m", { n: 9, provas: 4 }], ["o", { n: 1, provas: 1 }]]) });
  ok(!perto.find((p) => p.topicoId === "m"), "manual Alta com evidência Altíssima (um nível): nada");
}

// Lista sem percentual entra como Alta (N12); teto da disciplina aparece no motivo.
{
  const props = R.proporRelevancia({
    topicos: [{ id: "a", disciplinaId: "d1", peso: 0 }, { id: "b", disciplinaId: "d2", peso: 0 }],
    lista: new Map([["a", { pct: null }], ["b", { pct: 40 }]]),
    pesosDisciplina: new Map([["d1", 50], ["d2", 2]]),
  });
  const a = props.find((p) => p.topicoId === "a"), b = props.find((p) => p.topicoId === "b");
  ok(a && a.nivel === "alta" && /sem percentual/.test(a.motivo), "lista sem % = Alta");
  ok(b && b.nivel === "media" && /vale 4% da prova/.test(b.motivo), `teto pela disciplina: ${JSON.stringify(b)}`);
}

// Edital grande (400 tópicos) com 2 provas: escala coerente, nada «Baixa» por ausência.
{
  const topicos = [];
  for (let d = 0; d < 10; d++) for (let i = 0; i < 40; i++) topicos.push({ id: `t${d}_${i}`, disciplinaId: `d${d}`, peso: 0 });
  const provas = new Map();
  let s = 7;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let q = 0; q < 200; q++) {
    const d = Math.floor(rnd() * 10), i = Math.floor(Math.pow(rnd(), 2) * 40);
    const k = `t${d}_${i}`; const x = provas.get(k) || { n: 0, provas: 1 }; x.n++; x.provas = Math.min(2, x.n); provas.set(k, x);
  }
  const props = R.proporRelevancia({ topicos, provas });
  const semEv = topicos.filter((t) => !provas.has(t.id)).length;
  ok(props.length === provas.size, `um proposta por tópico com evidência (${props.length} de ${provas.size})`);
  ok(topicos.length - props.length === semEv, "os demais ficam sem evidência");
  const cont = props.reduce((m, p) => ((m[p.nivel] = (m[p.nivel] || 0) + 1), m), {});
  ok(cont.altissima > 0 && (cont.baixa || 0) < props.length / 2, `a escala não joga quase tudo em Baixa: ${JSON.stringify(cont)}`);
  ok(props.every((p) => p.confianca !== "alta"), "com 2 provas, nenhuma confiança alta");
}

// Reconciliar: descartada não volta; aberta mantém o id; a que não vale mais sai.
{
  const g = [{ id: "p1", topicoId: "a", nivel: "alta", fonte: "provas" }, { id: "p2", topicoId: "b", nivel: "media", fonte: "web", descartada: true }, { id: "p3", topicoId: "c", nivel: "baixa", fonte: "lista" }];
  const r = R.reconciliarPropostas(g, [{ topicoId: "a", nivel: "alta", fonte: "provas", motivo: "x" }, { topicoId: "b", nivel: "media", fonte: "web" }, { topicoId: "d", nivel: "alta", fonte: "web" }], { novoId: () => "novo" });
  ok(r.find((p) => p.id === "p1") && r.find((p) => p.id === "p1").motivo === "x", "aberta mantém o id e atualiza o motivo");
  ok(r.filter((p) => p.topicoId === "b").length === 1 && r.find((p) => p.topicoId === "b").descartada, "descartada não volta");
  ok(!r.find((p) => p.id === "p3"), "a que não vale mais sai");
  ok(r.find((p) => p.id === "novo" && p.topicoId === "d"), "nova entra");
}

// Mesclagem de relPropostas, item a item (dois aparelhos).
{
  const base = { relPropostas: [{ id: "p1", topicoId: "a", nivel: "alta", fonte: "provas" }] };
  const local = { relPropostas: [{ id: "p1", topicoId: "a", nivel: "alta", fonte: "provas", descartada: true }] };
  const remoto = { relPropostas: [{ id: "p1", topicoId: "a", nivel: "alta", fonte: "provas" }, { id: "p2", topicoId: "b", nivel: "media", fonte: "web" }] };
  const m = mesclar({ base, local, remoto });
  const st = m.estado || m;
  const ps = st.relPropostas || [];
  ok(ps.length === 2 && ps.find((p) => p.id === "p1").descartada && ps.find((p) => p.id === "p2"), `mesclagem item a item: ${JSON.stringify(ps)}`);
}

// M3: prioridade do Mentor.
{
  const alta = R.prioridadeMentor({ peso: 95 }, { feitas: 10, pct: 40 }, 20);
  const baixa = R.prioridadeMentor({ peso: 15 }, { feitas: 10, pct: 90 }, 1);
  ok(alta.nota > baixa.nota, "Altíssima mal resolvida e esquecida vem antes");
  ok(/relevância altíssima, 40% de acerto, 20 dias sem estudar/.test(alta.motivo), alta.motivo);
  ok(R.prioridadeMentor({ peso: 0, naoCai: true }, null, null).nota === 0, "Não cai fica no fim");
}

// Lista colada: só a contagem sai do nome; «Sistema», «Tema …» e «Lei 8.112/90» ficam inteiros.
{
  const { interpretarDestaques } = await imp("src/ia.js");
  const casos = [
    ["Atos administrativos - 25%", "Atos administrativos", 25],
    ["Sistema tributário nacional: 12 questões", "Sistema tributário nacional", 12],
    ["Lei 8.112/90 (8)", "Lei 8.112/90", 8],
    ["Lei 8.112/90", "Lei 8.112/90", 0],
    ["1. Tema de repercussão geral", "Tema de repercussão geral", 0],
    ["Pontos controvertidos 30%", "Pontos controvertidos", 30],
    ["Tema que não existe no edital", "Tema que não existe no edital", 0],
    ["• Contratos em espécie", "Contratos em espécie", 0],
    ["Responsabilidade civil (incidência: 15%)", "Responsabilidade civil", 15],
    ["2) Princípios da administração: 18%", "Princípios da administração", 18],
    ["Licitações 15", "Licitações", 15],
    ["Art. 37 da CF", "Art. 37 da CF", 0],
  ];
  for (const [l, nome, peso] of casos) {
    const r = interpretarDestaques(l)[0] || {};
    ok(r.nome === nome && r.peso === peso, `lista colada «${l}» → ${JSON.stringify(r)}`);
  }
}

// A estatística do cursinho (F73 E9): o raio-x com percentual inteiro, a tabela e o «Tema: 30%».
{
  const { interpretarIncidenciaPorDisciplina: inc } = await imp("src/ia.js");
  const texto = [
    "1. DIREITO CONSTITUCIONAL", "| Organização dos Poderes | 38% |", "| Controle de constitucionalidade | 27,5% |",
    "2. DIREITO ADMINISTRATIVO", "Atos administrativos: 30%", "Licitações — 21%", "3) Improbidade: 9%",
  ].join("\n");
  const r = inc(texto);
  ok(r.length === 2, `duas disciplinas lidas; veio ${r.length}`);
  ok(r[0] && r[0].temas[0].tema === "Organização dos Poderes" && r[0].temas[0].pct === 38, `percentual inteiro na tabela: ${JSON.stringify(r[0] && r[0].temas[0])}`);
  ok(r[1] && r[1].temas.length === 3 && r[1].temas.map((t) => t.tema).join("|") === "Atos administrativos|Licitações|Improbidade", `«Tema: 30%», «Tema — 21%» e «3) Tema: 9%»: ${JSON.stringify(r[1] && r[1].temas)}`);
  const longo = "Disposições gerais e princípios informadores: conceito - natureza jurídica - classificação doutrinária - entendimento do STJ e do STF";
  ok(inc(`1. DIREITO CIVIL\n| ${longo} | 38,50% |\n2. DIREITO PENAL\n${longo}: 20%`).map((x) => x.temas.length).join() === "1,1", "tema com o item inteiro do edital (mais de 90 caracteres) é lido");
  ok(inc("1. DIREITO CIVIL\nCapítulo 2: exercícios de fixação\nTotal de páginas 120").length === 0, "texto sem percentual não vira estatística");
}

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: relevância do Mentor (régua única, manual vence, sem evidência, divergência, teto, propostas, mesclagem, prioridade, lista colada)");

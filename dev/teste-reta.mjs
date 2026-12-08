// Teste das regras da reta final (src/reta.js, v0.30d).
// Uso: node dev/teste-reta.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const R = await import(pathToFileURL(resolve(aqui, "..", "src/reta.js")).href);
const erros = [];
const ok = (c, m) => { if (!c) erros.push(m); };
const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// 1. Início da reta: só 30/45/60/90; qualquer outro valor (ou nada) vale 30.
ok(R.retaDiasDe({}) === 30 && R.retaDiasDe({ retaDias: 45 }) === 45 && R.retaDiasDe({ retaDias: 90 }) === 90, "30/45/90 aceitos, padrão 30");
ok(R.retaDiasDe({ retaDias: 40 }) === 30 && R.retaDiasDe({ retaDias: "60" }) === 60 && R.retaDiasDe(null) === 30, "valor fora da lista vira 30; texto numérico vale");

// 2. Fase: um valor só governa tudo; semana final = últimos 7 dias.
ok(!R.faseReta(31, 30).ativo && R.faseReta(30, 30).ativo && R.faseReta(31, 45).ativo, "31 dias: fora com 30, dentro com 45");
ok(!R.faseReta(null, 30).ativo && !R.faseReta(-1, 30).ativo, "sem data ou prova passada: fora");
ok(R.faseReta(7, 30).semanaFinal && !R.faseReta(8, 30).semanaFinal && R.faseReta(0, 30).semanaFinal, "semana final de 7 a 0 dias");
ok(R.faseReta(60, 60).inicio === 60 && R.faseReta(60, 60).dias === 60, "inicio e dias informados");

// 3. Nível de relevância com a fronteira do Edital.
const t = (o) => ({ id: "x", ...o });
ok(R.nivelRelevancia(t({ peso: 95 })) === "altissima" && R.nivelRelevancia(t({ peso: 80 })) === "alta" && R.nivelRelevancia(t({ peso: 50 })) === "alta", "80 e 50 são Alta; 95 Altíssima");
ok(R.nivelRelevancia(t({ peso: 49 })) === "media" && R.nivelRelevancia(t({ peso: 20 })) === "baixa", "49 Média, 20 Baixa");
ok(R.nivelRelevancia(t({ maisCai: true })) === "alta" && R.nivelRelevancia(t({ naoCai: true })) === "nd" && R.nivelRelevancia(t({})) === "sem", "mais cai = Alta; Não cai só com a marca; sem nada = Sem classificação");

// 4. Revisões vencidas na reta: grupos na ordem aprovada, mais atrasada primeiro, nenhuma some.
const tops = { a: t({ id: "a", peso: 95 }), b: t({ id: "b", peso: 70 }), c: t({ id: "c", peso: 40 }), d: t({ id: "d", peso: 15 }), e: t({ id: "e" }), f: t({ id: "f", naoCai: true }) };
const it = (id, topicoId, diasAtraso, extra = {}) => ({ id, topicoId, diasAtraso, proxima: addDays("2026-12-07", -diasAtraso), ...extra });
const itens = [
  it("nd1", "f", 30), it("sem1", "e", 2), it("baixa1", "d", 9), it("media1", "c", 1),
  it("alta1", "b", 3), it("alta2", "b", 12), it("altis1", "a", 1),
  it("fc", null, 0, { lote: true, topicoId: undefined }), it("res-sem-top", null, 40), it("orfao", "zzz", 5),
];
const grupos = R.agruparRevisoesReta(itens, (id) => tops[id] || null);
ok(JSON.stringify(grupos.map((g) => g.grupo)) === JSON.stringify(["altissima", "alta", "media", "baixa", "sem", "nd", "semTopico"]), "ordem dos grupos: " + grupos.map((g) => g.grupo).join(","));
ok(JSON.stringify(grupos.find((g) => g.grupo === "alta").itens.map((x) => x.id)) === JSON.stringify(["alta2", "alta1"]), "no grupo, a mais atrasada primeiro");
ok(grupos.reduce((a, g) => a + g.itens.length, 0) === itens.length, "nenhuma revisão some");
ok(JSON.stringify(grupos.at(-1).itens.map((x) => x.id)) === JSON.stringify(["res-sem-top", "orfao", "fc"]), "«Sem tópico» no fim: lote de flashcards, sem tópico e tópico apagado, pelo atraso: " + grupos.at(-1).itens.map((x) => x.id));
ok(grupos.find((g) => g.grupo === "nd").nome === "Não cai" && grupos.find((g) => g.grupo === "sem").nome === "Sem classificação", "nomes dos grupos");
ok(R.agruparRevisoesReta([], () => null).length === 0, "sem itens, sem grupos");

// 5. Checklist preso à data da prova.
const g = { data: "2026-12-20", marcados: ["local", "caneta", "inexistente"] };
ok(R.marcacoesChecklist(g, "2026-12-20").size === 2 && R.marcacoesChecklist(g, "2026-12-20").has("caneta"), "mesma data: marcas valem (ids desconhecidos ignorados)");
ok(R.marcacoesChecklist(g, "2026-12-27").size === 0, "data mudou: checklist recomeça");
ok(R.marcacoesChecklist(null, "2026-12-20").size === 0 && R.marcacoesChecklist(g, null).size === 0, "sem guardado ou sem prova: vazio");
ok(R.CHECKLIST_PROVA.length === 6 && new Set(R.CHECKLIST_PROVA.map((c) => c.id)).size === 6, "6 itens de ids únicos");

// 6. Dia do simulado: mais tempo livre, cabendo o simulado; o último em D−8 (nenhum nos 7 dias antes da prova).
const dias = ["2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"];
const livre = new Map([["2026-12-08", 120], ["2026-12-09", 180], ["2026-12-10", 180], ["2026-12-11", 240]]);
ok(R.escolherDiaSimulado(dias, livre, 120, "2026-12-30", addDays) === "2026-12-11", "o dia com mais tempo livre");
ok(R.escolherDiaSimulado(dias, livre, 120, "2026-12-17", addDays) === "2026-12-09", "prova 17/12: limite D−8 = 09/12; 10 e 11 ficam de fora; fica 09/12");
ok(R.escolherDiaSimulado(dias, livre, 200, "2026-12-17", addDays) === null, "não cabe em nenhum dia permitido: null");
ok(R.escolherDiaSimulado(dias, livre, 60, "2026-12-14", addDays) === null, "todos na semana da prova: null");
ok(R.escolherDiaSimulado(dias, livre, 60, "2026-12-16", addDays) === "2026-12-08", "D−8 (08/12 para prova em 16/12) vale");
ok(R.escolherDiaSimulado(["2026-12-08"], livre, 60, "2026-12-15", addDays) === null, "D−7 (08/12 para prova em 15/12) já não vale: é a semana da prova");
ok(R.SIMULADO_ULTIMO_DIA === R.SEMANA_FINAL_DIAS + 1, "o último dia do simulado é o dia anterior à semana da prova");

if (erros.length) { console.error("FALHAS:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("reta: ok");

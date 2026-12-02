// Referências citadas × sincronização (v0.24c). Uso: node dev/teste-citadas-sync.mjs
// Dois aparelhos mexem na mesma citada antes de sincronizar: nenhuma origem pode se perder, e a
// mesma referência criada nos dois converge para um registro só (consolidação determinística).
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const { mesclar } = await import(pathToFileURL(resolve(aqui, "..", "src/mesclagem.js")).href);
const C = await import(pathToFileURL(resolve(aqui, "..", "src/citacoes.js")).href);
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };
const clone = (x) => JSON.parse(JSON.stringify(x));
const origem = (docId, local, em) => ({ id: `${docId}|${local}`, docId, docTitulo: docId, local, trecho: "t", vezes: 1, em });
const citada = (id, ref, tipo, origens, criadoEm = "2026-12-02T10:00:00Z") => ({ id, tipo: "citacao", modo: "meta", referencia: ref, texto: "", lido: false, criadoEm, citada: { tipo, estado: "explicita", ligadaA: null, origens } });
const est = (indicacoes, em) => ({ meta: {}, topicos: [], indicacoes, modificadoEm: em, _sync: {} });

// 1) Origens DIFERENTES somadas em cada aparelho à mesma citada: as duas ficam.
const base = est([citada("ind_1", "art. 927, CC", "lei", [origem("m1", "p. 1", "2026-12-02T10:00:00Z")])], "2026-12-02T10:00:00Z");
const local = clone(base); local.indicacoes[0].citada.origens.push(origem("m3", "p. 2", "2026-12-02T10:05:00Z")); local.modificadoEm = "2026-12-02T10:05:00Z";
const remoto = clone(base); remoto.indicacoes[0].citada.origens.push(origem("m4", "p. 9", "2026-12-02T10:06:00Z")); remoto.modificadoEm = "2026-12-02T10:06:00Z";
const m = mesclar({ base, local, remoto, agora: "2026-12-02T10:07:00Z" });
const os = m.estado.indicacoes[0].citada.origens.map((o) => o.docId).sort();
ok(JSON.stringify(os) === JSON.stringify(["m1", "m3", "m4"]), `origens dos dois aparelhos unidas (veio ${os})`);
ok(!m.conflitos.length, `sem conflito (veio ${m.conflitos.length})`);

// 2) A MESMA origem nos dois (só o carimbo difere): um item só, sem perder a origem.
const l2 = clone(base); l2.indicacoes[0].citada.origens.push(origem("m3", "p. 2", "2026-12-02T10:05:00Z"));
const r2 = clone(base); r2.indicacoes[0].citada.origens.push(origem("m3", "p. 2", "2026-12-02T10:05:30Z")); r2.modificadoEm = "2026-12-02T10:06:00Z";
const m2 = mesclar({ base, local: l2, remoto: r2, agora: "2026-12-02T10:07:00Z" });
ok(m2.estado.indicacoes[0].citada.origens.filter((o) => o.docId === "m3").length === 1, "mesma origem nos dois lados: uma só");

// 3) A mesma referência NOVA criada nos dois aparelhos: a mesclagem traz as duas; a consolidação
//    de cada aparelho chega ao mesmo registro, e a sync seguinte não tem conflito.
const b3 = est([], "2026-12-02T10:00:00Z");
const l3 = est([citada("ind_A", "Tema 1.046 do STF", "juris", [origem("m3", "p. 1", "2026-12-02T10:01:00Z")], "2026-12-02T10:01:00Z")], "2026-12-02T10:01:00Z");
const r3 = est([citada("ind_C", "Tema 1.046 do STF", "juris", [origem("m3", "p. 1", "2026-12-02T10:02:00Z")], "2026-12-02T10:02:00Z")], "2026-12-02T10:02:00Z");
const m3 = mesclar({ base: b3, local: l3, remoto: r3, agora: "2026-12-02T10:03:00Z" });
ok(m3.estado.indicacoes.length === 2, "a mesclagem em si traz as duas (ids diferentes)");
const emA = clone(m3.estado), emC = clone(m3.estado); emC.indicacoes.reverse();
for (const e of [emA, emC]) { const r = C.consolidarCitadasEm(e.indicacoes); e.indicacoes = e.indicacoes.filter((i) => !r.removidas.includes(i.id)); }
ok(emA.indicacoes.length === 1 && emA.indicacoes[0].id === "ind_A", "consolidada: fica a mais antiga");
ok(JSON.stringify(emA.indicacoes) === JSON.stringify(emC.indicacoes), "os dois aparelhos chegam ao mesmo registro");
const m4 = mesclar({ base: m3.estado, local: { ...emA, modificadoEm: "2026-12-02T10:04:00Z" }, remoto: { ...emC, modificadoEm: "2026-12-02T10:04:30Z" }, agora: "2026-12-02T10:05:00Z" });
ok(m4.estado.indicacoes.length === 1 && !m4.conflitos.length, "a sync seguinte converge sem conflito");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("citadas × sync: todos os casos ok.");

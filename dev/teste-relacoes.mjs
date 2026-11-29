// Teste das relações tipadas entre notas (src/relacoes.js).
// Uso: node dev/teste-relacoes.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const R = await import(pathToFileURL(resolve(aqui, "..", "src/relacoes.js")).href);
const erros = [];
const ok = (c, m) => { if (!c) erros.push(m); };
const alvo = { id: "a", titulo: "Prazo da apelação", texto: "A apelação deve ser interposta em quinze dias úteis contados da intimação da sentença.", topicoId: "t1" };
const notas = [
  alvo,
  { id: "b", titulo: "Contagem de prazos processuais", texto: "Prazos processuais contam em dias úteis, excluído o dia do começo.", topicoId: "t2" },
  { id: "c", titulo: "Apelação: efeito suspensivo", texto: "A apelação tem, em regra, efeito suspensivo, com exceções do art. 1.012.", topicoId: "t1" },
  { id: "d", titulo: "Usucapião extraordinária", texto: "Posse mansa e pacífica por quinze anos, sem necessidade de justo título.", topicoId: "t9" },
];
const c = R.candidatas(alvo, notas);
ok(!c.some((x) => x.id === "a"), "a própria nota não é candidata");
ok(c[0] && c[0].id === "c", "a do mesmo tópico e mais parecida vem primeiro: " + c.map((x) => x.id + ":" + x.sim.toFixed(2)).join(" "));
ok(c.some((x) => x.id === "b"), "nota parecida de outro tópico também entra");
const v = R.validarSugestoes({ relacoes: [{ id: "c", tipo: "complementa", motivo: "fala da mesma apelação" }, { id: "zzz", tipo: "complementa" }, { id: "b", tipo: "inventado" }, { id: "c", tipo: "contradiz" }] }, ["b", "c"]);
ok(v.length === 1 && v[0].id === "c" && v[0].tipo === "complementa", "só ids candidatos, tipos conhecidos e sem repetir: " + JSON.stringify(v));
ok(R.validarSugestoes(null, ["b"]).length === 0, "resposta vazia não quebra");
const rels = [{ de: "a", para: "c", estado: "sugerida" }, { de: "b", para: "a", estado: "confirmada" }, { de: "a", para: "d", estado: "rejeitada" }];
ok(R.relacoesDe(rels, "a").length === 2, "relações da nota nos dois sentidos, sem as rejeitadas");
if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: relações tipadas (candidatas locais, validação da resposta da IA, sem rejeitadas)");

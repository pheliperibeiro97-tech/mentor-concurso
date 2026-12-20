// Índice por significado automático (Onda 3c, A2/C5): vetor em 8 bits, prioridade e orçamento do dia.
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const M = await import(pathToFileURL(resolve(aqui, "..", "src/indice-auto.js")).href);
const erros = [];
const ok = (c, n) => { if (!c) erros.push(n); };

// 1. Vetor em 8 bits: a ordem dos trechos por cosseno é a mesma do vetor original, e ocupa bem menos.
const rnd = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const r = rnd(42);
const vet = () => Array.from({ length: 768 }, () => Math.round(r() * 0.05 * 1e4) / 1e4);
const q = vet();
const itens = Array.from({ length: 200 }, (_, i) => { const v = vet(); if (i % 20 === 0) for (let k = 0; k < 768; k++) v[k] = v[k] * 0.3 + q[k]; return { id: "e" + i, vetor: v }; });
const ord = (f) => itens.map((it) => ({ id: it.id, s: f(it) })).sort((a, b) => b.s - a.s).map((x) => x.id);
const original = ord((it) => M.cosseno(q, it.vetor));
const q8 = itens.map((it) => ({ id: it.id, v8: M.quantizar(it.vetor) }));
const comprimido = q8.map((it) => ({ id: it.id, s: M.cossenoItem(q, it) })).sort((a, b) => b.s - a.s).map((x) => x.id);
ok(JSON.stringify(original.slice(0, 10)) === JSON.stringify(comprimido.slice(0, 10)), "os 10 primeiros trechos são os mesmos com o vetor em 8 bits");
const dif = Math.max(...itens.map((it, i) => Math.abs(M.cosseno(q, it.vetor) - M.cossenoItem(q, q8[i]))));
ok(dif < 0.02, "cosseno em 8 bits difere menos de 0,02: " + dif.toFixed(4));
const tamJSON = JSON.stringify(itens[0].vetor).length, tam8 = q8[0].v8.length;
ok(tam8 * 4 < tamJSON, `8 bits ocupa menos de um quarto (${tam8} contra ${tamJSON} caracteres)`);
ok(M.cossenoItem(q, { vetor: itens[3].vetor }) === M.cosseno(q, itens[3].vetor), "item antigo (vetor em números) continua valendo");
ok(!Object.keys(q8[0]).includes("_v") && (M.vetorDoItem(q8[0]), !Object.keys(q8[0]).includes("_v")) && !JSON.stringify(q8[0]).includes("_v"), "o vetor decodificado não vai ao disco");
ok(M.quantizar(new Array(768).fill(0)).length > 0 && M.cossenoItem(q, { v8: M.quantizar(new Array(768).fill(0)) }) === 0, "vetor zerado não quebra");

// 2. Prioridade: resumo/lei/súmula; depois material do tópico estudado há pouco (o mais recente antes);
// importado nesta semana; o resto. Empate: o menor primeiro.
const agora = Date.parse("2026-12-20T12:00:00Z"), dia = 86400000;
const rec = new Map([["tA", agora - 2 * dia], ["tB", agora - 20 * dia], ["tVelho", agora - 90 * dia]]);
const fontes = [
  { id: "velho", tipo: "material", titulo: "Velho", topicoIds: ["tVelho"], n: 10 },
  { id: "b", tipo: "material", titulo: "B", topicoIds: ["tB"], n: 10 },
  { id: "a", tipo: "material", titulo: "A", topicoIds: ["tA"], n: 500 },
  { id: "novo", tipo: "material", titulo: "Novo", topicoIds: [], criadoEm: new Date(agora - dia).toISOString(), n: 10 },
  { id: "res", tipo: "resumo", titulo: "Resumo", n: 3 },
  { id: "sum", tipo: "juris", titulo: "Súmula", n: 1 },
  { id: "grande", tipo: "material", titulo: "Grande", topicoIds: [], n: 900 },
  { id: "peq", tipo: "material", titulo: "Pequeno", topicoIds: [], n: 2 },
];
const o = M.ordenarPorPrioridade(fontes, (f) => M.pesoDaFonte(f, { recenciaTopico: rec, criadoEm: f.criadoEm, agora }), (f) => f.n).map((f) => f.id);
ok(o[0] === "sum" && o[1] === "res", "o que o aluno fez à mão vem primeiro (o menor antes): " + o);
ok(o.indexOf("a") < o.indexOf("b"), "tópico estudado há 2 dias antes do de 20 dias: " + o);
ok(o.indexOf("b") < o.indexOf("novo") || o.indexOf("novo") < o.indexOf("velho"), "material novo antes do esquecido: " + o);
ok(o.indexOf("novo") < o.indexOf("velho") && o.indexOf("peq") < o.indexOf("grande"), "sem prioridade: o menor antes: " + o);
ok(o.indexOf("velho") > o.indexOf("b"), "tópico de 90 dias atrás não conta como recente: " + o);

// 3. Orçamento do dia: por chave, zera no dia seguinte, soma o uso.
const hoje = "2026-12-20";
ok(M.orcamentoRestante(null, 1, hoje) === M.INDICE_AUTO.porChavePorDia, "dia novo: orçamento cheio");
ok(M.orcamentoRestante(null, 3, hoje) === 3 * M.INDICE_AUTO.porChavePorDia, "três chaves: o triplo");
ok(M.orcamentoRestante({ dia: hoje, usados: 800 }, 1, hoje) === M.INDICE_AUTO.porChavePorDia - 800, "desconta o uso de hoje");
ok(M.orcamentoRestante({ dia: "2026-12-19", usados: 9999 }, 1, hoje) === M.INDICE_AUTO.porChavePorDia, "o uso de ontem não conta");
ok(M.orcamentoRestante({ dia: hoje, usados: 1e9 }, 2, hoje) === 0, "cota acabada: zero, não negativo");
ok(JSON.stringify(M.somarUso({ dia: hoje, usados: 10 }, 5, hoje)) === JSON.stringify({ dia: hoje, usados: 15 }) && M.somarUso({ dia: "2026-12-19", usados: 10 }, 5, hoje).usados === 5, "soma o uso do dia");
const ms = M.msAteAmanha(new Date(2026, 11, 20, 23, 30));
ok(ms >= 30 * 60000 && ms <= 32 * 60000, "até amanhã: ~31 min às 23h30: " + ms);

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: indice-auto");

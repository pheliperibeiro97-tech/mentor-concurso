// Teste da leitura dos dados da prova pelo cabeçalho (src/dados-prova.js).
// Uso: node dev/teste-dados-prova.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const D = await import(pathToFileURL(resolve(aqui, "..", "src/dados-prova.js")).href);
const erros = [];
const ok = (c, m) => { if (!c) erros.push(m); };
let d = D.detectarDadosProva("TRIBUNAL DE JUSTIÇA DO ESTADO DE SÃO PAULO — TJSP\nConcurso 2024 · VUNESP\nEscrevente Técnico Judiciário\n1. Assinale a alternativa correta.\na) x\nb) y\nc) z\nd) w");
ok(d.banca === "VUNESP" && d.ano === "2024" && d.orgao === "TJSP" && /Escrevente/i.test(d.cargo || "") && d.formato === "mc", "VUNESP/TJSP/2024/Escrevente/múltipla escolha: " + JSON.stringify(d));
d = D.detectarDadosProva("CEBRASPE — TJ-DFT 2023 — Cargo: Analista Judiciário — Área Judiciária\nJulgue os itens a seguir.\n1 A apelação tem efeito suspensivo.");
ok(d.banca === "Cebraspe (CESPE)" && d.ano === "2023" && d.orgao === "TJDFT" && /Analista Judici/.test(d.cargo || "") && d.formato === "ce", "Cebraspe/TJDFT/2023/cargo explícito/C-E: " + JSON.stringify(d));
d = D.detectarDadosProva("Fundação Getulio Vargas - MP-RJ - 2022 - Promotor de Justiça Substituto");
ok(d.banca === "FGV" && d.orgao === "MPRJ" && /Promotor de Justi/.test(d.cargo || ""), "FGV/MPRJ/Promotor: " + JSON.stringify(d));
ok(Object.keys(D.detectarDadosProva("abc")).length === 0, "texto curto demais não detecta nada");
ok(D.resumoDadosProva({ banca: "VUNESP", ano: "2024", formato: "mc" }) === "VUNESP · 2024 · múltipla escolha", "resumo legível");
if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: dados da prova lidos do cabeçalho (banca, ano, órgão, cargo, formato)");

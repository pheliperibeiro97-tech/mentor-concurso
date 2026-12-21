// Onda 5 (frente 70, §7, princípio 5): erro que o aluno não resolve é absorvido pelo sistema; o que chega à tela
// diz o motivo real e o que fazer. Rede simulada: nenhum pedido sai da máquina.
// Uso: node dev/teste-onda5-erros.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
import fs from "node:fs";
const aqui = dirname(fileURLToPath(import.meta.url));
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const U = await import(pathToFileURL(resolve(aqui, "..", "src/util.js")).href);
const P = await import(pathToFileURL(resolve(aqui, "..", "src/ia-provider.js")).href);
const erros = []; let total = 0;
const ok = (c, msg) => { total++; if (!c) erros.push(msg); };

// 1. msgErro: erro da IA → motivo real; erro local → o texto da tela.
const padrao = "Não consegui refinar agora.";
ok(/insistir/.test(U.msgErro({ status: 503 }, padrao)), "503 diz que o sistema insistiu");
ok(/insistir/.test(U.msgErro({ code: "TIMEOUT" }, padrao)), "demora diz que o sistema insistiu");
ok(/Configurações/.test(U.msgErro({ status: 400, message: "API key not valid" }, padrao)), "chave recusada aponta Configurações");
ok(/internet/.test(U.msgErro({ code: "NETWORK" }, padrao)), "sem internet pede para conferir a conexão");
ok(/virada do dia/.test(U.msgErro(Object.assign(new Error("A cota gratuita de hoje acabou em todas as opções da IA. Ela volta na virada do dia."), { status: 429, code: "COTA_DIA" }), padrao)), "cota do dia: a frase do orquestrador");
ok(/fora do formato/.test(U.msgErro({ code: "FORMATO_IA" }, padrao)), "formato ilegível: diz que pediu de novo");
ok(U.msgErro(new TypeError("x is undefined"), padrao) === padrao, "erro local fica com o texto da tela");
ok(U.msgErro(null, padrao) === padrao, "sem erro: o texto da tela");

// 2. Item único da proposta da semana: resposta fora do formato → pede de novo sozinho.
let respostas = [];
const pedidos = [];
globalThis.fetch = async (url, init) => {
  pedidos.push(JSON.parse(init.body));
  const r = respostas.shift();
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(r) }] }, finishReason: "STOP" }] }), { status: 200, headers: { "content-type": "application/json" } });
};
const cfg = { iaProvider: "gemini", iaKey: "chave-falsa", iaModelo: "" };
respostas = [{ lixo: 1 }, { frente: "Prazo da usucapião extraordinária?", verso: "15 anos (art. 1.238 do CC).", topico: "" }];
const novo = await P.trocarItemDoPlano(cfg, { tipo: "flashcards", atual: { frente: "a" } });
ok(novo && /usucapião/.test(novo.frente) && pedidos.length === 2 && /fora do formato/.test(JSON.stringify(pedidos[1])), "item fora do formato: pediu de novo e trouxe um válido · " + pedidos.length);
respostas = [{}, {}, {}]; pedidos.length = 0;
let e = null; try { await P.trocarItemDoPlano(cfg, { tipo: "flashcards", atual: {} }); } catch (x) { e = x; }
ok(e && e.code === "FORMATO_IA" && pedidos.length === 3 && /fora do formato/.test(U.humanizarErroIA(e)), "três vezes fora do formato: FORMATO_IA, com frase humana");

// 3. Nenhuma tela de IA da triagem voltou a mostrar o «tente de novo» fixo sem o motivo real.
const telas = ["screens/diagnostico.js", "screens/documentos.js", "screens/planejamento.js", "screens/revtopico.js", "mapa-mental.js", "screens/leiseca.js", "screens/seletor-escopo.js"];
for (const f of telas) {
  const src = fs.readFileSync(resolve(aqui, "..", "src", f), "utf8");
  const soltos = (src.match(/toast\("[^"]*[Tt]ente de novo[^"]*",\s*"erro"\)/g) || []);
  ok(!soltos.length, `${f}: «tente de novo» fixo sem o motivo real · ${soltos.join(" | ").slice(0, 200)}`);
}

console.log(erros.length ? `FALHAS (${erros.length} de ${total}):\n- ${erros.join("\n- ")}` : `Onda 5 (erros): ${total} verificações OK.`);
process.exit(erros.length ? 1 : 0);

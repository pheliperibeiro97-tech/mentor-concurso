// Níveis do resumo e referências fora do resumo (v0.24c). Uso: node dev/teste-resumo-niveis.mjs
// A qualidade real foi medida com a IA (ver RECONSTRUCAO/12_V024C_VALIDACAO.md); aqui fica o que é
// determinístico: o nível manda no tamanho do pedaço lido, e o rodapé declara o que ficou de fora.
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const M = await import(pathToFileURL(resolve(aqui, "..", "src/ia-provider.js")).href);
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };

const N = M.LEITURA_POR_NIVEL;
const ordem = ["rapida", "equilibrado", "explicativo", "completo"];
ok(ordem.every((k, i) => i === 0 || N[k].parte < N[ordem[i - 1]].parte), "quanto mais fundo o nível, menor o pedaço lido por chamada (mais chamadas, texto maior)");
// v0.24l: o material vai sempre inteiro; o nível só define o tamanho de cada pedido.
ok(ordem.every((k) => N[k].maxPartes === undefined), "nenhum nível tem teto de partes (o fim do material não é cortado)");
const t1m = "y".repeat(1000000);
ok(ordem.every((k) => M.planoDoResumo(t1m, k).partes === M.dividirEmPartes(t1m, N[k].parte).length && M.planoDoResumo(t1m, k).partes >= Math.ceil(1000000 / N[k].parte)), "1 milhão de caracteres: o plano conta TODAS as partes, em qualquer nível");
const t74 = "x".repeat(74000);
const partes = ordem.map((k) => M.dividirEmPartes(t74, N[k].parte).length);
ok(partes.every((n, i) => i === 0 || n > partes[i - 1]), `74 mil caracteres: partes crescem com o nível (${partes})`);

const fora = M.referenciasForaDoResumo(
  "O art. 186 do Código Civil e a Súmula 7 do STJ. O HC 100.000 (sem tribunal). Lei 12.016/2009. Art. 5º sem lei.",
  "<p>Ato ilícito (<b>art. 186, CC</b>).</p>",
);
ok(fora.includes("Súmula 7 do STJ") && fora.includes("Lei 12.016/2009"), `declara o que o material cita e o resumo não (${fora})`);
ok(!fora.some((r) => /186/.test(r)), "o que o resumo menciona não aparece como ausente");
ok(!fora.some((r) => /HC|art\. 5/i.test(r)), "citação incompleta (sem tribunal/lei) não entra na conta");
ok(M.referenciasForaDoResumo("Sem citação nenhuma.", "<p>x</p>").length === 0, "material sem citação: nada a declarar");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("níveis do resumo: todos os casos ok.");

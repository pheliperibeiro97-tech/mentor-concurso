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

// Frente 60 (P6): partes equilibradas. Fontes sintéticas com parágrafos de tamanhos variados (determinísticas).
const paragrafos = (total, semente) => { let x = semente, out = ""; while (out.length < total) { x = (x * 1103515245 + 12345) % 2147483648; const n = 120 + (x % 900); out += "a".repeat(n - 2) + ".\n"; } return out.slice(0, total); };
const fontes = { "20 mil": paragrafos(20240, 7), "40 mil": paragrafos(40482, 11), "22,7 mil": paragrafos(22671, 13), "1.3 mil": paragrafos(1300, 17) };
for (const [nome, t] of Object.entries(fontes)) for (const k of ordem) {
  const tam = N[k].parte, ps = M.dividirEmPartes(t, tam);
  ok(ps.join("") === t, `P6 ${nome}/${k}: as partes reconstroem o texto`);
  ok(ps.every((p) => p.length <= tam), `P6 ${nome}/${k}: nenhuma parte passa do limite`);
  ok(ps.length === Math.max(1, Math.ceil(t.length / tam)), `P6 ${nome}/${k}: ${ps.length} partes = ceil(tamanho/limite)`);
  if (ps.length > 1) { const media = t.length / ps.length; ok(ps.every((p) => p.length >= 0.6 * media), `P6 ${nome}/${k}: nenhuma parte abaixo de 60% da média (${ps.map((p) => p.length)})`); }
  ok(M.planoDoResumo(t, k).partes === ps.length, `P6 ${nome}/${k}: o plano mostra o número real de partes`);
}
// Caso de borda da auditora: 19.800 caracteres, limite 10.000, parágrafo em 9.750 e fim de frase em 9.900.
const borda = (() => { const a = Array(19800).fill("x"); a[9750] = "\n"; a[9900] = "."; a[9901] = " "; return a.join(""); })();
const pb = M.dividirEmPartes(borda, 10000);
ok(pb.length === 2 && pb[0].length === 9901 && pb[1].length === 9899 && pb.join("") === borda, `P6 caso de borda: 2 partes [9901, 9899] (veio ${pb.map((p) => p.length)})`);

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

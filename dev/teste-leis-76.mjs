// Frente 76: número de artigo com milhar, recorte do edital e leitura de norma em PDF.
import assert from "node:assert/strict";
import { numeroDoArtigo, selecionarArtigos, recortarEdital, CATALOGO_LEIS, EDITAIS_LEIS } from "../src/legis.js";
import { textoDaLeiEmPdf } from "../src/legis-fontes.js";

assert.equal(numeroDoArtigo("Art. 1.003, CPC"), 1003);
assert.equal(numeroDoArtigo("Art. 1º, CPC"), 1);
const a = ["Art. 1º, CP", "Art. 311, CP", "Art. 311-A, CP", "Art. 337, CP", "Art. 337-A, CP", "Art. 1.003, CPC", "Art. 5º, ADCT"].map((referencia) => ({ referencia }));
const refs = (l) => l.map((x) => x.referencia.split(",")[0]);
assert.deepEqual(refs(selecionarArtigos(a, "311-A, 337, 5", { estrito: true })), ["Art. 311-A", "Art. 337"]);
assert.deepEqual(refs(selecionarArtigos(a, "1.000-1.010")), ["Art. 1.003"]);
for (const e of EDITAIS_LEIS) for (const l of e.leis) assert.ok(CATALOGO_LEIS.some((c) => c.nome === l.nome), `sem fonte: ${l.nome}`);

const nos = (c, s, ss) => [{ nivel: 3, rotulo: "Capítulo " + c }, { nivel: 4, rotulo: "Seção " + s }, ...(ss ? [{ nivel: 5, rotulo: "Subseção " + ss }] : [])];
const n = [["5", "II", "I"], ["6", "II", "I", "II"], ["19", "II", "I", "III"], ["28", "III", "II"], ["30", "III", "III"], ["100", "III", "VIII", "IV"]].map(([k, ...e]) => ({ referencia: `Art. ${k}, NSCGJ`, estrutura: nos(...e) }));
assert.deepEqual(refs(recortarEdital(n, EDITAIS_LEIS[0].leis.find((l) => l.nome === "NSCGJ"))), ["Art. 5", "Art. 6", "Art. 28"]);

// PDF: índice e provimento antes, nota de rodapé menor, linha quebrada, título em duas linhas, número da página.
const L = (y, s, x = 85, t = 11, l = 430) => ({ s, x, y, t, l });
const corpo = Array.from({ length: 12 }, (_, k) => L(500 - k * 15, `Art. ${k + 2}. Dispositivo ${k + 2} com o texto que ocupa a linha.`));
const txt = textoDaLeiEmPdf([
  [L(700, "Art. 1º Aprova as normas."), L(685, "Seção I Do Índice ........ 5")],
  [L(700, "Capítulo I", 270, 11, 60), L(685, "Das disposições gerais e", 200, 11, 200), L(670, "finais", 285, 11, 30), L(655, "Art. 1º O serviço é público"), L(640, "e gratuito."), L(625, "1 Prov. CGJ 1/2020", 85, 9, 90), ...corpo, L(60, "12", 295, 11, 10)],
]);
assert.equal(txt.split("\n").slice(0, 3).join("|"), "CAPÍTULO I|Das disposições gerais e finais|Art. 1º O serviço é público e gratuito.");
assert.ok(!/Prov\. CGJ|Aprova|\n12$/.test(txt));
console.log("leis-76 ok");

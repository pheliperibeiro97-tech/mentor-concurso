// Teste da seleção de trechos para gerar a partir de VÁRIAS FONTES (src/fontes-multi.js).
// Uso: node dev/teste-fontes-multi.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const M = await import(pathToFileURL(resolve(aqui, "..", "src/fontes-multi.js")).href);
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };

const trecho = (rotulo, texto) => ({ rotulo, texto: (texto + " ").repeat(30).trim() });
const fonte = (titulo, trechos) => ({ fonte: { titulo }, trechos });

// 1) termos do foco: sem acento, sem palavras vazias
ok(JSON.stringify(M.termosDoFoco("Prescrição e decadência")) === JSON.stringify(["prescricao", "decadencia"]), "termos do foco normalizados");

// 2) pontuação: casa flexões pela raiz; zero quando não fala do foco
const t = M.termosDoFoco("prescrição");
ok(M.pontuar("O prazo prescricional e a prescrição intercorrente", t) > 0, "raiz casa «prescricional»");
ok(M.pontuar("Compra e venda de imóvel", t) === 0, "trecho fora do foco pontua zero");

// 3) com foco: só trechos relevantes, de TODAS as fontes que falam dele; a que não fala é avisada
const fontes = [
  fonte("Civil", [trecho("Civil p1", "Capacidade civil e pessoas naturais"), trecho("Civil p2", "A prescrição extingue a pretensão; a decadência o direito"), trecho("Civil p3", "Contratos")]),
  fonte("Penal", [trecho("Penal p1", "Teoria do crime"), trecho("Penal p2", "Prescrição da pretensão punitiva")]),
  fonte("Tributário", [trecho("Trib p1", "Imunidade recíproca e taxas")]),
];
const r = M.selecionarTrechos(fontes, "prescrição e decadência", 20000);
const rots = r.escolhidos.map((x) => x.rotulo);
ok(rots.includes("Civil p2") && rots.includes("Penal p2"), "pega o trecho relevante de cada fonte");
ok(!rots.includes("Civil p3") && !rots.includes("Penal p1"), "deixa de fora o que não fala do foco");
ok(r.semRelevancia.length === 1 && r.semRelevancia[0] === "Tributário", "avisa a fonte sem nada sobre o foco");

// 4) orçamento: uma fonte enorme não engole a outra (cota por fonte)
const grande = fonte("Grande", Array.from({ length: 40 }, (_, i) => trecho("G" + i, "prescrição prescrição prescrição")));
const pequena = fonte("Pequena", [trecho("P0", "prescrição")]);
const r2 = M.selecionarTrechos([grande, pequena], "prescrição", 12000);
ok(r2.escolhidos.some((x) => x.rotulo === "P0"), "a fonte pequena entra mesmo com a grande pontuando mais");
ok(r2.escolhidos.reduce((a, x) => a + x.texto.length, 0) <= 12000, "respeita o orçamento");

// 5) sem foco: amostra espalhada (não só o começo) e ordem de leitura preservada
const longa = fonte("Longa", Array.from({ length: 30 }, (_, i) => trecho("L" + i, "conteúdo " + i)));
const r3 = M.selecionarTrechos([longa], "", 9000);
const idx = r3.escolhidos.map((x) => Number(x.rotulo.slice(1)));
ok(idx.length >= 3 && idx[idx.length - 1] >= 20, "sem foco: amostra chega ao fim da fonte");
ok(idx.every((v, i) => !i || v > idx[i - 1]), "ordem original preservada");

// 6) partes: cada uma cabe num pedido
const partes = M.montarPartes(r2.escolhidos, 3000);
ok(partes.length >= 2 && partes.every((p) => p.length <= 3000 + 2000), "partes no tamanho de um pedido");
ok(partes.join("").includes("[P0]"), "rótulo da fonte viaja em cada trecho");

if (erros.length) { console.log("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: várias fontes (foco, cota por fonte, amostra sem foco, partes)");

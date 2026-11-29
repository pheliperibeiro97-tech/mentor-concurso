// Teste da busca lexical por página e da fusão (src/busca.js), Onda 2. Dados sintéticos.
// Uso: node dev/teste-busca.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

const aqui = dirname(fileURLToPath(import.meta.url));
const B = await import(pathToFileURL(resolve(aqui, "..", "src/busca.js")).href);
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };

const enche = (n) => " texto de preenchimento sem relação nenhuma com o assunto.".repeat(n);
const paginas = [
  { docId: "civ", titulo: "Direito Civil", n: 10, texto: "A responsabilidade civil objetiva dispensa a prova de culpa." + enche(20) },
  { docId: "civ", titulo: "Direito Civil", n: 11, texto: "O cadastro de inadimplentes e a Súmula nº 385 do STJ: da anotação irregular em cadastro de proteção ao crédito não cabe indenização por dano moral quando preexistente legítima inscrição." + enche(5) },
  { docId: "civ", titulo: "Direito Civil", n: 12, texto: "Tabela de valores: 385 reais, 120 reais. Súmula é um enunciado." + enche(5) },
  { docId: "pc", titulo: "Processo Civil", n: 30, texto: "Tutela de urgência: o art. 300 do CPC exige probabilidade do direito e perigo de dano." + enche(10) },
  { docId: "pc", titulo: "Processo Civil", n: 31, texto: "O art. 3000 não existe; já o art. 30 trata de outra coisa. Tutela de urgência mencionada." + enche(10) },
  { docId: "trib", titulo: "Tributário", n: 7, texto: "Prescrição intercorrente na execução fiscal: art. 40 da Lei nº 6.830/80 e Tema 566 do STJ." + enche(10) },
  { docId: "pen", titulo: "Penal", n: 2, texto: "O princípio da insignificância afasta a tipicidade material." + enche(10) },
];
const idx = B.construirIndice(paginas);

// Tokens: sem acento, sem palavras vazias.
ok(B.tokens("A Prescrição da Execução").join() === "prescricao,execucao", "tokens: sem acento e sem palavras vazias");

// Referência jurídica: quem CITA vem antes de quem só tem o número solto.
let r = B.buscarLexico(idx, "súmula 385", { k: 3 });
ok(r[0] && r[0].n === 11 && r[0].citaRef, "Súmula 385: a página que cita vem primeiro");
ok(!r.find((x) => x.n === 12)?.citaRef, "Súmula 385: a página com '385 reais' e 'Súmula' soltos não conta como citação");
ok(/S[uú]mula n[º°] 385/.test(r[0].trecho), "o trecho devolvido contém a citação");

// Artigo: 300 não confunde com 3000 nem com 30.
r = B.buscarLexico(idx, "art. 300 tutela de urgência", { k: 3 });
ok(r[0] && r[0].n === 30 && r[0].citaRef, "art. 300: a página certa vem primeiro");
ok(!r.find((x) => x.n === 31)?.citaRef, "art. 300 não casa com art. 3000 nem com art. 30");

// Lei com milhar e tema.
ok(B.buscarLexico(idx, "Lei 6830", { k: 1 })[0]?.n === 7, "Lei 6830 acha 'Lei nº 6.830/80'");
ok(B.buscarLexico(idx, "tema 566", { k: 1 })[0]?.citaRef, "Tema 566 é reconhecido e citado");

// Pergunta comum, sem referência.
r = B.buscarLexico(idx, "prescrição intercorrente execução fiscal", { k: 3 });
ok(r[0] && r[0].docId === "trib" && r[0].n === 7, "pergunta comum: BM25 acha a página certa");
ok(B.buscarLexico(idx, "princípio da insignificância", { k: 1 })[0]?.docId === "pen", "acento não atrapalha");

// Expressão entre aspas.
r = B.buscarLexico(idx, '"afasta a tipicidade material"', { k: 1 });
ok(r[0] && r[0].citaRef && r[0].docId === "pen", "expressão entre aspas é conferida literalmente");

// Nada a ver: nada volta.
ok(B.buscarLexico(idx, "capital da Mongólia", { k: 3 }).length === 0, "pergunta sem relação com o material não devolve nada");

// Filtro por material.
ok(B.buscarLexico(idx, "tutela urgência", { k: 5, filtroDoc: (d) => d === "civ" }).every((x) => x.docId === "civ"), "o filtro por material é respeitado");

// Janela: em página longa, o trecho é a região com os termos, com reticências.
const longa = "início irrelevante. ".repeat(100) + "Aqui fala de usucapião extraordinária e posse." + " fim irrelevante.".repeat(100);
const jan = B.melhorJanela(longa, ["usucapiao", "posse"]);
ok(jan.includes("usucapião extraordinária") && jan.startsWith("…") && jan.length <= 610, "a janela recorta a região com os termos");

// RRF: o item que aparece nas duas listas sobe; a ordem não depende da escala das notas.
const lex = [{ k: "a", score: 900 }, { k: "b", score: 5 }, { k: "c", score: 1 }];
const sem = [{ k: "c", score: 0.9 }, { k: "d", score: 0.8 }];
const f = B.fundirRRF([lex, sem], (x) => x.k);
ok(f[0].k === "c" && f[0].emQuantas === 2, "RRF: o item presente nas duas listas vem primeiro");
ok(f.length === 4, "RRF: nada de uma lista é descartado");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: busca lexical por página (BM25, referência jurídica literal, aspas, janela) e fusão RRF");

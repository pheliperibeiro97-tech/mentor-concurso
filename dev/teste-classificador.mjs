// Teste do classificador de conteúdo no edital (src/classificador.js), Onda 3. Dados sintéticos.
// A medição com o acervo real fica em RECONSTRUCAO/ferramentas/avaliar-classificador.mjs.
// Uso: node dev/teste-classificador.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

const aqui = dirname(fileURLToPath(import.meta.url));
const C = await import(pathToFileURL(resolve(aqui, "..", "src/classificador.js")).href);
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };

const disciplinas = [{ id: "civ", nome: "Direito Civil" }, { id: "pen", nome: "Direito Penal" }, { id: "trib", nome: "Direito Tributário" }];
const topicos = [
  { id: "t-contratos", disciplinaId: "civ", nome: "Contratos em geral · Formação · Extinção dos contratos · Resilição" },
  { id: "t-posse", disciplinaId: "civ", nome: "Posse · Aquisição e perda da posse · Efeitos da posse" },
  { id: "t-pena", disciplinaId: "pen", nome: "Das penas · Aplicação da pena · Dosimetria" },
  { id: "t-insig", disciplinaId: "pen", nome: "Princípio da insignificância · Tipicidade material" },
  { id: "t-credito", disciplinaId: "trib", nome: "Crédito tributário · Lançamento · Prescrição e decadência tributária" },
];
const longo = (t) => (t + " ").repeat(40);
const exemplos = [
  { topicoId: "t-contratos", texto: longo("O contrato se extingue por resilição unilateral ou distrato; a resolução decorre de inadimplemento contratual.") },
  { topicoId: "t-pena", texto: longo("Na dosimetria da pena o juiz aplica o critério trifásico: pena-base, agravantes e atenuantes, causas de aumento.") },
  { topicoId: "t-credito", texto: longo("O lançamento constitui o crédito tributário; a decadência do direito de lançar e a prescrição da cobrança.") },
  // Vínculo ERRADO de propósito (posse ligada a penas): a limpeza tem de descartá-lo.
  { topicoId: "t-pena", texto: longo("A posse se adquire pelo exercício de poderes inerentes à propriedade; esbulho e turbação da posse.") },
];
const m = C.treinarClassificador({ disciplinas, topicos, exemplos });

ok(m.nExemplos === 3, `a limpeza descarta o exemplo que nem o nome do tópico sustenta (ficaram ${m.nExemplos} de 4)`);

let r = C.classificar(m, longo("A resilição unilateral e o distrato extinguem o contrato; a resolução por inadimplemento também."));
ok(r && r.topicoId === "t-contratos" && r.disciplinaId === "civ", "texto longo sobre extinção de contrato → Contratos (Civil)");
ok(r && !r.curto && r.alternativas.length >= 1, "texto longo não é marcado como curto e traz alternativas");

r = C.classificar(m, "dosimetria da pena e critério trifásico");
ok(r && r.disciplinaId === "pen", "texto curto: a disciplina sai certa");
ok(r && r.curto && r.confianca !== "alta", "texto CURTO nunca sai com confiança alta no tópico (a tela pergunta)");

r = C.classificar(m, "lançamento do crédito tributário e decadência", { disciplinaId: "trib" });
ok(r && r.topicoId === "t-credito", "com a disciplina fixada pelo usuário, o tópico sai dela");

ok(C.classificar(m, "receita de bolo de cenoura com cobertura") === null, "texto sem relação com o edital não é classificado");
ok(C.classificar(m, "") === null, "texto vazio devolve null");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: classificador (tópico pelos nomes, disciplina pelos exemplos limpos, texto curto não afirma o tópico)");

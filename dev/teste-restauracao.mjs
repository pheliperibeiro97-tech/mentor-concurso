// O que uma restauração de backup apagaria (v0.24e). Uso: node dev/teste-restauracao.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const { itensQueARestauracaoApaga } = await import(pathToFileURL(resolve(aqui, "..", "src/restauracao.js")).href);
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };

const atual = {
  meta: {}, indicacoes: [{ id: "i1", referencia: "art. 186, CC", tipo: "citacao", citada: {} }, { id: "i2", referencia: "art. 927, CC", tipo: "citacao", citada: {} }, { id: "i3", referencia: "Súmula 7 do STJ", tipo: "juris" }],
  perfis: [{ id: "p1", flashcards: [{ id: "f1", frente: "Prazo?" }, { id: "f2", frente: "Novo cartão" }], topicos: [{ id: "t1", nome: "Prescrição" }] }],
  flashcards: [{ id: "f1", frente: "Prazo?" }, { id: "f2", frente: "Novo cartão" }], // espelho do concurso ativo
};
const antigo = { meta: {}, indicacoes: [{ id: "i3", referencia: "Súmula 7 do STJ", tipo: "juris" }], perfis: [{ id: "p1", flashcards: [{ id: "f1", frente: "Prazo?" }], topicos: [{ id: "t1", nome: "Prescrição" }] }] };
const r = itensQueARestauracaoApaga(atual, antigo);
const por = Object.fromEntries(r.map((x) => [x.colecao, x]));
ok(por.indicacoes && por.indicacoes.quantidade === 2 && /art\. 186/.test(por.indicacoes.exemplos.join()), `citadas que sumiriam: 2 (veio ${JSON.stringify(por.indicacoes)})`);
ok(por.flashcards && por.flashcards.quantidade === 1 && por.flashcards.nome === "flashcard", "o espelho do concurso ativo não conta em dobro");
ok(!por.topicos, "o que está no backup não aparece");
ok(itensQueARestauracaoApaga(atual, JSON.parse(JSON.stringify(atual))).length === 0, "restauração sem perda: lista vazia");
const maior = JSON.parse(JSON.stringify(atual)); maior.indicacoes.push({ id: "i9", referencia: "art. 1º, CF" });
ok(itensQueARestauracaoApaga(atual, maior).length === 0, "backup com MAIS itens que hoje: sem perda");
ok(r[0].quantidade >= r[r.length - 1].quantidade, "ordenado da coleção com mais itens para a com menos");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("restauração: todos os casos ok.");

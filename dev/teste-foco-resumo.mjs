// Foco no RESUMO orienta, não filtra (v0.24l). Uso: node dev/teste-foco-resumo.mjs
// Decisão do usuário: o resumo leva o material marcado INTEIRO; o foco diz em que aprofundar.
// Questões/flashcards/mapa continuam usando o foco para escolher os trechos.
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const M = await import(pathToFileURL(resolve(aqui, "..", "src/fontes-multi.js")).href);
const IA = await import(pathToFileURL(resolve(aqui, "..", "src/ia-provider.js")).href);
const erros = []; const ok = (c, m) => { if (!c) erros.push(m); };

// Loja mínima: só arquivos do computador como fontes (o catálogo do app fica vazio).
const loja = { get: () => ({ documentos: [], resumos: [], indicacoes: [], aulas: [], flashcards: [], topicos: [], disciplinas: [], cadernos: [], config: {} }), cadernoErros: () => [] };
const par = (n, t) => Array.from({ length: n }, (_, i) => `${t} ${i + 1}. `.repeat(40)).join("\n\n");
const arquivos = {
  a: { nome: "civil.txt", texto: par(6, "Capacidade civil e contratos") + "\n\n" + par(2, "A prescrição extingue a pretensão") },
  b: { nome: "penal.txt", texto: par(5, "Teoria do crime e tipicidade") },
};
const ids = ["arq:a", "arq:b"];
const todos = (await Promise.all(ids.map((id) => M.trechosDaFonte(loja, { id, tipo: "arquivo", titulo: arquivos[id.slice(4)].nome }, arquivos)))).flat();

// RESUMO com foco: TODOS os trechos, de TODAS as fontes, na ordem; o foco vai junto
const r = await M.montarEscopoMulti(loja, ids, { foco: "prescrição", arquivos, orcamento: M.ORCAMENTO_RESUMO, integral: true });
ok(todos.length > 6 && todos.every((t) => r.texto.includes(t.texto)), `resumo com foco recebe todos os ${todos.length} trechos`);
ok(r.texto.length >= todos.reduce((a, t) => a + t.texto.length, 0), "nenhum caractere das fontes ficou de fora");
ok(/Teoria do crime/.test(r.texto) && /Capacidade civil/.test(r.texto), "trechos sem o termo do foco também entram");
ok(r.foco === "prescrição" && r.integral === true, "o foco segue no escopo, como orientação");
ok(r.avisos.caracteres === r.texto.length && r.avisos.disponivel <= r.texto.length, "cobertura integral nos números do escopo");
ok(r.avisos.semRelevancia.join() === "penal.txt", "fonte sem nada sobre o foco é apontada (mas entra)");
// a instrução que vai no pedido: ênfase, sem omitir
const instr = IA.instrucaoFocoResumo("prescrição");
ok(/FOCO PEDIDO PELO ALUNO: «prescrição»/.test(instr) && /INTEIRO/.test(instr) && /sem omitir assuntos/.test(instr) && /mais ênfase/.test(instr), "a IA recebe o foco como ênfase, com ordem de resumir tudo");
ok(!/Resuma SÓ|deixe de fora/i.test(instr), "a instrução não manda cortar o resto");

// QUESTÕES/FLASHCARDS com foco: continua filtrando (comportamento mantido)
const q = await M.montarEscopoMulti(loja, ids, { foco: "prescrição", arquivos });
ok(/prescrição/.test(q.texto) && !/Teoria do crime/.test(q.texto) && !q.integral, "geradores de questões seguem filtrando pelo foco");

// RESUMO sem foco: também inteiro
const s = await M.montarEscopoMulti(loja, ids, { arquivos, orcamento: M.ORCAMENTO_RESUMO, integral: true });
ok(todos.every((t) => s.texto.includes(t.texto)) && s.foco === null, "resumo sem foco: tudo");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("teste-foco-resumo: ok");

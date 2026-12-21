// Auditoria F70–F72 (L5): o embaralhamento troca as letras citadas no texto (justificativa, comentário) sem confundir
// o artigo «a» com a letra A. Roda em `npm test`.
import { pathToFileURL } from "node:url"; import { resolve, dirname } from "node:path"; import { fileURLToPath } from "node:url";
const aqui = dirname(fileURLToPath(import.meta.url));
const { trocarLetras } = await import(pathToFileURL(resolve(aqui, "..", "src/questoes-conferencia.js")).href);
const o = [1, 0, 2, 3]; // A e B trocam de lugar
const casos = [
  ["A alternativa a ser marcada é a B.", "A alternativa a ser marcada é a B."],
  ["A alternativa A está errada; a letra b) também.", "A alternativa B está errada; a letra a) também."],
  ["alternativas A e C", "alternativas B e C"],
  ["Itens A, B e D", "Itens B, A e D"],
];
const erros = casos.filter(([e, s]) => trocarLetras(e, o) !== s).map(([e, s]) => `${e} → ${trocarLetras(e, o)} (esperado: ${s})`);
if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log(`OK — trocarLetras: ${casos.length} casos`);

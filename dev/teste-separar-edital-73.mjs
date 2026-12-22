// Frente 73, E7 (A18): a detecção de itens numerados e o corte por frase do «Adicionar ao edital».
// Uso: node dev/teste-separar-edital-73.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const imp = (f) => import(pathToFileURL(resolve(aqui, "..", f)).href);
const { separarEdital, contarItensNumerados } = await imp("src/ia.js");
const { TEXTO_NUMERADO, TEXTO_CORRIDO, TEXTO_MISTO } = await imp("dev/e2e/editais-73.mjs");
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };
const total = (t, porItem) => separarEdital(t, { porItem }).reduce((a, d) => a + d.topicos.length, 0);

ok(contarItensNumerados(TEXTO_NUMERADO) === 7, "numerado: 7 itens");
ok(contarItensNumerados(TEXTO_CORRIDO) === 0, "corrido: nenhum item");
ok(contarItensNumerados(TEXTO_MISTO) === 3, "misto: 3 itens");
ok(contarItensNumerados("Lei de licitações (arts. 1º a 12). Recurso especial") === 0, "«arts. 1º a 12» não conta como item");
ok(contarItensNumerados("1. Pessoas 2. Bens 3. Fatos") === 3, "itens na mesma linha (PDF) contam");
ok(total(TEXTO_NUMERADO, true) === 7 && total(TEXTO_NUMERADO, false) === 20, `numerado: 7 por item, 20 por frase (${total(TEXTO_NUMERADO, true)}/${total(TEXTO_NUMERADO, false)})`);
// Abreviações: só a palavra inteira segura o corte. «nacional», «penal» e «servidores» terminam em «al» e
// «res», e antes não eram separados.
const tops = separarEdital("DIREITO\nSistema tributário nacional. Limitações ao poder de tributar. Direito penal. Crimes. Servidores. Organização. Lei de licitações (arts. 1º a 12). Contratos.")[0].topicos;
ok(JSON.stringify(tops) === JSON.stringify(["Sistema tributário nacional", "Limitações ao poder de tributar", "Direito penal", "Crimes", "Servidores", "Organização", "Lei de licitações (arts. 1º a 12)", "Contratos"]), "corte por frase: " + JSON.stringify(tops));

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: separar edital (itens numerados, corte por frase, abreviações)");

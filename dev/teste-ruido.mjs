// limparRuidoDePaginas: cabeçalho/rodapé repetidos saem; conteúdo repetido NO MEIO da página fica
// (alternativas de lista de questões, «Marque a alternativa CORRETA:»).
// Uso: node dev/teste-ruido.mjs
import { limparRuidoDePaginas } from "../src/estrutura.js";
const erros = []; const ok = (c, m) => { if (!c) erros.push(m); };
const ENUNC = ["", "A prescrição atinge a pretensão nascida da violação do direito subjetivo.", "O prazo decadencial legal não admite renúncia pelas partes interessadas.", "Contra os absolutamente incapazes não corre a prescrição, conforme a lei civil.", "A interrupção da prescrição somente poderá ocorrer uma vez no processo.", "O juiz deve reconhecer de ofício a decadência estabelecida por lei."];
const pag = (n) => ({ n, texto: [
  "TRIBUNAL DE JUSTIÇA DE SÃO PAULO",
  "Curso de Direito Civil",
  `Questão ${n}. ${ENUNC[n]}`,
  "Leia as afirmativas a seguir:",
  `I. ${ENUNC[n].split(" ").reverse().join(" ")}`,
  `II. ${ENUNC[(n % 5) + 1]}`,
  "Marque a alternativa CORRETA:",
  "A As duas afirmativas são verdadeiras.",
  "B A afirmativa I é verdadeira, e a II é falsa.",
  "C A afirmativa II é verdadeira, e a I é falsa.",
  "D As duas afirmativas são falsas.",
  `Comentário: ${ENUNC[n].slice(0, 30)} e o art. ${200 + n}.`,
  "www.cursinho.com.br · material licenciado",
  `Página ${n} de 5`,
].join("\n") });
const limpas = limparRuidoDePaginas([1, 2, 3, 4, 5].map(pag));
const t = limpas[2].texto;
ok(!/TRIBUNAL DE JUSTIÇA/.test(t) && !/Curso de Direito Civil/.test(t), "cabeçalho repetido (topo) sai");
ok(!/www\.cursinho/.test(t) && !/Página 3 de 5/.test(t), "rodapé repetido e número de página saem");
ok(/Leia as afirmativas a seguir:/.test(t) && /Marque a alternativa CORRETA:/.test(t), "comandos repetidos no meio ficam");
ok(["A As duas", "B A afirmativa I", "C A afirmativa II", "D As duas afirmativas são falsas"].every((x) => t.includes(x)), "as quatro alternativas ficam");
ok(/Questão 3\./.test(t) && /Comentário: Contra os absolutamente/.test(t), "conteúdo próprio da página fica");
ok(limpas.length === 5 && limpas.every((p, i) => p.n === i + 1), "mesma quantidade e ordem de páginas");
if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("teste-ruido: ok");

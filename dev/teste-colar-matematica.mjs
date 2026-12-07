// Teste: fórmula colada em LaTeX (o «Copiar» do ChatGPT e do Gemini dá Markdown com $…$ e \[…\])
// vira texto do editor com <sup>/<sub> e símbolos de verdade, e dinheiro («R$ 10,00 e R$ 20,00»)
// não é confundido com fórmula. O caminho do Word (OMML) e do KaTeX/MathML depende do DOM e é
// coberto no navegador (dev/e2e/e2e-v027.mjs, com o que o Word e o Edge copiam de verdade).
//
// Uso: node dev/teste-colar-matematica.mjs
import { latexParaHTML, textoComFormulasParaHTML, temLatex, normalizarLetrasMat } from "../src/colar-matematica.js";

const erros = [];
const igual = (veio, esperado, msg) => { if (veio !== esperado) erros.push(`${msg}\n    esperado: ${JSON.stringify(esperado)}\n    veio:     ${JSON.stringify(veio)}`); };

// ---- 1. LaTeX → HTML do editor --------------------------------------------------------------
const casos = [
  ["M = C(1+i)^n", "M = C(1 + i)<sup>n</sup>", "juros compostos: expoente no parêntese"],
  ["x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}", "x = (−b ± √(b<sup>2</sup> − 4ac))/(2a)", "Bhaskara: fração, raiz e menos de verdade"],
  ["\\sum_{i=1}^{n} x_i", "∑<sub>i=1</sub><sup>n</sup> x<sub>i</sub>", "somatório com limites compactos"],
  ["\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1", "lim<sub>x→0</sub> (sin x)/x = 1", "limite e função com espaço"],
  ["\\sqrt[3]{27} = 3", "∛27 = 3", "raiz cúbica"],
  ["90^\\circ", "90°", "grau"],
  ["\\binom{n}{p} = \\frac{n!}{p!(n-p)!}", "C(n, p) = n!/(p!(n − p)!)", "combinação"],
  ["\\begin{cases} x+y=3 \\\\ x-y=1 \\end{cases}", "{ x + y = 3; x − y = 1", "sistema"],
  ["\\overline{x} = 5", "x̅ = 5", "média com barra"],
  ["x \\leq 2 \\text{ e } y \\neq 0", "x ≤ 2 e y ≠ 0", "texto no meio da fórmula"],
  ["-3 + 5 = 2", "−3 + 5 = 2", "sinal de menos no começo"],
  ["a_n = a_1 + (n-1)r", "a<sub>n</sub> = a<sub>1</sub> + (n − 1)r", "termo da PA"],
  ["J = C \\cdot i \\cdot t", "J = C · i · t", "juros simples"],
  ["10\\%", "10%", "porcentagem"],
  ["\\left( \\frac{1}{2} \\right)^2", "(1/2)<sup>2</sup>", "\\left e \\right somem"],
  ["e^{-x^2}", "e<sup>−x<sup>2</sup></sup>", "expoente dentro de expoente"],
  ["x < y", "x &lt; y", "menor que escapado"],
];
for (const [tex, html, msg] of casos) igual(latexParaHTML(tex), html, msg);

// ---- 2. Texto colado com fórmulas --------------------------------------------------------------
igual(
  textoComFormulasParaHTML("A fórmula é $M = C(1+i)^n$ e custa R$ 10,00 e R$ 20,00."),
  "A fórmula é M = C(1 + i)<sup>n</sup> e custa R$ 10,00 e R$ 20,00.",
  "fórmula entre $ no meio da frase, dinheiro intacto"
);
igual(
  textoComFormulasParaHTML("Bhaskara:\n\\[x = \\frac{-b}{2a}\\]\nfim"),
  "<p>Bhaskara:</p><p>x = (−b)/(2a)</p><p>fim</p>",
  "fórmula em destaque (\\[ \\]) vira parágrafo próprio"
);
igual(
  textoComFormulasParaHTML("A de Bhaskara é \\[x^2\\]. Custa R$ 10,00."),
  "<p>A de Bhaskara é</p><p>x<sup>2</sup>.</p><p>Custa R$ 10,00.</p>",
  "o ponto depois da fórmula em destaque fica com ela"
);
igual(textoComFormulasParaHTML("Custa R$ 10,00 e R$ 20,00."), null, "só dinheiro: o navegador cola sozinho");
igual(textoComFormulasParaHTML("Comprei por $5 e vendi por $10."), null, "dólar sem LaTeX não vira fórmula");
igual(textoComFormulasParaHTML("Texto comum, sem fórmula."), null, "texto comum: nada a fazer");
igual(textoComFormulasParaHTML("$$a^2 + b^2 = c^2$$"), "a<sup>2</sup> + b<sup>2</sup> = c<sup>2</sup>", "Pitágoras entre $$");
igual(textoComFormulasParaHTML("Use \\(x^2\\) aqui <b>"), "Use x<sup>2</sup> aqui &lt;b&gt;", "texto fora da fórmula é escapado");
igual(textoComFormulasParaHTML("𝑀 = 𝐶(1 + 𝑖)ⁿ"), "M = C(1 + i)ⁿ", "letras matemáticas do Word viram letras comuns, ⁿ fica");
igual(temLatex("R$ 1.000,00 ou R$ 2.000,00"), false, "valores em reais não são LaTeX");

// ---- 3. Letras matemáticas ---------------------------------------------------------------------
igual(normalizarLetrasMat("𝑥² + 𝐲₁"), "x² + y₁", "só o bloco de letras matemáticas muda; ² e ₁ ficam");

if (erros.length) { console.error(`FALHOU (${erros.length}):\n- ` + erros.join("\n- ")); process.exit(1); }
console.log("ok: colar fórmulas (LaTeX, dinheiro, letras matemáticas)");

// Teste: fórmula colada em LaTeX (o «Copiar» do ChatGPT e do Gemini dá Markdown com $…$ e \[…\])
// vira texto do editor com <sup>/<sub> e símbolos de verdade, e dinheiro («R$ 10,00 e R$ 20,00»)
// não é confundido com fórmula. O caminho do Word (OMML) e do KaTeX/MathML depende do DOM e é
// coberto no navegador (dev/e2e/e2e-v027.mjs, com o que o Word e o Edge copiam de verdade).
//
// Uso: node dev/teste-colar-matematica.mjs
import { latexParaHTML, textoComFormulasParaHTML, temLatex, normalizarLetrasMat, formulasEmLinha } from "../src/colar-matematica.js";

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

// ---- 4. O que fica em linha (v0.27c): o editor avisa o aluno -----------------------------------
const lista = (x) => formulasEmLinha(x).join(", ");
igual(lista("M = C(1+i)^n e \\sum_{i=1}^n x_i"), "", "expoente e somatório: nada muda de forma, sem aviso");
igual(lista("x = \\frac{-b}{2a}"), "fração", "\\frac do LaTeX");
igual(lista("\\dfrac{1}{2}"), "fração", "\\dfrac também");
igual(lista("<m:f><m:num>1</m:num></m:f>"), "fração", "fração do Word (OMML)");
igual(lista("<m:func><m:fName>sin</m:fName></m:func>"), "", "nome de função do Word não é fração");
igual(lista("<math><mfrac><mi>a</mi><mi>b</mi></mfrac></math>"), "fração", "fração MathML (KaTeX)");
igual(lista('<mrow><mo fence="true">(</mo><mfrac linethickness="0px"><mi>n</mi><mi>p</mi></mfrac><mo fence="true">)</mo></mrow>'), "", "binomial MathML entre parênteses (vira C(n, p)): sem aviso");
igual(lista('<mfrac linethickness="0px"><mi>n</mi><mi>p</mi></mfrac>'), "empilhado", "termos empilhados sem traço e sem parênteses: aviso");
igual(lista("\\begin{pmatrix} 1 & 0 \\\\ 0 & 1 \\end{pmatrix}"), "matriz", "matriz LaTeX");
igual(lista("<m:m><m:mr><m:e>1</m:e></m:mr></m:m>"), "matriz", "matriz do Word");
igual(lista("\\begin{cases} x+y=3 \\\\ x-y=1 \\end{cases}"), "sistema ou equações alinhadas", "sistema com chave");
igual(lista("<math><mtable><mtr><mtd>x</mtd></mtr></mtable></math>"), "matriz", "tabela MathML sem o TeX junto: aviso de matriz");
igual(lista('<math><mtable><mtr><mtd>x</mtd></mtr></mtable><annotation encoding="application/x-tex">\\begin{aligned} x &= 1 \\\\ y &= 2 \\end{aligned}</annotation></math>'), "sistema ou equações alinhadas", "tabela MathML com o TeX do KaTeX: o TeX diz que são equações alinhadas");

// ---- 5. Todo ambiente achatado gera aviso, e o resultado é legível (v0.27d) ------------------
// Auditoria do #139: \begin{smallmatrix} era achatado sem aviso. Cada ambiente que o conversor
// aceita: [LaTeX, texto esperado, aviso esperado].
const AMB = [
  ["\\begin{smallmatrix} a & b \\\\ c & d \\end{smallmatrix}", "a b; c d", "matriz"],
  ["\\begin{matrix} 1 & 0 \\\\ 0 & 1 \\end{matrix}", "1 0; 0 1", "matriz"],
  ["\\begin{pmatrix} 1 & 0 \\\\ 0 & 1 \\end{pmatrix}", "(1 0; 0 1)", "matriz"],
  ["\\begin{bmatrix} 1 & 0 \\\\ 0 & 1 \\end{bmatrix}", "[1 0; 0 1]", "matriz"],
  ["\\begin{Bmatrix} 1 & 0 \\\\ 0 & 1 \\end{Bmatrix}", "{1 0; 0 1}", "matriz"],
  ["\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix}", "|a b; c d|", "matriz"],
  ["\\begin{Vmatrix} a & b \\\\ c & d \\end{Vmatrix}", "‖a b; c d‖", "matriz"],
  ["\\begin{array}{cc} 1 & 0 \\\\ 0 & 1 \\end{array}", "1 0; 0 1", "matriz"],
  ["\\begin{cases} x + y = 3 \\\\ x - y = 1 \\end{cases}", "{ x + y = 3; x − y = 1", "sistema ou equações alinhadas"],
  ["\\begin{dcases} x & a \\\\ y & b \\end{dcases}", "{ x a; y b", "sistema ou equações alinhadas"],
  ["\\begin{rcases} x \\\\ y \\end{rcases}", "x; y }", "sistema ou equações alinhadas"],
  ["\\begin{aligned} x &= 1 \\\\ y &= 2 \\end{aligned}", "x = 1; y = 2", "sistema ou equações alinhadas"],
  ["\\begin{align} x &= 1 \\\\ y &= 2 \\end{align}", "x = 1; y = 2", "sistema ou equações alinhadas"],
  ["\\begin{align*} x &= 1 \\\\ y &= 2 \\end{align*}", "x = 1; y = 2", "sistema ou equações alinhadas"],
  ["\\begin{alignat}{2} x &= 1 \\\\ y &= 2 \\end{alignat}", "x = 1; y = 2", "sistema ou equações alinhadas"],
  ["\\begin{gather} x = 1 \\\\ y = 2 \\end{gather}", "x = 1; y = 2", "sistema ou equações alinhadas"],
  ["\\begin{gathered} x = 1 \\\\ y = 2 \\end{gathered}", "x = 1; y = 2", "sistema ou equações alinhadas"],
  ["\\begin{split} x &= 1 \\\\ &= 2 \\end{split}", "x = 1; =2", "sistema ou equações alinhadas"],
  ["\\begin{multline} a + b \\\\ + c \\end{multline}", "a + b; +c", "sistema ou equações alinhadas"],
  ["\\begin{eqnarray} x &=& 1 \\\\ y &=& 2 \\end{eqnarray}", "x = 1; y = 2", "sistema ou equações alinhadas"],
  ["\\begin{equation} x = 1 \\end{equation}", "x = 1", ""],
  ["\\overset{def}{=}", "=<sup>def</sup>", "empilhado"],
  ["\\underset{x}{=}", "=<sub>x</sub>", "empilhado"],
  ["\\stackrel{?}{=}", "=<sup>?</sup>", "empilhado"],
  ["\\sum_{\\substack{i<n \\\\ j<m}} x", "∑<sub>i &lt; n, j &lt; m</sub> x", "empilhado"],
  // v0.27e: o rótulo da chave é do termo INTEIRO (antes virava índice do «b»).
  ["\\underbrace{a+b}_{n}", "(a + b) [n]", "chave"],
  ["\\overbrace{x+y+z}^{3\\ \\text{termos}}", "(x + y + z) [3 termos]", "chave"],
  ["S = \\underbrace{1 + 1 + \\cdots + 1}_{n \\text{ vezes}} = n", "S = (1 + 1 + ⋯ + 1) [n vezes] = n", "chave"],
  ["\\underbrace{x}_{k}", "x [k]", "chave"],
  ["\\underbrace{a+b}", "a + b", "chave"],
  ["\\cfrac{1}{2}", "1/2", "fração"],
];
for (const [tex, html, aviso] of AMB) {
  igual(latexParaHTML(tex), html, `conversão: ${tex}`);
  igual(lista(tex), aviso, `aviso: ${tex}`);
}
// Word: várias equações num parágrafo (oMathPara) ficam numa linha; fração «lin» já é a/b (fiel).
igual(lista("<m:oMathPara><m:oMath><m:r><m:t>x=1</m:t></m:r></m:oMath><m:oMath><m:r><m:t>y=2</m:t></m:r></m:oMath></m:oMathPara>"), "sistema ou equações alinhadas", "Word: duas equações num parágrafo");
igual(lista("<m:oMathPara><m:oMath><m:r><m:t>x=1</m:t></m:r></m:oMath></m:oMathPara>"), "", "Word: uma equação só no parágrafo");
igual(lista('<m:f><m:fPr><m:type m:val="lin"/></m:fPr><m:num>1</m:num><m:den>2</m:den></m:f>'), "", "Word: fração linear já é a/b");
igual(lista('<m:f><m:fPr><m:type m:val="noBar"/></m:fPr><m:num>n</m:num><m:den>p</m:den></m:f>'), "empilhado", "Word: fração sem traço = empilhado");
igual(lista("<m:eqArr><m:e>x</m:e></m:eqArr>"), "sistema ou equações alinhadas", "Word: eqArr");
igual(lista("<munder><mrow><mi>a</mi></mrow><mo>⏟</mo></munder>"), "chave", "MathML: chave horizontal");

if (erros.length) { console.error(`FALHOU (${erros.length}):\n- ` + erros.join("\n- ")); process.exit(1); }
console.log("ok: colar fórmulas (LaTeX, dinheiro, letras matemáticas)");

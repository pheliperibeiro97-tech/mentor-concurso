// Etapa 3 — Matemática 2D (KaTeX local): desenho, segurança, limite, colagem e texto para a IA.
// Uso: node dev/teste-matematica.mjs
// Sem DOM: o que depende do navegador (sanitize, colagem real, hidratação) está no E2E
// (dev/e2e/e2e-caderno-3.mjs).
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
import { readFileSync, existsSync } from "node:fs";
const aqui = dirname(fileURLToPath(import.meta.url));
const src = (f) => pathToFileURL(resolve(aqui, "..", "src", f)).href;
const katex = (await import("katex")).default;
const M = await import(src("matematica.js"));
const C = await import(src("colar-matematica.js"));
const Q = await import(src("questoes-reais.js"));
const F = await import(src("fontes-multi.js"));
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };
const desenhar = (tex, displayMode = false) => katex.renderToString(tex, { ...M.OPCOES_KATEX, displayMode });

// 1) Versão exata e opções aprovadas.
const pkg = JSON.parse(readFileSync(resolve(aqui, "..", "package.json"), "utf8"));
ok(pkg.dependencies.katex === "0.19.1", "katex fixado em 0.19.1 (sem ^): " + pkg.dependencies.katex);
ok(M.OPCOES_KATEX.trust === false && M.OPCOES_KATEX.throwOnError === false && M.OPCOES_KATEX.maxExpand === 1000 && M.OPCOES_KATEX.output === "htmlAndMathml", "opções do KaTeX como no plano");

// 2) Desenho das fórmulas da fixture: sem erro, com a estrutura 2D esperada.
const FORMULAS = [
  ["x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}", "mfrac"],
  ["M = C(1 + i)^t", "msupsub"],
  ["\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}", "op-limits"],
  ["\\int_0^1 x^2\\,dx = \\frac{1}{3}", "mfrac"],
  ["A = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}", "mtable"],
  ["\\begin{cases} x + y = 5 \\\\ x - y = 1 \\end{cases}", "mtable"],
  ["\\sqrt[3]{27} = 3", "sqrt"],
  ["\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1", "mfrac"],
];
for (const [tex, classe] of FORMULAS) {
  const h = desenhar(tex, true);
  ok(!/katex-error/.test(h) && h.includes(classe) && /<math/.test(h), `desenha ${tex} (${classe})`);
}

// 3) Segurança: trust:false não deixa link, imagem nem atributo HTML; LaTeX não vira HTML cru.
for (const tex of ["\\href{javascript:alert(1)}{x}", "\\url{https://exemplo.invalid}", "\\includegraphics{https://exemplo.invalid/a.png}", "\\htmlClass{x}{y}", "\\htmlId{x}{y}", "\\htmlStyle{color:red}{y}", "\\htmlData{a=b}{y}"]) {
  const h = desenhar(tex);
  ok(!/<a\b|<img\b|href=|src=|class="x"|id="x"|data-a=/.test(h), "trust:false bloqueia " + tex.split("{")[0]);
}
const xss = desenhar("\\text{<script>alert(1)</script>} <img src=x onerror=alert(1)>");
ok(!/<script|<img/.test(xss), "texto com tags sai escapado");
let t0 = Date.now();
const bomba = desenhar("\\def\\a{\\b\\b}\\def\\b{\\c\\c}\\def\\c{\\d\\d}\\def\\d{\\e\\e}\\def\\e{\\f\\f}\\def\\f{\\g\\g}\\def\\g{\\h\\h}\\def\\h{\\i\\i}\\def\\i{\\j\\j}\\def\\j{xx}\\a\\a\\a\\a");
ok(Date.now() - t0 < 200 && /katex-error|Too many expansions/i.test(bomba), "bomba de macros para em < 200 ms (" + (Date.now() - t0) + " ms)");
t0 = Date.now();
desenhar("\\rule{100000em}{100000em}");
ok(Date.now() - t0 < 200, "regra gigante limitada por maxSize");

// 4) Limite de 2.000 caracteres e nó guardado.
ok(M.MAX_TEX === 2000 && M.texValido("x") && !M.texValido("") && !M.texValido("   ") && M.texValido("a".repeat(2000)) && !M.texValido("a".repeat(2001)), "texValido: vazio e > 2000 recusados");
const no = M.noMatHTML('a<b & "c"', false);
ok(no.startsWith('<span class="rt-math" data-tex="a&lt;b &amp; &quot;c&quot;">') && !/<b /.test(no), "noMatHTML escapa o LaTeX no atributo e no fallback: " + no);
ok(M.noMatHTML("x^2", true).startsWith('<div class="rt-math-block" data-tex="x^2">x<sup>2</sup>'), "bloco: div com fallback linear");
ok(M.fallbackDe("\\frac{a}{b}") === C.latexParaHTML("\\frac{a}{b}"), "fallback = latexParaHTML");

// 5) Colagem de texto com LaTeX.
const txt = "Bhaskara: $$x = \\frac{-b}{2a}$$\nJuros: \\(M=C(1+i)^t\\) e R$ 10,00 e R$ 20,00.";
const h1 = C.textoComFormulasParaHTML(txt, { desenhar: true });
ok(h1.includes('<div class="rt-math-block" data-tex="x = \\frac{-b}{2a}">') && h1.includes('<span class="rt-math" data-tex="M=C(1+i)^t">') && h1.includes("R$ 10,00 e R$ 20,00"), "texto colado: bloco, em linha e dinheiro intacto");
ok(!/<p><div/.test(h1), "bloco não fica dentro de <p>");
ok(!/rt-math/.test(C.textoComFormulasParaHTML(txt) || ""), "sem a opção desenhar, o caminho antigo (linear) não muda");
const longa = "$$" + "x+".repeat(1100) + "1$$";
const h2 = C.textoComFormulasParaHTML("Longa: " + longa, { desenhar: true }) || "";
ok(!/data-tex/.test(h2) && C.formulasLongas("Longa: " + longa) === 1, "acima de 2.000: não vira nó e é contada como longa");
ok(C.textoComFormulasParaHTML("custa R$ 10,00 e R$ 20,00", { desenhar: true }) == null, "só dinheiro: o navegador cola sozinho");

// 6) Texto para a IA: LaTeX das fórmulas novas; nota antiga igual à de hoje.
const salvo = '<p>Bhaskara:</p><div class="rt-math-block" data-tex="x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}">x = (−b ± √(b<sup>2</sup> − 4ac))/(2a)</div><p>Juros: <span class="rt-math" data-tex="M=C(1+i)^t">M=C(1+i)<sup>t</sup></span> e matriz <span class="rt-math" data-tex="a &amp; b \\\\ c &lt; d">x</span>.</p>';
const ia = Q.resumoParaIA(salvo);
ok(ia.includes("\\[x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}\\]") && ia.includes("\\(M=C(1+i)^t\\)") && ia.includes("\\(a & b \\\\ c < d\\)"), "resumoParaIA leva o LaTeX (entidades decodificadas): " + ia);
ok(!/b 2|<sup>|\uE000/.test(ia), "resumoParaIA sem «b 2», tag ou marcador interno");
const antiga = "<p>Bhaskara antigo: x = (−b ± √(b<sup>2</sup> − 4ac))/(2a) e x<sub>1</sub>.</p>";
ok(Q.resumoParaIA(antiga) === Q.linhasDeHTML(antiga), "nota antiga: resumoParaIA = linhasDeHTML");
ok(Q.formulasComoTex(antiga) === antiga, "nota antiga: formulasComoTex não muda nada");
ok(Q.comFormulasTex(salvo, (h) => h.replace(/<[^>]+>/g, "")).includes("\\(M=C(1+i)^t\\)"), "comFormulasTex funciona com outro extrator");

// 7) Auxiliares globais sem mudança: mesma saída da `main` (antes/texto-derivado.json).
const REF = resolve(aqui, "..", "..", "RECONSTRUCAO/59_AUDITORIA_CADERNO_RESUMOS/etapa-3-matematica-katex/antes/texto-derivado.json");
if (existsSync(REF)) {
  const ref = JSON.parse(readFileSync(REF, "utf8"));
  ok(Q.linhasDeHTML(ref.entrada) === ref.linhasDeHTML, "linhasDeHTML igual à main");
  const store = readFileSync(resolve(aqui, "..", "src/store.js"), "utf8");
  ok(store.replace(/\r\n/g, "\n").includes(ref.fonteStripHTML.replace(/\r\n/g, "\n")), "stripHTML com o mesmo código da main");
} else console.log("(referência da main fora deste checkout: comparação de auxiliares pulada)");

// 8) trechosDaFonte: sem paraIA, igual a hoje; com paraIA, LaTeX.
const lojaFake = (html) => ({ get: () => ({ resumos: [{ id: "r1", titulo: "Mat", conteudoHTML: html }], documentos: [], gravacoes: [] }) });
const semIA = await F.trechosDaFonte(lojaFake(salvo), { id: "res:r1" });
const comIA = await F.trechosDaFonte(lojaFake(salvo), { id: "res:r1" }, {}, { paraIA: true });
const juntar = (ts) => ts.map((t) => t.texto).join(" ");
ok(!/\\frac|\\\(/.test(juntar(semIA)), "trechosDaFonte sem paraIA: texto linear (chat de perguntas, busca)");
ok(juntar(comIA).includes("\\frac{-b \\pm") && juntar(comIA).includes("\\(M=C(1+i)^t\\)"), "trechosDaFonte com paraIA: LaTeX");
const semIAq = await F.trechosDaFonte(lojaFake(salvo), { id: "res:r1" }, {}, { semQuestoes: true, paraIA: true });
ok(juntar(semIAq).includes("\\(M=C(1+i)^t\\)"), "trechosDaFonte semQuestoes + paraIA: LaTeX");
const antigaSem = await F.trechosDaFonte(lojaFake(antiga), { id: "res:r1" });
const antigaCom = await F.trechosDaFonte(lojaFake(antiga), { id: "res:r1" }, {}, { paraIA: true });
ok(juntar(antigaSem) === juntar(antigaCom), "nota antiga: paraIA não muda nada");

if (erros.length) { console.error("FALHOU:\n - " + erros.join("\n - ")); process.exit(1); }
console.log("ok: matemática 2D (KaTeX " + katex.version + ")");

// Etapa 5: limpeza da saída da IA no resumo (limparHTMLResumo). Uma cor de grifo só (amarelo),
// no máximo 2 grifos por seção <h3>, Destaque e tabela com as classes do editor.
// `sanitize` e `previaTexto` precisam do DOM e são testados no navegador pelo E2E
// dev/e2e/e2e-resumos-5.mjs.
// Uso: node dev/teste-resumo-limpeza.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const { limparHTMLResumo, umaCorSo, limitarGrifos, MAX_GRIFOS_SECAO } = await import("../src/ia-provider.js");
const aqui = dirname(fileURLToPath(import.meta.url));

const erros = [];
const ok = (cond, msg) => { if (!cond) erros.push(msg); };
const conta = (s, re) => (s.match(re) || []).length;
const grifosPorSecao = (s) => s.split(/<h3\b/i).map((p) => conta(p, /<mark\b/gi));

// Fixture sintética (a mesma das capturas da Etapa 5), com desvios de propósito.
const FIX = readFileSync(resolve(aqui, "fixtures-office/saida-ia-sintetica-resumo.txt"), "utf8");
const out = limparHTMLResumo(FIX);

// 1. Limite de grifos: no máximo 2 por seção, os 2 primeiros na ordem; o texto do 3º continua.
ok(MAX_GRIFOS_SECAO === 2, "limite é 2");
ok(grifosPorSecao(out).every((n) => n <= 2), "no máximo 2 grifos por seção: " + grifosPorSecao(out));
ok(/<mark class="rt-mk-amarelo">Na compensatória, o credor escolhe<\/mark>[^]*<mark class="rt-mk-amarelo">Na moratória, pode exigir a pena junto com a obrigação principal<\/mark>/.test(out), "os 2 primeiros grifos da seção ficam, na ordem");
ok(out.includes("Para exigir a pena, não é preciso alegar prejuízo") && !/<mark[^>]*>Para exigir a pena/.test(out), "o 3º grifo é desfeito e o texto fica");
ok(conta(out, /<mark\b/gi) === conta(out, /<\/mark>/gi), "aberturas e fechamentos de <mark> batem");

// 2. Uma cor só: nenhum rt-tx-*, nenhum rt-mk-* além do amarelo; o texto dos spans desfeitos fica.
ok(!/rt-tx-/.test(out), "nenhuma classe rt-tx-*");
ok(!/rt-mk-(?!amarelo)/.test(out), "nenhum grifo de outra cor");
ok(!/<span\b/i.test(out) && !/<\/span>/i.test(out), "spans sem classe são desfeitos");
ok(out.includes("não pode exigir indenização suplementar") && out.includes("mínimo da indenização"), "o texto dos spans desfeitos continua");
ok(!/style=/i.test(out), "o style do grifo não passa");
{
  const r = umaCorSo('<p><span class="rt-tx-vermelho"><b>forte</b> e fraco</span> <span class="rt-mk-verde outra">x</span> <b class="rt-tx-azul">b</b></p>');
  ok(r === '<p><b>forte</b> e fraco <span class="outra">x</span> <b>b</b></p>', "negrito dentro de span desfeito fica; classe não-cor fica; classe de cor sai de outras tags: " + r);
  const aninhado = umaCorSo('<span class="rt-tx-roxo">a <span class="x">b</span> c</span>');
  ok(aninhado === 'a <span class="x">b</span> c', "span aninhado: só o desfeito perde o fechamento: " + aninhado);
}

// 3. Destaque, tabela, markdown e cercas.
ok(/<blockquote class="rt-callout"><b>Atenção:<\/b>/.test(out), "<blockquote> vira Destaque (rt-callout)");
ok(/<table class="rt-tabela">/.test(out) && !/<table(?! class="rt-tabela")/.test(out), "<table> ganha rt-tabela");
ok(out.includes("<b>Para lembrar:</b>") && !out.includes("**"), "**x** vira <b>");
ok(!out.includes("```"), "cercas de código removidas");

// 4. Sem obrigação de grifo: seção sem grifo continua sem grifo; seção com 1 continua com 1.
{
  const r = limparHTMLResumo("<h3>A</h3><p>sem grifo</p><h3>B</h3><p><mark>um</mark></p>");
  ok(JSON.stringify(grifosPorSecao(r)) === "[0,0,1]", "seções sem grifo não ganham grifo: " + grifosPorSecao(r));
}
// Antes do 1º <h3> conta como uma seção; o contador zera em cada <h3>.
{
  const r = limitarGrifos("<p><mark>1</mark><mark>2</mark><mark>3</mark></p><h3>X</h3><p><mark>4</mark><mark>5</mark><mark>6</mark></p>", 2);
  ok(r === "<p><mark>1</mark><mark>2</mark>3</p><h3>X</h3><p><mark>4</mark><mark>5</mark>6</p>", "contador por seção, incluindo antes do 1º h3: " + r);
}

if (erros.length) { console.log("FALHAS:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("teste-resumo-limpeza: ok");

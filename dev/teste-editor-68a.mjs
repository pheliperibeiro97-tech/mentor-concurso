// Teste unitário da Frente 68, Etapa A (editor rico): barra, grupos de contexto e regras de CSS.
// O comportamento no navegador (teclado, listas, tabela, impressão) está em dev/e2e/e2e-editor-68a.mjs.
// Uso: node dev/teste-editor-68a.mjs
import { registerHooks } from "node:module";
import fs from "node:fs";
registerHooks({
  load(url, ctx, next) {
    if (url.includes(".svg")) return { format: "module", shortCircuit: true, source: "export default '<svg></svg>';" };
    return next(url, ctx);
  },
});
const { toolbarHTML, CORES_DESTAQUE } = await import("../src/editor-rico.js");
const css = fs.readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const erros = [];
const ok = (cond, msg) => { if (!cond) erros.push(msg); };

const html = toolbarHTML({ arquivo: true });
// A6: 7 cores, verde (padrão) primeiro e sem classe própria; o grupo nasce escondido.
ok(CORES_DESTAQUE.length === 7 && CORES_DESTAQUE[0][0] === "verde" && CORES_DESTAQUE[0][1] === "", "CORES_DESTAQUE: 7 cores, verde padrão primeiro");
const gD = html.match(/<span class="rt-grupo rt-ctx rt-ctx-destaque"[^>]*hidden>([\s\S]*?)<\/span>/);
ok(gD && (gD[1].match(/data-rt="destaque-cor"/g) || []).length === 7, "grupo de cores do Destaque: 7 amostras, escondido");
// A7: 7 ações de tabela, grupo escondido; dica do botão Tabela fala do Tab.
const gT = html.match(/<span class="rt-grupo rt-ctx rt-ctx-tabela"[^>]*hidden>([\s\S]*?)<\/span>/);
const acoes = ["tab-linha-acima", "tab-linha-abaixo", "tab-col-esq", "tab-col-dir", "tab-excl-linha", "tab-excl-col", "tab-excl-tabela"];
ok(gT && acoes.every((a) => gT[1].includes(`data-rt="${a}"`)), "grupo de tabela: 7 ações, escondido");
ok(/data-rt="table"[^>]*Tab na última célula cria uma linha/.test(html), "dica do botão Tabela menciona o Tab na última célula");
// A1: a dica do «/» vem antes do «Importar arquivo» (cabe na 2ª linha) e tem a frase completa na dica.
ok(html.indexOf("rt-dica") < html.indexOf("data-rt-arquivo-btn") && /rt-dica[^>]*data-tip="Digite \/ no texto/.test(html), "dica do / antes do Importar, com data-tip");
ok(/\.rt-toolbar \.rt-bloco \{ min-height: 0; height: 30px; margin-top: 0;/.test(css), "seletores da barra com 30 px no mouse");
ok(/@media \(max-width: 700px\) and \(pointer: coarse\) \{ \.rt-toolbar \.rt-bloco \{ height: 44px; \} \}/.test(css), "seletores da barra com 44 px no celular");
// A2: recuo da citação e do Destaque nos 4 níveis.
for (let n = 1; n <= 4; n++) {
  ok(css.includes(`blockquote.rt-ind-${n} { margin-left: calc(${2 * n}em / .92); }`), `citação com recuo ${n}`);
  ok(css.includes(`blockquote.rt-callout.rt-ind-${n} { margin-left: ${2 * n}em; }`), `Destaque com recuo ${n}`);
}
// A3/A4: marcadores por nível (2 a 12), na ordem combinada (D-68d, D-68a).
const UL = ["disc", "circle", "square", '"– "', '"▹ "', '"· "'], OL = ["decimal", "lower-alpha", "lower-roman"];
for (let d = 2; d <= 12; d++) {
  const pre = ":is(.rt-editor, .resumo-corpo, .cad-editor) " + ":is(ul, ol) ".repeat(d - 1);
  ok(css.includes(`${pre}ul { list-style-type: ${UL[(d - 1) % 6]}; }`), `tópicos no nível ${d}`);
  ok(css.includes(`${pre}ol { list-style-type: ${OL[(d - 1) % 3]}; }`), `numerada no nível ${d}`);
}
// A5: caixa de 13 px; A6: 6 classes de cor.
ok(/ul\.rt-check > li::before \{ width: 13px; height: 13px;/.test(css), "caixa do checklist com 13 px");
for (const [n] of CORES_DESTAQUE.slice(1)) ok(css.includes(`blockquote.rt-callout.rt-callout-${n} { --cor-destaque:`), `cor do Destaque: ${n}`);
// O sanitizador da leitura aceita as classes novas (rt-*).
const resumos = fs.readFileSync(new URL("../src/screens/resumos.js", import.meta.url), "utf8");
ok(/const CLASSE_OK = \/\^rt-\[a-z0-9-\]\+\$\//.test(resumos) && /^rt-[a-z0-9-]+$/.test("rt-callout-vermelho"), "sanitizador da leitura aceita rt-callout-<cor>");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("ok: editor-rico Frente 68, Etapa A (barra, cores do Destaque, tabela, listas, recuo)");

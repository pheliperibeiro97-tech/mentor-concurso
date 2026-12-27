// Teste unitário da Etapa 1A do Editor Rico (dicas da barra e blocos do menu «/»).
// Uso: node dev/teste-editor-1a.mjs
import { registerHooks } from "node:module";

// `src/icones.js` usa `?raw` do Vite em arquivos `.svg`; no Node puro devolvemos SVG stub.
registerHooks({
  load(url, ctx, next) {
    if (url.includes(".svg")) return { format: "module", shortCircuit: true, source: "export default '<svg></svg>';" };
    return next(url, ctx);
  },
});

const { toolbarHTML, BLOCOS } = await import("../src/editor-rico.js");

const erros = [];
const ok = (cond, msg) => { if (!cond) erros.push(msg); };

const html = toolbarHTML({ arquivo: true });
ok(html.includes('data-rt="ul"') && html.includes("Lista com tópicos  ( * )"), "dica de lista com tópicos deve indicar ( * )");
ok(!html.includes("Lista com tópicos  ( - )"), "dica antiga ( - ) não deve permanecer");
ok(html.includes('data-rt="callout"') && html.includes('data-tip="Destaque"'), "dica de Destaque não deve anunciar atalho ( ! )");
ok(!html.includes("Destaque  ( ! )"), "dica antiga ( ! ) não deve permanecer");
ok(BLOCOS.length === 15 && BLOCOS[BLOCOS.length - 1].id === "math", "BLOCOS deve manter os 15 itens (Imagem entrou na F76) até Expressão matemática");

if (erros.length) {
  console.error("FALHOU:\n- " + erros.join("\n- "));
  process.exit(1);
}
console.log("ok: editor-rico etapa 1A (dicas e blocos)");

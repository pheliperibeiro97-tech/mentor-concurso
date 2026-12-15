// Teste unitário da Etapa 1B do Editor Rico: regra de cores por matiz, botões neutros da barra e
// grifo da IA como <mark>. A normalização no DOM (colar, salvar, cursor) é coberta pelo E2E
// dev/e2e/e2e-caderno-1b.mjs, porque o Node não tem DOM.
// Uso: node dev/teste-editor-1b.mjs
import { registerHooks } from "node:module";

// `src/icones.js` usa `?raw` do Vite em arquivos `.svg`; no Node puro devolvemos o nome do ícone.
registerHooks({
  load(url, ctx, next) {
    if (url.includes(".svg")) {
      const nome = (url.match(/icons\/([a-z0-9-]+)\.svg/) || [])[1] || "x";
      return { format: "module", shortCircuit: true, source: `export default '<svg data-ic="${nome}"></svg>';` };
    }
    return next(url, ctx);
  },
});

const { toolbarHTML, classeDeCor, distMatiz, rgbDeCor } = await import("../src/editor-rico.js");

const erros = [];
const ok = (cond, msg) => { if (!cond) erros.push(msg); };
const igual = (obtido, esperado, msg) => ok(obtido === esperado, `${msg}: esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(obtido)}`);

// Distância circular entre matizes (vermelho perto de 0°/360°).
igual(distMatiz(355, 5), 10, "distMatiz 355°×5°");
igual(distMatiz(0, 360), 0, "distMatiz 0°×360°");
igual(distMatiz(10, 200), 170, "distMatiz 10°×200°");

// Leitura de cor.
igual(JSON.stringify(rgbDeCor("rgba(250, 204, 21, 0.32)")), "[250,204,21]", "rgba ignora o alfa");
igual(JSON.stringify(rgbDeCor("#f00")), "[255,0,0]", "hex de 3 dígitos");
igual(rgbDeCor("rgba(0, 0, 0, 0)"), null, "transparente não é cor");
igual(rgbDeCor("transparent"), null, "transparent não é cor");

// Cor do texto (decisão da auditoria, revisão 2: laranja não vira vermelho; #FF0000 é vermelho).
const TEXTO = [
  ["#ef4444", "vermelho"], ["#3b82f6", "azul"], ["#16a34a", "verde"], ["#a855f7", "roxo"], // paleta
  ["rgb(220, 38, 38)", "vermelho"], ["rgb(211, 36, 36)", "vermelho"] /* frente 60 (P3) */, ["rgb(37, 99, 235)", "azul"], ["rgb(21, 128, 61)", "verde"], ["rgb(147, 51, 234)", "roxo"], // CSS do claro
  ["rgb(248, 113, 113)", "vermelho"], ["rgb(147, 197, 253)", "azul"], ["rgb(74, 222, 128)", "verde"], ["rgb(216, 180, 254)", "roxo"], // CSS do escuro
  ["#FF0000", "vermelho"], ["#0070C0", "azul"], // Word
  ["rgb(255, 0, 40)", "vermelho"], // matiz 351°: só casa com distância circular
  ["#f97316", null], ["#808080", null], ["rgb(20, 20, 20)", null], // laranja, cinza, quase preto
  ["rgb(25, 37, 32)", null], ["rgb(233, 238, 232)", null], // texto padrão do claro e do escuro
];
for (const [css, esp] of TEXTO) igual(classeDeCor(css, "texto"), esp, `texto ${css}`);

// Grifo.
const MARCA = [
  ["#fff3a0", "amarelo"], ["#bbf7d0", "verde"], ["#bfdbfe", "azul"], ["#fbcfe8", "rosa"], // paleta
  ["rgba(250, 204, 21, 0.32)", "amarelo"], ["rgba(34, 197, 94, 0.3)", "verde"], ["rgba(59, 130, 246, 0.34)", "azul"], ["rgba(236, 72, 153, 0.3)", "rosa"], // escuro
  ["#FFFF00", "amarelo"], ["rgb(255, 255, 0)", "amarelo"], // Word
  ["#22d3ee", null], ["#808080", null], ["rgb(255, 255, 255)", null],
];
for (const [css, esp] of MARCA) igual(classeDeCor(css, "marca"), esp, `grifo ${css}`);

// Barra: «Sem grifo» e «Cor padrão» (valor vazio) e o ícone da cor do texto.
const html = toolbarHTML({ arquivo: true });
ok(/data-rt="marca" data-val="" [^>]*aria-label="Sem grifo"/.test(html), "barra deve ter «Sem grifo» (data-rt=marca, data-val vazio)");
ok(/data-rt="cor" data-val="" [^>]*aria-label="Cor padrão do texto"/.test(html), "barra deve ter «Cor padrão do texto» (data-rt=cor, data-val vazio)");
igual((html.match(/data-rt="(marca|cor)"/g) || []).length, 10, "botões de cor/grifo na barra");
ok(html.includes('data-ic="palette"') && !html.includes('data-ic="baseline"'), "grupo da cor usa o ícone palette, não baseline");

// Grifo da IA vira <mark class="rt-mk-amarelo"> (antes <span>).
const { limparHTMLResumo } = await import("../src/ia-provider.js");
const ia = limparHTMLResumo('<p>A <mark>regra central</mark> e <mark class="x">o prazo</mark>.</p>');
igual(ia, '<p>A <mark class="rt-mk-amarelo">regra central</mark> e <mark class="rt-mk-amarelo">o prazo</mark>.</p>', "limparHTMLResumo");

if (erros.length) {
  console.error("FALHOU:\n- " + erros.join("\n- "));
  process.exit(1);
}
console.log("ok: editor-rico etapa 1B (matiz, barra, grifo da IA)");

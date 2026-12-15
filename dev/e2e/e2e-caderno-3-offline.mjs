// E2E Etapa 3 — item 16: offline real. Build de produção servido pelo `vite preview`, service worker
// ativo; depois de instalado, a rede é cortada (setOffline) e a página com fórmula tem de desenhar,
// com o KaTeX e as fontes vindos do cache do PWA. Mede também o que o PWA baixa na instalação e o
// que é pedido em uso (§4.4). Uso: npm run build && npx vite preview --port 4173 --strictPort
//   e depois: node dev/e2e/e2e-caderno-3-offline.mjs
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";

const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:4173";
let certos = 0, falhas = 0;
const ok = (nome, cond, det = "") => { if (cond) { certos++; console.log(`OK    ${nome}${det ? " · " + det : ""}`); } else { falhas++; console.log(`FALHA ${nome}${det ? " · " + det : ""}`); } };

const ctx = await abrirPerfil("e2e3-off-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "allow", viewport: { width: 1366, height: 860 } });
const pedidos = [];
ctx.on("request", (r) => { const u = r.url(); if (u.startsWith(APP)) pedidos.push({ u: u.slice(APP.length), sw: !!r.serviceWorker() }); });
await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
const p = ctx.pages()[0];
const erros = [];
p.on("pageerror", (e) => erros.push(String(e.message || e)));

// 1) primeira visita: o SW instala e pré-armazena
await p.goto(APP + "/");
await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.ready.then(() => true), null, { timeout: 30000 });
await p.waitForTimeout(4000);
const cacheInfo = await p.evaluate(async () => {
  const nomes = await caches.keys(); const urls = [];
  for (const n of nomes) { const c = await caches.open(n); (await c.keys()).forEach((rq) => urls.push(rq.url)); }
  return { nomes, total: urls.length, katex: urls.filter((u) => /katex/i.test(u)).map((u) => u.replace(location.origin, "")) };
});
const katexJs = cacheInfo.katex.filter((u) => /\.js/.test(u)), katexCss = cacheInfo.katex.filter((u) => /\.css/.test(u)), fontes = cacheInfo.katex.filter((u) => /\.woff2/.test(u));
ok("instalação: o PWA pré-armazena o chunk, o CSS e as fontes do KaTeX", katexJs.length >= 1 && katexCss.length >= 1 && fontes.length >= 10, `${cacheInfo.total} itens no cache; KaTeX: ${katexJs.length} js, ${katexCss.length} css, ${fontes.length} woff2`);

// 2) recarrega para ficar sob controle do SW; o app em uso sem fórmula não executa o chunk
await p.reload(); await p.waitForTimeout(2500);
const controlado = await p.evaluate(() => !!navigator.serviceWorker.controller);
ok("página controlada pelo service worker", controlado);
await popular(p);
const antesUso = pedidos.length;
const ids = await p.evaluate(() => {
  const st = window.app.store;
  const c = st.addCaderno("Offline (sintético)", null);
  const pg = st.addResumo({ titulo: "Fórmula offline", cadernoId: c.id, conteudoHTML: '<p>Bhaskara:</p><div class="rt-math-block" data-tex="x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}">x</div><p>Juros: <span class="rt-math" data-tex="M = C(1 + i)^t">M</span>.</p>' });
  localStorage.setItem("mentor_caderno_abertos_v1", JSON.stringify([c.id])); localStorage.setItem("mentor_resumos_visao", "caderno");
  return { c: c.id, pg: pg.id };
});
const katexCarregadoAntes = await p.evaluate(() => performance.getEntriesByType("resource").filter((e) => /katex/i.test(e.name) && /\.js/.test(e.name)).length);
ok("em uso, sem fórmula na tela, o chunk do KaTeX não é carregado", katexCarregadoAntes === 0, `recursos KaTeX js carregados: ${katexCarregadoAntes}`);
void antesUso;

// 3) corta a rede e recarrega: tudo vem do cache
await p.evaluate(async () => { const st = window.app.store; if (st.salvarAgora) await st.salvarAgora(); });
await p.waitForTimeout(2500); // gravação com atraso do store
await ctx.setOffline(true);
await p.reload(); await p.waitForTimeout(3000);
const persistiu = await p.evaluate(() => window.app.store.get().resumos.some((r) => r.titulo === "Fórmula offline"));
ok("offline: a página criada antes continua salva", persistiu);
await p.evaluate(() => { window.app.navigate("hoje"); window.app.navigate("resumos"); });
await p.waitForSelector(".cad-app", { timeout: 15000 });
for (let i = 0; i < 4; i++) { const f = p.locator('.cad-seta[aria-expanded="false"]'); if (!(await f.count())) break; await f.first().click(); await p.waitForTimeout(100); }
await p.locator(".cad-no-pag", { hasText: "Fórmula offline" }).first().click();
await p.waitForFunction(() => document.querySelectorAll("[data-cad-editor] .katex").length >= 2, null, { timeout: 15000 }).catch(() => {});
const r = await p.evaluate(async () => {
  const ed = document.querySelector("[data-cad-editor]");
  await document.fonts.ready;
  const fontesOk = [...document.fonts].filter((f) => /KaTeX/.test(f.family) && f.status === "loaded").map((f) => f.family);
  const fr = ed.querySelector(".rt-math-block .katex-html");
  return { online: navigator.onLine, katex: ed.querySelectorAll(".katex").length, erroDesenho: ed.querySelectorAll(".rt-math-erro").length, altura: fr ? Math.round(fr.getBoundingClientRect().height) : 0, fontes: [...new Set(fontesOk)] };
});
ok("offline: as fórmulas desenham (KaTeX do cache)", !r.online && r.katex >= 2 && r.erroDesenho === 0 && r.altura > 30, JSON.stringify({ online: r.online, katex: r.katex, altura: r.altura }));
ok("offline: as fontes do KaTeX carregam do cache", r.fontes.length >= 2, r.fontes.join(", "));
const jsOffline = await p.evaluate(() => performance.getEntriesByType("resource").filter((e) => /katex/i.test(e.name)).map((e) => ({ n: e.name.split("/").pop(), b: e.transferSize })));
ok("offline: o chunk foi pedido só ao abrir a página com fórmula", jsOffline.some((x) => /\.js$/.test(x.n)), jsOffline.map((x) => x.n).join(", "));
await ctx.setOffline(false);
ok("sem erros de página", erros.length === 0, erros.slice(0, 3).join(" | "));
console.log(`\n${certos} OK · ${falhas} FALHA`);
await ctx.close();
process.exit(falhas ? 1 : 0);

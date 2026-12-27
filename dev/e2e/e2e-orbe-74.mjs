// Frente 74, E8: contraste do orbe (.orb) nas 4 paletas × 2 temas, CALCULADO a partir das cores computadas.
// Metas: ponto × disco >= 3:1 e disco (silhueta) × fundo >= 3:1. O «M» da barra lateral só é medido (não muda).
// Também grava a folha de amostras e as capturas das telas com orbe (Hoje, Mentor, Edital).
// Uso: E2E_APP=http://localhost:1423 node dev/e2e/e2e-orbe-74.mjs [pastaDeCapturas]
import fs from "node:fs"; import path from "node:path";
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";
const APP = process.env.E2E_APP || "http://localhost:1420";
const SAIDA = process.argv[2] || ""; if (SAIDA) fs.mkdirSync(SAIDA, { recursive: true });
const res = []; let falhas = 0;
const ok = (n, c, x = "") => { if (!c) falhas++; const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const PALETAS = ["floresta", "azul", "neutra", "ameixa"], TEMAS = ["claro", "escuro"], TAMANHOS = [16, 18, 22, 28, 56];

const ctx = await abrirPerfil("f74e8-", { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 900 } });
await ctx.route("**/*", (r) => { const u = r.request().url(); return (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) ? r.continue() : r.abort(); });
const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
await p.goto(APP + "/"); await p.waitForTimeout(2500);
await popular(p);

// Folha de amostras montada dentro do app: um bloco por paleta × tema (atributos no <html>, um de cada vez).
const medir = (pal, tema) => p.evaluate(({ pal, tema, TAMANHOS }) => {
  const h = document.documentElement;
  h.setAttribute("data-tema", tema); if (pal === "floresta") h.removeAttribute("data-paleta"); else h.setAttribute("data-paleta", pal);
  document.getElementById("folha-orbe")?.remove();
  const f = document.createElement("div"); f.id = "folha-orbe";
  f.style.cssText = "position:fixed;inset:0;z-index:99999;background:var(--bg);color:var(--text);padding:24px;font:14px system-ui;overflow:auto";
  f.innerHTML = `<div style="margin-bottom:12px">${pal} · ${tema}</div><div id="fo-linha" style="display:flex;gap:24px;align-items:center;padding:16px;background:var(--bg)">${TAMANHOS.map((t) => `<span class="orb" style="width:${t}px;height:${t}px"></span>`).join("")}</div>
  <div style="display:flex;gap:24px;align-items:center;padding:16px;background:var(--surface);margin-top:8px">${TAMANHOS.map((t) => `<span class="orb" style="width:${t}px;height:${t}px"></span>`).join("")}</div>
  <div class="sidebar" style="position:static;width:220px;height:auto;margin-top:8px;padding:12px;background:var(--side-bg-1)"><span id="fo-m" style="font:700 28px system-ui;color:var(--side-text)">M</span></div>`;
  document.body.appendChild(f);
  const rgb = (s) => { const n = (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number); return /^color\(/.test(s.trim()) ? n.map((v) => Math.round(v * 255)) : n; }; // color(srgb 0-1) ou rgb(0-255)
  const sond = (css, prop) => { const e = document.createElement("i"); e.style[prop] = css; f.appendChild(e); const v = getComputedStyle(e)[prop]; e.remove(); return rgb(v); };
  const orb = f.querySelector(".orb"), cs = getComputedStyle(orb);
  const disco = rgb(cs.backgroundColor);
  const ponto = rgb((cs.backgroundImage.match(/(?:rgba?|color)\([^)]*\)/) || [""])[0]); // F76: a cor de verdade do ponto (na Neutra escura ele é escuro)
  const fundo = sond("var(--bg)", "color"), surf = sond("var(--surface)", "color");
  // anel: primeira cor do box-shadow inset (se houver); sem anel a silhueta é o próprio disco
  const mS = cs.boxShadow.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/), mA = cs.boxShadow.match(/rgba?\([^)]*\)/);
  const anel = !/inset/.test(cs.boxShadow) ? null : mS ? [mS[1], mS[2], mS[3]].map((v) => Math.round(v * 255)) : mA ? rgb(mA[0]) : null;
  const m = sond("var(--side-text)", "color"), mfundo = sond("var(--side-bg-1)", "backgroundColor");
  const textoPonto = cs.backgroundImage;
  return { disco, ponto, fundo, surf, anel, m, mfundo, textoPonto, box: cs.boxShadow };
}, { pal, tema, TAMANHOS });
const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((u, v) => v - u); return (x + 0.05) / (y + 0.05); };

const tabela = [];
for (const tema of TEMAS) for (const pal of PALETAS) {
  const m = await medir(pal, tema);
  const sil = tema === "escuro" && m.anel ? m.anel : m.disco; // silhueta contra o fundo: no escuro é o anel --primary; no claro, o disco
  const cPonto = cr(m.ponto, m.disco), cFundo = cr(sil, m.fundo), cSurf = cr(sil, m.surf), cM = cr(m.m, m.mfundo);
  tabela.push({ pal, tema, cPonto, cFundo, cSurf, cM, disco: m.disco.join(","), anel: m.anel?.join(",") || "-" });
  const r = (n) => n.toFixed(2);
  ok(`${pal}/${tema}: ponto × disco >= 3`, cPonto >= 3, r(cPonto));
  ok(`${pal}/${tema}: silhueta × fundo >= 3`, cFundo >= 3, `${r(cFundo)} (sobre superfície ${r(cSurf)})`);
  ok(`${pal}/${tema}: silhueta × superfície >= 3`, cSurf >= 3, r(cSurf));
  console.log(`      «M» × barra ${r(cM)} · disco rgb(${m.disco}) · anel ${m.anel ? "rgb(" + m.anel + ")" : "-"}`);
  if (SAIDA) await p.screenshot({ path: path.join(SAIDA, `folha-${pal}-${tema}.png`), clip: { x: 0, y: 0, width: 520, height: 330 } });
}
await p.evaluate(() => document.getElementById("folha-orbe")?.remove());
if (SAIDA) fs.writeFileSync(path.join(SAIDA, "contraste.json"), JSON.stringify(tabela, null, 1));
ok("sem erros de página na folha", erros.length === 0, erros[0] || "");
await ctx.close();

// Capturas das telas com orbe: computador claro/escuro e celular 390×844 (claro e escuro).
if (SAIDA) {
  for (const cfg of [{ w: 1366, h: 900, tema: "claro", n: "d-claro" }, { w: 1366, h: 900, tema: "escuro", n: "d-escuro" }, { w: 390, h: 844, tema: "claro", n: "cel-claro" }, { w: 390, h: 844, tema: "escuro", n: "cel-escuro" }]) {
    const mov = cfg.w <= 560;
    const c2 = await abrirPerfil("f74e8c-", { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: cfg.w, height: cfg.h }, isMobile: mov, hasTouch: mov });
    await c2.route("**/*", (r) => { const u = r.request().url(); return (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) ? r.continue() : r.abort(); });
    const q = c2.pages()[0]; await q.goto(APP + "/"); await q.waitForTimeout(2500); await popular(q);
    await q.evaluate((tema) => window.app.store.setConfig({ tema }), cfg.tema); await q.waitForTimeout(600);
    for (const r of ["hoje", "mentor", "edital"]) {
      await q.evaluate((r) => window.app.navigate(r), r); await q.waitForTimeout(1200);
      await q.screenshot({ path: path.join(SAIDA, `${cfg.n}-${r}.png`) });
    }
    await c2.close();
  }
}
console.log(`\n${res.length - falhas}/${res.length} OK`); process.exit(falhas ? 1 : 0);

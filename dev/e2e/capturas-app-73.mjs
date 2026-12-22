// Frente 73, E0b: capturas das telas vizinhas que a E0b mexe (A21 `.lnk.small`, N5, A24, A19).
// Uso, com o Vite em 1420:  node dev/e2e/capturas-app-73.mjs <pasta-de-saída>
// Para cada tela: fatias do `.content` (r0, r1) e, para cada `.lnk.small` visível (até 4 por tela), a
// medida do tamanho da letra e a foto do bloco em volta. As medidas vão para `_medidas-lnk.json`.
import { abrirPerfil } from "./perfil.mjs"; import path from "node:path"; import fs from "node:fs";
import { popular } from "./popular.mjs";
import { montarPequeno } from "./editais-73.mjs";
const APP = "http://localhost:1420"; const SAIDA = process.argv[2];
if (!SAIDA) { console.error("informe a pasta de saída"); process.exit(1); }
fs.mkdirSync(SAIDA, { recursive: true });
const ROTAS = ["hoje", "planejamento", "diagnostico", "mentor", "edital", "resumos", "gravacoes", "leiseca", "documentos", "config"];
const medidas = {};
for (const cfg of [{ w: 1366, h: 1000, tema: "claro", n: "d-claro" }, { w: 1366, h: 1000, tema: "escuro", n: "d-escuro" }, { w: 390, h: 844, tema: "claro", n: "cel" }]) {
  const movel = cfg.w <= 560;
  const ctx = await abrirPerfil("capapp73-", { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: cfg.w, height: cfg.h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  await p.evaluate((tema) => window.app.store.setConfig({ tema }), cfg.tema);
  for (const r of ROTAS) {
    await p.evaluate((r) => window.app.navigate(r), r); await p.waitForTimeout(1300);
    const pre = `${cfg.n}-${r}`;
    for (let i = 0; i < 2; i++) {
      const fim = await p.evaluate((i) => { const c = document.querySelector(".content"); if (!c) return true; c.scrollTop = i * c.clientHeight; return i > 0 && c.scrollHeight <= c.clientHeight; }, i);
      if (fim) break; await p.waitForTimeout(250);
      await p.screenshot({ path: path.join(SAIDA, `${pre}-r${i}.png`) });
    }
    await p.evaluate(() => { const c = document.querySelector(".content"); if (c) c.scrollTop = 0; });
    const lnks = await p.evaluate(() => [...document.querySelectorAll(".lnk.small")].filter((e) => e.offsetParent).map((e, i) => { e.setAttribute("data-cap-lnk", i); const cs = getComputedStyle(e); const pai = e.parentElement; return { i, txt: e.textContent.trim().slice(0, 40), fs: cs.fontSize, paiFs: getComputedStyle(pai).fontSize }; }));
    medidas[pre] = lnks;
    for (const l of lnks.slice(0, 4)) {
      const el = p.locator(`[data-cap-lnk="${l.i}"]`).first();
      try { await el.scrollIntoViewIfNeeded({ timeout: 1500 }); await el.locator("xpath=..").screenshot({ path: path.join(SAIDA, `${pre}-lnk${l.i}.png`), timeout: 3000 }); } catch (_) {}
    }
  }
  // E5: o registro de sessão com a aula escolhida e a opção «Concluí esta aula».
  await p.evaluate(montarPequeno); await p.evaluate(() => window.app.store.setBaseEstudo("cursinho"));
  await p.evaluate(async () => { const m = await import("/src/registro-sessao.js"); m.abrirRegistroSessao(window.app.store, window.app, { modo: "manual" }); }); await p.waitForTimeout(900);
  const aId = await p.evaluate(() => window.app.store.get().aulas[1].id);
  try { await p.locator("#rs-aula-sel").selectOption(aId); await p.waitForTimeout(400); await p.screenshot({ path: path.join(SAIDA, `${cfg.n}-registro-aula.png`) }); } catch (_) {}
  await ctx.close(); console.log("ok", cfg.n);
}
fs.writeFileSync(path.join(SAIDA, "_medidas-lnk.json"), JSON.stringify(medidas, null, 1));
console.log("fim");

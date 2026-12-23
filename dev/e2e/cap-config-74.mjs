// Capturas de Configurações (F74 E7): todas as abas, computador claro e escuro (1366×900) e celular claro (390×844).
// Uso: E2E_APP=http://localhost:1422 node dev/e2e/cap-config-74.mjs <pastaSaida>
// Só por abrirPerfil; sem rede; nenhuma sincronização (config.syncNuvem nunca é preenchido).
import fs from "node:fs"; import path from "node:path";
import { abrirPerfil } from "./perfil.mjs"; import { popular } from "./popular.mjs"; import { popularCheio } from "./popular-cheio.mjs";
const APP = process.env.E2E_APP || "http://localhost:1420"; const SAIDA = process.argv[2]; fs.mkdirSync(SAIDA, { recursive: true });
for (const cfg of [{ n: "d-claro", w: 1366, h: 900, tema: "claro" }, { n: "d-escuro", w: 1366, h: 900, tema: "escuro" }, { n: "cel-claro", w: 390, h: 844, tema: "claro" }]) {
  const movel = cfg.w <= 560;
  const ctx = await abrirPerfil("capcfg74-", { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: cfg.w, height: cfg.h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; await p.goto(APP + "/"); await p.waitForTimeout(2500);
  await popular(p); await popularCheio(p);
  await p.evaluate((tema) => { const st = window.app.store; st.setConfig({ tema, iaProvider: "gemini", iaKey: "chave-ficticia-principal-0000000000000000000000000", iaKeyReserva: "chave-ficticia-reserva-11111111111111111111111111", iaModelo: "" }); }, cfg.tema);
  await p.waitForTimeout(500);
  await p.addStyleTag({ content: ".toast, .toasts, #toasts { display:none !important }" });
  const abas = await p.evaluate(() => { window.app.navigate("config", { aba: "estudo" }); return [...document.querySelectorAll("[data-aba-btn]")].map((b) => b.getAttribute("data-aba-btn")); });
  for (const aba of abas) {
    await p.evaluate((a) => window.app.navigate("config", { aba: a }), aba); await p.waitForTimeout(900);
    const vp = p.viewportSize();
    const h = await p.evaluate(() => { const c = document.querySelector(".content"); return c ? c.scrollHeight + c.getBoundingClientRect().top + 20 : innerHeight; });
    await p.setViewportSize({ width: vp.width, height: Math.min(Math.max(h, vp.height), 6000) }); await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(SAIDA, `${cfg.n}-${aba}.png`) });
    await p.setViewportSize(vp); await p.waitForTimeout(200);
  }
  console.log(cfg.n, "abas:", abas.join(","));
  await ctx.close();
}

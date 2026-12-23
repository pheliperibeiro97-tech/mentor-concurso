// Capturas da auditoria (cópia isolada, porta 1450). Uso: node dev/e2e/cap-aud74.mjs <saida>
import { abrirPerfil } from "./perfil.mjs"; import path from "node:path"; import fs from "node:fs";
import { popular } from "./popular.mjs"; import { popularCheio } from "./popular-cheio.mjs";
const APP = "http://localhost:1420"; const SAIDA = process.argv[2]; fs.mkdirSync(SAIDA, { recursive: true });
const ROTAS = ["documentos", "resumos", "leiseca", "jurisprudencia", "correcao", "mapas", "revisoes", "flashcards", "erros", "simulados", "config", "hoje", "edital", "mentor"];
const tempos = {};
for (const cfg of [{ w: 1366, h: 900, tema: "claro", n: "d-claro" }, { w: 1366, h: 900, tema: "escuro", n: "d-escuro" }, { w: 390, h: 844, tema: "claro", n: "cel" }]) {
  const movel = cfg.w <= 560;
  const ctx = await abrirPerfil("aud74-", { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: cfg.w, height: cfg.h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; await p.goto(APP + "/"); await p.waitForTimeout(2500);
  await popular(p); await popularCheio(p);
  await p.evaluate((tema) => { const st = window.app.store; st.setConfig({ tema });
    // erros: tentativas erradas extras
    const s = st.get(); s.questoes.slice(0, 10).forEach((q) => st.registrarTentativa({ questaoId: q.id, escolha: (q.gabarito + 1) % 2, tempoSeg: 50 }));
    st.setConfig({}); }, cfg.tema);
  await p.waitForTimeout(800);
  for (const r of ROTAS) {
    const t0 = Date.now();
    await p.evaluate((r) => { window.__t0 = performance.now(); window.app.navigate(r); }, r);
    // tempo até o conteúdo trocar
    const ms = await p.evaluate(() => new Promise((res) => { const fim = () => res(Math.round(performance.now() - window.__t0)); requestAnimationFrame(() => requestAnimationFrame(fim)); }));
    await p.waitForTimeout(1200);
    (tempos[r] ||= []).push(ms);
    await p.screenshot({ path: path.join(SAIDA, `${cfg.n}-${r}.png`), fullPage: true });
    if (cfg.n !== "cel") await p.screenshot({ path: path.join(SAIDA, `${cfg.n}-${r}-tela.png`) });
  }
  await ctx.close();
}
fs.writeFileSync(path.join(SAIDA, "tempos.json"), JSON.stringify(tempos, null, 1));
console.log(JSON.stringify(tempos));

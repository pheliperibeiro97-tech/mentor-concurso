// Onda 6 (A16): o primeiro acesso conduz à chave grátis do Gemini; sem IA é a exceção discreta. IA simulada.
// node e2e-onda6-primeiro-acesso.mjs <saida> [rotulo]  (rotulo: prefixo das capturas; «antes» só tira capturas)
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-onda6"); fs.mkdirSync(OUT, { recursive: true });
const ROT = process.argv[3] || "depois";
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
let chaveBoa = true; const testes = [];
async function sessao(w, h, tema) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("o6a-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (u.startsWith("https://generativelanguage.googleapis.com/")) {
      testes.push(u);
      if (!chaveBoa) return r.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ error: { code: 400, message: "API key not valid. Please pass a valid API key.", status: "INVALID_ARGUMENT" } }) });
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: "ok" }] }, finishReason: "STOP" }] }) });
    }
    return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2000);
  await p.evaluate((t) => window.app.store.setConfig({ tema: t }), tema);
  await p.click('[data-action="caminho-novo"]'); await p.waitForTimeout(300);
  await p.fill("#ob-cargo", "Juiz Substituto (sintético)");
  await p.click('[data-action="criar"]'); await p.waitForTimeout(400);
  await p.click('[data-action="pular"]'); await p.waitForTimeout(500);
  return { ctx, p, erros };
}
for (const [w, h] of [[1366, 860], [390, 844]]) for (const tema of ["claro", "escuro"]) {
  const { ctx, p } = await sessao(w, h, tema);
  await p.screenshot({ path: path.join(OUT, `onda6-primeiro-acesso-${ROT}-${w}-${tema}.png`), fullPage: true });
  await ctx.close();
}
if (ROT === "antes") process.exit(0);

// Comportamento (computador, claro).
const { ctx, p, erros } = await sessao(1366, 860, "claro");
const t = await p.evaluate(() => ({ h1: document.querySelector(".ob-card h1")?.textContent || "", passos: document.querySelectorAll(".ob-chave-passos li").length, opcional: !!document.querySelector(".ob-tag-opt"), seletor: !!document.querySelector("#ob-ia"), semIA: document.querySelector('[data-action="offline"]')?.className || "" }));
ok("o passo conduz à chave: título, 3 passos, sem «opcional» nem seletor de provedor", /Conecte a IA/.test(t.h1) && t.passos === 3 && !t.opcional && !t.seletor, JSON.stringify(t));
ok("sem IA vira link discreto, não botão", /lnk/.test(t.semIA) && !/btn/.test(t.semIA), t.semIA);
await p.click('[data-action="concluir"]'); await p.waitForTimeout(300);
const msgVazia = await p.textContent("#ob-ia-msg");
ok("Continuar sem chave não avança e diz o que fazer", /Cole a chave/.test(msgVazia) && (await p.locator(".ob-chave-passos").count()) === 1, msgVazia);
chaveBoa = false;
await p.fill("#ob-key", "AIzaChaveErradaDeTeste_0000000000000000"); await p.click('[data-action="concluir"]'); await p.waitForTimeout(1500);
const msgRuim = await p.textContent("#ob-ia-msg");
ok("chave recusada: fica no passo, com o que fazer", /não aceitou esta chave/.test(msgRuim) && /AI Studio/.test(msgRuim) && (await p.locator(".ob-chave-passos").count()) === 1, msgRuim);
await p.screenshot({ path: path.join(OUT, "onda6-primeiro-acesso-chave-recusada-1366-claro.png") });
chaveBoa = true; const n0 = testes.length;
await p.fill("#ob-key", "");
await p.focus("#ob-key");
await p.evaluate(() => { const i = document.querySelector("#ob-key"); i.value = "AIzaChaveBoaDeTeste_000000000000000000"; i.dispatchEvent(new Event("paste")); });
await p.waitForFunction(() => /Chave aceita/.test(document.querySelector("#ob-ia-msg")?.textContent || ""), null, { timeout: 15000 }).catch(() => {});
const cfg = await p.evaluate(() => { const c = window.app.store.get().config; return { prov: c.iaProvider, key: c.iaKey }; });
ok("colar a chave testa sozinho e conecta", testes.length > n0 && cfg.prov === "gemini" && /ChaveBoa/.test(cfg.key), JSON.stringify(cfg));
await p.screenshot({ path: path.join(OUT, "onda6-primeiro-acesso-conectada-1366-claro.png") });
await p.click('[data-action="concluir"]'); await p.waitForTimeout(600);
ok("Continuar com a IA conectada segue para Montar plano", (await p.locator(".ob-chave-passos").count()) === 0, await p.evaluate(() => document.querySelector(".ob-card h1")?.textContent || ""));
await ctx.close();

// «Pular para o fim» passa pela IA e depois vai direto ao fim; sem IA continua possível.
{
  const ctx2 = await abrirPerfil("o6b-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
  await ctx2.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const q = ctx2.pages()[0];
  await q.goto(APP + "/"); await q.waitForTimeout(2000);
  await q.click('[data-action="caminho-novo"]'); await q.waitForTimeout(300);
  await q.fill("#ob-cargo", "Analista (sintético)");
  await q.click('[data-action="pular-tudo"]'); await q.waitForTimeout(500);
  ok("«Pular para o fim» sem IA passa pelo passo da chave", (await q.locator(".ob-chave-passos").count()) === 1);
  await q.click('[data-action="offline"]'); await q.waitForTimeout(900);
  const st = await q.evaluate(() => ({ onb: window.app.store.get().meta.onboarded, prov: window.app.store.get().config.iaProvider, passo: !!document.querySelector(".ob-chave-passos") }));
  ok("«Continuar sem IA por enquanto» funciona e o fim é o mesmo de antes (sem metas)", !st.passo && st.prov === "offline", JSON.stringify(st));
  await ctx2.close();
}
ok("sem erro de página", !erros.length, erros.join(" | "));
fs.writeFileSync(path.join(OUT, "resultado-onda6-primeiro-acesso.txt"), res.join("\n"));
console.log(`\n${res.filter((l) => l.startsWith("OK")).length} OK, ${res.filter((l) => l.startsWith("FALHA")).length} FALHA`);

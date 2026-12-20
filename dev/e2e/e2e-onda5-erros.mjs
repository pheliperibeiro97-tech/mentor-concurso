// Onda 5 (frente 70, §7, princípio 5): problema do sistema se resolve dentro do sistema. IA simulada.
//  - Google sobrecarregado (503) na escada inteira: o app espera e tenta de novo SOZINHO, avisa na tela, e a
//    resposta chega sem a pessoa fazer nada;
//  - sobrecarga que não passa: só depois de insistir o erro aparece, com o motivo real (e não «tente de novo»);
//  - uma tela com texto de erro fixo (Planejamento › refinar) também mostra o motivo real.
// node e2e-onda5-erros.mjs <saida>
import { abrirPerfil } from "./perfil.mjs"; import { popular } from "./popular.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-onda5"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

let modo = "volta"; // volta: 503 até o primeiro aviso de insistência, depois responde | nunca: 503 sempre
let avisou = false;
const ctx = await abrirPerfil("o5-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
await ctx.exposeBinding("__avisouInsistencia", () => { avisou = true; });
await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (!u.startsWith("https://generativelanguage.googleapis.com/")) return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  const corpo = r.request().postData() || "";
  if (/ROTEADOR de comandos/.test(corpo)) return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ acao: null }) }] } }] }) });
  if (modo === "nunca" || (modo === "volta" && !avisou)) return r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: 503, status: "UNAVAILABLE", message: "The model is overloaded (simulado)" } }) });
  if (u.includes("streamGenerateContent")) return r.fulfill({ status: 200, contentType: "text/event-stream", body: `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "A prescrição extingue a pretensão pelo decurso do tempo (art. 189 do CC)." }] } }] })}\n\n` });
  return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: "{}" }] } }] }) });
});
const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
await p.goto(APP + "/"); await p.waitForTimeout(2000); await popular(p);
await p.evaluate(() => {
  const st = window.app.store; st.chatLimpar && st.chatLimpar();
  st.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "", mentorPlano: null });
  st.get().config._esperasInsistir = [6000, 6000];
  window.addEventListener("mentor:ia-espera", (e) => { if (e.detail && e.detail.motivo === "sobrecarga") window.__avisouInsistencia(); });
});

// 1. Sobrecarga que passa: aviso de insistência e a resposta chega sozinha.
await p.click("[data-tb-mentor]"); await p.waitForTimeout(400);
await p.fill("#chat-in", "O que é prescrição?"); await p.keyboard.press("Enter");
await p.waitForFunction(() => [...document.querySelectorAll(".toast")].some((t) => /sobrecarregado/.test(t.textContent)), null, { timeout: 60000 }).catch(() => {});
const aviso = await p.evaluate(() => ([...document.querySelectorAll(".toast")].find((t) => /sobrecarregado/.test(t.textContent)) || {}).textContent || "");
ok("Google sobrecarregado: o aviso diz que o app tenta de novo sozinho e que não precisa fazer nada", /Tento de novo sozinho em \d+ s/.test(aviso) && /não precisa fazer nada/.test(aviso), aviso);
for (const tema of ["claro", "escuro"]) { await p.evaluate((t) => window.app.store.setConfig({ tema: t }), tema); await p.waitForTimeout(250); await p.screenshot({ path: path.join(OUT, `onda5-insistindo-1366-${tema}.png`) }); }
await p.evaluate(() => window.app.store.setConfig({ tema: "claro" }));
await p.waitForFunction(() => /art\. 189/.test((document.querySelector("#chat-msgs") || {}).textContent || ""), null, { timeout: 60000 }).catch(() => {});
const resp = await p.evaluate(() => (document.querySelector("#chat-msgs") || {}).textContent || "");
ok("a resposta chega sem a pessoa pedir de novo", /art\. 189/.test(resp) && !(await p.locator(".chat-retry").count()), resp.slice(-160));
await p.waitForTimeout(400);
await p.screenshot({ path: path.join(OUT, "onda5-respondeu-1366-claro.png") });

// 2. Sobrecarga que não passa: só depois de insistir, o erro com o motivo real.
modo = "nunca";
await p.evaluate(() => { window.app.store.get().config._esperasInsistir = [300, 300]; });
await p.fill("#chat-in", "E a decadência?"); await p.keyboard.press("Enter");
await p.waitForSelector(".chat-retry", { timeout: 120000 }).catch(() => {});
const erroTxt = await p.evaluate(() => { const b = [...document.querySelectorAll("#chat-msgs .chat-msg.bot")].pop(); return b ? b.textContent.replace(/\s+/g, " ") : ""; });
ok("sobrecarga que não passa: o erro diz que o app insistiu e o que fazer", /insistir/.test(erroTxt) && /Espere alguns minutos/.test(erroTxt) && !/Gemini \d{3}|overloaded|gemini-/i.test(erroTxt), erroTxt.slice(0, 260));
for (const [w, h] of [[1366, 860], [390, 844]]) for (const tema of ["claro", "escuro"]) { await p.setViewportSize({ width: w, height: h }); await p.evaluate((t) => window.app.store.setConfig({ tema: t }), tema); await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, `onda5-erro-real-${w}-${tema}.png`) }); }
await p.setViewportSize({ width: 1366, height: 860 }); await p.evaluate(() => window.app.store.setConfig({ tema: "claro" }));

// 3. Tela com texto de erro fixo: o motivo real aparece no lugar do «tente de novo» genérico.
const tela = await p.evaluate(async () => {
  const { msgErro } = await import("/src/util.js");
  return { ia: msgErro(Object.assign(new Error("Gemini 503"), { status: 503 }), "Não consegui refinar agora. Verifique a conexão e tente de novo em instantes."), local: msgErro(new TypeError("x"), "Texto da tela") };
});
ok("texto fixo de tela: erro da IA mostra o motivo real; erro local mantém o texto da tela", /insistir/.test(tela.ia) && tela.local === "Texto da tela", JSON.stringify(tela));
ok("sem erro de página", !erros.length, erros.join(" | "));
fs.writeFileSync(path.join(OUT, "resultado-onda5.txt"), res.join("\n"));
console.log(`\n${res.filter((l) => l.startsWith("OK")).length} OK, ${res.filter((l) => l.startsWith("FALHA")).length} FALHA`);
await ctx.close();

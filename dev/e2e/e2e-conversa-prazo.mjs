// Auditoria R2 (M-N1): o prazo de 3 min da conversa da questão cortava uma resposta longa que ainda estava
// chegando. Agora vale só até o 1º pedaço; depois, só o silêncio corta. Relógio da página controlado pelo teste
// (page.clock) e resposta em fluxo entregue pedaço a pedaço. node dev/e2e/e2e-conversa-prazo.mjs <saida>
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const APP = process.env.E2E_APP || "http://localhost:1420";
const CANAL = process.env.E2E_CANAL || "msedge";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

const ctx = await abrirPerfil("prazo-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
await ctx.route("**/*", (r) => { const u = r.request().url(); if (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) return r.continue(); return r.abort(); });
const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
// A IA da página: o fluxo (streamGenerateContent) fica nas mãos do teste; o resto responde na hora.
await p.addInitScript(() => {
  const orig = window.fetch.bind(window);
  window.__fluxo = { ctrl: null, n: 0 };
  const sse = (t) => new TextEncoder().encode(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: t }], role: "model" } }] })}\n\n`);
  window.__pedaco = (t) => { try { window.__fluxo.ctrl.enqueue(sse(t)); } catch (_) { window.__fluxo.cortado = true; } };
  window.__fim = () => { try { window.__fluxo.ctrl.close(); } catch (_) { window.__fluxo.cortado = true; } };
  window.fetch = (u, o = {}) => {
    const url = String(u && u.url ? u.url : u);
    if (!url.includes("generativelanguage.googleapis.com")) return orig(u, o);
    if (url.includes("streamGenerateContent")) {
      window.__fluxo.n++;
      const stream = new ReadableStream({ start(c) { window.__fluxo.ctrl = c; } });
      if (o.signal) o.signal.addEventListener("abort", () => { try { window.__fluxo.ctrl.error(new DOMException("Aborted", "AbortError")); } catch (_) {} });
      return Promise.resolve(new Response(stream, { status: 200, headers: { "content-type": "text/event-stream" } }));
    }
    const body = { candidates: [{ content: { parts: [{ text: '{"ok":true,"veredito":"ok","correcoes":[]}' }], role: "model" }, finishReason: "STOP" }] };
    return Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } }));
  };
});
await p.clock.install();
await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
const ids = await p.evaluate(() => {
  const st = window.app.store; const s = st.get();
  st.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa", iaKeyReserva: "" });
  const q = st.addQuestao({ topicoId: (s.topicos[0] || {}).id || null, enunciado: "M-N1: qual o prazo da apelação?", alternativas: ["15 dias úteis", "10 dias", "5 dias", "30 dias"], gabarito: 0 });
  const t = st.registrarTentativa({ questaoId: q.id, escolha: 1, tempoSeg: 20 });
  return { q: q.id, t: t.id };
});
await p.evaluate(() => window.app.navigate("erros")); await p.waitForTimeout(1200);
{ const fech = p.locator("details.erro-linha:not([open]) > summary"); for (let k = await fech.count(); k > 0; k--) { await fech.first().click(); } } await p.waitForTimeout(200); // F74 E5: os erros vêm em linhas fechadas
const card = p.locator(`[data-foco-id="${ids.t}"]`);
await card.locator('[data-action="pr-perguntar"]').click(); await p.waitForTimeout(400);
await card.locator("textarea.pr-campo").fill("Explique em detalhe, com o fundamento.");
await card.locator('[data-action="pr-enviar"]').click();
await p.waitForFunction(() => window.__fluxo.ctrl, null, { timeout: 15000 });
// Resposta longa: um pedaço a cada 40 s, por 3 min e 20 s no total (antes, cortada aos 3 min).
const partes = ["O prazo da apelação é de 15 dias úteis ", "(art. 1.003, § 5º, do CPC). ", "Conta-se em dias úteis ", "(art. 219 do CPC), ", "a partir da intimação ", "da sentença. FIM-DA-RESPOSTA"];
for (let i = 0; i < partes.length; i++) {
  await p.evaluate((t) => window.__pedaco(t), partes[i]); await p.waitForTimeout(150);
  if (i < partes.length - 1) { await p.clock.fastForward(40000); await p.waitForTimeout(150); }
}
await p.evaluate(() => window.__fim()); await p.waitForTimeout(1500);
const r = await p.evaluate((qid) => {
  const m = ((window.app.store.conversaDe("questao", qid) || {}).mensagens || []);
  return { n: m.length, ultima: String((m[m.length - 1] || {}).texto || ""), toasts: [...document.querySelectorAll(".toast")].map((x) => x.innerText).join(" | "), campo: (document.querySelector("textarea.pr-campo") || {}).value || "", pedidos: window.__fluxo.n, cortado: !!window.__fluxo.cortado };
}, ids.q);
ok("resposta que chega por mais de 3 min, sem parar, chega inteira", /FIM-DA-RESPOSTA/.test(r.ultima) && r.n >= 2 && !r.cortado, JSON.stringify({ ...r, ultima: r.ultima.slice(-60) }));
ok("sem aviso de prazo e sem a pergunta de volta no campo", !/3 minutos|parou no meio/.test(r.toasts) && !r.campo.trim(), JSON.stringify(r.toasts));
ok("um pedido só (não recomeçou em outra opção da IA)", r.pedidos === 1, `${r.pedidos} pedidos`);
await card.scrollIntoViewIfNeeded().catch(() => {}); await p.screenshot({ path: path.join(OUT, "mn1-resposta-longa-1366.png") });
ok("sem erros de página", !erros.length, erros.join(" | "));
await ctx.close();
const falhas = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - falhas} OK, ${falhas} FALHA`);
process.exit(falhas ? 1 : 0);

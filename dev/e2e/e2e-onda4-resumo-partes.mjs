// Onda 4 (A12): resumo em partes com falha no meio. IA simulada.
//  - a parte que falha é refeita sozinha (várias tentativas) e o resumo fica COMPLETO;
//  - a parte que nunca responde não interrompe as outras: o resumo traz todas as demais, na ordem, e o aviso diz
//    exatamente quais partes faltaram, sem mandar o usuário «gerar de novo».
import { abrirPerfil } from "./perfil.mjs"; import { popular } from "./popular.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-onda4"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

let modo = "recupera"; // recupera | nunca
const pedidosPorParte = {};
const ctx = await abrirPerfil("o4r-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block" });
await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (!u.startsWith("https://generativelanguage.googleapis.com/")) return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (_) {}
  const user = (b.contents || []).map((c) => (c.parts || []).map((p) => p.text).join("")).join("");
  const m = /PARTE (\d+) de (\d+)/.exec(user);
  const parte = m ? Number(m[1]) : 1;
  pedidosPorParte[parte] = (pedidosPorParte[parte] || 0) + 1;
  const falhar = (modo === "recupera" && parte === 2 && pedidosPorParte[2] <= 2) || (modo === "nunca" && parte === 3);
  if (falhar) return r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: 503, status: "UNAVAILABLE", message: "sobrecarregado (simulado)" } }) });
  return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: `<h3>Parte ${parte}</h3><p>Resumo da parte ${parte}.</p>` }] }, finishReason: "STOP" }] }) });
});
const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
await p.goto(APP + "/"); await p.waitForTimeout(2000); await popular(p);

const rodar = () => p.evaluate(async () => {
  const ia = await import("/src/ia-provider.js");
  const texto = Array.from({ length: 4 }, (_, i) => `Bloco ${i + 1}. ` + "Regra jurídica de exemplo com prazo e exceção. ".repeat(220)).join("\n\n");
  const cfg = { iaProvider: "gemini", iaKey: "chave-falsa", iaModelo: "", _esperasResumo: { parte: [0, 50, 50], fim: [50] } };
  const t0 = Date.now();
  try {
    const r = await ia.sintetizarResumo(cfg, { texto, contexto: "teste", profundidade: "completo" });
    return { ok: true, ms: Date.now() - t0, html: r.html || r.conteudoHTML || "", falha: r.falha || null, partes: r.partes || null, aviso: JSON.stringify(r).match(/INCOMPLETO[^"]*/)?.[0] || "" };
  } catch (e) { return { ok: false, erro: String(e.message || e) }; }
});

const r1 = await rodar();
ok("parte 2 falhou duas vezes e foi refeita sozinha: resumo completo, as 4 partes na ordem", r1.ok && !r1.falha && /Parte 1[\s\S]*Parte 2[\s\S]*Parte 3[\s\S]*Parte 4/.test(r1.html) && pedidosPorParte[2] >= 3, JSON.stringify({ falha: r1.falha, partes: r1.partes, ped: pedidosPorParte, erro: r1.erro }));

modo = "nunca"; for (const k of Object.keys(pedidosPorParte)) delete pedidosPorParte[k];
const r2 = await rodar();
ok("parte 3 nunca respondeu: as outras saem, na ordem, e o resumo não é interrompido", r2.ok && /Parte 1[\s\S]*Parte 2[\s\S]*Parte 4/.test(r2.html) && !/Parte 3/.test(r2.html.replace(/as partes|a parte 3/gi, "")), JSON.stringify({ falha: r2.falha, erro: r2.erro }).slice(0, 300));
ok("aviso diz exatamente o que faltou, sem «gere de novo»", r2.falha && JSON.stringify(r2.falha.partes) === "[3]" && /a parte 3 de \d+ não foi resumida/.test(r2.aviso) && !/[Gg]ere de novo/.test(r2.aviso), r2.aviso.slice(0, 220));
ok("parte 3 teve as tentativas e a rodada final", pedidosPorParte[3] >= 4, JSON.stringify(pedidosPorParte));
// Completar só o que faltou (A12): o resumo incompleto gravado pelo store ganha o botão no Caderno; ao clicar, só a
// parte 3 é pedida de novo e o MESMO resumo fica completo.
for (const k of Object.keys(pedidosPorParte)) delete pedidosPorParte[k];
const idRes = await p.evaluate(async () => {
  const s = window.app.store;
  s.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa", iaKeyReserva: "", iaModelo: "" });
  s.get().config._esperasResumo = { parte: [0, 50, 50], fim: [50] };
  const texto = Array.from({ length: 4 }, (_, i) => `Bloco ${i + 1}. ` + "Regra jurídica de exemplo com prazo e exceção. ".repeat(220)).join("\n\n");
  const r = await s.gerarResumoDeEscopo({ texto, contexto: "teste", modo: "material", fonte: { titulo: "Apostila" }, resumoOpts: { profundidade: "completo" } });
  return r && r.id;
});
const antes = await p.evaluate((id) => { const r = window.app.store.get().resumos.find((x) => x.id === id); return { titulo: r.titulo, inc: r.origem.incompleto, total: window.app.store.get().resumos.length, pode: window.app.store.podeCompletarResumo(id) }; }, idRes);
ok("store: resumo gravado como incompleto (parte 3) e pode ser completado", /incompleto/.test(antes.titulo) && antes.inc && JSON.stringify(antes.inc.partes) === "[3]" && antes.pode, JSON.stringify(antes));
await p.evaluate((id) => window.app.navigate("resumos", { abrirPagina: id }), idRes); await p.waitForTimeout(900);
const temBotao = await p.locator('[data-action="cad-completar"]').count();
ok("Caderno: o selo de incompleto traz «Completar a parte que faltou»", temBotao === 1);
for (const [w, h] of [[1366, 860], [390, 844]]) for (const tema of ["claro", "escuro"]) {
  await p.setViewportSize({ width: w, height: h }); await p.evaluate((t) => window.app.store.setConfig({ tema: t }), tema); await p.waitForTimeout(250);
  await p.screenshot({ path: path.join(OUT, `onda4-resumo-completar-${w}-${tema}.png`) });
}
await p.setViewportSize({ width: 1366, height: 860 }); await p.evaluate(() => window.app.store.setConfig({ tema: "claro" }));
// Frente 72: o «Completar» sobrevive a fechar e abrir o app (antes o que faltava só existia na memória da sessão).
await p.waitForTimeout(800); await p.reload(); await p.waitForTimeout(2500);
await p.evaluate(() => { window.app.store.get().config._esperasResumo = { parte: [0, 50, 50], fim: [50] }; });
const aposAbrir = await p.evaluate((id) => window.app.store.podeCompletarResumo(id), idRes);
await p.evaluate((id) => window.app.navigate("resumos", { abrirPagina: id }), idRes); await p.waitForTimeout(900);
ok("depois de fechar e abrir o app, o resumo incompleto ainda pode ser completado", aposAbrir === true && (await p.locator('[data-action="cad-completar"]').count()) === 1, String(aposAbrir));
modo = "recupera"; for (const k of Object.keys(pedidosPorParte)) delete pedidosPorParte[k]; pedidosPorParte[2] = 99; // parte 2 não falha mais
await p.click('[data-action="cad-completar"]');
await p.waitForFunction(() => [...document.querySelectorAll("#toasts .toast")].some((t) => /Resumo completo/.test(t.textContent)), null, { timeout: 20000 }).catch(() => {});
await p.waitForTimeout(500);
const depois = await p.evaluate((id) => { const s = window.app.store; const r = s.get().resumos.find((x) => x.id === id); return { titulo: r.titulo, inc: r.origem.incompleto || null, total: s.get().resumos.length, html: r.conteudoHTML, botao: document.querySelectorAll('[data-action="cad-completar"]').length, selo: (document.querySelector(".cad-meta .selo") || {}).textContent || "" }; }, idRes);
const pedidas = Object.keys(pedidosPorParte).filter((k) => k !== "2" || pedidosPorParte[2] !== 99);
ok("completar pediu só a parte 3 e completou o MESMO resumo, na ordem", JSON.stringify(pedidas) === '["3"]' && !depois.inc && !/incompleto/.test(depois.titulo) && depois.total === antes.total && /Parte 1[\s\S]*Parte 2[\s\S]*Parte 3[\s\S]*Parte 4/.test(depois.html), JSON.stringify({ pedidas, pedidosPorParte, titulo: depois.titulo, total: depois.total }));
ok("depois de completo, o selo volta ao normal e o botão some", depois.botao === 0 && !/INCOMPLETO/.test(depois.selo), depois.selo);
await p.screenshot({ path: path.join(OUT, "onda4-resumo-completado-1366-claro.png") });
// Completo: o que faltava sai do aparelho; reabrir não traz o botão de volta.
await p.waitForTimeout(800); await p.reload(); await p.waitForTimeout(2500);
ok("completo e reaberto: sem botão e sem dado guardado à toa", (await p.evaluate(async (id) => { const { getBlob } = await import("/src/persistence.js"); return !window.app.store.podeCompletarResumo(id) && !(await getBlob(`rcomp:${id}`)); }, idRes)) === true);
// Auditoria F70–F72 (L6): blob de resumo que não existe mais (apagado, ou completado em outro aparelho) sai na abertura.
await p.evaluate(async () => { const { setBlob } = await import("/src/persistence.js"); await setBlob("rcomp:resumo-que-nao-existe", { args: { texto: "x" } }); localStorage.setItem("mentor_rcomp_ids", JSON.stringify(["resumo-que-nao-existe"])); });
await p.waitForTimeout(300); await p.reload(); await p.waitForTimeout(2500);
const orfao = await p.evaluate(async () => { const { getBlob } = await import("/src/persistence.js"); return { blob: !!(await getBlob("rcomp:resumo-que-nao-existe")), idx: localStorage.getItem("mentor_rcomp_ids") }; });
ok("órfão do Completar é apagado ao abrir o app", !orfao.blob && !orfao.idx, JSON.stringify(orfao));
ok("sem erro de página", !erros.length, erros.join(" | "));
fs.writeFileSync(path.join(OUT, "resultado-resumo.txt"), res.join("\n"));
console.log(`\n${res.filter((l) => l.startsWith("OK")).length} OK, ${res.filter((l) => l.startsWith("FALHA")).length} FALHA`);
await ctx.close();

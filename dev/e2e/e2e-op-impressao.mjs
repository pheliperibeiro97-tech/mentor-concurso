// Ponta a ponta: janela de opções de impressão (opcoesImpressao) com as opções no visual do app.
// Rádio desenhado pelo app (redondo), linha escolhida em destaque, setas mudam a escolha (o
// <input type=radio> nativo continua por baixo), resultado devolvido, nos dois temas e no celular.
import { chromium } from "playwright-core"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
for (const [w, tema] of [[1366, "claro"], [1366, "escuro"], [390, "claro"]]) {
  const movel = w < 600;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "opimp-")), { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: 860 }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  await p.evaluate((t) => { window.app.store.setConfig({ tema: t }); document.documentElement.setAttribute("data-tema", t); window.print = () => {}; }, tema);
  const tag = `${w} ${tema}`;
  // Janela com dois grupos, aberta direto (mesma função usada por Erros, Prática, Flashcards, Lei Seca, Escrita)
  await p.evaluate(() => { import("/src/ui.js").then((ui) => { window.__op = undefined; ui.opcoesImpressao("Imprimir teste", [
    { key: "resp", label: "Resposta certa", opcoes: [{ v: "com", rot: "Com a resposta certa" }, { v: "sem", rot: "Sem a resposta certa" }] },
    { key: "ia", label: "Comentário da IA", opcoes: [{ v: "com", rot: "Incluir o comentário da IA" }, { v: "sem", rot: "Sem o comentário da IA" }] },
  ]).then((v) => { window.__op = v; }); }); });
  await p.waitForTimeout(600);
  const vis = await p.evaluate(() => {
    const rs = [...document.querySelectorAll(".op-impressao .op-radio input[type=radio]")];
    const r0 = rs[0].getBoundingClientRect(); const cs = getComputedStyle(rs[0]);
    const lin = [...document.querySelectorAll(".op-impressao .op-radio")].map((l) => ({ bg: getComputedStyle(l).backgroundColor, h: l.getBoundingClientRect().height }));
    return { n: rs.length, app: cs.appearance === "none", w: r0.width, h: r0.height, raio: cs.borderRadius, lin };
  });
  ok(`${tag}: 4 opções, rádio do app redondo (18×18)`, vis.n === 4 && vis.app && Math.abs(vis.w - 18) < 0.6 && Math.abs(vis.h - 18) < 0.6 && vis.raio === "50%", JSON.stringify({ w: vis.w, h: vis.h, raio: vis.raio }));
  ok(`${tag}: linha escolhida em destaque e área de toque ≥ 44px`, vis.lin[0].bg !== vis.lin[1].bg && vis.lin.every((l) => l.h >= 43.5), JSON.stringify(vis.lin));
  // Teclado: foco no 1º do grupo 1, ↓ escolhe «Sem»; anel de foco visível
  await p.locator(".op-impressao input[name=op-resp]").first().focus(); await p.keyboard.press("ArrowDown"); await p.waitForTimeout(150);
  const kb = await p.evaluate(() => { const a = document.activeElement; return { val: a.value, marcado: a.checked, anel: getComputedStyle(a).boxShadow !== "none", nome: a.name }; });
  ok(`${tag}: ↓ muda a escolha no grupo, com anel de foco`, kb.nome === "op-resp" && kb.val === "sem" && kb.marcado && kb.anel, JSON.stringify(kb));
  // Clique na linha (não no círculo) escolhe
  await p.locator(".op-impressao .op-radio", { hasText: "Sem o comentário da IA" }).click(); await p.waitForTimeout(150);
  await p.locator('.op-impressao [data-x="ok"]').click(); await p.waitForTimeout(500);
  const v = await p.evaluate(() => window.__op);
  ok(`${tag}: clique na linha escolhe; a janela devolve as escolhas`, v && v.resp === "sem" && v.ia === "sem", JSON.stringify(v));
  // Uma tela real: Prática › Imprimir abre a mesma janela com o visual novo
  await p.evaluate(() => window.app.navigate("pratica")); await p.waitForTimeout(900);
  await p.evaluate(() => document.querySelector('#content [data-action="imprimir"]')?.click()); await p.waitForTimeout(500);
  ok(`${tag}: Prática › Imprimir usa as linhas do app`, (await p.locator(".op-impressao .op-radio").count()) >= 2 && (await p.locator(".op-impressao input[type=radio]").first().evaluate((i) => getComputedStyle(i).appearance)) === "none");
  ok(`${tag}: sem erro de página`, erros.length === 0, erros.join(" | "));
  await ctx.close();
}
const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

// Ponta a ponta: a tela não pisca a cada gravação.
// 1) Gravação só do status da sincronização (a cada 3 min e a cada foco na janela) não redesenha
//    o Acompanhamento; em Configurações, que mostra o status, redesenha.
// 2) Redesenho da MESMA tela (uma gravação de verdade) não repete as entradas: cartões que sobem
//    (.stagger), barras de cobertura/aproveitamento que crescem, rosca e seções da barra lateral.
// 3) Na troca de tela a entrada continua; a seção da barra lateral anima só quando o usuário a abre.
import { chromium } from "playwright-core"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
// Animações de entrada vivas agora (nome do keyframe), contadas logo depois do redesenho.
const ENTRADAS = ["riseIn", "barGrow", "donutIn", "navSecIn"];
const entradas = (p) => p.evaluate((nomes) => document.getAnimations().filter((a) => nomes.includes(a.animationName) && a.playState === "running").map((a) => a.animationName), ENTRADAS);
const marcar = (p, sel) => p.evaluate((s) => { const el = document.querySelector(s); if (el) el.dataset.marcaE2e = "1"; return !!el; }, sel);
const mesmoNo = (p, sel) => p.evaluate((s) => document.querySelector(s)?.dataset.marcaE2e === "1", sel);
const microtarefas = (p) => p.evaluate(() => new Promise((r) => setTimeout(r, 120)));

for (const tema of ["claro", "escuro"]) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "piscar-")), { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  await p.evaluate((t) => { window.app.store.setConfig({ tema: t, navFixa: true }); }, tema);
  await p.evaluate(() => window.app.navigate("diagnostico")); await p.waitForTimeout(1500);
  const tag = tema;

  // 1) status da sincronização: o Acompanhamento não é redesenhado
  await marcar(p, ".acp-kpis"); await marcar(p, ".sidebar, nav");
  await p.evaluate(() => { const s = window.app.store; s.setSyncNuvemMeta({ sincronizando: true }); s.setSyncNuvemMeta({ sincronizando: false, ultimaEm: new Date().toISOString() }); s.setSyncMeta({ ultimoEm: new Date().toISOString() }); });
  await microtarefas(p);
  ok(`${tag}: sincronizar não redesenha o Acompanhamento (indicadores e barra lateral ficam os mesmos)`, (await mesmoNo(p, ".acp-kpis")) && (await mesmoNo(p, ".sidebar, nav")));

  // 2) gravação de verdade na mesma tela: redesenha, mas sem repetir entradas
  await p.evaluate(() => window.app.store.setConfig({ e2ePiscar: Date.now() }));
  await p.waitForTimeout(30);
  const redesenhou = !(await mesmoNo(p, ".acp-kpis"));
  const vivas = await entradas(p);
  ok(`${tag}: gravação na mesma tela redesenha sem refazer entradas (cartões, barras, rosca, barra lateral)`, redesenhou && vivas.length === 0, JSON.stringify({ redesenhou, vivas }));
  // ainda tudo visível (nada preso em opacidade 0)
  const opac = await p.evaluate(() => [...document.querySelectorAll(".acp-kpis > *, .grafico-svg .g-bar-cob, .grafico-svg .g-bar-aprov")].map((e) => +getComputedStyle(e).opacity).filter((o) => o < 0.99).length);
  ok(`${tag}: indicadores e barras visíveis por inteiro depois do redesenho`, opac === 0, `${opac} com opacidade < 1`);

  // 3) abrir uma seção fechada da barra lateral anima só ela
  const sec = await p.evaluate(() => {
    const h = [...document.querySelectorAll(".nav-sec:not(.aberta) .nav-sec-head")][0];
    if (!h) return null; const g = h.getAttribute("data-grupo"); h.click(); return g;
  });
  await p.waitForTimeout(30);
  const abrindo = await p.evaluate(() => [...document.querySelectorAll(".nav-sec-itens.abrindo")].length);
  const vivasNav = (await entradas(p)).filter((n) => n === "navSecIn").length;
  ok(`${tag}: abrir a seção «${sec}» anima só essa seção`, sec !== null && abrindo === 1 && vivasNav === 1, JSON.stringify({ sec, abrindo, vivasNav }));

  await p.waitForTimeout(600);
  // 4) troca de tela (com a seção aberta acima): a entrada da tela nova continua e a barra lateral não reanima
  await p.evaluate(() => window.app.navigate("hoje")); await p.waitForTimeout(800);
  await p.evaluate(() => window.app.navigate("diagnostico")); await p.waitForTimeout(30);
  const naTroca = await entradas(p);
  ok(`${tag}: ao abrir o Acompanhamento as entradas continuam`, naTroca.includes("riseIn"), JSON.stringify(naTroca));
  const secoesAbertas = await p.evaluate(() => document.querySelectorAll(".nav-sec-itens").length);
  ok(`${tag}: trocar de tela não reanima as seções abertas da barra lateral`, secoesAbertas > 0 && !naTroca.includes("navSecIn"), JSON.stringify({ secoesAbertas, naTroca }));
  await p.waitForTimeout(1200);

  // 5) em Configurações o status da sincronização aparece: ali a gravação redesenha
  await p.evaluate(() => window.app.navigate("config")); await p.waitForTimeout(900);
  await marcar(p, "#content > *");
  await p.evaluate(() => window.app.store.setSyncNuvemMeta({ sincronizando: false, ultimaEm: new Date().toISOString() }));
  await microtarefas(p);
  ok(`${tag}: em Configurações o status da sincronização é redesenhado`, !(await mesmoNo(p, "#content > *")));
  ok(`${tag}: sem erro de página`, erros.length === 0, erros.join(" | "));
  await ctx.close();
}
const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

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
// Alto contraste do Windows (forced-colors, emulado pelo Edge com a paleta do sistema): fundo e
// imagem de fundo somem, então a escolha tem de aparecer pelo rádio nativo e pela borda Highlight.
for (const esquema of ["dark", "light"]) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "opimp-")), { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 }, forcedColors: "active", colorScheme: esquema });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  const tag = `alto contraste (${esquema === "dark" ? "fundo escuro" : "fundo claro"})`;
  await p.evaluate(() => { import("/src/ui.js").then((ui) => { ui.opcoesImpressao("Imprimir teste", [
    { key: "resp", label: "Resposta certa", opcoes: [{ v: "com", rot: "Com a resposta certa" }, { v: "sem", rot: "Sem a resposta certa" }] },
  ]).then((v) => { window.__op = v; }); }); });
  await p.waitForTimeout(700);
  const linhas = () => p.evaluate(() => [...document.querySelectorAll(".op-impressao .op-radio")].map((l) => { const cs = getComputedStyle(l); const i = l.querySelector("input"); const ic = getComputedStyle(i); return { marcado: i.checked, bw: cs.borderTopWidth, bc: cs.borderTopColor, app: ic.appearance, w: i.getBoundingClientRect().width, contorno: ic.outlineStyle !== "none" && parseFloat(ic.outlineWidth) >= 2 }; }));
  const hc = await p.evaluate(() => matchMedia("(forced-colors: active)").matches);
  let l = await linhas();
  ok(`${tag}: rádio nativo de volta (o sistema desenha o ponto), 18px`, hc && l.every((x) => x.app !== "none" && Math.abs(x.w - 18) < 0.6), JSON.stringify(l.map((x) => [x.app, x.w])));
  ok(`${tag}: linha escolhida com borda grossa Highlight, diferente das outras`, l[0].marcado && l[0].bw === "2px" && l[1].bw === "1px" && l[0].bc !== l[1].bc, JSON.stringify(l.map((x) => [x.bw, x.bc])));
  await p.locator(".op-impressao input").first().focus(); await p.keyboard.press("ArrowDown"); await p.waitForTimeout(400);
  l = await linhas();
  ok(`${tag}: ↓ leva o destaque para a nova escolha, com contorno de foco`, !l[0].marcado && l[1].marcado && l[1].bw === "2px" && l[0].bw === "1px" && l[1].contorno, JSON.stringify(l.map((x) => [x.marcado, x.bw, x.contorno])));
  await p.locator('.op-impressao [data-x="ok"]').click(); await p.waitForTimeout(500);
  ok(`${tag}: a janela devolve a escolha; sem erro de página`, (await p.evaluate(() => window.__op?.resp)) === "sem" && erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// Lei Seca no celular estreito: função real da janela (imprimirLeiContexto) com o nome de lei mais
// longo do catálogo (ADCT), filtro ativo e grifos → grupo de três opções + Estilo.
for (const [w, h] of [[390, 844], [320, 568]]) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "opimp-")), { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  await p.evaluate(() => { window.print = () => {}; import("/src/screens/leiseca/impressao.js").then((m) => {
    const arts = Array.from({ length: 250 }, (_, k) => ({ id: "a" + k, referencia: `ADCT, Art. ${k + 1}`, texto: "Texto do artigo.", revogado: false }));
    m.imprimirLeiContexto({ marcasDe: (_t, id) => (id === "a3" ? [{ cor: "amarelo", texto: "x" }] : []) }, "ADCT", arts, arts.slice(0, 118), "pq");
  }); });
  await p.waitForTimeout(700);
  const m = await p.evaluate(() => {
    const mo = document.querySelector(".op-impressao"); const mr = mo.getBoundingClientRect();
    const ls = [...mo.querySelectorAll(".op-radio")];
    const filtro = ls.find((l) => l.textContent.includes("filtro atual"));
    // o número do filtro fica na mesma linha que «atual»: mede as caixas das palavras
    const rg = document.createRange(); const tn = [...filtro.childNodes].find((n) => n.nodeType === 3 && n.textContent.includes("atual"));
    const t = tn.textContent; const iA = t.indexOf("atual"); const iN = t.search(/\d+\)/);
    rg.setStart(tn, iA); rg.setEnd(tn, iA + 1); const yA = rg.getBoundingClientRect().top;
    rg.setStart(tn, iN); rg.setEnd(tn, iN + 1); const yN = rg.getBoundingClientRect().top;
    return { grupos: [...mo.querySelectorAll(".op-grupo")].map((g) => g.querySelectorAll(".op-radio").length), rolaLado: document.documentElement.scrollWidth > innerWidth + 1 || mo.scrollWidth > mo.clientWidth + 1, cabe: mr.bottom <= innerHeight + 0.5, linhas: ls.map((l) => ({ h: l.getBoundingClientRect().height, r: l.querySelector("input").getBoundingClientRect().width, dentro: l.getBoundingClientRect().right <= mr.right + 0.5 })), mesmaLinha: Math.abs(yA - yN) < 2 };
  });
  ok(`Lei Seca ${w}px: grupo de 3 opções + Estilo, sem rolagem lateral, janela inteira na tela`, m.grupos.join() === "3,2" && !m.rolaLado && m.cabe, JSON.stringify({ grupos: m.grupos, rolaLado: m.rolaLado, cabe: m.cabe }));
  ok(`Lei Seca ${w}px: rótulos longos quebram dentro da linha; rádio 18px e linhas ≥ 44px`, m.linhas.every((x) => x.h >= 43.5 && Math.abs(x.r - 18) < 0.6 && x.dentro), JSON.stringify(m.linhas.map((x) => Math.round(x.h))));
  ok(`Lei Seca ${w}px: o número do filtro não fica sozinho numa linha; sem erro de página`, m.mesmaLinha && erros.length === 0, erros.join(" | "));
  await ctx.close();
}
const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

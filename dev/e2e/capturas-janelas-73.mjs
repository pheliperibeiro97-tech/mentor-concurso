// Frente 73, E7: capturas das janelas da Edital, dos estados vazios, de Configurações › Estudo e da
// impressão de cada vista. Uso, com o Vite em 1420:  node dev/e2e/capturas-janelas-73.mjs <pasta> [p|g]
// Quadros: computador claro e escuro (1366×1000) e celular 390×844; a impressão só no computador
// (PNG em mídia de impressão e PDF A4, para ver a quebra de página).
import { abrirPerfil } from "./perfil.mjs"; import path from "node:path"; import fs from "node:fs";
import { popular } from "./popular.mjs";
import { montarPequeno, montarGrande, TEXTO_NUMERADO, TEXTO_CORRIDO, TEXTO_MISTO, TEXTO_OFICIAL } from "./editais-73.mjs";
const APP = "http://localhost:1420"; const SAIDA = process.argv[2]; const SO = process.argv[3] || "";
if (!SAIDA) { console.error("informe a pasta de saída"); process.exit(1); }
fs.mkdirSync(SAIDA, { recursive: true });
const esperar = (p, ms = 500) => p.waitForTimeout(ms);
const clicar = async (p, sel) => { const l = p.locator(sel).first(); try { if (await l.count()) { await l.click({ timeout: 4000 }); await esperar(p, 600); return true; } console.log("  sem", sel); } catch (e) { console.log("  falhou", sel); } return false; };
const fechar = async (p) => { for (let i = 0; i < 3; i++) { if (!(await p.locator(".mm-overlay, .modal-overlay").count())) break; await p.keyboard.press("Escape"); await esperar(p, 300); } await p.evaluate(() => document.querySelectorAll("details[open].doc-mais").forEach((d) => (d.open = false))); };
const ir = async (p, modo) => { await fechar(p); await p.evaluate(() => window.app.navigate("edital")); await esperar(p, 700); if (!(await p.locator(`[data-action="modo-${modo}"]`).count())) await clicar(p, '[data-action="ddx-voltar"]'); await clicar(p, `[data-action="modo-${modo}"]`); };
const abrirMais = async (p, acao) => { await clicar(p, ".ed-barra-73 .ed-mais > summary:visible"); return clicar(p, `.doc-mais-pop [data-action="${acao}"]:visible`); };

for (const edital of ["p", "g"].filter((x) => !SO || x === SO)) {
  for (const cfg of [{ w: 1366, h: 1000, tema: "claro", n: "d-claro" }, { w: 1366, h: 1000, tema: "escuro", n: "d-escuro" }, { w: 390, h: 844, tema: "claro", n: "cel" }]) {
    const movel = cfg.w <= 560;
    const ctx = await abrirPerfil("capjan73-", { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: cfg.w, height: cfg.h }, isMobile: movel, hasTouch: movel });
    await ctx.route("**/*", (r) => { const u = r.request().url(); return (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) ? r.continue() : r.abort(); });
    const p = ctx.pages()[0]; await p.goto(APP + "/"); await esperar(p, 2500);
    if (edital === "p") { await popular(p); await p.evaluate(montarPequeno); } else await p.evaluate(montarGrande);
    await p.evaluate((tema) => window.app.store.setConfig({ tema }), cfg.tema);
    const pre = `${edital}-${cfg.n}`;
    const cap = (x) => p.screenshot({ path: path.join(SAIDA, `${pre}-${x}.png`) });
    const corpoFim = async () => { await p.evaluate(() => { const c = document.querySelector(".mm-corpo"); if (c) c.scrollTop = c.scrollHeight; }); await esperar(p, 250); };

    // 1. Adicionar ao edital: vazio, texto numerado, revisão do numerado, do corrido e do misto.
    await ir(p, "estrutura");
    if (await clicar(p, '[data-action="toggle-add-disc"]:visible')) {
      await cap("j1-add-vazio");
      for (const [nome, txt] of [["numerado", TEXTO_NUMERADO], ["corrido", TEXTO_CORRIDO], ["misto", TEXTO_MISTO]]) {
        if (await p.locator('[data-action="voltar-ed"]').count()) await clicar(p, '[data-action="voltar-ed"]');
        await p.locator("#ed-texto").fill(txt); await esperar(p, 300);
        if (nome === "numerado") await cap("j2-add-texto");
        await clicar(p, '[data-action="separar"]'); await cap(`j3-add-revisao-${nome}`);
      }
      await fechar(p);
    }
    // 2. Comparar com o edital oficial: vazio e com o checklist.
    if (await abrirMais(p, "toggle-oficial")) {
      await cap("j4-oficial-vazio");
      if (await p.locator("#oficial-texto").count()) { await p.locator("#oficial-texto").fill(TEXTO_OFICIAL); await clicar(p, '[data-action="conferir-oficial"]'); await esperar(p, 600); await cap("j5-oficial-checklist"); await corpoFim(); await cap("j5b-oficial-checklist-fim"); }
      await fechar(p);
    }
    // 3. Classificar por disciplina.
    if (await abrirMais(p, "semclass-revisar")) { await cap("j6-classificar"); await fechar(p); }
    // 4. Cursinho: Adicionar aulas; depois sem aulas (convite) e Trazer a divisão.
    await ir(p, "cursinho");
    if (await clicar(p, '[data-action="aulas-adicionar"]:visible')) { await cap("j7-adicionar-aulas"); await fechar(p); }
    // 5. Filtro sem resultado nas três vistas.
    for (const modo of ["estrutura", "resumo", "cursinho"]) {
      await ir(p, modo);
      if (modo === "cursinho") await clicar(p, '[data-action="cur-view"][data-v="topico"]');
      const b = p.locator(".ed-barra-73 .ed-busca:visible").first();
      if (await b.count()) { await b.fill("zzzz sem nada"); await esperar(p, 600); await cap(`v1-filtro-vazio-${modo}`); await b.fill(""); await esperar(p, 400); }
      if (modo === "cursinho") await clicar(p, '[data-action="cur-view"][data-v="aula"]');
    }
    const aulas = await p.evaluate(() => JSON.stringify(window.app.store.get().aulas));
    await p.evaluate(() => { const s = window.app.store; s.get().aulas.splice(0); s.setConfig({}); });
    await ir(p, "cursinho"); await cap("v2-cursinho-sem-aulas");
    if (await clicar(p, '[data-action="importar-aulas-mais"]:visible')) { await cap("j8-trazer-divisao"); await fechar(p); }
    await p.evaluate((a) => { const s = window.app.store; s.get().aulas.push(...JSON.parse(a)); s.setConfig({}); }, aulas);
    // 6. Configurações › Estudo.
    await fechar(p); await p.evaluate(() => window.app.navigate("config")); await esperar(p, 900);
    const sec = p.locator("section.card", { hasText: /Base de estudo|Ordem do estudo/ }).first();
    if (await sec.count()) { await sec.scrollIntoViewIfNeeded(); await esperar(p, 300); await cap("c1-config-ordem"); }
    // 7. Impressão (computador): Estrutura com filtro de busca e ordem por relevância, Dossiê, Cursinho
    // (por aula e por tópico), painel da disciplina e dossiê do tópico.
    if (!movel) {
      await p.evaluate(() => { window.print = () => {}; });
      const imprimir = async (x) => {
        if (!(await clicar(p, '[data-action="imprimir"]:visible'))) return;
        if (await p.locator('.modal [data-c="ok"]').count()) { await cap(`${x}-escolha`); await clicar(p, '.modal [data-c="ok"]'); }
        await p.emulateMedia({ media: "print" });
        await p.screenshot({ path: path.join(SAIDA, `${pre}-${x}.png`), fullPage: true });
        if (cfg.tema === "claro") await p.pdf({ path: path.join(SAIDA, `${pre}-${x}.pdf`), format: "A4", printBackground: true });
        await p.emulateMedia({ media: "screen" }); await esperar(p, 1600);
      };
      await ir(p, "estrutura"); await imprimir("i1-estrutura");
      const b = p.locator(".ed-barra-73 .ed-busca:visible").first();
      if (await b.count()) { await b.fill(edital === "g" ? "prescri" : "direito"); await esperar(p, 600); await imprimir("i1b-estrutura-filtro"); await b.fill(""); await esperar(p, 400); }
      await ir(p, "resumo"); await imprimir("i2-dossie");
      await ir(p, "cursinho"); await imprimir("i3-cursinho-aula");
      await clicar(p, '[data-action="cur-view"][data-v="topico"]'); await imprimir("i3b-cursinho-topico"); await clicar(p, '[data-action="cur-view"][data-v="aula"]');
      await p.evaluate(() => { const d = window.app.store.get().disciplinas[0]; window.app.navigate("edital", { dossieDiscId: d.id }); }); await esperar(p, 900); await imprimir("i4-painel");
      await p.evaluate(() => { const t = window.app.store.get().topicos.find((x) => x.concluido) || window.app.store.get().topicos[0]; window.app.navigate("edital", { dossieTopicoId: t.id }); }); await esperar(p, 900); await imprimir("i5-dossie-topico");
    }
    await ctx.close();
    console.log("ok", pre);
  }
}
console.log("fim");

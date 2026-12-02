// Ponta a ponta v0.24l: índice «Neste resumo» e links do texto. node e2e-indice.mjs <saida>
import { chromium } from "playwright-core"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
import { fileURLToPath } from "node:url";
const AQUI_E2E = path.dirname(fileURLToPath(import.meta.url));
const PEQ = path.resolve(AQUI_E2E, "..", "fixtures-office"); const GER = path.join(PEQ, ".gerados");
const fx = (n) => (fs.existsSync(path.join(PEQ, n)) ? path.join(PEQ, n) : path.join(GER, n));
const CANAL = process.env.E2E_CANAL || "msedge"; // «chromium» no Linux/CI
const APP = process.env.E2E_APP || "http://localhost:1420";

const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });

const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const longo = (n) => Array.from({ length: n }, (_, i) => `<p>Parágrafo ${i + 1} de texto corrido sobre o tema, para a página ter altura e precisar rolar até os destinos do índice.</p>`).join("");
const C = `<h3>Prescrição</h3><h4>Conceito</h4>${longo(4)}<p>Veja o <a href="https://www.planalto.gov.br/ccivil_03/leis/2002/l10406compilada.htm">Código Civil</a> no site oficial.</p><blockquote class="rt-callout"><p><b>Atenção:</b> prescrição atinge a pretensão, não o direito.</p></blockquote>${longo(5)}<p><b>Exemplo:</b> cobrança de aluguéis em 3 anos.</p><table class="rt-tabela"><tbody><tr><th>Prazo</th><th>Hipótese</th></tr><tr><td>10 anos</td><td>Regra geral</td></tr></tbody></table>${longo(5)}<h3>Decadência</h3><h4>Conceito</h4>${longo(6)}<p><b>Exemplo:</b> anulação por erro em 4 anos.</p><p><b>Para lembrar:</b> PRE-tensão prescreve; POT-estativo decai.</p>${longo(6)}<h3>Perguntas para se testar</h3><ol><li>O que a prescrição extingue?</li></ol>${longo(8)}`;
for (const [w, tema] of [[1366, "claro"], [1366, "escuro"], [390, "claro"], [390, "escuro"]]) {
  const movel = w <= 560; const suf = `${w}-${tema}`; const principal = w === 1366 && tema === "claro";
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ix-"));
  const ctx = await chromium.launchPersistentContext(dir, { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: movel ? 844 : 860 }, isMobile: movel, hasTouch: movel });
  const abertas = []; ctx.on("page", (pg) => abertas.push(pg.url()));
  await ctx.route("**/*", (r) => { const u = r.request().url(); if (u.includes("planalto.gov.br")) { abertas.push(u); return r.abort(); } return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") || u === "about:blank" ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; p.on("console", (m) => { if (/DBGLINK/.test(m.text())) console.log("   ", m.text()); }); const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p); await p.waitForTimeout(1200);
  const ids = await p.evaluate(({ C, tema }) => { const st = window.app.store; const s = st.get(); st.setConfig({ tema, mentorPlano: null });
    const a = st.addResumo({ titulo: "Prescrição e decadência", conteudoHTML: C, topicoId: s.topicos[0].id, origem: { tipo: "ia-sintese", relatorio: { titulo: "Como este resumo foi feito", linhas: ["Material: 12.300 caracteres, lido inteiro."] } } });
    const b = st.addResumo({ titulo: "Anotação curta", conteudoHTML: "<h3>Só um título</h3><p><b>Exemplo:</b> um só.</p>" });
    return { a: a.id, b: b.id }; }, { C, tema });
  await p.waitForTimeout(500);
  const original = await p.evaluate((id) => window.app.store.get().resumos.find((r) => r.id === id).conteudoHTML, ids.a);
  await p.evaluate((id) => window.app.navigate("resumos", { abrirPagina: id }), ids.a); await p.waitForTimeout(1500);
  await p.evaluate(() => document.querySelectorAll("#toasts .toast").forEach((t) => t.remove()));
  const est = await p.evaluate(() => { const d = document.querySelector(".cad-indice"); return { existe: !!d, visivel: d && !d.hidden, aberto: d && d.open, rot: d && d.querySelector("summary").textContent.trim() }; });
  ok(`[${suf}] índice aparece recolhido, com a contagem`, est.visivel && !est.aberto && /^Neste resumo \d+$/.test(est.rot), JSON.stringify(est));
  await p.mouse.move(2, 2); await p.screenshot({ path: `${OUT}/indice-fechado-${suf}.png` });
  // teclado: foco no resumo do índice, Enter abre, Tab chega ao primeiro título
  await p.locator(".cad-indice > summary").focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(250);
  await p.keyboard.press("Tab");
  const foco = await p.evaluate(() => document.activeElement && document.activeElement.className + "|" + document.activeElement.textContent.trim());
  ok(`[${suf}] teclado: Enter abre e Tab vai ao primeiro título`, (await p.evaluate(() => document.querySelector(".cad-indice").open)) && /^ind-ir\|Prescrição$/.test(foco), foco);
  const rot = await p.evaluate(() => [...document.querySelectorAll(".ind-ir")].map((b) => b.textContent.trim()));
  if (principal) ok("títulos repetidos diferenciados", rot.includes("Conceito (1 de 2)") && rot.includes("Conceito (2 de 2)"), rot.join(" | "));
  const grupos = await p.evaluate(() => [...document.querySelectorAll(".ind-grupo")].map((g) => [...g.children].map((c) => c.textContent.trim()).join(" ")));
  if (principal) ok("blocos navegáveis: quadros, exemplos, perguntas, para lembrar, atenção", ["Quadros 1", "Exemplos 1 2", "Perguntas 1", "Para lembrar 1", "Atenção 1"].every((g) => grupos.includes(g)), grupos.join(" | "));
  await p.mouse.move(2, 2); await p.screenshot({ path: `${OUT}/indice-aberto-${suf}.png` });
  // ir a cada destino (Enter no botão, pelo teclado): o destino fica visível e NÃO coberto por barra fixa
  const alvos = await p.evaluate(() => [...document.querySelectorAll(".ind-nav [data-ind]")].map((b) => b.getAttribute("data-ind")));
  const falhas = [];
  for (const k of alvos) {
    await p.evaluate(() => { const d = document.querySelector(".cad-indice"); if (!d.open) d.open = true; });
    await p.waitForTimeout(80);
    await p.locator(`.ind-nav [data-ind="${k}"]`).focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(180);
    const v = await p.evaluate((k) => {
      // o destino é reconstruído pela mesma regra do índice
      const ed = document.querySelector("[data-cad-editor]");
      const sel = getSelection(); let n = sel.anchorNode; if (n && n.nodeType === 3) n = n.parentNode;
      const alvo = n && n.closest("h1,h2,h3,h4,table,blockquote,p,li");
      if (!alvo) return { k, erro: "sem cursor" };
      const r = alvo.getBoundingClientRect();
      const topo = document.elementFromPoint(Math.min(r.left + 10, innerWidth - 2), r.top + 4);
      const coberto = !(topo && (alvo === topo || alvo.contains(topo) || topo.contains(alvo)));
      const tb = document.querySelector(".cad-pagina .rt-toolbar").getBoundingClientRect();
      return { k, top: Math.round(r.top), barra: Math.round(tb.bottom), coberto, visivel: r.top >= 0 && r.top < innerHeight - 20, cursorNoEditor: ed.contains(n) };
    }, k);
    if (v.erro || v.coberto || !v.visivel || !v.cursorNoEditor) falhas.push(JSON.stringify(v));
    if (k === "g:quadro:0" && principal) { await p.mouse.move(2, 2); await p.screenshot({ path: `${OUT}/indice-foi-quadro-${suf}.png` }); }
    if (k === "g:quadro:0" && !principal) { await p.mouse.move(2, 2); await p.screenshot({ path: `${OUT}/indice-foi-quadro-${suf}.png` }); }
  }
  ok(`[${suf}] ir a cada destino (${alvos.length}): visível, abaixo da barra do editor, cursor no destino`, !falhas.length, falhas.slice(0, 3).join(" ; "));
  const depois = await p.evaluate((id) => window.app.store.get().resumos.find((r) => r.id === id).conteudoHTML, ids.a);
  const marcas = await p.evaluate(() => document.querySelector("[data-cad-editor]").querySelectorAll("[data-ind], [id], [tabindex]").length);
  ok(`[${suf}] conteúdo intacto (nada gravado, nenhum atributo posto no texto)`, depois === original && marcas === 0, `${depois === original} ${marcas}`);
  if (principal) {
    // edição: título novo entra no índice
    const antes = await p.evaluate(() => document.querySelectorAll(".ind-ir").length);
    await p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); ed.insertAdjacentHTML("beforeend", "<h3>Título novo</h3>"); ed.dispatchEvent(new InputEvent("input", { bubbles: true })); });
    await p.waitForTimeout(1200);
    const n2 = await p.evaluate(() => [...document.querySelectorAll(".ind-ir")].map((b) => b.textContent.trim()));
    ok("o índice acompanha a edição", n2.length === antes + 1 && n2.includes("Título novo"), `${antes} → ${n2.length}`);
    // link: setinha na tela; clicar abre fora (aba nova na web)
    const a = p.locator("[data-cad-editor] a[href]").first();
    const seta = await a.evaluate((el) => getComputedStyle(el, "::after").maskImage || getComputedStyle(el, "::after").webkitMaskImage);
    ok("link com a setinha na tela", /svg/.test(seta || ""), (seta || "").slice(0, 40));
    await a.scrollIntoViewIfNeeded(); await a.click(); await p.waitForTimeout(1200);
    ok("clicar no link abre o endereço fora do app (aba nova), sem sair da página", abertas.some((u) => /planalto\.gov\.br/.test(u)) && /localhost:1420/.test(p.url()), abertas.join(" ").slice(0, 160));
    // inserir link pela barra (janela do app, não a caixa nativa)
    for (const outra of ctx.pages()) if (outra !== p) await outra.close(); await p.bringToFront(); await p.waitForTimeout(300);
    await p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); const h = [...ed.querySelectorAll("h3")].find((x) => x.textContent === "Título novo"); const r = document.createRange(); r.selectNodeContents(h); const s = getSelection(); s.removeAllRanges(); s.addRange(r); ed.focus(); });
    let nativa = false; p.once("dialog", (d) => { nativa = true; d.dismiss(); });
    console.log("   sel antes:", await p.evaluate(() => getSelection().toString() + " | foco=" + document.activeElement.className + " | h3s=" + document.querySelectorAll("[data-cad-editor] h3").length));
    await p.locator('.cad-pagina [data-rt="link"]').dispatchEvent("mousedown"); await p.waitForTimeout(500);
    console.log("   sel no modal:", await p.evaluate(() => getSelection().toString()));
    const modal = await p.locator(".modal-overlay input").count();
    await p.screenshot({ path: `${OUT}/link-inserir-${suf}.png` });
    await p.locator(".modal-overlay input").fill("www.stj.jus.br"); await p.keyboard.press("Enter"); await p.waitForTimeout(500);
    const novo = await p.evaluate(() => { const h = [...document.querySelectorAll("[data-cad-editor] h3")].find((x) => /Título novo/.test(x.textContent)); const a = h && h.querySelector("a"); return a ? a.getAttribute("href") : null; });
    const dbg = novo ? "" : await p.evaluate(() => document.querySelector("[data-cad-editor]").innerHTML.slice(-260) + " || foco=" + (document.activeElement && document.activeElement.tagName) + " sel=" + getSelection().toString().slice(0, 30));
    ok("inserir link pela janela do app; «www.» ganha https://", !nativa && modal === 1 && novo === "https://www.stj.jus.br", `${nativa} ${modal} ${novo} ${dbg}`);
    // impressão: sem índice e sem setinha
    await p.evaluate(() => { window.print = () => {}; }); await p.locator('[data-action="cad-pdf"]').click(); await p.waitForTimeout(400);
    await p.emulateMedia({ media: "print" });
    const imp = await p.evaluate(() => { const pa = document.getElementById("print-area"); const a = pa.querySelector("a[href]"); const cs = a && getComputedStyle(a, "::after"); return { indice: !!pa.querySelector(".cad-indice") || /Neste resumo/.test(pa.innerText), seta: cs ? cs.content + "|" + cs.display : "sem link", link: !!a }; });
    ok("impressão: sem o índice e sem a setinha do link", !imp.indice && imp.link && /^(none|normal)\|none$/.test(imp.seta), JSON.stringify(imp));
    await p.emulateMedia({ media: "screen" });
    // página com menos de 3 destinos: sem índice
    await p.evaluate((id) => window.app.navigate("resumos", { abrirPagina: id }), ids.b); await p.waitForTimeout(1200);
    ok("página com menos de 3 destinos: sem índice", await p.evaluate(() => { const d = document.querySelector(".cad-indice"); return !d || d.hidden; }));
  }
  ok(`[${suf}] sem erros de JavaScript; sem rolagem lateral`, !erros.length && !(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), erros.join(" | "));
  await ctx.close(); fs.rmSync(dir, { recursive: true, force: true });
}
console.log(`\n${res.filter((l) => l.startsWith("OK")).length} OK, ${res.filter((l) => l.startsWith("FALHA")).length} FALHA`);

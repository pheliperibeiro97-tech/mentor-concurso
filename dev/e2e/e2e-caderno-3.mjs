// E2E Etapa 3 — Matemática 2D (KaTeX local). Critérios §4.2 do pacote (itens 1–15, 18–21), nos dois temas.
// Rede externa abortada; sem sync (a flag de sync do aviso é simulada: conectarNuvem nunca é chamado).
// O pedido à IA (item 22) fica em e2e-caderno-3-ia.mjs; o offline real (item 16), em e2e-caderno-3-offline.mjs.
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";

const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";

let certos = 0, falhas = 0;
const ok = (nome, cond, det = "") => {
  if (cond) { certos++; console.log(`OK    ${nome}${det ? " · " + det : ""}`); }
  else { falhas++; console.log(`FALHA ${nome}${det ? " · " + det : ""}`); }
};
const errosPag = [];
const pedidosKatex = [];

async function sessao(prefixo, opcoes = {}, { falharKatex = false } = {}) {
  const ctx = await abrirPerfil(prefixo, { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 }, ...opcoes });
  await ctx.addInitScript(() => { window.__MAT_TESTE = true; });
  await ctx.route("**/*", (r) => {
    const u = r.request().url();
    if (/katex/i.test(u)) { pedidosKatex.push(u); if (falharKatex) return r.abort(); }
    return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  });
  const p = ctx.pages()[0];
  p.on("pageerror", (e) => errosPag.push(String(e)));
  await p.goto(APP + "/");
  await p.waitForTimeout(2500);
  await popular(p);
  await p.evaluate(() => { window.print = () => { window.__impressoes = (window.__impressoes || 0) + 1; window.__katexNaImpressao = document.querySelectorAll("#print-area .katex").length; }; });
  return { ctx, p };
}

// Fixture sintética (a mesma da linha de base).
const LATEX = [
  "Bhaskara: $$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$",
  "Juros compostos: \\(M = C(1 + i)^t\\)",
  "Soma: \\[\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}\\]",
  "Integral: \\[\\int_0^1 x^2\\,dx = \\frac{1}{3}\\]",
  "Matriz: \\[A = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}\\]",
  "Sistema: \\[\\begin{cases} x + y = 5 \\\\ x - y = 1 \\end{cases}\\]",
  "Raiz cúbica: \\(\\sqrt[3]{27} = 3\\)",
  "Prosa com dinheiro: custa R$ 10,00 e R$ 20,00.",
].join("\n");
const MATHML = '<p>Fração em MathML: <math xmlns="http://www.w3.org/1998/Math/MathML"><semantics><mrow><mfrac><mrow><mi>a</mi><mo>+</mo><mi>b</mi></mrow><mi>c</mi></mfrac></mrow><annotation encoding="application/x-tex">\\frac{a+b}{c}</annotation></semantics></math> fim.</p>';
const BHASKARA = "x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}";

const semear = (p) => p.evaluate(() => {
  const st = window.app.store;
  for (const r of [...st.get().resumos]) st.removerResumo(r.id);
  for (const c of [...(st.get().cadernos || [])]) if (!c.entrada) st.removerCaderno(c.id);
  localStorage.removeItem("mentor_mat_aviso_sync_v1");
  localStorage.removeItem("mentor_compat_aviso_sync_v2"); // Etapa 4 (M6): o aviso passou a ter a chave nova
  const c = st.addCaderno("Matemática (sintético)", null);
  const ids = { c: c.id };
  ids.p = st.addResumo({ titulo: "Fórmulas coladas", cadernoId: c.id, conteudoHTML: "<p>Anotações de fórmulas.</p>" }).id;
  ids.outra = st.addResumo({ titulo: "Outra página", cadernoId: c.id, conteudoHTML: "<p>Destino da cópia.</p>" }).id;
  ids.antiga = st.addResumo({ titulo: "Nota antiga", cadernoId: c.id, conteudoHTML: "<p>Bhaskara antigo: x = (−b ± √(b<sup>2</sup> − 4ac))/(2a) e x<sub>1</sub>.</p>" }).id;
  localStorage.setItem("mentor_caderno_abertos_v1", JSON.stringify([c.id]));
  localStorage.setItem("mentor_resumos_visao", "caderno");
  window.app.navigate("hoje"); window.app.navigate("resumos");
  return ids;
});
const tema = (p, t) => p.evaluate((x) => { window.app.store.setConfig({ tema: x }); window.app.refresh(); }, t);
const conteudo = (p, id) => p.evaluate((id) => (window.app.store.get().resumos.find((r) => r.id === id) || {}).conteudoHTML || null, id);
const irCaderno = async (p) => {
  await p.evaluate(() => { window.app.navigate("hoje"); window.app.navigate("resumos"); });
  await p.waitForTimeout(250);
  if (!(await p.locator(".cad-app").count())) { await p.locator('[data-action="res-visao"][data-v="caderno"]').first().click(); await p.waitForTimeout(250); }
  await p.waitForSelector(".cad-app");
};
const abrir = async (p, tit) => {
  await irCaderno(p);
  for (let i = 0; i < 4; i++) { const f = p.locator('.cad-seta[aria-expanded="false"]'); if (!(await f.count())) break; await f.first().click(); await p.waitForTimeout(100); }
  await p.locator(".cad-no-pag", { hasText: tit }).first().click();
  await p.waitForSelector("[data-cad-editor]");
  await p.waitForTimeout(300);
};
async function colar(p, tipo, conteudo) {
  await p.keyboard.press("Escape").catch(() => {});
  await p.evaluate(({ tipo, conteudo }) => {
    const ed = document.querySelector("[data-cad-editor]");
    ed.focus();
    const ult = ed.lastElementChild && !ed.lastElementChild.matches(".rt-math-block") ? ed.lastElementChild : ed;
    const s = getSelection(), rg = document.createRange();
    rg.selectNodeContents(ult); rg.collapse(false); s.removeAllRanges(); s.addRange(rg);
    const dt = new DataTransfer();
    if (tipo === "html") { dt.setData("text/html", conteudo); dt.setData("text/plain", "a+b/c"); } else dt.setData("text/plain", conteudo);
    ed.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  }, { tipo, conteudo });
  await p.waitForTimeout(500);
}
const esperarDesenho = (p, n, sel = "[data-cad-editor]") => p.waitForFunction(({ n, sel }) => document.querySelectorAll(`${sel} .katex`).length >= n, { n, sel }, { timeout: 15000 }).catch(() => {});
const salvar = async (p) => { await p.evaluate(() => document.querySelector("[data-cad-editor]")?.blur()); await p.waitForTimeout(900); };

async function rodadaTema(t) {
  const { ctx, p } = await sessao(`e2e3-${t}-`);
  const ids = await semear(p);
  await tema(p, t);

  // ---- 11. carga sob demanda: Caderno sem fórmula não pede o KaTeX
  const antesK = pedidosKatex.length;
  await abrir(p, "Outra página");
  await p.waitForTimeout(800);
  ok(`[${t}] 11 sem fórmula, o KaTeX não é pedido`, pedidosKatex.length === antesK, `pedidos: ${pedidosKatex.length - antesK}`);

  // ---- 1. colar → fórmulas desenhadas
  await abrir(p, "Fórmulas coladas");
  await colar(p, "texto", LATEX);
  await colar(p, "html", MATHML);
  await esperarDesenho(p, 8);
  const d = await p.evaluate(() => {
    const ed = document.querySelector("[data-cad-editor]");
    const nos = [...ed.querySelectorAll(".rt-math[data-tex], .rt-math-block[data-tex]")];
    const linha = parseFloat(getComputedStyle(ed).lineHeight) || 24;
    const fr = ed.querySelector('.rt-math-block[data-tex^="x = \\\\frac"] .katex-html');
    return {
      nos: nos.length, katex: ed.querySelectorAll(".katex").length, erros: ed.querySelectorAll(".katex-error, .rt-math-erro").length,
      blocos: ed.querySelectorAll(".rt-math-block").length, linhas: ed.querySelectorAll(".rt-math").length,
      altFracao: fr ? fr.getBoundingClientRect().height : 0, linha,
      fonte: parseFloat(getComputedStyle(ed).fontSize) || 16,
      umAndar: (() => { const j = ed.querySelector('.rt-math[data-tex="M = C(1 + i)^t"] .katex-html'); return j ? j.getBoundingClientRect().height : 0; })(),
      matriz: !!ed.querySelector('.rt-math-block[data-tex*="pmatrix"] .mtable'),
      sistema: !!ed.querySelector('.rt-math-block[data-tex*="cases"] .mtable'),
      dinheiro: ed.textContent.includes("R$ 10,00 e R$ 20,00"),
      mathml: !!ed.querySelector('.rt-math[data-tex="\\\\frac{a+b}{c}"] .katex'),
    };
  });
  ok(`[${t}] 1 cada fórmula colada vira .katex`, d.nos === 8 && d.katex >= 8 && d.erros === 0, JSON.stringify({ nos: d.nos, katex: d.katex, erros: d.erros, blocos: d.blocos, linhas: d.linhas }));
  ok(`[${t}] 1 fração em dois andares (> 1,6 × a altura de uma fórmula de um andar)`, d.altFracao > 1.6 * d.umAndar, `fração ${d.altFracao.toFixed(1)} px; um andar ${d.umAndar.toFixed(1)} px; linha do editor ${d.linha.toFixed(1)} px; fonte ${d.fonte} px`);
  ok(`[${t}] 1 matriz e sistema em grade`, d.matriz && d.sistema);
  ok(`[${t}] 1 «R$ 10,00 e R$ 20,00» intacto`, d.dinheiro);
  ok(`[${t}] 1 MathML com anotação vira fórmula 2D`, d.mathml);
  const avisos = await p.evaluate(() => [...document.querySelectorAll(".toast")].map((x) => x.textContent));
  ok(`[${t}] 1 sem aviso de «ficou em linha» quando tudo foi desenhado`, !avisos.some((a) => /em linha|ajustes/i.test(a)), avisos.join(" | "));

  // ---- 2. salvar e reabrir: HTML leve
  await salvar(p);
  const h = await conteudo(p, ids.p);
  ok(`[${t}] 2 guardado com data-tex igual à fonte`, h.includes(`data-tex="${BHASKARA.replace(/&/g, "&amp;")}"`) && h.includes('data-tex="M = C(1 + i)^t"'), h.slice(0, 160));
  ok(`[${t}] 2 guardado sem .katex, <svg> ou <math>`, !/katex|<svg|<math/i.test(h));
  ok(`[${t}] 2 fallback linear guardado`, h.includes("(−b ± √(b<sup>2</sup> − 4ac))/(2a)"));
  await abrir(p, "Outra página"); await abrir(p, "Fórmulas coladas");
  await esperarDesenho(p, 8);
  ok(`[${t}] 2 reaberta, desenha de novo`, (await p.locator("[data-cad-editor] .katex").count()) >= 8);

  // ---- 20. idempotência
  const r0 = await p.evaluate(() => window.__matRenders || 0);
  await p.waitForTimeout(1000);
  const r1 = await p.evaluate(() => window.__matRenders || 0);
  ok(`[${t}] 20 parado 1 s, nenhum desenho novo`, r1 === r0, `${r0} → ${r1}`);
  await p.evaluate(() => { const c = document.getElementById("content"); if (c) c.scrollTop = 400; });
  await tema(p, t === "claro" ? "escuro" : "claro"); await p.waitForTimeout(400); await tema(p, t); await p.waitForTimeout(400);
  await abrir(p, "Outra página"); await abrir(p, "Fórmulas coladas"); await esperarDesenho(p, 8);
  const r2 = await p.evaluate(() => window.__matRenders || 0);
  ok(`[${t}] 20 rolar, trocar o tema e reabrir não redesenham`, r2 === r1, `${r1} → ${r2}`);

  // ---- 3/4. clicar abre o painel; editar e Atualizar; Esc não muda
  await p.locator('[data-cad-editor] .rt-math[data-tex="M = C(1 + i)^t"] .katex-html .mord').first().click();
  await p.waitForSelector(".rt-mat .rt-mat-tex");
  const texNoPainel = await p.locator(".rt-mat .rt-mat-tex").inputValue();
  ok(`[${t}] 3 clicar abre o painel com o LaTeX dela`, texNoPainel === "M = C(1 + i)^t", texNoPainel);
  await p.locator(".rt-mat .rt-mat-tex").fill("M = C(1 + i)^{2t}");
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  ok(`[${t}] 4 Esc fecha sem mudar`, (await p.locator('[data-cad-editor] [data-tex="M = C(1 + i)^t"]').count()) === 1 && !(await p.locator(".rt-mat").count()));
  const r3 = await p.evaluate(() => window.__matRenders || 0);
  await p.locator('[data-cad-editor] .rt-math[data-tex="M = C(1 + i)^t"] .katex-html .mord').first().click();
  await p.waitForSelector(".rt-mat .rt-mat-tex");
  await p.locator(".rt-mat .rt-mat-tex").fill("M = C(1 + i)^{2t}");
  await p.waitForFunction(() => !document.querySelector(".rt-mat [data-mat-inserir]").disabled && document.querySelector(".rt-mat .rt-mat-previa .katex"), null, { timeout: 8000 }).catch(() => {});
  await p.locator(".rt-mat [data-mat-inserir]").click();
  await p.waitForTimeout(500);
  await salvar(p);
  const h4 = await conteudo(p, ids.p);
  const r4 = await p.evaluate(() => window.__matRenders || 0);
  ok(`[${t}] 4 Atualizar muda data-tex, desenho e fallback`, h4.includes('data-tex="M = C(1 + i)^{2t}"') && h4.includes("C(1 + i)<sup>2t</sup>") && (await p.locator('[data-cad-editor] [data-tex="M = C(1 + i)^{2t}"] .katex').count()) === 1);
  ok(`[${t}] 20 mudar um data-tex soma exatamente 1 desenho`, r4 - r3 === 1, `${r3} → ${r4}`);

  // ---- 6. Backspace apaga a fórmula inteira em um passo; Ctrl+Z restaura
  const antesBs = await p.locator("[data-cad-editor] .rt-math").count();
  await p.evaluate(() => {
    const m = document.querySelector('[data-cad-editor] .rt-math[data-tex^="\\\\sqrt[3]"]');
    const t = m.nextSibling && m.nextSibling.nodeType === 3 ? m.nextSibling : m.parentNode.insertBefore(document.createTextNode(""), m.nextSibling);
    const s = getSelection(), rg = document.createRange();
    rg.setStart(t, 0); rg.collapse(true); s.removeAllRanges(); s.addRange(rg);
    document.querySelector("[data-cad-editor]").focus();
  });
  await p.keyboard.press("Backspace"); await p.waitForTimeout(200);
  const depoisBs = await p.locator("[data-cad-editor] .rt-math").count();
  const textoFica = await p.evaluate(() => document.querySelector("[data-cad-editor]").textContent.includes("Raiz cúbica:"));
  ok(`[${t}] 6 Backspace apaga a fórmula inteira`, depoisBs === antesBs - 1 && textoFica, `${antesBs} → ${depoisBs}`);
  await p.keyboard.press("Control+z"); await p.waitForTimeout(300);
  ok(`[${t}] 6 Ctrl+Z a restaura em um passo`, (await p.locator('[data-cad-editor] .rt-math[data-tex^="\\\\sqrt[3]"]').count()) === 1);

  // ---- 5. digitar ao lado não entra na fórmula
  await p.evaluate(() => {
    const m = document.querySelector('[data-cad-editor] .rt-math[data-tex^="\\\\sqrt[3]"]');
    const s = getSelection(), rg = document.createRange();
    rg.setStartAfter(m); rg.collapse(true); s.removeAllRanges(); s.addRange(rg);
  });
  await p.keyboard.type(" ok");
  await p.waitForTimeout(150);
  const dentro = await p.evaluate(() => { const m = document.querySelector('[data-cad-editor] .rt-math[data-tex^="\\\\sqrt[3]"]'); return { tex: m.getAttribute("data-tex"), temOk: m.textContent.includes(" ok"), ce: m.getAttribute("contenteditable") }; });
  ok(`[${t}] 5 digitar ao lado não entra na fórmula`, !dentro.temOk && dentro.ce === "false" && dentro.tex === "\\sqrt[3]{27} = 3", JSON.stringify(dentro));

  // ---- 7. modelos
  await p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); ed.focus(); const s = getSelection(), rg = document.createRange(); rg.selectNodeContents(ed.lastElementChild); rg.collapse(false); s.removeAllRanges(); s.addRange(rg); });
  await p.locator('.rt-toolbar [data-rt="math"]').first().click();
  await p.waitForSelector(".rt-mat .rt-mat-tex");
  const abaPadrao = await p.evaluate(() => document.querySelector(".rt-mat [aria-selected='true']")?.dataset.aba);
  await p.locator('.rt-mat .rt-mat-modelo[aria-label="Fração"]').click();
  const sel = await p.evaluate(() => { const ta = document.querySelector(".rt-mat .rt-mat-tex"); return { v: ta.value, s: ta.value.slice(ta.selectionStart, ta.selectionEnd) }; });
  ok(`[${t}] 7 modelo de fração com o 1º espaço selecionado`, sel.v === "\\frac{a}{b}" && sel.s === "a", JSON.stringify(sel) + " aba " + abaPadrao);
  await p.keyboard.type("1");
  await p.locator(".rt-mat .rt-mat-tex").press("End");
  await p.locator('.rt-mat .rt-mat-modelo[aria-label="Matriz 2 × 2"]').click();
  await p.waitForFunction(() => document.querySelector(".rt-mat .rt-mat-previa .katex"), null, { timeout: 8000 }).catch(() => {});
  await p.locator(".rt-mat [data-mat-inserir]").click(); await p.waitForTimeout(500);
  ok(`[${t}] 7 Inserir grava a fórmula do painel`, (await p.locator('[data-cad-editor] .rt-math[data-tex^="\\\\frac{1}{b}\\\\begin{pmatrix}"] .katex').count()) === 1);

  // ---- 7b. fórmula em destaque pelo painel, com o cursor no meio de um parágrafo: vira bloco próprio
  await p.evaluate(() => {
    const ed = document.querySelector("[data-cad-editor]"); ed.focus();
    const alvo = [...ed.querySelectorAll("p")].find((x) => x.textContent.includes("Prosa com dinheiro"));
    const tn = [...alvo.childNodes].find((n) => n.nodeType === 3 && n.textContent.includes("custa")) || alvo.firstChild;
    const s = getSelection(), rg = document.createRange(); rg.setStart(tn, tn.textContent.indexOf("custa")); rg.collapse(true); s.removeAllRanges(); s.addRange(rg);
  });
  await p.locator('.rt-toolbar [data-rt="math"]').first().click();
  await p.waitForSelector(".rt-mat .rt-mat-tex");
  await p.locator(".rt-mat .rt-mat-tex").fill("E = mc^2");
  await p.locator('.rt-mat [data-onde="bloco"]').click();
  await p.waitForFunction(() => document.querySelector(".rt-mat .rt-mat-previa .katex"), null, { timeout: 8000 }).catch(() => {});
  await p.locator(".rt-mat [data-mat-inserir]").click(); await p.waitForTimeout(500);
  await salvar(p);
  const h7b = await conteudo(p, ids.p);
  ok(`[${t}] 7 em destaque no meio do parágrafo vira bloco próprio`, h7b.includes('<div class="rt-math-block" data-tex="E = mc^2">') && /Prosa com dinheiro:(\s|&nbsp;)*<\/p><div class="rt-math-block" data-tex="E = mc\^2">[^<]*<sup>2<\/sup><\/div><p>custa/.test(h7b) && !h7b.includes("\u200B"), "pos " + h7b.indexOf("mc^2") + " · " + h7b.slice(Math.max(0, h7b.indexOf("mc^2") - 120), h7b.indexOf("mc^2") + 120));

  // ---- 21. aviso de compatibilidade (sync simulada)
  const avisoSemSync = await p.evaluate(() => [...document.querySelectorAll(".toast")].some((x) => /antes de sincronizar/.test(x.textContent)));
  ok(`[${t}] 21 sem sync, nenhum aviso`, !avisoSemSync);
  await p.evaluate(() => { window.__MAT_TESTE_SYNC = true; });
  await colar(p, "texto", "Nova: \\(y = x^2\\)");
  await p.waitForTimeout(300);
  const aviso1 = await p.evaluate(() => [...document.querySelectorAll(".toast")].filter((x) => /antes de sincronizar/.test(x.textContent)).length);
  ok(`[${t}] 21 com sync, o aviso aparece`, aviso1 === 1);
  await p.locator(".toast", { hasText: "antes de sincronizar" }).locator("button", { hasText: "Entendi" }).click().catch(() => {});
  await p.evaluate(() => document.querySelectorAll(".toast").forEach((x) => x.remove()));
  await colar(p, "texto", "Outra: \\(z = x^3\\)");
  await p.waitForTimeout(300);
  ok(`[${t}] 21 depois de «Entendi», não volta`, !(await p.evaluate(() => [...document.querySelectorAll(".toast")].some((x) => /antes de sincronizar/.test(x.textContent)))));
  await p.evaluate(() => { window.__MAT_TESTE_SYNC = null; });

  // ---- 8. copiar e colar em outra página; text/plain = fallback
  await salvar(p);
  const copia = await p.evaluate(() => {
    const m = document.querySelector('[data-cad-editor] .rt-math-block[data-tex^="x = \\\\frac"]');
    const s = getSelection(), rg = document.createRange();
    rg.setStartBefore(m); rg.setEndAfter(m); s.removeAllRanges(); s.addRange(rg);
    const dt = new DataTransfer();
    document.querySelector("[data-cad-editor]").dispatchEvent(new ClipboardEvent("copy", { clipboardData: dt, bubbles: true, cancelable: true }));
    return { html: dt.getData("text/html"), txt: dt.getData("text/plain") };
  });
  ok(`[${t}] 8 cópia: HTML leve e texto = fallback`, /rt-math-block/.test(copia.html) && !/katex/.test(copia.html) && copia.txt.includes("x = (−b ± √(b2 − 4ac))/(2a)"), JSON.stringify(copia).slice(0, 200));
  await abrir(p, "Outra página");
  await colar(p, "html", copia.html);
  await esperarDesenho(p, 1);
  await salvar(p);
  const hOutra = await conteudo(p, ids.outra);
  const nOutra = await p.locator("[data-cad-editor] .rt-math-block .katex").count();
  ok(`[${t}] 8 colada em outra página, continua desenhada e guardada`, nOutra === 1 && hOutra.includes(`data-tex="${BHASKARA}"`), `${nOutra} · ${String(hOutra).slice(0, 220)}`);

  // ---- 13. nota antiga: abrir e fechar sem editar não muda nada
  const antiga0 = await conteudo(p, ids.antiga);
  await abrir(p, "Nota antiga"); await p.waitForTimeout(800); await abrir(p, "Outra página"); await p.waitForTimeout(800);
  ok(`[${t}] 13 nota antiga idêntica byte a byte`, (await conteudo(p, ids.antiga)) === antiga0);

  // ---- 9. outras telas: leitura em Resumos e editor de Resumos; Central de Revisões
  await p.evaluate(() => { window.app.navigate("hoje"); window.app.navigate("resumos"); });
  await p.locator('[data-action="res-visao"][data-v="lista"]').first().click(); await p.waitForTimeout(400);
  await p.locator(".resumo-item", { hasText: "Fórmulas coladas" }).locator(".resumo-leia > summary").first().click().catch(async () => { await p.locator(".resumo-leia > summary").first().click(); });
  await esperarDesenho(p, 8, ".resumo-leia .resumo-corpo");
  ok(`[${t}] 9 leitura em Resumos desenha`, (await p.locator(".resumo-leia[open] .resumo-corpo .katex").count()) >= 8);
  ok(`[${t}] 9 prévia de texto sem LaTeX cru`, !(await p.evaluate(() => [...document.querySelectorAll(".resumo-previa")].some((x) => /\\frac|data-tex/.test(x.textContent)))));
  await p.locator('[data-action="res-visao"][data-v="caderno"]').first().click(); await p.waitForTimeout(300);

  // ---- 10. impressão: .katex em #print-area ANTES de window.print
  await abrir(p, "Fórmulas coladas");
  await p.locator('[data-action="cad-pdf"]').first().click();
  await p.waitForFunction(() => window.__impressoes >= 1, null, { timeout: 15000 }).catch(() => {});
  const imp = await p.evaluate(() => ({ n: window.__impressoes || 0, k: window.__katexNaImpressao || 0 }));
  ok(`[${t}] 10 impressão desenhada antes de imprimir`, imp.n === 1 && imp.k >= 8, JSON.stringify(imp));
  await p.evaluate(() => window.dispatchEvent(new Event("afterprint")));

  // ---- 18. acessibilidade: uma representação (MathML), sem o fallback duplicado
  const a11y = await p.evaluate(() => {
    const m = document.querySelector('[data-cad-editor] .rt-math[data-tex="M = C(1 + i)^{2t}"]');
    return { mathml: !!m.querySelector(".katex-mathml math"), htmlOculto: m.querySelector(".katex-html")?.getAttribute("aria-hidden"), fallbackFora: !m.querySelector("sup") };
  });
  const snap = await p.locator('[data-cad-editor] .rt-math[data-tex="M = C(1 + i)^{2t}"]').ariaSnapshot().catch((e) => "ERRO " + e.message);
  const nMath = (snap.match(/\bmath\b/g) || []).length;
  ok(`[${t}] 18 só o MathML na árvore de acessibilidade`, a11y.mathml && a11y.htmlOculto === "true" && a11y.fallbackFora && nMath === 1 && !/C\(1 \+ i\)2t/.test(snap), JSON.stringify(a11y) + " · " + snap.replace(/\s+/g, " ").slice(0, 160));

  // ---- 12. desempenho: 50 fórmulas
  const t50 = await p.evaluate(async () => {
    const st = window.app.store;
    const c = st.get().cadernos.find((x) => x.nome === "Matemática (sintético)");
    const html = Array.from({ length: 50 }, (_, i) => `<p>Item ${i}: <span class="rt-math" data-tex="x_{${i}} = \\frac{${i}}{${i + 1}} + \\sqrt{${i}}">x</span></p>`).join("");
    st.addResumo({ titulo: "Cinquenta fórmulas", cadernoId: c.id, conteudoHTML: html });
    return true;
  });
  await irCaderno(p);
  for (let i = 0; i < 4; i++) { const f = p.locator('.cad-seta[aria-expanded="false"]'); if (!(await f.count())) break; await f.first().click(); await p.waitForTimeout(100); }
  const no50 = p.locator(".cad-no-pag", { hasText: "Cinquenta fórmulas" }).first();
  await no50.waitFor({ state: "visible" });
  await p.evaluate(() => document.querySelectorAll(".toast").forEach((x) => x.remove()));
  await p.evaluate(() => { window.__lt = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push(Math.round(e.duration)))).observe({ type: "longtask" }); });
  const ini = Date.now();
  await no50.click({ trial: true });
  const msTrial = Date.now() - ini;
  await no50.click();
  const msClique = Date.now() - ini;
  const marcas = await p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); return { titulo: document.querySelector(".cad-pag-titulo, [data-cad-titulo]")?.value || document.querySelector(".cad-pag-titulo, [data-cad-titulo]")?.textContent, rtmath: ed ? ed.querySelectorAll(".rt-math").length : -1, katex: ed ? ed.querySelectorAll(".katex").length : -1 }; });
  await p.waitForFunction(() => document.querySelectorAll("[data-cad-editor] .katex").length >= 50, null, { timeout: 15000, polling: 16 }).catch(() => {});
  const ms = Date.now() - ini;
  // O critério mede o desenho (hidratação) das 50 fórmulas, com o KaTeX já carregado; o tempo do
  // clique até a página pronta (troca de tela incluída) é registrado à parte, como referência.
  const hid = await p.evaluate(async () => {
    const { hidratarMat } = await import("/src/matematica.js");
    const caixa = document.createElement("div");
    caixa.innerHTML = Array.from({ length: 50 }, (_, i) => `<p><span class="rt-math" data-tex="y_{${i}} = \\frac{${i}+a}{${i}+b} - \\sqrt{${i}c}">y</span></p>`).join("");
    document.body.appendChild(caixa);
    const t0 = performance.now();
    await hidratarMat(caixa);
    const dt = performance.now() - t0;
    const n = caixa.querySelectorAll(".katex").length;
    caixa.remove();
    return { dt: Math.round(dt), n };
  });
  ok(`[${t}] 12 50 fórmulas: hidratação e clique até a página pronta < 500 ms (referência headless)`, t50 && hid.n === 50 && hid.dt < 500 && ms < 500, `${hid.dt} ms; clique até a página pronta: ${ms} ms (clique ${msClique} ms, só a espera do Playwright ${msTrial} ms, tarefas longas ${JSON.stringify(await p.evaluate(() => window.__lt))}; logo após: ${JSON.stringify(marcas)})`);

  await ctx.close();
}

// ---- 19. KaTeX indisponível: fica o fallback legível
async function rodadaSemKatex() {
  const { ctx, p } = await sessao("e2e3-semk-", {}, { falharKatex: true });
  await p.evaluate(() => { window.__MAT_FALHAR_CARGA = true; });
  const ids = await semear(p);
  await p.evaluate((id) => window.app.store.editarResumo(id, { conteudoHTML: '<p>Juros: <span class="rt-math" data-tex="M = C(1 + i)^t">M = C(1 + i)<sup>t</sup></span></p>' }), ids.p);
  await abrir(p, "Fórmulas coladas");
  await p.waitForTimeout(1200);
  const r = await p.evaluate(() => { const m = document.querySelector("[data-cad-editor] .rt-math"); return { katex: !!m.querySelector(".katex"), texto: m.textContent, sup: !!m.querySelector("sup") }; });
  ok("19 KaTeX indisponível: fallback legível, sem erro", !r.katex && r.sup && r.texto === "M = C(1 + i)t" && !errosPag.length, JSON.stringify(r));
  await ctx.close();
}

// ---- 14/15. celular: painel com o campo focado e com o teclado simulado; fórmula larga rola no bloco
async function rodadaCelular(t) {
  const { ctx, p } = await sessao(`e2e3-cel-${t}-`, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const ids = await semear(p);
  await tema(p, t);
  const largo = "\\sum_{k=1}^{n} \\left( a_k + b_k + c_k + d_k + e_k + f_k + g_k + h_k + i_k + j_k + l_k + m_k \\right)^{2} = \\int_0^{\\infty} e^{-x^2}\\,dx";
  await p.evaluate(({ id, largo }) => window.app.store.editarResumo(id, { conteudoHTML: `<p>Larga:</p><div class="rt-math-block" data-tex="${largo}">x</div><p>Fim.</p>` }), { id: ids.p, largo });
  await abrir(p, "Fórmulas coladas");
  await esperarDesenho(p, 1);
  const larga = await p.evaluate(() => { const b = document.querySelector("[data-cad-editor] .rt-math-block"); const ed = document.querySelector("[data-cad-editor]"); return { sw: b.scrollWidth, cw: b.clientWidth, docSw: document.documentElement.scrollWidth, vw: innerWidth, edW: ed.getBoundingClientRect().width }; });
  ok(`[cel ${t}] 15 fórmula larga rola dentro do bloco, sem estourar a página`, larga.sw > larga.cw && larga.docSw <= larga.vw, JSON.stringify(larga));
  await p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); ed.focus(); const s = getSelection(), rg = document.createRange(); rg.selectNodeContents(ed.lastElementChild); rg.collapse(false); s.removeAllRanges(); s.addRange(rg); });
  const bt = p.locator('.rt-toolbar [data-rt="math"]').first();
  await bt.scrollIntoViewIfNeeded(); await bt.click();
  await p.waitForSelector(".rt-mat .rt-mat-tex");
  await p.locator(".rt-mat .rt-mat-tex").focus();
  const medir = () => p.evaluate(() => {
    const pn = document.querySelector(".rt-mat"), vvH = window.visualViewport ? window.visualViewport.height : innerHeight;
    const r = (s) => { const e = pn.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom) }; };
    const pr = pn.getBoundingClientRect();
    return { vvH, painel: { top: Math.round(pr.top), bottom: Math.round(pr.bottom), w: Math.round(pr.width), left: Math.round(pr.left), scrollH: pn.scrollHeight, clientH: pn.clientHeight }, campo: r(".rt-mat-tex"), previa: r(".rt-mat-previa"), inserir: r("[data-mat-inserir]") };
  });
  const m1 = await medir();
  const dentro = (m, x) => x && x.top >= 0 && x.bottom <= m.vvH;
  ok(`[cel ${t}] 14 painel cabe com o campo focado`, m1.painel.top >= 0 && m1.painel.bottom <= m1.vvH && m1.painel.left >= 0 && m1.painel.left + m1.painel.w <= 390, JSON.stringify(m1.painel));
  // teclado simulado: a área visível encolhe ~336 px
  await p.setViewportSize({ width: 390, height: 508 });
  await p.evaluate(() => window.dispatchEvent(new Event("resize")));
  await p.waitForTimeout(400);
  const m2 = await medir();
  const alcancavel = async (sel) => { await p.locator(`.rt-mat ${sel}`).scrollIntoViewIfNeeded(); const b = await p.locator(`.rt-mat ${sel}`).boundingBox(); return b && b.y >= 0 && b.y + b.height <= 508; };
  ok(`[cel ${t}] 14 teclado simulado: painel dentro da área visível`, m2.painel.top >= 0 && m2.painel.bottom <= 508, JSON.stringify(m2.painel));
  ok(`[cel ${t}] 14 teclado simulado: campo, prévia e Inserir alcançáveis`, (await alcancavel(".rt-mat-tex")) && (await alcancavel(".rt-mat-previa")) && (await alcancavel("[data-mat-inserir]")));
  await ctx.close();
}

for (const t of (process.env.SO_TEMA ? [process.env.SO_TEMA] : ["claro", "escuro"])) await rodadaTema(t);
if (!process.env.SO_TEMA) {
await rodadaSemKatex();
for (const t of ["claro", "escuro"]) await rodadaCelular(t);
}
ok("sem erros de página", errosPag.length === 0, errosPag.slice(0, 3).join(" | "));
console.log(`\n${certos} OK · ${falhas} FALHA`);
process.exit(falhas ? 1 : 0);

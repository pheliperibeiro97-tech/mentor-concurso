// Ponta a ponta (Frente 68, Etapa A: editor rico). node e2e-editor-68a.mjs <saida>
// Sem IA e sem rede externa (perfil isolado; só localhost). Dados sintéticos. Teclado e cliques reais.
//  A1  barra: seletores de 30 px no mouse (44 no celular), «Letra normal» inteira, barra em até 2 linhas em 1366.
//  A2  citação/Destaque com recuo: mantém o recuo do parágrafo; Tab/Shift+Tab mexem na margem; Ctrl+Z; impressão.
//  A3  tópicos: • ◦ ▪ – ▹ · por nível (nos dois formatos de sublista); A4 numerada 1 → a → i.
//  A4  R4e: texto importado (<br>) vira item só na linha do cursor (ou nas linhas selecionadas); classes e
//      alinhamento preservados; vale para tópicos e checklist; seleção em 2 parágrafos; Ctrl+Z volta ao original.
//  A5  checklist: Tab cria subnível checklist (6 níveis); caixa de 13 px; marcar no subnível; reabrir; imprimir;
//      no toque, alvo de 44 × 44 em volta da caixa, sem marcar ao tocar no texto.
//  A6  Destaque: cores só no contexto; classe aplicada e retirada; contraste ≥ 4,5:1 nos dois temas; reabrir;
//      imprimir; Ctrl+Z.
//  A7  tabela: botões só no contexto; inserir/excluir linha e coluna; cabeçalho preservado; células editáveis;
//      Ctrl+Z; a 390 px a barra não cobre a célula e a página não transborda.
//  C   páginas antigas (<ul><ul>, checklist com sublista comum) abrem e regravam sem perda.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

async function sessao(w, h, toque) {
  const ctx = await abrirPerfil("e68a-", { channel: CANAL, headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, ...(toque ? { hasTouch: true, isMobile: true } : {}) });
  const rede = [];
  await ctx.route("**/*", (r) => { const u = r.request().url(); if (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) return r.continue(); rede.push(u); return r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  const id = await p.evaluate(async () => {
    const s = window.app.store;
    for (const r of [...s.get().resumos]) s.removerResumo(r.id);
    const c = s.addCaderno("Testes 68A", null);
    const r = s.addResumo({ titulo: "Página de testes", cadernoId: c.id, conteudoHTML: "<p>x</p>" });
    localStorage.setItem("mentor_caderno_abertos_v1", JSON.stringify([c.id])); localStorage.setItem("mentor_resumos_visao", "caderno");
    await s.gravarAgora(); return r.id;
  });
  await p.reload(); await p.waitForTimeout(2000);
  return { ctx, p, erros, rede, id };
}
const ir = async (p, rota) => { await p.evaluate((r) => { window.app.navigate("hoje"); window.app.navigate(r); }, rota); await p.waitForTimeout(600); };
async function abrir(p, id, html) {
  await ir(p, "hoje");
  if (html != null) await p.evaluate(([rid, h]) => { window.app.store.get().resumos.find((x) => x.id === rid).conteudoHTML = h; }, [id, html]);
  await ir(p, "resumos");
  const aba = p.locator('[data-action="res-visao"][data-v="caderno"]');
  if (!(await p.locator(".cad-app").count()) && (await aba.count())) { await aba.first().click(); await p.waitForTimeout(300); }
  await p.waitForSelector(".cad-app");
  await p.evaluate((rid) => document.querySelector(`.cad-no-pag[data-id="${rid}"]`).click(), id);
  await p.waitForSelector("[data-cad-editor]"); await p.waitForTimeout(350);
}
const html = (p) => p.evaluate(() => document.querySelector("[data-cad-editor]").innerHTML);
const gravado = (p, id) => p.evaluate(async (rid) => { document.querySelector("[data-cad-editor]")?.blur(); await new Promise((r) => setTimeout(r, 900)); return window.app.store.get().resumos.find((x) => x.id === rid).conteudoHTML; }, id);
const cursor = (p, sel, onde = "fim") => p.evaluate(([s, o]) => { const ed = document.querySelector("[data-cad-editor]"); ed.focus(); const el = ed.querySelector(s); const r = document.createRange(); r.selectNodeContents(el); r.collapse(o !== "fim"); const g = getSelection(); g.removeAllRanges(); g.addRange(r); }, [sel, onde]);
const botao = async (p, cmd) => { await p.locator(`.cad-app .rt-toolbar [data-rt="${cmd}"]`).first().click(); await p.waitForTimeout(200); };
const blocos = (p) => p.evaluate(() => [...document.querySelector("[data-cad-editor]").children].map((b) => `${b.tagName}${b.className ? "." + b.className.trim().replace(/ +/g, ".") : ""}|${b.tagName === "OL" || b.tagName === "UL" ? [...b.children].map((li) => `[${li.className}]${li.textContent}`).join(" / ") : b.innerHTML}`));
const tipos = (p) => p.evaluate(() => [...document.querySelectorAll("[data-cad-editor] li")].map((li) => getComputedStyle(li.parentElement).listStyleType));

// ===================== 1366 (mouse) =====================
{
  const { ctx, p, erros, rede, id } = await sessao(1366, 860, false);
  // ---- A1
  await abrir(p, id, "<p>Texto.</p>");
  const a1 = await p.evaluate(() => {
    const bar = document.querySelector(".cad-app .rt-toolbar"); const s = bar.querySelector("[data-rt-bloco]"), t = bar.querySelector("[data-rt-tam]");
    // linhas da barra: centros verticais dos itens visíveis, agrupados com tolerância de 12 px
    const cs = [...bar.children].filter((x) => x.offsetParent && !x.hidden).map((x) => { const r = x.getBoundingClientRect(); return r.top + r.height / 2; }).sort((a, b) => a - b);
    const tops = { size: cs.reduce((n, c, i) => n + (i === 0 || c - cs[i - 1] > 12 ? 1 : 0), 0) };
    return { hs: s.getBoundingClientRect().height, ht: t.getBoundingClientRect().height, cortado: t.scrollWidth > t.clientWidth + 1, linhas: tops.size, alt: Math.round(bar.getBoundingClientRect().height) };
  });
  ok("A1 seletores com 30 px no mouse", a1.hs === 30 && a1.ht === 30, JSON.stringify(a1));
  ok("A1 «Letra normal» inteira", !a1.cortado);
  ok("A1 barra em até 2 linhas em 1366", a1.linhas <= 2 && a1.alt <= 86, `linhas=${a1.linhas} alt=${a1.alt}`);
  ok("A1 grupos de contexto escondidos fora de destaque/tabela", await p.evaluate(() => [...document.querySelectorAll(".cad-app [data-rt-ctx]")].every((g) => g.hidden && !g.offsetParent)));
  // ---- A2
  await abrir(p, id, '<p class="rt-ind-2">Parágrafo com recuo.</p><p>Outro.</p>');
  const ml = () => p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"), b = ed.firstElementChild; return { tag: b.tagName, x: Math.round(b.getBoundingClientRect().left - ed.getBoundingClientRect().left) }; });
  await cursor(p, "p"); const x0 = await ml();
  await p.selectOption(".cad-app [data-rt-bloco]", "quote"); await p.waitForTimeout(250); const x1 = await ml();
  ok("A2 citação mantém o recuo do parágrafo", x1.tag === "BLOCKQUOTE" && Math.abs(x1.x - x0.x) <= 1 && x0.x > 60, `${x0.x} → ${x1.x}`);
  await cursor(p, "blockquote"); await p.keyboard.press("Tab"); await p.waitForTimeout(150); const x2 = await ml();
  await p.keyboard.press("Shift+Tab"); await p.keyboard.press("Shift+Tab"); await p.waitForTimeout(150); const x3 = await ml();
  await p.keyboard.press("Shift+Tab"); await p.keyboard.press("Shift+Tab"); await p.waitForTimeout(150); const x4 = await ml();
  ok("A2 Tab e Shift+Tab mexem no recuo da citação", x2.x > x1.x + 25 && x3.x < x1.x - 25 && x3.x > 0 && x4.x === 0, `${x1.x} → Tab ${x2.x} → 2×Shift ${x3.x} → 0: ${x4.x}`);
  await p.keyboard.press("Tab"); await p.keyboard.press("Tab"); await p.waitForTimeout(150); const x5 = await ml();
  ok("A2 ir e voltar com Tab devolve à posição", x5.x === x1.x, `${x5.x} = ${x1.x}`);
  await p.keyboard.press("Tab"); await p.waitForTimeout(150); await p.keyboard.press("Control+z"); await p.waitForTimeout(250);
  ok("A2 Ctrl+Z desfaz o recuo", (await ml()).x === x1.x);
  await abrir(p, id, '<blockquote class="rt-callout rt-ind-1"><p>Destaque recuado.</p></blockquote><blockquote class="rt-ind-2"><p>Citação 2.</p></blockquote>');
  const a2c = await p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); const x = (b) => Math.round(b.getBoundingClientRect().left - ed.getBoundingClientRect().left); return [...ed.children].map(x); });
  ok("A2 Destaque também aceita recuo", a2c[0] > 25 && a2c[1] > a2c[0] + 25, JSON.stringify(a2c));
  // ---- A3/A4/A5: 6 níveis pelo teclado
  const esperado = { ul: ["disc", "circle", "square", '"– "', '"▹ "', '"· "'], ol: ["decimal", "lower-alpha", "lower-roman", "decimal", "lower-alpha", "lower-roman"] };
  for (const cmd of ["ul", "ol", "check"]) {
    await abrir(p, id, "<p><br></p>"); await cursor(p, "p"); await botao(p, cmd);
    for (let n = 1; n <= 6; n++) { await p.keyboard.type(`Nível ${n}`); if (n < 6) { await p.keyboard.press("Enter"); await p.keyboard.press("Tab"); await p.waitForTimeout(80); } }
    await p.waitForTimeout(200);
    const tp = await tipos(p);
    if (cmd !== "check") ok(`A${cmd === "ul" ? 3 : 4} ${cmd === "ul" ? "tópicos" : "numerada"}: 6 níveis com o marcador certo`, JSON.stringify(tp) === JSON.stringify(esperado[cmd]), tp.join(", "));
    else {
      const ck = await p.evaluate(() => [...document.querySelectorAll("[data-cad-editor] li")].map((li) => ({ check: li.parentElement.classList.contains("rt-check"), w: getComputedStyle(li, "::before").width })));
      ok("A5 checklist: os 6 níveis são checklist", ck.length === 6 && ck.every((c) => c.check && c.w === "13px"), JSON.stringify(ck.map((c) => c.check + "/" + c.w)));
      // marcar a caixa do nível 4 com o mouse
      const alvo = await p.evaluate(() => { const li = document.querySelectorAll("[data-cad-editor] li")[3]; const r = li.getBoundingClientRect(); return { x: r.left + 8, y: r.top + 9 }; });
      await p.mouse.click(alvo.x, alvo.y); await p.waitForTimeout(200);
      const okN4 = await p.evaluate(() => [...document.querySelectorAll("[data-cad-editor] li")].map((li) => li.classList.contains("rt-ok")));
      ok("A5 marcar a caixa no 4º nível (só ele)", JSON.stringify(okN4) === JSON.stringify([false, false, false, true, false, false]), JSON.stringify(okN4));
      const txt = await p.evaluate(() => { const li = document.querySelectorAll("[data-cad-editor] li")[1]; const r = li.getBoundingClientRect(); return { x: r.left + 60, y: r.top + 9 }; });
      await p.mouse.click(txt.x, txt.y); await p.waitForTimeout(150);
      ok("A5 clicar no texto não marca", !(await p.evaluate(() => document.querySelectorAll("[data-cad-editor] li")[1].classList.contains("rt-ok"))));
      await p.keyboard.press("End"); await p.keyboard.press("Enter"); await p.keyboard.press("Shift+Tab"); await p.keyboard.type("Voltou");
      await p.waitForTimeout(150);
      ok("A5 Shift+Tab volta um nível no checklist", await p.evaluate(() => { const li = [...document.querySelectorAll("[data-cad-editor] li")].find((x) => x.textContent.startsWith("Voltou")); let n = 0; for (let x = li.parentElement; x && !x.matches("[data-cad-editor]"); x = x.parentElement) if (/^(UL|OL)$/.test(x.tagName)) n++; return n === 1 && li.parentElement.classList.contains("rt-check"); }));
      const g = await gravado(p, id);
      await abrir(p, id);
      const reab = await p.evaluate(() => ({ checks: document.querySelectorAll("[data-cad-editor] ul.rt-check").length, ok: document.querySelectorAll("[data-cad-editor] li.rt-ok").length }));
      ok("A5 subníveis e caixa marcada sobrevivem a salvar e reabrir", /rt-check/.test(g) && reab.checks >= 6 && reab.ok === 1, JSON.stringify(reab));
      fs.writeFileSync(path.join(OUT, "68a-checklist.html"), g);
    }
  }
  // ---- A4 R4e e variações
  const PAG_BR = '<p class="rt-al-just rt-ind-1">Primeira linha.<br>Segunda linha.<br>Terceira linha.<br>Quarta linha.</p><p>Parágrafo seguinte.</p>';
  for (const cmd of ["ol", "ul", "check"]) {
    await abrir(p, id, PAG_BR);
    const orig = await html(p);
    await p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); ed.focus(); const t = ed.querySelector("p").childNodes[2]; const r = document.createRange(); r.setStart(t, 4); r.collapse(true); const g = getSelection(); g.removeAllRanges(); g.addRange(r); });
    await botao(p, cmd);
    const b = await blocos(p); const tag = cmd === "ol" ? "OL" : cmd === "ul" ? "UL" : "UL.rt-check";
    ok(`A4 R4e (${cmd}): só a linha do cursor vira item; o resto fica parágrafo com as classes`, b.length === 4 && b[0] === "P.rt-al-just.rt-ind-1|Primeira linha." && b[1] === `${tag}|[rt-al-just]Segunda linha.` && b[2] === "P.rt-al-just.rt-ind-1|Terceira linha.<br>Quarta linha." && b[3] === "P|Parágrafo seguinte.", JSON.stringify(b));
    await p.keyboard.press("Control+z"); await p.waitForTimeout(250);
    ok(`A4 R4e (${cmd}): Ctrl+Z volta ao original`, (await html(p)) === orig);
  }
  await abrir(p, id, PAG_BR);
  await p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); ed.focus(); const ns = ed.querySelector("p").childNodes; const r = document.createRange(); r.setStart(ns[2], 2); r.setEnd(ns[4], 3); const g = getSelection(); g.removeAllRanges(); g.addRange(r); });
  await botao(p, "ol");
  let b = await blocos(p);
  ok("A4 R4e: seleção da 2ª à 3ª linha vira 2 itens", b.length === 4 && b[1] === "OL|[rt-al-just]Segunda linha. / [rt-al-just]Terceira linha." && b[2] === "P.rt-al-just.rt-ind-1|Quarta linha.", JSON.stringify(b));
  await abrir(p, id, '<p class="rt-al-centro">Um.</p><p>Dois.</p><p>Três.</p>');
  await p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); ed.focus(); const r = document.createRange(); r.setStart(ed.children[0].firstChild, 1); r.setEnd(ed.children[1].firstChild, 2); const g = getSelection(); g.removeAllRanges(); g.addRange(r); });
  await botao(p, "ol");
  b = await blocos(p);
  ok("A4 seleção em 2 parágrafos vira 2 itens; o 3º intacto", b.length === 2 && b[0] === "OL|[rt-al-centro]Um. / []Dois." && b[1] === "P|Três.", JSON.stringify(b));
  await abrir(p, id, '<p class="rt-al-just">Um parágrafo só.</p><p>Outro.</p>');
  await cursor(p, "p"); await botao(p, "ol");
  b = await blocos(p);
  ok("A4 R4b: parágrafo de uma linha vira item com o alinhamento; vizinho intacto", b[0] === "OL|[rt-al-just]Um parágrafo só." && b[1] === "P|Outro.", JSON.stringify(b));
  // ---- A3/A4 nos formatos gravados (sublista no item e direto na lista)
  await abrir(p, id, "<ul><li>1<ul><li>2<ul><li>3<ul><li>4<ul><li>5<ul><li>6<ul><li>7</li></ul></li></ul></li></ul></li></ul></li></ul></li></ul></li></ul><ol><li>1</li><ol><li>2</li><ol><li>3</li><ol><li>4</li></ol></ol></ol></ol>");
  const tg = await tipos(p);
  ok("A3/A4 páginas gravadas: tópicos (li>ul) e numerada (ol>ol) com o marcador por nível", JSON.stringify(tg) === JSON.stringify(["disc", "circle", "square", '"– "', '"▹ "', '"· "', "disc", "decimal", "lower-alpha", "lower-roman", "decimal"]), tg.join(", "));
  // ---- C: página antiga com checklist + sublista comum e <ul><ul>
  const ANTIGA = '<ul class="rt-check"><li class="rt-ok">feito</li><ul><li>sub antiga</li></ul></ul><ul><li>a</li><ul><li>b</li></ul></ul>';
  await abrir(p, id, ANTIGA);
  const gA = await gravado(p, id);
  ok("C página antiga abre e regrava sem perda", gA.replace(/\s/g, "") === ANTIGA.replace(/\s/g, ""), gA.slice(0, 160));
  // ---- A6 Destaque
  await abrir(p, id, "<p>Atenção.</p><p>Fora.</p>");
  await cursor(p, "p"); await botao(p, "callout");
  ok("A6 cores aparecem no Destaque", await p.evaluate(() => !document.querySelector('.cad-app [data-rt-ctx="destaque"]').hidden));
  const fundo = () => p.evaluate(() => getComputedStyle(document.querySelector("[data-cad-editor] blockquote")).backgroundColor);
  const f0 = await fundo();
  await botao(p, "destaque-cor"); // a 1ª amostra é o verde (padrão)
  await p.locator('.cad-app [data-rt="destaque-cor"][data-val="azul"]').click(); await p.waitForTimeout(200);
  const c1 = await p.evaluate(() => ({ cls: document.querySelector("[data-cad-editor] blockquote").className, prs: document.querySelector('.cad-app [data-val="azul"][data-rt="destaque-cor"]').getAttribute("aria-pressed") }));
  ok("A6 azul aplicado e marcado na barra", c1.cls === "rt-callout rt-callout-azul" && c1.prs === "true" && (await fundo()) !== f0, JSON.stringify(c1));
  await p.keyboard.press("Control+z"); await p.waitForTimeout(250);
  ok("A6 Ctrl+Z desfaz a cor", (await p.evaluate(() => document.querySelector("[data-cad-editor] blockquote").className)) === "rt-callout");
  await cursor(p, "p:last-child"); await p.waitForTimeout(50); await p.keyboard.press("ArrowLeft"); await p.waitForTimeout(200);
  ok("A6 cores somem fora do Destaque", await p.evaluate(() => document.querySelector('.cad-app [data-rt-ctx="destaque"]').hidden));
  const CORES = ["verde", "azul", "amarelo", "laranja", "vermelho", "roxo", "cinza"];
  await abrir(p, id, CORES.map((c) => `<blockquote class="rt-callout${c === "verde" ? "" : " rt-callout-" + c}"><p>Destaque ${c}: texto de exemplo.</p></blockquote>`).join(""));
  for (const tema of ["claro", "escuro"]) {
    await p.evaluate((t) => window.app.store.setConfig({ tema: t }), tema); await p.waitForTimeout(300);
    // o p é transparente: mede o texto do p contra o fundo do blockquote (cor já calculada pelo navegador)
    const reais = await p.evaluate(() => [...document.querySelectorAll("[data-cad-editor] blockquote")].map((q) => { const cv = document.createElement("canvas").getContext("2d"); const rgb = (c) => { if (/^color\(srgb/.test(c)) return c.match(/[\d.]+/g).slice(0, 3).map((v) => Number(v) * 255); return c.match(/[\d.]+/g).slice(0, 3).map(Number); }; const lum = (c) => { const [r, g, b] = rgb(c).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }; const a = lum(getComputedStyle(q.querySelector("p")).color), b = lum(getComputedStyle(q).backgroundColor); return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100; }));
    ok(`A6 contraste ≥ 4,5:1 nas 7 cores (${tema})`, reais.every((x) => x >= 4.5), reais.join(" "));
    const fundos = await p.evaluate(() => new Set([...document.querySelectorAll("[data-cad-editor] blockquote")].map((q) => getComputedStyle(q).backgroundColor)).size);
    ok(`A6 7 fundos diferentes (${tema})`, fundos === 7, String(fundos));
  }
  await p.evaluate(() => window.app.store.setConfig({ tema: "claro" }));
  const gC = await gravado(p, id);
  ok("A6 cores sobrevivem a salvar", CORES.slice(1).every((c) => gC.includes("rt-callout-" + c)));
  // ---- A7 tabela
  await abrir(p, id, "<p><br></p>"); await cursor(p, "p"); await botao(p, "table");
  const tab = () => p.evaluate(() => { const t = document.querySelector("[data-cad-editor] table"); return t ? [...t.rows].map((r) => [...r.cells].map((c) => c.tagName + ":" + c.textContent).join(",")) : null; });
  await p.locator("[data-cad-editor] th").first().click(); await p.waitForTimeout(150);
  ok("A7 botões de tabela aparecem na célula", await p.evaluate(() => !document.querySelector('.cad-app [data-rt-ctx="tabela"]').hidden));
  await botao(p, "tab-col-dir");
  await p.keyboard.type("C1b");
  let t1 = await tab();
  ok("A7 coluna à direita no cabeçalho: th, editável, 3 colunas", t1[0] === "TH:Coluna 1,TH:C1b,TH:Coluna 2" && t1[1].split(",").length === 3 && t1[1].startsWith("TD"), JSON.stringify(t1));
  await p.locator("[data-cad-editor] td").first().click(); await botao(p, "tab-linha-acima"); await p.keyboard.type("L-acima");
  await botao(p, "tab-linha-abaixo"); await p.keyboard.type("L-abaixo");
  t1 = await tab();
  ok("A7 linha acima e abaixo (de dados)", t1.length === 5 && t1[1].startsWith("TD:L-acima") && t1[2].startsWith("TD:L-abaixo"), JSON.stringify(t1));
  await botao(p, "tab-col-esq"); await p.keyboard.type("E");
  t1 = await tab();
  ok("A7 coluna à esquerda", t1.every((r) => r.split(",").length === 4) && t1[2].startsWith("TD:E,TD:L-abaixo"), JSON.stringify(t1));
  await botao(p, "tab-excl-col"); await botao(p, "tab-excl-linha");
  t1 = await tab();
  ok("A7 excluir coluna e linha", t1.length === 4 && t1.every((r) => r.split(",").length === 3) && !t1.some((r) => r.includes("L-abaixo")), JSON.stringify(t1));
  await p.keyboard.press("Control+z"); await p.waitForTimeout(250);
  ok("A7 Ctrl+Z desfaz a exclusão da linha", (await tab()).some((r) => r.includes("L-abaixo")));
  await botao(p, "tab-excl-tabela");
  ok("A7 excluir a tabela", (await tab()) === null && (await p.evaluate(() => document.querySelector('.cad-app [data-rt-ctx="tabela"]').hidden)));
  await p.keyboard.press("Control+z"); await p.waitForTimeout(250);
  ok("A7 Ctrl+Z devolve a tabela", (await tab()) !== null);
  // Tab na última célula continua criando linha; a dica do botão conta isso
  await p.locator("[data-cad-editor] td").last().click(); const nL = (await tab()).length; await p.keyboard.press("Tab"); await p.waitForTimeout(150);
  ok("A7 Tab na última célula cria linha (e a dica diz isso)", (await tab()).length === nL + 1 && /Tab na última célula/.test(await p.getAttribute('.cad-app [data-rt="table"]', "data-tip")));
  // ---- A5: a tarefa marcada não risca as subtarefas (li > ul dentro do item)
  await abrir(p, id, '<ul class="rt-check"><li class="rt-ok">Tarefa feita<ul class="rt-check"><li>Subtarefa pendente</li></ul></li></ul>');
  const risco = await p.evaluate(() => { const sub = document.querySelector("[data-cad-editor] li.rt-ok > ul"); const li = sub.querySelector("li"); return { display: getComputedStyle(sub).display, cor: getComputedStyle(li).color, corTexto: getComputedStyle(document.querySelector("[data-cad-editor]")).color }; });
  ok("A5 tarefa marcada não risca nem apaga a subtarefa", risco.display === "inline-block" && risco.cor === risco.corTexto, JSON.stringify(risco));
  // ---- Impressão (A2, A3, A4, A5, A6, A7)
  await abrir(p, id, '<blockquote class="rt-ind-2"><p>Citação recuada.</p></blockquote><blockquote class="rt-callout rt-callout-roxo"><p>Destaque roxo.</p></blockquote>' +
    '<ul><li>t1<ul><li>t2<ul><li>t3<ul><li>t4</li></ul></li></ul></li></ul></li></ul><ol><li>n1<ol><li>n2<ol><li>n3</li></ol></li></ol></li></ol>' +
    '<ul class="rt-check"><li class="rt-ok">feito</li><li>a fazer<ul class="rt-check"><li class="rt-ok">sub feito</li></ul></li></ul><table class="rt-tabela"><tbody><tr><th>A</th><th>B</th><th>C</th></tr><tr><td>1</td><td>2</td><td>3</td></tr></tbody></table>');
  await p.evaluate(() => { window.print = () => {}; });
  await p.locator('.cad-app [data-action="cad-pdf"]:visible').first().click(); await p.waitForTimeout(600);
  await p.emulateMedia({ media: "print" });
  const im = await p.evaluate(() => { const a = document.getElementById("print-area"); if (!a) return null; const q = a.querySelector("blockquote.rt-ind-2"), cl = a.querySelector("blockquote.rt-callout-roxo"); return { recuo: getComputedStyle(q).marginLeft, roxo: getComputedStyle(cl).backgroundColor, tipos: [...a.querySelectorAll("li")].map((li) => getComputedStyle(li.parentElement).listStyleType).filter((x) => x !== "none"), caixas: [...a.querySelectorAll("ul.rt-check > li")].map((li) => getComputedStyle(li, "::before").width + (li.classList.contains("rt-ok") ? "✓" : "")), colunas: a.querySelector("table").rows[0].cells.length }; });
  const subOk = await p.evaluate(() => { const a = document.getElementById("print-area"); const sub = a && a.querySelector("ul.rt-check > li:not(.rt-ok) > ul.rt-check"); const sub2 = document.querySelector("[data-cad-editor] ul.rt-check > li > ul.rt-check"); return { pai: sub && sub.parentElement.className, d: sub2 && getComputedStyle(sub2).display }; });
  ok("A5 subtarefas dentro de tarefa NÃO marcada seguem em bloco normal", subOk.d === "block", JSON.stringify(subOk));
  ok("Impressão: recuo da citação, cor do destaque, marcadores, caixas e tabela", im && parseFloat(im.recuo) > 50 && !/rgba?\(0, 0, 0, 0\)/.test(im.roxo) && JSON.stringify(im.tipos) === JSON.stringify(["disc", "circle", "square", '"– "', "decimal", "lower-alpha", "lower-roman"]) && JSON.stringify(im.caixas) === JSON.stringify(["13px✓", "13px", "13px✓"]) && im.colunas === 3, JSON.stringify(im));
  await p.pdf({ path: path.join(OUT, "68a-impressao.pdf"), printBackground: true }).catch((e) => ok("PDF gerado", false, e.message));
  ok("PDF gerado", fs.existsSync(path.join(OUT, "68a-impressao.pdf")) && fs.statSync(path.join(OUT, "68a-impressao.pdf")).size > 5000);
  await p.emulateMedia({ media: "screen" });
  ok("1366: sem erro de página e sem rede externa", !erros.length && !rede.length, JSON.stringify(erros).slice(0, 200));
  await ctx.close();
}
// ===================== 390 (toque) =====================
{
  const { ctx, p, erros, rede, id } = await sessao(390, 844, true);
  await abrir(p, id, "<p>Texto.</p>");
  const a1 = await p.evaluate(() => { const bar = document.querySelector(".cad-app .rt-toolbar"); return { sel: [...bar.querySelectorAll("select")].map((s) => s.getBoundingClientRect().height), btn: Math.min(...[...bar.querySelectorAll(".rt-btn")].filter((b) => b.offsetParent).map((b) => Math.min(b.getBoundingClientRect().height, b.getBoundingClientRect().width))) }; });
  ok("A1 390: seletores e botões com 44 px", a1.sel.every((h) => h >= 44) && a1.btn >= 44, JSON.stringify(a1));
  for (const tema of ["claro", "escuro"]) {
    await p.evaluate((t) => window.app.store.setConfig({ tema: t }), tema); await p.waitForTimeout(250);
    // Destaque: grupo visível e sem transbordar a página
    await abrir(p, id, '<blockquote class="rt-callout"><p>Destaque no celular.</p></blockquote><p>Fora.</p>');
    await cursor(p, "blockquote p"); await p.waitForTimeout(250);
    await p.evaluate(() => document.querySelector("[data-cad-editor]").dispatchEvent(new KeyboardEvent("keyup", { bubbles: true }))); await p.waitForTimeout(250);
    const d = await p.evaluate(() => { const g = document.querySelector('.cad-app [data-rt-ctx="destaque"]'); const bar = g.closest(".rt-toolbar").getBoundingClientRect(); const r = g.getBoundingClientRect(); return { vis: !g.hidden, dentro: r.left >= bar.left - 1 && r.right <= bar.right + 1, transborda: document.documentElement.scrollWidth > innerWidth }; });
    ok(`A6 390 ${tema}: cores visíveis dentro da barra, sem transbordar`, d.vis && d.dentro && !d.transborda, JSON.stringify(d));
    await p.locator('.cad-app [data-rt="destaque-cor"][data-val="laranja"]').tap(); await p.waitForTimeout(200);
    ok(`A6 390 ${tema}: toque aplica a cor`, (await p.evaluate(() => document.querySelector("[data-cad-editor] blockquote").className)).includes("rt-callout-laranja"));
    // Tabela: barra não cobre a célula
    await abrir(p, id, '<table class="rt-tabela"><tbody><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></tbody></table><p>Depois.</p>');
    await p.locator("[data-cad-editor] td").first().tap(); await p.waitForTimeout(300);
    const t = await p.evaluate(() => { const g = document.querySelector('.cad-app [data-rt-ctx="tabela"]'); const bar = g.closest(".rt-toolbar").getBoundingClientRect(); const s = getSelection(); const cel = s.anchorNode && (s.anchorNode.nodeType === 3 ? s.anchorNode.parentElement : s.anchorNode).closest("td, th"); const c = cel.getBoundingClientRect(); const cobre = !(bar.bottom <= c.top || bar.top >= c.bottom); return { vis: !g.hidden, cobre, transborda: document.documentElement.scrollWidth > innerWidth }; });
    ok(`A7 390 ${tema}: botões de tabela visíveis, sem cobrir a célula, sem transbordar`, t.vis && !t.cobre && !t.transborda, JSON.stringify(t));
    await p.locator('.cad-app [data-rt="tab-col-dir"]').tap(); await p.waitForTimeout(200);
    ok(`A7 390 ${tema}: toque insere coluna`, (await p.evaluate(() => document.querySelector("[data-cad-editor] table").rows[0].cells.length)) === 3);
    // Checklist: alvo de 44 × 44 no toque; toque no texto não marca
    await abrir(p, id, '<ul class="rt-check"><li>Primeira tarefa</li><li>Segunda tarefa</li><li>Terceira tarefa</li></ul>');
    const pos = await p.evaluate(() => [...document.querySelectorAll("[data-cad-editor] li")].map((li) => { const r = li.getBoundingClientRect(); const b = getComputedStyle(li, "::before"); return { cx: r.left + 2 + 6.5, cy: r.top + parseFloat(b.top) + 6.5, w: b.width, texto: r.left + parseFloat(getComputedStyle(li).paddingLeft) + 20 }; }));
    await p.touchscreen.tap(pos[1].cx + 15, pos[1].cy + 4); await p.waitForTimeout(250);
    const m1 = await p.evaluate(() => [...document.querySelectorAll("[data-cad-editor] li")].map((li) => li.classList.contains("rt-ok")));
    await p.touchscreen.tap(pos[2].texto, pos[2].cy); await p.waitForTimeout(250);
    const m2 = await p.evaluate(() => [...document.querySelectorAll("[data-cad-editor] li")].map((li) => li.classList.contains("rt-ok")));
    ok(`A5 390 ${tema}: toque a 15 px da caixa marca só aquele item; toque no texto não marca`, pos[0].w === "13px" && JSON.stringify(m1) === "[false,true,false]" && JSON.stringify(m2) === "[false,true,false]", JSON.stringify({ m1, m2 }));
  }
  ok("390: sem erro de página e sem rede externa", !erros.length && !rede.length, JSON.stringify(erros).slice(0, 200));
  await ctx.close();
}
const falhas = res.filter((l) => l.startsWith("FALHA")).length;
fs.writeFileSync(path.join(OUT, "e2e-editor-68a.txt"), res.join("\n") + "\n");
console.log(`\n${res.length - falhas} OK, ${falhas} FALHA`);
process.exitCode = falhas ? 1 : 0;

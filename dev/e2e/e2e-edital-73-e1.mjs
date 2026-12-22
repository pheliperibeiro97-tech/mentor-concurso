// Frente 73, etapa E1 (Plano do cursinho com as peças comuns). node e2e-edital-73-e1.mjs <saida>
// Barra única sem link; prévia do tópico ao passar o mouse (D16); só «···» nos menus; cabeçalho e linha com a régua de 1 px (computador e celular);
// Expandir/Recolher tudo em duas etapas com mais de 40 aulas; a aula no «Ver por tópico» leva a ela;
// «Ordem do estudo» no ···; o ✓ único (role=checkbox) no Hoje, no Planejamento e no cursinho;
// Alt+↑ no ✓ do Planejamento redesenha na hora (o ✓ virou botão e o detector de rolagem o atrasava);
// o cursinho grande desenha em menos de 150 ms no celular; sem travessão em texto; sem erro de página.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
import { montarPequeno, montarGrande } from "./editais-73.mjs";
import { medirRegua, TOLERANCIA_PX } from "./regua.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-73e1"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const PECAS = [".ed-cab", ".ed-cab-tog", ".ed-linha", ".ed-barra-73", ".ed-barra-esq", ".ed-barra-dir"];

async function sessao({ w = 1366, h = 900, edital = "p" } = {}) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("f73e1-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500);
  if (edital === "p") { await popular(p); await p.evaluate(montarPequeno); } else await p.evaluate(montarGrande);
  return { ctx, p, erros };
}
const ir = async (p, rota) => { await p.evaluate((r) => window.app.navigate(r), rota); await p.waitForTimeout(800); };
const clicar = async (p, sel) => { await p.locator(sel).first().click(); await p.waitForTimeout(500); };
const cursinho = async (p) => { await ir(p, "edital"); await clicar(p, '[data-action="modo-cursinho"]'); };
const rotuloTudo = (p) => p.locator('[data-action="cur-tudo"]').first().innerText().catch(() => "");
const abertos = (p, prefixo) => p.evaluate((px) => [...document.querySelectorAll(`section.ed-grupo[data-ed-grupo^="${px}"]`)].filter((g) => g.hasAttribute("data-aberta")).length, prefixo);
const total = (p, prefixo) => p.locator(`section.ed-grupo[data-ed-grupo^="${prefixo}"]`).count();

// ── Edital pequeno, computador ───────────────────────────────────────────────────────────────
{
  const { ctx, p, erros } = await sessao();
  await cursinho(p);
  ok("Barra única do cursinho", (await p.locator(".ed-barra-73").count()) === 1 && (await p.locator(".cur-ctrl").count()) === 0);
  const linksBarra = await p.evaluate(() => [...document.querySelectorAll(".ed-barra-73 a, .ed-barra-73 .lnk")].filter((e) => !e.closest(".ed-mais-pop, .doc-mais-pop, [role=menu]")).length);
  ok("Nenhum link dentro da barra", linksBarra === 0, String(linksBarra));
  const sums = await p.evaluate(() => [...document.querySelectorAll(".ed-mais-sum")].map((s) => ({ txt: s.textContent.trim(), aria: s.getAttribute("aria-label") || "", ico: !!s.querySelector("svg, .ico") })));
  ok("Menus só com «···» e com rótulo acessível", sums.length > 0 && sums.every((s) => !s.txt && s.aria && s.ico), JSON.stringify(sums.slice(0, 3)));

  // Expandir tudo (≤ 40 aulas): um clique abre tudo; o segundo recolhe tudo.
  if ((await rotuloTudo(p)) !== "Expandir tudo") await clicar(p, '[data-action="cur-tudo"]');
  ok("Rótulo inicial «Expandir tudo»", (await rotuloTudo(p)) === "Expandir tudo", await rotuloTudo(p));
  await clicar(p, '[data-action="cur-tudo"]');
  const nA = await total(p, "a:");
  ok("Poucas aulas: um clique abre disciplinas e aulas", (await abertos(p, "d:")) === (await total(p, "d:")) && (await abertos(p, "a:")) === nA && nA > 0, `${await abertos(p, "a:")}/${nA}`);
  ok("O rótulo vira «Recolher tudo»", (await rotuloTudo(p)) === "Recolher tudo");
  const togs = await p.evaluate(() => [...document.querySelectorAll("[data-ed-tog][aria-expanded]")].every((b) => b.getAttribute("aria-expanded") === String(b.closest("section.ed-grupo").hasAttribute("data-aberta"))));
  ok("aria-expanded acompanha o grupo", togs);
  // D16: a prévia do tópico ao passar o mouse também no cursinho.
  await p.locator(".ed-hover-top .ed-l-nome[data-id]").first().hover(); await p.waitForTimeout(900);
  const pv = await p.evaluate(() => document.querySelector(".ed-hovercard.on")?.innerText || "");
  ok("D16: prévia do tópico ao passar o mouse no cursinho", /quest/.test(pv), pv.replace(/\n/g, " / ").slice(0, 80));
  await p.mouse.move(5, 890); await p.waitForTimeout(300);

  // Régua de 1 px nas peças (computador).
  const m = (await medirRegua(p, PECAS)).filter((x) => x.pior > TOLERANCIA_PX);
  ok(`Régua: cabeçalho, linha e barra dentro de ${TOLERANCIA_PX} px (computador)`, m.length === 0, JSON.stringify(m.slice(0, 2)));

  // Sem travessão em texto (só «—» sozinho como campo vazio).
  const trav = await p.evaluate(() => { const w = document.createTreeWalker(document.querySelector(".content"), NodeFilter.SHOW_TEXT); const r = []; let n; while ((n = w.nextNode())) { const t = n.textContent.trim(); if (t.includes("—") && t !== "—") r.push(t.slice(0, 60)); } return r; });
  ok("Sem travessão em texto no cursinho", trav.length === 0, JSON.stringify(trav.slice(0, 3)));
  ok("Sem «tente de novo»", !/tente de novo/i.test(await p.locator(".content").innerText()));

  // ✓ do tópico no cursinho: role=checkbox, marca e desmarca o tópico do edital.
  const chk = p.locator('.ed-grupo-corpo .chk-concluir[data-action="done-top"]').first();
  const idT = await chk.getAttribute("data-id"); const antes = await chk.getAttribute("aria-checked");
  await chk.click(); await p.waitForTimeout(500);
  const depois = await p.locator(`.chk-concluir[data-action="done-top"][data-id="${idT}"]`).first().getAttribute("aria-checked");
  const noStore = await p.evaluate((id) => !!window.app.store.get().topicos.find((t) => t.id === id).concluido, idT);
  ok("Cursinho: ✓ role=checkbox alterna o tópico", (await chk.getAttribute("role").catch(() => "checkbox")) === "checkbox" && antes !== depois && String(noStore) === depois, `${antes}→${depois}`);

  // «Ordem do estudo» no ···: marca a escolha e grava em Configurações.
  await p.locator(".ed-barra-73 .ed-mais-sum").last().click(); await p.waitForTimeout(400);
  await clicar(p, '[data-action="cur-ordem"][data-v="cursinho"]');
  ok("Ordem do estudo: «Pelas aulas do cursinho» grava a escolha", (await p.evaluate(() => window.app.store.get().config.baseEstudo)) === "cursinho");
  await p.locator(".ed-barra-73 .ed-mais-sum").last().click(); await p.waitForTimeout(400);
  ok("O item escolhido fica marcado", (await p.locator('[data-action="cur-ordem"][data-v="cursinho"]').first().getAttribute("aria-checked")) === "true");
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  await p.evaluate(() => window.app.store.setBaseEstudo("edital"));

  // Ver por tópico: a aula do tópico leva a ela, aberta, em «Ver por aula».
  await clicar(p, '[data-action="cur-view"][data-v="topico"]');
  ok("Ver por tópico: chips de aula clicáveis", (await p.locator('[data-action="cur-ir-aula"]').count()) > 0);
  const idA = await p.locator('[data-action="cur-ir-aula"]').first().getAttribute("data-id");
  await clicar(p, '[data-action="cur-ir-aula"]'); await p.waitForTimeout(400);
  const g = await p.evaluate((id) => { const s = document.querySelector(`section.ed-grupo[data-ed-grupo="a:${CSS.escape(id)}"]`); return s ? s.hasAttribute("data-aberta") : null; }, idA);
  ok("A aula abre em «Ver por aula»", (await p.locator('[data-action="cur-view"][data-v="aula"]').getAttribute("aria-selected")) === "true" && g === true, String(g));

  // Hoje: o ✓ é o mesmo componente.
  await ir(p, "hoje");
  const hl = await p.evaluate(() => [...document.querySelectorAll(".hl-chk")].map((b) => ({ tag: b.tagName, role: b.getAttribute("role"), cls: b.classList.contains("chk-concluir") })));
  ok("Hoje: o ✓ é o checkConcluido (role=checkbox)", hl.length > 0 && hl.every((x) => x.tag === "BUTTON" && x.role === "checkbox" && x.cls), JSON.stringify(hl.slice(0, 2)));
  ok("Sem erro de página (pequeno)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── Planejamento: ✓ e Alt+↑ redesenhando na hora ─────────────────────────────────────────────
{
  const { ctx, p, erros } = await sessao();
  const dia = await p.evaluate(() => {
    const s = window.app.store; s.setConfig({ diasFolga: [] });
    const semana = s.semanaAtual(); const d = semana[semana.length - 2];
    s.get().missoes.filter((m) => m.data === d).forEach((m) => s.setMissaoData(m.id, null));
    for (const t of ["Tarefa A", "Tarefa B"]) s.addMissao({ titulo: t, data: d, categoria: "Prática" });
    return d;
  });
  await ir(p, "planejamento");
  const linha = p.locator(`.semana-lista .dia-linha[data-dia-data="${dia}"]`);
  const cbs = await p.evaluate(() => [...document.querySelectorAll(".missao-check")].map((b) => ({ tag: b.tagName, role: b.getAttribute("role") })));
  ok("Planejamento: todo ✓ é botão role=checkbox", cbs.length > 0 && cbs.every((x) => x.tag === "BUTTON" && x.role === "checkbox"), String(cbs.length));
  const cbB = linha.locator(".dia-item", { hasText: "Tarefa B" }).locator(".missao-check");
  await cbB.focus(); await p.keyboard.press("Alt+ArrowUp"); await p.waitForTimeout(60);
  const ordemTela = await linha.locator(".dia-item .dia-item-txt").allInnerTexts();
  ok("Alt+↑ redesenha na hora (não espera «rolagem»)", ordemTela.indexOf("Tarefa B") >= 0 && ordemTela.indexOf("Tarefa B") < ordemTela.indexOf("Tarefa A"), JSON.stringify(ordemTela));
  const cbA = linha.locator(".dia-item", { hasText: "Tarefa A" }).locator(".missao-check");
  await cbA.click(); await p.waitForTimeout(500);
  ok("Planejamento: o ✓ conclui a tarefa", (await linha.locator(".dia-item", { hasText: "Tarefa A" }).locator(".missao-check").getAttribute("aria-checked")) === "true");
  ok("Sem erro de página (Planejamento)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── Edital grande: Expandir em duas etapas (computador) ─────────────────────────────────────
{
  const { ctx, p, erros } = await sessao({ edital: "g" });
  await cursinho(p);
  ok("Grande: começa com as disciplinas recolhidas", (await abertos(p, "d:")) === 0 && (await total(p, "d:")) === 10, `${await abertos(p, "d:")}`);
  await clicar(p, '[data-action="cur-tudo"]');
  ok("Grande, 1º clique: abre só as disciplinas", (await abertos(p, "d:")) === 10 && (await abertos(p, "a:")) === 0, `${await abertos(p, "d:")}/${await abertos(p, "a:")}`);
  ok("Grande, depois do 1º clique: ainda «Expandir tudo»", (await rotuloTudo(p)) === "Expandir tudo");
  await clicar(p, '[data-action="cur-tudo"]');
  ok("Grande, 2º clique: abre as 60 aulas", (await abertos(p, "a:")) === 60, String(await abertos(p, "a:")));
  ok("Grande: rótulo «Recolher tudo»", (await rotuloTudo(p)) === "Recolher tudo");
  await clicar(p, '[data-action="cur-tudo"]');
  ok("Grande, 3º clique: recolhe tudo", (await abertos(p, "d:")) === 0 && (await abertos(p, "a:")) === 0);
  ok("Sem erro de página (grande)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── Celular: régua e tempo de desenho do cursinho grande ────────────────────────────────────
{
  const { ctx, p, erros } = await sessao({ w: 390, h: 844, edital: "g" });
  await cursinho(p);
  const tempos = [];
  for (let i = 0; i < 5; i++) tempos.push(await p.evaluate(() => { const t0 = performance.now(); window.app.refresh(); return performance.now() - t0; }));
  tempos.sort((a, b) => a - b); const med = tempos[2];
  ok("Celular: o cursinho grande desenha em menos de 150 ms (mediana de 5)", med < 150, `${med.toFixed(0)} ms ${JSON.stringify(tempos.map((x) => Math.round(x)))}`);
  await clicar(p, '[data-action="cur-tudo"]'); await clicar(p, '[data-action="cur-tudo"]');
  const m = (await medirRegua(p, PECAS)).filter((x) => x.pior > TOLERANCIA_PX);
  ok(`Régua: dentro de ${TOLERANCIA_PX} px (celular, tudo aberto)`, m.length === 0, JSON.stringify(m.slice(0, 2)));
  const larg = await p.evaluate(() => document.querySelector(".content").scrollWidth <= document.querySelector(".content").clientWidth + 1);
  ok("Celular: sem rolagem lateral", larg);
  ok("Sem erro de página (celular)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - f} OK, ${f} FALHA`);
fs.writeFileSync(path.join(OUT, "e2e-edital-73-e1.txt"), res.join("\n"));
process.exit(f ? 1 : 0);

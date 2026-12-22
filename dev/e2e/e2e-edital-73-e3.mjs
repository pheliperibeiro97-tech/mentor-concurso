// Frente 73, etapa E3 (Dossiê por tópico com as peças comuns). node e2e-edital-73-e3.mjs <saida>
// Barra comum («Cards | Lista», Expandir/Recolher tudo); grupos e cabeçalho comuns; sem tabela, sem
// <details> e sem frase acima da lista (D5); o nome abre o dossiê com o tooltip «Abrir o dossiê deste
// tópico»; cards e lista com as MESMAS informações, cada número com tooltip; a escolha de vista fica no
// aparelho (D14, config-local: volta depois de recarregar e não vai no backup); «Painel» no cabeçalho
// e «Abrir painel» no ··· das três vistas (N22); ✓ na coluna própria, sempre presente (N24), sem
// redesenhar a tela; régua de 1 px; celular sem rolagem lateral; sem travessão; sem erro de página.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
import { montarPequeno, montarGrande } from "./editais-73.mjs";
import { medirRegua, TOLERANCIA_PX } from "./regua.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-73e3"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const PECAS = [".ed-cab", ".ed-cab-tog", ".ed-linha", ".ed-barra-73", ".ed-barra-esq", ".ed-barra-dir", ".ddx-card-top", ".ddx-card-dados", ".ddx-nums"];

async function sessao({ w = 1366, h = 900, edital = "p" } = {}) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("f73e3-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500);
  if (edital === "p") { await popular(p); await p.evaluate(montarPequeno); } else await p.evaluate(montarGrande);
  return { ctx, p, erros };
}
const ir = async (p, rota) => { await p.evaluate((r) => window.app.navigate(r), rota); await p.waitForTimeout(800); };
const clicar = async (p, sel) => { await p.locator(sel).first().click(); await p.waitForTimeout(500); };
const dossie = async (p) => { await ir(p, "edital"); await clicar(p, '[data-action="modo-resumo"]'); };
const densidade = async (p, v) => {
  await clicar(p, `[data-action="ed-densidade"][data-v="${v}"]`);
  if (await p.locator('[data-action="dossie-recolher"]').count()) await clicar(p, '[data-action="dossie-recolher"]');
  await clicar(p, '[data-action="dossie-expandir"]');
};
const travessoes = (p) => p.evaluate(() => { const w = document.createTreeWalker(document.querySelector(".content"), NodeFilter.SHOW_TEXT); const r = []; let n; while ((n = w.nextNode())) { const t = n.textContent.trim(); if (t.includes("—") && t !== "—") r.push(t.slice(0, 60)); } return r; });
// O que cada tópico mostra, numa vista: pílula, aproveitamento, números e os seus tooltips.
const infos = (p, sel) => p.evaluate((sel) => Object.fromEntries([...document.querySelectorAll(sel)].map((el) => [el.dataset.id, {
  rel: el.querySelector(".ed-rel > summary")?.textContent.trim(),
  ap: el.querySelector(".ed-ap")?.textContent.trim(), apTip: el.querySelector(".ed-ap")?.getAttribute("data-tip"),
  nums: [...el.querySelectorAll(".ddx-n")].map((n) => `${n.textContent.trim()}|${n.getAttribute("data-tip")}`),
  chk: !!el.querySelector('.chk-concluir[data-action="done-top"]'), nomeTip: el.querySelector('[data-action="ir-dossie"]')?.getAttribute("data-tip"),
}])), sel);

// ── Edital pequeno, computador ───────────────────────────────────────────────────────────────
{
  const { ctx, p, erros } = await sessao();
  await dossie(p);
  ok("Barra comum no Dossiê", (await p.locator(".ed-barra-73.ed-barra-dossie").count()) === 1);
  ok("«Cards | Lista» como seletor da barra", (await p.locator('.ed-barra-dossie [data-action="ed-densidade"]').count()) === 2);
  await densidade(p, "cards");
  const est = await p.evaluate(() => ({ grupos: document.querySelectorAll("section.ed-grupo-dossie[data-ed-grupo^='x:']").length, cab: document.querySelectorAll(".ed-grupo-dossie .ed-cab").length, discs: window.app.store.get().disciplinas.length, tab: document.querySelectorAll(".content table, .content details.dossie-disc").length, nativos: document.querySelectorAll(".content select").length, frase: [...document.querySelectorAll(".content p")].some((x) => /Abra um tópico/.test(x.textContent)) }));
  ok("Um grupo com o cabeçalho comum por disciplina", est.grupos === est.discs && est.cab === est.discs, JSON.stringify(est));
  ok("Sem tabela, sem <details> antigo e sem controle nativo", est.tab === 0 && est.nativos === 0);
  ok("D5: sem frase acima da lista", !est.frase);
  const cards = await infos(p, ".ddx-card[data-id]");
  await p.screenshot({ path: path.join(OUT, "e3-cards-1366.png") });
  let m = (await medirRegua(p, PECAS)).filter((x) => x.pior > TOLERANCIA_PX);
  ok(`Régua dos cards dentro de ${TOLERANCIA_PX} px`, m.length === 0, JSON.stringify(m.slice(0, 2)));

  await densidade(p, "lista");
  const lista = await infos(p, ".ddx-linha-73[data-id]");
  const ids = Object.keys(lista);
  ok("Lista: uma linha por tópico", ids.length === (await p.evaluate(() => window.app.store.get().topicos.length)), String(ids.length));
  const iguais = ids.filter((id) => JSON.stringify(cards[id]) !== JSON.stringify(lista[id]));
  ok("Cards e lista com as MESMAS informações (pílula, aproveitamento, números, tooltips, ✓)", Object.keys(cards).length === ids.length && iguais.length === 0, iguais.length ? JSON.stringify([cards[iguais[0]], lista[iguais[0]]]) : "");
  const amostra = lista[ids[0]];
  ok("Cada número com o seu tooltip (materiais, questões, erros, flashcards, tempo)", amostra.nums.length === 5 && Object.values(lista).every((x) => x.nums.every((n) => n.split("|")[1])), JSON.stringify(amostra.nums));
  ok("D5: o nome abre o dossiê, com o tooltip «Abrir o dossiê deste tópico»", Object.values(lista).every((x) => x.nomeTip === "Abrir o dossiê deste tópico"));
  // N24: ✓ na coluna própria, sempre presente; concluído e não concluído com o nome no mesmo x.
  const n24 = await p.evaluate(() => { const ls = [...document.querySelectorAll(".ddx-linha-73")]; const xs = ls.map((l) => Math.round(l.querySelector(".ed-l-nome").getBoundingClientRect().left)); return { todas: ls.every((l) => l.querySelector(".ed-l-chk .chk-concluir")), done: ls.some((l) => l.classList.contains("is-done")), xs: [...new Set(xs)] }; });
  ok("N24: ✓ em coluna própria em toda linha, o nome alinhado nas concluídas e nas outras", n24.todas && n24.done && n24.xs.length === 1, JSON.stringify(n24));
  m = (await medirRegua(p, PECAS)).filter((x) => x.pior > TOLERANCIA_PX);
  ok(`Régua da lista dentro de ${TOLERANCIA_PX} px`, m.length === 0, JSON.stringify(m.slice(0, 2)));
  const trav = await travessoes(p);
  ok("Sem travessão em texto no Dossiê", trav.length === 0, JSON.stringify(trav.slice(0, 3)));
  await p.screenshot({ path: path.join(OUT, "e3-lista-1366.png") });

  // ✓ no Dossiê: troca a linha e a contagem do cabeçalho sem redesenhar.
  const id = await p.evaluate(() => window.app.store.get().topicos.find((t) => !t.concluido).id);
  const r = await p.evaluate((id) => { const l = document.querySelector(`.ddx-linha-73[data-id="${id}"]`); l.__m = 1; l.querySelector('[data-action="done-top"]').click(); return l.classList.contains("is-done"); }, id);
  await p.waitForTimeout(900);
  const depois = await p.evaluate((id) => { const l = document.querySelector(`.ddx-linha-73[data-id="${id}"]`); const s = window.app.store; const t = s.get().topicos.find((x) => x.id === id); const c = s.coberturaEdital({ disciplinaId: t.disciplinaId }); const el = document.querySelector(`[data-ed-grupo="x:${t.disciplinaId}"] [data-conta-tops] .ed-num`); return { mesma: l && l.__m === 1, gravou: !!t.concluido, conta: el && el.textContent, esp: `${c.cobertos}/${c.total}` }; }, id);
  ok("✓ no Dossiê: linha, store e contagem, sem redesenhar a tela", r && depois.mesma && depois.gravou && depois.conta === depois.esp, JSON.stringify(depois));

  // N22: «Painel» no cabeçalho e «Abrir painel» no ··· das três vistas.
  ok("N22: «Painel» como botão fantasma no cabeçalho do Dossiê", (await p.locator('.ed-grupo-dossie .ed-cab .btn-ghost[data-action="ir-dossie-disc"]').count()) === est.discs);
  const noMenu = async () => { const s = p.locator(".ed-grupo .ed-cab .ed-mais > summary").first(); await s.click(); await p.waitForTimeout(300); const n = await p.locator('.ed-grupo .ed-cab .ed-mais[open] [data-action="ir-dossie-disc"]').count(); await s.click(); await p.waitForTimeout(200); return n; };
  ok("N22: «Abrir painel» no ··· da disciplina no Dossiê", (await noMenu()) === 1);
  await clicar(p, '[data-action="modo-estrutura"]');
  ok("N22: «Abrir painel» no ··· da disciplina na Estrutura", (await noMenu()) === 1);
  await clicar(p, '[data-action="modo-cursinho"]');
  ok("N22: «Abrir painel» no ··· da disciplina no cursinho", (await noMenu()) === 1);
  await clicar(p, '[data-action="modo-resumo"]');
  await clicar(p, '.ed-grupo-dossie .ed-cab [data-action="ir-dossie-disc"]');
  ok("N22: «Painel» abre o painel da disciplina", (await p.locator(".ddx-topo").count()) === 1);

  // D14: a escolha fica no aparelho (volta depois de recarregar) e não vai no backup nem na nuvem.
  await ir(p, "edital"); await clicar(p, '[data-action="modo-cursinho"]'); await clicar(p, '[data-action="cur-view"][data-v="topico"]');
  await clicar(p, '[data-action="modo-resumo"]'); await clicar(p, '[data-action="ed-densidade"][data-v="lista"]');
  const cfg = await p.evaluate(() => { const s = window.app.store; return { d: s.get().config.edDensidade, c: s.get().config.edCursinhoView, exp: JSON.stringify(s.snapshotExport(false).config || {}) }; });
  ok("D14: a escolha é gravada", cfg.d === "lista" && cfg.c === "topico", JSON.stringify(cfg));
  ok("D14: a escolha não vai no backup compartilhável (config-local)", !/edDensidade|edCursinhoView/.test(cfg.exp));
  await p.reload(); await p.waitForTimeout(2500);
  await dossie(p);
  ok("D14: depois de recarregar, o Dossiê volta em lista", (await p.locator('[data-action="ed-densidade"][data-v="lista"].on').count()) === 1);
  await clicar(p, '[data-action="modo-cursinho"]');
  ok("D14: e o cursinho volta em «Tópico»", (await p.locator('[data-action="cur-view"][data-v="topico"].on').count()) === 1);
  ok("Sem erro de página (computador)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── Celular 390 ──────────────────────────────────────────────────────────────────────────────
for (const v of ["cards", "lista"]) {
  const { ctx, p, erros } = await sessao({ w: 390, h: 844 });
  await dossie(p); await densidade(p, v);
  const cel = await p.evaluate(() => ({ lado: document.documentElement.scrollWidth > innerWidth + 1, colunas: (() => { const cs = [...document.querySelectorAll(".ddx-card")].slice(0, 2).map((c) => Math.round(c.getBoundingClientRect().left)); return new Set(cs).size; })(), painelVisivel: [...document.querySelectorAll(".ed-cab-painel")].some((b) => b.getBoundingClientRect().width > 0) }));
  ok(`Celular (${v}): sem rolagem lateral`, !cel.lado, JSON.stringify(cel));
  if (v === "cards") ok("Celular: cards em uma coluna", cel.colunas === 1);
  ok(`Celular (${v}): «Painel» fica no ···, fora do cabeçalho`, !cel.painelVisivel);
  const m = (await medirRegua(p, PECAS)).filter((x) => x.pior > TOLERANCIA_PX);
  ok(`Celular (${v}): régua dentro de ${TOLERANCIA_PX} px`, m.length === 0, JSON.stringify(m.slice(0, 2)));
  await p.screenshot({ path: path.join(OUT, `e3-${v}-390.png`) });
  ok(`Sem erro de página (celular, ${v})`, erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── Edital grande, celular: a lista é o automático (mais de 60 tópicos), abre como as outras vistas ──
{
  const { ctx, p, erros } = await sessao({ w: 390, h: 844, edital: "g" });
  await dossie(p);
  ok("Grande: sem escolha, a lista é o automático (mais de 60 tópicos)", (await p.locator('[data-action="ed-densidade"][data-v="lista"].on').count()) === 1);
  const ab = await p.evaluate(() => document.querySelectorAll("section.ed-grupo-dossie[data-aberta]").length);
  ok("Grande: abre só a primeira disciplina, como a Estrutura e o cursinho", ab === 1, String(ab));
  const medir = async () => { const d = []; for (let i = 0; i < 5; i++) d.push(await p.evaluate(() => { const t0 = performance.now(); window.app.refresh(); return performance.now() - t0; })); return [...d].sort((a, b) => a - b)[2]; };
  const med = await medir();
  await clicar(p, '[data-action="dossie-recolher"]'); await clicar(p, '[data-action="dossie-expandir"]');
  const medTudo = await medir();
  ok("Grande: o Dossiê desenha em menos de 150 ms no celular (mediana de 5)", med < 150, `${med.toFixed(0)} ms; com as 400 linhas abertas: ${medTudo.toFixed(0)} ms`);
  ok("Sem erro de página (grande)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

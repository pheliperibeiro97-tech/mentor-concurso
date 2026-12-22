// Frente 73, etapa E4 (barra comum completa). node e2e-edital-73-e4.mjs <saida>
// D13: filtro e Ordenar na Estrutura, no Dossiê e em «Ver por tópico» (não em «Ver por aula»).
// F3: a busca é o campo do filtro (digitar filtra na hora, sem acento, o foco fica no campo, Esc limpa).
// M2: lacunas prontas no ▾ com as contagens certas; também no painel da disciplina.
// A9/N27: glossário com Questões, Estudado e Concluídos e um ícone por conceito.
// D23/N4: a lista é UMA parada de Tab (edital de 500 tópicos), ↑↓ entre linhas, ←→ na linha, Espaço
// no ✓, no cabeçalho o ··· logo depois do nome. N32: alvos de 44 px no toque. Régua; sem travessão.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
import { montarPequeno, montarGrande } from "./editais-73.mjs";
import { medirRegua, TOLERANCIA_PX } from "./regua.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-73e4"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const PECAS = [".ed-cab", ".ed-linha", ".ed-barra-73", ".ed-barra-esq", ".ed-barra-dir", ".ed-filtro", ".ed-prontos"];

async function sessao({ w = 1366, h = 900, edital = "p" } = {}) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("f73e4-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500);
  if (edital === "p") { await popular(p); await p.evaluate(montarPequeno); } else await p.evaluate(montarGrande);
  return { ctx, p, erros };
}
const ir = async (p, rota) => { await p.evaluate((r) => window.app.navigate(r), rota); await p.waitForTimeout(800); };
const clicar = async (p, sel) => { await p.locator(sel).first().click(); await p.waitForTimeout(500); };
const vista = async (p, v) => { await ir(p, "edital"); await clicar(p, `[data-action="modo-${v}"]`); };
const nomesVisiveis = (p) => p.evaluate(() => [...document.querySelectorAll(".ed-lista .ed-linha .ed-l-nome-txt, .ed-lista .ddx-card .ed-l-nome-txt")].map((x) => x.textContent.trim()));
const travessoes = (p) => p.evaluate(() => { const w = document.createTreeWalker(document.querySelector(".content"), NodeFilter.SHOW_TEXT); const r = []; let n; while ((n = w.nextNode())) { const t = n.textContent.trim(); if (t.includes("—") && t !== "—") r.push(t.slice(0, 60)); } return r; });

// ── Edital pequeno, computador ───────────────────────────────────────────────────────────────
{
  const { ctx, p, erros } = await sessao();
  // D13: onde há filtro e Ordenar.
  const onde = {};
  for (const v of ["estrutura", "resumo"]) { await vista(p, v); onde[v] = { busca: await p.locator(".ed-barra-73 .ed-busca").count(), ord: await p.locator('.ed-barra-73 [data-action="ed-ordenar"]').count() }; }
  await vista(p, "cursinho"); await clicar(p, '[data-action="cur-view"][data-v="aula"]');
  onde.aula = { busca: await p.locator(".ed-barra-73 .ed-busca").count(), ord: await p.locator('.ed-barra-73 [data-action="ed-ordenar"]').count() };
  await clicar(p, '[data-action="cur-view"][data-v="topico"]');
  onde.topico = { busca: await p.locator(".ed-barra-73 .ed-busca").count(), ord: await p.locator('.ed-barra-73 [data-action="ed-ordenar"]').count() };
  ok("D13: filtro e Ordenar na Estrutura, no Dossiê e em «Ver por tópico»", ["estrutura", "resumo", "topico"].every((k) => onde[k].busca === 1 && onde[k].ord === 1), JSON.stringify(onde));
  ok("D13: «Ver por aula» sem filtro nem Ordenar", onde.aula.busca === 0 && onde.aula.ord === 0);

  // F3: digitar filtra na hora, sem acento; o foco fica no campo; Esc limpa.
  for (const v of ["estrutura", "resumo"]) {
    await vista(p, v);
    await p.locator(".ed-busca").click(); await p.keyboard.type("prescricao", { delay: 40 }); await p.waitForTimeout(600);
    const nomes = await nomesVisiveis(p);
    const foco = await p.evaluate(() => ({ cls: document.activeElement && document.activeElement.className, val: document.activeElement && document.activeElement.value, pos: document.activeElement && document.activeElement.selectionStart }));
    ok(`F3 (${v}): «prescricao» acha «Prescrição e decadência», só ele, com o grupo aberto`, nomes.length === 1 && nomes[0] === "Prescrição e decadência", JSON.stringify(nomes));
    ok(`F3 (${v}): o foco e o cursor ficam no campo enquanto digita`, foco.cls === "ed-busca" && foco.val === "prescricao" && foco.pos === 10, JSON.stringify(foco));
    // Defeito visto pelo usuário (22/12): ao digitar, aparecia o contorno do próprio input dentro da caixa. Só a caixa tem anel.
    const anel = await p.evaluate(() => { const i = getComputedStyle(document.activeElement), f = getComputedStyle(document.activeElement.closest(".ed-filtro")); return { inOutline: i.outlineStyle, inSombra: i.boxShadow, inBorda: i.borderTopWidth, caixaSombra: f.boxShadow }; });
    ok(`F3 (${v}): digitando, um anel só (o da caixa), sem contorno do campo por dentro`, anel.inOutline === "none" && anel.inSombra === "none" && anel.inBorda === "0px" && anel.caixaSombra !== "none", JSON.stringify(anel));
    await p.keyboard.press("Escape"); await p.waitForTimeout(500);
    ok(`F3 (${v}): Esc limpa a busca`, (await p.locator(".ed-busca").inputValue()) === "" && (await nomesVisiveis(p)).length > 1);
  }
  await vista(p, "cursinho");
  await p.locator(".ed-busca").click(); await p.keyboard.type("recurs", { delay: 40 }); await p.waitForTimeout(600);
  ok("F3 (Ver por tópico): a busca filtra o cursinho", JSON.stringify(await nomesVisiveis(p)) === JSON.stringify(["Recursos"]), JSON.stringify(await nomesVisiveis(p)));
  await p.keyboard.press("Escape"); await p.waitForTimeout(400);

  // M2: lacunas prontas, com as contagens locais certas.
  await vista(p, "estrutura");
  const esperado = await p.evaluate(() => {
    const s = window.app.store.get(); const comAula = new Set(s.aulas.flatMap((a) => a.topicoIds || []));
    const mats = new Set(s.documentos.flatMap((d) => (Array.isArray(d.topicoIds) && d.topicoIds.length ? d.topicoIds : [d.topicoId])));
    const qs = new Set(s.questoes.map((q) => q.topicoId));
    const vivos = s.topicos.filter((t) => !t.naoCai);
    const alto = (t) => (t.peso || 0) >= 50 || (!(t.peso > 0) && t.maisCai);
    return { altos: vivos.filter((t) => alto(t) && !mats.has(t.id)).length, semQuestoes: vivos.filter((t) => !qs.has(t.id)).length, semAula: vivos.filter((t) => !comAula.has(t.id)).length };
  });
  await clicar(p, '[data-ft="toggle"]');
  const chips = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.ed-prontos [data-action="ed-pronto"]')].map((b) => [b.dataset.v, { n: +b.querySelector(".ed-num").textContent, dis: b.disabled }])));
  ok("M2: as três lacunas no ▾, com as contagens certas", ["altos", "semQuestoes", "semAula"].every((k) => chips[k] && chips[k].n === esperado[k]), JSON.stringify({ chips, esperado }));
  ok("M2: lacuna com zero fica desativada", Object.values(chips).every((c) => c.dis === (c.n === 0)));
  const k = Object.keys(chips).find((x) => chips[x].n > 0);
  await clicar(p, `[data-action="ed-pronto"][data-v="${k}"]`);
  const nf = (await nomesVisiveis(p)).length;
  ok(`M2: escolher «${k}» mostra só esses tópicos`, nf === chips[k].n, `${nf} de ${chips[k].n}`);
  ok("M2: o ▾ diz qual lacuna está escolhida", /\(\d+\)/.test(await p.locator(".ed-filtro-escolha").innerText()));
  await clicar(p, '[data-ft="limpar"]');
  ok("«Limpar filtro» desfaz tudo", (await p.locator(".ed-filtro.is-ativo").count()) === 0);
  // O painel da disciplina mostra as mesmas lacunas, só dela.
  const discK = await p.evaluate(() => window.app.store.get().disciplinas.find((d) => d.nome === "Direito Processual Civil").id); // tem tópicos Altíssima sem material
  await p.evaluate((id) => window.app.navigate("edital", { dossieDiscId: id }), discK); await p.waitForTimeout(800);
  const chipsPainel = await p.locator(".ddx-topo .chip-lacuna").allInnerTexts();
  ok("M2: o painel da disciplina mostra as lacunas dela", chipsPainel.length > 0 && chipsPainel.every((t) => /^\d+ /.test(t)), JSON.stringify(chipsPainel));

  // A9/N27: glossário e ícone por conceito.
  const gl = await p.evaluate(async () => { const ui = await import("/src/ui.js"); return { met: ["aproveitamento", "cobertura", "questoes", "estudado", "concluidos"].every((k) => ui.MET[k]), ico: ui.ICO_MET }; });
  ok("A9: glossário com Aproveitamento, Questões, Estudado, Concluídos e Cobertura", gl.met && Object.keys(gl.ico).length === 5, JSON.stringify(gl.ico));
  await vista(p, "resumo");
  ok("A9: os números do Dossiê usam o ícone do conceito", (await p.locator(`.ddx-i-${gl.ico.questoes}`).count()) > 0 && (await p.locator(`.ddx-i-${gl.ico.estudado}`).count()) > 0);
  ok("N4: nenhum texto pede só «clique» (sem «toque»)", !(await p.evaluate(() => [...document.querySelectorAll(".content *")].some((e) => e.children.length === 0 && /\bclique\b/i.test(e.textContent) && !/toque/i.test(e.textContent)))));

  // Teclado: ↑↓ entre linhas, ←→ na linha, Espaço no ✓, ··· logo depois do nome no cabeçalho.
  await vista(p, "estrutura");
  if (await p.locator('[data-action="ed-recolher"]').count()) await clicar(p, '[data-action="ed-recolher"]');
  await clicar(p, '[data-action="ed-expandir"]');
  const lista = ".edital-estrutura.ed-lista";
  const paradas = await p.evaluate((sel) => [...document.querySelector(sel).querySelectorAll('[tabindex="0"], button:not([tabindex]), summary:not([tabindex]), a[href]:not([tabindex])')].filter((e) => e.offsetParent !== null).length, lista);
  ok("D23: a lista é uma parada de Tab", paradas === 1, String(paradas));
  await p.evaluate((sel) => document.querySelector(sel).querySelector('[tabindex="0"]').focus(), lista);
  const desc = () => p.evaluate(() => { const a = document.activeElement; const l = a.closest(".ed-cab, .ed-linha"); return { cls: a.className.split(" ")[0], linha: l ? (l.classList.contains("ed-cab") ? "cab:" + l.querySelector(".ed-cab-nome").textContent : "top:" + l.dataset.id) : "" }; });
  const d0 = await desc();
  await p.keyboard.press("ArrowRight"); const d1 = await desc();
  ok("N4: no cabeçalho, o ··· vem logo depois do nome", d0.cls === "ed-cab-tog" && d1.cls === "ed-mais-sum", JSON.stringify([d0, d1]));
  await p.keyboard.press("ArrowLeft"); await p.keyboard.press("ArrowDown"); const d2 = await desc();
  ok("D23: ↓ vai à primeira linha de tópico, na primeira coluna (o ✓)", d2.linha.startsWith("top:") && d2.cls === "chk-concluir", JSON.stringify(d2));
  await p.keyboard.press("ArrowRight"); const d3 = await desc();
  ok("D23: → vai ao nome", d3.cls === "ed-l-nome" && d3.linha === d2.linha, JSON.stringify(d3));
  await p.keyboard.press("ArrowLeft"); const antes = await p.evaluate((id) => !!window.app.store.get().topicos.find((t) => t.id === id).concluido, d2.linha.slice(4));
  await p.keyboard.press(" "); await p.waitForTimeout(300);
  const depois = await p.evaluate((id) => !!window.app.store.get().topicos.find((t) => t.id === id).concluido, d2.linha.slice(4));
  ok("N4: Espaço marca o ✓ (role=checkbox, aria-checked)", antes !== depois && (await p.evaluate(() => document.activeElement.getAttribute("role") === "checkbox" && document.activeElement.hasAttribute("aria-checked"))));
  await p.keyboard.press(" "); await p.waitForTimeout(200);
  await p.keyboard.press("ArrowDown"); const d4 = await desc();
  ok("D23: ↓ de novo vai à linha seguinte, mesma coluna", d4.linha.startsWith("top:") && d4.linha !== d2.linha && d4.cls === "chk-concluir", JSON.stringify(d4));
  await p.keyboard.press("End"); const d5 = await desc(); await p.keyboard.press("Home"); const d6 = await desc();
  ok("D23: End e Home vão à última e à primeira linha", d5.linha !== d6.linha && d6.linha.startsWith("cab:"), JSON.stringify([d5, d6]));
  await p.keyboard.press("Tab"); const fora = await p.evaluate((sel) => !document.querySelector(sel).contains(document.activeElement), lista);
  ok("D23: Tab sai da lista de uma vez", fora);
  let m = (await medirRegua(p, PECAS)).filter((x) => x.pior > TOLERANCIA_PX);
  ok(`Régua com a barra nova dentro de ${TOLERANCIA_PX} px`, m.length === 0, JSON.stringify(m.slice(0, 2)));
  const trav = await travessoes(p);
  ok("Sem travessão em texto", trav.length === 0, JSON.stringify(trav.slice(0, 3)));
  await p.screenshot({ path: path.join(OUT, "e4-estrutura-1366.png") });
  ok("Sem erro de página (computador)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── Edital de 500 tópicos: as paradas de Tab não crescem com a lista ─────────────────────────
{
  const { ctx, p, erros } = await sessao({ edital: "g" });
  await p.evaluate(() => { const st = window.app.store; const d = st.addDisciplina("Direito Ambiental", true); for (let i = 1; i <= 100; i++) st.addTopico(d.id, `Tema ambiental ${i}`, true); st.setConfig({}); });
  for (const v of ["estrutura", "resumo"]) {
    await vista(p, v);
    const acao = v === "estrutura" ? ["ed-recolher", "ed-expandir"] : ["dossie-recolher", "dossie-expandir"];
    if (await p.locator(`[data-action="${acao[0]}"]`).count()) await clicar(p, `[data-action="${acao[0]}"]`);
    await clicar(p, `[data-action="${acao[1]}"]`); await p.waitForTimeout(500);
    const r = await p.evaluate(() => {
      const foc = [...document.querySelectorAll(".content button, .content summary, .content a[href], .content input, .content [tabindex]")].filter((e) => e.offsetParent !== null && e.tabIndex >= 0 && !e.disabled);
      return { total: document.querySelectorAll(".content .ed-lista .ed-linha").length, paradas: foc.length };
    });
    ok(`D23 (${v}, 500 tópicos): as paradas de Tab na tela ficam poucas`, r.total === 500 && r.paradas < 40, JSON.stringify(r));
  }
  ok("Sem erro de página (500)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── Celular 390: N32 (alvos de 44 px) e barra ─────────────────────────────────────────────────
{
  const { ctx, p, erros } = await sessao({ w: 390, h: 844 });
  await vista(p, "estrutura");
  const alvos = await p.evaluate(() => [".ed-linha [data-action='done-top']", ".ed-linha .ed-mais-sum", ".ed-cab .ed-mais-sum", ".ed-cab-seta", ".ed-rel > summary"].map((sel) => {
    const b = document.querySelector(sel); if (!b) return { sel, px: 0 };
    b.scrollIntoView({ block: "center" }); const r = b.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const acerta = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && (e === b || b.contains(e)); };
    let v = 0, h = 0; for (let d = -30; d <= 30; d++) { if (acerta(cx, cy + d)) v++; if (acerta(cx + d, cy)) h++; }
    return { sel, v, h: sel.includes("rel") ? 99 : h };
  }));
  ok("N32: ✓, ···, seta e pílula com alvo de 44 px no toque", alvos.every((a) => a.v >= 44 && a.h >= 44), JSON.stringify(alvos));
  const lado = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  ok("Celular: sem rolagem lateral com a barra nova", !lado);
  const m = (await medirRegua(p, PECAS)).filter((x) => x.pior > TOLERANCIA_PX);
  ok(`Celular: régua dentro de ${TOLERANCIA_PX} px`, m.length === 0, JSON.stringify(m.slice(0, 2)));
  await clicar(p, '[data-ft="toggle"]'); await p.screenshot({ path: path.join(OUT, "e4-filtro-390.png") });
  ok("Sem erro de página (celular)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

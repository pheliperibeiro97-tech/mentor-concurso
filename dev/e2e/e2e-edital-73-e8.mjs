// Frente 73, etapa E8 (fechamento final). node e2e-edital-73-e8.mjs <saida>
// Teclado completo da tela (do topo à lista, sem mouse): cada parada mostra o foco; Enter abre o ···, ↓ anda
// pelo Tab nos itens, Esc fecha e devolve o foco; Tab não fica preso. Tablet 768 e celular 390 (claro e escuro), edital
// pequeno e grande: as sete vistas (Estrutura, Dossiê em lista e em cartões, cursinho por aula e por tópico,
// painel da disciplina e dossiê do tópico) sem rolagem lateral, sem nada cortado na borda, toque de 40 px ou
// mais nos controles, régua das peças comuns dentro da tolerância, sem travessão e sem erro de página.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
import { montarPequeno, montarGrande } from "./editais-73.mjs";
import { medirRegua, TOLERANCIA_PX } from "./regua.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-73e8"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const esperar = (p, ms = 500) => p.waitForTimeout(ms);
const PECAS = [".ed-cab", ".ed-linha", ".ed-barra-73", ".ed-barra-esq", ".ed-barra-dir", ".ed-filtro", ".ed-prontos"];

async function sessao({ w, h, tema = "claro", grande = false }) {
  const toque = w <= 1024;
  const ctx = await abrirPerfil("f73e8-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: w <= 560, hasTouch: toque });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await esperar(p, 2500);
  if (grande) await p.evaluate(montarGrande); else { await popular(p); await p.evaluate(montarPequeno); }
  await p.evaluate((tema) => { const st = window.app.store; st.setConfig({ tema, iaKey: "" }); }, tema);
  await p.evaluate(() => window.app.navigate("edital")); await esperar(p, 900);
  return { ctx, p, erros };
}
const clicar = async (p, sel) => { const l = p.locator(sel).first(); if (!(await l.count())) return false; await l.click(); await esperar(p, 500); return true; };
const travessoes = (p) => p.evaluate(() => { const w = document.createTreeWalker(document.querySelector(".content"), NodeFilter.SHOW_TEXT); const r = []; let n; while ((n = w.nextNode())) { const t = n.textContent.trim(); if (t.includes("—") && t !== "—") r.push(t.slice(0, 60)); } return r; });
// Rolagem lateral, controles cortados na borda e controles pequenos demais para o toque.
const medirTela = (p, w) => p.evaluate((w) => {
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden" && !e.closest("[hidden], details:not([open]) > :not(summary)"); };
  const ctl = [...document.querySelectorAll(".content button, .content summary, .content [role=checkbox], .content input, .content a.btn")].filter(vis);
  const cortados = ctl.filter((e) => { const r = e.getBoundingClientRect(); return r.left < -1 || r.right > w + 1; }).map((e) => (e.getAttribute("aria-label") || e.textContent || e.className).trim().slice(0, 30));
  // Área de toque real: a caixa mais o ::after (N32 e E8 aumentam o alvo sem mudar o desenho).
  const alvo = (e) => { const r = e.getBoundingClientRect(); const a = getComputedStyle(e, "::after"); let h = r.height, w2 = r.width;
    if (a.content && a.content !== "none" && a.position === "absolute") { const n = (v) => Math.max(0, -parseFloat(v) || 0); h += n(a.top) + n(a.bottom); w2 += n(a.left) + n(a.right); }
    return Math.min(h, w2); };
  const N32 = ".chk-concluir, .ed-mais-sum, .ed-cab-seta, .rel-pill";
  const pequenos = ctl.filter((e) => { if (e.closest(".tip-portal, .ed-sinal-rev, .doc-mais-pop") || e.matches(".ed-l-nome")) return false; return alvo(e) < (e.matches(N32) && matchMedia("(pointer: coarse)").matches ? 43.5 : 24); }).map((e) => `${(e.getAttribute("aria-label") || e.textContent || e.className).trim().slice(0, 30)} (${Math.round(alvo(e))})`);
  // Nenhum alvo cobre o vizinho: o centro de cada controle é dele mesmo.
  const cobertos = ctl.filter((e) => { const r = e.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; if (y < 0 || y > innerHeight) return false; const t = document.elementFromPoint(x, y); return t && !e.contains(t) && !t.contains(e) && !t.closest(".tip-portal, .topbar, .mobile-bottombar, .bottom-nav, .tabbar, .fab, [class*=fab]"); }).map((e) => { const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); const pos = (el) => { for (let x = el; x && x !== document.body; x = x.parentElement) { const ps = getComputedStyle(x).position; if (ps === "fixed" || ps === "sticky") return ps + ":" + String(x.className).split(" ")[0]; } return ""; }; return `${(e.getAttribute("aria-label") || e.textContent || e.className).trim().slice(0, 24)} ← ${String(t.className || t.tagName).slice(0, 30)} ${pos(t)}`; });
  const barra = [...document.querySelectorAll(".ed-barra-73 .btn, .ed-barra-73 .ed-mais-sum, .ed-faixa .btn")].filter(vis).map((e) => Math.round(e.getBoundingClientRect().height));
  return { cobertos: cobertos.slice(0, 4), nCobertos: cobertos.length, lateral: document.documentElement.scrollWidth > w + 1 || (document.querySelector(".content")?.scrollWidth || 0) > (document.querySelector(".content")?.clientWidth || 0) + 1, cortados, pequenos: pequenos.slice(0, 5), nPequenos: pequenos.length, barra };
}, w);
// As sete vistas, cada uma com um nome curto para o relatório.
const VISTAS = [
  ["estrutura", async (p) => { await clicar(p, '[data-action="modo-estrutura"]'); }],
  ["dossie-lista", async (p) => { await clicar(p, '[data-action="modo-resumo"]'); await clicar(p, '[data-action="ed-densidade"][data-v="lista"]'); }],
  ["dossie-cartoes", async (p) => { await clicar(p, '[data-action="modo-resumo"]'); await clicar(p, '[data-action="ed-densidade"][data-v="cards"]'); }],
  ["cursinho-aula", async (p) => { await clicar(p, '[data-action="modo-cursinho"]'); await clicar(p, '[data-action="cur-view"][data-v="aula"]'); }],
  ["cursinho-topico", async (p) => { await clicar(p, '[data-action="modo-cursinho"]'); await clicar(p, '[data-action="cur-view"][data-v="topico"]'); }],
  ["painel", async (p) => { await clicar(p, '[data-action="modo-estrutura"]'); const d = await p.evaluate(() => window.app.store.get().disciplinas[0].id); await p.evaluate((d) => { const b = document.createElement("button"); b.dataset.action = "ir-dossie-disc"; b.dataset.id = d; b.hidden = true; document.querySelector(".content .ed-lista").appendChild(b); b.click(); }, d); await esperar(p, 900); }],
  ["dossie-topico", async (p) => { await p.evaluate(() => window.app.navigate("edital")); await esperar(p, 600); await clicar(p, '[data-action="modo-resumo"]'); await clicar(p, '[data-action="ed-densidade"][data-v="lista"]'); await esperar(p, 300); const n = p.locator(".content .ed-l-nome").first(); if (await n.count()) { await n.click(); await esperar(p, 900); } }],
];

// ── 1. Teclado completo, computador ────────────────────────────────────────────────────────────────
{
  const { ctx, p, erros } = await sessao({ w: 1366, h: 900 });
  await clicar(p, '[data-action="modo-estrutura"]');
  await p.mouse.click(5, 300); // foco fora dos controles, como quem chega à tela
  await p.evaluate(() => { document.activeElement && document.activeElement.blur && document.activeElement.blur(); document.querySelector(".content h1, .content")?.focus?.(); });
  const paradas = [];
  for (let i = 0; i < 60; i++) {
    await p.keyboard.press("Tab");
    const d = await p.evaluate(() => {
      const a = document.activeElement; if (!a || a === document.body) return null;
      const dono = a.closest(".ed-filtro") || a; // no filtro, o anel é o do campo inteiro (.ed-filtro:focus-within)
      const cs = getComputedStyle(dono); const anel = (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== "none");
      return { rot: (a.getAttribute("aria-label") || a.textContent || a.placeholder || a.className).trim().replace(/\s+/g, " ").slice(0, 28), dentro: !!a.closest(".content"), lista: !!a.closest(".ed-lista"), anel, visivel: a.matches(":focus-visible") };
    });
    if (!d) continue;
    paradas.push(d);
    if (d.lista) break;
  }
  const naTela = paradas.filter((x) => x.dentro);
  ok("Teclado: do topo, o Tab chega à lista do Edital passando pelos controles da tela", naTela.length >= 6 && paradas.at(-1)?.lista, naTela.map((x) => x.rot).join(" | "));
  const semAnel = naTela.filter((x) => !x.anel || !x.visivel);
  ok("Teclado: toda parada mostra o foco (anel visível)", semAnel.length === 0, JSON.stringify(semAnel.slice(0, 4)));
  // O ··· da barra pelo teclado.
  await p.locator(".ed-barra-est .ed-mais > summary").focus();
  await p.keyboard.press("Enter"); await esperar(p, 300);
  const aberto = await p.evaluate(() => !!document.querySelector(".ed-barra-est details[open]"));
  await p.keyboard.press("Tab"); await esperar(p, 100);
  const noItem = await p.evaluate(() => !!document.activeElement.closest(".doc-mais-pop"));
  await p.keyboard.press("Escape"); await esperar(p, 300);
  const fechou = await p.evaluate(() => ({ aberto: !!document.querySelector(".ed-barra-est details[open]"), foco: document.activeElement.classList.contains("ed-mais-sum") }));
  ok("Teclado: Enter abre o ···, Tab entra nos itens, Esc fecha e devolve o foco ao ···", aberto && noItem && !fechou.aberto && fechou.foco, JSON.stringify({ aberto, noItem, fechou }));
  // O filtro pelo teclado: escreve, Esc limpa, o foco fica no campo.
  await p.locator(".ed-filtro input").focus(); await p.keyboard.type("contrat"); await esperar(p, 500);
  const filtrado = await p.locator(".edital-estrutura .ed-linha").count();
  await p.keyboard.press("Escape"); await esperar(p, 500);
  const limpo = await p.evaluate(() => ({ v: document.querySelector(".ed-filtro input").value, foco: document.activeElement.matches(".ed-filtro input") }));
  ok("Teclado: o filtro filtra ao digitar e o Esc limpa sem tirar o foco", filtrado >= 1 && limpo.v === "" && limpo.foco, JSON.stringify({ filtrado, limpo }));
  // As vistas trocam pelo teclado (as abas do seletor).
  await p.locator('[data-action="modo-resumo"]').focus(); await p.keyboard.press("Enter"); await esperar(p, 600);
  ok("Teclado: Enter na aba troca a vista e o foco fica na aba (antes caía no começo da página)", await p.evaluate(() => document.activeElement?.getAttribute("data-action") === "modo-resumo" && document.activeElement.getAttribute("aria-selected") === "true"));
  await p.keyboard.press("Tab"); const seguinte = await p.evaluate(() => document.activeElement?.getAttribute("data-action"));
  ok("Teclado: depois de trocar a vista, o Tab segue da aba", seguinte === "modo-cursinho", String(seguinte));
  // Expandir tudo pelo teclado também mantém o foco no botão.
  await p.locator('[data-action="modo-estrutura"]').focus(); await p.keyboard.press("Enter"); await esperar(p, 500);
  const exp = p.locator('[data-action="ed-recolher"], [data-action="ed-expandir"]').first(); const acao = await exp.getAttribute("data-action");
  await exp.focus(); await p.keyboard.press("Enter"); await esperar(p, 600);
  ok("Teclado: «Recolher tudo»/«Expandir tudo» pelo Enter mantém o foco no botão", await p.evaluate((a) => /^ed-(recolher|expandir)$/.test(document.activeElement?.getAttribute("data-action") || "") && document.activeElement.getAttribute("data-action") !== a, acao), acao);
  ok("Sem erro de página (teclado)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── 2. Tablet 768 e celular 390, claro e escuro, pequeno e grande: as sete vistas ─────────────────
for (const cfg of [
  { w: 768, h: 1024, tema: "claro", nome: "tablet-claro" }, { w: 768, h: 1024, tema: "escuro", nome: "tablet-escuro" },
  { w: 390, h: 844, tema: "escuro", nome: "celular-escuro" }, { w: 768, h: 1024, tema: "escuro", nome: "tablet-grande", grande: true },
  { w: 390, h: 844, tema: "claro", nome: "celular-grande", grande: true },
]) {
  const { ctx, p, erros } = await sessao(cfg);
  const falhas = []; const barras = new Set();
  for (const [nome, ir] of VISTAS) {
    await ir(p); await esperar(p, 400);
    const m = await medirTela(p, cfg.w);
    m.barra.forEach((h) => barras.add(h));
    if (m.lateral || m.cortados.length || m.nPequenos || m.nCobertos) falhas.push(`${nome}: ${JSON.stringify({ lateral: m.lateral, cortados: m.cortados.slice(0, 3), pequenos: m.pequenos, cobertos: m.cobertos })}`);
    const tr = await travessoes(p); if (tr.length) falhas.push(`${nome}: travessão ${JSON.stringify(tr.slice(0, 2))}`);
    await p.screenshot({ path: path.join(OUT, `e8-${cfg.nome}-${nome}.png`) });
  }
  ok(`${cfg.nome}: as sete vistas sem rolagem lateral, sem controle cortado, alvo de toque no tamanho (44 px no ✓, ···, seta e pílula) sem cobrir o vizinho, sem travessão`, falhas.length === 0, falhas.join(" || ").slice(0, 600));
  ok(`${cfg.nome}: os controles da barra e da faixa têm uma altura só, de 40 px no toque`, barras.size <= 1 && [...barras].every((h) => h === 40), JSON.stringify([...barras]));
  await p.evaluate(() => window.app.navigate("edital")); await esperar(p, 600); await clicar(p, '[data-action="modo-estrutura"]');
  const regua = (await medirRegua(p, PECAS)).filter((x) => x.pior > TOLERANCIA_PX);
  ok(`${cfg.nome}: régua das peças comuns dentro de ${TOLERANCIA_PX} px`, regua.length === 0, JSON.stringify(regua.slice(0, 2)));
  ok(`Sem erro de página (${cfg.nome})`, erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// V3 (auditoria): a checklist da semana da prova usa o mesmo ✓ do resto do app (checkConcluido), claro e no celular.
for (const cfg of [{ nome: "claro", w: 1366, h: 900 }, { nome: "celular", w: 390, h: 844, tema: "escuro" }]) {
  const { ctx, p, erros } = await sessao(cfg);
  await p.evaluate(() => { const d = new Date(Date.now() + 3 * 86400000); const iso = d.toISOString().slice(0, 10); window.app.store.setConfig({ dataProva: iso }); window.app.navigate("planejamento"); });
  await esperar(p, 900);
  const antes = await p.evaluate(() => { const c = [...document.querySelectorAll(".reta-check-item")]; return { itens: c.length, todosChk: c.length > 0 && c.every((l) => l.querySelector(".chk-concluir[role=checkbox]")), nativo: document.querySelectorAll(".reta-check input[type=checkbox]").length }; });
  const alvo = p.locator(".reta-check-item .chk-concluir").first();
  await alvo.scrollIntoViewIfNeeded(); await alvo.click(); await esperar(p, 500);
  const marcou = await p.evaluate(() => ({ aria: document.querySelector(".reta-check-item .chk-concluir")?.getAttribute("aria-checked"), cnt: document.querySelector(".reta-check-h .cnt")?.textContent, feitos: window.app.store.checklistProva().feitos }));
  await p.locator(".reta-check").screenshot({ path: path.join(OUT, `e8-v3-checklist-${cfg.nome}.png`) });
  await p.locator(".reta-check-item .chk-concluir").first().click(); await esperar(p, 500);
  const desmarcou = await p.evaluate(() => window.app.store.checklistProva().feitos);
  ok(`V3 (auditoria, ${cfg.nome}): a checklist da semana da prova usa o ✓ do app, marca e desmarca`, antes.todosChk && antes.nativo === 0 && marcou.aria === "true" && marcou.feitos === 1 && desmarcou === 0, JSON.stringify({ antes, marcou, desmarcou }));
  ok(`Sem erro de página (V3 ${cfg.nome})`, erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

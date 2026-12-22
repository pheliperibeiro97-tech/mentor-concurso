// Frente 73, E10: capturas dos subitens (M4) e dos estudados (F1). node capturas-subitens-73.mjs <saida> [p|g]
// s1 Estrutura · s2 a lista do «3/9» aberta · s3 todos feitos (✓ do tópico «pronto» e o aviso) · s4 Dossiê
// (linha) · s4b Dossiê (cartões) · s5 dossiê do tópico com «Subitens» · s6 painel da disciplina · s7 o
// balão do anel (só no computador).
import { abrirPerfil } from "./perfil.mjs"; import path from "node:path"; import fs from "node:fs";
import { popular } from "./popular.mjs";
import { montarPequeno, montarGrande } from "./editais-73.mjs";
const APP = "http://localhost:1420"; const SAIDA = process.argv[2]; const SO = process.argv[3] || "";
if (!SAIDA) { console.error("informe a pasta de saída"); process.exit(1); }
fs.mkdirSync(SAIDA, { recursive: true });

// No pequeno, um tópico com o nome como vem no edital do TJSP (as partes separadas por « · »), estudado
// numa sessão; no grande, o 1º tópico de cada disciplina já tem quatro partes.
export function prepararSubitens(edital) {
  const st = window.app.store; const s = st.get();
  const civ = s.disciplinas.find((d) => /Civil/.test(d.nome) && !/Processual/.test(d.nome));
  let alvo;
  if (edital === "p") {
    alvo = st.addTopico(civ.id, "(2) Pessoas naturais · Direitos da personalidade · Ausência · Domicílio · Bens · Fatos jurídicos");
    s.topicos.splice(s.topicos.indexOf(alvo), 1); s.topicos.splice(s.topicos.findIndex((t) => t.disciplinaId === civ.id), 0, alvo);
  } else alvo = s.topicos.find((t) => t.disciplinaId === civ.id && / · /.test(t.nome));
  s.sessoes.push({ id: "ses_cap_sub", topicoId: alvo.id, disciplinaId: civ.id, data: new Date().toISOString().slice(0, 10), tempoSeg: 2400, criadoEm: new Date().toISOString() });
  st.setConfig({});
  return { id: alvo.id, disc: civ.id };
}

async function sessao({ w, h, tema }, edital) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("capsub73-", { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; await p.goto(APP + "/"); await p.waitForTimeout(2500);
  if (edital === "p") { await popular(p); await p.evaluate(montarPequeno); } else await p.evaluate(montarGrande);
  await p.evaluate((tema) => window.app.store.setConfig({ tema }), tema);
  const alvo = await p.evaluate(prepararSubitens, edital);
  await p.evaluate(() => window.app.navigate("edital")); await p.waitForTimeout(1200);
  return { ctx, p, alvo };
}
const clicar = async (p, sel) => { const l = p.locator(sel).first(); try { if (await l.count()) { await l.click({ timeout: 4000 }); await p.waitForTimeout(600); return true; } console.log("  sem", sel); } catch (e) { console.log("  falhou", sel); } return false; };
// Rola até a linha do tópico e deixa espaço embaixo para a lista.
const irLinha = async (p, id, sel = ".ed-linha") => { await p.evaluate(({ id, sel }) => { const l = document.querySelector(`${sel}[data-id="${id}"]`) || document.querySelector(`[data-id="${id}"]`); if (l) l.scrollIntoView({ block: "center" }); }, { id, sel }); await p.waitForTimeout(300); };

const CONFIGS = [
  { nome: "claro", w: 1366, h: 900, tema: "claro" },
  { nome: "escuro", w: 1366, h: 900, tema: "escuro" },
  { nome: "celular", w: 390, h: 844, tema: "claro" },
];
for (const edital of SO ? [SO] : ["p", "g"]) {
  for (const cfg of CONFIGS) {
    const pre = `${edital === "g" ? "grande" : "pequeno"}-${cfg.nome}`;
    const { ctx, p, alvo } = await sessao(cfg, edital);
    const cap = async (n) => { await p.screenshot({ path: path.join(SAIDA, `${pre}-${n}.png`) }); };
    await clicar(p, '[data-action="modo-estrutura"]');
    await p.evaluate((d) => { const g = document.querySelector(`.ed-grupo[data-ed-grupo="e:${d}"]`); if (g && !g.hasAttribute("data-aberta")) g.querySelector("[data-ed-tog]")?.click(); }, alvo.disc);
    await p.waitForTimeout(500);
    if (!(await p.locator(`.ed-linha[data-id="${alvo.id}"]`).count())) await clicar(p, '[data-action="ed-expandir"]');
    await irLinha(p, alvo.id); await cap("s1-estrutura");
    if (await clicar(p, `.ed-sub[data-id="${alvo.id}"] > summary`)) {
      await cap("s2-lista-aberta");
      const itens = p.locator(`.ed-sub[data-id="${alvo.id}"] .ed-sub-item`);
      const n = await itens.count();
      for (let i = 0; i < n; i++) { await itens.nth(i).click(); await p.waitForTimeout(150); }
      await p.waitForTimeout(400); await cap("s3-todos-feitos");
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
    }
    // O balão só abre com o mouse em movimento depois de um clique (N5): passa por um ponto antes.
    if (cfg.w > 560) { await p.mouse.move(700, 160); await p.mouse.move(650, 150); await p.locator(".ed-cob").hover(); await p.waitForTimeout(900); await cap("s7-anel"); await p.mouse.move(5, 5); }
    await clicar(p, '[data-action="modo-resumo"]');
    await clicar(p, '[data-action="ed-densidade"][data-v="lista"]');
    await p.evaluate(() => document.querySelectorAll("[data-action='dossie-expandir']").forEach((b) => b.click())); await p.waitForTimeout(500);
    await irLinha(p, alvo.id); await cap("s4-dossie-linha");
    await clicar(p, '[data-action="ed-densidade"][data-v="cards"]');
    await irLinha(p, alvo.id, ".ddx-card"); await cap("s4b-dossie-cartoes");
    await p.evaluate((id) => document.querySelector(`[data-action="ir-dossie"][data-id="${id}"]`)?.click(), alvo.id); await p.waitForTimeout(900);
    await p.evaluate(() => document.querySelector(".ddx-subitens")?.scrollIntoView({ block: "center" })); await p.waitForTimeout(300);
    await cap("s5-dossie-topico");
    if (await clicar(p, '[data-action="nav-disc"]')) { await p.waitForTimeout(600); await cap("s6-painel"); await irLinha(p, alvo.id); await cap("s6b-painel-linha"); }
    await ctx.close();
    console.log("ok", pre);
  }
}

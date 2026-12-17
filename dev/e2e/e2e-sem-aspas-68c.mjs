// Ponta a ponta (Frente 68, Etapa C: retirada dos «»). node e2e-sem-aspas-68c.mjs <saida>
// Sem IA e sem rede externa (perfil isolado; só localhost). Dados sintéticos SEM «» (popular.mjs + um caderno).
// Percorre as telas principais em 1366 (mouse) e 390 (toque) e falha se aparecer « ou » no texto da tela (inclusive
// texto oculto, como <details> fechado e menus) ou nos atributos aria-label, data-tip, title e placeholder.
// Também confere: Novidades com nomes do app em negrito; Guia sem «»; exemplo do Mentor com aspas; valor
// dinâmico (busca do Caderno) com aspas; diálogo com título de página entre aspas.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const ROTAS = ["hoje", "planejamento", "diagnostico", "mentor", "edital", "documentos", "leiseca", "jurisprudencia", "resumos", "mapas",
  "gravacoes", "pratica", "pratica-ce", "correcao", "simulados", "revisoes", "flashcards", "erros", "config", "ajuda"];

// «» na região: nós de texto (visíveis ou não, sem script/style) + atributos
const varrer = (p, sel = "body") => p.evaluate((s) => {
  const raiz = document.querySelector(s); if (!raiz) return { n: -1, ex: [] };
  const ex = []; let n = 0;
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, { acceptNode: (t) => (t.parentElement && t.parentElement.closest("script,style") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  for (let t = w.nextNode(); t; t = w.nextNode()) { const k = (t.nodeValue.match(/[«»]/g) || []).length; if (k) { n += k; if (ex.length < 4) ex.push(t.nodeValue.trim().slice(0, 90)); } }
  for (const el of raiz.querySelectorAll("*")) for (const a of ["aria-label", "data-tip", "title", "placeholder"]) {
    const v = el.getAttribute(a) || ""; const k = (v.match(/[«»]/g) || []).length; if (k) { n += k; if (ex.length < 4) ex.push(`[${a}] ${v.slice(0, 90)}`); }
  }
  return { n, ex };
}, sel);
const ir = async (p, rota) => { await p.evaluate((r) => { window.app.navigate("hoje"); window.app.navigate(r); }, rota); await p.waitForTimeout(700); };
const fecharModais = async (p) => { for (let i = 0; i < 4 && (await p.locator(".modal-overlay, .mm-overlay").count()); i++) { await p.keyboard.press("Escape"); await p.waitForTimeout(250); } };

async function sessao(w, h, toque, rot) {
  const ctx = await abrirPerfil("e68c-", { channel: CANAL, headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, ...(toque ? { hasTouch: true, isMobile: true } : {}) });
  const rede = []; await ctx.route("**/*", (r) => { const u = r.request().url(); if (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) return r.continue(); rede.push(u); return r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  const ids = await p.evaluate(async () => {
    const s = window.app.store; const c = s.addCaderno("Direito Civil", null);
    const pg = s.addResumo({ titulo: "Cláusula penal", cadernoId: c.id, conteudoHTML: "<p>Pacto acessório.</p>" });
    localStorage.setItem("mentor_caderno_abertos_v1", JSON.stringify([c.id])); localStorage.setItem("mentor_resumos_visao", "caderno");
    await s.gravarAgora(); return { pg: pg.id };
  });
  await p.reload(); await p.waitForTimeout(2000);
  const dados = await varrer(p, "body"); // sanidade: os dados sintéticos não trazem «»
  for (const r of ROTAS) {
    await ir(p, r);
    await p.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; })); await p.waitForTimeout(150);
    const v = await varrer(p);
    ok(`${rot} tela ${r}: sem «» (texto e atributos)`, v.n === 0, v.n ? JSON.stringify(v.ex) : "");
  }
  // Novidades
  await ir(p, "hoje");
  await p.evaluate(() => document.querySelector("[data-novidades]").click()); await p.waitForTimeout(600);
  const nov = await p.evaluate(() => { const el = document.querySelector(".novidades"); return el ? { b: el.querySelectorAll(".nov-lista li b").length, ast: /\*\*/.test(el.textContent), gerar: [...el.querySelectorAll(".nov-lista li b")].some((b) => b.textContent === "Gerar com IA") } : null; });
  const vn = await varrer(p, ".novidades");
  ok(`${rot} Novidades: sem «» e nomes do app em negrito (sem ** à mostra)`, nov && vn.n === 0 && nov.b > 50 && !nov.ast && nov.gerar, JSON.stringify({ ...nov, n: vn.n, ex: vn.ex }));
  await fecharModais(p);
  // Mentor: exemplo no campo da memória com aspas
  await ir(p, "mentor");
  const ph = await p.evaluate(() => (document.querySelector("#mem-texto") || {}).placeholder || "");
  ok(`${rot} Mentor: exemplo da memória entre aspas`, /“trabalho até as 18 h”/.test(ph) && !/[«»]/.test(ph), ph);
  // Caderno: valor dinâmico (busca) e título de página num diálogo
  await ir(p, "resumos"); await p.evaluate(() => { const b = document.querySelector('[data-action="cad-fechar"]'); if (b) b.click(); }); await p.waitForTimeout(300);
  await p.fill(".cad-busca", "zzqq"); await p.waitForTimeout(400);
  const vazio = await p.evaluate(() => (document.querySelector(".cad-vazio") || {}).textContent || "");
  ok(`${rot} Caderno: busca sem resultado cita o termo entre aspas`, vazio.includes("“zzqq”") && !/[«»]/.test(vazio), vazio);
  await p.fill(".cad-busca", ""); await p.waitForTimeout(200);
  await p.evaluate((id) => document.querySelector(`.cad-no-pag[data-id="${id}"]`).click(), ids.pg); await p.waitForSelector("[data-cad-editor]"); await p.waitForTimeout(400);
  const menu = p.locator('.cad-pagina [data-action="cad-pag-menu"], .cad-pagina [data-action="cad-mais"]').first();
  if (await menu.count()) {
    await menu.click(); await p.waitForTimeout(450);
    const tit = await p.evaluate(() => { const m = [...document.querySelectorAll(".modal-overlay .modal, .modal-overlay [role=dialog]")].pop(); return m ? m.textContent.replace(/\s+/g, " ").slice(0, 120) : ""; });
    ok(`${rot} Caderno: diálogo da página com o título entre aspas`, /“Cláusula penal”/.test(tit) && !/[«»]/.test(tit), tit);
    await fecharModais(p);
  }
  ok(`${rot} dados sintéticos sem «» (sanidade)`, dados.n === 0, JSON.stringify(dados.ex));
  ok(`${rot}: sem erro de página e sem rede externa`, !erros.length && !rede.length, JSON.stringify(erros).slice(0, 200));
  await ctx.close();
}
await sessao(1366, 860, false, "1366");
await sessao(390, 844, true, "390");
const falhas = res.filter((l) => l.startsWith("FALHA")).length;
fs.writeFileSync(path.join(OUT, "e2e-sem-aspas-68c.txt"), res.join("\n") + "\n");
console.log(`\n${res.length - falhas} OK, ${falhas} FALHA`);
process.exitCode = falhas ? 1 : 0;

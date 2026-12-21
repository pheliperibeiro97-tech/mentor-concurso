// Tela cheia do leitor de material (pedido do usuário em 21/12/2026): o MESMO leitor, com todas as funções,
// ocupando a tela inteira; alterna com a janela de sempre; lembrado ao reabrir; no celular o botão não aparece
// (o leitor já ocupa a tela). node dev/e2e/e2e-leitor-cheia.mjs <saida>
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { fileURLToPath } from "node:url";
import { popular } from "./popular.mjs";
const APP = process.env.E2E_APP || "http://localhost:1420";
const CANAL = process.env.E2E_CANAL || "msedge";
const aqui = path.dirname(fileURLToPath(import.meta.url));
const PDF = fs.readFileSync(path.join(aqui, "..", "fixtures-office", "prescricao.pdf"));
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

async function sessao({ w, h, tema }) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("cheia-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); if (!(u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:"))) return r.abort(); return r.continue(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  const id = await p.evaluate(({ b64, tema }) => {
    const st = window.app.store; st.setConfig({ tema });
    const pags = ["Prescrição e decadência\n\nA prescrição extingue a pretensão (art. 189 do Código Civil).", "Prazos\n\nA prescrição ocorre em dez anos (art. 205).", "Causas\n\nNão corre a prescrição entre os cônjuges (art. 197, I)."];
    const d = st.addDocumento({ titulo: "Aula 05 · Prescrição e decadência", texto: pags.join("\n\n"), origem: "importado", pdfData: "data:application/pdf;base64," + b64, paginas: pags.map((texto, i) => ({ n: i + 1, texto })) });
    return (d && d.id) || st.get().documentos.find((x) => /Aula 05/.test(x.titulo)).id;
  }, { b64: PDF.toString("base64"), tema });
  await p.waitForTimeout(500);
  return { ctx, p, erros, id };
}
const abrirLeitor = (p, id) => p.evaluate(async (id) => { (await import("/src/leitor.js")).abrirLeitor(window.app, id); }, id).then(() => p.waitForSelector(".leitor-topo", { timeout: 15000 })).then(() => p.waitForTimeout(500));
const medida = (p) => p.evaluate(() => { const r = document.querySelector(".leitor").getBoundingClientRect(); const b = document.querySelector("[data-cheia]"); return { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.left), y: Math.round(r.top), vw: innerWidth, vh: innerHeight, btn: b ? getComputedStyle(b).display !== "none" : false, pressed: b && b.getAttribute("aria-pressed"), rot: b && b.getAttribute("aria-label") }; });
const fechar = async (p) => { await p.click("[data-fechar]").catch(() => {}); await p.waitForTimeout(500); };

{
  const { ctx, p, erros, id } = await sessao({ w: 1600, h: 900, tema: "claro" });
  await p.evaluate(() => { localStorage.removeItem("mentor_leitor_cheia_v1"); localStorage.setItem("mentor_leitor_modo_v1", "texto"); });
  await abrirLeitor(p, id);
  const a = await medida(p);
  ok("padrão: a janela de sempre, com margem (largura máxima 1400)", a.w <= 1400 && a.w < a.vw && a.y > 0 && a.btn && a.pressed === "false" && a.rot === "Tela cheia", JSON.stringify(a));
  await p.screenshot({ path: path.join(OUT, "leitor-janela-1600-claro.png") });
  await p.click("[data-cheia]"); await p.waitForTimeout(400);
  const b = await medida(p);
  ok("Tela cheia: o leitor ocupa a tela inteira", b.w === b.vw && b.h === b.vh && b.x === 0 && b.y === 0 && b.pressed === "true" && b.rot === "Sair da tela cheia", JSON.stringify(b));
  const funcoes = await p.evaluate(() => ["[data-modo=texto]", "[data-modo=pdf]", ".leitor-pag-num", "[data-ver-grifos]", ".leitor-notas", ".leitor-texto"].every((s) => !!document.querySelector(s)));
  ok("Tela cheia: as mesmas funções (Texto/PDF, páginas, grifos e notas)", funcoes);
  // Auditoria R2 (M-N2): no modo Texto a linha não passa de ~80 caracteres, mesmo com a tela toda.
  const col = await p.evaluate(() => { const t = document.querySelector(".leitor-texto"); const cs = getComputedStyle(t); const m = document.createElement("span"); m.style.cssText = "position:absolute;visibility:hidden;width:80ch"; t.appendChild(m); const ch80 = m.getBoundingClientRect().width; m.remove(); const util = t.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); return { util: Math.round(util), ch80: Math.round(ch80), esq: Math.round(parseFloat(cs.paddingLeft)), dir: Math.round(parseFloat(cs.paddingRight)) }; });
  ok("Tela cheia, Texto: a coluna de leitura tem até 80 caracteres e fica no centro", col.util <= col.ch80 + 2 && Math.abs(col.esq - col.dir) <= 2, JSON.stringify(col));
  await p.screenshot({ path: path.join(OUT, "leitor-cheia-1600-claro.png") });
  // Grifar continua funcionando na tela cheia.
  await p.evaluate(() => { const t = document.querySelector(".leitor-texto"); const n = t.firstChild; const r = document.createRange(); r.setStart(n, 0); r.setEnd(n, 23); const s = getSelection(); s.removeAllRanges(); s.addRange(r); t.dispatchEvent(new MouseEvent("mouseup", { bubbles: true })); });
  await p.waitForTimeout(400);
  ok("Tela cheia: selecionar um trecho mostra a barra de grifar", await p.evaluate(() => !document.querySelector(".leitor-barra").hidden));
  await p.evaluate(() => getSelection().removeAllRanges()); await p.waitForTimeout(200);
  // PDF: a página se redesenha na largura nova.
  await p.click("[data-modo=pdf]"); await p.waitForSelector(".leitor-pdf-pag canvas", { timeout: 20000 }); await p.waitForTimeout(800);
  const larguraPdf = () => p.evaluate(() => Math.round(document.querySelector(".leitor-pdf-pag canvas").getBoundingClientRect().width));
  const pdfCheia = await larguraPdf();
  await p.screenshot({ path: path.join(OUT, "leitor-cheia-pdf-1600-claro.png") });
  await p.click("[data-cheia]"); await p.waitForTimeout(1200);
  const pdfJanela = await larguraPdf();
  const c = await medida(p);
  ok("Sair da tela cheia: volta à janela, e o PDF se ajusta à largura menor (na cheia, a página ganha o espaço)", c.w <= 1400 && c.pressed === "false" && pdfJanela < pdfCheia && pdfCheia - pdfJanela >= 250, `PDF ${pdfCheia} → ${pdfJanela} px; ${JSON.stringify(c)}`);
  // Lembrado ao reabrir.
  await p.click("[data-cheia]"); await p.waitForTimeout(300); await fechar(p);
  await p.evaluate(() => localStorage.setItem("mentor_leitor_modo_v1", "texto"));
  await abrirLeitor(p, id);
  const d = await medida(p);
  ok("reabrir: lembra a tela cheia neste aparelho", d.w === d.vw && d.pressed === "true", JSON.stringify(d));
  await p.evaluate(() => window.app.store.setConfig({ tema: "escuro" })); await p.waitForTimeout(400);
  await p.screenshot({ path: path.join(OUT, "leitor-cheia-1600-escuro.png") });
  // Auditoria R2 (L-N5): na tela cheia, o 1º Esc sai dela; o 2º fecha o leitor.
  await p.locator(".leitor-texto").focus().catch(() => {});
  await p.keyboard.press("Escape"); await p.waitForTimeout(500);
  const e1 = await p.evaluate(() => ({ aberto: !!document.querySelector(".leitor"), cheia: !!document.querySelector(".leitor-ov.leitor-cheia") }));
  await p.keyboard.press("Escape"); await p.waitForTimeout(700);
  const e2 = await p.evaluate(() => !!document.querySelector(".leitor"));
  ok("Esc na tela cheia: o 1º sai da tela cheia, o 2º fecha o leitor", e1.aberto && !e1.cheia && !e2, JSON.stringify({ ...e1, depoisDoSegundo: e2 }));
  ok("sem erros de página (computador)", !erros.length, erros.join(" | "));
  await ctx.close();
}
{
  // Auditoria R2 (L-N7): tablet em pé na tela cheia: as notas viram aba e a página fica com a largura toda.
  const { ctx, p, erros, id } = await sessao({ w: 820, h: 1180, tema: "claro" });
  await p.evaluate(() => { localStorage.setItem("mentor_leitor_cheia_v1", "1"); localStorage.setItem("mentor_leitor_modo_v1", "texto"); });
  await abrirLeitor(p, id);
  const t = await p.evaluate(() => { const tx = document.querySelector(".leitor-texto").getBoundingClientRect(); const n = document.querySelector(".leitor-notas"); const ab = document.querySelector(".leitor-abas"); return { texto: Math.round(tx.width), vw: innerWidth, notasOcultas: getComputedStyle(n).display === "none", abas: getComputedStyle(ab).display !== "none" }; });
  ok("tablet em pé, tela cheia: a página ocupa a largura toda e as notas viram aba", t.texto >= t.vw - 4 && t.notasOcultas && t.abas, JSON.stringify(t));
  await p.click('.leitor-abas [data-aba="notas"]'); await p.waitForTimeout(400);
  const t2 = await p.evaluate(() => ({ notas: getComputedStyle(document.querySelector(".leitor-notas")).display !== "none", texto: getComputedStyle(document.querySelector(".leitor-texto") || document.body).display !== "none" && !!document.querySelector(".leitor-texto") }));
  ok("tablet em pé, tela cheia: a aba Notas mostra as notas no lugar da página", t2.notas && !t2.texto, JSON.stringify(t2));
  await p.screenshot({ path: path.join(OUT, "leitor-cheia-820-notas-claro.png") });
  ok("sem erros de página (tablet)", !erros.length, erros.join(" | "));
  await ctx.close();
}
{
  const { ctx, p, erros, id } = await sessao({ w: 390, h: 844, tema: "escuro" });
  await p.evaluate(() => localStorage.setItem("mentor_leitor_cheia_v1", "0"));
  await abrirLeitor(p, id);
  const m = await medida(p);
  ok("celular: o leitor já ocupa a tela e o botão Tela cheia não aparece", !m.btn && m.w === m.vw, JSON.stringify(m));
  await p.screenshot({ path: path.join(OUT, "leitor-390-escuro.png") });
  ok("sem erros de página (celular)", !erros.length, erros.join(" | "));
  await ctx.close();
}
const falhas = res.filter((l) => l.startsWith("FALHA")).length;
fs.writeFileSync(path.join(OUT, "resultado-leitor-cheia.txt"), res.join("\n"));
console.log(`${res.length - falhas} OK, ${falhas} FALHA`);
process.exit(falhas ? 1 : 0);

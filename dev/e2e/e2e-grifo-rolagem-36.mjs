// v0.36.1: grifar no leitor não pode devolver a página ao topo (PDF e Texto). node e2e-grifo-rolagem-36.mjs
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import path from "node:path";
import { fileURLToPath } from "node:url";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const aqui = path.dirname(fileURLToPath(import.meta.url));
const REAL = process.env.PDF_REAL || "C:/Users/User/Downloads/Res_683_2026_CNJ.pdf";
const PDF = fs.readFileSync(fs.existsSync(REAL) ? REAL : path.join(aqui, "..", "fixtures-office", "prescricao.pdf"));
console.log("PDF:", fs.existsSync(REAL) ? REAL : "fixture");
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const ctx = await abrirPerfil("cap-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1000, height: 560 } });
await ctx.route("**/*", (r) => { const u = r.request().url(); return (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) ? r.continue() : r.abort(); });
const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
const b64 = PDF.toString("base64");
const id = await p.evaluate(async (b64) => {
  const st = window.app.store; const s = st.get();
  const t1 = s.topicos.find((t) => t.nome === "Prescrição e decadência"); const d = s.disciplinas.find((x) => x.nome === "Direito Civil");
  const longo = Array.from({ length: 40 }, (_, i) => `Parágrafo ${i + 1}. A prescrição extingue a pretensão e a decadência atinge o direito potestativo, conforme o Código Civil.`).join("\n\n");
  const pags = [longo, "Segunda página curta."];
  return st.addDocumento({ titulo: "Aula rolagem", texto: pags.join("\n\n"), topicoId: t1.id, topicoIds: [t1.id], disciplinaId: d.id, origem: "importado", pdfData: "data:application/pdf;base64," + b64, paginas: pags.map((texto, i) => ({ n: i + 1, texto })) })?.id;
}, b64);
await p.evaluate(async (id) => { const m = await import("/src/leitor.js"); const did = id || window.app.store.get().documentos.find((x) => x.titulo === "Aula rolagem").id; m.abrirLeitor(window.app, did); }, id);
await p.waitForSelector(".leitor"); await p.waitForTimeout(600);
// Vista Texto
const sel = async (seletor) => p.evaluate((s) => { const art = document.querySelector(s); const w = document.createTreeWalker(art, NodeFilter.SHOW_TEXT); let n; const lista = []; while ((n = w.nextNode())) if (n.textContent.trim().length > 40) lista.push(n); return lista.length; }, seletor);
ok("há texto longo para rolar", (await sel(".leitor-texto")) >= 1 && (await p.evaluate(() => { const a = document.querySelector(".leitor-texto"); return a.scrollHeight - a.clientHeight; })) > 300);
await p.evaluate(() => { const a = document.querySelector(".leitor-texto"); a.scrollTop = 400; });
await p.waitForTimeout(150);
const antesT = await p.evaluate(() => document.querySelector(".leitor-texto").scrollTop);
await p.evaluate(() => { const art = document.querySelector(".leitor-texto"); const n = art.firstChild; const i = n.textContent.indexOf("Parágrafo 20."); const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 30); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); art.dispatchEvent(new MouseEvent("mouseup", { bubbles: true })); });
await p.waitForTimeout(500);
await p.click('.leitor-barra [data-cor="amarelo"]'); await p.waitForTimeout(700);
const depoisT = await p.evaluate(() => ({ st: document.querySelector(".leitor-texto").scrollTop, n: document.querySelectorAll(".leitor-texto mark.ann").length }));
ok("Texto: grifar mantém a rolagem", depoisT.n === 1 && Math.abs(depoisT.st - antesT) <= 2 && antesT > 100, `antes ${antesT} · depois ${depoisT.st}`);
// Vista PDF
await p.click('.leitor-modo [data-modo="pdf"]');
await p.waitForSelector(".leitor-pdf-pag .textLayer span", { timeout: 15000 }); await p.waitForTimeout(500);
for (let i = 0; i < 4; i++) { await p.click('[data-zoom="+"]'); await p.waitForTimeout(500); }
await p.waitForSelector(".leitor-pdf-pag .textLayer span"); await p.waitForTimeout(500);
const info = await p.evaluate(() => { const c = document.querySelector(".leitor-pdf"); return { sh: c.scrollHeight, ch: c.clientHeight }; });
ok("PDF com zoom tem o que rolar", info.sh > info.ch + 250, JSON.stringify(info));
// Rola até o último trecho com texto (o PDF real de 2026 não está em toda máquina; o de exemplo é curto e a
// rolagem fixa de 600 px caía numa parte sem texto). Continua exigindo rolagem real (> 100 px).
await p.evaluate(() => { const c = document.querySelector(".leitor-pdf"); const sp = [...document.querySelectorAll(".leitor-pdf-pag .textLayer span")].filter((x) => x.textContent.trim().length > 25).pop(); const y = sp ? sp.getBoundingClientRect().top - c.getBoundingClientRect().top + c.scrollTop : 600; c.scrollTop = Math.max(150, y - 120); });
await p.waitForTimeout(200);
const antesP = await p.evaluate(() => document.querySelector(".leitor-pdf").scrollTop);
const a = await p.evaluate(() => { const c = document.querySelector(".leitor-pdf").getBoundingClientRect(); const s = [...document.querySelectorAll(".leitor-pdf-pag .textLayer span")].find((x) => { const r = x.getBoundingClientRect(); return x.textContent.trim().length > 25 && r.right > c.left + 140 && r.left < c.right - 140 && r.top > c.top + 5 && r.bottom < c.bottom - 5; }); const r = s.getBoundingClientRect(); const x = Math.max(r.left, c.left + 12) + 6; return { x, y: r.top + r.height / 2, x2: Math.min(x + 150, r.right - 6, c.right - 30) }; });
await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(a.x2, a.y, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(500);
await p.click('.leitor-barra [data-cor="verde"]'); await p.waitForTimeout(900);
const depoisP = await p.evaluate(() => ({ st: document.querySelector(".leitor-pdf").scrollTop, n: document.querySelectorAll(".leitor-pdf-grifo").length }));
ok("PDF: grifar mantém a rolagem", depoisP.n >= 1 && Math.abs(depoisP.st - antesP) <= 2 && antesP > 100, `antes ${antesP} · depois ${depoisP.st}`);
// Segundo grifo, cor trocada pelo menu: também não sobe
// Mesma posição de leitura (já > 100 px; o PDF de exemplo não rola até 900): o segundo grifo é na última linha visível.
await p.evaluate(() => { const c = document.querySelector(".leitor-pdf"); c.scrollTop = Math.max(c.scrollTop, 150); });
await p.waitForTimeout(200);
const antes2 = await p.evaluate(() => document.querySelector(".leitor-pdf").scrollTop);
const b = await p.evaluate(() => { const c = document.querySelector(".leitor-pdf").getBoundingClientRect(); const ss = [...document.querySelectorAll(".leitor-pdf-pag .textLayer span")].filter((x) => { const r = x.getBoundingClientRect(); return x.textContent.trim().length > 25 && r.right > c.left + 140 && r.left < c.right - 140 && r.top > c.top + 5 && r.bottom < c.bottom - 5; }); const s = ss[ss.length - 1]; const r = s.getBoundingClientRect(); const x = Math.max(r.left, c.left + 12) + 6; return { x, y: r.top + r.height / 2, x2: Math.min(x + 150, r.right - 6, c.right - 30) }; });
await p.mouse.move(b.x, b.y); await p.mouse.down(); await p.mouse.move(b.x2, b.y, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(500);
await p.click('.leitor-barra [data-cor="vermelho"]'); await p.waitForTimeout(900);
const depois2 = await p.evaluate(() => document.querySelector(".leitor-pdf").scrollTop);
ok("PDF: segundo grifo também mantém a rolagem", Math.abs(depois2 - antes2) <= 2 && antes2 > 100, `antes ${antes2} · depois ${depois2}`);
// Mudar de página começa no topo
await p.click('[data-pag="1"]'); await p.waitForTimeout(900);
ok("página nova começa no topo", (await p.evaluate(() => document.querySelector(".leitor-pdf").scrollTop)) < 5);
ok("sem erro de página", erros.length === 0, erros.join(" | "));
await ctx.close();
const f = res.filter((l) => l.startsWith("FALHA")).length; console.log(`\n${res.length - f} OK, ${f} FALHA`); process.exit(f ? 1 : 0);

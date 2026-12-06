// Ponta a ponta v0.24l: arquivos mistos em «Várias fontes» (sem chave e com IA simulada), avisos
// do que não foi lido, proveniência nos trechos; capturas desktop/celular, claro/escuro.
// node e2e-office.mjs <saida>
import { chromium } from "playwright-core"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
import { fileURLToPath } from "node:url";
const AQUI_E2E = path.dirname(fileURLToPath(import.meta.url));
const PEQ = path.resolve(AQUI_E2E, "..", "fixtures-office"); const GER = path.join(PEQ, ".gerados");
const fx = (n) => (fs.existsSync(path.join(PEQ, n)) ? path.join(PEQ, n) : path.join(GER, n));
const CANAL = process.env.E2E_CANAL || "msedge"; // «chromium» no Linux/CI
const APP = process.env.E2E_APP || "http://localhost:1420";

const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });

const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
let corpoIA = [];
async function abrir({ comChave = false, w = 1366, tema = "claro" } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "of-"));
  const movel = w <= 560;
  const ctx = await chromium.launchPersistentContext(dir, { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: movel ? 844 : 860 }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (u.startsWith("https://generativelanguage.googleapis.com/")) {
      corpoIA.push(r.request().postData() || "");
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: "<h3>Prazos prescricionais</h3><p>Prazo geral de <mark>10 anos</mark> (art. 205, CC).</p><h3>Súmulas</h3><p>Súmula 106 do STJ.</p>" }] } }] }) });
    }
    return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p); await p.reload(); await p.waitForTimeout(2500);
  await p.evaluate(({ comChave, tema }) => { const st = window.app.store; st.setConfig(comChave ? { iaProvider: "gemini", iaKey: "chave-falsa-simulada", tema, mentorPlano: null } : { iaProvider: "", iaKey: "", tema, mentorPlano: null }); }, { comChave, tema });
  await p.waitForTimeout(600);
  return { ctx, p, erros, dir };
}
const fechar = async (a) => { await a.ctx.close(); fs.rmSync(a.dir, { recursive: true, force: true }); };
const limpa = (p) => p.evaluate(() => document.querySelectorAll(".tt, .tooltip, [role=tooltip]").forEach((t) => t.remove()));
const toasts = (p) => p.evaluate(() => [...document.querySelectorAll("#toasts .toast")].map((t) => t.textContent.trim()));
async function abrirEstudio(p) {
  await p.evaluate(() => window.app.navigate("documentos")); await p.waitForTimeout(1100);
  await p.locator('[data-action="gerar-varias"]').first().click(); await p.waitForTimeout(900);
  await p.locator('[data-se="modo"][data-v="varias"]').click().catch(() => {}); await p.waitForTimeout(300);
}
// Planilha-bomba: 60 MB de XML compactados em ~60 KB, declarando 500 bytes (gerada aqui).
import zlib from "node:zlib";
function gerarBomba(destino) {
  const ents = [
    ["xl/workbook.xml", Buffer.from('<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="A" sheetId="1" r:id="rId1"/></sheets></workbook>')],
    ["xl/_rels/workbook.xml.rels", Buffer.from('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>')],
    ["xl/worksheets/sheet1.xml", Buffer.alloc(60 * 1024 * 1024, 32), 500],
  ];
  const loc = [], cen = []; let off = 0;
  for (const [n, d, decl] of ents) {
    const nome = Buffer.from(n), z = zlib.deflateRawSync(d);
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(z.length, 18); l.writeUInt32LE(decl ?? d.length, 22); l.writeUInt16LE(nome.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(z.length, 20); c.writeUInt32LE(decl ?? d.length, 24); c.writeUInt16LE(nome.length, 28); c.writeUInt32LE(off, 42);
    loc.push(l, nome, z); cen.push(c, nome); off += 30 + nome.length + z.length;
  }
  const cd = Buffer.concat(cen), fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(ents.length, 8); fim.writeUInt16LE(ents.length, 10); fim.writeUInt32LE(cd.length, 12); fim.writeUInt32LE(off, 16);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, Buffer.concat([...loc, cd, fim]));
}
gerarBomba(path.join(GER, "bomba.xlsx"));
const MISTOS = ["prazos.xlsx", "bomba.xlsx", "aula-prescricao.pptx", "sumulas.csv", "texto.txt", "cortado.xlsx", "antigo.xls", "corrompido.pptx", "vazio.xlsx"].map((n) => fx(n));

// 1) SEM CHAVE: anexa mistos, vê avisos, organiza sem IA
for (const [w, tema] of [[1366, "claro"], [1366, "escuro"], [390, "claro"], [390, "escuro"]]) {
  const a = await abrir({ w, tema }); const p = a.p; const suf = `${w}-${tema}`;
  await abrirEstudio(p);
  await p.locator('[data-se="arquivos"]').setInputFiles(MISTOS);
  await p.waitForFunction(() => !/Lendo \d+ arquivo/.test(document.body.innerText), null, { timeout: 30000 }); await p.waitForTimeout(600);
  const itens = await p.evaluate(() => [...document.querySelectorAll(".vf-item")].filter((x) => x.closest(".vf-grupo") && /Arquivos do computador/.test(x.closest(".vf-grupo").textContent)).map((x) => ({ t: x.querySelector(".escolha-item-txt").childNodes[0].textContent, sub: (x.querySelector(".escolha-item-desc") || {}).textContent, av: [...x.querySelectorAll(".vf-aviso")].map((v) => v.textContent.trim()), marcado: x.querySelector("input").checked })));
  const t = await toasts(p);
  if (w === 1366 && tema === "claro") {
    ok("mistos: entram xlsx, pptx, csv e txt, já marcados", ["prazos.xlsx", "aula-prescricao.pptx", "sumulas.csv", "texto.txt"].every((n) => itens.some((i) => i.t === n && i.marcado)) && itens.length === 4, itens.map((i) => i.t).join(", "));
    ok("mistos: resumo do que foi lido na linha (abas/linhas, slides, separador)", /4 abas · \d+ linhas/.test(itens.find((i) => i.t === "prazos.xlsx").sub) && /5 slides · notas em 1/.test(itens.find((i) => i.t === "aula-prescricao.pptx").sub) && /separador: ponto e vírgula/.test(itens.find((i) => i.t === "sumulas.csv").sub), itens.map((i) => i.sub).join(" | "));
    ok("avisos na linha do arquivo: fórmulas, gráfico/imagem, slides", itens.find((i) => i.t === "prazos.xlsx").av.some((x) => /resultado salvo/.test(x)) && itens.find((i) => i.t === "prazos.xlsx").av.some((x) => /1 gráfico não lido/.test(x)) && itens.find((i) => i.t === "prazos.xlsx").av.some((x) => /1 imagem não lida \(aba «Gráfico»\)/.test(x)) && itens.find((i) => i.t === "aula-prescricao.pptx").av.some((x) => /1 imagem não lida \(slides 3 e 4\)/.test(x)), JSON.stringify(itens.map((i) => i.av)).slice(0, 300));
    ok("arquivo-bomba recusado com mensagem clara; os outros entram; a janela segue usável", t.some((x) => /bomba\.xlsx: O arquivo se expande demais ao abrir/.test(x)) && !itens.some((i) => i.t === "bomba.xlsx") && itens.length === 4 && await p.locator('[data-se="gerar"]').isEnabled(), t.filter((x) => /bomba/.test(x)).join(" ¶ "));
    ok("problemas: corrompido, cortado, vazio e .xls antigo avisados (toast), sem travar", t.some((x) => /cortado\.xlsx: O arquivo não é/.test(x)) && t.some((x) => /corrompido\.pptx: O arquivo não é/.test(x)) && t.some((x) => /vazio\.xlsx: O arquivo chegou vazio \(0 bytes\)\. Se ele está no OneDrive/.test(x)) && t.some((x) => /antigo\.xls: formato antigo.*\.xlsx/i.test(x)), t.join(" ¶ ").slice(0, 500));
  }
  await p.evaluate(() => document.querySelectorAll("#toasts .toast").forEach((x) => x.remove())); await limpa(p);
  // rola a lista até os arquivos e captura
  await p.evaluate(() => { const g = [...document.querySelectorAll(".vf-grupo")].find((x) => /Arquivos do computador/.test(x.textContent)); g && g.scrollIntoView({ block: "start" }); });
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}/fontes-arquivos-${suf}.png` });
  // organiza sem IA (só os 4 arquivos)
  await p.evaluate(() => { document.querySelectorAll('.vf-item input[data-se="fonte"]').forEach((i) => { if (!i.value.startsWith("arq:") && i.checked) i.click(); }); });
  await p.locator('[data-se="montagem"][data-v="sem-ia"]').click(); await p.waitForTimeout(300);
  await p.locator('[data-se="gerar"]').click(); await p.waitForTimeout(2500);
  const pg = await p.evaluate(() => { const r = window.app.store.get().resumos.filter((x) => x.origem && x.origem.tipo === "organizado").pop(); return r ? { h: r.conteudoHTML, rel: (r.origem.relatorio || {}).linhas || [] } : null; });
  if (w === 1366 && tema === "claro") {
    ok("sem chave: «Organizar sem IA» cria a página", !!pg);
    ok("proveniência: aba com intervalo de linhas, slide e arquivo", pg && /prazos\.xlsx · aba «Prazos» · linhas 1 a 6/.test(pg.h) && /aula-prescricao\.pptx · slide 2/.test(pg.h) && /sumulas\.csv · linhas 1 a \d/.test(pg.h) && /texto\.txt/.test(pg.h), pg && (pg.h.match(/<i>[^<]+<\/i>/g) || []).slice(0, 12).join(" | "));
    ok("relatório da página diz o que não foi lido nos arquivos", pg && pg.rel.some((l) => /prazos\.xlsx:.*gráfico/.test(l)) && pg.rel.some((l) => /aula-prescricao\.pptx:.*1 imagem não lida \(slides 3 e 4\)/.test(l)), pg && pg.rel.slice(-3).join(" ¶ ").slice(0, 400));
  }
  await p.evaluate(() => document.querySelectorAll("#toasts .toast").forEach((x) => x.remove()));
  await p.locator(".cad-como-feito > summary").click().catch(() => {}); await p.waitForTimeout(300); await limpa(p);
  await p.screenshot({ path: `${OUT}/pagina-arquivos-${suf}.png` });
  ok(`[${suf}] sem erros de JavaScript; sem rolagem lateral`, !a.erros.length && !(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), a.erros.join(" | "));
  await fechar(a);
}

// 2) COM IA (simulada): o que vai para a IA leva a origem; o «Como foi feito» diz o que não foi lido
{
  corpoIA = [];
  const a = await abrir({ comChave: true }); const p = a.p;
  await abrirEstudio(p);
  await p.locator('[data-se="arquivos"]').setInputFiles(["prazos.xlsx", "aula-prescricao.pptx", "sumulas.csv"].map((n) => fx(n)));
  await p.waitForFunction(() => !/Lendo \d+ arquivo/.test(document.body.innerText), null, { timeout: 30000 }); await p.waitForTimeout(500);
  await p.evaluate(() => { document.querySelectorAll('.vf-item input[data-se="fonte"]').forEach((i) => { if (!i.value.startsWith("arq:") && i.checked) i.click(); }); });
  await p.locator('[data-se="montagem"][data-v="ia"]').click(); await p.waitForTimeout(300);
  await p.locator('[data-se="gerar"]').click();
  await p.waitForFunction(() => !document.querySelector(".is-generating"), null, { timeout: 60000 }); await p.waitForTimeout(2000);
  const enviado = corpoIA.join("\n");
  ok("IA: o texto enviado leva a origem de cada trecho", /prazos\.xlsx · aba «Prazos» · linhas 1 a 6/.test(enviado) && /aula-prescricao\.pptx · slide 1/.test(enviado) && /sumulas\.csv · linhas/.test(enviado), `${corpoIA.length} pedidos`);
  ok("IA: planilha chega como linhas com nome de coluna", /Linha 2 · Instituto: Prescrição geral/.test(enviado));
  const r = await p.evaluate(() => { const x = window.app.store.get().resumos.filter((y) => y.origem && y.origem.tipo === "ia-sintese").pop(); return x ? (x.origem.relatorio || {}).linhas || [] : null; });
  ok("IA: «Como foi feito» lista o que não foi lido nos arquivos", r && r.some((l) => /Leitura dos arquivos: prazos\.xlsx/.test(l)) && r.some((l) => /aula-prescricao\.pptx/.test(l)), r && r.slice(-2).join(" ¶ ").slice(0, 300));
  ok("IA: sem erros de JavaScript", !a.erros.length, a.erros.join(" | "));
  await fechar(a);
}
console.log(`\n${res.filter((l) => l.startsWith("OK")).length} OK, ${res.filter((l) => l.startsWith("FALHA")).length} FALHA`);

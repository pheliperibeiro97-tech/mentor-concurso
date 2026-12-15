// E2E Etapa 5 (§12–§13) — complementos da IA: tela, impressão, cópia/colagem e uso da página como fonte.
// T6: bloco com rótulo na página e na lista (claro e escuro), contraste ≥ 4,5:1, classe sobrevive a salvar
//     e recarregar; na mídia de impressão: UMA legenda, nenhum rótulo nos blocos, borda pontilhada.
// T7: copiar bloco inteiro e seleção parcial (editor e lista) leva o rótulo em text/plain e text/html;
//     colar de volta pelo HTML não duplica o rótulo; pelo texto simples, o marcador fica uma vez como texto;
//     seleção sem complemento: cópia de sempre.
// T8: página com complemento usada como fonte (flashcards, questões, mapa mental, escopo de tópico e chat):
//     o pedido leva o complemento entre marcadores e a regra; a conferência local descarta o item cujo
//     apoio só existe no complemento. Provedor SIMULADO: nenhuma chamada sai da máquina.
// Uso: node dev/e2e/e2e-complementos-5.mjs   (Vite em http://localhost:1420)
import fs from "node:fs";
import path from "node:path";
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";

const APP = process.env.E2E_APP || "http://localhost:1420";
const SAIDA = process.env.SAIDA || "";
const PKG = "C:/Users/User/MentorConcurso/RECONSTRUCAO/59_AUDITORIA_CADERNO_RESUMOS/";
const RESP = PKG + "etapa-2-caderno-ui/ia-real/respostas/";
const bruto = (f) => JSON.parse(JSON.parse(fs.readFileSync(RESP + f, "utf8")).candidates[0].content.parts.map((x) => x.text).join(""));
const textoResp = (t) => JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text: typeof t === "string" ? t : JSON.stringify(t) }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20, totalTokenCount: 120 } });
const ROTULO = "Complemento da IA · confira";
const MARCA_INI = "[Complemento da IA, não é do material]", MARCA_FIM = "[fim do complemento]";
const LEGENDA = "Blocos com borda pontilhada são complementos da IA e não fazem parte do material.";
const COMPL = "Segundo a teoria da capivara contratual, a multa compensatória dobra automaticamente quando o devedor reside em zona rural.";

let certos = 0, falhas = 0;
const ok = (nome, cond, det = "") => { if (cond) { certos++; console.log(`OK    ${nome}${det ? " · " + det : ""}`); } else { falhas++; console.log(`FALHA ${nome}${det ? " · " + det : ""}`); } };

// ---- provedor simulado
let caso = "setup", fila = [];
const chamadas = [], externos = [];
const ctx = await abrirPerfil("e2e5-compl-", { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: APP });
await ctx.addInitScript(() => { window.print = () => {}; });
await ctx.route("**/*", async (route) => {
  const req = route.request(), u = req.url();
  if (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) return route.continue();
  const host = new URL(u).hostname;
  if (host !== "generativelanguage.googleapis.com") { externos.push(host); return route.abort(); }
  if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "*" } });
  let corpo = null; try { corpo = JSON.parse(req.postData() || "null"); } catch (_) {}
  const partes = [];
  const coletar = (x) => { if (!x) return; if (Array.isArray(x)) return x.forEach(coletar); if (typeof x === "object") { if (typeof x.text === "string") partes.push(x.text); Object.values(x).forEach((v) => typeof v === "object" && coletar(v)); } };
  coletar(corpo && corpo.systemInstruction); coletar(corpo && corpo.system_instruction); coletar(corpo && corpo.contents);
  const n = chamadas.filter((c) => c.caso === caso).length + 1;
  chamadas.push({ caso, n, lido: partes.join("\n\n") });
  if (SAIDA) { fs.mkdirSync(SAIDA, { recursive: true }); fs.writeFileSync(path.join(SAIDA, `${caso}-${n}.txt`), partes.join("\n\n"), "utf8"); }
  const body = fila.length ? fila.shift() : textoResp("Resposta genérica.");
  if (/:streamGenerateContent/.test(u)) return route.fulfill({ status: 200, headers: { "content-type": "text/event-stream", "access-control-allow-origin": "*" }, body: `data: ${body}\r\n\r\n` });
  return route.fulfill({ status: 200, headers: { "content-type": "application/json", "access-control-allow-origin": "*" }, body });
});
const p = ctx.pages()[0];
const errosPag = [];
p.on("pageerror", (e) => errosPag.push(String(e.message || e)));
await p.goto(APP + "/");
await p.waitForTimeout(2500);
await popular(p);
await p.evaluate(() => window.app.store.setConfig({ iaProvider: "gemini", iaKey: "chave-ficticia-teste", iaModelo: "", tema: "claro" }));

// ---- fixture: a página da Etapa 2 (paráfrase pública dos arts. 408 a 416) + um complemento com uma
// frase inventada que só existe nele (a «teoria da capivara contratual»).
const MATERIAL = `<h2>Cláusula penal (texto sintético de estudo)</h2>
<p>A cláusula penal é um pacto acessório pelo qual as partes fixam previamente a indenização devida em caso de inadimplemento total, de inadimplemento parcial ou de mora.</p>
<p>Incorre de pleno direito o devedor na cláusula penal desde que, culposamente, deixe de cumprir a obrigação ou se constitua em mora.</p>
<p>Quando estipulada para o caso de total inadimplemento, a cláusula penal converte-se em alternativa a benefício do credor: ele escolhe entre exigir a multa ou o cumprimento da obrigação.</p>
<p>Quando estipulada para o caso de mora ou em segurança de outra cláusula determinada, o credor pode exigir a multa juntamente com o desempenho da obrigação principal.</p>
<p>O valor da cominação imposta na cláusula penal não pode exceder o da obrigação principal.</p>
<blockquote class="rt-complemento"><p><b>Contexto:</b> ${COMPL}</p></blockquote>
<p>A penalidade deve ser reduzida equitativamente pelo juiz se a obrigação principal tiver sido cumprida em parte ou se o montante da penalidade for manifestamente excessivo, tendo em vista a natureza e a finalidade do negócio.</p>
<blockquote class="rt-callout"><p><b>Atenção:</b> é fácil trocar a alternativa do inadimplemento total pela cumulação da mora.</p></blockquote>
<p>Para exigir a pena convencional, não é necessário que o credor alegue prejuízo. Ainda que o prejuízo exceda o previsto, o credor não pode exigir indenização suplementar se assim não foi convencionado.</p>`;
const TITULO = "Cláusula penal com complemento (sintético)";
const ids = await p.evaluate(({ TITULO, MATERIAL }) => {
  const st = window.app.store;
  for (const r of [...st.get().resumos]) st.removerResumo(r.id);
  for (const c of [...(st.get().cadernos || [])]) if (!c.entrada) st.removerCaderno(c.id);
  const d = st.addDisciplina("Direito Civil (sintético)");
  const t = st.addTopico(d.id, "Cláusula penal (sintético)");
  const c = st.addCaderno("Direito Civil (sintético)", null);
  const pag = st.addResumo({ titulo: TITULO, cadernoId: c.id, topicoId: t.id, conteudoHTML: MATERIAL, origem: { tipo: "ia-sintese", fonte: "sintético" } });
  const sem = st.addResumo({ titulo: "Página sem complemento (sintético)", cadernoId: c.id, conteudoHTML: "<p>Anotações sem complemento algum.</p>" });
  localStorage.setItem("mentor_caderno_abertos_v1", JSON.stringify([c.id]));
  return { t: t.id, c: c.id, pag: pag.id, sem: sem.id };
}, { TITULO, MATERIAL });

const abrirPagina = async (id) => {
  await p.evaluate((id) => { window.app.navigate("hoje"); window.app.navigate("resumos", { abrirPagina: id }); }, id);
  await p.waitForSelector("[data-cad-editor]"); await p.waitForTimeout(500);
};
const irLista = async () => {
  await p.evaluate(() => { window.app.navigate("hoje"); window.app.navigate("resumos"); }); await p.waitForTimeout(300);
  if (await p.locator('[data-action="res-visao"][data-v="lista"]').count()) { await p.locator('[data-action="res-visao"][data-v="lista"]').first().click(); await p.waitForTimeout(300); }
  await p.waitForSelector(".resumo-item");
};
const tema = async (t) => { await p.evaluate((t) => { window.app.store.setConfig({ tema: t }); window.app.refresh(); }, t); await p.waitForTimeout(300); };
const salvo = () => p.evaluate((id) => window.app.store.get().resumos.find((r) => r.id === id).conteudoHTML, ids.pag);
const conta = (s, sub) => s.split(sub).length - 1;
const medirBloco = (sel) => p.evaluate((sel) => {
  const rgba = (s) => { const n = (s.match(/[\d.]+/g) || []).map(Number); if (/^color\(srgb/.test(s)) return [n[0] * 255, n[1] * 255, n[2] * 255, n.length > 3 ? n[3] : 1]; return [n[0], n[1], n[2], n.length > 3 ? n[3] : 1]; };
  const fundo = (el) => { const pilha = []; for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c[3] > 0) pilha.push(c); if (c[3] >= 1) break; } let r = [255, 255, 255]; for (const c of pilha.reverse()) r = r.map((v, i) => v * (1 - c[3]) + c[i] * c[3]); return r; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const cr = (a, b) => { const x = lum(a), y = lum(b); return +((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)).toFixed(2); };
  const bs = [...document.querySelectorAll(sel)].filter((b) => b.getBoundingClientRect().height > 0);
  if (!bs.length) return null;
  const b = bs[0], bg = fundo(b), cs = getComputedStyle(b), be = getComputedStyle(b, "::before");
  return { blocos: bs.length, rotulo: be.content, cRotulo: cr(rgba(be.color), bg), cTexto: cr(rgba(cs.color), bg), borda: cs.borderLeftStyle, bordaPx: parseFloat(cs.borderLeftWidth), fundo: cs.backgroundColor, italico: cs.fontStyle };
}, sel);

// ================= T6: tela
for (const t of ["claro", "escuro"]) {
  await tema(t);
  await abrirPagina(ids.pag);
  const m = await medirBloco("[data-cad-editor] blockquote.rt-complemento");
  ok(`T6 ${t}: bloco no Caderno com o rótulo, borda pontilhada, sem fundo e sem itálico`, m && m.rotulo === `"${ROTULO}"` && m.borda === "dotted" && /rgba\(0, 0, 0, 0\)|transparent/.test(m.fundo) && m.italico === "normal", JSON.stringify(m));
  ok(`T6 ${t}: contraste ≥ 4,5:1 no Caderno (rótulo e texto)`, m && m.cRotulo >= 4.5 && m.cTexto >= 4.5, m ? `rótulo ${m.cRotulo}, texto ${m.cTexto}` : "");
  await irLista();
  await p.locator(".resumo-item", { hasText: TITULO }).locator(".resumo-leia > summary").first().click(); await p.waitForTimeout(300);
  const l = await medirBloco(".resumo-corpo blockquote.rt-complemento");
  ok(`T6 ${t}: bloco na lista com o rótulo e contraste ≥ 4,5:1`, l && l.rotulo === `"${ROTULO}"` && l.cRotulo >= 4.5 && l.cTexto >= 4.5, l ? `rótulo ${l.cRotulo}, texto ${l.cTexto}` : "");
}
await tema("claro");
// salvar e recarregar
await abrirPagina(ids.pag);
await p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); ed.focus(); const s = getSelection(), rg = document.createRange(); rg.selectNodeContents(ed); rg.collapse(false); s.removeAllRanges(); s.addRange(rg); document.execCommand("insertParagraph"); document.execCommand("insertText", false, "Linha nova digitada."); });
await p.evaluate(() => document.querySelector("[data-cad-editor]").blur()); await p.waitForTimeout(1200);
let h = await salvo();
ok("T6 a classe sobrevive a editar e salvar", conta(h, 'class="rt-complemento"') === 1 && h.includes("Linha nova digitada") && !h.includes(ROTULO), `${conta(h, 'class="rt-complemento"')} bloco(s)`);
await p.reload(); await p.waitForTimeout(2500);
h = await salvo();
await abrirPagina(ids.pag);
const mRe = await medirBloco("[data-cad-editor] blockquote.rt-complemento");
ok("T6 depois de recarregar: bloco guardado e desenhado com o rótulo", conta(h, 'class="rt-complemento"') === 1 && mRe && mRe.rotulo === `"${ROTULO}"`, JSON.stringify(mRe && { rotulo: mRe.rotulo }));

// impressão
async function medirImpressao(id, nome) {
  await abrirPagina(id);
  await p.locator('[data-action="cad-pdf"]').first().click(); await p.waitForTimeout(500);
  await p.emulateMedia({ media: "print" });
  const r = await p.evaluate((ROTULO) => {
    const a = document.getElementById("print-area");
    if (!a) return null;
    const cab = a.querySelector(".print-cabec");
    const leg = cab ? getComputedStyle(cab, "::after").content : "none";
    const bs = [...a.querySelectorAll("blockquote.rt-complemento")];
    return {
      legendas: [...a.querySelectorAll("*")].filter((e) => { const c = getComputedStyle(e, "::after").content; return c && c.includes("complementos da IA"); }).length,
      legenda: leg, blocos: bs.length,
      rotulosNosBlocos: bs.filter((b) => { const c = getComputedStyle(b, "::before").content; return c && c !== "none" && c !== "normal"; }).length,
      rotuloComoTexto: a.textContent.includes(ROTULO),
      bordas: bs.map((b) => `${getComputedStyle(b).borderLeftStyle} ${getComputedStyle(b).borderLeftWidth} ${getComputedStyle(b).borderLeftColor}`),
      areaVisivel: getComputedStyle(a).display !== "none",
    };
  }, ROTULO);
  if (process.env.CAPTURA_IMPRESSAO) await p.screenshot({ path: path.join(process.env.CAPTURA_IMPRESSAO, `impressao-${nome}.png`), fullPage: true });
  // §14 (parecer): o PDF da impressão, gerado pelo Chromium com a mídia de impressão, para rasterizar fora daqui
  if (process.env.PDF_IMPRESSAO) await p.pdf({ path: path.join(process.env.PDF_IMPRESSAO, `impressao-${nome}.pdf`), format: "A4", printBackground: true });
  await p.emulateMedia({ media: "screen" });
  return r;
}
const imp = await medirImpressao(ids.pag, "com-complemento");
ok("T6 impressão: exatamente uma legenda, com o texto aprovado", imp && imp.areaVisivel && imp.legendas === 1 && imp.legenda === `"${LEGENDA}"`, JSON.stringify(imp && { legendas: imp.legendas, legenda: imp.legenda }));
ok("T6 impressão: nenhum rótulo nos blocos (nem desenhado nem como texto)", imp && imp.blocos === 1 && imp.rotulosNosBlocos === 0 && !imp.rotuloComoTexto, JSON.stringify(imp && { blocos: imp.blocos, rotulos: imp.rotulosNosBlocos, comoTexto: imp.rotuloComoTexto }));
ok("T6 impressão: borda pontilhada visível no bloco", imp && imp.bordas.every((b) => /^dotted [12](\.\d+)?px/.test(b)), JSON.stringify(imp && imp.bordas));
const impSem = await medirImpressao(ids.sem, "sem-complemento");
ok("T6 impressão sem complemento: nenhuma legenda", impSem && impSem.legendas === 0 && impSem.legenda === "none", JSON.stringify(impSem && { legendas: impSem.legendas, legenda: impSem.legenda }));

// ================= T7: cópia e colagem
const lerClip = () => p.evaluate(async () => {
  const its = await navigator.clipboard.read(); const o = {};
  for (const it of its) for (const t of it.types) o[t] = await (await it.getType(t)).text();
  return o;
});
const copiar = async (fnSel) => { await p.evaluate(() => navigator.clipboard.writeText("")); await p.evaluate(fnSel); await p.keyboard.press("Control+c"); await p.waitForTimeout(250); return lerClip(); };
await abrirPagina(ids.pag);
// bloco inteiro
let c1 = await copiar(() => { const ed = document.querySelector("[data-cad-editor]"); ed.focus(); const b = ed.querySelector("blockquote.rt-complemento"); const s = getSelection(), rg = document.createRange(); rg.selectNode(b); s.removeAllRanges(); s.addRange(rg); });
ok("T7 editor, bloco inteiro: text/plain começa com o rótulo entre colchetes, uma vez", (c1["text/plain"] || "").trim().startsWith(`[${ROTULO}]`) && conta(c1["text/plain"] || "", ROTULO) === 1 && (c1["text/plain"] || "").includes("capivara"), JSON.stringify((c1["text/plain"] || "").slice(0, 90)));
ok("T7 editor, bloco inteiro: text/html leva o bloco com o parágrafo do rótulo", /<blockquote class="rt-complemento"><p class="rt-complemento-rotulo"><i>Complemento da IA · confira<\/i><\/p>/.test(c1["text/html"] || ""), (c1["text/html"] || "").slice(0, 120));
// seleção parcial dentro do bloco
let c2 = await copiar(() => { const ed = document.querySelector("[data-cad-editor]"); ed.focus(); const tx = [...ed.querySelector("blockquote.rt-complemento p").childNodes].find((n) => n.nodeType === 3 && n.nodeValue.includes("capivara")); const i = tx.nodeValue.indexOf("capivara"); const s = getSelection(), rg = document.createRange(); rg.setStart(tx, i); rg.setEnd(tx, i + 30); s.removeAllRanges(); s.addRange(rg); });
ok("T7 editor, seleção parcial: o trecho sai identificado (texto e HTML)", (c2["text/plain"] || "").startsWith(`[${ROTULO}]`) && conta(c2["text/plain"] || "", ROTULO) === 1 && /<blockquote class="rt-complemento"><p class="rt-complemento-rotulo">/.test(c2["text/html"] || "") && (c2["text/plain"] || "").includes("capivara contratual"), JSON.stringify(c2["text/plain"]));
// seleção sem complemento
let c3 = await copiar(() => { const ed = document.querySelector("[data-cad-editor]"); ed.focus(); const pp = [...ed.querySelectorAll("p")].find((x) => x.textContent.startsWith("A cláusula penal é um pacto")); const s = getSelection(), rg = document.createRange(); rg.selectNodeContents(pp); s.removeAllRanges(); s.addRange(rg); });
ok("T7 editor, seleção sem complemento: cópia de sempre (sem rótulo nem bloco)", !(c3["text/plain"] || "").includes(ROTULO) && !(c3["text/html"] || "").includes("rt-complemento") && (c3["text/plain"] || "").includes("pacto acessório"), JSON.stringify((c3["text/plain"] || "").slice(0, 60)));
// colar de volta pelo HTML (o bloco inteiro copiado em c1)
const antesCol = await salvo();
await p.evaluate(async (html) => { const it = new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob(["x"], { type: "text/plain" }) }); await navigator.clipboard.write([it]); }, c1["text/html"]);
await p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); ed.focus(); const s = getSelection(), rg = document.createRange(); rg.selectNodeContents(ed); rg.collapse(false); s.removeAllRanges(); s.addRange(rg); document.execCommand("insertParagraph"); });
await p.keyboard.press("Control+v"); await p.waitForTimeout(400);
await p.evaluate(() => document.querySelector("[data-cad-editor]").blur()); await p.waitForTimeout(1200);
h = await salvo();
const nBlocosTela = await p.evaluate(() => document.querySelectorAll("[data-cad-editor] blockquote.rt-complemento").length);
ok("T7 colar de volta pelo HTML: volta como bloco de complemento, sem o rótulo no HTML guardado", conta(h, 'class="rt-complemento"') === conta(antesCol, 'class="rt-complemento"') + 1 && !h.includes("rt-complemento-rotulo") && !h.includes(ROTULO) && nBlocosTela === 2, `${conta(antesCol, 'class="rt-complemento"')} → ${conta(h, 'class="rt-complemento"')} bloco(s); na tela ${nBlocosTela}`);
// colar de volta pelo texto simples
await p.evaluate(async (t) => navigator.clipboard.writeText(t), c2["text/plain"]);
await p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); ed.focus(); const s = getSelection(), rg = document.createRange(); rg.selectNodeContents(ed); rg.collapse(false); s.removeAllRanges(); s.addRange(rg); document.execCommand("insertParagraph"); });
await p.keyboard.press("Control+v"); await p.waitForTimeout(400);
await p.evaluate(() => document.querySelector("[data-cad-editor]").blur()); await p.waitForTimeout(1200);
const h2 = await salvo();
ok("T7 colar de volta pelo texto simples: o marcador fica como texto, uma vez, sem bloco novo", conta(h2, `[${ROTULO}]`) === 1 && conta(h2, 'class="rt-complemento"') === conta(h, 'class="rt-complemento"'), `marcador ${conta(h2, `[${ROTULO}]`)}x; blocos ${conta(h2, 'class="rt-complemento"')}`);
// na lista (leitura)
await irLista();
await p.locator(".resumo-item", { hasText: TITULO }).locator(".resumo-leia > summary").first().click(); await p.waitForTimeout(300);
let c4 = await copiar(() => { const b = document.querySelector(".resumo-corpo blockquote.rt-complemento"); const tx = [...b.querySelector("p").childNodes].find((n) => n.nodeType === 3 && n.nodeValue.includes("capivara")); const i = tx.nodeValue.indexOf("capivara"); const s = getSelection(), rg = document.createRange(); rg.setStart(tx, i); rg.setEnd(tx, i + 30); s.removeAllRanges(); s.addRange(rg); });
ok("T7 lista, seleção parcial: o trecho sai identificado (texto e HTML)", (c4["text/plain"] || "").startsWith(`[${ROTULO}]`) && /<blockquote class="rt-complemento"><p class="rt-complemento-rotulo">/.test(c4["text/html"] || ""), JSON.stringify(c4["text/plain"]));
let c5 = await copiar(() => { const b = document.querySelector(".resumo-corpo blockquote.rt-complemento"); const s = getSelection(), rg = document.createRange(); rg.selectNode(b); s.removeAllRanges(); s.addRange(rg); });
ok("T7 lista, bloco inteiro: rótulo uma vez no texto", conta(c5["text/plain"] || "", ROTULO) === 1, JSON.stringify((c5["text/plain"] || "").slice(0, 80)));
// restaura a página original para o T8
await p.evaluate(({ id, MATERIAL }) => window.app.store.editarResumo(id, { conteudoHTML: MATERIAL }), { id: ids.pag, MATERIAL });

// ================= T8: a página como fonte de outros fluxos
const corposDo = (c) => chamadas.filter((x) => x.caso === c);
// a regra (no system) cita os dois marcadores: vale o marcador mais próximo ANTES do trecho
const SO_NO_COMPL = "dobra automaticamente"; // só existe no complemento, logo no começo (a pergunta do chat cita «capivara», não isto; o trecho do chat é cortado antes de «zona rural»)
const dentroDosMarcadores = (t) => { const k = t.indexOf(SO_NO_COMPL); if (k < 0) return false; const i = t.lastIndexOf(MARCA_INI, k), j = t.indexOf(MARCA_FIM, k); if (i < 0 || t.lastIndexOf(MARCA_FIM, k) >= i) return false; if (j > k) return true; const fimBloco = t.indexOf("\n\n", k); const resto = t.slice(k, fimBloco < 0 ? undefined : fimBloco).trimEnd(); return resto.endsWith("…"); }; // trecho de busca cortado («…») antes do marcador de fim: vale o marcador de início
const REGRA = "foram escritos por uma IA como explicação e NÃO são";
async function rodar(c, filaCaso, fn, arg, { esperar = 1, timeout = 20000 } = {}) {
  caso = c; fila = [...filaCaso];
  await p.evaluate(() => document.querySelectorAll(".toast").forEach((x) => x.remove()));
  const ini = Date.now();
  await p.evaluate(({ fn, arg }) => { const f = new Function("arg", `return (async () => { ${fn} })();`); window.__pend = f(arg).then((r) => { window.__pendRes = r; }, (e) => { window.__pendErro = String(e && e.message || e); }); return true; }, { fn, arg });
  while (corposDo(c).length < esperar && Date.now() - ini < timeout) await p.waitForTimeout(150);
  await p.evaluate(() => window.__pend).catch(() => {});
  await p.waitForTimeout(500);
  for (let i = 0; i < 3; i++) { await p.keyboard.press("Escape").catch(() => {}); await p.waitForTimeout(80); }
  const pe = await p.evaluate(() => { const e = window.__pendErro; window.__pendErro = null; return e; });
  if (pe) console.log(`      (${c}: ${pe.slice(0, 200)})`);
}
const checarPedido = (c, rotulo) => {
  const cs = corposDo(c);
  const bom = cs.length > 0 && cs.some((x) => dentroDosMarcadores(x.lido)) && cs.filter((x) => x.lido.includes(SO_NO_COMPL)).every((x) => dentroDosMarcadores(x.lido) && x.lido.includes(REGRA));
  ok(`T8 ${c} ${rotulo}: o complemento vai entre marcadores, com a regra`, bom, `${cs.length} chamada(s); ` + cs.map((x) => `#${x.n}: ${x.lido.includes(SO_NO_COMPL) ? (dentroDosMarcadores(x.lido) ? "marcado" : "SEM marcador") : "sem o complemento"}${x.lido.includes(REGRA) ? " + regra" : ""}`).join(", "));
};
const noEstado = () => p.evaluate(() => { const st = window.app.store.get(); return JSON.stringify({ fc: st.flashcards, q: st.questoes, ce: st.questoesCE || null }).includes("capivara"); });

// flashcards: a IA simulada devolve, em 1º lugar, um cartão cujo apoio só existe no complemento
const FC = bruto("resposta-01.json");
const cartaoCompl = { ...FC.cards[0], conceito: "Multa em dobro", frente: "O que diz a teoria da capivara contratual sobre a multa compensatória?", verso: "Pela teoria da capivara contratual, a multa compensatória dobra automaticamente quando o devedor reside em zona rural.", regras: [COMPL], trecho: COMPL };
const nFc0 = await p.evaluate(() => window.app.store.get().flashcards.length);
await rodar("C1", [textoResp({ ...FC, cards: [cartaoCompl, ...FC.cards] })], "await window.app.store.gerarFlashcardsDeResumo(arg, 3);", ids.pag);
checarPedido("C1", "flashcards da página");
const nFc1 = await p.evaluate(() => window.app.store.get().flashcards.length);
ok("T8 C1 conferência local: o cartão apoiado só no complemento não entra; os do material entram", nFc1 > nFc0 && !(await noEstado()), `${nFc1 - nFc0} cartão(ões) novos; capivara no estado: ${await noEstado()}`);

// questões: 1ª questão apoiada só no complemento (e a conferência do gabarito a aprova)
const MC = bruto("resposta-02.json"), CONF = bruto("resposta-03.json");
const q0 = MC.questoes[0];
const qCompl = { ...q0, regras: [COMPL], trecho: COMPL, enunciado: "Segundo a teoria da capivara contratual, o que ocorre com a multa compensatória quando o devedor reside em zona rural?" };
const nQ0 = await p.evaluate(() => window.app.store.get().questoes.length);
const confExtra = { ...CONF, pareceres: [{ idx: 0, resposta: (CONF.pareceres[0] || {}).resposta || 0, trechoProva: COMPL, problema: "nenhum", motivo: "ok" }, ...CONF.pareceres.map((x) => ({ ...x, idx: x.idx + 1 }))] };
await rodar("C2", [textoResp({ ...MC, questoes: [qCompl, ...MC.questoes] }), textoResp(confExtra)], "await window.app.store.gerarQuestoesDeResumo(arg, 3);", ids.pag);
checarPedido("C2", "questões da página");
const nQ1 = await p.evaluate(() => window.app.store.get().questoes.length);
ok("T8 C2 conferência local: a questão apoiada só no complemento não entra; as do material entram", nQ1 > nQ0 && !(await noEstado()), `${nQ1 - nQ0} questão(ões) novas; capivara no estado: ${await noEstado()}`);

// mapa mental da página e escopo do tópico (só o pedido)
await rodar("C9", [], "await window.app.store.gerarMapaMentalDeResumo(arg);", ids.pag);
checarPedido("C9", "mapa mental da página");
await rodar("C5", [], "const st = window.app.store; await st.gerarMapaMentalDeEscopo(st.resolverEscopo({ topicoIds: [arg] }));", ids.t);
checarPedido("C5", "escopo do tópico (mapa mental)");

// chat de perguntas (interface): o trecho do complemento chega marcado, com a regra
caso = "C12"; fila = [textoResp("O material não traz essa teoria.")];
await p.evaluate(() => window.app.navigate("hoje")); await p.waitForTimeout(400);
await p.click("[data-tb-mentor]"); await p.waitForSelector("#chat-in");
await p.locator("#chat-in").fill("O que diz a teoria da capivara contratual sobre a multa compensatória?");
await p.keyboard.press("Enter");
{ const ini = Date.now(); while (corposDo("C12").length < 1 && Date.now() - ini < 15000) await p.waitForTimeout(150); await p.waitForTimeout(800); }
checarPedido("C12", "chat de perguntas sobre as fontes");

// C14 «Organizar sem IA» (compila sem IA; único leitor do ramo sem paraIA de trechosDaFonte com resumo):
// o complemento segue marcado como texto; a página sem complemento não ganha marcador.
const org = await p.evaluate(async ({ com }) => {
  const { organizarSemIA } = await import("/src/fontes-multi.js");
  const st = window.app.store;
  const longa = st.addResumo({ titulo: "Página longa sem complemento (sintético)", conteudoHTML: "<p>A cláusula penal é um pacto acessório pelo qual as partes fixam previamente a indenização devida em caso de inadimplemento.</p>" });
  const a = await organizarSemIA(st, ["res:" + com]), b = await organizarSemIA(st, ["res:" + longa.id]);
  st.removerResumo(longa.id);
  return { com: a.paginas.join("\n"), sem: b.paginas.join("\n") };
}, { com: ids.pag });
const semTags = (h) => h.replace(/<[^>]+>/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const orgCom = semTags(org.com);
const kO = orgCom.indexOf(SO_NO_COMPL), iO = orgCom.lastIndexOf(MARCA_INI, kO), jO = orgCom.indexOf(MARCA_FIM, kO);
ok("C14 Organizar sem IA: o complemento sai entre os marcadores (como texto), sem rótulo de tela", kO > 0 && iO >= 0 && jO > kO && !orgCom.includes(ROTULO), `marcador de início ${iO >= 0}, de fim ${jO > kO}`);
ok("C14 Organizar sem IA: página sem complemento não ganha marcador", !semTags(org.sem).includes(MARCA_INI) && semTags(org.sem).length > 50, `${semTags(org.sem).length} caracteres`);

// C15/C16 (parecer §15): flashcards e questões de um TRECHO DA BUSCA de um resumo (gerar*DeTrecho, tipo
// «resumo»; a referência vem de refDaFonte). O trecho é montado como o índice o monta (stripHTML de
// marcarComplementos, store.js fontesIndexaveis) em duas formas: inteiro e cortado no MEIO do complemento
// (sem o marcador de início, como um pedaço do índice pode sair). O item apoiado só no complemento tem de
// sair; o apoiado no material tem de entrar.
const PAR_DEPOIS = "A penalidade deve ser reduzida equitativamente pelo juiz se a obrigação principal tiver sido cumprida em parte ou se o montante da penalidade for manifestamente excessivo, tendo em vista a natureza e a finalidade do negócio.";
const trechoInteiro = await p.evaluate(async (id) => {
  const { marcarComplementos } = await import("/src/complementos.js");
  const r = window.app.store.get().resumos.find((x) => x.id === id);
  return String(marcarComplementos(r.conteudoHTML)).replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/gi, " ").replace(/\s+/g, " ").trim();
}, ids.pag);
const trechoCortado = trechoInteiro.slice(trechoInteiro.indexOf(SO_NO_COMPL));
ok("C15/C16 preparo: o trecho cortado começa no meio do complemento (sem marcador de início) e traz o material seguinte", !trechoCortado.includes(MARCA_INI) && trechoCortado.includes(MARCA_FIM) && trechoCortado.includes(PAR_DEPOIS) && trechoInteiro.includes(MARCA_INI), `${trechoCortado.length} caracteres`);
const cartaoMat = { ...FC.cards[0], conceito: "Redução da penalidade", frente: "Quando o juiz deve reduzir a penalidade?", verso: "A penalidade deve ser reduzida equitativamente pelo juiz se a obrigação principal tiver sido cumprida em parte.", regras: [PAR_DEPOIS], trecho: PAR_DEPOIS };
const qMat = { ...q0, regras: [PAR_DEPOIS], trecho: PAR_DEPOIS, enunciado: "Sobre a redução da penalidade pelo juiz, assinale a alternativa correta.",
  alternativas: [
    { texto: "A penalidade deve ser reduzida equitativamente pelo juiz se a obrigação principal tiver sido cumprida em parte.", certa: true },
    { texto: "A penalidade nunca pode ser reduzida pelo juiz, ainda que a obrigação tenha sido cumprida em parte.", certa: false },
    { texto: "A penalidade só pode ser reduzida se o credor concordar expressamente com a redução.", certa: false },
    { texto: "A penalidade deve ser sempre dobrada quando a obrigação principal for cumprida em parte.", certa: false },
  ], justificativa: "O material diz que a penalidade deve ser reduzida equitativamente pelo juiz se a obrigação principal tiver sido cumprida em parte." };
// No corte, o item do complemento cita só a parte que sobrou do complemento (sem «capivara»): sem a
// marcação, ele passaria na conferência literal. «zona rural» só existe no complemento.
const TR_CORTE = "dobra automaticamente quando o devedor reside em zona rural.";
const cartaoComplCorte = { ...FC.cards[0], conceito: "Multa e zona rural", frente: "O que ocorre com a multa quando o devedor reside em zona rural?", verso: "A multa dobra automaticamente quando o devedor reside em zona rural.", regras: [TR_CORTE], trecho: TR_CORTE };
const qComplCorte = { ...q0, regras: [TR_CORTE], trecho: TR_CORTE, enunciado: "O que ocorre com a multa quando o devedor reside em zona rural?",
  alternativas: [
    { texto: "A multa dobra automaticamente quando o devedor reside em zona rural.", certa: true },
    { texto: "A multa é reduzida pela metade quando o devedor reside em zona rural.", certa: false },
    { texto: "A multa deixa de existir quando o devedor reside em zona rural.", certa: false },
    { texto: "A multa só vale quando o credor reside em zona rural.", certa: false },
  ], justificativa: "Dobra automaticamente quando o devedor reside em zona rural." };
const noEstadoZR = () => p.evaluate(() => { const st = window.app.store.get(); return JSON.stringify({ fc: st.flashcards, q: st.questoes }).includes("zona rural"); });
const PAR_FIM = "Para exigir a pena convencional, não é necessário que o credor alegue prejuízo.";
const qMatB = { ...q0, regras: [PAR_FIM], trecho: PAR_FIM, enunciado: "Sobre a exigência da pena convencional pelo credor, assinale a alternativa correta.",
  alternativas: [
    { texto: "Para exigir a pena convencional, não é necessário que o credor alegue prejuízo.", certa: true },
    { texto: "Para exigir a pena convencional, o credor deve sempre alegar e provar prejuízo.", certa: false },
    { texto: "A pena convencional só pode ser exigida se o prejuízo exceder o valor previsto.", certa: false },
    { texto: "A pena convencional depende de autorização do juiz para ser exigida pelo credor.", certa: false },
  ], justificativa: "O material diz que, para exigir a pena convencional, não é necessário que o credor alegue prejuízo." };
const confTrecho = (trMat, trCompl = COMPL) => ({ pareceres: [
  { idx: 0, resposta: 0, trechoProva: trCompl, problema: "nenhum", motivo: "ok" },
  { idx: 1, resposta: 0, trechoProva: trMat, problema: "nenhum", motivo: "ok" },
] });
const temMat = (campo, txt) => p.evaluate(({ campo, txt }) => JSON.stringify(window.app.store.get()[campo]).includes(txt), { campo, txt });
for (const [c, forma, texto] of [["C15a", "inteiro", trechoInteiro], ["C15b", "cortado no meio do complemento", trechoCortado]]) {
  const n0 = await p.evaluate(() => window.app.store.get().flashcards.length);
  const mat = forma === "inteiro" ? FC.cards[0] : cartaoMat;
  const compl = forma === "inteiro" ? cartaoCompl : cartaoComplCorte;
  await rodar(c, [textoResp({ ...FC, cards: [compl, mat] })], "await window.app.store.gerarFlashcardsDeTrecho({ texto: arg.texto, contexto: 'Busca', fonteId: arg.id, tipo: 'resumo', n: 1 });", { texto, id: ids.pag });
  checarPedido(c, `flashcards do trecho da busca (${forma})`);
  const n1 = await p.evaluate(() => window.app.store.get().flashcards.length);
  ok(`T8 ${c} conferência local, trecho ${forma}: o cartão do complemento sai; o do material entra`, n1 === n0 + 1 && !(await noEstado()) && !(await noEstadoZR()) && (await temMat("flashcards", mat.frente)), `${n1 - n0} cartão(ões) novos; complemento no estado: ${(await noEstado()) || (await noEstadoZR())}`);
}
for (const [c, forma, texto] of [["C16a", "inteiro", trechoInteiro], ["C16b", "cortado no meio do complemento", trechoCortado]]) {
  const n0 = await p.evaluate(() => window.app.store.get().questoes.length);
  const mat = forma === "inteiro" ? qMat : qMatB; // questões novas: q0 já entrou no C2 e sairia como repetida
  const compl = forma === "inteiro" ? qCompl : qComplCorte;
  await rodar(c, [textoResp({ ...MC, questoes: [compl, mat] }), textoResp(confTrecho(mat.trecho, compl.trecho))], "await window.app.store.gerarQuestoesDeTrecho({ texto: arg.texto, contexto: 'Busca', fonteId: arg.id, tipo: 'resumo', n: 1 });", { texto, id: ids.pag });
  checarPedido(c, `questões do trecho da busca (${forma})`);
  const n1 = await p.evaluate(() => window.app.store.get().questoes.length);
  ok(`T8 ${c} conferência local, trecho ${forma}: a questão do complemento sai; a do material entra`, n1 === n0 + 1 && !(await noEstado()) && !(await noEstadoZR()) && (await temMat("questoes", mat.enunciado.slice(0, 60))), `${n1 - n0} questão(ões) novas; complemento no estado: ${(await noEstado()) || (await noEstadoZR())}`);
}

ok("0 erro de página", errosPag.length === 0, errosPag.slice(0, 3).join(" | "));
ok("nenhum host externo além da IA simulada", externos.length === 0, [...new Set(externos)].join(", "));
console.log(`\n${certos} OK, ${falhas} falha(s) · ${chamadas.length} chamada(s) simulada(s)`);
await ctx.close();
process.exit(falhas ? 1 : 0);

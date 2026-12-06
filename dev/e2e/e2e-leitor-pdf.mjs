// Ponta a ponta v0.26: «Ler e anotar» com vista PDF (grifo sobre o PDF, nota não guardada) e o
// Estúdio «Gerar com IA» (Por tópico visível e removível, ajustes). node e2e-leitor-pdf.mjs
import { chromium } from "playwright-core"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { fileURLToPath } from "node:url";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const aqui = path.dirname(fileURLToPath(import.meta.url));
const PDF = fs.readFileSync(path.join(aqui, "..", "fixtures-office", "prescricao.pdf"));
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
// O app de computador tem esta política (tauri.conf.json); o PDF tem de abrir debaixo dela.
const CSP_DESKTOP = JSON.parse(fs.readFileSync(path.join(aqui, "..", "..", "src-tauri", "tauri.conf.json"), "utf8")).app.security.csp;
async function sessao({ w = 1366, h = 768, tema = "claro", csp = null } = {}) {
  const movel = w <= 560;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "cap-")), { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel, deviceScaleFactor: 1 });
  await ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (u.startsWith("https://generativelanguage.googleapis.com/")) return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ cards: [{ frente: "A decadência se suspende?", verso: "Não, salvo disposição legal (art. 207)." }, { frente: "O que a prescrição extingue?", verso: "A pretensão (art. 189)." }] }) }] } }] }) });
    if (!(u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:"))) return r.abort();
    if (csp && r.request().resourceType() === "document") { const resp = await r.fetch(); return r.fulfill({ response: resp, headers: { ...resp.headers(), "content-security-policy": csp } }); }
    return r.continue();
  });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  const b64 = PDF.toString("base64");
  await p.evaluate(async ({ b64, tema }) => {
    const st = window.app.store; const s = st.get();
    st.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa", iaKeyReserva: "", tema });
    const disc = (n) => s.disciplinas.find((d) => d.nome === n);
    const top = (n) => s.topicos.find((t) => t.nome === n);
    const pags = [
      "Prescrição e decadência\n\nA prescrição extingue a pretensão (art. 189 do Código Civil). Violado o direito, nasce para o titular a pretensão, a qual se extingue, pela prescrição, nos prazos a que aludem os arts. 205 e 206.\n\nA decadência atinge o próprio direito potestativo. O prazo decadencial legal não se suspende nem se interrompe, salvo disposição em contrário (art. 207).",
      "Prazos prescricionais\n\nA prescrição ocorre em dez anos, quando a lei não lhe haja fixado prazo menor (art. 205). Prescreve em três anos a pretensão de reparação civil (art. 206, § 3º, V).\n\nO juiz pode reconhecer de ofício a prescrição (art. 487, II, do CPC), ouvidas as partes.",
      "Causas que impedem ou suspendem\n\nNão corre a prescrição entre os cônjuges, na constância da sociedade conjugal (art. 197, I). Também não corre contra os absolutamente incapazes (art. 198, I)."];
    const t1 = top("Prescrição e decadência");
    st.addDocumento({ titulo: "Aula 05 · Prescrição e decadência", texto: pags.join("\n\n"), topicoId: t1.id, topicoIds: [t1.id], disciplinaId: disc("Direito Civil").id, origem: "importado", pdfData: "data:application/pdf;base64," + b64, paginas: pags.map((texto, i) => ({ n: i + 1, texto })) });
    const mk = (tit, dn, tn) => { const t = top(tn); st.addDocumento({ titulo: tit, texto: "Texto de " + tit + ". ".repeat(20), topicoId: t.id, topicoIds: [t.id], disciplinaId: disc(dn).id, origem: "importado", paginas: [{ n: 1, texto: "Texto de " + tit + " sobre " + tn + ". Conteúdo sintético para teste." }] }); };
    mk("Aula 02 · Responsabilidade civil", "Direito Civil", "Responsabilidade civil");
    mk("Aula 03 · Contratos em espécie", "Direito Civil", "Contratos em espécie");
    mk("Aula 01 · Tutela provisória", "Direito Processual Civil", "Tutela provisória");
    mk("Aula 04 · Recursos", "Direito Processual Civil", "Recursos");
    mk("Aula 01 · Direitos fundamentais", "Direito Constitucional", "Direitos fundamentais");
    mk("Aula 02 · Teoria do crime", "Direito Penal", "Teoria do crime");
    st.addErro && st.addErro({ texto: "Confundi prazo de prescrição da reparação civil (3 anos)", topicoId: t1.id });
    st.addResumo({ titulo: "Resumo · Prescrição", conteudoHTML: "<p>A prescrição extingue a pretensão.</p>", topicoId: t1.id });
    st.setConfig({});
  }, { b64, tema });
  await p.waitForTimeout(800);
  return { ctx, p, erros };
}

// Em dev o Vite precisa de script inline e websocket: só essas duas regras são afrouxadas; o
// resto (frame-src, object-src) é o do app de computador.
const CSP_TESTE = CSP_DESKTOP.replace("script-src 'self'", "script-src 'self' 'unsafe-inline' 'unsafe-eval'").replace("connect-src 'self'", "connect-src 'self' ws: " + APP);

{
  const { ctx, p, erros } = await sessao({ csp: CSP_TESTE });
  const id = await p.evaluate(() => window.app.store.get().documentos.find((d) => d.titulo.startsWith("Aula 05")).id);
  // 1. «Abrir PDF» sob a política do desktop: o leitor nativo carrega (antes: «conteúdo bloqueado»).
  await p.evaluate(async (id) => { const m = await import("/src/pdfviewer.js"); const { pdfData } = await window.app.store.binarioDoc(id); m.abrirVisualizadorPdf(pdfData, "Aula 05"); }, id);
  await p.waitForTimeout(2500);
  const fr = p.frames().find((f) => f.url().startsWith("blob:") || f.url().startsWith("chrome-extension:"));
  const bloqueado = await p.evaluate(() => { const f = document.querySelector(".pdf-quadro"); try { return !f || (f.contentDocument && /bloqueado|blocked/i.test(f.contentDocument.body.innerText)); } catch { return false; } });
  ok("«Abrir PDF» com a política do app de computador: o quadro carrega", !!fr && !bloqueado, fr ? fr.url().slice(0, 40) : "sem quadro");
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  // 2. Ler e anotar › PDF
  await p.evaluate(() => window.app.navigate("documentos")); await p.waitForTimeout(800);
  await p.locator(".doc-item", { hasText: "Prescrição e decadência" }).first().locator(".doc-ler").click();
  await p.waitForSelector(".leitor"); await p.waitForTimeout(500);
  ok("botão «Ler» do cartão abre o leitor com Texto | PDF", (await p.locator('.leitor-modo [data-modo="pdf"]:not([disabled])').count()) === 1);
  await p.click('.leitor-modo [data-modo="pdf"]');
  await p.waitForSelector(".leitor-pdf-pag .textLayer span", { timeout: 15000 }); await p.waitForTimeout(300);
  const alvo = await p.evaluate(() => { const s = [...document.querySelectorAll(".leitor-pdf-pag .textLayer span")].find((x) => x.textContent.includes("A decadência atinge")); const r = s.getBoundingClientRect(); return { x: r.left + 2, y: r.top + r.height / 2, x2: r.left + r.width * 0.6 }; });
  await p.mouse.move(alvo.x, alvo.y); await p.mouse.down(); await p.mouse.move(alvo.x2, alvo.y, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(400);
  ok("selecionar sobre o PDF mostra a barra de grifo", await p.evaluate(() => !document.querySelector(".leitor-barra").hidden));
  await p.click('.leitor-barra [data-cor="vermelho"]'); await p.waitForTimeout(600);
  const anot = await p.evaluate((id) => window.app.store.anotacoesDoDoc(id).map((a) => a.citacao), id);
  ok("grifo feito no PDF fica ancorado no texto da página", anot.length === 1 && /^A decad/.test(anot[0]), JSON.stringify(anot));
  ok("grifo pintado sobre o PDF", (await p.locator(".leitor-pdf-grifo.cor-vermelho").count()) >= 1);
  await p.click('.leitor-modo [data-modo="texto"]'); await p.waitForTimeout(300);
  ok("o mesmo grifo aparece na vista Texto", (await p.locator(".leitor-texto mark.ann.cor-vermelho").count()) === 1);
  // 3. Nota não guardada
  await p.fill(".leitor-nota-pag", "Decadência não se suspende.");
  await p.click('[data-pag="1"]'); await p.waitForTimeout(400);
  ok("trocar de página com nota não guardada pergunta", (await p.locator(".modal-overlay .modal-msg", { hasText: "ainda não guardou" }).count()) === 1);
  await p.click('.modal-overlay:last-of-type button:has-text("Continuar escrevendo")'); await p.waitForTimeout(300);
  ok("«Continuar escrevendo» fica na página com o texto", (await p.inputValue(".leitor-nota-pag")) === "Decadência não se suspende." && /pág\. 1/.test(await p.textContent(".leitor-pag")));
  await p.click('[data-pag="1"]'); await p.waitForTimeout(400);
  await p.click('.modal-overlay:last-of-type button:has-text("Guardar nota")'); await p.waitForTimeout(400);
  const nNotas = await p.evaluate(() => (window.app.store.get().resumos || []).filter((r) => /Decadência não se suspende/.test(r.conteudoHTML || "")).length);
  ok("«Guardar nota» guarda e avança", nNotas === 1 && /pág\. 2/.test(await p.textContent(".leitor-pag")), String(nNotas));
  await p.fill(".leitor-nota-pag", "rascunho");
  await p.keyboard.press("Escape"); await p.waitForTimeout(400);
  ok("Esc com nota escrita pergunta (o mesmo Esc não fecha a pergunta)", (await p.locator(".modal-overlay .modal-msg", { hasText: "ainda não guardou" }).count()) === 1);
  await p.click('.modal-overlay:last-of-type button:has-text("Descartar")'); await p.waitForTimeout(500);
  ok("«Descartar» fecha o leitor", (await p.locator(".leitor-ov").count()) === 0);
  // 3b. Outro material por cima do leitor com nota não guardada: pergunta, e «Continuar» mantém o atual.
  // A Aula 05 (texto longo, com PDF) fica aberta; o «outro» é qualquer material visível na lista.
  const atual = id;
  if (await p.locator('[data-action="doc-grupos-toggle"]', { hasText: "Expandir" }).count()) { await p.click('[data-action="doc-grupos-toggle"]'); await p.waitForTimeout(500); }
  await p.locator(".doc-item", { hasText: "Prescrição e decadência" }).first().locator(".doc-ler").click(); await p.waitForSelector(".leitor"); await p.waitForTimeout(300);
  const tit1 = await p.textContent(".leitor-titulo").catch(() => "");
  await p.fill(".leitor-nota-pag", "nota que não pode sumir");
  const outro = await p.evaluate((atual) => [...document.querySelectorAll(".doc-ler")].map((b) => b.dataset.id).find((id) => id !== atual), atual);
  // O botão «Ler» de outro cartão, acionado por baixo do leitor (como fazem o Dossiê e as gravações).
  await p.evaluate((id) => document.querySelector(`.doc-ler[data-id="${id}"]`).click(), outro);
  await p.waitForTimeout(500);
  ok("abrir outro material com nota não guardada pergunta antes", (await p.locator(".modal-overlay .modal-msg", { hasText: "ainda não guardou" }).count()) === 1);
  await p.click('.modal-overlay:last-of-type button:has-text("Continuar escrevendo")');
  ok("«Continuar escrevendo» mantém o leitor atual com a nota", (await p.locator(".leitor-ov").count()) === 1 && (await p.inputValue(".leitor-nota-pag")) === "nota que não pode sumir" && (await p.textContent(".leitor-titulo").catch(() => "")) === tit1);
  // 3c. «Gerar do trecho» com nota não guardada: o resultado é gravado, mas sair do leitor pergunta.
  const nCards0 = await p.evaluate(() => window.app.store.get().flashcards.length);
  if (await p.locator('.leitor-modo [data-modo="texto"]:not(.on)').count()) { await p.click('.leitor-modo [data-modo="texto"]'); await p.waitForTimeout(300); }
  const caixaTxt = await p.evaluate(() => { const r = document.querySelector(".leitor-texto").getBoundingClientRect(); return { x: r.left + 24, y: r.top + 30 }; });
  void caixaTxt;
  await p.evaluate(() => { const art = document.querySelector(".leitor-texto"); const w = document.createTreeWalker(art, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode()) && n.textContent.trim().length < 60); const r = document.createRange(); r.setStart(n, 0); r.setEnd(n, n.textContent.length); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); });
  await p.waitForTimeout(700);
  const sel = await p.evaluate(() => window.getSelection().toString());
  await p.waitForTimeout(400);
  await p.click(".leitor-barra [data-gerar]"); await p.waitForTimeout(700);
  await p.click('[data-se="saida"][data-v="flashcards"]');
  await p.waitForTimeout(200);
  await p.click('[data-se="gerar"]'); await p.waitForTimeout(2500);
  const perguntou = (await p.locator(".modal-overlay .modal-msg", { hasText: "ainda não guardou" }).count()) === 1;
  ok("«Gerar do trecho» com nota não guardada pergunta antes de sair do leitor", perguntou, sel);
  if (perguntou) await p.click('.modal-overlay:last-of-type button:has-text("Continuar escrevendo")');
  await p.waitForTimeout(500);
  const nCards1 = await p.evaluate(() => window.app.store.get().flashcards.length);
  ok("…e «Continuar» fica no leitor com a nota, e os flashcards ficam gravados", (await p.locator(".leitor-ov").count()) === 1 && (await p.inputValue(".leitor-nota-pag")) === "nota que não pode sumir" && nCards1 > nCards0, `${nCards0} → ${nCards1}`);
  await p.keyboard.press("Escape"); await p.waitForTimeout(400);
  await p.click('.modal-overlay:last-of-type button:has-text("Descartar")'); await p.waitForTimeout(500);
  ok("depois de descartar, o leitor fecha", (await p.locator(".leitor-ov").count()) === 0);
  await p.evaluate(() => window.app.navigate("documentos")); await p.waitForTimeout(600);

  // 4. Estúdio: Por tópico visível e removível; ajustes
  await p.click('[data-action="gerar-varias"]'); await p.waitForTimeout(600);
  await p.click('[data-se="do-topico"]'); await p.waitForTimeout(500);
  await p.click(".modal-overlay:last-of-type .escolha-grupo summary >> nth=0"); await p.waitForTimeout(200);
  await p.click(".modal-overlay:last-of-type .escolha-grupo[open] >> text=Prescrição e decadência"); await p.waitForTimeout(500);
  const chip = await p.locator(".vf-chip-top").innerText().catch(() => "");
  ok("«Por tópico»: o tópico escolhido aparece pelo nome na faixa do que está marcado", /Prescrição e decadência/.test(chip), chip);
  const marcadas = await p.locator('[data-se="fonte"]:checked').count();
  ok("as fontes do tópico ficam marcadas", marcadas >= 2, String(marcadas));
  await p.click('[data-se="tirar-top"]'); await p.waitForTimeout(300);
  ok("tirar o tópico desmarca as fontes dele", (await p.locator('[data-se="fonte"]:checked').count()) === 0 && (await p.locator(".vf-chip-top").count()) === 0);
  await p.click('[data-se="saida"][data-v="questoes"]'); await p.click('[data-se="ajustar"]'); await p.waitForTimeout(200);
  const alt = await p.evaluate(() => [".est-segm", ".est-qtd"].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().height)));
  ok("ajustes: segmentado e quantidade com a mesma altura", alt[0] === alt[1], alt.join(" × "));
  await p.click('[data-se="n-passo"][data-v="1"]');
  ok("«mais» soma 1 à quantidade", (await p.inputValue('[data-se="n"]')) === "6");
  ok("sem erros de página", !erros.length, erros.join(" | "));
  await ctx.close();
}
// 5. Celular (390 × 844): abas Página | Notas também na vista PDF, e «Continuar escrevendo»
//    leva às Notas com os botões e o aria-selected em dia.
{
  const { ctx, p, erros } = await sessao({ w: 390, h: 844 });
  await p.evaluate(() => window.app.navigate("documentos")); await p.waitForTimeout(800);
  if (await p.locator('[data-action="doc-grupos-toggle"]', { hasText: "Expandir" }).count()) { await p.click('[data-action="doc-grupos-toggle"]'); await p.waitForTimeout(500); }
  await p.locator(".doc-item", { hasText: "Prescrição e decadência" }).first().locator(".doc-ler").click();
  await p.waitForSelector(".leitor"); await p.waitForTimeout(400);
  if (await p.locator('.leitor-modo [data-modo="pdf"]:not(.on)').count()) await p.click('.leitor-modo [data-modo="pdf"]');
  await p.waitForSelector(".leitor-pdf-pag canvas", { timeout: 15000 }); await p.waitForTimeout(300);
  const estado = () => p.evaluate(() => ({
    pdf: !!document.querySelector(".leitor-pdf")?.offsetParent,
    notas: !!document.querySelector(".leitor-notas")?.offsetParent,
    abas: [...document.querySelectorAll(".leitor-abas [data-aba]")].map((b) => `${b.dataset.aba}:${b.classList.contains("on") ? "on" : "off"}:${b.getAttribute("aria-selected")}`).join(" "),
  }));
  const e0 = await estado();
  ok("celular, vista PDF, aba Página: a página aparece e as notas não", e0.pdf && !e0.notas && e0.abas === "texto:on:true notas:off:false", JSON.stringify(e0));
  await p.click('.leitor-abas [data-aba="notas"]'); await p.waitForTimeout(300);
  const e1 = await estado();
  ok("celular, vista PDF, aba Notas: a página do PDF some e as notas aparecem", !e1.pdf && e1.notas && e1.abas === "texto:off:false notas:on:true", JSON.stringify(e1));
  await p.fill(".leitor-nota-pag", "nota no celular");
  await p.click('.leitor-abas [data-aba="texto"]'); await p.waitForTimeout(400);
  await p.waitForSelector(".leitor-pdf-pag canvas", { timeout: 15000 });
  const e2 = await estado();
  ok("voltar para Página redesenha o PDF e mantém a nota em rascunho", e2.pdf && !e2.notas && e2.abas === "texto:on:true notas:off:false", JSON.stringify(e2));
  await p.click('[data-pag="1"]'); await p.waitForTimeout(400);
  ok("celular: trocar de página com a nota pendente pergunta", (await p.locator(".modal-overlay .modal-msg", { hasText: "ainda não guardou" }).count()) === 1);
  await p.screenshot({ path: path.join(os.tmpdir(), "e2e-leitor-celular-pergunta.png") });
  await p.click('.modal-overlay button:has-text("Continuar escrevendo")'); await p.waitForTimeout(400);
  const e3 = await estado();
  const foco = await p.evaluate(() => document.activeElement && document.activeElement.classList.contains("leitor-nota-pag"));
  ok("«Continuar escrevendo» no celular: corpo, botões e aria-selected vão juntos para Notas", !e3.pdf && e3.notas && e3.abas === "texto:off:false notas:on:true" && foco, JSON.stringify({ ...e3, foco }));
  ok("…com a nota intacta e na mesma página", (await p.inputValue(".leitor-nota-pag")) === "nota no celular" && /pág\. 1/.test(await p.textContent(".leitor-pag")));
  ok("celular: sem erros de página", !erros.length, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((x) => x.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

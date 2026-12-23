// Ponta a ponta v0.26: «Ler e anotar» com vista PDF (grifo sobre o PDF, nota não guardada) e o
// Estúdio «Gerar com IA» (Por tópico visível e removível, ajustes). node e2e-leitor-pdf.mjs
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { fileURLToPath } from "node:url";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
// Flashcards simulados SUSTENTADOS pelo texto enviado (a conferência do app descarta o que a fonte
// não traz): uma frase do conteúdo vira o verso e o trecho de apoio.
function cardsDoTrecho(post) {
  let txt = ""; try { txt = JSON.parse(post).contents.map((c) => c.parts.map((x) => x.text).join("")).join(""); } catch (_) {}
  const m = /CONTEÚDO:\n"""\n([\s\S]*?)\n"""/.exec(txt);
  const frases = (m ? m[1] : "").split(/(?<=\.)\s+/).map((x) => x.trim()).filter((x) => x.length > 25).slice(0, 2);
  return frases.map((f, i) => ({ conceito: "trecho " + (i + 1), frente: `O que diz o trecho ${i + 1}?`, verso: f, trecho: f }));
}
const APP = process.env.E2E_APP || "http://localhost:1420";
const aqui = path.dirname(fileURLToPath(import.meta.url));
const PDF = fs.readFileSync(path.join(aqui, "..", "fixtures-office", "prescricao.pdf"));
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
// O app de computador tem esta política (tauri.conf.json); o PDF tem de abrir debaixo dela.
const CSP_DESKTOP = JSON.parse(fs.readFileSync(path.join(aqui, "..", "..", "src-tauri", "tauri.conf.json"), "utf8")).app.security.csp;
async function sessao({ w = 1366, h = 768, tema = "claro", csp = null, dsf = 1 } = {}) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("cap-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel, deviceScaleFactor: dsf });
  await ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (u.startsWith("https://generativelanguage.googleapis.com/")) { try { (globalThis.__pedidosIA ||= []).push(r.request().postData() || ""); } catch (_) {} return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ cards: cardsDoTrecho(r.request().postData() || "") }) }] } }] }) }); }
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
  // O texto da camada é invisível; selecionado SEM grifar, não pode ganhar cor (senão aparece em dobro sobre a página: «embaçado»).
  ok("texto selecionado no PDF (antes de escolher a cor) continua transparente", await p.evaluate(() => { const sp = [...document.querySelectorAll(".leitor-pdf-pag .textLayer span")].find((x) => x.textContent.includes("A decadência atinge")); const c = getComputedStyle(sp, "::selection").color; return c === "rgba(0, 0, 0, 0)" || c === "transparent"; }));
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
  ok("«Continuar escrevendo» fica na página com o texto", (await p.inputValue(".leitor-nota-pag")) === "Decadência não se suspende." && (await p.inputValue(".leitor-pag-num")) === "1");
  await p.click('[data-pag="1"]'); await p.waitForTimeout(400);
  await p.click('.modal-overlay:last-of-type button:has-text("Guardar nota")'); await p.waitForTimeout(400);
  // F74 E3: a nota da página fica com o material (notasMaterial), não vira página do Caderno.
  const nNotas = await p.evaluate(() => (window.app.store.get().notasMaterial || []).filter((n) => /Decadência não se suspende/.test(n.texto || "")).length + (window.app.store.get().resumos || []).filter((r) => /Decadência não se suspende/.test(r.conteudoHTML || "")).length * 10);
  ok("«Guardar nota» guarda e avança", nNotas === 1 && (await p.inputValue(".leitor-pag-num")) === "2", String(nNotas));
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
  // O trecho sustenta menos cartões que o pedido: a decisão (revisão 3) vem antes de gravar.
  const decisao = await p.locator(".fc-decisao").count();
  ok("o trecho curto mostra a decisão antes de gravar (nada gravado com ela aberta)", decisao === 1 && (await p.evaluate(() => window.app.store.get().flashcards.length)) === nCards0);
  if (decisao) { await p.click('.fc-decisao [data-v="criar"]'); await p.waitForTimeout(1500); }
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
// 4a. v0.26d: zoom/ajuste/impressão do PDF e o menu de um grifo já feito (cor, comentar,
//     ajustar o trecho, gerar, apagar), no PDF e no texto.
{
  const { ctx, p, erros } = await sessao();
  const id = await p.evaluate(() => window.app.store.get().documentos.find((d) => d.titulo.startsWith("Aula 05")).id);
  await p.evaluate(() => { window.app.store.setConfig({ materialAgrupamento: "nenhum" }); window.app.navigate("documentos"); }); await p.waitForTimeout(700);
  await p.evaluate((id) => document.querySelector(`.doc-ler[data-id="${id}"]`).click(), id); await p.waitForSelector(".leitor");
  if (await p.locator('.leitor-modo [data-modo="pdf"]:not(.on)').count()) await p.click('.leitor-modo [data-modo="pdf"]');
  await p.waitForSelector(".leitor-pdf-pag .textLayer span", { timeout: 15000 }); await p.waitForTimeout(400);
  const larg = () => p.evaluate(() => Math.round(document.querySelector(".leitor-pdf-pag").getBoundingClientRect().width));
  const pct = () => p.textContent(".leitor-zoom-pct");
  // espera a página redesenhar com outra largura
  const mudou = async (antes) => { await p.waitForFunction((a) => { const w = document.querySelector(".leitor-pdf-pag"); return w && Math.round(w.getBoundingClientRect().width) !== a; }, antes, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(150); };
  const l0 = await larg(), p0 = await pct();
  ok("controles do PDF no topo: diminuir, %, aumentar, largura, página inteira, imprimir", (await p.locator(".leitor-zoom button").count()) === 6 && /%$/.test(p0) && (await p.locator('.leitor-zoom-aj.on[data-zoom="largura"]').count()) === 1, p0);
  await p.click('.leitor-zoom [data-zoom="+"]'); await mudou(l0);
  const l1 = await larg(), p1 = await pct();
  ok("«+» aumenta a página e o % (saindo do ajuste: ao menos 8% a mais)", l1 > l0 && parseInt(p1) >= parseInt(p0) * 1.08 && (await p.locator(".leitor-zoom-aj.on").count()) === 0, `${l0}px ${p0} → ${l1}px ${p1}`);
  await p.click('.leitor-zoom [data-zoom="+"]'); await mudou(l1); const l2 = await larg(); await p.click('.leitor-zoom [data-zoom="+"]'); await mudou(l2);
  const rol = await p.evaluate(() => { const c = document.querySelector(".leitor-pdf"); c.scrollLeft = 0; return { sw: c.scrollWidth, cw: c.clientWidth, left: Math.round(document.querySelector(".leitor-pdf-pag").getBoundingClientRect().left - c.getBoundingClientRect().left) }; });
  ok("página maior que a janela: rola na horizontal sem cortar a borda esquerda", rol.sw > rol.cw && rol.left >= 0, JSON.stringify(rol));
  const l3 = await larg(), p3 = await pct();
  await p.click('.leitor-zoom [data-zoom="-"]'); await mudou(l3);
  ok("«−» diminui", (await larg()) < l3 && parseInt(await pct()) < parseInt(p3), `${p3} → ${await pct()}`);
  { const a = await larg(); await p.click('.leitor-zoom [data-zoom="pagina"]'); await mudou(a); }
  const pg = await p.evaluate(() => { const c = document.querySelector(".leitor-pdf"), w = document.querySelector(".leitor-pdf-pag"); return { h: w.getBoundingClientRect().height, ch: c.clientHeight }; });
  ok("«Página inteira» cabe a página na altura da janela", pg.h <= pg.ch && (await p.locator('.leitor-zoom-aj.on[data-zoom="pagina"]').count()) === 1, JSON.stringify(pg));
  { const a = await larg(); await p.click(".leitor-zoom-pct"); await mudou(a); }
  ok("clicar no % volta a ajustar à largura", (await larg()) === l0);
  // Ctrl + roda: zoom do PDF
  const box = await p.evaluate(() => { const r = document.querySelector(".leitor-pdf").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 200 }; });
  await p.mouse.move(box.x, box.y); await p.keyboard.down("Control"); await p.mouse.wheel(0, -120); await p.keyboard.up("Control"); await mudou(l0);
  ok("Ctrl + roda do mouse aumenta o PDF (e não a janela inteira)", (await larg()) > l0 && (await p.evaluate(() => window.visualViewport.scale)) === 1, `${await larg()}px`);
  { const a = await larg(); await p.keyboard.press("Control+0"); await mudou(a); }
  ok("Ctrl+0 volta à largura", (await larg()) === l0);
  // v0.26e: largura que dá ~73% — o 1º «+» ia a 75% (quase imperceptível); agora vai a 80%.
  {
    let achou = null;
    for (let w = 1000; w <= 1366 && !achou; w += 6) {
      await p.setViewportSize({ width: w, height: 768 }); await p.waitForTimeout(260);
      const v = parseInt(await pct());
      if (v >= 72 && v <= 74) achou = { w, v };
    }
    let depois = null;
    if (achou) { const a = await larg(); await p.click('.leitor-zoom [data-zoom="+"]'); await mudou(a); depois = parseInt(await pct()); }
    ok("ajustado em ~73%: o 1º «+» vai a 80% (não a 75%)", achou && depois === 80, JSON.stringify({ achou, depois }));
    await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(300);
    { const a = await larg(); await p.keyboard.press("Control+0"); await mudou(a); }
    ok("de volta à janela larga: ajusta à largura de novo", (await larg()) === l0);
  }
  // o zoom é lembrado ao reabrir
  await p.click('.leitor-zoom [data-zoom="+"]'); await p.waitForTimeout(600); const pLembrar = await pct();
  await p.click("[data-fechar]"); await p.waitForTimeout(400);
  await p.evaluate((id) => document.querySelector(`.doc-ler[data-id="${id}"]`).click(), id); await p.waitForSelector(".leitor-pdf-pag canvas", { timeout: 15000 }); await p.waitForTimeout(600);
  ok("reabrir lembra o zoom", (await pct()) === pLembrar, `${pLembrar} / ${await pct()}`);
  await p.click(".leitor-zoom-pct"); await p.waitForTimeout(600);
  // imprimir: o PDF vai para um quadro e o diálogo de impressão é chamado
  await p.evaluate(() => { window.__imprimiu = 0; const o = HTMLIFrameElement.prototype; const d = Object.getOwnPropertyDescriptor(o, "contentWindow"); Object.defineProperty(o, "contentWindow", { configurable: true, get() { const w = d.get.call(this); if (this.classList.contains("leitor-impressao") && w) { try { w.print = () => { window.__imprimiu++; }; } catch (_) {} } return w; } }); });
  await p.click(".leitor-zoom [data-imprimir]"); await p.waitForTimeout(2500);
  ok("«Imprimir» manda o PDF para a impressão", (await p.evaluate(() => window.__imprimiu)) === 1 && (await p.locator("iframe.leitor-impressao").count()) === 1);
  await p.screenshot({ path: path.join(os.tmpdir(), "e2e-leitor-zoom.png") });

  // grifar e clicar no grifo: menu
  const sel = async (txt, fr = 0.5) => { const a = await p.evaluate(({ txt, fr }) => { const s = [...document.querySelectorAll(".leitor-pdf-pag .textLayer span")].find((x) => x.textContent.includes(txt)); const r = s.getBoundingClientRect(); return { x: r.left + 2, y: r.top + r.height / 2, x2: r.left + r.width * fr }; }, { txt, fr }); await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(a.x2, a.y, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(500); return a; };
  await sel("A prescrição extingue", 0.35);
  await p.click('.leitor-barra [data-cor="amarelo"]'); await p.waitForTimeout(600);
  const g0 = await p.evaluate((id) => window.app.store.anotacoesDoDoc(id)[0], id);
  const ptG = await p.evaluate(() => { const r = document.querySelector(".leitor-pdf-grifo").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await p.mouse.move(ptG.x, ptG.y); await p.waitForTimeout(200);
  ok("passar o mouse sobre o grifo mostra que ele é clicável", await p.evaluate(() => document.querySelector(".leitor-pdf-pag").classList.contains("sobre-grifo")));
  await p.mouse.click(ptG.x, ptG.y); await p.waitForTimeout(400);
  const menu = await p.evaluate(() => { const m = document.querySelector(".leitor-grifo-menu"); return { vis: !m.hidden, txt: m.innerText.replace(/\s+/g, " ").trim(), cores: m.querySelectorAll(".leitor-cor").length, on: (m.querySelector(".leitor-cor.on") || {}).dataset?.cor }; });
  ok("clicar no grifo do PDF abre o menu dele: cores, Comentar, Ajustar, Gerar, Perguntar à IA, Apagar", menu.vis && menu.cores === 3 && menu.on === "amarelo" && /Comentar/.test(menu.txt) && /Ajustar/.test(menu.txt) && /Gerar/.test(menu.txt) && /Perguntar à IA/.test(menu.txt) && /Apagar/.test(menu.txt), JSON.stringify(menu));
  await p.screenshot({ path: path.join(os.tmpdir(), "e2e-leitor-menu-grifo.png") });
  // TECLADO no menu (padrão WAI-ARIA de menu): foco no item marcado, setas, Home/End, Esc
  const foco = () => p.evaluate(() => { const a = document.activeElement; return a ? (a.dataset.cor || a.dataset.g || a.className) : ""; });
  const roles = await p.evaluate(() => { const m = document.querySelector(".leitor-grifo-menu"); const it = [...m.querySelectorAll("button")]; return { menu: m.getAttribute("role"), todos: it.every((b) => /^menuitem/.test(b.getAttribute("role"))), tab0: it.filter((b) => b.tabIndex === 0).length, rot: m.getAttribute("aria-label") }; });
  ok("menu: role=menu com itens menuitem/menuitemradio, um só na ordem do Tab, e rótulo com o trecho", roles.menu === "menu" && roles.todos && roles.tab0 === 1 && /^Grifo “/.test(roles.rot), JSON.stringify(roles));
  const f0 = await foco();
  await p.keyboard.press("ArrowRight"); const f1 = await foco();
  await p.keyboard.press("End"); const f2 = await foco();
  await p.keyboard.press("ArrowRight"); const f3 = await foco();
  await p.keyboard.press("ArrowLeft"); const f4 = await foco();
  await p.keyboard.press("Home"); const f5 = await foco();
  ok("menu: abre no item marcado; → avança; End vai ao último; → dá a volta; ← volta; Home vai ao primeiro", f0 === "amarelo" && f1 === "verde" && f2 === "apagar" && f3 === "amarelo" && f4 === "apagar" && f5 === "amarelo", [f0, f1, f2, f3, f4, f5].join(" › "));
  await p.keyboard.press("ArrowRight"); await p.keyboard.press("Enter"); await p.waitForTimeout(400);
  ok("menu: Enter num item aplica (cor verde pelo teclado)", (await p.evaluate((id) => window.app.store.anotacoesDoDoc(id)[0].cor, id)) === "verde");
  await p.mouse.click(ptG.x, ptG.y); await p.waitForTimeout(300);
  await p.keyboard.press("ArrowRight"); await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  ok("menu: Esc fecha só o menu e devolve o foco à página", (await p.locator(".leitor-ov").count()) === 1 && await p.evaluate(() => document.querySelector(".leitor-grifo-menu").hidden && document.activeElement.classList.contains("leitor-pdf")));
  // Tab / Shift+Tab: fecham o menu e o foco SEGUE a ordem normal a partir de quem abriu
  await p.mouse.click(ptG.x, ptG.y); await p.waitForTimeout(300);
  await p.keyboard.press("Tab"); await p.waitForTimeout(200);
  const tabPdf = await p.evaluate(() => ({ fechado: document.querySelector(".leitor-grifo-menu").hidden, foco: document.activeElement.className || document.activeElement.tagName }));
  ok("menu aberto no grifo do PDF: Tab fecha e o foco vai ao próximo depois da página (o painel de notas)", tabPdf.fechado && !/leitor-pdf/.test(tabPdf.foco) && await p.evaluate(() => document.querySelector(".leitor-notas").contains(document.activeElement)), JSON.stringify(tabPdf));
  await p.mouse.click(ptG.x, ptG.y); await p.waitForTimeout(300);
  await p.keyboard.press("Shift+Tab"); await p.waitForTimeout(200);
  ok("…e Shift+Tab fecha e o foco volta ao anterior à página (o fechar do topo)", await p.evaluate(() => document.querySelector(".leitor-grifo-menu").hidden && document.activeElement.matches("[data-fechar]")));
  // a lista: citação + «⋯» + comentário discreto; o «⋯» abre o mesmo menu
  const lista = await p.evaluate(() => { const li = document.querySelector(".ann-item"); return { botoes: [...li.querySelectorAll("button")].map((b) => b.className), ta: li.querySelector("textarea.ann-nota")?.rows, cores: li.querySelectorAll(".leitor-cor").length }; });
  ok("lista enxuta: por grifo só o «⋯» e o comentário de uma linha (sem cores e links soltos)", lista.botoes.length === 1 && /ann-mais/.test(lista.botoes[0]) && lista.ta === 1 && lista.cores === 0, JSON.stringify(lista));
  await p.focus(".ann-mais"); await p.keyboard.press("Enter"); await p.waitForTimeout(300);
  const mL = await p.evaluate(() => ({ vis: !document.querySelector(".leitor-grifo-menu").hidden, exp: document.querySelector(".ann-mais").getAttribute("aria-expanded"), foco: document.activeElement.closest(".leitor-grifo-menu") !== null }));
  ok("«⋯» da lista abre o menu do grifo pelo teclado (aria-expanded e foco no menu)", mL.vis && mL.exp === "true" && mL.foco, JSON.stringify(mL));
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  ok("Esc no menu aberto pelo «⋯» devolve o foco ao «⋯»", await p.evaluate(() => document.activeElement.classList.contains("ann-mais") && document.activeElement.getAttribute("aria-expanded") === "false"));
  await p.keyboard.press("Enter"); await p.waitForTimeout(300); await p.keyboard.press("ArrowRight");
  await p.keyboard.press("Tab"); await p.waitForTimeout(200);
  ok("menu aberto pelo «⋯»: Tab fecha e o foco segue para o comentário do grifo (o próximo depois do «⋯»)", await p.evaluate(() => document.querySelector(".leitor-grifo-menu").hidden && document.activeElement.matches("textarea.ann-nota")));
  await p.focus(".ann-mais"); await p.keyboard.press("Enter"); await p.waitForTimeout(300);
  await p.keyboard.press("Shift+Tab"); await p.waitForTimeout(200);
  ok("…e Shift+Tab fecha e o foco volta ao anterior ao «⋯» (Atalhos do teclado)", await p.evaluate(() => document.querySelector(".leitor-grifo-menu").hidden && document.activeElement.matches(".leitor-atalhos > summary")));
  // comentário: cresce conforme se escreve
  const h1 = await p.evaluate(() => document.querySelector(".ann-nota").offsetHeight);
  await p.fill(".ann-nota", "uma linha\nduas\ntrês\nquatro"); await p.waitForTimeout(100);
  const h2 = await p.evaluate(() => document.querySelector(".ann-nota").offsetHeight);
  ok("o comentário começa com uma linha e cresce ao escrever", h2 > h1 * 2, `${h1}px → ${h2}px`);
  await p.fill(".ann-nota", ""); await p.locator(".ann-nota").blur();
  await p.mouse.click(ptG.x, ptG.y); await p.waitForTimeout(300);
  await p.click('.leitor-grifo-menu [data-cor="vermelho"]'); await p.waitForTimeout(500);
  ok("menu › cor: troca a cor do grifo", (await p.evaluate((id) => window.app.store.anotacoesDoDoc(id)[0].cor, id)) === "vermelho" && (await p.locator(".leitor-pdf-grifo.cor-vermelho").count()) >= 1);
  // ajustar: aumentar o trecho
  await p.mouse.click(ptG.x, ptG.y); await p.waitForTimeout(300);
  await p.click('.leitor-grifo-menu [data-g="ajustar"]'); await p.waitForTimeout(500);
  await sel("A prescrição extingue", 0.9);
  const g1 = await p.evaluate((id) => window.app.store.anotacoesDoDoc(id), id);
  ok("menu › Ajustar: selecionar de novo aumenta o trecho do mesmo grifo", g1.length === 1 && g1[0].id === g0.id && g1[0].citacao.length > g0.citacao.length && g1[0].cor === "vermelho", `«${g0.citacao}» → «${g1[0].citacao}»`);
  // ajustar: diminuir
  const ptG2 = await p.evaluate(() => { const r = document.querySelector(".leitor-pdf-grifo").getBoundingClientRect(); return { x: r.left + 10, y: r.top + r.height / 2 }; });
  await p.mouse.click(ptG2.x, ptG2.y); await p.waitForTimeout(300);
  await p.click('.leitor-grifo-menu [data-g="ajustar"]'); await p.waitForTimeout(400);
  await sel("A prescrição extingue", 0.2);
  const g2 = await p.evaluate((id) => window.app.store.anotacoesDoDoc(id), id);
  ok("…e diminui também", g2.length === 1 && g2[0].citacao.length < g1[0].citacao.length, `«${g2[0].citacao}»`);
  // Esc cancela o ajuste
  await p.mouse.click(ptG2.x, ptG2.y); await p.waitForTimeout(300);
  await p.click('.leitor-grifo-menu [data-g="ajustar"]'); await p.waitForTimeout(300);
  await p.keyboard.press("Escape"); await p.waitForTimeout(400);
  ok("Esc cancela o ajuste sem fechar o leitor", (await p.locator(".leitor-ov").count()) === 1 && (await p.evaluate((id) => window.app.store.anotacoesDoDoc(id)[0].citacao, id)) === g2[0].citacao);
  // comentar
  await p.mouse.click(ptG2.x, ptG2.y); await p.waitForTimeout(300);
  await p.click('.leitor-grifo-menu [data-g="comentar"]'); await p.waitForTimeout(400);
  ok("menu › Comentar: põe o cursor no comentário do grifo", await p.evaluate((aid) => document.activeElement && document.activeElement.dataset.nota === aid, g0.id));
  // gerar a partir de um grifo antigo
  await p.mouse.click(ptG2.x, ptG2.y); await p.waitForTimeout(300);
  await p.click('.leitor-grifo-menu [data-g="gerar"]'); await p.waitForTimeout(2500);
  const ger = await p.evaluate(() => [...document.querySelectorAll(".mm-overlay")].map((m) => m.innerText).join(" "));
  ok("menu › Gerar: um grifo já feito também gera questões ou flashcards", /Gerar do trecho/.test(ger), ger.slice(0, 80));
  await p.keyboard.press("Escape"); await p.waitForTimeout(500);
  if (await p.locator(".mm-overlay").count()) { await p.keyboard.press("Escape"); await p.waitForTimeout(400); }
  // perguntar à IA sobre um grifo já feito: a janela da Lei seca, com o trecho e a página
  await p.mouse.click(ptG2.x, ptG2.y); await p.waitForTimeout(300);
  await p.click('.leitor-grifo-menu [data-g="perguntar"]'); await p.waitForTimeout(1200);
  const pq = await p.evaluate(() => { const m = [...document.querySelectorAll(".mm-overlay")].find((o) => /Perguntar à IA/.test(o.querySelector(".mm-titulo")?.textContent || "")); return m ? { trecho: m.querySelector(".ia-trecho")?.textContent || "", ref: m.innerText } : null; });
  await p.evaluate(() => {}); globalThis.__pedidosIA = [];
  await p.click('.mm-overlay [data-ia-sug]'); await p.waitForTimeout(1500); // Onda 3a: «Explicar em outras palavras» é a 1ª sugestão da conversa
  const pedido = (globalThis.__pedidosIA || []).join(" "); (await import("node:fs")).writeFileSync(path.join(os.tmpdir(), "e2e-pedido-ia.json"), pedido);
  ok("Explicar: a IA recebe o trecho marcado DENTRO da página, o tópico e a disciplina (não só o trecho)", /⟦A prescrição ex/.test(pedido) && /art\. 189 do Código Civil/.test(pedido) && /Prescrição e decadência \(Direito Civil\)/.test(pedido) && /começo da pág\. 2/.test(pedido), pedido.slice(0, 160));
  // o contexto enviado: recolhido, discreto, com a opção de conferir o texto exato
  {
    const dt = await p.evaluate(() => { const d = document.querySelector(".mm-overlay .ia-ctx"); return d ? { aberto: d.open, resumo: d.querySelector("summary").textContent.trim() } : null; });
    ok("a janela diz, recolhido, que a página e excertos das vizinhas vão para a IA", dt && !dt.aberto && /Também vai para a IA: a pág\. 1 · começo da pág\. 2/.test(dt.resumo), JSON.stringify(dt));
    await p.click(".mm-overlay .ia-ctx > summary"); await p.waitForTimeout(200);
    const ct = await p.evaluate(() => ({ fontes: document.querySelectorAll(".mm-overlay .ia-ctx-fonte").length, marca: document.querySelector(".mm-overlay .ia-ctx-txt mark")?.textContent || "", txt: document.querySelector(".mm-overlay .ia-ctx").innerText }));
    ok("…e aberto mostra o texto exato, com o trecho destacado", ct.fontes === 2 && /^A prescrição ex/.test(ct.marca) && /art\. 189/.test(ct.txt), JSON.stringify({ fontes: ct.fontes, marca: ct.marca }));
    const rol = await p.evaluate(() => [...document.querySelectorAll(".mm-overlay .ia-ctx *")].filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowY)).map((el) => el.className));
    ok("…numa área rolável única para o conjunto (cada fonte com o rótulo, sem rolagem própria)", rol.length === 1 && rol[0] === "ia-ctx-corpo" && await p.evaluate(() => document.querySelectorAll(".mm-overlay .ia-ctx-corpo .ia-ctx-fonte > .small").length === 2), JSON.stringify(rol));
  }
  ok("menu › Perguntar à IA: abre a pergunta com o trecho e a página do material", pq && /A prescrição/.test(pq.trecho) && /Aula 05.*pág\. 1/.test(pq.ref) && /Explicar/.test(pq.ref), pq ? pq.ref.replace(/\s+/g, " ").slice(0, 120) : "não abriu");
  await p.screenshot({ path: path.join(os.tmpdir(), "e2e-leitor-perguntar.png") });
  await p.keyboard.press("Escape"); await p.waitForTimeout(500);
  if (await p.locator(".mm-overlay").count()) { await p.locator(".mm-overlay .mm-close").first().click(); await p.waitForTimeout(400); }
  ok("fechar a pergunta mantém o leitor aberto", (await p.locator(".leitor-ov").count()) === 1);
  // selecionar e perguntar direto da barra
  await sel("A decadência atinge", 0.5);
  ok("barra da seleção: Perguntar à IA ao lado do Gerar", await p.evaluate(() => { const b = document.querySelector(".leitor-barra:not(.leitor-grifo-menu)"); return !b.hidden && !!b.querySelector("[data-perguntar]"); }));
  await p.click(".leitor-barra [data-perguntar]"); await p.waitForTimeout(1200);
  ok("…e abre a pergunta com o trecho selecionado, sem grifar", (await p.evaluate(() => [...document.querySelectorAll(".mm-overlay .ia-trecho")].map((x) => x.textContent).join(""))).startsWith("A decad") && (await p.evaluate((id) => window.app.store.anotacoesDoDoc(id).length, id)) === 1);
  await p.locator(".mm-overlay .mm-close").first().click(); await p.waitForTimeout(400);
  // atalhos do teclado: recolhidos
  const at = await p.evaluate(() => { const d = document.querySelector(".leitor-atalhos"); return { existe: !!d, aberto: d && d.open, txt: d && d.querySelector("summary").textContent.trim() }; });
  ok("atalhos do teclado recolhidos num expansível", at.existe && !at.aberto && /Atalhos do teclado/.test(at.txt), JSON.stringify(at));
  await p.click(".leitor-atalhos > summary"); await p.waitForTimeout(200);
  ok("abrir o expansível mostra os atalhos (inclusive Ctrl 0 e Ctrl P na vista PDF)", await p.evaluate(() => { const t = document.querySelector(".leitor-atalhos").innerText; return /F7/.test(t) && /Ctrl\s*0/.test(t) && /Ctrl\s*P/.test(t); }));
  // nota da página: «Nota» em negrito e o destino explicado
  ok("nota da página: «Nota» em negrito e diz que fica com o material, em «Grifos e notas» (F74 E3)", await p.evaluate(() => { const l = document.querySelector(".leitor-nota-rot"); return l.querySelector("b")?.textContent === "Nota" && /fica com o material/.test(l.textContent) && l.querySelectorAll("b")[1]?.textContent === "Grifos e notas"; }));
  // vista Texto: clicar no grifo abre o mesmo menu; apagar por ele
  await p.click('.leitor-modo [data-modo="texto"]'); await p.waitForTimeout(400);
  await p.click(".leitor-texto mark.ann"); await p.waitForTimeout(300);
  ok("vista Texto: clicar no grifo abre o mesmo menu", await p.evaluate(() => !document.querySelector(".leitor-grifo-menu").hidden));
  await p.click('.leitor-grifo-menu [data-g="apagar"]'); await p.waitForTimeout(300);
  await p.locator(".modal-overlay", { hasText: "Apagar esta anotação?" }).locator("button", { hasText: "Confirmar" }).click(); await p.waitForTimeout(500);
  ok("menu › Apagar: pede confirmação e apaga o grifo", (await p.evaluate((id) => window.app.store.anotacoesDoDoc(id).length, id)) === 0 && (await p.locator(".leitor-texto mark.ann").count()) === 0);
  ok("lista de anotações sem grifos não mostra ações órfãs", (await p.locator(".ann-mais").count()) === 0);
  ok("sem erros de página", !erros.length, erros.join(" | "));
  await ctx.close();
}
// 4b. v0.26d: grifar no PDF um trecho que o texto extraído não tem (tabela, figura, ordem
//     diferente) — antes o app mandava «grifar pela vista Texto»; agora grifa no próprio PDF.
//     E a nitidez: com o Windows em 125%, o canvas tem de ser 1:1 com os pixels da tela.
{
  const { ctx, p, erros } = await sessao({ dsf: 1.25 });
  // o mesmo PDF da Aula 05, com páginas de texto que não o acompanham
  const id = await p.evaluate(async () => {
    const st = window.app.store; const d0 = st.get().documentos.find((d) => d.titulo.startsWith("Aula 05"));
    const { pdfData } = await st.binarioDoc(d0.id);
    return st.addDocumento({ titulo: "Aula 06 · Texto extraído diferente", texto: "x", origem: "importado", pdfData, paginas: [{ n: 1, texto: "O extrator leu esta página de outro jeito: só um resumo, sem o parágrafo da decadência." }, { n: 2, texto: "Página dois." }], semDisciplina: true }).id;
  });
  await p.waitForTimeout(500);
  const temPdf = await p.evaluate((id) => window.app.store.temPdfDoc(window.app.store.get().documentos.find((d) => d.id === id)), id);
  await p.evaluate(() => { window.app.store.setConfig({ materialAgrupamento: "nenhum" }); window.app.navigate("documentos"); }); await p.waitForTimeout(800);
  await p.evaluate((id) => document.querySelector(`.doc-ler[data-id="${id}"]`).click(), id);
  await p.waitForSelector(".leitor"); await p.waitForTimeout(300);
  if (await p.locator('.leitor-modo [data-modo="pdf"]:not(.on)').count()) await p.click('.leitor-modo [data-modo="pdf"]');
  await p.waitForSelector(".leitor-pdf-pag .textLayer span", { timeout: 15000 }); await p.waitForTimeout(400);
  const nit = await p.evaluate(() => { const c = document.querySelector(".leitor-pdf-pag canvas"); const r = c.getBoundingClientRect(); const d = devicePixelRatio; return { d, buf: c.width, tela: r.width * d, x: r.left * d, y: r.top * d }; });
  ok("nitidez em 125%: o canvas tem 1 pixel de buffer por pixel da tela (antes: 943 px esticados em 943,75)", temPdf && Math.abs(nit.tela - nit.buf) < 0.05, JSON.stringify(nit));
  ok("página com texto no PDF: sem o aviso de página escaneada", (await p.locator(".leitor-pdf-aviso").count()) === 0);
  const alvo = await p.evaluate(() => { const s = [...document.querySelectorAll(".leitor-pdf-pag .textLayer span")].find((x) => x.textContent.includes("A decadência atinge")); const r = s.getBoundingClientRect(); return { x: r.left + 2, y: r.top + r.height / 2, x2: r.left + r.width * 0.6 }; });
  await p.mouse.move(alvo.x, alvo.y); await p.mouse.down(); await p.mouse.move(alvo.x2, alvo.y, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(500);
  const toasts = await p.evaluate(() => [...document.querySelectorAll(".toast")].map((t) => t.textContent).join(" / "));
  ok("selecionar no PDF um trecho que o texto não tem: a barra de grifo aparece (sem «grife pela vista Texto»)", await p.evaluate(() => !document.querySelector(".leitor-barra").hidden) && !/vista Texto/.test(toasts), toasts);
  await p.click('.leitor-barra [data-cor="verde"]'); await p.waitForTimeout(600);
  const an = await p.evaluate((id) => window.app.store.anotacoesDoDoc(id).map((a) => ({ c: a.citacao, so: !!a.soPdf, cor: a.cor })), id);
  ok("o grifo é guardado «só no PDF» com o trecho selecionado", an.length === 1 && an[0].so && /^A decad/.test(an[0].c) && an[0].cor === "verde", JSON.stringify(an));
  ok("o grifo é pintado sobre o PDF", (await p.locator(".leitor-pdf-grifo.cor-verde").count()) >= 1);
  ok("a lista de anotações mostra o grifo com a marca «só no PDF»", (await p.locator(".ann-item .ann-so-pdf").count()) === 1);
  // depois de um grifo, arrastar sobre o PDF seleciona de novo (antes: seleção vazia no WebView2)
  const alvo3 = await p.evaluate(() => { const s = [...document.querySelectorAll(".leitor-pdf-pag .textLayer span")].find((x) => x.textContent.includes("A prescrição extingue")); const r = s.getBoundingClientRect(); return { x: r.left + 2, y: r.top + r.height / 2, x2: r.left + r.width * 0.5 }; });
  await p.mouse.move(alvo3.x, alvo3.y); await p.mouse.down(); await p.mouse.move(alvo3.x2, alvo3.y, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(500);
  const sel2 = await p.evaluate(() => window.getSelection().toString());
  ok("depois de grifar, arrastar sobre o PDF seleciona outro trecho e a barra volta", /A prescrição/.test(sel2) && await p.evaluate(() => !document.querySelector(".leitor-barra").hidden), sel2.slice(0, 40));
  await p.evaluate(() => window.getSelection().removeAllRanges()); await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(os.tmpdir(), "e2e-leitor-so-pdf.png") });
  // trocar de página e voltar: o grifo continua pintado
  await p.click('[data-pag="1"]'); await p.waitForTimeout(800); await p.click('[data-pag="-1"]'); await p.waitForTimeout(1000);
  ok("ir à página 2 e voltar: o grifo «só no PDF» segue pintado", (await p.locator(".leitor-pdf-grifo.cor-verde").count()) >= 1);
  // comentar e mudar a cor pela lista
  await p.fill(".ann-item .ann-nota", "tabela do PDF"); await p.locator(".ann-item .ann-nota").blur();
  await p.click(".ann-item .ann-mais"); await p.waitForTimeout(300);
  await p.click('.leitor-grifo-menu [data-cor="vermelho"]'); await p.waitForTimeout(500);
  const an2 = await p.evaluate((id) => window.app.store.anotacoesDoDoc(id)[0], id);
  ok("comentário e troca de cor valem para o grifo «só no PDF»", an2.nota === "tabela do PDF" && an2.cor === "vermelho" && (await p.locator(".leitor-pdf-grifo.cor-vermelho").count()) >= 1);
  // vista Texto: não pinta nada em outro lugar, mas a anotação está na lista
  await p.click('.leitor-modo [data-modo="texto"]'); await p.waitForTimeout(400);
  ok("na vista Texto ele não é pintado em outro trecho, e continua na lista", (await p.locator(".leitor-texto mark.ann").count()) === 0 && (await p.locator(".ann-item .ann-so-pdf").count()) === 1);
  // fechar e reabrir: persiste
  await p.keyboard.press("Escape"); await p.waitForTimeout(500);
  await p.evaluate((id) => document.querySelector(`.doc-ler[data-id="${id}"]`).click(), id); await p.waitForSelector(".leitor"); await p.waitForTimeout(300);
  if (await p.locator('.leitor-modo [data-modo="pdf"]:not(.on)').count()) await p.click('.leitor-modo [data-modo="pdf"]');
  await p.waitForSelector(".leitor-pdf-grifo", { timeout: 15000 }).catch(() => {});
  ok("fechar e reabrir: o grifo «só no PDF» volta pintado", (await p.locator(".leitor-pdf-grifo.cor-vermelho").count()) >= 1);
  // v0.26g: Perguntar à IA num grifo «só no PDF» — o trecho não está no texto extraído; o pedido
  // não pode dizer à IA que ele está entre ⟦ ⟧
  {
    const gp = await p.evaluate(() => { const r = document.querySelector(".leitor-pdf-grifo").getBoundingClientRect(); return { x: r.left + 6, y: r.top + r.height / 2 }; });
    await p.mouse.click(gp.x, gp.y); await p.waitForTimeout(300);
    await p.click('.leitor-grifo-menu [data-g="perguntar"]'); await p.waitForTimeout(1000);
    const resumo = await p.evaluate(() => document.querySelector(".mm-overlay .ia-ctx > summary")?.textContent || "");
    ok("só no PDF: o detalhe recolhido avisa que o trecho não foi localizado e que as vizinhas não vão", /não foi localizado/.test(resumo) && /as páginas vizinhas não vão/.test(resumo) && /a pág\. 1, como contexto geral/.test(resumo) && !/começo da pág/.test(resumo) && await p.evaluate(() => !document.querySelector(".mm-overlay .ia-ctx").open), resumo.trim());
    globalThis.__pedidosIA = [];
    await p.click('.mm-overlay [data-ia-sug]'); await p.waitForTimeout(1500); // Onda 3a: «Explicar em outras palavras» é a 1ª sugestão da conversa
    // O mock responde JSON de flashcards a tudo; a conversa espera texto, e desde o M2 (auditoria F70/F72) a resposta
    // ilegível passa ao próximo modelo: o mesmo pedido chega várias vezes. Lê-se o primeiro (são idênticos).
    const corpo = (globalThis.__pedidosIA || [])[0] || "";
    let txt = ""; try { txt = JSON.parse(corpo).contents.map((c) => c.parts.map((x) => x.text).join("")).join("\n"); } catch (_) { txt = corpo; }
    (await import("node:fs")).writeFileSync(path.join(os.tmpdir(), "e2e-pedido-ia-so-pdf.txt"), txt);
    ok("só no PDF: o pedido final à IA não fala de ⟦ ⟧, diz que o trecho NÃO foi localizado e leva a página como contexto geral", txt.length > 0 && !/⟦|⟧/.test(txt) && /NÃO foi localizado no texto extraído/.test(txt) && /O extrator leu esta página de outro jeito/.test(txt) && /A decadência atinge/.test(txt), txt.slice(0, 200));
    ok("só no PDF: o pedido final não inclui páginas vizinhas (uma fonte só, a página atual)", (txt.match(/^\[\d+\] \(/gm) || []).length === 1 && !/fim da pág\.|começo da pág\.|Página dois\./.test(txt), (txt.match(/^\[\d+\] \([^\n]*/gm) || []).join(" | "));
    await p.locator(".mm-overlay .mm-close").first().click(); await p.waitForTimeout(400);
  }
  // Gerar a partir de um trecho só do PDF: leva o texto selecionado
  const alvo2 = await p.evaluate(() => { const s = [...document.querySelectorAll(".leitor-pdf-pag .textLayer span")].find((x) => x.textContent.includes("A prescrição extingue")); const r = s.getBoundingClientRect(); return { x: r.left + 2, y: r.top + r.height / 2, x2: r.left + r.width * 0.7 }; });
  await p.mouse.move(alvo2.x, alvo2.y); await p.mouse.down(); await p.mouse.move(alvo2.x2, alvo2.y, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(500);
  const barraG = await p.evaluate(() => ({ vis: !document.querySelector(".leitor-barra").hidden, sel: window.getSelection().toString().slice(0, 40) }));
  if (barraG.vis) await p.click(".leitor-barra [data-gerar]"); await p.waitForTimeout(2500);
  const trecho = await p.evaluate(() => [...document.querySelectorAll(".mm-overlay, .modal-overlay:not(.leitor-ov)")].map((m) => m.innerText).join(" | "));
  ok("«Gerar» de um trecho só do PDF abre com o texto selecionado", /A prescrição extingue/.test(trecho), JSON.stringify(barraG) + " " + trecho.slice(0, 120));
  await p.keyboard.press("Escape"); await p.waitForTimeout(400);
  // PDF só de imagem (escaneado): sem texto para selecionar — o leitor avisa em vez de nada acontecer
  const semTexto = (() => { // PDF mínimo com um retângulo desenhado e nenhum texto
    const NL = String.fromCharCode(10);
    const cs = "0.6 0.6 0.6 rg 60 500 470 260 re f";
    const objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R >>", ["<< /Length " + cs.length + " >>", "stream", cs, "endstream"].join(NL)];
    let pdf = "%PDF-1.4" + NL; const offs = [];
    objs.forEach((o, i) => { offs.push(pdf.length); pdf += [(i + 1) + " 0 obj", o, "endobj", ""].join(NL); });
    const x = pdf.length;
    pdf += ["xref", "0 " + (objs.length + 1), "0000000000 65535 f "].join(NL) + NL + offs.map((o) => String(o).padStart(10, "0") + " 00000 n " + NL).join("") + ["trailer", "<< /Size " + (objs.length + 1) + " /Root 1 0 R >>", "startxref", String(x), "%%EOF"].join(NL);
    return "data:application/pdf;base64," + Buffer.from(pdf, "latin1").toString("base64");
  })();
  if (await p.locator(".leitor-ov").count()) { await p.click("[data-fechar]"); await p.waitForTimeout(500); }
  const idImg = await p.evaluate((pdfData) => window.app.store.addDocumento({ titulo: "Aula 07 · Escaneada", texto: "x", origem: "importado", pdfData, semDisciplina: true, paginas: [{ n: 1, texto: "Texto lido pela Visão." }] }).id, semTexto);
  await p.waitForTimeout(500);
  await p.evaluate(() => window.app.navigate("documentos")); await p.waitForTimeout(700);
  await p.evaluate((id) => document.querySelector(`.doc-ler[data-id="${id}"]`).click(), idImg); await p.waitForSelector(".leitor"); await p.waitForTimeout(300);
  if (await p.locator('.leitor-modo [data-modo="pdf"]:not(.on)').count()) await p.click('.leitor-modo [data-modo="pdf"]');
  await p.waitForSelector(".leitor-pdf-pag canvas", { timeout: 15000 }); await p.waitForTimeout(500);
  const aviso = await p.locator(".leitor-pdf-aviso").innerText().catch(() => "");
  ok("página escaneada (sem texto no PDF): o leitor avisa que dá para ler, mas não grifar", /imagem/.test(aviso) && /grifar/.test(aviso), aviso);
  await p.screenshot({ path: path.join(os.tmpdir(), "e2e-leitor-escaneada.png") });
  await p.click("[data-fechar]"); await p.waitForTimeout(400);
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
  // v0.26e: os ajustes (largura, página inteira) ficam à vista no celular, com área de toque
  const aj = await p.evaluate(() => [...document.querySelectorAll(".leitor-zoom button")].map((b) => { const r = b.getBoundingClientRect(); return { z: b.dataset.zoom || "imprimir", vis: r.width > 0 && r.right <= innerWidth, w: Math.round(r.width), h: Math.round(r.height), rot: b.getAttribute("aria-label") }; }));
  ok("celular: «Ajustar à largura» e «Página inteira» visíveis, todos os controles dentro da tela", aj.length === 6 && aj.every((b) => b.vis && b.h >= 30) && aj.some((b) => b.rot === "Ajustar à largura") && aj.some((b) => b.rot === "Página inteira"), JSON.stringify(aj));
  { const w0 = await p.evaluate(() => Math.round(document.querySelector(".leitor-pdf-pag").getBoundingClientRect().width)); await p.tap('.leitor-zoom [data-zoom="+"]'); await p.waitForTimeout(900); await p.tap('.leitor-zoom-aj[data-zoom="largura"]'); await p.waitForTimeout(900);
    ok("celular: tocar em «Ajustar à largura» volta a página à largura da tela", await p.evaluate((w0) => Math.round(document.querySelector(".leitor-pdf-pag").getBoundingClientRect().width) === w0 && document.querySelector('.leitor-zoom-aj[data-zoom="largura"]').classList.contains("on"), w0)); }
  // o menu do «⋯» (encostado na borda direita) não se espreme numa coluna: mesma largura do menu do grifo
  {
    await p.evaluate(() => { const st = window.app.store; const d = st.get().documentos.find((x) => x.titulo.startsWith("Aula 05")); st.addAnotacao({ docId: d.id, pagina: 1, inicio: 25, fim: 60, cor: "amarelo" }); });
    await p.click('.leitor-abas [data-aba="notas"]'); await p.waitForTimeout(400);
    await p.tap(".ann-mais"); await p.waitForTimeout(300);
    const wl = await p.evaluate(() => { const r = document.querySelector(".leitor-grifo-menu").getBoundingClientRect(); return { w: Math.round(r.width), l: Math.round(r.left), r: Math.round(r.right) }; });
    await p.keyboard.press("Escape"); await p.waitForTimeout(200);
    await p.click('.leitor-abas [data-aba="texto"]'); await p.waitForTimeout(900);
    const pt = await p.evaluate(() => { const r = document.querySelector(".leitor-pdf-grifo").getBoundingClientRect(); return { x: r.left + 4, y: r.top + r.height / 2 }; });
    await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(300);
    const wg = await p.evaluate(() => Math.round(document.querySelector(".leitor-grifo-menu").getBoundingClientRect().width));
    await p.keyboard.press("Escape"); await p.waitForTimeout(200);
    ok("celular: o menu do «⋯» abre na largura natural (igual ao do grifo) e dentro da tela", Math.abs(wl.w - wg) <= 2 && wl.w > 300 && wl.l >= 0 && wl.r <= 390, JSON.stringify({ lista: wl, grifo: wg }));
    await p.evaluate(() => { const st = window.app.store; for (const a of st.get().anotacoes || []) st.removerAnotacao(a.id); });
    await p.waitForTimeout(300);
  }
  ok("celular: o expansível de atalhos do teclado não aparece no toque", await p.evaluate(() => !document.querySelector(".leitor-atalhos")?.offsetParent));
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
  ok("…com a nota intacta e na mesma página", (await p.inputValue(".leitor-nota-pag")) === "nota no celular" && (await p.inputValue(".leitor-pag-num")) === "1");
  ok("celular: sem erros de página", !erros.length, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((x) => x.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

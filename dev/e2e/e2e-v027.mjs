// Ponta a ponta v0.27 (relato do usuário de 06/12/2026). node e2e-v027.mjs <saida>
// 1. Rolagem «travada»: um gesto contínuo de rolagem (dedo, touchpad) com o app gravando em segundo
//    plano a cada 250 ms. Antes, cada gravação redesenhava a tela e devolvia a rolagem ao ponto de
//    antes: andava ~140 px de 900. Agora a rolagem vai até o fim e o redesenho espera o gesto parar.
// 2. Caderno: «- » virava lista (Backspace logo depois desfaz), «x / 2» não abre menu, expoente e
//    índice (Ctrl + . / Ctrl + ,) e o painel de símbolos (Σ).
// 3. Modo foco: cartão largo, enunciado só um degrau acima das alternativas, A− / A+ e teclas.
// 4. Leitor: número da página editável (Enter, fora do intervalo, Esc), retomada na última página
//    lida e «Imprimir grifos e notas» (quadro isolado, por página, filtro por cor).
// 5. Ditado no chat: microfone falso do navegador + Gemini simulado; o texto vai para o CAMPO, não
//    é enviado; Esc cancela sem fechar o chat; falha → «Tentar de novo» com a mesma gravação.
import { chromium } from "playwright-core"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const DITADO = "Qual é o prazo prescricional da reparação civil, art. 206, § 3º, V?";
let modoIA = "ok"; // ok | falha
const pedidos = [];

async function sessao({ w = 1366, h = 768 } = {}) {
  const movel = w <= 560;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "v27-")), { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel, permissions: ["microphone"], args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
  await ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (u.startsWith("https://generativelanguage.googleapis.com/")) {
      pedidos.push(r.request().postData() || "");
      await new Promise((s) => setTimeout(s, 500));
      if (modoIA === "falha") return r.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ error: { code: 400, message: "API key not valid.", status: "INVALID_ARGUMENT" } }) });
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: DITADO + "\n" }] }, finishReason: "STOP" }] }) });
    }
    if (!(u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:"))) return r.abort();
    return r.continue();
  });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  return { ctx, p, erros };
}

// ---------- 1. Rolagem com gravação em segundo plano ----------
{
  const { ctx, p, erros } = await sessao();
  await p.evaluate(() => window.app.navigate("planejamento")); await p.waitForTimeout(900);
  const cdp = await ctx.newCDPSession(p);
  await p.evaluate(() => {
    document.getElementById("content").scrollTop = 0;
    window.__renders = 0;
    new MutationObserver(() => window.__renders++).observe(document.getElementById("app"), { childList: true });
    window.__fundo = setInterval(() => window.app.store.setSyncNuvemMeta({ e2e: Date.now() }), 250);
  });
  const gesto = cdp.send("Input.synthesizeScrollGesture", { x: 800, y: 460, yDistance: -900, speed: 600, gestureSourceType: "mouse" });
  await p.waitForTimeout(900);
  const durante = await p.evaluate(() => window.__renders);
  await gesto; await p.waitForTimeout(200);
  const fim = await p.evaluate(() => Math.round(document.getElementById("content").scrollTop));
  await p.evaluate(() => clearInterval(window.__fundo)); await p.waitForTimeout(900);
  const depois = await p.evaluate(() => ({ r: window.__renders, top: Math.round(document.getElementById("content").scrollTop) }));
  ok("rolagem contínua com gravações a cada 250 ms chega ao fim (antes: ~140 px de 900)", fim >= 850, `${fim} px`);
  ok("durante o gesto a tela não é redesenhada", durante === 0, `${durante} redesenhos`);
  ok("parado o gesto, o redesenho acontece e mantém a posição", depois.r >= 1 && Math.abs(depois.top - fim) <= 2, `${depois.r} redesenhos, ${depois.top} px`);
  ok("rolagem: sem erro de página", !erros.length, erros[0] || "");
  await ctx.close();
}

// ---------- 2. Caderno: expressões matemáticas ----------
{
  const { ctx, p, erros } = await sessao();
  await p.evaluate(() => window.app.store.addResumo({ titulo: "Matemática financeira", conteudoHTML: "<p><br></p>" }));
  await p.evaluate(() => window.app.navigate("resumos")); await p.waitForTimeout(800);
  if (!(await p.locator(".cad-no-pag", { hasText: "Matemática" }).isVisible().catch(() => false))) { await p.locator(".cad-no-nome", { hasText: "Sem caderno" }).click(); await p.waitForTimeout(300); }
  await p.locator(".cad-no-pag", { hasText: "Matemática" }).click(); await p.waitForTimeout(700);
  const ed = p.locator("[data-cad-editor]"); await ed.click();
  await p.keyboard.type("- ", { delay: 20 }); await p.waitForTimeout(150);
  const virouLista = await ed.evaluate((e) => !!e.querySelector("ul"));
  await p.keyboard.press("Backspace"); await p.waitForTimeout(150);
  await p.keyboard.type("3 + 5 = 2", { delay: 12 });
  const linha1 = await ed.evaluate((e) => ({ ul: !!e.querySelector("ul"), txt: e.textContent }));
  ok("«- » vira lista, e Backspace logo depois volta ao sinal de menos", virouLista && !linha1.ul && /^-\s3 \+ 5 = 2$/.test(linha1.txt.replace(/ /g, " ")), JSON.stringify(linha1.txt));
  await p.keyboard.press("Enter"); await p.keyboard.type("x / 2 = 4", { delay: 12 }); await p.waitForTimeout(150);
  ok("«x / 2 = 4» fica como texto, sem abrir o menu", (await p.locator(".rt-slash-menu").count()) === 0 && /x \/ 2 = 4/.test((await ed.textContent()).replace(/ /g, " ")));
  await p.keyboard.press("Enter"); await p.keyboard.type("x", { delay: 12 }); await p.keyboard.press("Control+."); await p.keyboard.type("2", { delay: 12 }); await p.keyboard.press("Control+.");
  await p.keyboard.type(" + a", { delay: 12 }); await p.keyboard.press("Control+,"); await p.keyboard.type("1", { delay: 12 }); await p.keyboard.press("Control+,");
  const sup = await ed.evaluate((e) => ({ sup: e.querySelector("sup")?.textContent, sub: e.querySelector("sub")?.textContent }));
  ok("Ctrl + . faz expoente e Ctrl + , faz índice", sup.sup === "2" && sup.sub === "1", JSON.stringify(sup));
  await p.keyboard.press("Enter"); await p.keyboard.type("10 ", { delay: 12 });
  await p.locator('.rt-toolbar [data-rt="math"]').dispatchEvent("mousedown"); await p.waitForTimeout(250);
  ok("botão Σ abre o painel de expressão", (await p.locator(".rt-mat").count()) === 1);
  await p.locator('.rt-mat [data-sim="÷"]').click(); await p.keyboard.type(" 2", { delay: 12 });
  ok("o símbolo do painel entra no ponto do cursor", /10 ÷ 2/.test((await ed.textContent()).replace(/ /g, " ")));
  await p.keyboard.press("Escape"); await p.waitForTimeout(1500);
  await p.evaluate(() => window.app.navigate("hoje")); await p.waitForTimeout(400);
  const salvo = await p.evaluate(() => window.app.store.get().resumos.find((r) => r.titulo === "Matemática financeira").conteudoHTML);
  ok("o conteúdo com expoente, índice e símbolos fica salvo", /<sup>2<\/sup>/.test(salvo) && /<sub>1<\/sub>/.test(salvo) && /÷/.test(salvo), salvo.slice(0, 120));
  ok("caderno: sem erro de página", !erros.length, erros[0] || "");
  await ctx.close();
}

// ---------- 3. Modo foco: largura e tamanho da letra ----------
for (const [w, h] of [[1366, 768], [390, 844]]) {
  const { ctx, p, erros } = await sessao({ w, h });
  await p.evaluate(() => window.app.navigate("pratica")); await p.waitForTimeout(900);
  await p.locator('[data-action="entrar-foco"], [data-action="praticar-agora"]').first().click(); await p.waitForTimeout(900);
  const medir = () => p.evaluate(() => ({ card: Math.round(document.querySelector(".fq-qcard").getBoundingClientRect().width), enun: parseFloat(getComputedStyle(document.querySelector(".fq-qenun")).fontSize), alt: parseFloat(getComputedStyle(document.querySelector(".fq-qcard .alt")).fontSize), pct: document.querySelector(".fq-fonte-pct")?.textContent }));
  const m0 = await medir();
  if (w > 560) ok(`foco ${w}: cartão de questão largo (antes 560 px)`, m0.card >= 860, `${m0.card} px`);
  else ok(`foco ${w}: cartão ocupa a largura do celular`, m0.card >= w - 40, `${m0.card} px`);
  ok(`foco ${w}: enunciado só um degrau acima das alternativas (antes 48%)`, m0.enun / m0.alt <= 1.15, `${m0.enun} × ${m0.alt}`);
  await p.locator('[data-foco-fonte="1"]').click(); await p.waitForTimeout(150);
  const m1 = await medir();
  ok(`foco ${w}: A+ aumenta enunciado e alternativas juntos`, m1.enun > m0.enun && m1.alt > m0.alt && (w <= 560 || m1.pct === "110%"), `${m1.enun} × ${m1.alt} ${m1.pct || ""}`);
  await p.keyboard.press("-"); await p.keyboard.press("-"); await p.waitForTimeout(150);
  const m2 = await medir();
  ok(`foco ${w}: tecla − diminui`, m2.alt < m0.alt, `${m2.alt}`);
  ok(`foco ${w}: o tamanho fica guardado`, (await p.evaluate(() => localStorage.getItem("mentor_foco_escala_v1"))) === "0.92");
  await p.screenshot({ path: `${OUT}/v027-foco-${w}.png` });
  ok(`foco ${w}: sem erro de página`, !erros.length, erros[0] || "");
  await ctx.close();
}

// ---------- 4. Leitor: ir à página, retomar e imprimir grifos e notas ----------
{
  const { ctx, p, erros } = await sessao();
  const docId = await p.evaluate(() => {
    const st = window.app.store; const s = st.get();
    const top = s.topicos.find((t) => t.nome === "Prescrição e decadência");
    const pags = Array.from({ length: 12 }, (_, i) => ({ n: i + 1, texto: `Capítulo ${i + 1}\n` + Array.from({ length: 12 }, (_, k) => `Parágrafo ${k + 1} do capítulo ${i + 1}, texto de estudo.`).join("\n") }));
    const d = st.addDocumento({ titulo: "Apostila de teste", texto: pags.map((x) => x.texto).join("\n\n"), topicoId: top.id, topicoIds: [top.id], origem: "importado", paginas: pags });
    return (d && d.id) || st.get().documentos.find((x) => x.titulo === "Apostila de teste").id;
  });
  await p.evaluate(async (id) => { const m = await import("/src/leitor.js"); await m.abrirLeitor(window.app, id); }, docId);
  await p.waitForSelector(".leitor"); await p.waitForTimeout(400);
  const campo = p.locator(".leitor-pag-num");
  const pagina = async () => ({ v: await campo.inputValue(), cap: ((await p.locator(".leitor-texto").textContent()) || "").match(/Capítulo (\d+)/)?.[1] });
  ok("leitor: material novo abre na pág. 1", (await pagina()).v === "1");
  await campo.click(); await p.keyboard.type("7"); await p.keyboard.press("Enter"); await p.waitForTimeout(400);
  let pg = await pagina(); ok("leitor: digitar 7 + Enter vai à pág. 7", pg.v === "7" && pg.cap === "7", JSON.stringify(pg));
  await campo.click(); await p.keyboard.type("40"); await p.keyboard.press("Enter"); await p.waitForTimeout(300);
  pg = await pagina(); ok("leitor: página inexistente avisa e fica onde está", pg.v === "7" && /vai da pág\. 1 à 12/.test((await p.locator(".toast").allTextContents()).join(" ")), JSON.stringify(pg));
  await campo.click(); await p.keyboard.type("3"); await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  ok("leitor: Esc no campo desfaz o número e não fecha o leitor", (await campo.inputValue()) === "7" && (await p.locator(".leitor").count()) === 1);
  await p.locator(".leitor-ov [data-fechar]").click(); await p.waitForTimeout(400);
  await p.evaluate(async (id) => { const m = await import("/src/leitor.js"); await m.abrirLeitor(window.app, id); }, docId);
  await p.waitForSelector(".leitor"); await p.waitForTimeout(400);
  ok("leitor: reabrir retoma na última página lida", (await campo.inputValue()) === "7");
  await p.evaluate((id) => {
    const st = window.app.store; const d = st.get().documentos.find((x) => x.id === id);
    const a = st.addAnotacao({ docId: id, pagina: 2, inicio: 10, fim: 40, cor: "vermelho" }); st.editarAnotacao(a.id, { nota: "Comentário do grifo vermelho." });
    st.addAnotacao({ docId: id, pagina: 4, inicio: 10, fim: 40, cor: "amarelo" });
    st.addNotaRapida({ texto: `${d.titulo} (pág. 4)\nNota da página quatro.`, tela: "leitor", docId: id, pagina: 4 });
    st.addNotaRapida({ texto: `${d.titulo} (pág. 9)\nNota antiga, só pelo título.`, tela: "leitor" });
    st.addNotaRapida({ texto: `Outro material (pág. 4)\nNão deve sair.`, tela: "leitor" });
  }, docId);
  const imprimir = async (cor, notas) => {
    await p.locator("[data-imprimir-grifos]").click(); await p.waitForTimeout(300);
    if (cor) await p.locator(`.op-impressao input[value="${cor}"]`).check();
    if (notas === false) await p.locator('.op-impressao input[name="op-notas"][value="nao"]').check();
    await p.locator('.op-impressao [data-x="ok"]').click(); await p.waitForTimeout(150);
    return p.evaluate(() => { const fs = document.querySelectorAll("iframe.leitor-impressao"); return fs.length ? fs[fs.length - 1].contentDocument.body.innerText : ""; });
  };
  const t1 = await imprimir(null, true);
  ok("imprimir grifos: por página, em ordem, com comentário e notas", /Página 2[\s\S]*Comentário do grifo vermelho[\s\S]*Página 4[\s\S]*Nota da página quatro[\s\S]*Página 9[\s\S]*Nota antiga/.test(t1) && !/Não deve sair/.test(t1), t1.replace(/\s+/g, " ").slice(0, 140));
  await p.waitForTimeout(400);
  const t2 = await imprimir("vermelho", false);
  ok("imprimir grifos: filtro «Cai em prova» e sem notas", /Página 2/.test(t2) && !/Página 4/.test(t2) && !/Comentário do grifo/.test(t2), t2.replace(/\s+/g, " ").slice(0, 100));
  ok("leitor: sem erro de página", !erros.length, erros[0] || "");
  await ctx.close();
}

// ---------- 5. Ditado no chat do Mentor ----------
{
  const { ctx, p, erros } = await sessao();
  await p.evaluate(() => window.app.store.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa", iaKeyReserva: "", iaPlano: "gratuito" }));
  await p.click("[data-tb-mentor]"); await p.waitForTimeout(400);
  const campo = p.locator("#chat-in");
  await campo.fill("Professor, ");
  await p.locator("[data-ditado]").click(); await p.waitForTimeout(300);
  ok("ditado: na 1ª vez com a chave gratuita, avisa que o Google pode usar a voz", /gratuita[\s\S]*treinar/.test(await p.locator(".modal-overlay .modal").innerText().catch(() => "")));
  await p.locator(".modal-overlay .btn-primary").last().click(); await p.waitForTimeout(1300);
  ok("ditado: grava com a faixa «Ouvindo» e o medidor reage", (await p.locator(".chat-ditado.gravando").isVisible()) && (await p.evaluate(() => Math.max(...[...document.querySelectorAll(".chat-ditado-onda i")].map((i) => Number(i.style.getPropertyValue("--n") || 0))))) > 0);
  await p.locator("[data-ditado-pronto]").click(); await p.waitForTimeout(1600);
  ok("ditado: o texto vai para o campo, depois do que já estava escrito", (await campo.inputValue()) === "Professor, " + DITADO, JSON.stringify(await campo.inputValue()));
  ok("ditado: nada é enviado à conversa", (await p.locator(".chat-msg.user").count()) === 0);
  const corpo = JSON.parse(pedidos.at(-1) || "{}");
  ok("ditado: o pedido leva o áudio e a instrução de ditado", !!corpo.contents?.[0]?.parts?.some((x) => x.inlineData && /^audio\//.test(x.inlineData.mimeType)) && /DITADO/.test(JSON.stringify(corpo.systemInstruction || {})));
  await campo.fill("");
  await p.locator("[data-ditado]").click(); await p.waitForTimeout(800);
  await p.keyboard.press("Escape"); await p.waitForTimeout(400);
  ok("ditado: Esc cancela sem enviar e sem fechar o chat", !(await p.locator("#chat-panel").evaluate((e) => e.classList.contains("oculto"))) && !(await p.locator(".chat-ditado").isVisible()) && (await campo.inputValue()) === "");
  modoIA = "falha";
  await p.locator("[data-ditado]").click(); await p.waitForTimeout(1000);
  await p.locator("[data-ditado-pronto]").click();
  await p.locator("[data-ditado-repetir]").waitFor({ timeout: 20000 }).catch(() => {});
  ok("ditado: falha mostra o motivo e «Tentar de novo»", (await p.locator("[data-ditado-repetir]").count()) === 1);
  modoIA = "ok";
  await p.locator("[data-ditado-repetir]").click(); await p.waitForTimeout(1600);
  ok("ditado: «Tentar de novo» reaproveita a mesma gravação", (await campo.inputValue()) === DITADO);
  await p.screenshot({ path: `${OUT}/v027-ditado.png` });
  ok("ditado: sem erro de página", !erros.length, erros[0] || "");
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

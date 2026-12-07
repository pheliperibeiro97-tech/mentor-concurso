// Ponta a ponta v0.27 (relato do usuário de 06/12/2026). node e2e-v027.mjs <saida>
// 1. Rolagem «travada»: um gesto contínuo de rolagem (dedo, touchpad) com o app gravando em segundo
//    plano a cada 250 ms. Antes, cada gravação redesenhava a tela e devolvia a rolagem ao ponto de
//    antes: andava ~140 px de 900. Agora a rolagem vai até o fim e o redesenho espera o gesto parar.
// 2. Caderno: «- » virava lista (Backspace logo depois desfaz), «x / 2» não abre menu, expoente e
//    índice (Ctrl + . / Ctrl + ,) e o painel de símbolos (Σ).
// 3. Modo foco: cartão largo, enunciado só um degrau acima das alternativas, A− / A+ e teclas.
//    1b (v0.27b). Toque simples num botão não arma a inércia (o redesenho é imediato); arrastar o
//    dedo rola até o fim com gravações em segundo plano.
//    2b (v0.27b). Colar expressões: a área de transferência REAL do Word (equação OMML) e de uma
//    página com KaTeX (dev/e2e/fixtures-colar), e LaTeX em texto puro, viram texto com sup/sub.
// 4. Leitor: número da página editável (Enter, fora do intervalo, Esc), retomada na última página
//    lida e a tela «Grifos e notas» (v0.27b): filtro por cor, chave de comentários e notas, ir à
//    página, Esc, e imprimir o que está à vista (quadro isolado, rótulos sem aspas).
// 5. Ditado no chat: microfone falso do navegador + Gemini simulado; o texto vai para o CAMPO, não
//    é enviado; Esc cancela sem fechar o chat; falha → «Tentar de novo» com a mesma gravação.
//    v0.27b: Cancelar ou fechar o chat durante a transcrição ABORTA o pedido (sem repetir) e avisa
//    que o áudio já foi; chave recusada → mensagem em português e «Abrir Configurações».
// 6. (v0.27b) Compositor do chat: anexar à direita do campo, os três botões alinhados e menores no
//    celular.
import { chromium } from "playwright-core"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const DITADO = "Qual é o prazo prescricional da reparação civil, art. 206, § 3º, V?";
let modoIA = "ok"; // ok | falha (erro comum) | chave (chave recusada) | lento (5 s, para cancelar) | semfala
const pedidos = [];
const esperar = async (f, ms) => { const t = Date.now(); while (!f() && Date.now() - t < ms) await new Promise((r) => setTimeout(r, 50)); };
const FIX = new URL("./fixtures-colar/", import.meta.url);

async function sessao({ w = 1366, h = 768 } = {}) {
  const movel = w <= 560;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "v27-")), { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel, permissions: ["microphone"], args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
  await ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (u.startsWith("https://generativelanguage.googleapis.com/")) {
      pedidos.push(r.request().postData() || "");
      await new Promise((s) => setTimeout(s, modoIA === "lento" ? 5000 : 500));
      // O pedido pode ter sido abortado pela página nesse meio tempo (Cancelar): responder falha.
      try {
        if (modoIA === "chave") return await r.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ error: { code: 400, message: "API key not valid. Please pass a valid API key.", status: "INVALID_ARGUMENT" } }) });
        if (modoIA === "falha") return await r.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ error: { code: 400, message: "Request contains an invalid argument.", status: "INVALID_ARGUMENT" } }) });
        return await r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: modoIA === "semfala" ? "[SEM FALA]" : DITADO + "\n" }] }, finishReason: "STOP" }] }) });
      } catch (_) { return; }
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

// ---------- 1b. Toque: um toque simples não atrasa o redesenho; arrastar o dedo rola ----------
{
  const { ctx, p, erros } = await sessao({ w: 390, h: 844 });
  await p.evaluate(() => window.app.navigate("planejamento")); await p.waitForTimeout(900);
  // Um toque que dispara uma gravação (como marcar algo): mede do clique ao redesenho.
  const medida = p.evaluate(() => new Promise((fim) => {
    let t0 = 0;
    const mo = new MutationObserver(() => { mo.disconnect(); fim(Math.round(performance.now() - t0)); });
    document.addEventListener("click", () => { t0 = performance.now(); mo.observe(document.getElementById("app"), { childList: true }); window.app.store.setSyncNuvemMeta({ e2e: Date.now() }); }, { once: true, capture: true });
    setTimeout(() => fim(-1), 4000);
  }));
  await p.waitForTimeout(150);
  const alvo = await p.locator("#content h1, #content h2").first().boundingBox();
  await p.touchscreen.tap(alvo.x + 20, alvo.y + alvo.height / 2);
  const ms = await medida;
  ok("toque simples: o redesenho do que ele gravou é imediato (antes: esperava 900 ms de inércia)", ms >= 0 && ms < 400, `${ms} ms`);
  const cdp = await ctx.newCDPSession(p);
  await p.evaluate(() => {
    document.getElementById("content").scrollTop = 0; window.__renders = 0;
    new MutationObserver(() => window.__renders++).observe(document.getElementById("app"), { childList: true });
    window.__fundo = setInterval(() => window.app.store.setSyncNuvemMeta({ e2e: Date.now() }), 250);
  });
  // Dedo de verdade: eventos de toque crus (o gesto sintético de toque não rola no Edge sem tela).
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 195, y: 780 }] });
  for (let i = 1; i <= 24; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 195, y: 780 - i * 25 }] }); await p.waitForTimeout(30); }
  const durante = await p.evaluate(() => window.__renders);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await p.waitForTimeout(100);
  const fim = await p.evaluate(() => Math.round(document.getElementById("content").scrollTop));
  await p.evaluate(() => clearInterval(window.__fundo)); await p.waitForTimeout(1300);
  const depois = await p.evaluate(() => ({ r: window.__renders, top: Math.round(document.getElementById("content").scrollTop) }));
  ok("toque: arrastar o dedo rola até o fim com gravações a cada 250 ms", fim >= 540, `${fim} px de 600`);
  ok("toque: durante o arrasto a tela não é redesenhada", durante === 0, `${durante} redesenhos`);
  ok("toque: solto o dedo, o redesenho vem e mantém a posição", depois.r >= 1 && Math.abs(depois.top - fim) <= 2, `${depois.r} redesenhos, ${depois.top} px`);
  ok("toque: sem erro de página", !erros.length, erros[0] || "");
  await ctx.close();
}

// ---------- 2b. Colar expressões no Caderno (área de transferência real) ----------
{
  const { ctx, p, erros } = await sessao();
  const amostra = (n) => ({ html: fs.readFileSync(new URL(`${n}.html`, FIX), "utf8"), txt: fs.readFileSync(new URL(`${n}.txt`, FIX), "utf8") });
  const casos = {
    word: amostra("word"),
    katex: amostra("katex"),
    latex: { html: "", txt: "Montante $M = C(1+i)^n$ e Bhaskara \\[x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}\\]. Custa R$ 10,00 e R$ 20,00." },
  };
  for (const n of Object.keys(casos)) await p.evaluate((t) => window.app.store.addResumo({ titulo: t, conteudoHTML: "<p><br></p>" }), "Colar " + n);
  await p.evaluate(() => window.app.navigate("resumos")); await p.waitForTimeout(800);
  if (!(await p.locator(".cad-no-pag", { hasText: "Colar word" }).isVisible().catch(() => false))) { await p.locator(".cad-no-nome", { hasText: "Sem caderno" }).click(); await p.waitForTimeout(300); }
  const colar = async (n) => {
    await p.locator(".cad-no-pag", { hasText: "Colar " + n }).first().click(); await p.waitForTimeout(600);
    const ed = p.locator("[data-cad-editor]"); await ed.click();
    await ed.evaluate((el, a) => {
      const dt = new DataTransfer(); if (a.html) dt.setData("text/html", a.html); dt.setData("text/plain", a.txt);
      // Sem tratamento do app, o navegador colaria o texto puro: simula isso.
      if (el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }))) document.execCommand("insertText", false, a.txt);
    }, casos[n]);
    await p.waitForTimeout(400);
    return ed.evaluate((e) => e.innerHTML.replace(/\u00a0/g, " "));
  };
  const w = await colar("word");
  ok("colar do Word: a equação vem (antes sumia)", /M = C\(1 \+ i\)<sup>n<\/sup>/.test(w) && /x = \(−b ± √\(b<sup>2<\/sup> − 4ac\)\)\/\(2a\)/.test(w) && /∑<sub>i=1<\/sub><sup>n<\/sup> x<sub>i<\/sub>/.test(w), w.slice(0, 160));
  ok("colar do Word: sem imagem de reserva nem parágrafo vazio de quebras", !/<img/.test(w) && !/<p>\s*<\/p>/.test(w) && !/msEquation/.test(w));
  ok("colar do Word: o sobrescrito comum do Word continua", /x<sup>2<\/sup> \(sobrescrito/.test(w) && /H<sub>2<\/sub>O/.test(w));
  const k = await colar("katex");
  ok("colar de página com KaTeX: uma vez só, com expoente e índice (antes vinha duplicada e achatada)", /O montante é M = C\(1 \+ i\)<sup>n<\/sup>, e as raízes/.test(k) && !/katex/.test(k) && (k.match(/M = C/g) || []).length === 1, k.slice(0, 160));
  ok("colar de página com KaTeX: frações, raiz, limite e combinação legíveis", /C\(n, p\) = n!\/\(p!\(n − p\)!\)/.test(k) && /lim<sub>x→0<\/sub>/.test(k) && /∛27 = 3/.test(k));
  const l = await colar("latex");
  ok("colar LaTeX em texto: vira expressão; «R$ 10,00» fica como dinheiro", /M = C\(1 \+ i\)<sup>n<\/sup>/.test(l) && /x = \(−b ± √\(b<sup>2<\/sup> − 4ac\)\)\/\(2a\)\./.test(l) && /R\$ 10,00 e R\$ 20,00/.test(l), l.slice(0, 200));
  await p.evaluate(() => window.app.navigate("hoje")); await p.waitForTimeout(1200);
  const salvo = await p.evaluate(() => window.app.store.get().resumos.find((r) => r.titulo === "Colar word").conteudoHTML);
  ok("colar: a expressão colada fica salva", /<sup>n<\/sup>/.test(salvo) && /√/.test(salvo));
  ok("colar: sem erro de página", !erros.length, erros[0] || "");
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
  // Tela «Grifos e notas» (v0.27b): o que está à vista é o que sai na impressão.
  await p.locator("[data-ver-grifos]").click(); await p.waitForTimeout(300);
  const lista = () => p.locator(".lr-lista").innerText();
  const imprimir = async () => {
    await p.locator("[data-lr-imprimir]").click(); await p.waitForTimeout(200);
    return p.evaluate(() => { const fs = document.querySelectorAll("iframe.leitor-impressao"); return fs.length ? fs[fs.length - 1].contentDocument.body.innerText : ""; });
  };
  const v1 = await lista();
  ok("grifos e notas: por página, em ordem, com comentário e notas", /Página 2[\s\S]*Comentário do grifo vermelho[\s\S]*Página 4[\s\S]*Nota da página quatro[\s\S]*Página 9[\s\S]*Nota antiga/.test(v1) && !/Não deve sair/.test(v1), v1.replace(/\s+/g, " ").slice(0, 140));
  const t1 = await imprimir();
  ok("imprimir: sai o mesmo que está na tela", /Página 2[\s\S]*Comentário do grifo vermelho[\s\S]*Página 4[\s\S]*Nota da página quatro[\s\S]*Página 9[\s\S]*Nota antiga/.test(t1) && !/Não deve sair/.test(t1) && !/[«»]/.test(t1), t1.replace(/\s+/g, " ").slice(0, 140));
  await p.locator('[data-lr-cor="vermelho"]').click(); await p.waitForTimeout(150);
  const rot = await p.locator("[data-lr-imprimir]").getAttribute("aria-label");
  ok("grifos e notas: rótulo «Imprimir só os que caem em prova», sem aspas", rot === "Imprimir só os que caem em prova", rot || "");
  const v2 = await lista();
  ok("grifos e notas: filtro por cor; nota de página sem grifo da cor fica de fora", /Página 2/.test(v2) && !/Página 4/.test(v2) && !/Página 9/.test(v2), v2.replace(/\s+/g, " ").slice(0, 100));
  await p.locator("[data-lr-notas]").click(); await p.waitForTimeout(150);
  const t2 = await imprimir();
  ok("imprimir: filtro «Cai em prova» e sem comentários", /Página 2/.test(t2) && !/Página 4/.test(t2) && !/Comentário do grifo/.test(t2) && /só cai em prova/.test(t2), t2.replace(/\s+/g, " ").slice(0, 120));
  await p.locator('[data-lr-ir="2"]').click(); await p.waitForTimeout(400);
  ok("grifos e notas: «Ir para a página» fecha a tela e leva à pág. 2", (await p.locator(".leitor-resumo").count()) === 0 && (await campo.inputValue()) === "2");
  await p.locator("[data-ver-grifos]").click(); await p.waitForTimeout(300); await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  ok("grifos e notas: Esc volta à leitura sem fechar o leitor", (await p.locator(".leitor-resumo").count()) === 0 && (await p.locator(".leitor").count()) === 1);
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
  const sysDitado = JSON.stringify(corpo.systemInstruction || {});
  ok("ditado: o pedido leva o áudio e a instrução de transcrição literal, com a marca [SEM FALA] e sem exemplos prontos", !!corpo.contents?.[0]?.parts?.some((x) => x.inlineData && /^audio\//.test(x.inlineData.mimeType)) && /transcrição LITERAL/.test(sysDitado) && /\[SEM FALA\]/.test(sysDitado) && !/Súmula 7/.test(sysDitado));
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
  // Cancelar durante a transcrição: o pedido é abortado de verdade e não é repetido (antes o
  // cancelamento parecia falha passageira e o pedido saía de novo).
  const abortados = [];
  p.on("requestfailed", (r) => { if (r.url().startsWith("https://generativelanguage.googleapis.com/")) abortados.push(r.failure()?.errorText || "?"); });
  const transcrevendoECancela = async (acao) => {
    await campo.fill("");
    await p.locator("[data-ditado]").click(); await p.waitForTimeout(1000);
    const antes = pedidos.length;
    await p.locator("[data-ditado-pronto]").click();
    await esperar(() => pedidos.length > antes, 8000);
    const n0 = pedidos.length, a0 = abortados.length;
    await acao();
    await p.waitForTimeout(300);
    const aviso = (await p.locator(".toast").allTextContents()).join(" ");
    await p.waitForTimeout(6000);
    return { abortou: abortados.length > a0, repetiu: pedidos.length !== n0, aviso, campo: await campo.inputValue() };
  };
  modoIA = "lento";
  const c1 = await transcrevendoECancela(() => p.locator(".chat-ditado [data-ditado-cancelar]").click());
  ok("ditado: Cancelar na transcrição interrompe o pedido e não repete", c1.abortou && !c1.repetiu, JSON.stringify(c1).slice(0, 160));
  ok("ditado: o aviso diz que o áudio já tinha sido enviado; nada entra no campo", /já tinha sido enviado/.test(c1.aviso) && c1.campo === "", c1.aviso.slice(0, 120));
  const c2 = await transcrevendoECancela(() => p.locator("#chat-panel .chat-x").click());
  ok("ditado: fechar o chat na transcrição interrompe o pedido e não repete", c2.abortou && !c2.repetiu && /já tinha sido enviado/.test(c2.aviso), JSON.stringify(c2).slice(0, 160));
  await p.click("[data-tb-mentor]"); await p.waitForTimeout(400);
  ok("ditado: reaberto o chat, o campo está vazio e sem faixa", (await campo.inputValue()) === "" && !(await p.locator(".chat-ditado").isVisible()));
  // Chave recusada: português, sem «Tentar de novo», com atalho para as Configurações.
  modoIA = "chave";
  await p.locator("[data-ditado]").click(); await p.waitForTimeout(1000);
  await p.locator("[data-ditado-pronto]").click();
  await p.locator("[data-ditado-config]").waitFor({ timeout: 20000 }).catch(() => {});
  const faixaTxt = (await p.locator(".chat-ditado").innerText().catch(() => "")).replace(/\s+/g, " ");
  ok("ditado: chave recusada → mensagem em português, sem «Tentar de novo»", /chave do Gemini não foi aceita/.test(faixaTxt) && !/API key/i.test(faixaTxt) && (await p.locator("[data-ditado-repetir]").count()) === 0, faixaTxt.slice(0, 160));
  await p.screenshot({ path: `${OUT}/v027-ditado-chave.png` });
  await p.locator("[data-ditado-config]").click(); await p.waitForTimeout(800);
  ok("ditado: «Abrir Configurações» leva à tela de Configurações", await p.evaluate(() => window.app.rotaAtual === "config"));
  modoIA = "ok";
  // v0.27b, achado no app instalado: microfone mudo mandava só zeros ao Google e o modelo INVENTAVA
  // uma frase. Agora: a IA tem a marca [SEM FALA]; mudo (só zeros) e silêncio nem são enviados.
  await p.evaluate(() => window.app.navigate("hoje")); await p.waitForTimeout(400);
  if (!(await p.locator("#chat-panel:not(.oculto)").count())) await p.click("[data-tb-mentor]");
  await p.waitForTimeout(300);
  await campo.fill("");
  modoIA = "semfala";
  await p.locator("[data-ditado]").click(); await p.waitForTimeout(1200);
  await p.locator("[data-ditado-pronto]").click(); await p.waitForTimeout(1800);
  const avisoSemFala = (await p.locator(".toast").allTextContents()).join(" ");
  ok("ditado: a IA responde [SEM FALA] → «Não ouvi nenhuma fala» e o campo fica como estava", /Não ouvi nenhuma fala/.test(avisoSemFala) && (await campo.inputValue()) === "", avisoSemFala.slice(0, 100));
  modoIA = "ok";
  await p.evaluate(() => {
    window.__gumOrig = window.__gumOrig || navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => {
      if (!window.__micModo) return window.__gumOrig(c);
      const ac = new AudioContext(); await ac.resume();
      const d = ac.createMediaStreamDestination();
      if (window.__micModo === "baixo") { const o = ac.createOscillator(); const g = ac.createGain(); g.gain.value = 0.001; o.connect(g).connect(d); o.start(); }
      return d.stream;
    };
  });
  for (const [modo, rot, re] of [["mudo", "microfone mudo (só zeros)", /Microfone sem som\.[\s\S]*Nada foi enviado/], ["baixo", "silêncio de sala (sem voz)", /Não ouvi nenhuma fala\.[\s\S]*Nada foi enviado/]]) {
    await p.evaluate((m) => { window.__micModo = m; }, modo);
    const n0 = pedidos.length;
    await p.locator("[data-ditado]").click(); await p.waitForTimeout(3300);
    const durante = await p.locator(".chat-ditado").innerText().catch(() => "");
    if (modo === "mudo") {
      ok("ditado: microfone mudo → a faixa avisa «Microfone sem som» enquanto grava", /Microfone sem som/.test(durante) && (await p.locator(".chat-ditado.mudo").count()) === 1, durante.replace(/\s+/g, " ").slice(0, 80));
      // Achado no instalado: no painel de 420 px o aviso quebrava em 3 linhas («Sem som / do / microfone»).
      const linhas = [];
      for (const [vw, vh] of [[1366, 768], [360, 780]]) {
        await p.setViewportSize({ width: vw, height: vh }); await p.waitForTimeout(250);
        linhas.push(await p.locator(".chat-ditado-txt").evaluate((e) => ({ alt: Math.round(e.getBoundingClientRect().height), cabe: e.scrollWidth <= e.clientWidth + 1 })));
        await p.locator(".chat-ditado").screenshot({ path: `${OUT}/v027-ditado-mudo-faixa-${vw}.png` });
      }
      await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(250);
      ok("ditado: aviso de mudo numa linha só, inteiro, em 1366 e 360", linhas.every((l) => l.alt <= 20 && l.cabe), JSON.stringify(linhas));
    }
    else ok("ditado: silêncio de sala não é tratado como mudo", !/Microfone sem som/.test(durante), durante.replace(/\s+/g, " ").slice(0, 80));
    await p.locator("[data-ditado-pronto]").click(); await p.waitForTimeout(1200);
    const fx = (await p.locator(".chat-ditado").innerText().catch(() => "")).replace(/\s+/g, " ");
    ok(`ditado: ${rot} → nada vai ao Google e a faixa diz por quê`, pedidos.length === n0 && re.test(fx) && (await campo.inputValue()) === "", `${pedidos.length - n0} pedido(s) · ${fx.slice(0, 140)}`);
    if (modo === "mudo") await p.screenshot({ path: `${OUT}/v027-ditado-mudo.png` });
    await p.locator(".chat-ditado [data-ditado-cancelar]").click(); await p.waitForTimeout(200);
  }
  await p.evaluate(() => { window.__micModo = null; });
  await p.screenshot({ path: `${OUT}/v027-ditado.png` });
  ok("ditado: sem erro de página", !erros.length, erros[0] || "");
  await ctx.close();
}

// ---------- 6. Compositor do chat ----------
for (const [w, h] of [[1366, 768], [390, 844]]) {
  const { ctx, p, erros } = await sessao({ w, h });
  await p.evaluate(() => window.app.store.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa" }));
  if (await p.locator("[data-tb-mentor]").isVisible()) await p.click("[data-tb-mentor]"); else await p.evaluate(() => window.app.perguntarNoChat());
  await p.waitForTimeout(600);
  const m = await p.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    const c = r("#chat-in"), a = r(".chat-clip"), mi = r(".chat-mic"), e = r("#chat-send");
    return { ordem: a.left >= c.right - 1 && mi.left > a.left && e.left > mi.left, cy: [c, a, mi, e].map((b) => Math.round(b.top + b.height / 2)), lado: [a, mi, e].map((b) => [Math.round(b.width), Math.round(b.height)]) };
  });
  const alvo = w <= 560 ? 36 : 38;
  ok(`compositor ${w}: anexar fica à direita do campo, junto do microfone e do enviar`, m.ordem);
  ok(`compositor ${w}: campo e os três botões alinhados (centro ±1 px)`, Math.max(...m.cy) - Math.min(...m.cy) <= 1, JSON.stringify(m.cy));
  ok(`compositor ${w}: botões de ${alvo} px`, m.lado.every(([x, y]) => x === alvo && y === alvo), JSON.stringify(m.lado));
  await p.locator(".chat-clip").focus();
  const [esc] = await Promise.all([p.waitForEvent("filechooser", { timeout: 3000 }).catch(() => null), p.keyboard.press("Enter")]);
  ok(`compositor ${w}: anexar abre pelo teclado`, !!esc);
  await p.screenshot({ path: `${OUT}/v027-compositor-${w}.png` });
  ok(`compositor ${w}: sem erro de página`, !erros.length, erros[0] || "");
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

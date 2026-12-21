// Ponta a ponta v0.27 (relato do usuário de 06/12/2026). node e2e-v027.mjs <saida>
// 1. Rolagem «travada»: um gesto contínuo de rolagem (dedo, touchpad) com o app gravando em segundo
//    plano a cada 250 ms. Antes, cada gravação redesenhava a tela e devolvia a rolagem ao ponto de
//    antes: andava ~140 px de 900. Agora a rolagem vai até o fim e o redesenho espera o gesto parar.
// 2. Caderno: «- » é sinal de menos (lista é «* »), «x / 2» não abre menu, expoente e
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
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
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
  const ctx = await abrirPerfil("v27-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel, permissions: ["microphone"], args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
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
    // Gravação de DADOS em segundo plano (a do status da sincronização não redesenha mais a tela: e2e-piscar).
    window.__fundo = setInterval(() => window.app.store.setConfig({ e2eFundo: Date.now() }), 250);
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
  // v0.27c: «- » é SEMPRE sinal de menos, sem conversão nem aviso; a lista é «* ».
  await p.keyboard.type("- 3 + 5 = 2", { delay: 20 }); await p.waitForTimeout(150);
  const linha1 = await ed.evaluate((e) => ({ ul: !!e.querySelector("ul"), txt: e.textContent }));
  const avisoMenos = (await p.locator(".toast").allTextContents()).join(" ");
  ok("«- 3 + 5 = 2» fica como digitado: sem lista e sem aviso", !linha1.ul && /^-\s3 \+ 5 = 2$/.test(linha1.txt.replace(/\u00a0/g, " ")) && !/Virou/.test(avisoMenos), JSON.stringify(linha1.txt));
  await p.keyboard.press("Enter"); await p.keyboard.type("x = -2 e -x - 1", { delay: 12 }); await p.waitForTimeout(100);
  ok("sinal de menos no meio e no começo de termos fica intacto", /x = -2 e -x - 1/.test((await ed.textContent()).replace(/\u00a0/g, " ")) && !(await ed.evaluate((e) => !!e.querySelector("ul"))));
  await p.keyboard.press("Enter"); await p.keyboard.type("* ", { delay: 20 }); await p.waitForTimeout(150);
  const virouLista = await ed.evaluate((e) => !!e.querySelector("ul"));
  await p.keyboard.type("item", { delay: 12 });
  ok("«* » cria a lista com tópicos", virouLista && (await ed.evaluate((e) => e.querySelector("ul li")?.textContent)) === "item");
  await p.keyboard.press("Enter"); await p.keyboard.press("Enter"); await p.waitForTimeout(100);
  await p.keyboard.press("Enter"); await p.keyboard.type("x / 2 = 4", { delay: 12 }); await p.waitForTimeout(150);
  ok("«x / 2 = 4» fica como texto, sem abrir o menu", (await p.locator(".rt-slash-menu").count()) === 0 && /x \/ 2 = 4/.test((await ed.textContent()).replace(/\u00a0/g, " ")));
  await p.keyboard.press("Enter"); await p.keyboard.type("x", { delay: 12 }); await p.keyboard.press("Control+."); await p.keyboard.type("2", { delay: 12 }); await p.keyboard.press("Control+.");
  await p.keyboard.type(" + a", { delay: 12 }); await p.keyboard.press("Control+,"); await p.keyboard.type("1", { delay: 12 }); await p.keyboard.press("Control+,");
  const sup = await ed.evaluate((e) => ({ sup: e.querySelector("sup")?.textContent, sub: e.querySelector("sub")?.textContent }));
  ok("Ctrl + . faz expoente e Ctrl + , faz índice", sup.sup === "2" && sup.sub === "1", JSON.stringify(sup));
  await p.keyboard.press("Enter"); await p.keyboard.type("10 ", { delay: 12 });
  await p.locator('.rt-toolbar [data-rt="math"]').dispatchEvent("mousedown"); await p.waitForTimeout(250);
  ok("botão Σ abre o painel de expressão", (await p.locator(".rt-mat").count()) === 1);
  // Etapa 3: o painel tem as abas «Fórmula» (LaTeX com prévia) e «Símbolos» (o painel de antes); a
  // lista de limites («fração, matriz e sistema ficam em linha») saiu, porque agora são desenhados.
  const abas = await p.evaluate(() => ({ sel: document.querySelector(".rt-mat [aria-selected='true']")?.dataset.aba, limite: !!document.querySelector(".rt-mat-limite"), campo: !!document.querySelector(".rt-mat .rt-mat-tex") }));
  ok("painel Σ: abre na aba «Fórmula», com o campo LaTeX, e sem a lista de limites antiga", abas.sel === "formula" && abas.campo && !abas.limite, JSON.stringify(abas));
  await p.locator('.rt-mat [data-aba="simbolos"]').click(); await p.waitForTimeout(150);
  await p.locator('.rt-mat [data-sim="÷"]').click(); await p.keyboard.type(" 2", { delay: 12 });
  ok("o símbolo do painel entra no ponto do cursor", /10 ÷ 2/.test((await ed.textContent()).replace(/\u00a0/g, " ")));
  await p.keyboard.press("Escape"); await p.waitForTimeout(1500);
  await p.evaluate(() => window.app.navigate("hoje")); await p.waitForTimeout(400);
  const salvo = await p.evaluate(() => window.app.store.get().resumos.find((r) => r.titulo === "Matemática financeira").conteudoHTML);
  ok("o conteúdo com expoente, índice e símbolos fica salvo", /<sup>2<\/sup>/.test(salvo) && /<sub>1<\/sub>/.test(salvo) && /÷/.test(salvo), salvo.slice(0, 120));
  await p.evaluate(() => window.app.navigate("resumos")); await p.waitForTimeout(700);
  await p.locator(".cad-no-pag", { hasText: "Matemática" }).click(); await p.waitForTimeout(700);
  await ed.click(); await p.keyboard.press("Control+End"); await p.keyboard.press("Enter"); await p.keyboard.press("Enter");
  await p.evaluate(() => document.querySelectorAll(".toast").forEach((x) => x.remove()));
  await p.keyboard.type("* ", { delay: 20 }); await p.waitForTimeout(200);
  // v0.27d (auditoria do #139): o aviso da lista e o da fórmula colada não se empilham sobre o
  // editor; o novo substitui o anterior, e «Entendi» fecha na hora.
  const avisosEditor = () => p.evaluate(() => [...document.querySelectorAll('.toast[data-grupo="editor"]')].map((t) => t.textContent));
  const antesCola = await avisosEditor();
  // Etapa 3: LaTeX agora é desenhado (sem aviso); o que continua em linha é MathML sem anotação.
  await ed.evaluate((el, h) => { const dt = new DataTransfer(); dt.setData("text/html", h); dt.setData("text/plain", "a/b"); el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })); }, `<p>Sem anotação: <math><mfrac><mi>a</mi><mi>b</mi></mfrac></math></p>`);
  await p.waitForTimeout(400);
  const depoisCola = await avisosEditor();
  ok("avisos do editor: o da fórmula substitui o da lista (um só na tela)", antesCola.length === 1 && /Virou lista/.test(antesCola[0]) && depoisCola.length === 1 && /colada (em|numa) linha|com ajustes/.test(depoisCola[0]), JSON.stringify({ antesCola, depoisCola }).slice(0, 220));
  // v0.27e: o aviso inicial é curto, com «Detalhes»; o detalhado traz «Entendi», que fecha na hora.
  await p.locator('.toast[data-grupo="editor"] .toast-acao').click(); await p.waitForTimeout(400);
  const detalhado = await avisosEditor();
  ok("avisos do editor: «Detalhes» troca o curto pelo detalhado (um só)", detalhado.length === 1 && /Entendi$/.test(detalhado[0]), detalhado.join(" | "));
  await p.locator('.toast[data-grupo="editor"] .toast-acao').click(); await p.waitForTimeout(400);
  ok("avisos do editor: «Entendi» fecha o aviso na hora", (await avisosEditor()).length === 0);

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
    document.addEventListener("click", () => { t0 = performance.now(); mo.observe(document.getElementById("app"), { childList: true }); window.app.store.setConfig({ e2eFundo: Date.now() }); }, { once: true, capture: true });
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
    window.__fundo = setInterval(() => window.app.store.setConfig({ e2eFundo: Date.now() }), 250);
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
    simples: { html: "", txt: "Juros: $M = C(1+i)^n$ e soma $\\sum_{i=1}^{n} x_i$." },
    matriz: { html: "", txt: "Identidade: $$\\begin{pmatrix} 1 & 0 \\\\ 0 & 1 \\end{pmatrix}$$" },
    smallmatrix: { html: "", txt: "Pequena: $\\begin{smallmatrix} a & b \\\\ c & d \\end{smallmatrix}$ e alinhadas $$\\begin{aligned} x &= 1 \\\\ y &= 2 \\end{aligned}$$" },
    // Etapa 3: MathML sem anotação LaTeX continua em linha, com o aviso.
    semanotacao: { html: `<p>Sem anotação: <math><mfrac><mi>a</mi><mi>b</mi></mfrac></math> e <math><mrow><mo>(</mo><mtable><mtr><mtd><mn>1</mn></mtd><mtd><mn>0</mn></mtd></mtr><mtr><mtd><mn>0</mn></mtd><mtd><mn>1</mn></mtd></mtr></mtable><mo>)</mo></mrow></math></p>`, txt: "a/b e (1 0; 0 1)" },
  };
  // v0.27e: o aviso de fórmula é curto, com «Detalhes»; detalhes() abre o texto completo e o lê.
  const detalhes = async () => { const b = p.locator('.toast[data-grupo="editor"] .toast-acao', { hasText: "Detalhes" }); if (await b.count()) { await b.first().click(); await p.waitForTimeout(350); } return avisos(); };
  const avisos = async () => { const t = (await p.locator(".toast").allTextContents()).join(" | "); await p.evaluate(() => document.querySelectorAll(".toast").forEach((x) => x.remove())); return t; };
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
  // Etapa 3: o HTML que o editor salva (sem o desenho do KaTeX), para conferir as fórmulas guardadas.
  const leve = () => p.evaluate(async () => (await import("/src/editor-rico.js")).htmlDoEditor(document.querySelector("[data-cad-editor]")).replace(/\u00a0/g, " "));
  const w = await colar("word");
  ok("colar do Word: a equação vem (antes sumia)", /M = C\(1 \+ i\)<sup>n<\/sup>/.test(w) && /x = \(−b ± √\(b<sup>2<\/sup> − 4ac\)\)\/\(2a\)/.test(w) && /∑<sub>i=1<\/sub><sup>n<\/sup> x<sub>i<\/sub>/.test(w), w.slice(0, 160));
  ok("colar do Word: sem imagem de reserva nem parágrafo vazio de quebras", !/<img/.test(w) && !/<p>\s*<\/p>/.test(w) && !/msEquation/.test(w));
  ok("colar do Word: o sobrescrito comum do Word continua", /x<sup>2<\/sup> \(sobrescrito/.test(w) && /H<sub>2<\/sub>O/.test(w));
  const k = await colar("katex");
  ok("colar de página com KaTeX: uma vez só, com expoente e índice (antes vinha duplicada e achatada)", /O montante é M = C\(1 \+ i\)<sup>n<\/sup>, e as raízes/.test(k) && !/katex/.test(k) && (k.match(/M = C/g) || []).length === 1, k.slice(0, 160));
  ok("colar de página com KaTeX: frações, raiz, limite e combinação legíveis", /C\(n, p\) = n!\/\(p!\(n − p\)!\)/.test(k) && /lim<sub>x→0<\/sub>/.test(k) && /∛27 = 3/.test(k));
  await avisos();
  await colar("latex"); await p.waitForTimeout(300);
  const l = await leve();
  const avL = await avisos();
  ok("colar LaTeX com fração (Etapa 3): a fração é desenhada, sem aviso de «em linha»", !/em linha|com ajustes/i.test(avL) && /<div class="rt-math-block" data-tex="x = \\frac\{-b \\pm \\sqrt\{b\^2-4ac\}\}\{2a\}">/.test(l), `${avL.slice(0, 100)} · ${l.slice(0, 160)}`);
  await colar("simples");
  const avS = await avisos();
  ok("colar só com expoente e índice: nenhum aviso (nada mudou de forma)", !/colada|Fórmula|Detalhes/.test(avS), avS.slice(0, 120));
  await colar("matriz"); await p.waitForTimeout(300);
  const mz = await leve();
  const avM = await avisos();
  ok("colar matriz (Etapa 3): desenhada em grade, sem aviso", !/numa linha|com ajustes/.test(avM) && /rt-math-block" data-tex="\\begin\{pmatrix\}/.test(mz), `${avM.slice(0, 120)} · ${mz.slice(0, 120)}`);
  // v0.27d (auditoria do #139): smallmatrix era achatada sem aviso; alinhadas também avisam.
  await colar("smallmatrix"); await p.waitForTimeout(300);
  const sm = await leve();
  const avSm0 = await avisos();
  ok("colar smallmatrix e aligned (Etapa 3): desenhadas, sem aviso", !/numa linha|com ajustes/.test(avSm0) && /data-tex="\\begin\{smallmatrix\}/.test(sm) && /data-tex="\\begin\{aligned\}/.test(sm), `${avSm0.slice(0, 120)} · ${sm.slice(0, 160)}`);
  const sa = await colar("semanotacao");
  const curtoSm = (await p.locator('.toast[data-grupo="editor"]').allTextContents()).join(" | ");
  const avSm = await detalhes();
  ok("aviso de fórmula: começa curto (uma frase + «Detalhes»)", /^Fórmula colada com ajustes\.Detalhes$/.test(curtoSm.trim()), curtoSm);
  ok("colar MathML sem anotação (fração e matriz): um aviso só, citando fração e matriz; continua em linha", /a fração ficou em linha/.test(avSm) && /a matriz ficou numa linha só/.test(avSm) && (avSm.match(/Fórmula colada/g) || []).length === 1 && /\(1 0; 0 1\)/.test(sa) && !/rt-math/.test(sa), `${avSm.slice(0, 200)} · ${sa.slice(0, 120)}`);
  // v0.27e (auditoria do #140): o rótulo da chave horizontal é do termo INTEIRO. Nos três caminhos
  // (LaTeX, MathML do KaTeX/MathJax, OMML do Word) sai «(termo) [rótulo]», nunca índice do último símbolo.
  const chave = await p.evaluate(async () => {
    const { limparColagem } = await import("/src/editor-rico.js");
    const mi = (s) => `<mi>${s}</mi>`, mo = (s) => `<mo>${s}</mo>`;
    const katexSob = `<span class="katex"><math><semantics><mrow><munder><munder accentunder="true"><mrow>${mi("a")}${mo("+")}${mi("b")}</mrow>${mo("⏟")}</munder>${mi("n")}</munder></mrow><annotation encoding="application/x-tex">\\underbrace{a+b}_{n}</annotation></semantics></math></span>`;
    const katexSobre = `<math><mover><mover accent="true"><mrow>${mi("x")}${mo("+")}${mi("y")}</mrow>${mo("⏞")}</mover><mrow><mn>2</mn><mtext> termos</mtext></mrow></mover></math>`;
    const mathjaxSemRotulo = `<math><munder><mrow>${mi("a")}${mo("+")}${mi("b")}</mrow>${mo("⏟")}</munder></math>`;
    const r = (x) => `<m:r><m:t>${x}</m:t></m:r>`;
    const word = (lim) => `<p>Soma: <!--[if gte msEquation 12]><m:oMath><m:${lim}><m:e><m:groupChr><m:groupChrPr><m:chr m:val="⏟"/></m:groupChrPr><m:e>${r("a+b")}</m:e></m:groupChr></m:e><m:lim>${r("n")}</m:lim></m:${lim}></m:oMath><![endif]--></p>`;
    const limpo = (h) => limparColagem(h).replace(/<\/?p>/g, "").replace(/\u00a0/g, " ").trim();
    return { katexSob: limpo(katexSob), katexSobre: limpo(katexSobre), semRotulo: limpo(mathjaxSemRotulo), wordSob: limpo(word("limLow")), wordSobre: limpo(word("limUpp")) };
  });
  // Etapa 3: com a anotação LaTeX, vira fórmula desenhada; o fallback linear guarda «(a + b) [n]».
  ok("chave com rótulo, MathML do KaTeX (com anotação LaTeX): vira fórmula, e o fallback é «(a + b) [n]»", chave.katexSob === '<span class="rt-math" data-tex="\\underbrace{a+b}_{n}">(a + b) [n]</span>', chave.katexSob);
  ok("chave com rótulo, MathML (chave em cima): «(x + y) [2 termos]»", chave.katexSobre === "(x + y) [2 termos]", chave.katexSobre);
  ok("chave sem rótulo, MathML: só o termo, sem símbolo solto", chave.semRotulo === "a + b", chave.semRotulo);
  ok("chave com rótulo, Word (limLow e limUpp): «(a + b) [n]», nada em índice ou expoente", /Soma: \(a \+ b\) \[n\]$/.test(chave.wordSob) && /Soma: \(a \+ b\) \[n\]$/.test(chave.wordSobre) && !/<su[pb]>/.test(chave.wordSob + chave.wordSobre), JSON.stringify([chave.wordSob, chave.wordSobre]));
  // v0.27f: OMML real do conversor do Office (MML2OMML.XSL), que escreve a chave como m:acc ⏞ ou
  // como outro limLow/limUpp cujo limite é só a chave (e não como m:groupChr). Mais o MathML no
  // formato do MathJax, que envolve a chave num <mrow> de um filho só.
  const office = JSON.parse(fs.readFileSync(new URL("omml-chave-office.json", FIX), "utf8"));
  const chaveReal = await p.evaluate(async (fx) => {
    const { limparColagem } = await import("/src/editor-rico.js");
    const o = {};
    for (const [k, om] of Object.entries(fx.omml)) o[k] = limparColagem(`<p>Soma: <!--[if gte msEquation 12]>${om.replace(/ xmlns:m="[^"]*"/, "")}<![endif]--></p>`).replace(/<\/?p>/g, "").replace(/\u00a0/g, " ").trim();
    const mi = (s) => `<mi>${s}</mi>`, mo = (s) => `<mo>${s}</mo>`;
    o.mathjaxOP = limparColagem(`<math><munder><mrow data-mjx-texclass="OP"><munder><mrow data-mjx-texclass="ORD">${mi("a")}${mo("+")}${mi("b")}</mrow>${mo("⏟")}</munder></mrow><mi>n</mi></munder></math>`).replace(/<\/?p>/g, "").trim();
    return o;
  }, office);
  for (const [k, esp] of Object.entries(office.esperado)) ok(`chave, OMML do conversor do Office (${k}): «${esp}», sem índice nem expoente`, chaveReal[k] === esp && !/<su[pb]>/.test(chaveReal[k]), chaveReal[k]);
  ok("chave, MathML no formato do MathJax (<mrow> de um filho só em volta): «(a + b) [n]»", chaveReal.mathjaxOP === "(a + b) [n]", chaveReal.mathjaxOP);
  ok("colar LaTeX em texto: vira fórmula (nó com o LaTeX e o fallback linear); «R$ 10,00» fica como dinheiro", /<span class="rt-math" data-tex="M = C\(1\+i\)\^n">M = C\(1 \+ i\)<sup>n<\/sup><\/span>/.test(l) && /x = \(−b ± √\(b<sup>2<\/sup> − 4ac\)\)\/\(2a\)/.test(l) && /R\$ 10,00 e R\$ 20,00/.test(l), l.slice(0, 260));
  await p.evaluate(() => window.app.navigate("hoje")); await p.waitForTimeout(1200);
  const salvo = await p.evaluate(() => window.app.store.get().resumos.find((r) => r.titulo === "Colar word").conteudoHTML);
  ok("colar: a expressão colada fica salva", /<sup>n<\/sup>/.test(salvo) && /√/.test(salvo));
  ok("colar: sem erro de página", !erros.length, erros[0] || "");
  await ctx.close();
}

// ---------- 2c. Aviso de fórmula no celular: curto e sem cobrir o que foi colado (v0.27e) ----------
for (const [w, h, tema] of [[390, 844, "claro"], [360, 780, "claro"], [390, 844, "escuro"], [360, 780, "escuro"]]) {
  const { ctx, p, erros } = await sessao({ w, h });
  await p.evaluate((tm) => window.app.store.setConfig({ tema: tm }), tema);
  const linhas = Array.from({ length: 14 }, (_, k) => `<p>Linha ${k + 1} de anotação de matemática financeira.</p>`).join("");
  await p.evaluate((html) => window.app.store.addResumo({ titulo: "Colar no celular", conteudoHTML: html }), linhas);
  await p.evaluate(() => window.app.navigate("resumos")); await p.waitForTimeout(800);
  if (!(await p.locator(".cad-no-pag", { hasText: "Colar no celular" }).isVisible().catch(() => false))) { await p.locator(".cad-no-nome", { hasText: "Sem caderno" }).click(); await p.waitForTimeout(300); }
  await p.locator(".cad-no-pag", { hasText: "Colar no celular" }).click(); await p.waitForTimeout(700);
  const ed = p.locator("[data-cad-editor]");
  await ed.evaluate((e) => { e.focus(); const r = document.createRange(); r.selectNodeContents(e.lastElementChild); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); e.lastElementChild.scrollIntoView({ block: "end" }); });
  await p.keyboard.press("Enter");
  // Etapa 3: o que continua em linha (e avisa) é MathML sem anotação LaTeX.
  await ed.evaluate((el, h) => { const dt = new DataTransfer(); dt.setData("text/html", h); dt.setData("text/plain", "a/b e (1 0; 0 1)"); el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })); }, `<p>Sem anotação: <math><mfrac><mi>a</mi><mi>b</mi></mfrac></math> e <math><mrow><mo>(</mo><mtable><mtr><mtd><mn>1</mn></mtd><mtd><mn>0</mn></mtd></mtr><mtr><mtd><mn>0</mn></mtd><mtd><mn>1</mn></mtd></mtr></mtable><mo>)</mo></mrow></math></p>`);
  await p.waitForTimeout(700);
  const m = await p.evaluate(() => {
    const t = document.querySelector('.toast[data-grupo="editor"]'); if (!t) return null;
    const rt = t.getBoundingClientRect();
    const blocos = [...document.querySelectorAll("[data-cad-editor] p")].filter((x) => /Sem anotação|\(1 0; 0 1\)/.test(x.textContent));
    const ult = blocos[blocos.length - 1]; const rf = ult ? ult.getBoundingClientRect() : null;
    return { alt: Math.round(rt.height), topo: Math.round(rt.top), formula: rf ? Math.round(rf.bottom) : null, txt: t.textContent };
  });
  ok(`aviso ${w} ${tema}: curto (≤ 64 px de altura, uma frase + «Detalhes»)`, m && m.alt <= 64 && /Detalhes$/.test(m.txt), JSON.stringify(m));
  ok(`aviso ${w} ${tema}: a fórmula recém-colada fica acima do aviso, visível`, m && m.formula != null && m.formula <= m.topo, JSON.stringify(m));
  await p.locator('.toast[data-grupo="editor"] .toast-acao').click(); await p.waitForTimeout(700);
  const d = await p.evaluate(() => { const t = document.querySelector('.toast[data-grupo="editor"]'); if (!t) return null; const blocos = [...document.querySelectorAll("[data-cad-editor] p")].filter((x) => /\(1 0; 0 1\)/.test(x.textContent)); const rf = blocos.length ? blocos[blocos.length - 1].getBoundingClientRect() : null; return { txt: t.textContent, alt: Math.round(t.getBoundingClientRect().height), topo: Math.round(t.getBoundingClientRect().top), formula: rf ? Math.round(rf.bottom) : null }; });
  ok(`aviso ${w} ${tema}: o detalhado também não cobre a fórmula colada`, d && d.formula != null && d.formula <= d.topo, JSON.stringify({ ...d, txt: undefined }));
  ok(`aviso ${w} ${tema}: «Detalhes» abre o texto completo, que fecha com «Entendi»`, d && /a fração ficou em linha/.test(d.txt) && /a matriz ficou numa linha só/.test(d.txt) && /Entendi$/.test(d.txt), JSON.stringify(d).slice(0, 200));
  await p.locator('.toast[data-grupo="editor"] .toast-acao').click(); await p.waitForTimeout(400);
  ok(`aviso ${w} ${tema}: «Entendi» fecha`, (await p.locator('.toast[data-grupo="editor"]').count()) === 0);
  ok(`aviso ${w} ${tema}: sem erro de página`, !erros.length, erros[0] || "");
  await ctx.close();
}

// v0.27e: cada aviso curto possível cabe numa linha com «Detalhes» (≤ 64 px) em 360 e 390.
for (const [w, h] of [[390, 844], [360, 780]]) {
  const { ctx, p, erros } = await sessao({ w, h });
  const alts = await p.evaluate(async () => {
    const { AVISO_CURTO } = await import("/src/editor-rico.js"); const { toast } = await import("/src/ui.js");
    const r = {};
    for (const [k, txt] of Object.entries(AVISO_CURTO)) { const t = toast(txt, "ok", { duracao: 5000, grupo: "editor", acaoLabel: "Detalhes", onAcao: () => {} }); await new Promise((s) => setTimeout(s, 350)); r[k] = Math.round(t.getBoundingClientRect().height); }
    return r;
  });
  const chaveTxt = await p.evaluate(async () => (await import("/src/editor-rico.js")).AVISO_CURTO.chave);
  ok(`aviso ${w}: todo aviso curto cabe numa linha (≤ 64 px)`, Object.values(alts).length >= 6 && Object.values(alts).every((a) => a <= 64), JSON.stringify(alts));
  ok(`aviso ${w}: o da chave diz que o rótulo ficou (não que saiu)`, /^Chave e rótulo em linha\.$/.test(chaveTxt), chaveTxt);
  ok(`aviso ${w}: sem erro de página (textos curtos)`, !erros.length, erros[0] || "");
  await ctx.close();
}

// v0.27f: o painel Σ no celular não fica alto demais. Etapa 3: abas «Fórmula» e «Símbolos» no lugar da lista de limites.
for (const [w, h, tema] of [[390, 844, "claro"], [390, 844, "escuro"], [360, 780, "claro"], [360, 780, "escuro"]]) {
  const { ctx, p, erros } = await sessao({ w, h });
  await p.evaluate((tm) => window.app.store.setConfig({ tema: tm }), tema);
  await p.evaluate(() => window.app.store.addResumo({ titulo: "Painel Σ", conteudoHTML: "<p>Juros: M = C(1 + i)<sup>n</sup></p>" }));
  await p.evaluate(() => window.app.navigate("resumos")); await p.waitForTimeout(800);
  if (!(await p.locator(".cad-no-pag", { hasText: "Painel Σ" }).isVisible().catch(() => false))) { await p.locator(".cad-no-nome", { hasText: "Sem caderno" }).click(); await p.waitForTimeout(300); }
  await p.locator(".cad-no-pag", { hasText: "Painel Σ" }).click(); await p.waitForTimeout(700);
  await p.locator("[data-cad-editor]").click();
  await p.locator('[data-rt="math"]').first().click(); await p.waitForTimeout(400);
  const med = () => p.evaluate(() => { const r = document.querySelector(".rt-mat").getBoundingClientRect(); const nav = document.querySelector(".mobile-bottombar"); const pe = nav && nav.getClientRects().length ? nav.getBoundingClientRect().top : innerHeight; return { alt: Math.round(r.height), base: Math.round(r.bottom), topo: Math.round(r.top), janela: Math.round(pe) }; });
  const m = await med();
  ok(`painel Σ ${w} ${tema}: aba «Fórmula» no máximo 480 px e acima da barra de navegação`, m.alt <= 480 && m.topo >= 0 && m.base <= m.janela, JSON.stringify(m));
  await p.locator('.rt-mat [data-aba="simbolos"]').click(); await p.waitForTimeout(250);
  const a2 = await med();
  ok(`painel Σ ${w} ${tema}: aba «Símbolos» também cabe acima da barra de navegação`, a2.alt <= 480 && a2.topo >= 0 && a2.base <= a2.janela, JSON.stringify(a2));
  ok(`painel Σ ${w} ${tema}: sem erro de página`, !erros.length, erros[0] || "");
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
  await p.locator(".fq-exib-btn").click(); await p.waitForTimeout(150); // Onda 3b: a letra fica dentro de «Exibição»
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
  // v0.27c (auditoria do #138): janela modal de verdade — Tab e Shift+Tab presos nela, leitor
  // atrás inerte, Esc devolve o foco ao botão que abriu.
  await p.locator("[data-ver-grifos]").focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(300);
  const ondeFoco = () => p.evaluate(() => { const a = document.activeElement; const c = document.querySelector(".leitor-resumo"); return { dentro: !!(c && c.contains(a)), id: a ? (a.getAttribute("data-lr-cor") || [...a.attributes].map((x) => x.name).find((n) => n.startsWith("data-lr")) || a.className) : "" }; });
  const foraTab = [], foraShift = []; const visitados = new Set();
  for (let i = 0; i < 14; i++) { await p.keyboard.press("Tab"); const f = await ondeFoco(); visitados.add(f.id); if (!f.dentro) foraTab.push(f.id); }
  for (let i = 0; i < 14; i++) { await p.keyboard.press("Shift+Tab"); const f = await ondeFoco(); if (!f.dentro) foraShift.push(f.id); }
  ok("grifos e notas: Tab circula só dentro da janela (14 vezes, passando por todos os controles)", !foraTab.length && visitados.size >= 6, JSON.stringify({ fora: foraTab, visitados: [...visitados] }));
  ok("grifos e notas: Shift+Tab também fica preso dentro", !foraShift.length, JSON.stringify(foraShift));
  await p.locator("[data-lr-imprimir]").focus(); await p.keyboard.press("Shift+Tab");
  const ehUltimo = await p.evaluate(() => { const f = [...document.querySelectorAll(".leitor-resumo button:not(:disabled), .leitor-resumo [tabindex='0']")]; return f[f.length - 1] === document.activeElement; });
  ok("grifos e notas: Shift+Tab no primeiro controle (Imprimir) vai ao último da janela", ehUltimo);
  await p.keyboard.press("Tab"); const pri = await ondeFoco();
  ok("grifos e notas: Tab no último volta ao primeiro (Imprimir)", pri.id === "data-lr-imprimir", pri.id);
  ok("grifos e notas: o leitor atrás fica inerte (fora do Tab e do leitor de tela)", await p.evaluate(() => document.querySelector(".leitor").inert === true));
  await p.evaluate(() => document.querySelector(".leitor-pag-num")?.focus()); const roubo = await ondeFoco();
  ok("grifos e notas: foco que tenta ir para trás volta para a janela", roubo.dentro, roubo.id);
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  ok("grifos e notas: Esc volta à leitura sem fechar o leitor", (await p.locator(".leitor-resumo").count()) === 0 && (await p.locator(".leitor").count()) === 1);
  ok("grifos e notas: ao fechar, o foco volta ao botão que abriu e o leitor deixa de ser inerte", await p.evaluate(() => document.activeElement && document.activeElement.hasAttribute("data-ver-grifos") && document.querySelector(".leitor").inert === false));
  await p.locator("[data-ver-grifos]").click(); await p.waitForTimeout(300); await p.locator("[data-lr-fechar]").click(); await p.waitForTimeout(200);
  ok("grifos e notas: botão Fechar também devolve o foco", await p.evaluate(() => document.activeElement && document.activeElement.hasAttribute("data-ver-grifos")));
  ok("leitor: sem erro de página", !erros.length, erros[0] || "");
  await ctx.close();
}

// ---------- 4b. «Grifos e notas» no celular: alvos de toque e teclado (v0.27c) ----------
for (const [w, h] of [[390, 844], [360, 780]]) {
  const { ctx, p, erros } = await sessao({ w, h });
  const docId = await p.evaluate(() => {
    const st = window.app.store; const top = st.get().topicos[0];
    const pags = Array.from({ length: 6 }, (_, i) => ({ n: i + 1, texto: `Capítulo ${i + 1}\n` + Array.from({ length: 8 }, (_, k) => `Parágrafo ${k + 1} do capítulo ${i + 1}, texto de estudo.`).join("\n") }));
    st.addDocumento({ titulo: "Apostila do celular", texto: pags.map((x) => x.texto).join("\n\n"), topicoId: top.id, topicoIds: [top.id], origem: "importado", paginas: pags });
    const d = st.get().documentos.find((x) => x.titulo === "Apostila do celular");
    const a = st.addAnotacao({ docId: d.id, pagina: 2, inicio: 10, fim: 40, cor: "vermelho" }); st.editarAnotacao(a.id, { nota: "Cai sempre." });
    st.addAnotacao({ docId: d.id, pagina: 3, inicio: 10, fim: 40, cor: "amarelo" });
    st.addAnotacao({ docId: d.id, pagina: 4, inicio: 10, fim: 40, cor: "verde" });
    st.addNotaRapida({ texto: `${d.titulo} (pág. 3)\nNota da página três.`, tela: "leitor", docId: d.id, pagina: 3 });
    return d.id;
  });
  await p.evaluate(async (id) => { const m = await import("/src/leitor.js"); await m.abrirLeitor(window.app, id); }, docId);
  await p.waitForSelector(".leitor"); await p.waitForTimeout(400);
  if (!(await p.locator("[data-ver-grifos]").isVisible())) { await p.locator('[data-aba="notas"]').click(); await p.waitForTimeout(250); }
  await p.locator("[data-ver-grifos]").click(); await p.waitForTimeout(400);
  const m = await p.evaluate(() => {
    const els = [...document.querySelectorAll(".leitor-resumo button")];
    const caixas = els.map((e) => { const r = e.getBoundingClientRect(); return { q: e.getAttribute("data-lr-cor") || [...e.attributes].map((x) => x.name).find((n) => n.startsWith("data-lr")), w: Math.round(r.width), h: Math.round(r.height), r }; });
    let sobrepoe = [];
    for (let i = 0; i < caixas.length; i++) for (let j = i + 1; j < caixas.length; j++) { const x = caixas[i].r, y = caixas[j].r; if (x.left < y.right - 0.5 && y.left < x.right - 0.5 && x.top < y.bottom - 0.5 && y.top < x.bottom - 0.5) sobrepoe.push(caixas[i].q + "×" + caixas[j].q); }
    const chip = document.querySelector('.lr-chip[data-lr-cor="todas"]'); const antes = getComputedStyle(chip, "::before");
    const l = document.querySelector(".leitor-resumo");
    return { pequenos: caixas.filter((c) => c.w < 44 || c.h < 44).map((c) => `${c.q} ${c.w}×${c.h}`), sobrepoe, desenhoChip: Math.round(chip.getBoundingClientRect().height - parseFloat(antes.top) - parseFloat(antes.bottom)), lateral: l.scrollWidth - l.clientWidth };
  });
  ok(`grifos ${w}: todos os botões com área de toque ≥ 44 × 44 px`, !m.pequenos.length, JSON.stringify(m.pequenos));
  ok(`grifos ${w}: nenhum alvo sobrepõe outro`, !m.sobrepoe.length, JSON.stringify(m.sobrepoe));
  ok(`grifos ${w}: o filtro continua desenhado com 30 px`, m.desenhoChip === 30, `${m.desenhoChip} px`);
  ok(`grifos ${w}: sem rolagem lateral`, m.lateral <= 1, String(m.lateral));
  const dentro = () => p.evaluate(() => document.querySelector(".leitor-resumo").contains(document.activeElement));
  let fora = 0; for (let i = 0; i < 16; i++) { await p.keyboard.press(i % 2 ? "Tab" : "Shift+Tab"); if (!(await dentro())) fora++; }
  for (let i = 0; i < 12; i++) { await p.keyboard.press("Tab"); if (!(await dentro())) fora++; }
  ok(`grifos ${w}: Tab e Shift+Tab presos na janela`, fora === 0, String(fora));
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  ok(`grifos ${w}: Esc fecha e devolve o foco ao botão`, (await p.locator(".leitor-resumo").count()) === 0 && (await p.evaluate(() => document.activeElement && document.activeElement.hasAttribute("data-ver-grifos"))));
  // v0.27d (auditoria do #139): «Ir para a página» da página em que a pessoa JÁ está.
  await p.evaluate(() => document.querySelectorAll(".toast").forEach((x) => x.remove()));
  if (await p.locator('[data-aba="texto"]').isVisible().catch(() => false)) { await p.locator('[data-aba="texto"]').click(); await p.waitForTimeout(250); }
  const campoPag = p.locator(".leitor-pag-num");
  await campoPag.click(); await p.keyboard.type("3"); await p.keyboard.press("Enter"); await p.waitForTimeout(400);
  if (!(await p.locator("[data-ver-grifos]").isVisible())) { await p.locator('[data-aba="notas"]').click(); await p.waitForTimeout(250); }
  await p.locator("[data-ver-grifos]").click(); await p.waitForTimeout(400);
  const rot3 = (await p.locator('[data-lr-ir="3"]').innerText()).trim(), rot2 = (await p.locator('[data-lr-ir="2"]').innerText()).trim();
  ok(`grifos ${w}: na página atual o botão diz «Voltar à página»; nas outras, «Ir para a página»`, rot3 === "Voltar à página" && rot2 === "Ir para a página", JSON.stringify({ rot3, rot2 }));
  await p.locator('[data-lr-ir="3"]').click(); await p.waitForTimeout(500);
  const aqui = await p.evaluate(() => ({ camada: !!document.querySelector(".leitor-resumo"), pag: document.querySelector(".leitor-pag-num")?.value, texto: !!document.querySelector(".leitor-texto") && getComputedStyle(document.querySelector(".leitor-texto")).display !== "none", foco: !!document.activeElement?.closest(".leitor-texto, .leitor-pdf") }));
  ok(`grifos ${w}: «Voltar à página» na página atual fecha, mostra a pág. 3 e põe o foco na leitura`, !aqui.camada && aqui.pag === "3" && aqui.texto && aqui.foco, JSON.stringify(aqui));
  if (!(await p.locator("[data-ver-grifos]").isVisible())) { await p.locator('[data-aba="notas"]').click(); await p.waitForTimeout(250); }
  await p.locator("[data-ver-grifos]").click(); await p.waitForTimeout(400);
  await p.locator('[data-lr-ir="2"]').click(); await p.waitForTimeout(500);
  const outra = await p.evaluate(() => ({ pag: document.querySelector(".leitor-pag-num")?.value, foco: !!document.activeElement?.closest(".leitor-texto, .leitor-pdf") }));
  ok(`grifos ${w}: «Ir para a página» de outra página vai até ela e põe o foco no texto`, outra.pag === "2" && outra.foco, JSON.stringify(outra));
  ok(`grifos ${w}: sem erro de página`, !erros.length, erros[0] || "");
  await ctx.close();
}

// ---------- 4c. «Grifos e notas» com PDF: a vista (Texto ou PDF) é preservada (v0.27e) ----------
// Auditoria do #140: partindo da vista PDF, «Voltar ao texto» mostrava o PDF. Agora o rótulo é
// «Voltar à página» e a ação preserva a vista; testado a partir de Texto e de PDF, na página atual
// e em outra, no computador e no celular.
{
  const PDF_FIX = fs.readFileSync(new URL("../fixtures-office/prescricao.pdf", import.meta.url)).toString("base64");
  for (const [w, h] of [[1366, 768], [390, 844]]) for (const vista of ["texto", "pdf"]) {
    const { ctx, p, erros } = await sessao({ w, h });
    const docId = await p.evaluate((b64) => {
      const st = window.app.store; const top = st.get().topicos[0];
      const pags = Array.from({ length: 3 }, (_, i) => ({ n: i + 1, texto: `Capítulo ${i + 1}\n` + Array.from({ length: 8 }, (_, k) => `Parágrafo ${k + 1} do capítulo ${i + 1}, texto de estudo.`).join("\n") }));
      st.addDocumento({ titulo: "Apostila com PDF", texto: pags.map((x) => x.texto).join("\n\n"), topicoId: top.id, topicoIds: [top.id], origem: "importado", paginas: pags, pdfData: "data:application/pdf;base64," + b64 });
      const d = st.get().documentos.find((x) => x.titulo === "Apostila com PDF");
      st.addAnotacao({ docId: d.id, pagina: 2, inicio: 10, fim: 40, cor: "vermelho" });
      st.addAnotacao({ docId: d.id, pagina: 3, inicio: 10, fim: 40, cor: "amarelo" });
      return d.id;
    }, PDF_FIX);
    await p.evaluate(async (id) => { const m = await import("/src/leitor.js"); await m.abrirLeitor(window.app, id, 2); }, docId);
    await p.waitForSelector(".leitor"); await p.waitForTimeout(500);
    const vistaAtual = () => p.evaluate(() => (document.querySelector('.leitor [data-modo="pdf"].on') ? "pdf" : document.querySelector('.leitor [data-modo="texto"].on') ? "texto" : "?"));
    if ((await vistaAtual()) !== vista) { await p.locator(`.leitor [data-modo="${vista}"]`).first().click(); await p.waitForTimeout(800); }
    const abrir = async () => {
      if (!(await p.locator("[data-ver-grifos]").isVisible())) { await p.locator('[data-aba="notas"]').click(); await p.waitForTimeout(250); }
      await p.locator("[data-ver-grifos]").click(); await p.waitForTimeout(400);
    };
    const estado = () => p.evaluate(() => ({
      camada: !!document.querySelector(".leitor-resumo"),
      pag: document.querySelector(".leitor-pag-num")?.value,
      vista: document.querySelector('.leitor [data-modo="pdf"].on') ? "pdf" : "texto",
      area: !!document.querySelector(vistaPdf() ? ".leitor-pdf" : ".leitor-texto"),
      foco: !!document.activeElement?.closest(".leitor-texto, .leitor-pdf"),
      focoNaVista: !!document.activeElement?.closest(document.querySelector('.leitor [data-modo="pdf"].on') ? ".leitor-pdf" : ".leitor-texto"),
    }));
    await p.evaluate(() => { window.vistaPdf = () => !!document.querySelector('.leitor [data-modo="pdf"].on'); });
    await abrir();
    const rot = (await p.locator('[data-lr-ir="2"]').innerText()).trim();
    await p.locator('[data-lr-ir="2"]').click(); await p.waitForTimeout(700);
    const atual = await estado();
    ok(`pdf ${w} vista ${vista}: página atual — «Voltar à página», mantém a vista ${vista} e o foco fica nela`, rot === "Voltar à página" && !atual.camada && atual.pag === "2" && atual.vista === vista && atual.area && atual.focoNaVista, JSON.stringify({ rot, ...atual }));
    await abrir();
    await p.locator('[data-lr-ir="3"]').click(); await p.waitForTimeout(900);
    const outra = await estado();
    ok(`pdf ${w} vista ${vista}: outra página — vai à pág. 3, mantém a vista ${vista} e o foco fica nela`, !outra.camada && outra.pag === "3" && outra.vista === vista && outra.area && outra.focoNaVista, JSON.stringify(outra));
    ok(`pdf ${w} vista ${vista}: sem erro de página`, !erros.length, erros[0] || "");
    await ctx.close();
  }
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
for (const [w, h] of [[1366, 768], [390, 844], [360, 780]]) {
  const { ctx, p, erros } = await sessao({ w, h });
  await p.evaluate(() => window.app.store.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa" }));
  if (await p.locator("[data-tb-mentor]").isVisible()) await p.click("[data-tb-mentor]"); else await p.evaluate(() => window.app.perguntarNoChat());
  await p.waitForTimeout(600);
  // Frente 66 (D-66e): o compositor virou uma PÍLULA (.chat-campo) com o clipe DENTRO, e o microfone e o
  // enviar FORA, só o ícone. As asserções da v0.27b (três botões iguais de 38/36 px ao lado do campo e
  // centros alinhados) foram reescritas para o desenho novo: ordem, alinhamento ao pé, alvos de toque
  // (clipe 40, microfone e enviar 44), sem sobreposição e dentro do painel.
  const m = await p.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    const campo = r("#chat-panel .chat-campo"), c = r("#chat-in"), a = r(".chat-clip"), mi = r(".chat-mic"), e = r("#chat-send");
    const cruza = (x, y) => x.left < y.right - 0.5 && y.left < x.right - 0.5 && x.top < y.bottom - 0.5 && y.top < x.bottom - 0.5;
    const caixas = [campo, mi, e]; let sobrepoe = 0;
    for (let i = 0; i < caixas.length; i++) for (let j = i + 1; j < caixas.length; j++) if (cruza(caixas[i], caixas[j])) sobrepoe++;
    if (cruza(c, a)) sobrepoe++;
    const painel = document.querySelector("#chat-panel").getBoundingClientRect();
    const dentroDoCampo = a.left >= campo.left - 0.5 && a.right <= campo.right + 0.5;
    return { ordem: dentroDoCampo && a.left >= c.right - 1 && mi.left >= campo.right - 0.5 && e.left > mi.left, pe: [campo, mi, e].map((b) => Math.round(b.bottom)), toque: [a, mi, e].map((b) => [Math.round(b.width), Math.round(b.height)]), sobrepoe, campo: Math.round(c.width), dentro: e.right <= painel.right + 0.5 };
  });
  ok(`compositor ${w}: anexar fica dentro da pílula, à direita do texto; microfone e enviar fora, nessa ordem`, m.ordem);
  ok(`compositor ${w}: pílula, microfone e enviar alinhados ao pé (±1 px)`, Math.max(...m.pe) - Math.min(...m.pe) <= 1, JSON.stringify(m.pe));
  ok(`compositor ${w}: alvos de toque (anexar 40, microfone e enviar 44), sem sobreposição e dentro do painel`, m.toque[0][0] >= 40 && m.toque[0][1] >= 40 && m.toque.slice(1).every(([x, y]) => x >= 44 && y >= 44) && !m.sobrepoe && m.dentro, JSON.stringify({ toque: m.toque, sobrepoe: m.sobrepoe }));
  if (w <= 560) ok(`compositor ${w}: o campo de mensagem continua largo (≥ 190 px)`, m.campo >= 190, `${m.campo} px`);
  await p.locator(".chat-clip").focus();
  // Frente 60 (P4): a espera do seletor é registrada ANTES do Enter, com uma ida e volta à página no meio.
  // O Playwright liga a interceptação do seletor de forma assíncrona; no mesmo Promise.all do Enter,
  // às vezes o seletor abria antes dela (a sonda viu o app chamar click() no campo e o evento não chegar).
  const esperaSeletor = p.waitForEvent("filechooser", { timeout: 3000 }).catch(() => null);
  await p.evaluate(() => 0);
  await p.keyboard.press("Enter");
  const esc = await esperaSeletor;
  ok(`compositor ${w}: anexar abre pelo teclado`, !!esc);
  await p.screenshot({ path: `${OUT}/v027-compositor-${w}.png` });
  ok(`compositor ${w}: sem erro de página`, !erros.length, erros[0] || "");
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

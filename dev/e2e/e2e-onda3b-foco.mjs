// Ponta a ponta da Onda 3b (modo foco: Exibição), IA simulada, dados sintéticos.
// node e2e-onda3b-foco.mjs <saida>
//  - «Exibição» na barra de todos os focos (questões, Certo/Errado, flashcards, simulado, lei seca); Esc fecha o painel
//    sem sair do foco;
//  - largura Leitura | Ampla | Tela inteira, lembrada no aparelho; L troca, T liga a tela cheia do sistema;
//  - Ampla/Tela inteira em 1200 px ou mais: depois de responder, duas colunas, cada uma rolando sozinha; abaixo de
//    1200 px e na Leitura, uma coluna;
//  - digitar L ou T na conversa não muda nada; deslizar sobre a conversa não troca de questão;
//  - flashcard: a conversa fica fora do cartão que gira.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
import { popularCheio } from "./popular-cheio.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-onda3b"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

const ctx = await abrirPerfil("o3b-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 }, hasTouch: true });
await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (!u.startsWith("https://generativelanguage.googleapis.com/")) return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (_) {}
  const sys = ((b.systemInstruction || {}).parts || []).map((x) => x.text).join("");
  const json = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }] }) });
  if (/Você está conversando com o aluno/.test(sys)) {
    const longo = Array.from({ length: 14 }, (_, i) => `Parágrafo ${i + 1}: o impedimento do art. 144, III, do CPC é objetivo e não depende de prova de parcialidade.`).join("\n\n");
    return r.fulfill({ status: 200, headers: { "content-type": "text/event-stream" }, body: `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: longo }] } }] })}\r\n\r\n` });
  }
  if (/revisor jurídico/.test(sys)) return json({ erros: [] });
  return json({});
});
const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p); await popularCheio(p);
const ids = await p.evaluate(() => {
  const s = window.app.store, st = s.get();
  s.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "", iaModelo: "" });
  for (const q of [...st.questoes]) s.removerQuestao(q.id);
  const t = st.topicos[0];
  const enun = "Segundo o CPC, há impedimento do juiz para exercer suas funções no processo em que (enunciado sintético longo o bastante para ocupar algumas linhas na coluna da questão e mostrar a largura de leitura):";
  const q1 = s.addQuestao({ topicoId: t.id, enunciado: enun, alternativas: ["for amigo íntimo de qualquer das partes", "nele estiver postulando, como advogado da parte, seu irmão", "for credor de qualquer das partes", "receber presentes de pessoas interessadas", "qualquer das partes for sua devedora"], gabarito: 1, justificativa: "Art. 144, III, do CPC." });
  const q2 = s.addQuestao({ topicoId: t.id, enunciado: "Segunda questão sintética.", alternativas: ["a", "b", "c", "d"], gabarito: 0, justificativa: "Sintética." });
  const f = s.addFlashcard({ topicoId: t.id, frente: "Irmão advogado da parte gera o quê?", verso: "Impedimento (art. 144, III, do CPC)." });
  try { localStorage.removeItem("mentor_foco_largura_v1"); } catch (_) {}
  return { q1: q1.id, q2: q2.id, f: f.id };
});
const largura = () => p.evaluate(() => document.documentElement.getAttribute("data-fq-largura"));
const entrarFocoQ = async (qs) => { await p.evaluate((qs) => window.app.navigate("pratica", { focoErrosIds: qs }), qs); await p.waitForTimeout(900); };
const sair = async () => { await p.evaluate(() => document.querySelector('[data-action="sair-foco"]')?.click()); await p.waitForTimeout(400); };
const responder = async (i) => { await p.locator(`.fq-qalts [data-action="selecionar-alt"][data-i="${i}"]`).click(); await p.locator('[data-action="confirmar-resposta"]').click(); await p.waitForTimeout(600); };
const colunas = () => p.evaluate(() => {
  const c = document.querySelector(".fq-qcard"); if (!c) return null;
  const cs = getComputedStyle(c), q = c.querySelector(".fq-qcol-q"), r = c.querySelector(".fq-qcol-r");
  const rq = q && q.getBoundingClientRect(), rr = r && r.getBoundingClientRect();
  return { grid: cs.display === "grid", lado: !!(rq && rr && rr.left >= rq.right - 1), qRola: q && getComputedStyle(q).overflowY, rRola: r && getComputedStyle(r).overflowY, larguraQ: rq && Math.round(rq.width), larguraCard: Math.round(c.getBoundingClientRect().width), enunVisivel: !!(rq && rq.top >= 0 && rq.top < innerHeight) };
});

// 1) Exibição na barra; abre o painel; Esc fecha o painel sem sair do foco.
await entrarFocoQ([ids.q1, ids.q2]);
const exib = await p.evaluate(() => ({ btn: !!document.querySelector(".fq-top-acoes .fq-exib-btn"), fonteSolta: !!document.querySelector(".fq-top-acoes > .fq-fonte") }));
ok("Exibição: um botão só na barra (a letra foi para dentro dele)", exib.btn && !exib.fonteSolta, JSON.stringify(exib));
ok("Exibição: largura padrão «Ampla» neste aparelho", (await largura()) === "ampla");
await p.locator(".fq-exib-btn").click(); await p.waitForTimeout(200);
const pop = await p.evaluate(() => { const e = document.querySelector(".fq-exib-pop"); const r = e.getBoundingClientRect(); return { aberto: !e.hidden, dentro: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, letra: !!e.querySelector(".fq-fonte"), larguras: [...e.querySelectorAll("[data-foco-largura]")].map((b) => b.innerText), switch: !!e.querySelector("[data-foco-telacheia]") }; });
ok("Exibição: painel com Letra, Largura (Leitura | Ampla | Largura total) e Tela cheia, inteiro na tela", pop.aberto && pop.dentro && pop.letra && pop.larguras.join("|") === "Leitura|Ampla|Largura total" && pop.switch, JSON.stringify(pop));
for (const tema of ["claro", "escuro"]) { await p.evaluate((t) => document.documentElement.setAttribute("data-tema", t), tema); await p.waitForTimeout(150); await p.screenshot({ path: `${OUT}/exibicao-painel-1366-${tema}.png` }); }
await p.evaluate(() => document.documentElement.setAttribute("data-tema", "claro"));
await p.locator('.fq-exib-pop [data-foco-fonte="1"]').click(); await p.waitForTimeout(150);
const pct = await p.evaluate(() => document.querySelector(".fq-exib-pop .fq-fonte-pct")?.textContent);
await p.locator('.fq-exib-pop [data-foco-fonte="-1"]').click(); await p.waitForTimeout(150);
ok("Exibição: A+ dentro do painel continua mudando a letra", pct === "110%", pct);
await p.keyboard.press("Escape"); await p.waitForTimeout(200);
ok("Exibição: Esc fecha o painel e continua no foco", await p.evaluate(() => document.querySelector(".fq-exib-pop").hidden && !!document.querySelector(".fc-foco")));

// 2) Ampla, 1366: antes de responder uma coluna; depois, duas colunas, cada uma rolando sozinha.
const antes = await colunas();
ok("Ampla 1366: antes de responder, uma coluna", antes && !antes.grid, JSON.stringify(antes));
await responder(0);
await p.locator('.fq-qcard [data-action="pr-perguntar"]').click(); await p.waitForTimeout(200);
await p.locator(".fq-qcard .pr-campo").fill("Explique de novo, com calma."); await p.keyboard.press("Enter"); await p.waitForTimeout(1500);
const dois = await colunas();
ok("Ampla 1366: respondida, duas colunas lado a lado (questão à esquerda, correção e conversa à direita)", dois && dois.grid && dois.lado, JSON.stringify(dois));
ok("Ampla 1366: cada coluna rola sozinha e o enunciado fica à vista", dois && dois.qRola === "auto" && dois.rRola === "auto" && dois.enunVisivel, JSON.stringify(dois));
const rolarDir = await p.evaluate(() => { const r = document.querySelector(".fq-qcol-r"), q = document.querySelector(".fq-qcol-q"); r.scrollTop = r.scrollHeight; return { r: r.scrollTop > 0, q: q.scrollTop, enun: document.querySelector(".fq-qenun").getBoundingClientRect().top < innerHeight }; });
ok("Ampla 1366: rolar a conversa não move a questão", rolarDir.r && rolarDir.q === 0 && rolarDir.enun, JSON.stringify(rolarDir));
for (const tema of ["claro", "escuro"]) { await p.evaluate((t) => document.documentElement.setAttribute("data-tema", t), tema); await p.waitForTimeout(150); await p.screenshot({ path: `${OUT}/ampla-duas-colunas-1366-${tema}.png` }); }
await p.evaluate(() => document.documentElement.setAttribute("data-tema", "claro"));

// 3) Digitar L e T na conversa não muda a exibição.
await p.locator(".fq-qcard .pr-campo").click(); await p.keyboard.type("lt LT");
ok("digitar L e T no campo da conversa não troca a largura nem liga a tela cheia", (await largura()) === "ampla" && !(await p.evaluate(() => !!document.fullscreenElement)) && (await p.locator(".fq-qcard .pr-campo").inputValue()) === "lt LT");
await p.locator(".fq-qcard .pr-campo").fill(""); await p.evaluate(() => document.activeElement.blur());

// 4) L: Ampla → Tela inteira → Leitura → Ampla; lembrado depois de recarregar.
await p.keyboard.press("l"); await p.waitForTimeout(200);
// O palco reserva 96 px de cada lado para os botões flutuantes (não cobrem o conteúdo): a Tela inteira ocupa o resto.
const inteira = await p.evaluate(() => { const pl = document.querySelector(".fq-palco"), cs = getComputedStyle(pl); return { larg: document.documentElement.getAttribute("data-fq-largura"), stage: Math.round(document.querySelector(".fq-stage").getBoundingClientRect().width), util: Math.round(pl.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) }; });
ok("L: vai para «Tela inteira» e o cartão ocupa todo o espaço útil do palco", inteira.larg === "inteira" && inteira.stage >= inteira.util - 2, JSON.stringify(inteira));
await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(300);
const c1920 = await colunas();
ok("Tela inteira 1920: duas colunas, a da questão na largura de leitura (≤ 620 px na letra 100%)", c1920 && c1920.grid && c1920.larguraQ <= 640, JSON.stringify(c1920));
await p.screenshot({ path: `${OUT}/tela-inteira-1920.png` });
await p.setViewportSize({ width: 1366, height: 860 }); await p.waitForTimeout(200);
await p.keyboard.press("l"); await p.waitForTimeout(200);
const leit = await colunas();
ok("L: «Leitura» volta à coluna única, mesmo respondida", (await largura()) === "leitura" && leit && !leit.grid, JSON.stringify(leit));
await p.screenshot({ path: `${OUT}/leitura-1366.png` });
await p.keyboard.press("l"); await p.waitForTimeout(150);
await p.keyboard.press("l"); await p.waitForTimeout(150); // fica em «Tela inteira» para conferir a memória
await sair(); await p.reload(); await p.waitForTimeout(2500);
await entrarFocoQ([ids.q1]);
ok("a largura escolhida fica lembrada neste aparelho (depois de recarregar)", (await largura()) === "inteira", await largura());
await p.evaluate(() => { localStorage.setItem("mentor_foco_largura_v1", "ampla"); document.documentElement.setAttribute("data-fq-largura", "ampla"); });

// 5) Abaixo de 1200 px (tablet), Ampla respondida fica em uma coluna; celular idem, e sem transbordar.
for (const [w, h, nome] of [[1024, 768, "tablet"], [390, 844, "celular"]]) {
  await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(300);
  const c = await colunas(); const transb = await p.evaluate(() => document.querySelector(".fq-palco").scrollWidth > document.querySelector(".fq-palco").clientWidth + 1);
  ok(`${nome} ${w}: uma coluna e nada transborda`, c && !c.grid && !transb, JSON.stringify({ ...c, transb }));
  await p.screenshot({ path: `${OUT}/ampla-${nome}-${w}.png` });
}
// Celular: o painel cabe na tela e o rótulo vira só o ícone.
await p.locator(".fq-exib-btn").click(); await p.waitForTimeout(200);
const popCel = await p.evaluate(() => { const r = document.querySelector(".fq-exib-pop").getBoundingClientRect(); return { dentro: r.left >= 0 && r.right <= innerWidth, rotulo: getComputedStyle(document.querySelector(".fq-exib-rot")).display }; });
ok("celular: painel da Exibição dentro da tela; botão só com o ícone", popCel.dentro && popCel.rotulo === "none", JSON.stringify(popCel));
await p.screenshot({ path: `${OUT}/exibicao-painel-390.png` });
await p.keyboard.press("Escape");
// Deslizar sobre a conversa não troca de questão; fora dela, troca.
const idAntes = await p.evaluate(() => document.querySelector(".fq-qcard")?.dataset.id);
const deslizar = (sel) => p.evaluate((sel) => {
  const el = document.querySelector(sel); if (!el) return "sem " + sel; el.scrollIntoView({ block: "center" });
  const r = el.getBoundingClientRect(), x = r.left + r.width * 0.8, y = r.top + Math.min(r.height / 2, 40);
  const t0 = new Touch({ identifier: 1, target: el, clientX: x, clientY: y }), t1 = new Touch({ identifier: 1, target: el, clientX: x - 180, clientY: y });
  el.dispatchEvent(new TouchEvent("touchstart", { touches: [t0], changedTouches: [t0], bubbles: true }));
  el.dispatchEvent(new TouchEvent("touchend", { touches: [], changedTouches: [t1], bubbles: true })); return "ok";
}, sel);
await deslizar(".pr-msgs .pr-msg-ia .pr-msg-txt"); await p.waitForTimeout(500);
ok("celular: deslizar sobre a conversa não troca de questão", (await p.evaluate(() => document.querySelector(".fq-qcard")?.dataset.id)) === idAntes);
await p.setViewportSize({ width: 1366, height: 860 }); await p.waitForTimeout(200);
await sair();

// 6) T: tela cheia do sistema. O navegador sem janela recusa a tela cheia («not granted»); aqui a API é simulada para
// conferir a ligação (T pede, o interruptor acompanha, T de novo sai). A tela cheia real se confere na tela.
await p.evaluate(() => {
  let el = null;
  Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => el });
  Element.prototype.requestFullscreen = function () { el = this; document.dispatchEvent(new Event("fullscreenchange")); return Promise.resolve(); };
  document.exitFullscreen = () => { el = null; document.dispatchEvent(new Event("fullscreenchange")); return Promise.resolve(); };
});
await entrarFocoQ([ids.q2]);
await p.keyboard.press("t"); await p.waitForTimeout(500);
const tc1 = await p.evaluate(() => !!document.fullscreenElement);
await p.locator(".fq-exib-btn").click(); await p.waitForTimeout(200);
const sw = await p.evaluate(() => document.querySelector("[data-foco-telacheia]").getAttribute("aria-checked"));
await p.keyboard.press("Escape"); await p.keyboard.press("t"); await p.waitForTimeout(500);
const tc2 = await p.evaluate(() => !!document.fullscreenElement);
ok("T: liga a tela cheia do sistema (e o interruptor mostra) e T de novo desliga", tc1 && sw === "true" && !tc2, JSON.stringify({ tc1, sw, tc2 }));
await sair();

// 7) Flashcard: Exibição na barra; a conversa fica fora do cartão que gira.
await p.evaluate(() => window.app.navigate("flashcards")); await p.waitForTimeout(700);
await p.evaluate(() => document.querySelector('[data-action="entrar-foco"]')?.click()); await p.waitForTimeout(800);
ok("flashcard: Exibição na barra do foco", await p.locator(".fc-foco .fq-exib-btn").count() === 1);
await p.evaluate(() => document.querySelector('.fc-foco [data-action="revelar"]')?.click()); await p.waitForTimeout(700);
await p.evaluate(() => document.querySelector('.fc-foco [data-action="pr-abrir-conversa"]')?.click()); await p.waitForTimeout(400);
await p.locator(".fq-card-conversa .pr-campo").fill("Dê um exemplo."); await p.keyboard.press("Enter"); await p.waitForTimeout(1500);
const fc = await p.evaluate(() => ({ fora: !!document.querySelector(".fq-stage > .fq-card-conversa .pr-conversa"), dentro: !!document.querySelector(".fq-card .pr-conversa"), msgs: document.querySelectorAll(".fq-card-conversa .pr-msg").length }));
ok("flashcard: a conversa fica fora do cartão que gira, abaixo dele", fc.fora && !fc.dentro && fc.msgs === 2, JSON.stringify(fc));
await p.evaluate(() => { const pl = document.querySelector(".fq-palco"); pl.scrollTop = pl.scrollHeight; }); await p.screenshot({ path: `${OUT}/flashcard-conversa-fora-1366.png` });
await sair();

// 8) Simulado e lei seca: Exibição na barra (lei seca sem «Letra»: ela tem o próprio «Aa»).
await p.evaluate((ids) => { const s = window.app.store; s.registrarSimulado; }, ids);
await p.evaluate(() => window.app.navigate("leiseca")); await p.waitForTimeout(400);
await p.evaluate(() => document.querySelector('[data-action="modo"][data-modo="ler"]')?.click()); await p.waitForTimeout(300);
await p.evaluate(() => document.querySelector('[data-action="abrir-lei"]')?.click()); await p.waitForTimeout(300);
await p.evaluate(() => document.querySelector('[data-action="ler-foco-art"], [data-action="ler-foco"]')?.click()); await p.waitForTimeout(800);
if (await p.locator(".fc-foco").count()) {
  await p.locator(".fq-exib-btn").click(); await p.waitForTimeout(200);
  const ls = await p.evaluate(() => ({ letra: !!document.querySelector(".fq-exib-pop .fq-fonte"), aa: !!document.querySelector(".lf-cfg") }));
  ok("lei seca: Exibição sem «Letra» (fica o «Aa» dela)", !ls.letra && ls.aa, JSON.stringify(ls));
  await p.locator('.fq-exib-pop [data-foco-largura="inteira"]').click(); await p.keyboard.press("Escape"); await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(300);
  const art = await p.evaluate(() => { const a = document.querySelector(".lf-artigo"); const r = a.getBoundingClientRect(); const m = document.createElement("div"); m.style.cssText = "width:80ch;position:absolute;visibility:hidden"; a.appendChild(m); const ch80 = m.getBoundingClientRect().width; m.remove(); return { largura: Math.round(r.width), ch80: Math.round(ch80), centro: Math.round(r.left + r.width / 2), meio: Math.round(innerWidth / 2), ate80ch: r.width <= ch80 + 1 }; });
  ok("lei seca, Tela inteira 1920: o texto fica centrado numa linha de leitura (≤ ~80 caracteres)", Math.abs(art.centro - art.meio) < 40 && art.ate80ch, JSON.stringify(art));
  await p.screenshot({ path: `${OUT}/leiseca-tela-inteira-1920.png` });
  await p.setViewportSize({ width: 1366, height: 860 });
  await sair();
} else ok("lei seca: abriu o foco", false);

// 9) Onda 3c (C8): no foco, o botão do Assistente abre já falando da questão respondida (antes de responder, não:
// a conversa mostraria o gabarito); «Falar de outra coisa» vale para aquela questão; o painel fica sobre o foco.
await p.setViewportSize({ width: 1366, height: 860 });
await entrarFocoQ([ids.q1, ids.q2]);
const estadoChat = () => p.evaluate(() => { const pn = document.getElementById("chat-panel"); const r = pn.getBoundingClientRect(); const topo = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { aberto: !pn.classList.contains("oculto"), vinc: pn.classList.contains("is-vinculo"), txt: pn.querySelector(".chat-vinculo-txt")?.textContent.trim() || "", porCima: !!(topo && pn.contains(topo)) }; });
const fab = async () => { await p.evaluate(() => document.getElementById("chat-fab").click()); await p.waitForTimeout(400); };
await fab(); const c0 = await estadoChat();
ok("C8: antes de responder, o Assistente abre sem vínculo (não entrega o gabarito)", c0.aberto && !c0.vinc, JSON.stringify(c0));
await fab();
await responder(0);
await fab(); const c1 = await estadoChat();
ok("C8: respondida, o botão do Assistente abre falando desta questão, por cima do foco", c1.aberto && c1.vinc && /Questão/.test(c1.txt) && c1.porCima, JSON.stringify(c1));
await p.screenshot({ path: `${OUT}/assistente-vinculado-no-foco-1366.png` });
await p.evaluate(() => document.querySelector(".chat-vinculo-sair").click()); await p.waitForTimeout(200);
await fab(); await fab(); const c2 = await estadoChat();
ok("C8: «Falar de outra coisa» vale: reabrir não vincula de novo a mesma questão", c2.aberto && !c2.vinc, JSON.stringify(c2));
await fab();
ok("C8: o ícone «no Assistente» da peça aparece também no foco", await p.locator(".fc-foco .pr-no-assist").count() > 0);
await p.evaluate(() => document.querySelector(".fc-foco .pr-no-assist")?.click()); await p.waitForTimeout(400);
const c3 = await estadoChat();
ok("C8: o ícone da peça abre o Assistente vinculado, sobre o foco", c3.aberto && c3.vinc && c3.porCima, JSON.stringify(c3));
await fab();
await sair();

ok("sem erro de página", !erros.length, erros.join(" | "));
fs.writeFileSync(path.join(OUT, "resultado.txt"), res.join("\n"));
console.log(`\n${res.filter((l) => l.startsWith("OK")).length} OK, ${res.filter((l) => l.startsWith("FALHA")).length} FALHA`);
await ctx.close();

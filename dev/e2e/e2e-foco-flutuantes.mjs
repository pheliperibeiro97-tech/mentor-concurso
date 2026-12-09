// Ponta a ponta: no modo foco, os botões flutuantes (Assistente, lembretes, cronômetro) nunca cobrem
// o conteúdo, em NENHUM ponto da rolagem, e nada rola para o lado.
// Questões longas (múltipla escolha e certo/errado), antes e depois de responder, com o cronômetro
// parado e rodando, e flashcard; 320, 360 e 390 px, celular deitado, 768 e computador; dois temas.
// E2E_FOTOS=<pasta> grava início, meio e fim da rolagem; E2E_SO=320,360 limita as larguras.
import { chromium } from "playwright-core"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popularMentor } from "./popular-mentor.mjs";
import { popularCheio, medirCorte } from "./popular-cheio.mjs";
const CANAL = process.env.E2E_CANAL || "msedge", APP = process.env.E2E_APP || "http://localhost:1420", FOTOS = process.env.E2E_FOTOS, SO = process.env.E2E_SO?.split(",").map(Number);
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const TAMANHOS = [[320, 640, true], [360, 780, true], [390, 844, true], [844, 390, true], [768, 1000, false], [1024, 768, false], [1366, 860, false]].filter(([w]) => !SO || SO.includes(w));

// Área visível do palco contra cada botão visível, e rolagem lateral, no ponto atual da rolagem.
const medir = () => {
  const palco = document.querySelector(".fq-palco"), caixa = palco.getBoundingClientRect();
  const fabs = ["#chat-fab", "#lem-fab .lf-btn", "#crono-fab .cf-btn"].map((s) => [s, document.querySelector(s)]).filter(([, e]) => e?.checkVisibility()).map(([s, e]) => [s, e.getBoundingClientRect()]);
  const cobre = new Set();
  for (const e of palco.querySelectorAll(".fq-qcard, .fq-revcard, .fq-card, .fq-qenun, .alt, .alt-riscar, .btn, .feedback, .ce-justif, .fq-nota")) {
    const r = e.getBoundingClientRect(), t = Math.max(r.top, caixa.top), b = Math.min(r.bottom, caixa.bottom);
    if (b <= t || !r.width) continue;
    for (const [s, f] of fabs) if (f.left < r.right && f.right > r.left && f.top < b && f.bottom > t) cobre.add(`${s} sobre .${String(e.className).split(" ")[0]}`);
  }
  for (const b of palco.querySelectorAll(".alt-riscar")) {
    const r = b.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(b.parentElement.querySelector(".alt-btn"));
    if ([...g.getClientRects()].some((t) => t.width && t.left < r.right && t.right > r.left && t.top < r.bottom && t.bottom > r.top && !(t.height > 60))) cobre.add("tesoura sobre o texto da alternativa");
  }
  const entre = fabs.some(([, a], i) => fabs.some(([, b], j) => j > i && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top));
  const fora = fabs.some(([, a]) => a.left < 0 || a.right > innerWidth || a.bottom > innerHeight);
  const cartao = palco.querySelector(".fq-qcard");
  return { n: fabs.length, cobre: [...cobre], entre, fora, dupla: !!cartao && cartao.scrollHeight > cartao.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(cartao).overflowY), rola: palco.scrollHeight - palco.clientHeight + (cartao ? cartao.scrollHeight - cartao.clientHeight : 0) };
};

// Rola até y contando, se houver, a rolagem interna do cartão e depois a do palco.
const rolar = (y) => { const c = document.querySelector(".fq-qcard"), d = c && /auto|scroll/.test(getComputedStyle(c).overflowY) ? Math.min(y, c.scrollHeight - c.clientHeight) : 0; if (c) c.scrollTop = d; document.querySelector(".fq-palco").scrollTop = y - d; };

for (const [w, h, movel] of TAMANHOS) {
  const cx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "foco-")), { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, ignoreDefaultArgs: ["--hide-scrollbars"], serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await cx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  await cx.clock.install({ time: new Date("2026-12-09T10:00:00") });
  const p = cx.pages()[0]; p.setDefaultTimeout(8000); const errs = []; p.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popularMentor(p, {}); await popularCheio(p);
  await p.addStyleTag({ content: "#toasts { display: none !important; }" }); // avisos passageiros não fazem parte da medição
  // Percorre toda a rolagem, em passos menores que um botão.
  const percorrer = async (nome, tema, { longo = true, foto = true } = {}) => {
    const tag = `${nome} ${w}×${h} ${tema}`, cobre = new Set(); let ult, lateral = 0, cortado = [], pontos = 0;
    await p.evaluate(rolar, 0); await p.waitForTimeout(450);
    const total = (await p.evaluate(medir)).rola;
    for (let y = 0; ; y = Math.min(y + 40, total)) {
      await p.evaluate(rolar, y);
      ult = await p.evaluate(medir); pontos++; ult.cobre.forEach((c) => cobre.add(c));
      const c = await p.evaluate(medirCorte); lateral = Math.max(lateral, c.lateral); if (c.cortado.length) cortado = c.cortado;
      if (y >= total) break;
    }
    if (FOTOS && foto) for (const [rot, f] of [["1inicio", 0], ["2meio", 0.5], ["3fim", 1]]) { await p.evaluate(rolar, Math.round(total * f)); await p.waitForTimeout(120); await p.screenshot({ path: path.join(FOTOS, `${nome}-${w}-${tema}-${rot}.png`) }); }
    ok(`${tag}: nenhum botão sobre o conteúdo em ${pontos} pontos da rolagem`, ult.n === 3 && !cobre.size && !ult.entre && !ult.fora && (!longo || !movel || total > 100), JSON.stringify({ total, n: ult.n, cobre: [...cobre], entre: ult.entre, fora: ult.fora }));
    ok(`${tag}: não rola para o lado`, lateral <= 0 && !cortado.length, JSON.stringify({ lateral, cortado }));
    if (w <= 900) ok(`${tag}: uma rolagem só`, !ult.dupla);
  };
  const abrir = async (rota) => {
    await p.evaluate(() => document.querySelector('[data-action="sair-foco"]')?.click()); await p.waitForTimeout(150);
    await p.evaluate((r) => window.app.navigate(r, { topicoId: window.__topicoExtenso }), rota); await p.waitForTimeout(400);
    await p.locator('[data-action="praticar-agora"], [data-action="entrar-foco"]').first().click(); await p.waitForTimeout(500);
  };
  // A tela de trás, rolada, marca «fabs-ocultos»; no foco os três têm de continuar à vista.
  const aVista = async (tema) => {
    await p.evaluate(() => document.body.classList.add("fabs-ocultos")); await p.waitForTimeout(450);
    ok(`botões ${w}×${h} ${tema}: à vista mesmo com a tela de trás rolada`, !(await p.evaluate(medir)).fora);
    await p.evaluate(() => document.body.classList.remove("fabs-ocultos")); await p.waitForTimeout(450);
  };
  for (const tema of ["claro", "escuro"]) {
    await p.evaluate((t) => window.app.store.setConfig({ tema: t }), tema);
    for (const [nome, rota] of [["questao", "pratica"], ["certo-errado", "pratica-ce"]]) {
      // As tentativas do tema anterior saem, para a questão voltar a ficar sem resposta.
      await p.evaluate(() => { window.app.store.get().tentativas.length = 0; });
      await abrir(rota); await aVista(tema); await percorrer(nome, tema);
      // Responder com toque/clique real na última alternativa: prova que ela e o «Confirmar» são alcançáveis.
      let falhou = "";
      try { await p.locator(".fq-qcard .alt-btn").last().click(); await p.locator('[data-action="confirmar-resposta"]').click(); await p.waitForSelector(".fq-qfeedback"); } catch (e) { falhou = String(e.message).split("\n")[0]; }
      ok(`${nome} ${w}×${h} ${tema}: última alternativa e «Confirmar» respondem ao toque`, !falhou, falhou);
      if (!falhou) await percorrer(`${nome}-respondida`, tema);
    }
    await abrir("flashcards"); await aVista(tema); await percorrer("flashcard", tema, { longo: false });
    // Cronômetro rodando: o botão vira pílula com o tempo.
    await abrir("pratica"); await aVista(tema);
    await p.locator("[data-cf-abrir]").click(); await p.waitForTimeout(250);
    const pop = await p.evaluate(() => { const r = document.querySelector(".cf-pop").getBoundingClientRect(); return { l: r.left, t: r.top, r: innerWidth - r.right, b: innerHeight - r.bottom }; });
    ok(`painel do cronômetro ${w}×${h} ${tema}: inteiro na tela`, Object.values(pop).every((v) => v >= 0), JSON.stringify(pop));
    await p.locator(".cf-pop [data-cf-toggle]").click(); await p.locator("[data-cf-fechar]").click(); await p.waitForTimeout(250);
    const ativo = await p.evaluate(() => document.querySelector("#crono-fab").classList.contains("ativo"));
    ok(`cronômetro ${w}×${h} ${tema}: rodando`, ativo);
    await percorrer("cronometro", tema);
    await p.locator("[data-cf-abrir]").click(); await p.locator(".cf-pop [data-cf-zerar]").click(); await p.waitForTimeout(200);
    await p.evaluate(() => document.querySelector(".cf-pop:not([hidden]) [data-cf-fechar]")?.click());
  }
  ok(`${w}×${h}: sem erros de página`, !errs.length, errs[0] || "");
  await cx.close();
}
const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - f} OK, ${f} FALHA`); process.exit(f ? 1 : 0);

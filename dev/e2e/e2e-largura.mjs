// Ponta a ponta: todas as telas têm a mesma largura e o mesmo alinhamento.
// 1) As 22 rotas (e «Ajustar a proposta») começam no mesmo ponto e têm a mesma largura, com ou sem
//    barra de rolagem, com o menu recolhido ou fixo; nenhuma rola para o lado, nem em tela estreita.
// 2) Mentor: duas colunas quando há espaço, uma quando não há; o texto longo não passa de 72ch.
// 3) Menu fixo mais alto que a janela: rola o menu, não a página, e ele fica onde estava ao navegar.
// 4) Telas preenchidas (materiais, lei seca, flashcards, questões…) com textos extensos e endereços
//    sem espaço: nada cortado nem rolando para o lado, nem por dentro do modo foco.
// 5) «Ajustar a proposta»: a barra fixa encosta na borda e é opaca; o último item, o foco do teclado e
//    o menu ⋯ ficam acima dela (computador e celular, claro e escuro).
import { chromium } from "playwright-core"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popularMentor } from "./popular-mentor.mjs";
import { popularCheio, ESTADOS, medirCorte } from "./popular-cheio.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const ROTAS = "hoje planejamento diagnostico mentor mentor:ajustar edital documentos leiseca jurisprudencia resumos mapas gravacoes pratica pratica-ce correcao simulados revisoes flashcards revtopico erros config ajuda comecar".split(" ");
// O headless esconde a barra de rolagem; aqui ela precisa ocupar espaço, como no app.
const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "largura-")), { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, ignoreDefaultArgs: ["--hide-scrollbars"], serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
await ctx.clock.install({ time: new Date("2026-12-09T10:00:00") });
const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
await p.goto(APP + "/"); await p.waitForTimeout(2500); await popularMentor(p, {});
const ir = async (rota) => { const [r, v] = rota.split(":"); await p.evaluate(([r, v]) => window.app.navigate(r, v ? { vista: v } : {}), [r, v]); await p.waitForTimeout(250); };

for (const [w, fixo] of [[1366, false], [1536, false], [1920, false], [2560, false], [1366, true], [1920, true], [1200, false], [1024, false], [768, false], [390, false], [360, false], [320, false]]) {
  await p.setViewportSize({ width: w, height: 860 });
  await p.evaluate((f) => window.app.store.setConfig({ navFixa: f }), fixo);
  const med = [];
  for (const rota of ROTAS) {
    await ir(rota);
    med.push({ rota, ...(await p.evaluate(() => {
      const c = document.querySelector(".content"), s = getComputedStyle(c), e = c.getBoundingClientRect().left + parseFloat(s.paddingLeft);
      return { caixa: `${Math.round(e)}+${Math.round(c.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight))}`, rola: c.scrollHeight > c.clientHeight,
        lateral: Math.max(c.scrollWidth - c.clientWidth, document.documentElement.scrollWidth - innerWidth), pagina: document.documentElement.scrollHeight - innerHeight };
    })) });
  }
  const tag = `${w}${fixo ? " com menu fixo" : ""}`;
  const caixas = [...new Set(med.map((m) => m.caixa))];
  ok(`${tag}: ${ROTAS.length} telas com o mesmo início e a mesma largura`, caixas.length === 1, caixas.length === 1 ? caixas[0] : JSON.stringify(med.map((m) => [m.rota, m.caixa])));
  const ruins = med.filter((m) => m.lateral > 0 || m.pagina > 0);
  ok(`${tag}: nenhuma tela rola para o lado nem faz a página rolar`, !ruins.length, JSON.stringify(ruins));
  if (w === 1920 && !fixo) ok("1920: a medição inclui telas com e sem barra de rolagem", med.some((m) => m.rola) && med.some((m) => !m.rola));
}

// 2) Mentor
for (const [w, duas] of [[1366, true], [1920, true], [1024, false], [390, false]]) {
  await p.setViewportSize({ width: w, height: 860 });
  // Textos longos na proposta e na análise: o limite de leitura tem de valer.
  await p.evaluate(() => { const st = window.app.store, pl = structuredClone(st.get().config.mentorPlano), l = "Texto sintético longo para medir a linha de leitura na tela do Mentor. ".repeat(8); pl.analise = l; pl.atencao = [l]; if (pl.prioridades?.[0]) pl.prioridades[0].motivo = l; st.setConfig({ navFixa: false, mentorPlano: pl }); });
  await ir("hoje"); await ir("mentor");
  await p.evaluate(() => document.querySelectorAll(".mt-leve").forEach((d) => { d.open = true; }));
  const m = await p.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect(), a = r(".mt-estado"), b = r(".mt-principal"), c = r(".mentor-layout");
    const regua = document.createElement("span"); regua.style.cssText = "display:block;width:73ch"; document.querySelector(".mt-leve-corpo").append(regua); const max = regua.getBoundingClientRect().width; regua.remove();
    return { lado: b.left >= a.right, embaixo: b.top >= a.bottom - 1, cheia: Math.abs(b.right - c.right) < 2, max, textos: [...document.querySelectorAll(".mt-pri span, .mt-leve-corpo, .mt-cont")].map((e) => Math.round(e.getBoundingClientRect().width)) };
  });
  ok(`Mentor ${w}: ${duas ? "duas colunas até a borda" : "uma coluna, na ordem"}`, (duas ? m.lado : m.embaixo) && m.cheia, JSON.stringify(m));
  ok(`Mentor ${w}: texto longo no limite de leitura`, m.textos.length >= 3 && m.textos.every((t) => t <= m.max), JSON.stringify(m.textos));
  await ir("mentor:ajustar");
  const g = await p.evaluate(() => [...document.querySelectorAll(".mt-grps-c")].map((e) => Math.round(e.getBoundingClientRect().left)));
  ok(`Ajustar ${w}: grupos em ${duas ? "duas colunas" : "uma coluna"}`, g.length === 2 && (g[1] > g[0]) === duas, JSON.stringify(g));
}

// 3) Menu fixo mais alto que a janela
await p.setViewportSize({ width: 1366, height: 620 });
await p.evaluate(() => window.app.store.setConfig({ navFixa: true }));
await ir("erros");
const nav = await p.evaluate(() => { const n = document.querySelector(".sidebar .nav"); n.scrollTop = 1e4; return { top: n.scrollTop, alto: n.scrollHeight - n.clientHeight, pagina: document.documentElement.scrollHeight - innerHeight }; });
ok("menu alto: rola por dentro, a página não", nav.alto > 0 && nav.top > 0 && nav.pagina <= 0, JSON.stringify(nav));
await p.click('.sidebar .nav-item[data-rota="flashcards"]'); await p.waitForTimeout(400);
const dep = await p.evaluate(() => { const n = document.querySelector(".sidebar .nav"), a = n.querySelector(".nav-item.ativo"), q = a.getBoundingClientRect(), r = n.getBoundingClientRect(); return { top: n.scrollTop, rota: a.dataset.rota, visivel: q.top >= r.top - 1 && q.bottom <= r.bottom + 1 }; });
ok("menu alto: fica onde estava ao navegar, com o item ativo à vista", dep.rota === "flashcards" && dep.visivel && Math.abs(dep.top - nav.top) < 2, JSON.stringify(dep));
ok("sem erros de página", !erros.length, erros.join(" | "));
await ctx.close();

// 4 e 5) um contexto por tamanho (celular com toque)
for (const [w, h, movel] of [[1920, 1080, false], [1366, 860, false], [1366, 620, false], [768, 1000, false], [390, 844, true], [320, 640, true]]) {
  const cx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "largura-")), { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, ignoreDefaultArgs: ["--hide-scrollbars"], serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await cx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  await cx.clock.install({ time: new Date("2026-12-09T10:00:00") });
  const q = cx.pages()[0]; q.setDefaultTimeout(8000); const errs = []; q.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
  await q.goto(APP + "/"); await q.waitForTimeout(2500); await popularMentor(q, {}); await popularCheio(q);
  await q.evaluate(() => window.app.store.setConfig({ navFixa: false, iaProvider: "gemini", iaKey: "chave-falsa-sintetica" }));
  for (const tema of ["claro", "escuro"]) {
    const tag = `Ajustar ${w}×${h} ${tema}`;
    await q.evaluate((t) => { window.app.store.setConfig({ tema: t }); window.app.navigate("hoje"); window.app.navigate("mentor", { vista: "ajustar" }); }, tema); await q.waitForTimeout(400);
    const barra = () => q.evaluate(() => {
      const b = document.querySelector(".mt-barra"), r = b.getBoundingClientRect(), nav = document.querySelector(".mobile-bottombar"), n = nav && getComputedStyle(nav).display !== "none" ? nav.getBoundingClientRect().top : innerHeight;
      const m = document.createElement("canvas").getContext("2d", { willReadFrequently: true }); m.fillStyle = getComputedStyle(b).backgroundColor; m.fillRect(0, 0, 1, 1);
      // Da barra até a borda (ou até a navegação), em toda a largura, só há a própria barra.
      const por = new Set(); for (let y = r.top + 2; y < n - 1; y += 4) for (let x = r.left + 2; x < r.right - 1; x += 24) { const e = document.elementFromPoint(x, y); if (e && !e.closest(".mt-barra, #toasts")) por.add(String(e.className).slice(0, 30) || e.tagName); }
      const ult = [...document.querySelectorAll(".mt-grps-c")].map((c) => c.querySelector(".mt-it:last-child:is(.mt-grp:last-child *)").getBoundingClientRect());
      const bot = [...b.querySelectorAll("button")].map((x) => x.getBoundingClientRect().bottom);
      return { topo: r.top, fresta: Math.round(n - r.bottom), opaca: m.getImageData(0, 0, 1, 1).data[3] === 255, por: [...por], botoes: bot.every((x) => x <= n), ultimos: ult.map((u) => Math.round(r.top - u.bottom)) };
    });
    const meio = await barra();
    ok(`${tag}: barra opaca até a borda, sem conteúdo por baixo, botões à vista`, meio.opaca && meio.fresta <= 0 && !meio.por.length && meio.botoes, JSON.stringify(meio));
    await q.evaluate(() => { const c = document.querySelector(".content"); c.scrollTop = c.scrollHeight; }); await q.waitForTimeout(150);
    const fim = await barra();
    ok(`${tag}: no fim, o último item de cada coluna fica inteiro acima da barra`, fim.ultimos.length === 2 && fim.ultimos.every((d) => d >= 0), JSON.stringify(fim.ultimos));
    await q.evaluate(() => { document.querySelector(".content").scrollTop = 0; document.querySelector(".mt-volta").focus(); });
    const n = await q.locator(".mt-it-m").count(); let coberto = 0, vistos = 0;
    for (let i = 0; i < n; i++) { await q.keyboard.press("Tab"); const d = await q.evaluate(() => { const e = document.activeElement; return e.matches(".mt-it-m") ? document.querySelector(".mt-barra").getBoundingClientRect().top - e.getBoundingClientRect().bottom : null; }); if (d !== null) { vistos++; if (d < 0) coberto++; } }
    ok(`${tag}: pelo teclado, nenhum ⋯ focado fica atrás da barra`, vistos === n && !coberto, `${vistos} de ${n}, ${coberto} coberto(s)`);
    for (const [rot, sel] of [["do último item", ".mt-grps-c:last-child .mt-grp:last-child .mt-it:last-child .mt-it-m"], ["do último da primeira coluna", ".mt-grps-c:first-child .mt-grp:last-child .mt-it:last-child .mt-it-m"]]) {
      await q.locator(sel).click(); await q.waitForTimeout(250);
      const mn = await q.evaluate(() => { const m = document.querySelector(".mt-menu").getBoundingClientRect(), b = document.querySelector(".mt-barra").getBoundingClientRect(), c = document.querySelector(".content").getBoundingClientRect(); return { folga: Math.round(b.top - m.bottom), topo: Math.round(m.top - c.top) }; });
      ok(`${tag}: menu ⋯ ${rot} abre inteiro acima da barra`, mn.folga >= 0 && mn.topo >= 0, JSON.stringify(mn));
      await q.keyboard.press("Escape"); await q.waitForTimeout(150);
    }
  }
  if (h !== 620) for (const [nome, rota, preparar] of ESTADOS) {
    await q.evaluate((r) => window.app.navigate(r), rota); await q.waitForTimeout(300);
    let falhou = ""; if (preparar) await preparar(q).catch((e) => { falhou = String(e.message).split("\n")[0]; });
    const m = await q.evaluate(medirCorte);
    ok(`${nome} preenchido ${w}: nada cortado nem rolando para o lado`, !falhou && m.lateral <= 0 && !m.cortado.length, falhou || JSON.stringify(m));
    await q.evaluate(() => document.querySelector('[data-action="sair-foco"]')?.click()); await q.waitForTimeout(120);
  }
  ok(`${w}×${h}: sem erros de página com as telas preenchidas`, !errs.length, errs[0] || "");
  await cx.close();
}
const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - f} OK, ${f} FALHA`); process.exit(f ? 1 : 0);

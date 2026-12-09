// Ponta a ponta: todas as telas têm a mesma largura e o mesmo alinhamento.
// 1) As 22 rotas (e «Ajustar a proposta») começam no mesmo ponto e têm a mesma largura, com ou sem
//    barra de rolagem, com o menu recolhido ou fixo; nenhuma rola para o lado, nem em tela estreita.
// 2) Mentor: duas colunas quando há espaço, uma quando não há; o texto longo não passa de 72ch.
// 3) Menu fixo mais alto que a janela: rola o menu, não a página, e ele fica onde estava ao navegar.
import { chromium } from "playwright-core"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popularMentor } from "./popular-mentor.mjs";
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
const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - f} OK, ${f} FALHA`); process.exit(f ? 1 : 0);

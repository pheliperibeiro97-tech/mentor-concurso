// Ponta a ponta: TAREFAS SEM DIA no cartão «Sua semana» (Acompanhamento). node e2e-tarefas-semdia.mjs <saida>
// Estado sintético (popular), sem IA. As pendentes sem dia aparecem à parte, com link para a
// Lista de avulsas; não entram em planejadas/previstas nem viram atraso.
import { chromium } from "playwright-core"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

for (const [w, h] of [[1366, 800], [390, 844], [360, 740], [320, 640]]) {
  const movel = w < 600;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "sd-")), { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  // 3 avulsas pendentes a mais (sem dia) e 1 concluída hoje: só as pendentes contam aqui.
  const info = await p.evaluate(() => {
    const s = window.app.store; const st = s.get();
    const antes = s.resumoSemana().tarefas;
    const semDiaAntes = st.missoes.filter((m) => !m.data && !m.concluida).length;
    for (const t of ["Ler súmulas do STF (sintético)", "Refazer erros de Contratos (sintético)", "Mapa de Prescrição (sintético)"]) s.addMissao ? s.addMissao({ titulo: t }) : st.missoes.push({ id: "sd" + Math.random(), titulo: t, data: null, concluida: false });
    s.setConfig({ e2eSemDia: Date.now() });
    const depois = s.resumoSemana().tarefas;
    return { antes, depois, semDiaAntes, semDia: window.app.store.get().missoes.filter((m) => !m.data && !m.concluida).length };
  });
  const sufixo = `${w}`;
  ok(`${sufixo}: semDia conta as pendentes sem dia`, info.depois.semDia === info.semDia && info.semDia >= 3, `${info.depois.semDia} de ${info.semDia}`);
  ok(`${sufixo}: não entram em planejadas, previstas nem atrasadas`, info.depois.planejadas === info.antes.planejadas && info.depois.previstasAteHoje === info.antes.previstasAteHoje && info.depois.atrasadas === info.antes.atrasadas, JSON.stringify({ p: [info.antes.planejadas, info.depois.planejadas], a: [info.antes.atrasadas, info.depois.atrasadas] }));
  await p.evaluate(() => window.app.navigate("diagnostico")); await p.waitForTimeout(900);
  const linha = await p.evaluate(() => { const l = [...document.querySelectorAll(".acp-semana-linha")].find((x) => x.querySelector("dt").textContent === "Tarefas"); return l ? { txt: l.innerText.replace(/\s+/g, " "), alerta: l.classList.contains("is-alerta"), link: !!l.querySelector('[data-action="ver-avulsas"]') } : null; });
  ok(`${sufixo}: a linha Tarefas mostra as sem dia à parte, com link`, linha && new RegExp(`${info.semDia} pendentes sem dia \\(fora da contagem\\)`).test(linha.txt) && linha.link, linha ? linha.txt : "sem linha");
  const geo = await p.evaluate(() => {
    const t = document.querySelector(".acp-semdia-txt"), b = document.querySelector('[data-action="ver-avulsas"]'), s = document.querySelector(".acp-semdia-sep");
    const rt = t.getClientRects(), rb = b.getBoundingClientRect();
    const ultT = rt[rt.length - 1];
    return { sepVisivel: !!s && getComputedStyle(s).display !== "none", mesmaLinha: Math.abs(ultT.top - rb.top) < 6, linkAbaixo: rb.top >= ultT.bottom - 1, linkAlt: Math.round(rb.height) };
  });
  ok(`${sufixo}: ${w <= 600 ? "link numa linha própria, sem «·» solto" : "texto · link na mesma linha"}`,
    w <= 600 ? !geo.sepVisivel && geo.linkAbaixo : geo.sepVisivel && geo.mesmaLinha, JSON.stringify(geo));
  const larg = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(`${sufixo}: sem rolagem horizontal`, larg <= 0, String(larg));
  const card = p.locator(".acp-semana-card");
  await card.scrollIntoViewIfNeeded();
  await card.screenshot({ path: path.join(OUT, `semana-${sufixo}.png`) });
  await p.click('[data-action="ver-avulsas"]'); await p.waitForTimeout(800);
  const plan = await p.evaluate(() => ({ rota: window.app.rotaAtual, lista: document.querySelector('[data-action="ver-soltas"]')?.getAttribute("aria-pressed") }));
  ok(`${sufixo}: o link abre o Planejamento já na Lista (avulsas)`, plan.rota === "planejamento" && plan.lista === "true", JSON.stringify(plan));
  ok(`${sufixo}: sem erros de página`, !erros.length, erros.join(" | "));
  await ctx.close();
}
const falhas = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - falhas} OK, ${falhas} FALHA`);
fs.writeFileSync(path.join(OUT, "e2e-tarefas-semdia.txt"), res.join("\n"));
process.exit(falhas ? 1 : 0);

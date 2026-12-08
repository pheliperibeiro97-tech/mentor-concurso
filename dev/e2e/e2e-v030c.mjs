// Ponta a ponta v0.30c: ordem dentro do dia + «Próximas revisões» plano com o «i» acessível.
// node e2e-v030c.mjs <saida>
// 1. Tarefas com dia: ordem manual dentro do dia por arrastar (computador), Alt+↑/↓ (teclado)
//    e «Subir/Descer no dia» no menu «⋯» (toque). Mudar de dia continua separado (vai para o fim).
// 2. Avulsas: no computador, sem setas (só arrastar), como decidido.
// 3. «Próximas revisões» sem cartão; «i» colado ao título, focável, com rótulo, abre no foco e
//    no clique, fecha com Esc.
import { chromium } from "playwright-core"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

async function sessao({ w = 1366, h = 900 } = {}) {
  const movel = w <= 560;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "v30c-")), { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  // Um dia de estudo desta semana, sem folga, com 3 tarefas novas A, B, C (nessa ordem).
  const dia = await p.evaluate(() => {
    const s = window.app.store;
    s.setConfig({ diasFolga: [] });
    const semana = s.semanaAtual();
    const d = semana[semana.length - 2];
    s.get().missoes.filter((m) => m.data === d).forEach((m) => s.setMissaoData(m.id, null));
    for (const t of ["Tarefa A", "Tarefa B", "Tarefa C"]) s.addMissao({ titulo: t, data: d, categoria: "Prática" });
    return d;
  });
  await p.evaluate(() => window.app.navigate("planejamento")); await p.waitForTimeout(900);
  return { ctx, p, erros, dia };
}
const ordemDia = (p, d) => p.evaluate((dd) => window.app.store.tarefasDoDia(dd).filter((x) => x.tipo === "missao").map((x) => x.titulo), d);
const linhaDia = (p, d) => p.locator(`.semana-lista .dia-linha[data-dia-data="${d}"]`);

{
  const { ctx, p, erros, dia } = await sessao();
  ok("Ordem inicial A, B, C", JSON.stringify(await ordemDia(p, dia)) === JSON.stringify(["Tarefa A", "Tarefa B", "Tarefa C"]));
  const linha = linhaDia(p, dia);
  ok("Computador: nenhum controle de ordem visível na linha (sem poluir)", (await linha.locator('[data-action="dia-ordem"]:visible').count()) === 0);
  // Teclado: Alt+↑ em B.
  const cbB = linha.locator(".dia-item", { hasText: "Tarefa B" }).locator(".missao-check");
  ok("O checkbox anuncia o atalho (aria-keyshortcuts)", (await cbB.getAttribute("aria-keyshortcuts")) === "Alt+ArrowUp Alt+ArrowDown");
  await cbB.focus(); await p.keyboard.press("Alt+ArrowUp"); await p.waitForTimeout(500);
  ok("Teclado: Alt+↑ sobe B para o topo do dia", JSON.stringify(await ordemDia(p, dia)) === JSON.stringify(["Tarefa B", "Tarefa A", "Tarefa C"]));
  ok("O foco continua na tarefa movida", await p.evaluate(() => document.activeElement?.closest(".dia-item")?.textContent.includes("Tarefa B")));
  const t1 = await p.locator(".toast").last().innerText().catch(() => "");
  ok("Anúncio da nova posição", /posição 1 de 3 entre as tarefas agendadas/.test(t1), t1);
  await p.keyboard.press("Alt+ArrowUp"); await p.waitForTimeout(400);
  ok("Alt+↑ no topo não muda nada", JSON.stringify(await ordemDia(p, dia)) === JSON.stringify(["Tarefa B", "Tarefa A", "Tarefa C"]));
  await p.keyboard.press("Alt+ArrowDown"); await p.waitForTimeout(400);
  ok("Alt+↓ desce B de volta", JSON.stringify(await ordemDia(p, dia)) === JSON.stringify(["Tarefa A", "Tarefa B", "Tarefa C"]));
  // Arrastar dentro do dia: C sobre A → C antes de A.
  await linhaDia(p, dia).locator(".dia-item", { hasText: "Tarefa C" }).dragTo(linhaDia(p, dia).locator(".dia-item", { hasText: "Tarefa A" }));
  await p.waitForTimeout(600);
  ok("Arrastar dentro do dia: C solta sobre A e fica antes dela", JSON.stringify(await ordemDia(p, dia)) === JSON.stringify(["Tarefa C", "Tarefa A", "Tarefa B"]), JSON.stringify(await ordemDia(p, dia)));
  // Mudar de dia continua separado: A para o dia anterior, entra no fim.
  const outro = await p.evaluate((d) => { const s = window.app.store.semanaAtual(); return s[s.indexOf(d) - 1]; }, dia);
  const antesOutro = await ordemDia(p, outro);
  await linhaDia(p, dia).locator(".dia-item", { hasText: "Tarefa A" }).dragTo(linhaDia(p, outro).locator(".dia-rotulo"));
  await p.waitForTimeout(600);
  const depoisOutro = await ordemDia(p, outro);
  ok("Arrastar para outro dia muda o dia e põe a tarefa no fim", depoisOutro.length === antesOutro.length + 1 && depoisOutro.at(-1) === "Tarefa A" && !(await ordemDia(p, dia)).includes("Tarefa A"), JSON.stringify(depoisOutro));
  // Avulsas: sem setas no computador.
  await p.evaluate(() => window.app.store.addMissao({ titulo: "Avulsa 1" })); await p.evaluate(() => window.app.store.addMissao({ titulo: "Avulsa 2" }));
  await p.evaluate(() => document.querySelector('[data-action="ver-soltas"]')?.click()); await p.waitForTimeout(600);
  ok("Avulsas no computador: setas ↑ ↓ ocultas (só arrastar)", (await p.locator('[data-action="miss-sobe"]').count()) > 0 && (await p.locator('[data-action="miss-sobe"]:visible').count()) === 0);
  await p.evaluate(() => document.querySelector('[data-action="ver-semana"]')?.click()); await p.waitForTimeout(600);

  // «Próximas revisões».
  const sec = p.locator(".plan-revisoes");
  const estilo = await sec.evaluate((e) => { const c = getComputedStyle(e); return { bg: c.backgroundColor, sombra: c.boxShadow, card: e.classList.contains("card") }; });
  ok("«Próximas revisões» sem cartão (fundo transparente, sem sombra)", !estilo.card && /rgba\(0, 0, 0, 0\)|transparent/.test(estilo.bg) && estilo.sombra === "none", JSON.stringify(estilo));
  const info = sec.locator(".plan-rev-h .info-dica");
  const dist = await p.evaluate(() => { const h = document.querySelector(".plan-rev-h h2").getBoundingClientRect(); const i = document.querySelector(".plan-rev-h .info-dica").getBoundingClientRect(); return Math.round(i.left - h.right); });
  ok("O «i» fica colado ao título (até 50px, contando a contagem)", dist >= 0 && dist <= 50, `${dist}px`);
  ok("O «i» é um botão com rótulo para leitor de tela", (await info.evaluate((e) => e.tagName)) === "BUTTON" && /^Sobre Próximas revisões: /.test(await info.getAttribute("aria-label")));
  await info.focus(); await p.keyboard.press("Shift+Tab"); await p.keyboard.press("Tab"); await p.waitForTimeout(300);
  const tipFoco = await p.evaluate(() => { const t = document.querySelector(".tip-portal"); return t && t.classList.contains("tip-on") ? t.textContent : ""; });
  const anel = await info.evaluate((e) => getComputedStyle(e).boxShadow);
  ok("Foco pelo teclado: anel visível e a dica abre", /Flashcards, tópicos e resumos/.test(tipFoco) && anel !== "none", `${tipFoco} | ${anel}`);
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  ok("Esc fecha a dica", await p.evaluate(() => !document.querySelector(".tip-portal")?.classList.contains("tip-on")));
  await p.mouse.click(5, 5); await info.click(); await p.waitForTimeout(250);
  ok("Clique no «i» abre a dica (não fecha)", await p.evaluate(() => document.querySelector(".tip-portal")?.classList.contains("tip-on")));
  await sec.screenshot({ path: path.join(OUT, "v030c-revisoes-1366.png") });
  await p.locator(".semana-lista").screenshot({ path: path.join(OUT, "v030c-semana-1366.png") });
  ok("1366: sem erro de página", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

{
  const { ctx, p, erros, dia } = await sessao({ w: 390, h: 844 });
  const linha = linhaDia(p, dia);
  ok("Toque: sem setas soltas na linha (ficam no menu «⋯»)", (await linha.locator('.dia-item > [data-action="dia-ordem"]').count()) === 0);
  const itB = linha.locator(".dia-item", { hasText: "Tarefa B" });
  await itB.locator(".dia-mais-btn").click(); await p.waitForTimeout(300);
  const menu = itB.locator(".dia-mais-menu");
  ok("Toque: o menu «⋯» tem «Subir no dia» e «Descer no dia»", (await menu.locator('[data-action="dia-ordem"]').count()) === 2 && /Subir no dia/.test(await menu.innerText()) && /Descer no dia/.test(await menu.innerText()));
  const temRot = await p.evaluate((d) => window.app.store.tarefasDoDia(d).some((x) => x.tipo !== "missao"), dia);
  const nota = await menu.locator(".dia-mais-nota").innerText();
  ok("Toque: o menu explica que a ordem é entre agendadas (e a rotina fica no topo, quando há)", temRot && /entre as tarefas agendadas/.test(nota) && /rotina fica fixa no topo/.test(nota), `${temRot ? "com" : "sem"} rotina: ${nota}`);
  await p.screenshot({ path: path.join(OUT, "v030c-menu-390.png") });
  await menu.locator('[data-action="dia-ordem"][data-delta="1"]').click(); await p.waitForTimeout(500);
  ok("Toque: «Descer no dia» leva B para depois de C", JSON.stringify(await ordemDia(p, dia)) === JSON.stringify(["Tarefa A", "Tarefa C", "Tarefa B"]));
  ok("A rotina continua no topo do dia depois de reordenar", await linhaDia(p, dia).locator(".dia-item").first().evaluate((e) => !e.querySelector('.missao-check[data-tipo="missao"]')));
  const itA = linhaDia(p, dia).locator(".dia-item", { hasText: "Tarefa A" });
  await itA.locator(".dia-mais-btn").click(); await p.waitForTimeout(300);
  ok("Toque: na primeira agendada, «Subir no dia» não aparece (só «Descer»)", (await itA.locator('.dia-mais-menu [data-action="dia-ordem"][data-delta="-1"]').count()) === 0 && (await itA.locator('.dia-mais-menu [data-action="dia-ordem"][data-delta="1"]').count()) === 1);
  await itA.locator(".dia-mais-btn").click(); await p.waitForTimeout(200);
  const itUlt = linhaDia(p, dia).locator(".dia-item", { hasText: "Tarefa B" });
  await itUlt.locator(".dia-mais-btn").click(); await p.waitForTimeout(300);
  ok("Toque: na última agendada, «Descer no dia» não aparece (só «Subir»)", (await itUlt.locator('.dia-mais-menu [data-action="dia-ordem"][data-delta="1"]').count()) === 0 && (await itUlt.locator('.dia-mais-menu [data-action="dia-ordem"][data-delta="-1"]').count()) === 1);
  ok("Nenhuma ação de ordem desativada no menu", (await linhaDia(p, dia).locator('[data-action="dia-ordem"][disabled]').count()) === 0);
  const lado = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  ok("390: sem vazamento lateral", !lado);
  await p.locator(".plan-revisoes").scrollIntoViewIfNeeded(); await p.locator(".plan-revisoes").screenshot({ path: path.join(OUT, "v030c-revisoes-390.png") });
  ok("390: sem erro de página", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// Menu «⋯» perto da barra de navegação do celular: abre para cima e fica inteiro à vista.
for (const [w, h] of [[390, 844], [360, 740]]) {
  const { ctx, p, erros, dia } = await sessao({ w, h });
  const ult = linhaDia(p, dia).locator(".dia-item", { hasText: "Tarefa C" });
  const geo = async () => p.evaluate(() => {
    const d = [...document.querySelectorAll("details.dia-mais")].find((x) => x.open);
    const m = d.querySelector(".dia-mais-menu").getBoundingClientRect();
    const c = document.getElementById("content").getBoundingClientRect();
    const b = document.querySelector(".mobile-bottombar").getBoundingClientRect();
    return { cima: d.classList.contains("abre-cima"), topo: Math.round(m.top), fundo: Math.round(m.bottom), limCima: Math.round(c.top), limBaixo: Math.round(b.top) };
  });
  // Última tarefa encostada na barra de baixo.
  await ult.evaluate((el) => { const c = document.getElementById("content"); const b = document.querySelector(".mobile-bottombar").getBoundingClientRect(); c.scrollTop += el.getBoundingClientRect().bottom - b.top + 4; });
  await p.waitForTimeout(300);
  await ult.locator(".dia-mais-btn").click(); await p.waitForTimeout(400);
  const g1 = await geo();
  ok(`${w}: menu da última tarefa junto à barra abre para cima`, g1.cima, JSON.stringify(g1));
  ok(`${w}: inteiro à vista, sem passar sob a barra de baixo nem sob o topo`, g1.topo >= g1.limCima && g1.fundo <= g1.limBaixo, JSON.stringify(g1));
  await p.screenshot({ path: path.join(OUT, `v030c-menu-cima-${w}.png`) });
  await ult.locator(".dia-mais-btn").click(); await p.waitForTimeout(200);
  // Com espaço abaixo, continua abrindo para baixo.
  const prim = linhaDia(p, dia).locator(".dia-item", { hasText: "Tarefa A" });
  await prim.evaluate((el) => { const c = document.getElementById("content"); c.scrollTop += el.getBoundingClientRect().top - c.getBoundingClientRect().top - 20; });
  await p.waitForTimeout(300);
  await prim.locator(".dia-mais-btn").click(); await p.waitForTimeout(400);
  const g2 = await geo();
  ok(`${w}: com espaço abaixo, abre para baixo e cabe`, !g2.cima && g2.fundo <= g2.limBaixo, JSON.stringify(g2));
  await prim.locator(".dia-mais-btn").click(); await p.waitForTimeout(200);
  // Caso que o ajudante antigo errava: o menu caberia até o fim da JANELA, mas passaria sob a barra.
  const meio = linhaDia(p, dia).locator(".dia-item", { hasText: "Tarefa B" });
  await meio.evaluate((el) => { const c = document.getElementById("content"); c.scrollTop += el.getBoundingClientRect().top - c.getBoundingClientRect().top - 20; });
  await p.waitForTimeout(300); await meio.locator(".dia-mais-btn").click(); await p.waitForTimeout(400);
  const gm = await geo(); const altMenu = gm.fundo - gm.topo;
  await meio.locator(".dia-mais-btn").click(); await p.waitForTimeout(200);
  await meio.locator(".dia-mais-btn").evaluate((el, alt) => { const c = document.getElementById("content"); const b = document.querySelector(".mobile-bottombar").getBoundingClientRect(); c.scrollTop += el.getBoundingClientRect().bottom - (b.top - alt + 20); }, altMenu);
  await p.waitForTimeout(300);
  await meio.locator(".dia-mais-btn").click(); await p.waitForTimeout(400);
  const g3 = await geo();
  ok(`${w}: menu que só a barra de baixo cobriria também abre para cima`, g3.cima && g3.topo + altMenu + 4 < h - 8 && g3.fundo <= g3.limBaixo && g3.topo >= g3.limCima, JSON.stringify(g3));
  ok(`${w}: sem erro de página`, erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// O ajuste em main.js vale para TODOS os menus suspensos ancorados ao botão. No celular, além do «⋯»
// da tarefa, só o «⋯» do foco (Hoje) e o seletor de perfil ficam ancorados; os de Materiais, Resumos
// e Lei Seca viram folha fixa (styles.css, bloco 35) e não passam pelo ajudante.
const geoMenu = (p, sel) => p.evaluate((ss) => {
  const d = [...document.querySelectorAll(ss)].find((x) => x.open);
  const pop = [...d.children].find((c) => c.tagName !== "SUMMARY");
  const m = pop.getBoundingClientRect(), c = document.getElementById("content").getBoundingClientRect();
  const barra = document.querySelector(".mobile-bottombar"); const bv = barra && getComputedStyle(barra).display !== "none";
  return { cima: d.classList.contains("abre-cima"), pos: getComputedStyle(pop).position, topo: Math.round(m.top), fundo: Math.round(m.bottom), limCima: Math.round(c.top), limBaixo: Math.round(bv ? barra.getBoundingClientRect().top : innerHeight) };
}, sel);
// (a) Celular com tela baixa (ex.: teclado aberto ou aparelho deitado): «⋯» do foco em Hoje. O menu
// caberia até o fim da janela, mas passaria sob a barra fixa.
for (const [w, h] of [[390, 400], [360, 380]]) {
  const { ctx, p, erros } = await sessao({ w, h });
  await p.evaluate(() => window.app.navigate("hoje")); await p.waitForTimeout(900);
  await p.evaluate(() => { document.getElementById("content").scrollTop = 0; }); await p.waitForTimeout(200);
  await p.locator(".foco-mais-btn").click(); await p.waitForTimeout(450);
  const g = await geoMenu(p, "details.foco-mais");
  ok(`Hoje ${w}×${h}: «⋯» do foco não passa sob a barra fixa de baixo nem sob a faixa do topo`, g.pos === "absolute" && g.fundo <= g.limBaixo && g.topo >= g.limCima, JSON.stringify(g));
  // Sem espaço inteiro em nenhum lado: rolagem própria, e todas as opções continuam alcançáveis.
  const ultima = p.locator("details.foco-mais .foco-mais-menu .lnk").last();
  await ultima.scrollIntoViewIfNeeded();
  const vis = await ultima.evaluate((el) => { const r = el.getBoundingClientRect(), m = el.closest(".foco-mais-menu").getBoundingClientRect(); return r.bottom <= m.bottom + 1 && r.top >= m.top - 1; });
  ok(`Hoje ${w}×${h}: a última opção do menu é alcançável (rolagem própria se não couber)`, vis);
  await p.screenshot({ path: path.join(OUT, `v030c-hoje-foco-menu-${w}x${h}.png`) });
  ok(`Hoje ${w}×${h}: sem erro de página`, erros.length === 0, erros.join(" | "));
  await ctx.close();
}
// (b) Computador (sem barra fixa): o «⋯» de um material continua usando o fim da janela como limite.
{
  const { ctx, p, erros } = await sessao({ w: 1366, h: 768 });
  await p.evaluate(() => { const s = window.app.store; const tp = s.get().topicos[0]; for (let i = 1; i <= 8; i++) s.addDocumento({ titulo: `Apostila ${i}`, texto: "Texto do material ".repeat(30), topicoId: tp.id, topicoIds: [tp.id], origem: "importado" }); });
  await p.evaluate(() => window.app.navigate("documentos")); await p.waitForTimeout(900);
  const m = p.locator("details.doc-mais:not(.doc-gerar-menu):visible").nth(3);
  await m.locator("summary").evaluate((el) => { const c = document.getElementById("content"); c.scrollTop += el.getBoundingClientRect().top - c.getBoundingClientRect().top - 40; });
  await p.waitForTimeout(250); await m.locator("summary").click(); await p.waitForTimeout(500);
  const g0 = await geoMenu(p, "details.doc-mais");
  ok("Computador: «⋯» de material com espaço abre para baixo", g0.pos === "absolute" && !g0.cima && g0.fundo <= g0.limBaixo, JSON.stringify(g0));
  await m.locator("summary").click(); await p.waitForTimeout(200);
  await m.locator("summary").evaluate((el) => { const c = document.getElementById("content"); c.scrollTop += el.getBoundingClientRect().bottom - (innerHeight - 30); });
  await p.waitForTimeout(250); await m.locator("summary").click(); await p.waitForTimeout(500);
  const g1 = await geoMenu(p, "details.doc-mais");
  ok("Computador: «⋯» de material junto ao fim da janela abre para cima, inteiro", g1.cima && g1.fundo <= g1.limBaixo && g1.topo >= 0, JSON.stringify(g1));
  await p.screenshot({ path: path.join(OUT, "v030c-materiais-menu-1366.png") });
  ok("Computador (Materiais): sem erro de página", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

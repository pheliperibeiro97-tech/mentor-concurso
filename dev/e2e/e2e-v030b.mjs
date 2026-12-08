// Ponta a ponta v0.30b: tela «Ajustar o plano» (melhoria 4). node e2e-v030b.mjs <saida>
// 1. Sem controles do sistema: tempo em escolhas rápidas + campo validado; nível em 3 botões;
//    «Adiar» como botão de alternar (aria-pressed).
// 2. Estimativa e motivo à vista; escolha anterior do usuário preservada (sem «estimado»).
// 3. Rascunho: nada grava antes de «Salvar e gerar plano»; Cancelar não muda nada.
// 4. Salvar: o que foi tocado vira escolha; o que só foi visto continua estimado; tempo digitado.
// 5. Teclado não perde o lugar; celular sem vazamento lateral e com alvos de 40px.
import { chromium } from "playwright-core"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

async function sessao({ w = 1366, h = 768, tema = "claro" } = {}) {
  const movel = w <= 560;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "v30b-")), { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  // Começa sem diagnóstico, como quem nunca abriu a tela.
  await p.evaluate(() => window.app.store.setConfig({ dispDiariaMin: 0, niveisDisciplina: {}, niveisEstimados: {}, disciplinasAdiadas: [], ritmoEstimado: null }));
  if (tema === "escuro") await p.evaluate(() => { window.app.store.setConfig({ tema: "escuro" }); document.documentElement.setAttribute("data-tema", "escuro"); });
  await p.evaluate(() => window.app.navigate("planejamento")); await p.waitForTimeout(700);
  return { ctx, p, erros };
}
const cfg = (p) => p.evaluate(() => JSON.parse(JSON.stringify((({ dispDiariaMin, niveisDisciplina, niveisEstimados, disciplinasAdiadas, ritmoEstimado }) => ({ dispDiariaMin, niveisDisciplina, niveisEstimados, disciplinasAdiadas, ritmoEstimado }))(window.app.store.get().config))));
const clicar = (p, sel) => p.evaluate((s) => document.querySelector(s).click(), sel);
const abrirAjuste = async (p) => {
  await clicar(p, '[data-action="pedir-plano"]'); await p.waitForTimeout(800);
  await clicar(p, '[data-action="corrigir-diag"]'); await p.waitForTimeout(500);
};

{
  const { ctx, p, erros } = await sessao();
  const discs = await p.evaluate(() => window.app.store.get().disciplinas.map((d) => d.id));
  const [X, A, B, C] = discs;
  // «Montar a semana» aplica a estimativa; depois o usuário já tinha escolhido um nível em X.
  await clicar(p, '[data-action="pedir-plano"]'); await p.waitForTimeout(800);
  const est = await p.evaluate(() => window.app.store.estimarDiagnostico().niveis);
  const outro = (n) => (n === "domino" ? "nunca" : "domino");
  await p.evaluate(([id, n]) => { const s = window.app.store; s.setNivelDisciplina(id, n); const e = { ...s.get().config.niveisEstimados }; delete e[id]; s.setConfig({ niveisEstimados: e }); }, [X, outro(est[X])]);
  const rotuloBotao = (await p.locator('[data-action="corrigir-diag"]').first().innerText()).trim();
  await clicar(p, '[data-action="corrigir-diag"]'); await p.waitForTimeout(500);
  const tela = p.locator(".diag2");
  ok("o aviso do plano tem o botão «Ajustar o plano» (mesmo nome da tela que ele abre)", rotuloBotao === "Ajustar o plano", JSON.stringify(rotuloBotao));
  ok("«Ajustar o plano» abre a tela «Ajustar o plano»", (await tela.count()) === 1 && /Ajustar o plano/.test(await tela.locator("h3").innerText()));
  ok("Sem seletor, caixinha nem campo numérico do sistema", (await tela.locator('select, input[type="checkbox"], input[type="number"]').count()) === 0);
  ok("Uma linha por disciplina, cada uma com 3 botões de nível e «Adiar»", (await tela.locator(".diag2-disc").count()) === discs.length && (await tela.locator('.diag2-disc [data-action="diag-nivel"]').count()) === discs.length * 3 && (await tela.locator('.diag2-disc [data-action="diag-adiar"]').count()) === discs.length);
  const linha = (id) => tela.locator(".diag2-disc", { has: p.locator(`[data-disc="${id}"]`) });
  const pressionado = (id) => linha(id).locator('[data-action="diag-nivel"][aria-pressed="true"]').getAttribute("data-nivel");
  const tA = (await linha(A).innerText()).replace(/\s+/g, " ");
  ok("Estimativa marcada e com o motivo à vista", (await pressionado(A)) === est[A] && /estimado/.test(tA) && /(questões?|sem questões nem estudo|de estudo)/.test(tA), tA);
  const tX = (await linha(X).innerText()).replace(/\s+/g, " ");
  ok("Escolha anterior do usuário preservada, sem o selo «estimado»", (await pressionado(X)) === outro(est[X]) && !/estimado/.test(tX) && /Escolha sua/.test(tX), tX);
  ok("Tempo: estimado, com a origem dita", /Tempo de estudo por dia estimado/.test((await tela.locator(".diag2-rot").first().innerText()).replace(/\s+/g, " ")));
  await tela.screenshot({ path: path.join(OUT, "v030b-ajuste-1366.png") });

  // Rascunho: clicar não grava.
  const antes = await cfg(p);
  const novoA = outro(est[A]);
  await linha(A).locator(`[data-nivel="${novoA}"]`).click(); await p.waitForTimeout(300);
  ok("Clicar num nível muda o botão marcado e tira o «estimado» da linha", (await pressionado(A)) === novoA && !/estimado/.test(await linha(A).innerText()));
  ok("O foco fica no botão clicado depois do redesenho", await p.evaluate(([id, n]) => document.activeElement?.matches(`[data-action="diag-nivel"][data-disc="${id}"][data-nivel="${n}"]`), [A, novoA]));
  ok("Nada gravado ainda", JSON.stringify(await cfg(p)) === JSON.stringify(antes));
  // Teclado: Tab até o próximo botão e Espaço escolhe.
  await linha(A).locator('[data-nivel="nunca"]').focus();
  await p.keyboard.press("Tab"); await p.keyboard.press("Space"); await p.waitForTimeout(300);
  const focoAgora = await p.evaluate(() => document.activeElement?.getAttribute("data-nivel"));
  ok("Teclado: de «Nunca vi», Tab + Espaço escolhe «Vi pouco» e o foco fica nele", focoAgora === "pouco" && (await pressionado(A)) === "pouco", focoAgora);
  await linha(A).locator(`[data-nivel="${novoA}"]`).click(); await p.waitForTimeout(300);
  // Adiar.
  const adiar = linha(C).locator('[data-action="diag-adiar"]');
  await adiar.click(); await p.waitForTimeout(300);
  ok("«Adiar» vira «Adiada» (aria-pressed) e desliga os níveis", (await adiar.getAttribute("aria-pressed")) === "true" && /Adiada/.test(await adiar.innerText()) && (await linha(C).locator('[data-action="diag-nivel"]:disabled').count()) === 3 && /fica fora do plano/.test(await linha(C).innerText()));
  ok("O foco fica no «Adiar»", await p.evaluate((id) => document.activeElement?.matches(`[data-action="diag-adiar"][data-disc="${id}"]`), C));

  // Tempo: escolha rápida e digitado.
  await tela.locator('[data-action="diag-tempo"][data-min="120"]').click(); await p.waitForTimeout(300);
  ok("Escolha rápida de tempo: 2h marcado, sem «estimado»", (await tela.locator('[data-action="diag-tempo"][aria-pressed="true"]').getAttribute("data-min")) === "120" && !/estimado/.test(await tela.locator(".diag2-rot").first().innerText()));
  const digitar = async (v) => { const c = tela.locator("#diag-tempo-outro"); await c.fill(v); await c.press("Enter"); await p.waitForTimeout(300); return { msg: (await tela.locator("#dg-tempo-ajuda").innerText()).trim(), inval: await tela.locator("#diag-tempo-outro").getAttribute("aria-invalid"), alerta: await tela.locator("#dg-tempo-ajuda").getAttribute("role") }; };
  let r = await digitar("1h90");
  ok("«1h90» é recusado, com o motivo escrito e o campo marcado", /minutos vão até 59/.test(r.msg) && r.inval === "true" && r.alerta === "alert", r.msg);
  ok("Com erro, nenhuma escolha rápida aparece marcada", (await tela.locator('[data-action="diag-tempo"][aria-pressed="true"]').count()) === 0);
  r = await digitar("0");
  ok("«0» é recusado no contexto «por dia»", /Zero não é um tempo\. Escolha uma opção/.test(r.msg), r.msg);
  r = await digitar("25h");
  ok("«25h» é recusado: o tempo por dia vai até 24h", /tempo por dia vai até 24h/.test(r.msg), r.msg);
  await clicar(p, '[data-action="salvar-diag-gerar"]'); await p.waitForTimeout(400);
  ok("Salvar com tempo inválido não grava e devolve o foco ao campo", (await tela.count()) === 1 && JSON.stringify(await cfg(p)) === JSON.stringify(antes) && await p.evaluate(() => document.activeElement?.id === "diag-tempo-outro"));
  r = await digitar("2h45");
  ok("«2h45» vale: sem erro, nenhuma escolha rápida marcada, campo mostra 2h45 no formato do app", !r.inval && (await tela.locator('[data-action="diag-tempo"][aria-pressed="true"]').count()) === 0 && /^2h45(min)?$/.test(await tela.locator("#diag-tempo-outro").inputValue()), r.msg + " · " + (await tela.locator("#diag-tempo-outro").inputValue()));
  await tela.screenshot({ path: path.join(OUT, "v030b-ajuste-editado-1366.png") });
  // Apagar depois de um tempo válido: o campo fica vazio, o valor antigo não volta nem é salvo.
  const campoO = tela.locator("#diag-tempo-outro");
  await campoO.fill(""); await campoO.press("Enter"); await p.waitForTimeout(300);
  ok("Apagar depois de «2h45»: campo continua vazio e nenhuma escolha rápida marcada", (await campoO.inputValue()) === "" && (await tela.locator('[data-action="diag-tempo"][aria-pressed="true"]').count()) === 0);
  await linha(B).locator('[data-action="diag-nivel"]').first().click(); await p.waitForTimeout(300);
  ok("Depois de um redesenho (clicar num nível), o campo apagado continua vazio", (await tela.locator("#diag-tempo-outro").inputValue()) === "");
  await tela.locator('[data-action="salvar-diag-gerar"]').click(); await p.waitForTimeout(400);
  const msgVazio = (await tela.locator("#dg-tempo-ajuda").innerText()).trim();
  ok("Salvar com o campo apagado: não grava, pede uma escolha válida e devolve o foco ao campo", (await p.locator(".diag2").count()) === 1 && JSON.stringify(await cfg(p)) === JSON.stringify(antes) && /Escolha uma das opções ou digite um tempo válido antes de salvar/.test(msgVazio) && (await tela.locator("#dg-tempo-ajuda").getAttribute("role")) === "alert" && await p.evaluate(() => document.activeElement?.id === "diag-tempo-outro"), msgVazio);
  await tela.locator('[data-action="diag-tempo"][data-min="180"]').click(); await p.waitForTimeout(300);
  ok("Uma escolha rápida depois do erro limpa a mensagem e fica marcada", (await tela.locator('[data-action="diag-tempo"][aria-pressed="true"]').getAttribute("data-min")) === "180" && !(await tela.locator("#dg-tempo-ajuda").getAttribute("role")));

  // Cancelar: nada muda.
  await clicar(p, '[data-action="cancelar-plano"]'); await p.waitForTimeout(400);
  ok("Cancelar não grava nada", JSON.stringify(await cfg(p)) === JSON.stringify(antes));

  // De novo, e agora salvar.
  await clicar(p, '[data-action="pedir-plano"]'); await p.waitForTimeout(800);
  await clicar(p, '[data-action="corrigir-diag"]'); await p.waitForTimeout(500);
  ok("Reaberta, a tela volta ao que está gravado (rascunho anterior descartado)", (await pressionado(A)) === est[A] && (await linha(C).locator('[data-action="diag-adiar"]').getAttribute("aria-pressed")) === "false");
  await linha(A).locator(`[data-nivel="${novoA}"]`).click(); await p.waitForTimeout(250);
  await linha(C).locator('[data-action="diag-adiar"]').click(); await p.waitForTimeout(250);
  await tela.locator("#diag-tempo-outro").fill("2h45"); await tela.locator("#diag-tempo-outro").press("Enter"); await p.waitForTimeout(300);
  await clicar(p, '[data-action="salvar-diag-gerar"]'); await p.waitForTimeout(800);
  const depois = await cfg(p);
  ok("Salvo: o nível tocado vira escolha (sai das estimativas)", depois.niveisDisciplina[A] === novoA && !depois.niveisEstimados[A]);
  ok("Salvo: o que só foi visto continua estimado", depois.niveisDisciplina[B] === est[B] && depois.niveisEstimados[B] === true);
  ok("Salvo: a escolha anterior do usuário não foi trocada", depois.niveisDisciplina[X] === outro(est[X]) && !depois.niveisEstimados[X]);
  ok("Salvo: tempo digitado (165 min) deixa de ser estimado; adiada gravada", depois.dispDiariaMin === 165 && depois.ritmoEstimado === null && depois.disciplinasAdiadas.includes(C), JSON.stringify({ d: depois.dispDiariaMin, r: depois.ritmoEstimado }));
  ok("Depois de salvar, a proposta da semana aparece", (await p.locator(".diag2").count()) === 0 && (await p.locator(".pv-card-pagina, .plano-preview").count()) > 0);
  await clicar(p, '[data-action="corrigir-diag"]').catch(() => {}); await p.waitForTimeout(500);
  if (!(await p.locator(".diag2").count())) { await clicar(p, '[data-action="refazer-diag"]').catch(() => {}); await p.waitForTimeout(500); }
  ok("Reaberta depois de salvar: 2h45 no campo, A como escolha sua, B ainda estimado", /^2h45(min)?$/.test(await p.locator("#diag-tempo-outro").inputValue()) && /Escolha sua/.test(await linha(A).innerText()) && /estimado/.test(await linha(B).innerText()));
  // Digitar um tempo válido e clicar DIRETO em «Salvar e gerar plano» (sem Enter, sem sair antes).
  await p.locator("#diag-tempo-outro").fill("1h50");
  await p.locator('.diag2 [data-action="salvar-diag-gerar"]').click(); await p.waitForTimeout(800);
  const dir = await cfg(p);
  ok("Digitar «1h50» e clicar direto em Salvar: grava 110 min e abre a proposta", dir.dispDiariaMin === 110 && (await p.locator(".diag2").count()) === 0 && (await p.locator(".pv-card-pagina, .plano-preview").count()) > 0, String(dir.dispDiariaMin));
  ok("1366: sem erro de página", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

for (const [w, h] of [[390, 844], [360, 740]]) {
  const { ctx, p, erros } = await sessao({ w, h });
  await abrirAjuste(p);
  const lado = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  const alvos = await p.evaluate(() => [...document.querySelectorAll(".diag2 [data-action^='diag-']")].map((b) => b.getBoundingClientRect().height));
  ok(`${w}: sem vazamento lateral; alvos de toque com 40px ou mais`, !lado && alvos.length > 0 && alvos.every((x) => x >= 39.5), `${Math.min(...alvos)}`);
  await p.locator(".diag2").screenshot({ path: path.join(OUT, `v030b-ajuste-${w}.png`) });
  ok(`${w}: sem erro de página`, erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

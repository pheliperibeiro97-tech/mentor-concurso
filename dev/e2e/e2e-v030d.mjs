// Ponta a ponta v0.30d (extras da reta final). node e2e-v030d.mjs <saida>
// 1. Início da reta: 30/45/60/90 em Configurações; um valor só governa reta, plano e avulsas.
// 2. Simulado da semana: no máximo 1, no dia com mais tempo livre, o último ≥7 dias antes da
//    prova; prova importada não feita primeiro (abre Simulados filtrado); sem ela, banco com
//    quantidade e tempo; sem questões suficientes, diz por quê.
// 3. Semana da prova (≤7 dias): só revisão e refazer erros; tarefas do usuário intactas;
//    checklist de 6 itens, preso à data da prova.
// 4. Central de Revisões na reta: atrasadas por relevância (Altíssima → Não cai → Sem tópico),
//    a mais atrasada primeiro no grupo, nenhuma some; fora da reta, lista única.
import { chromium } from "playwright-core"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

async function sessao({ w = 1366, h = 900 } = {}) {
  const movel = w <= 560;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "v30d-")), { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  // Base comum: 3h por dia, nenhum dia de folga, 30 questões de múltipla escolha no banco.
  await p.evaluate(() => {
    const s = window.app.store;
    s.setConfig({ diasFolga: [], dispDiariaMin: 180, metaDiariaMin: 180 });
    const tp = s.get().topicos;
    for (let i = 0; i < 30; i++) s.addQuestao({ topicoId: tp[i % tp.length].id, enunciado: `Questão do banco ${i + 1}`, alternativas: ["A", "B", "C", "D"], gabarito: 0, formato: "mc" });
  });
  return { ctx, p, erros };
}
const ir = async (p, rota) => { await p.evaluate((r) => window.app.navigate(r), rota); await p.waitForTimeout(800); };
const provaEm = (p, k) => p.evaluate((k) => { const x = new Date(); x.setDate(x.getDate() + k); const iso = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; window.app.store.setConfig({ dataProva: iso }); return iso; }, k);
const isoMais = (p, k) => p.evaluate((k) => { const x = new Date(); x.setDate(x.getDate() + k); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; }, k);

// ---------- 1. Início da reta ----------
{
  const { ctx, p, erros } = await sessao();
  await provaEm(p, 40);
  ok("Padrão: reta começa 30 dias antes (40 dias: fora)", await p.evaluate(() => { const r = window.app.store.retaFinal(); return !r.ativo && r.inicio === 30; }));
  await ir(p, "config");
  await p.evaluate(() => document.querySelector('[data-aba-btn="estudo"]')?.click()); await p.waitForTimeout(300);
  const seg = p.locator('.cfg-reta [data-action="cfg-reta-dias"]');
  ok("Configurações: 4 opções (30, 45, 60, 90 dias), 30 marcado", (await seg.allInnerTexts()).map((t) => t.trim()).join("|") === "30 dias|45 dias|60 dias|90 dias" && (await seg.nth(0).getAttribute("aria-pressed")) === "true");
  ok("Grupo rotulado para leitor de tela", (await p.locator('.cfg-reta [role="group"]').getAttribute("aria-labelledby")) === "cfg-reta-rot");
  await seg.nth(1).click(); await p.waitForTimeout(500);
  const r45 = await p.evaluate(() => window.app.store.retaFinal());
  ok("Escolher 45: a reta passa a valer com 40 dias", r45.ativo && r45.inicio === 45 && r45.dias === 40, JSON.stringify(r45));
  ok("O botão 45 fica pressionado", (await p.locator('.cfg-reta [data-v="45"]').getAttribute("aria-pressed")) === "true");
  await p.locator(".cfg-reta").screenshot({ path: path.join(OUT, "v030d-config-1366.png") });
  // O mesmo valor governa o plano e as avulsas.
  const pl = await p.evaluate(() => { const s = window.app.store; return { plano: s.gerarPlanoSemana().macro.reta }; });
  ok("O mesmo valor governa «Montar a semana»", pl.plano === true);
  await ir(p, "planejamento");
  const aviso = await p.locator(".reta-aviso").innerText();
  ok("Aviso diz quando começa e leva a Configurações", /Começa 45 dias antes · mudar/.test(aviso), aviso.slice(0, 160));
  await p.locator('[data-action="reta-inicio"]').click(); await p.waitForTimeout(700);
  ok("«mudar» abre Configurações na aba Estudo", await p.evaluate(() => !!document.querySelector('.cfg-reta') && !document.querySelector('.cfg-aba[data-aba="estudo"]').hidden));
  ok("Config: sem erro de página", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ---------- 1b. Limites da faixa: ponto de atenção, plano e chip do topo usam a MESMA config ----------
{
  const { ctx, p, erros } = await sessao();
  const casos = [[30, 30, true], [30, 31, false], [45, 45, true], [45, 46, false], [60, 60, true], [60, 61, false], [90, 90, true], [90, 91, false]];
  for (const [ini, dias, dentro] of casos) {
    await p.evaluate((n) => window.app.store.setRetaDias(n), ini);
    await provaEm(p, dias); await p.waitForTimeout(150);
    const r = await p.evaluate(() => { const s = window.app.store; return { rf: s.retaFinal().ativo, ponto: s._pontosBrutos().some((x) => x.key === "reta"), plano: s.gerarPlanoSemana().macro.reta, refino: s.candidatosRefinoAvulsas([]).reta, chip: !!document.querySelector(".tb-chip.urg") }; });
    ok(`Reta ${ini}: prova em ${dias} dias → ${dentro ? "dentro" : "fora"} (estado, ponto de atenção, plano, refino com IA e topo concordam)`, r.rf === dentro && r.ponto === dentro && r.plano === dentro && r.refino === dentro && r.chip === dentro, JSON.stringify(r));
  }
  // Refino com IA (#150) na semana da prova: os candidatos só podem «Refazer erros».
  await p.evaluate(() => window.app.store.setRetaDias(30)); await provaEm(p, 5);
  const ref = await p.evaluate(() => window.app.store.candidatosRefinoAvulsas([]));
  ok("Refino com IA na semana da prova: todo candidato é fixo e só «Refazer erros»", ref.reta && ref.semanaFinal && ref.candidatos.length > 0 && ref.candidatos.every((c) => c.fixo && /^Refazer \d+ erros? de /.test(c.fixo.titulo)), JSON.stringify(ref.candidatos.map((c) => c.fixo && c.fixo.titulo)).slice(0, 300));
  ok("Limites da faixa: sem erro de página", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ---------- 2. Simulado da semana ----------
{
  const { ctx, p, erros } = await sessao();
  await provaEm(p, 25);
  // Ocupa os dias de forma desigual: o dia com mais tempo livre tem de ser o escolhido.
  const info = await p.evaluate(() => {
    const s = window.app.store; const hoje = new Date(); const pad = (n) => String(n).padStart(2, "0");
    const iso = (k) => { const x = new Date(hoje); x.setDate(x.getDate() + k); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
    const dias = s.gerarPlanoSemana().dias;
    s.get().missoes.filter((m) => m.data && dias.includes(m.data)).forEach((m) => s.setMissaoData(m.id, null));
    // todos os dias com 120 min ocupados, menos o último (livre inteiro)
    dias.slice(0, -1).forEach((d) => s.addMissao({ titulo: "Ocupado", data: d, estimMin: 120, categoria: "Prática" }));
    return { dias, ultimo: dias.at(-1), hoje: iso(0) };
  });
  const pl = await p.evaluate(() => window.app.store.gerarPlanoSemana());
  const sims = pl.itens.filter((i) => i.simulado);
  ok("Reta: «Montar a semana» propõe 1 simulado", sims.length === 1, JSON.stringify(pl.macro.simuladoMotivo));
  ok("No dia com mais tempo livre", sims[0] && sims[0].data === info.ultimo, `${sims[0] && sims[0].data} × ${info.ultimo}`);
  ok("Sem prova importada: banco, com quantidade e tempo no título", sims[0] && /^Simulado com \d+ questões do seu banco \(≈ .+\)$/.test(sims[0].titulo) && sims[0].simulado.provaId === null, sims[0] && sims[0].titulo);
  ok("Tempo do simulado = 3 min por questão (o do motor de Simulados), cabendo no dia", sims[0] && sims[0].estimMin === sims[0].simulado.n * 3 && sims[0].estimMin <= 180, sims[0] && `${sims[0].simulado.n} q · ${sims[0].estimMin} min`);
  const noDia = await p.evaluate((d) => { const s = window.app.store; const ja = s.get().missoes.filter((m) => m.data === d && !m.concluida).reduce((a, m) => a + (m.estimMin || 0), 0); return ja; }, sims[0] && sims[0].data);
  ok("O dia do simulado não passa da capacidade (já agendado + proposto ≤ 3h)", sims[0] && noDia + pl.itens.filter((i) => i.data === sims[0].data).reduce((a, i) => a + i.estimMin, 0) <= 180, `${noDia} já + ${pl.itens.filter((i) => sims[0] && i.data === sims[0].data).reduce((a, i) => a + i.estimMin, 0)} proposto`);
  ok("A tarefa explica por quê e como fazer", sims[0] && /um simulado por semana/.test(sims[0].observacao) && /Em Simulados ▸ Novo simulado/.test(sims[0].observacao));
  // Prova importada não feita: vem primeiro.
  await p.evaluate(() => {
    const s = window.app.store;
    s.importarProva({ referencia: { banca: "Banca Teste", ano: "2025", orgao: "TJ", cargo: "Escrevente" }, questoes: Array.from({ length: 12 }, (_, i) => ({ enunciado: `Questão da prova ${i + 1}`, alternativas: ["A", "B", "C", "D"], gabarito: 1 })) });
  });
  const pl2 = await p.evaluate(() => window.app.store.gerarPlanoSemana());
  const s2 = pl2.itens.find((i) => i.simulado);
  ok("Prova importada ainda não feita é a escolhida (12 questões × 3 min = ≈ 36 min, o mesmo da sugestão de Simulados)", s2 && s2.simulado.provaId && /^Simulado: prova .+ \(12 questões, ≈ 36 min\)$/.test(s2.titulo), s2 && s2.titulo);
  // UI: «Montar a semana», aceitar, e o atalho da tarefa abre Simulados filtrado.
  await ir(p, "planejamento");
  await p.evaluate(() => document.querySelector('[data-action="pedir-plano"]').click()); await p.waitForTimeout(900);
  const como = await p.locator(".plano-como").evaluate((d) => { d.open = true; return d.innerText; });
  ok("«Como montei» diz o dia do simulado", /Simulado da semana em .+: o dia com mais tempo livre/.test(como), como.slice(0, 200));
  await p.screenshot({ path: path.join(OUT, "v030d-plano-1366.png") });
  await p.evaluate(() => { const s = window.app.store; const pl = s.gerarPlanoSemana(); s.aceitarPlanoSemana(pl.itens); });
  await ir(p, "planejamento");
  const tarefa = p.locator(".dia-item", { hasText: "Simulado: prova" });
  ok("Tarefa de simulado tem «Abrir em Simulados →»", (await tarefa.locator('[data-action="abrir-simulado"]').count()) === 1);
  await tarefa.screenshot({ path: path.join(OUT, "v030d-tarefa-simulado-1366.png") });
  // Segunda vez na mesma semana: não repete.
  const pl3 = await p.evaluate(() => window.app.store.gerarPlanoSemana());
  ok("No máximo 1 por semana: depois de aceito, não propõe outro", !pl3.itens.some((i) => i.simulado) && pl3.macro.simuladoMotivo === "Já há um simulado nesta semana.", pl3.macro.simuladoMotivo);
  await tarefa.locator('[data-action="abrir-simulado"]').click(); await p.waitForTimeout(900);
  const ativa = await p.locator(".sim-prova-ativa").innerText().catch(() => "");
  ok("Abre Simulados filtrado pela prova", /Só as questões da prova/.test(ativa), ativa);
  const total = await p.evaluate(() => [...document.querySelectorAll(".sim-cota")].reduce((a, i) => a + (parseInt(i.value, 10) || 0), 0));
  ok("Com as 12 questões da prova já nas cotas", total === 12, `${total}`);
  const sug = await p.locator(".sim-setup-card").innerText();
  ok("A sugestão de tempo de Simulados é a mesma da tarefa (36 min)", /Sugestão 36 min/.test(sug));
  await p.locator(".sim-setup-card").screenshot({ path: path.join(OUT, "v030d-simulados-prova-1366.png") });
  await p.locator('[data-action="modo-prova-sair"]').click(); await p.waitForTimeout(500);
  ok("«Usar todo o banco» tira o filtro, e o atalho «Prova não feita» volta", (await p.locator(".sim-prova-ativa").count()) === 0 && (await p.locator('[data-action="modo-prova"]').count()) === 1);
  ok("Simulado: sem erro de página", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ---------- 2b. Limite de 7 dias antes da prova e banco insuficiente ----------
{
  const { ctx, p, erros } = await sessao();
  await provaEm(p, 10);
  const r = await p.evaluate(() => { const s = window.app.store; const pl = s.gerarPlanoSemana(); const sim = pl.itens.find((i) => i.simulado); return { dia: sim ? sim.data : null, motivo: pl.macro.simuladoMotivo, dias: pl.dias }; });
  const limite = await isoMais(p, 3);
  ok("Prova em 10 dias: o simulado fica até 7 dias antes", (r.dia && r.dia <= limite) || (!r.dia && /7 dias antes/.test(r.motivo || "")), JSON.stringify(r));
  // Todos os dias com 60 min já agendados: o dia do simulado não passa de 3h no total.
  const cap = await p.evaluate(() => {
    const s = window.app.store; s.setConfig({ dataProva: null });
    const x = new Date(); x.setDate(x.getDate() + 25); s.setConfig({ dataProva: `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}` });
    const dias = s.gerarPlanoSemana().dias;
    s.get().missoes.filter((m) => m.data && dias.includes(m.data)).forEach((m) => s.setMissaoData(m.id, null));
    dias.forEach((d) => s.addMissao({ titulo: "Já agendado", data: d, estimMin: 60, categoria: "Prática" }));
    const pl = s.gerarPlanoSemana(); const sim = pl.itens.find((i) => i.simulado);
    return sim ? { dia: sim.data, sim: sim.estimMin, total: 60 + pl.itens.filter((i) => i.data === sim.data).reduce((a, i) => a + i.estimMin, 0) } : null;
  });
  ok("Dia do simulado com 60 min já agendados: total ≤ 3h", cap && cap.total <= 180 && cap.sim <= 120, JSON.stringify(cap));
  await p.evaluate(() => { const s = window.app.store; s.get().questoes.splice(0); s.setConfig({}); });
  await provaEm(p, 25);
  const r2 = await p.evaluate(() => window.app.store.gerarPlanoSemana().macro.simuladoMotivo);
  ok("Sem questões suficientes: diz por quê, sem inventar", /menos de 10 questões/.test(r2 || ""), r2);
  ok("Limites: sem erro de página", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ---------- 3. Semana da prova ----------
for (const [w, h, tema] of [[1366, 900, "claro"], [390, 844, "escuro"]]) {
  const { ctx, p, erros } = await sessao({ w, h });
  if (tema === "escuro") await p.evaluate(() => { window.app.store.setConfig({ tema: "escuro" }); document.documentElement.setAttribute("data-tema", "escuro"); });
  const dp = await provaEm(p, 5);
  // Um erro pendente num tópico (para «Refazer erros») e uma tarefa do usuário na semana.
  const antes = await p.evaluate(() => {
    const s = window.app.store; const q = s.get().questoes[0];
    s.registrarTentativa({ questaoId: q.id, escolha: 3, tempoSeg: 60 });
    s.addMissao({ titulo: "Minha tarefa de estudo novo", data: s.gerarPlanoSemana().dias[0], categoria: "Materiais" });
    return s.get().missoes.length;
  });
  const pl = await p.evaluate(() => window.app.store.gerarPlanoSemana());
  const novos = pl.itens.filter((i) => /^(Ler|Estudar|Resolver|Treinar|Praticar)\b/.test(i.titulo) || /questões? novas?/.test(i.titulo));
  ok(`${w}: semana da prova sem estudo novo nem questões novas`, pl.macro.semanaFinal && novos.length === 0, novos.map((i) => i.titulo).join(" | "));
  ok(`${w}: só revisão e refazer erros`, pl.itens.length > 0 && pl.itens.every((i) => i.categoria === "Revisão" || /^Refazer \d+ erros? de /.test(i.titulo)), pl.itens.map((i) => i.titulo).join(" | "));
  ok(`${w}: sem simulado na semana da prova`, !pl.itens.some((i) => i.simulado));
  ok(`${w}: nenhuma tarefa no dia da prova nem depois`, pl.dias.every((d) => d < dp) && pl.itens.every((i) => i.data < dp), `${pl.dias.at(-1)} × prova ${dp}`);
  const sug = await p.evaluate(() => window.app.store.sugerirPlano().map((x) => x.titulo));
  ok(`${w}: avulsas sem estudo novo na semana da prova`, !sug.some((t) => /^(Estudar|Reforçar|Treinar|Preparar)/.test(t)), sug.join(" | "));
  ok(`${w}: tarefas do usuário intactas`, await p.evaluate((n) => window.app.store.get().missoes.length === n && window.app.store.get().missoes.some((m) => m.titulo === "Minha tarefa de estudo novo"), antes));
  await ir(p, "planejamento");
  const aviso = await p.locator(".reta-aviso").innerText();
  ok(`${w}: aviso descreve a semana da prova`, /Semana da prova/.test(aviso) && /continuam onde estão/.test(aviso));
  const itens = p.locator(".reta-check-item");
  ok(`${w}: checklist com 6 itens, 0/6`, (await itens.count()) === 6 && (await p.locator(".reta-check-h .cnt").innerText()).trim() === "0/6");
  await itens.nth(0).click(); await itens.nth(3).click(); await p.waitForTimeout(500);
  ok(`${w}: marcar grava presa à data da prova`, await p.evaluate((d) => { const c = window.app.store.get().config.checklistProva; return c && c.data === d && c.marcados.length === 2; }, dp));
  await ir(p, "hoje"); await ir(p, "planejamento");
  ok(`${w}: marcas continuam depois de sair e voltar`, (await p.locator(".reta-check-item input:checked").count()) === 2 && (await p.locator(".reta-check-h .cnt").innerText()).trim() === "2/6");
  const lado = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  ok(`${w}: sem vazamento lateral`, !lado);
  await p.locator(".reta-aviso").scrollIntoViewIfNeeded();
  const b1 = await p.locator(".reta-aviso").boundingBox(), b2 = await p.locator(".reta-check").boundingBox();
  await p.screenshot({ path: path.join(OUT, `v030d-semana-prova-${w}-${tema}.png`), clip: { x: 0, y: Math.max(0, b1.y - 10), width: w, height: Math.min(h - Math.max(0, b1.y - 10), b2.y + b2.height - b1.y + 30) } });
  await provaEm(p, 6); await p.waitForTimeout(400);
  ok(`${w}: data da prova mudou: checklist recomeça`, (await p.locator(".reta-check-item input:checked").count()) === 0);
  ok(`${w}: semana da prova sem erro de página`, erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ---------- 4. Central de Revisões ----------
{
  const { ctx, p, erros } = await sessao();
  await provaEm(p, 20);
  const ids = await p.evaluate(() => {
    const s = window.app.store; const st = s.get(); const tp = st.topicos;
    const hoje = new Date(); const pad = (n) => String(n).padStart(2, "0");
    const iso = (k) => { const x = new Date(hoje); x.setDate(x.getDate() + k); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
    const conf = [[95, -2], [70, -3], [70, -9], [40, -1], [15, -5], [0, -4], [0, -6]];
    conf.forEach(([peso, k], i) => { const t = tp[i]; s.setRelevancia(t.id, { peso, maisCai: false }); st.revisoesTopico.push({ topicoId: t.id, proxima: iso(k), intervalo: 1 }); });
    tp[6].naoCai = true; // «Não cai» explícito
    // Sem tópico: um resumo sem tópico atrasado (Atrasadas) e um lote de flashcards (Para hoje).
    st.resumos.push({ id: "res-sem-top", titulo: "Resumo sem tópico", topicoId: null, revisao: { proxima: iso(-12) } });
    const fc = s.addFlashcard({ topicoId: tp[0].id, frente: "F", verso: "V" }); fc.sm2.dueDate = iso(-1);
    st.revisoesTopico.push({ topicoId: tp[7].id, proxima: iso(0), intervalo: 1 }); s.setRelevancia(tp[7].id, { peso: 70, maisCai: false });
    s.setConfig({});
    return tp.slice(0, 7).map((t) => t.nome);
  });
  await ir(p, "revisoes");
  const grupos = await p.locator(".rev-sec-atraso.rev-sec-reta .rev-grupo-h").allInnerTexts();
  ok("Reta: grupos na ordem Altíssima, Alta, Média, Baixa, Sem classificação, Não cai, Sem tópico", grupos.map((g) => g.replace(/\s*\d+\s*$/, "").trim()).join("|") === "Altíssima|Alta|Média|Baixa|Sem classificação|Não cai|Sem tópico", grupos.join(" | "));
  const altas = await p.locator(".rev-sec-atraso.rev-sec-reta .rev-grupo-h", { hasText: /^Alta/ }).locator("xpath=following-sibling::div[1]").locator(".rev-titulo").allInnerTexts();
  ok("No grupo Alta, a mais atrasada (9 dias) antes da de 3 dias", altas.length === 2 && altas[0].includes(ids[2]) && altas[1].includes(ids[1]), altas.join(" | "));
  const n = await p.locator(".rev-sec-atraso .rev-item").count();
  const cnt = parseInt(await p.locator(".rev-sec-atraso .rev-secao-h .cnt").innerText(), 10);
  ok("Nenhuma atrasada some (itens = contagem = 8)", n === cnt && n === 8, `${n} itens, contagem ${cnt}`);
  const gHoje = await p.locator(".rev-sec-hoje.rev-sec-reta .rev-grupo-h").allInnerTexts();
  ok("Para hoje também por relevância: Alta antes de «Sem tópico» (lote de flashcards)", gHoje.map((g) => g.replace(/\s*\d+\s*$/, "").trim()).join("|") === "Alta|Sem tópico", gHoje.join(" | "));
  ok("Nota explica a ordem", /Reta final: em ordem de relevância/.test(await p.locator(".rev-reta-nota").innerText()));
  await p.locator(".rev-sec-atraso.rev-sec-reta").screenshot({ path: path.join(OUT, "v030d-revisoes-reta-1366.png") });
  await provaEm(p, 60); await p.waitForTimeout(500);
  ok("Fora da reta: lista única, sem grupos", (await p.locator(".rev-sec-reta").count()) === 0 && (await p.locator(".rev-sec-atraso .rev-item").count()) === 8 && (await p.locator(".rev-grupo-h").count()) === 0);
  ok("Central: sem erro de página", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

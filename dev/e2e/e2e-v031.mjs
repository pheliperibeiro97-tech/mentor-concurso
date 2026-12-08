// Ponta a ponta v0.31 (Acompanhamento). node e2e-v031.mjs <saida>
// 1. Ordem da tela: «O que fazer agora» → indicadores → Metas e Revisões → semana → Constância →
//    blocos temáticos fechados com resumo → histórico com anotações. Nada do layout antigo.
// 2. Indicadores levam aonde se age; reta final no da prova; cobertura de relevância alta.
// 3. «i» no lugar do «?», com foco e rótulo; nenhum controle do sistema (select, data nativa).
// 4. Blocos: fechados, resumo visível, abertos sobrevivem ao redesenho; Flashcards e
//    Comportamento só com dado.
// 5. Histórico: anotação na linha, filtros «Com anotação»/«Com questões», seletor de data do app,
//    «Ver mês» filtra pelo dia; «Onde você mais erra» abre o caderno da disciplina.
// 6. Resumo da semana sem IA; «Explicar com IA» mostra até 3 ajustes com link.
// 7. Impressão: seções sem repetição, gráficos como imagem, sem controles, tema claro no papel.
// 8. Celular: indicadores 2 × 2, nada vaza para a direita.
import { chromium } from "playwright-core"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

async function sessao({ w = 1366, h = 900, prova = 25 } = {}) {
  const movel = w <= 560;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "v31-")), { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  await p.evaluate((prova) => {
    const s = window.app.store, st = s.get();
    if (prova != null) { const d = new Date(); d.setDate(d.getDate() + prova); s.setConfig({ dataProva: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` }); }
    else s.setConfig({ dataProva: null });
    const ss = st.sessoes.slice(-2);
    if (ss[0]) ss[0].comentario = "Confundi prazo decadencial com prescricional.";
    if (ss[1]) ss[1].comentario = "Rendeu bem de manhã.";
    s.setConfig({});
  }, prova);
  return { ctx, p, erros };
}
const ir = async (p, rota, params) => { await p.evaluate(([r, pr]) => window.app.navigate(r, pr), [rota, params || null]); await p.waitForTimeout(900); };
const rota = (p) => p.evaluate(() => window.app.rotaAtual || (location.hash || "").replace(/^#\/?/, "") || document.querySelector(".nav-item.ativo")?.getAttribute("data-rota") || "");
const conteudo = (p) => p.locator("#content");

// ---------- 1 a 4. Estrutura, indicadores, «i», controles, blocos ----------
{
  const { ctx, p, erros } = await sessao();
  await ir(p, "diagnostico");
  const ordem = await p.evaluate(() => {
    const sel = [".agora-card", ".acp-kpis", ".acp-par", ".acp-semana-card", ".constancia-card", ".acp-blocos"];
    const ys = sel.map((s) => { const e = document.querySelector(`#content ${s}`); return e ? e.getBoundingClientRect().top : null; });
    return { ys, ok: ys.every((y, i) => y != null && (i === 0 || y > ys[i - 1])) };
  });
  ok("Ordem: agora → indicadores → metas/revisões → semana → constância → blocos", ordem.ok, ordem.ys.map((y) => (y == null ? "faltou" : Math.round(y))).join(" < "));
  const antigos = await p.evaluate(() => ["#content .faixa-ia", ".diag-sugestoes", ".bloco-recolhe", "#cal-det", "#stats-det", ".kpi-info", '[data-action="explicar-semana"].btn-sm.btn-ia:not(.acp-semana-card *)'].filter((s) => document.querySelector(s)));
  ok("Nada do layout antigo (faixa, Sugestões, recolhíveis cinza, calendário à parte, «?»)", antigos.length === 0, antigos.join(", "));
  const agora = await p.locator(".agora-item").count();
  ok("«O que fazer agora»: até 3 ações, cada uma com link", agora >= 1 && agora <= 3 && (await p.locator(".agora-item .agora-ir").count()) === agora, `${agora} itens`);
  const blocos = await p.evaluate(() => [...document.querySelectorAll(".acp-bloco")].map((d) => ({ id: d.id, open: d.open, res: d.querySelector(".acp-bloco-res")?.textContent.trim() })));
  ok("Blocos fechados, todos com resumo de uma linha", blocos.length >= 4 && blocos.every((b) => !b.open && b.res && b.res.length > 3), blocos.map((b) => `${b.id}: ${b.res}`).join(" | "));
  ok("Sem flashcards e sem sessões com hora: blocos Flashcards e Comportamento não aparecem", !blocos.some((b) => b.id === "acp-flash" || b.id === "acp-comport"));
  ok("Resumo da Evolução: tempo da semana e ritmo da meta", /nesta semana · ritmo \d+% da meta/.test(blocos.find((b) => b.id === "acp-evolucao")?.res || ""));
  ok("Resumo do histórico conta as anotações", /2 com anotação/.test(blocos.find((b) => b.id === "acp-sessoes")?.res || ""));
  // «i» acessível no lugar do «?»
  const dicas = await p.evaluate(() => [...document.querySelectorAll("#content .info-dica")].map((b) => ({ tag: b.tagName, rot: b.getAttribute("aria-label") || "" })));
  ok("«i» das métricas: botão com rótulo «Sobre …»", dicas.length >= 4 && dicas.every((d) => d.tag === "BUTTON" && /^Sobre /.test(d.rot)), `${dicas.length} «i»`);
  await p.locator(".acp-kpis .info-dica").first().focus();
  ok("«i» recebe foco pelo teclado", await p.evaluate(() => document.activeElement?.classList.contains("info-dica")));
  // Semana do Planejamento: metas e resumo usam a mesma semana
  const semana = await p.evaluate(() => { const s = window.app.store; return { meta: s.metas().feitoSemanaMin, res: Math.round(s.resumoSemana().tempoSeg / 60) }; });
  ok("Meta semanal e resumo usam a mesma semana (segunda até hoje)", semana.meta === semana.res, `${semana.meta} × ${semana.res} min`);
  const kpiSemana = await p.locator(".acp-kpis .sc-pilar").nth(2).locator(".sc-num").innerText();
  ok("Indicador «Nesta semana» = resumo da semana", kpiSemana.trim() === (await p.evaluate(() => { const m = Math.round(window.app.store.resumoSemana().tempoSeg / 60); return m < 60 ? `${m}min` : `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, "0") + "min" : ""}`; })), kpiSemana);
  // Reta final no indicador da prova
  ok("Prova na reta: selo «Reta final» e link para o Planejamento", (await p.locator(".sc-prova .sc-reta").innerText()).includes("Reta final") && (await p.locator('.sc-prova [data-action="ir-reta"]').count()) === 1);
  // Nenhum controle do sistema, com tudo aberto e o painel de filtros aberto
  await p.evaluate(() => document.querySelectorAll(".acp-bloco").forEach((d) => (d.open = true)));
  await p.locator('[data-action="sess-filtros-toggle"]').click(); await p.waitForTimeout(500);
  await p.evaluate(() => document.querySelectorAll(".acp-bloco").forEach((d) => (d.open = true))); await p.waitForTimeout(300);
  const nativos = await p.evaluate(() => [...document.querySelectorAll('#content select, #content input[type="date"], #content input[type="checkbox"]')].map((e) => e.id || e.className || e.tagName));
  ok("Nenhum seletor, data ou caixa de marcar do sistema na tela", nativos.length === 0, nativos.join(", "));
  ok("Painel de filtros: campos do app (disciplina, tópico, De, Até), fase em segmentos, «Com anotação»/«Com questões»", (await p.locator(".sess-filtros-painel .campo-escolha").count()) === 4 && (await p.locator('.sess-filtros-painel [data-action="sess-fase"]').count()) === 4 && (await p.locator('.sess-filtros-painel [data-action="sess-anot"]').count()) === 1);
  // Abertos sobrevivem ao redesenho
  await p.evaluate(() => { document.querySelectorAll(".acp-bloco").forEach((d) => { d.open = false; }); });
  await p.locator("#acp-evolucao > summary").click(); await p.waitForTimeout(300);
  await p.locator('[data-action="hist-periodo"][data-v="30"]').click(); await p.waitForTimeout(700);
  ok("Segmento 30 dias grava o período e o bloco continua aberto", (await p.evaluate(() => window.app.store.get().config.histPeriodo)) === 30 && (await p.locator("#acp-evolucao").evaluate((d) => d.open)) && (await p.locator('[data-action="hist-periodo"][data-v="30"]').getAttribute("aria-pressed")) === "true");
  // Disciplina do gráfico pelo campo de escolha do app
  await p.locator('[data-action="desemp-esc-disc"]').click(); await p.waitForTimeout(400);
  const nomeD = await p.evaluate(() => window.app.store.get().disciplinas[0].nome);
  ok("Disciplina do gráfico abre a lista do app", (await p.locator(".modal-overlay .escolha-item").count()) > 1);
  await p.locator(".modal-overlay .escolha-item", { hasText: nomeD }).first().click(); await p.waitForTimeout(600);
  ok("Escolha aparece no campo e abre o campo de tópico", (await p.locator('[data-action="desemp-esc-disc"]').innerText()).includes(nomeD) && (await p.locator('[data-action="desemp-esc-top"]').count()) === 1);
  await p.screenshot({ path: path.join(OUT, "v031-evolucao-1366.png") });
  // Links dos indicadores
  for (const [acao, destino] of [["ir-edital", "edital"], ["ir-erros", "erros"], ["ir-reta", "planejamento"]]) {
    await ir(p, "diagnostico");
    await p.locator(`.acp-kpis [data-action="${acao}"]`).click(); await p.waitForTimeout(900);
    const ativo = await p.evaluate(() => document.querySelector(".nav-item.ativo, .mbb-item.ativo")?.getAttribute("data-rota") || "");
    const extra = destino === "planejamento" ? await p.evaluate(() => !!document.querySelector(".reta-aviso")) : true;
    ok(`Indicador → ${destino}`, ativo.includes(destino) && (await p.locator("#content h1").first().innerText()).length > 0 && extra, ativo);
  }
  await ir(p, "diagnostico");
  await p.locator('.acp-kpis [data-action="ver-sessoes-semana"]').click(); await p.waitForTimeout(900);
  ok("«Ver as sessões» abre o histórico nos últimos 7 dias", (await p.locator("#acp-sessoes").evaluate((d) => d.open)) && (await p.locator('[data-action="periodo"][data-p="semana"]').getAttribute("aria-pressed")) === "true");
  ok("Estrutura: sem erro de página", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ---------- 2b. Prova sem data, cobertura alta, metas ----------
{
  const { ctx, p, erros } = await sessao({ prova: null });
  await p.evaluate(() => { const s = window.app.store; const t = s.get().topicos; s.setRelevancia(t[0].id, { peso: 70 }); s.setRelevancia(t[1].id, { peso: 90 }); t[0].concluido = true; s.setConfig({}); });
  await ir(p, "diagnostico");
  ok("Cobertura dos tópicos de relevância alta e altíssima (1 de 2 = 50%)", (await p.locator(".acp-kpis .sc-sub").innerText()).includes("50%"));
  ok("Sem data de prova: link «Definir em Configurações»", (await p.locator('.sc-prova [data-action="ir-config-prova"]').innerText()).includes("Definir em Configurações"));
  await p.locator('.sc-prova [data-action="ir-config-prova"]').click(); await p.waitForTimeout(1200);
  ok("Abre Configurações › Estudo, no campo da data da prova", await p.evaluate(() => { const el = document.querySelector("#cfg-prova"); const aba = el?.closest(".cfg-aba"); return !!el && aba && !aba.hidden; }));
  await ir(p, "diagnostico");
  await p.locator('[data-action="ir-config-metas"]').click(); await p.waitForTimeout(1200);
  ok("«Ajustar» das metas abre Configurações › Estudo com o foco na meta diária", await p.evaluate(() => document.activeElement?.id === "cfg-meta-dia-h"));
  ok("Prova sem data: sem erro de página", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ---------- 5. Histórico, «Ver mês», seletor de data, «Onde você mais erra» ----------
{
  const { ctx, p, erros } = await sessao();
  await ir(p, "diagnostico");
  await p.locator("#acp-sessoes > summary").click(); await p.waitForTimeout(300);
  ok("Abre nos últimos 7 dias e mostra a anotação na linha", (await p.locator('[data-action="periodo"][data-p="semana"]').getAttribute("aria-pressed")) === "true" && (await p.locator(".tabela-sessoes .sess-anot").count()) === 2);
  await p.locator('[data-action="periodo"][data-p="tudo"]').click(); await p.waitForTimeout(500);
  const total = await p.locator(".tabela-sessoes tbody tr.sess-row").count();
  await p.locator('[data-action="sess-filtros-toggle"]').click(); await p.waitForTimeout(300);
  await p.locator('[data-action="sess-anot"]').click(); await p.waitForTimeout(500);
  ok("«Com anotação» deixa só as 2 sessões anotadas", (await p.locator(".tabela-sessoes tbody tr.sess-row").count()) === 2 && (await p.locator(".sess-chip", { hasText: "Com anotação" }).count()) === 1, `${total} → 2`);
  await p.locator('[data-action="sess-anot"]').click(); await p.waitForTimeout(300);
  await p.locator('[data-action="sess-quest"]').click(); await p.waitForTimeout(500);
  const comQ = await p.evaluate(() => window.app.store.sessoesDetalhadas().filter((s) => (s.qAcertos || 0) + (s.qErros || 0) > 0).length);
  ok("«Com questões» filtra pelas sessões com questões", (await p.locator(".tabela-sessoes tbody tr.sess-row").count()) === comQ || (comQ === 0 && (await p.locator(".tabela-sessoes").count()) === 0), `${comQ}`);
  await p.locator('[data-action="sess-quest"]').click(); await p.waitForTimeout(300);
  // Seletor de data do app
  await p.locator('[data-action="sess-esc-ini"]').click(); await p.waitForTimeout(400);
  ok("«De» abre o seletor de data do app (mês navegável)", (await p.locator(".dp-modal .dp-dia").count()) >= 28 && (await p.locator('.dp-modal input[type="date"]').count()) === 0);
  await p.keyboard.press("ArrowLeft"); await p.keyboard.press("ArrowLeft"); await p.keyboard.press("Enter"); await p.waitForTimeout(600);
  const ini = await p.evaluate(() => { const x = new Date(); x.setDate(x.getDate() - 2); return `${String(x.getDate()).padStart(2, "0")}/${String(x.getMonth() + 1).padStart(2, "0")}/${x.getFullYear()}`; });
  ok("Teclado: ← ← Enter escolhe anteontem e vira filtro", (await p.locator(".sess-chip").first().innerText()).includes(ini), await p.locator(".sess-chip").first().innerText());
  await p.locator('[data-action="sess-esc-fim"]').click(); await p.waitForTimeout(400);
  await p.keyboard.press("Escape"); await p.waitForTimeout(400);
  ok("Esc fecha o seletor sem mudar nada", (await p.locator(".dp-modal").count()) === 0 && (await p.locator(".sess-chip").count()) === 1);
  await p.locator('[data-action="sess-limpar-tudo"]').first().click(); await p.waitForTimeout(400);
  // «Ver mês» → dia → histórico do dia
  await p.locator('[data-action="ver-mes"]').click(); await p.waitForTimeout(500);
  ok("«Ver mês» abre o calendário dentro da Constância", (await p.locator(".constancia-card #cal-container .cal-dia").count()) >= 28 && (await p.locator('[data-action="ver-mes"]').getAttribute("aria-expanded")) === "true");
  await p.locator(".constancia-card .cal-dia.tem").first().click(); await p.waitForTimeout(900);
  ok("Dia escolhido filtra o histórico (chip da data, bloco aberto)", (await p.locator("#acp-sessoes").evaluate((d) => d.open)) && (await p.locator(".sess-chip").count()) === 1 && (await p.locator('[data-action="limpar-dia"]').count()) === 1);
  await p.screenshot({ path: path.join(OUT, "v031-historico-1366.png") });
  // Onde você mais erra → caderno da disciplina
  await p.locator("#acp-disciplinas > summary").click(); await p.waitForTimeout(300);
  const disc = await p.locator(".fraco-item .fraco-nome").first().innerText();
  await p.locator(".fraco-item").first().click(); await p.waitForTimeout(1200);
  const filtro = await p.evaluate(() => document.querySelector("#content")?.innerText || "");
  ok("«Onde você mais erra» abre o caderno filtrado pela disciplina", /Caderno|erros/i.test(filtro) && filtro.includes(disc), disc);
  ok("Histórico: sem erro de página", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ---------- 6. Resumo da semana e «Explicar com IA» ----------
{
  const { ctx, p, erros } = await sessao();
  await ir(p, "diagnostico");
  const linhas = await p.locator(".acp-semana-linha dt").allInnerTexts();
  ok("Resumo: tempo, tarefas, questões, revisões, caderno, disciplinas e prova", ["Tempo", "Tarefas", "Questões", "Revisões", "Caderno de erros", "Disciplinas", "Prova"].every((x) => linhas.includes(x)), linhas.join(", "));
  await p.evaluate(() => { window.app.store.iaDisponivel = () => false; });
  await p.locator('[data-action="explicar-semana"]').click(); await p.waitForTimeout(700);
  ok("Sem IA: o resumo continua e o botão explica como conectar", (await p.locator(".acp-semana-lista").count()) === 1 && (await p.locator(".acp-semana-ia").count()) === 0);
  await p.keyboard.press("Escape"); await p.evaluate(() => document.querySelectorAll(".modal-overlay, .mm-overlay").forEach((o) => o.remove()));
  await p.evaluate(() => {
    const s = window.app.store;
    s.iaDisponivel = () => true;
    s.explicarSemanaIA = async () => ({ comentario: "Boa constância; faltam revisões.", ajustes: [{ texto: "Faça as revisões atrasadas amanhã.", onde: "revisoes" }, { texto: "Refaça os erros de Penal.", onde: "erros" }], descartados: 1 });
  });
  await p.locator('[data-action="explicar-semana"]').click(); await p.waitForTimeout(900);
  ok("Explicação: comentário, ajustes com link e aviso do que ficou de fora", (await p.locator(".acp-semana-ia-com").innerText()).includes("Boa constância") && (await p.locator(".acp-semana-ia-ajustes li").count()) === 2 && (await p.locator(".acp-semana-ia", { hasText: "1 sugestão ficou de fora" }).count()) === 1);
  ok("«O que a IA recebe?» diz que só as linhas do cartão vão", /exatamente as linhas deste cartão/.test(await p.locator(".acp-semana-ia-recebe").textContent()));
  await p.locator('.acp-semana-card').screenshot({ path: path.join(OUT, "v031-semana-ia-1366.png") });
  await p.locator('[data-action="semana-ir"]').first().click(); await p.waitForTimeout(900);
  ok("Link do ajuste leva às revisões", await p.evaluate(() => /Revis/.test(document.querySelector("#content h1")?.innerText || "")));
  ok("Semana: sem erro de página", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ---------- 7. Impressão ----------
{
  const { ctx, p, erros } = await sessao();
  await p.evaluate(() => { window.app.store.setConfig({ tema: "escuro" }); window.print = () => { window.__temaNoPrint = document.documentElement.getAttribute("data-tema"); window.__imprimiu = (window.__imprimiu || 0) + 1; }; });
  await ir(p, "diagnostico");
  await p.locator('[data-action="imprimir"]').click(); await p.waitForTimeout(600);
  ok("Janela de imprimir sem «Tela cheia» e com caixas de marcar do app", (await p.locator(".mm-overlay .mm-full").count()) === 0 && (await p.locator(".mm-overlay .imp-sec.escolha-check").count()) >= 8);
  const secoes = await p.locator(".mm-overlay .imp-chk").evaluateAll((cs) => cs.map((c) => c.value));
  ok("Seções oferecidas incluem «O que fazer agora» e o histórico com anotações, sem Flashcards/Comportamento vazios", secoes.includes("agora") && secoes.includes("sessoes") && !secoes.includes("flashcards") && !secoes.includes("comport"), secoes.join(","));
  await p.locator(".mm-overlay .imp-go").click(); await p.waitForTimeout(900);
  const pa = await p.evaluate(() => {
    const a = document.getElementById("print-area");
    const h2 = [...a.querySelectorAll(".print-sec > h2")].map((h) => h.textContent.trim());
    return {
      h2,
      botoes: a.querySelectorAll("button, select, input, .info-dica, .sort-ar").length,
      graf: a.querySelectorAll("img.print-graf").length,
      svgsGraf: a.querySelectorAll("svg.grafico-svg, svg.donut-svg").length,
      discs: a.querySelectorAll(".disc-card").length,
      volume: (a.innerText.match(/Volume por tipo/gi) || []).length,
      kpis: a.querySelectorAll(".acp-kpis").length,
      anot: a.querySelectorAll(".sess-anot").length,
      stagger: a.querySelectorAll(".stagger").length,
      setas: a.querySelectorAll(".agora-ir, .fraco-ir").length,
      toque: /Toque numa disciplina/.test(a.innerText),
      // a imagem da rosca não pode levar a opacidade 0 do 1º quadro da animação
      roscaOpaca: [...a.querySelectorAll("img.print-graf")].filter((i) => i.src.includes("viewBox%3D%220%200%20160%20160%22")).every((i) => /^<svg[^>]*style="[^"]*opacity: 1[;"]/.test(decodeURIComponent(i.src.split(",")[1]))),
      nRosca: [...a.querySelectorAll("img.print-graf")].filter((i) => i.src.includes("viewBox%3D%220%200%20160%20160%22")).length,
    };
  });
  const nDisc = await p.evaluate(() => window.app.store.diagnostico().porDisciplina.length);
  ok("Cada seção sai uma vez (sem repetição)", pa.h2.length === new Set(pa.h2.map((h) => h.split(" (")[0].split(" · ")[0])).size && pa.volume === 1 && pa.kpis === 1, pa.h2.join(" | "));
  ok("Nenhum controle no papel (botões, campos, «i», setas)", pa.botoes === 0, `${pa.botoes}`);
  ok("Gráficos como imagem (tempo, ritmo, rosca)", pa.graf >= 3 && pa.svgsGraf === 0, `${pa.graf} imagens`);
  ok("Cartões por disciplina saem todos, sem animação pendente", pa.discs === nDisc && pa.stagger === 0, `${pa.discs}/${nDisc}`);
  ok("Anotações saem no histórico", pa.anot >= 1, `${pa.anot}`);
  ok("Rosca no papel visível (sem a opacidade 0 da animação de entrada)", pa.nRosca === 1 && pa.roscaOpaca, `${pa.nRosca}`);
  ok("Sem setas de ação nem instrução de toque no papel", pa.setas === 0 && !pa.toque, `${pa.setas}`);
  ok("Papel no tema claro e volta ao escuro depois", (await p.evaluate(() => window.__temaNoPrint)) === "claro" && (await p.evaluate(() => new Promise((r) => setTimeout(() => r(document.documentElement.getAttribute("data-tema")), 1700)))) === "escuro");
  await p.emulateMedia({ media: "print" });
  await p.pdf({ path: path.join(OUT, "v031-impressao.pdf"), format: "A4", printBackground: true });
  await p.emulateMedia({ media: "screen" });
  ok("Impressão: sem erro de página", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ---------- 8. Celular ----------
for (const w of [390, 360]) {
  const { ctx, p, erros } = await sessao({ w, h: 800 });
  await ir(p, "diagnostico");
  await p.evaluate(() => document.querySelectorAll(".acp-bloco").forEach((d) => (d.open = true))); await p.waitForTimeout(500);
  const med = await p.evaluate(() => {
    const c = document.querySelector("#content");
    const vaza = [...c.querySelectorAll(".acp-kpis *, .agora-card *, .acp-semana-card *, .acp-bloco-sum *, .sess-cab *")].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1 && !e.closest(".tab-scroll")).map((e) => e.className || e.tagName).slice(0, 5);
    const k = [...document.querySelectorAll(".acp-kpis > *")].map((e) => Math.round(e.getBoundingClientRect().left));
    return { vaza, colunas: new Set(k).size, larg: c.scrollWidth <= c.clientWidth + 1 };
  });
  ok(`${w}: indicadores em 2 colunas e nada vaza para a direita`, med.colunas === 2 && med.vaza.length === 0 && med.larg, med.vaza.join(", "));
  const linhaSeg = await p.evaluate(() => [...document.querySelectorAll(".seg-linha")].every((s) => new Set([...s.children].map((b) => Math.round(b.getBoundingClientRect().top))).size === 1));
  ok(`${w}: segmentos de período numa linha só`, linhaSeg);
  // Rótulos dos eixos (fonte 16 no celular) dentro do desenho: nada cortado à esquerda nem à direita.
  const corte = await p.evaluate(() => [...document.querySelectorAll("svg.grafico-svg")].flatMap((svg) => {
    const r = svg.getBoundingClientRect();
    return [...svg.querySelectorAll("text.g-eixo")].filter((t) => { const b = t.getBoundingClientRect(); return b.width && (b.left < r.left - 0.5 || b.right > r.right + 0.5); }).map((t) => t.textContent);
  }));
  ok(`${w}: rótulos dos eixos dos gráficos sem corte`, corte.length === 0, corte.slice(0, 5).join(", "));
  ok(`${w}: sem erro de página`, erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

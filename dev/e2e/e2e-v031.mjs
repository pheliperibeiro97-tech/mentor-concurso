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
// 9. Revisão 2: semana de segunda a domingo (resumo, comparação e gráficos, com sessões no
//    domingo e na segunda); gráfico abre em 7 dias e respeita a escolha; tarefas com denominador
//    «até hoje» e futuras à parte; o texto da IA é o que o cartão mostra; seletor de data com
//    limites (hoje fora do intervalo, setas e PageUp/PageDown nos limites).
// 10. Compartilhados: impressão no tema claro em outras telas (Planejamento, Caderno de erros) e
//     caixas de marcar do app em escolherTopicos e escolherVarios (clique, Espaço, foco).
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
  ok("«O que a IA recebe?» diz que vai exatamente o que o cartão mostra", /exatamente o que este cartão mostra/.test(await p.locator(".acp-semana-ia-recebe").textContent()));
  // O texto enviado à IA (textoResumoSemana) não traz nada que o cartão não mostre.
  const envio = await p.evaluate(async () => {
    const m = await import("/src/resumo-semana.js");
    const r = window.app.store.resumoSemana();
    const card = document.querySelector(".acp-semana-card").textContent.replace(/\s+/g, " ");
    const titulo = document.querySelector(".acp-semana-datas").textContent.trim();
    const texto = m.textoResumoSemana(r);
    const pedacos = [m.periodoSemana(r), ...m.linhasResumoSemana(r).flatMap((l) => [l.rot, l.txt, l.det, l.semDia].filter(Boolean))];
    const faltam = pedacos.filter((x) => !card.includes(x));
    // cada linha do texto é montada só com esses pedaços
    const sobra = texto.split("\n").map((l, i) => (i === 0 ? l.replace("Sua semana: " + m.periodoSemana(r) + ".", "") : pedacos.reduce((acc, x) => acc.replace(x, ""), l).replace(/^- : ?\(?\)?\.?$|[-:().;\s]/g, ""))).filter(Boolean);
    return { faltam, sobra, titulo, per: m.periodoSemana(r), dia: r.diaDaSemana };
  });
  ok("Texto da IA = o que o cartão mostra (período com o dia da semana no título)", envio.faltam.length === 0 && envio.sobra.length === 0 && envio.titulo === envio.per && envio.per.includes(`${envio.dia}º dia de 7`), JSON.stringify({ f: envio.faltam, s: envio.sobra, t: envio.titulo }));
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

// ---------- 9. Revisão 2 ----------
{
  const { ctx, p, erros } = await sessao();
  // 9a. Semana de segunda a domingo: sessões no domingo (semana anterior) e na segunda.
  const sem = await p.evaluate(() => {
    const s = window.app.store, st = s.get();
    const pad = (n) => String(n).padStart(2, "0");
    const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const soma = (x, n) => { const [a, m, d] = x.split("-").map(Number); return iso(new Date(a, m - 1, d + n)); };
    const hoje = iso(new Date());
    const dow = new Date().getDay();
    const segunda = soma(hoje, -((dow + 6) % 7));
    const domingo = soma(segunda, -1);
    const top = st.topicos[0].id;
    const medir = () => {
      const tps = s.tempoPorSemana(2), acs = s.acuraciaPorSemana(2);
      return {
        tpIni: tps.map((x) => x.inicio), tp: tps.map((x) => x.tempoSeg), ac: acs.map((x) => x.total),
        res: s.resumoSemana(hoje).tempoSeg, cmp: s.comparativoSemana(hoje).atual.tempoSeg, cmpQ: s.comparativoSemana(hoje).atual.questoes,
        resDom: s.resumoSemana(domingo).tempoSeg, resDomIni: s.resumoSemana(domingo).ini, cmpDom: s.comparativoSemana(domingo).atual.tempoSeg,
        meta: s.metas().feitoSemanaMin,
      };
    };
    const antes = medir();
    const novas = [
      { id: "e2e-dom", data: domingo + "T12:00:00.000Z", tempoSeg: 600, topicoId: top, qAcertos: 1, qErros: 0, fase: "estudo" },
      { id: "e2e-seg", data: segunda + "T12:00:00.000Z", tempoSeg: 1200, topicoId: top, qAcertos: 0, qErros: 2, fase: "estudo" },
    ];
    st.sessoes.push(...novas);
    const depois = medir();
    st.sessoes.splice(st.sessoes.length - 2, 2);
    const d = (k, i) => (i == null ? depois[k] - antes[k] : depois[k][i] - antes[k][i]);
    return { segunda, domingo, tpIni: depois.tpIni, dTp: [d("tp", 0), d("tp", 1)], dAc: [d("ac", 0), d("ac", 1)], dRes: d("res"), dCmp: d("cmp"), dCmpQ: d("cmpQ"), dResDom: d("resDom"), resDomIni: depois.resDomIni, dCmpDom: d("cmpDom"), dMeta: d("meta") };
  });
  ok("Gráfico semanal: semanas começam na segunda; domingo fica na semana anterior", sem.tpIni[1] === sem.segunda && sem.dTp[1] === 1200 && sem.dTp[0] === 600, JSON.stringify(sem));
  ok("Desempenho por semana: mesma divisão (domingo na anterior, segunda na atual)", sem.dAc[1] === 2 && sem.dAc[0] === 1, JSON.stringify(sem.dAc));
  ok("Resumo, comparação e meta da semana contam a segunda e não o domingo", sem.dRes === 1200 && sem.dCmp === 1200 && sem.dCmpQ === 2 && sem.dMeta === 20, JSON.stringify(sem));
  ok("Visto num domingo: a semana é a de segunda a domingo que termina nele", sem.dResDom === 600 && sem.dCmpDom === 600 && sem.resDomIni === (() => { const [a, m, d] = sem.segunda.split("-").map(Number); const x = new Date(a, m - 1, d - 7); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; })(), JSON.stringify(sem));

  // 9b. Tarefas: denominador até hoje; futuras não são atraso.
  const tar = await p.evaluate(async () => {
    const s = window.app.store, st = s.get();
    const pad = (n) => String(n).padStart(2, "0");
    const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const soma = (x, n) => { const [a, m, d] = x.split("-").map(Number); return iso(new Date(a, m - 1, d + n)); };
    const hoje = iso(new Date());
    const segunda = soma(hoje, -((new Date().getDay() + 6) % 7));
    const quarta = soma(segunda, 2);
    const antes = s.resumoSemana(quarta).tarefas;
    const mk = (data, concluida) => ({ id: "e2e-t-" + data + concluida, titulo: "Tarefa e2e", data, concluida, categoria: "estudo", ordem: 999 });
    const novas = [mk(segunda, false), mk(quarta, false), mk(soma(segunda, 4), false), mk(soma(segunda, 5), true)];
    st.missoes.push(...novas);
    const r = s.resumoSemana(quarta);
    const depois = r.tarefas;
    const m = await import("/src/resumo-semana.js");
    const linha = m.linhasResumoSemana(r).find((l) => l.k === "tarefas");
    st.missoes.splice(st.missoes.length - 4, 4);
    const d = (k) => depois[k] - antes[k];
    return { d: { prev: d("previstasAteHoje"), atr: d("atrasadas"), hoje: d("paraHoje"), fut: d("futuras"), adi: d("adiantadas"), conc: d("concluidasAteHoje") }, depois, linha };
  });
  ok("Tarefas: previstas até hoje, atrasadas (dias anteriores), para hoje, futuras e adiantadas separadas", tar.d.prev === 2 && tar.d.atr === 1 && tar.d.hoje === 1 && tar.d.fut === 1 && tar.d.adi === 1 && tar.d.conc === 0, JSON.stringify(tar.d));
  ok("Linha de tarefas: denominador «até hoje» e futuras à parte", /^\d+ de \d+ concluídas? \(previstas? até hoje\)$/.test(tar.linha.txt) && tar.linha.det.includes(`${tar.depois.futuras} nos próximos dias`) && (tar.depois.atrasadas > 0) === !!tar.linha.alerta, `${tar.linha.txt} | ${tar.linha.det}`);

  // 9c. Gráfico abre em 7 dias; respeita a escolha; 14 antigo sem marca vira 7.
  await ir(p, "diagnostico");
  await p.locator("#acp-evolucao > summary").click(); await p.waitForTimeout(300);
  const pressed = async () => p.locator('[data-action="hist-periodo"][aria-pressed="true"]').getAttribute("data-v");
  ok("Gráfico «Tempo em foco» abre em 7 dias", (await pressed()) === "7", await pressed());
  const cfgs = [];
  for (const [cfg, esperado] of [[{ histPeriodo: 14, histPeriodoEscolhido: false }, "7"], [{ histPeriodo: 30, histPeriodoEscolhido: false }, "30"], [{ histPeriodo: 14, histPeriodoEscolhido: true }, "14"]]) {
    await p.evaluate((c) => window.app.store.setConfig(c), cfg); await p.waitForTimeout(500);
    if (!(await p.locator("#acp-evolucao").evaluate((d) => d.open))) { await p.locator("#acp-evolucao > summary").click(); await p.waitForTimeout(300); }
    cfgs.push(`${JSON.stringify(cfg)}→${await pressed()}`);
    if ((await pressed()) !== esperado) cfgs.push("ERRO");
  }
  ok("Preferência: 14 antigo sem escolha → 7; 30 salvo e 14 escolhido são mantidos", !cfgs.includes("ERRO"), cfgs.join(" "));
  await p.locator('[data-action="hist-periodo"][data-v="14"]').click(); await p.waitForTimeout(500);
  ok("Escolher no gráfico grava a marca de escolha", await p.evaluate(() => window.app.store.get().config.histPeriodo === 14 && window.app.store.get().config.histPeriodoEscolhido === true));

  // 9d. Seletor de data com limites.
  await p.locator("#acp-sessoes > summary").click(); await p.waitForTimeout(300);
  if (!(await p.locator(".sess-filtros-painel").isVisible().catch(() => false))) { await p.locator('[data-action="sess-filtros-toggle"]').click(); await p.waitForTimeout(300); }
  const hojeISO = await p.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; });
  const somaISO = (x, n) => { const [a, m, d] = x.split("-").map(Number); const y = new Date(a, m - 1, d + n); return `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`; };
  // De = hoje + 3 (pelo teclado)
  await p.locator('[data-action="sess-esc-ini"]').click(); await p.waitForTimeout(400);
  for (let i = 0; i < 3; i++) await p.keyboard.press("ArrowRight");
  await p.keyboard.press("Enter"); await p.waitForTimeout(600);
  const min = somaISO(hojeISO, 3);
  // Até: min = De; hoje fica fora do intervalo
  await p.locator('[data-action="sess-esc-fim"]').click(); await p.waitForTimeout(400);
  const focoDp = () => p.evaluate(() => { const a = document.activeElement; return a && a.matches(".dp-dia") ? { d: a.getAttribute("data-d"), dis: a.disabled } : { d: null, tag: a && a.className }; });
  const f0 = await focoDp();
  ok("Hoje fora do intervalo: o foco começa no 1º dia válido (De), não num dia desativado", f0.d === min && !f0.dis, JSON.stringify(f0));
  ok("Hoje fora do intervalo: «Hoje» desativado", await p.locator('.dp-modal [data-x="hoje"]').isDisabled());
  await p.keyboard.press("ArrowLeft"); await p.keyboard.press("ArrowUp"); await p.keyboard.press("PageUp");
  const f1 = await focoDp();
  ok("←, ↑ e PageUp não passam do limite inferior: foco fica no limite", f1.d === min && !f1.dis, JSON.stringify(f1));
  await p.keyboard.press("ArrowRight");
  const f2 = await focoDp();
  ok("Depois do limite, → segue navegando", f2.d === somaISO(min, 1), JSON.stringify(f2));
  await p.keyboard.press("Enter"); await p.waitForTimeout(600);
  const max = somaISO(min, 1);
  // De de novo: max = Até
  await p.locator('[data-action="sess-esc-ini"]').click(); await p.waitForTimeout(400);
  for (let i = 0; i < 9; i++) await p.keyboard.press("ArrowRight");
  await p.keyboard.press("PageDown"); await p.keyboard.press("ArrowDown");
  const f3 = await focoDp();
  ok("→, ↓ e PageDown não passam do limite superior: foco fica em Até", f3.d === max && !f3.dis, JSON.stringify(f3));
  const navProx = await p.locator('.dp-modal .dp-nav[data-nav="1"]').isDisabled();
  ok("Botão de próximo mês desativado quando o mês de Até já está à vista", navProx === (max.slice(0, 7) === f3.d.slice(0, 7)));
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  await p.locator('.dp-modal').count().then((n) => ok("Esc fecha o seletor com limites", n === 0));
  ok("Revisão 2: sem erro de página", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ---------- 10. Componentes compartilhados fora do Acompanhamento ----------
// imprimir() força o tema claro em TODAS as telas; as caixas de marcar do app valem em todas as
// janelas de múltipla escolha (escolherTopicos, escolherVarios).
for (const tema of ["escuro", "claro"]) {
  const { ctx, p, erros } = await sessao();
  await p.evaluate((t) => {
    window.app.store.setConfig({ tema: t }); document.documentElement.setAttribute("data-tema", t);
    window.print = () => { window.__impr = { tema: document.documentElement.getAttribute("data-tema"), conteudo: (document.getElementById("print-area")?.innerText || "").length }; };
  }, tema);
  // Planejamento: imprime direto
  await ir(p, "planejamento");
  // Cronograma (menu ⋯ da agenda) → «Imprimir / PDF»
  await p.evaluate(() => { window.__impr = null; document.querySelector('#content [data-action="exp-crono-print"]').click(); });
  await p.waitForTimeout(500);
  if (await p.locator(".op-impressao").count()) { await p.locator('.op-impressao [data-x="ok"]').click(); await p.waitForTimeout(600); }
  const pl = await p.evaluate(() => window.__impr);
  await p.emulateMedia({ media: "print" });
  if (tema === "escuro") await p.pdf({ path: path.join(OUT, "v031-planejamento-impressao-de-escuro.pdf"), format: "A4", printBackground: true });
  await p.emulateMedia({ media: "screen" });
  const volta = await p.evaluate(() => new Promise((r) => setTimeout(() => r(document.documentElement.getAttribute("data-tema")), 1700)));
  ok(`Planejamento (app no ${tema}): papel no claro, com conteúdo, e o tema volta`, pl && pl.tema === "claro" && pl.conteudo > 50 && volta === tema, JSON.stringify({ pl, volta }));
  // Caderno de erros: janela de opções → imprime
  await ir(p, "erros");
  await p.evaluate(() => { window.__impr = null; document.querySelector('#content [data-action="imprimir"]').click(); });
  await p.waitForTimeout(500);
  if (await p.locator(".op-impressao").count()) {
    await p.locator('.op-impressao [data-x="ok"]').click(); await p.waitForTimeout(600);
    const er = await p.evaluate(() => window.__impr);
    const volta2 = await p.evaluate(() => new Promise((r) => setTimeout(() => r(document.documentElement.getAttribute("data-tema")), 1700)));
    ok(`Caderno de erros (app no ${tema}): papel no claro e o tema volta`, er && er.tema === "claro" && er.conteudo > 20 && volta2 === tema, JSON.stringify({ er, volta2 }));
  } else ok(`Caderno de erros (app no ${tema}): janela de opções abre`, false);
  // Caixas do app: escolherTopicos (lista agrupada) e escolherVarios (lista simples)
  for (const [nome, abrir] of [
    ["escolherTopicos", () => import("/src/ui.js").then((ui) => { window.__res = ui.escolherTopicos(window.app.store.get(), "Tópicos para teste", {}); })],
    ["escolherVarios", () => import("/src/ui.js").then((ui) => { window.__res = ui.escolherVarios("Escolha um ou mais", [{ value: "a", label: "Primeira opção" }, { value: "b", label: "Segunda opção" }, { value: "c", label: "Terceira opção" }]); })],
  ]) {
    await p.evaluate(abrir); await p.waitForTimeout(600);
    // escolherTopicos abre com as disciplinas recolhidas: abre a 1ª pelo título, como o usuário
    if (await p.locator(".modal-overlay .escolha-grupo > summary").count()) { await p.locator(".modal-overlay .escolha-grupo > summary").first().click(); await p.waitForTimeout(250); }
    const cx = await p.evaluate(() => {
      const ins = [...document.querySelectorAll(".modal-overlay .escolha-check input[type=checkbox]")];
      const vis = ins.filter((i) => i.offsetParent !== null);
      const cs = vis[0] ? getComputedStyle(vis[0]) : null;
      return { n: vis.length, app: !!cs && cs.appearance === "none" && cs.webkitAppearance === "none" };
    });
    // clique e teclado (Espaço) marcam
    const caixas = p.locator(".modal-overlay .escolha-check input[type=checkbox]:visible");
    await caixas.nth(0).click(); await p.waitForTimeout(150);
    await caixas.nth(1).focus(); await p.keyboard.press("Space"); await p.waitForTimeout(150);
    const est = await p.evaluate(() => {
      const vis = [...document.querySelectorAll(".modal-overlay .escolha-check input[type=checkbox]")].filter((i) => i.offsetParent !== null);
      const foc = document.activeElement;
      return { a: vis[0].checked, b: vis[1].checked, anel: foc && getComputedStyle(foc).boxShadow !== "none", bg: getComputedStyle(vis[0]).backgroundColor };
    });
    await p.locator(".modal-overlay").last().screenshot({ path: path.join(OUT, `v031-${nome}-${tema}.png`) });
    await p.locator('.modal-overlay [data-v="confirmar"]').last().click(); await p.waitForTimeout(500);
    const val = await p.evaluate(() => window.__res);
    ok(`${nome} (${tema}): caixas do app, clique e Espaço marcam, foco visível, devolve a escolha`, cx.n >= 2 && cx.app && est.a && est.b && est.anel && Array.isArray(val) && val.length === 2, JSON.stringify({ cx, est, val }));
  }
  ok(`Compartilhados (${tema}): sem erro de página`, erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

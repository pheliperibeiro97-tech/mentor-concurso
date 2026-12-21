// Ponta a ponta: TELA NOVA DO MENTOR (v2 dos wireframes, 09/12/2026). node e2e-tela-mentor.mjs <saida>
// Data fixa (quarta, 9/12/2026, 10h) e IA simulada. Cobre: início conciso com amostras e
// «Como calculo»; chat fechado até «Conversar sobre este plano»; «Ajustar» com menu ⋯ (tirar,
// desfazer, mudar o dia, pedir outra, Esc e toque fora); confirmação com destinos, «Voltar e
// ajustar» e Esc sem gravar; aplicar de verdade (dia, tempo, itens tirados, baralho); baralho a
// escolher com várias disciplinas e sem tópico (inclusive «Outro…»); falha dita pelo nome; a
// proposta só vai ao chat com a etiqueta ativa; check-in no Hoje (ação, dispensar, não mostrar
// mais, religar); pouca amostra; sem IA; celular 390 e 360 sem transbordo.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popularMentor } from "./popular-mentor.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const DATA = "2026-12-09T10:00:00";
const pedidos = []; // corpos enviados à IA simulada

async function sessao({ w = 1366, h = 900, pop = {}, ia = true } = {}) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("tm-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (u.startsWith("https://generativelanguage.googleapis.com/")) {
      const corpo = r.request().postData() || "";
      pedidos.push({ u, corpo });
      const json = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }] }) });
      if (/ROTEADOR de comandos/.test(corpo)) return json({ acao: null });
      if (/pediu OUTRA opção/.test(corpo)) return json({ frente: "Frente nova, trocada pela IA", verso: "Verso novo", topico: "Prescrição e decadência" });
      if (u.includes("streamGenerateContent")) return r.fulfill({ status: 200, contentType: "text/event-stream", body: `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "Resposta simulada." }] } }] })}\n\n` }).catch(() => {});
      return json({});
    }
    return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  });
  await ctx.clock.install({ time: new Date(DATA) });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2200);
  await popularMentor(p, pop);
  await p.evaluate((ia) => { const st = window.app.store; st.chatLimpar(); st.setConfig(ia ? { iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "" } : { iaProvider: "offline", iaKey: "" }); }, ia);
  return { ctx, p, erros };
}
const st = (p, fn, arg) => p.evaluate(fn, arg);
const ir = async (p, rota) => { await p.evaluate((r) => window.app.navigate(r), rota); await p.waitForTimeout(500); };
const txt = (p, sel) => p.locator(sel).first().innerText().then((t) => t.replace(/\s+/g, " ").trim()).catch(() => "");
const transborda = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const contar = (p) => st(p, () => { const s = window.app.store.get(); return { m: s.missoes.filter((x) => x.origem === "mentor").length, f: s.flashcards.length, q: s.questoes.length, r: s.resumos.length, e: (window.app.store.cadernoErros() || []).length, i: s.indicacoes.length }; });

// ---------- 1. Início, ajustar, confirmar e aplicar (1366) ----------
{
  const { ctx, p, erros } = await sessao();
  await ir(p, "mentor");
  ok("chat fechado ao abrir o Mentor (sem coluna ancorada)", await st(p, () => { const c = document.getElementById("chat-panel"); return c.classList.contains("oculto") && !c.classList.contains("ancorado"); }));
  ok("subtítulo com a data da proposta e quando atualiza (análise diária)", (await txt(p, ".mt-sub")) === "Proposta de segunda, 7/12 · atualizo sozinho hoje", await txt(p, ".mt-sub"));
  const ind = await p.locator(".mt-ind > div").allInnerTexts();
  ok("acerto com a amostra: 61% em 119 questões", /61%/.test(ind[1]) && /em 119 questões/.test(ind[1]), ind[1].replace(/\n/g, " | "));
  ok("revisões vencidas: 3, a mais antiga desde quinta", /^Revisões vencidas\n3\na mais antiga desde quinta/.test(ind[2]), ind[2].replace(/\n/g, " | "));
  ok("tempo na semana com a meta e o dia", /2h15min de 10h/.test(ind[0]) && /23% da meta · 3º dia de 7/.test(ind[0]), ind[0].replace(/\n/g, " | "));
  ok("tendência: comparação e amostras à vista", (await txt(p, ".mt-tend-t")) === "Direito Constitucional caiu de 66% para 55%" && (await txt(p, ".mt-tend small")) === "55% em 49 questões (26/11 a 09/12) · 66% em 38 (12/11 a 25/11)", await txt(p, ".mt-tend small"));
  ok("«Como calculo» começa recolhido", !(await p.locator(".mt-como").evaluate((d) => d.open)) && !(await p.locator(".mt-como p").isVisible()));
  await p.click(".mt-como summary");
  ok("«Como calculo» abre com os critérios", /10 questões ou mais em cada quinzena e diferença de 10 pontos ou mais/.test(await txt(p, ".mt-como p")) && /30 questões ou mais/.test(await txt(p, ".mt-como p")));
  ok("proposta: 14 itens, composição e três prioridades", (await txt(p, ".mt-prop-cab .small")) === "14 itens" && (await txt(p, ".mt-cont")) === "5 tarefas · 4 flashcards · 2 questões · 1 resumo · 1 anotação · 1 leitura" && (await p.locator(".mt-pri li").count()) === 3);
  ok("prioridade com título e motivo, sem botões", /Reforçar Controle de constitucionalidade\nacerto caiu mais de 10 pontos/.test(await p.locator(".mt-pri li").first().innerText()) && (await p.locator(".mt-pri button").count()) === 0);
  ok("sem a lista inteira nem caixas de marcar no início", (await p.locator(".mt-it, input.ap").count()) === 0);
  ok("análise completa recolhida", (await p.locator("details.mt-leve").count()) === 1 && !(await p.locator("details.mt-leve").evaluate((d) => d.open)));
  ok("Mentor: nada de «Mentor sugere»", !/Mentor sugere/.test(await p.locator("#content").innerText()));

  // Ajustar
  await p.click('[data-action="mt-ajustar"]'); await p.waitForTimeout(300);
  ok("«Ver e ajustar» abre a lista com 14 itens", (await txt(p, "h1")) === "Ajustar a proposta" && (await p.locator(".mt-it").count()) === 14 && /14 de 14 itens entram/.test(await txt(p, ".page-head .sub")));
  await p.click('.mt-it[data-k="missoes:1"] [data-action="mt-menu"]'); await p.waitForTimeout(250);
  ok("⋯ abre o menu com as três ações e o foco no primeiro", (await p.locator(".mt-menu button").allInnerTexts()).join("|") === "Mudar o dia|Pedir outra|Tirar da proposta" && (await st(p, () => document.activeElement.textContent.trim())) === "Mudar o dia" && (await p.locator('.mt-it[data-k="missoes:1"] [data-action="mt-menu"]').getAttribute("aria-expanded")) === "true");
  await p.keyboard.press("Escape"); await p.waitForTimeout(250);
  ok("Esc fecha o menu e o foco volta ao ⋯", (await p.locator(".mt-menu").count()) === 0 && (await st(p, () => document.activeElement.getAttribute("data-k"))) === "missoes:1");
  await p.click('.mt-it[data-k="missoes:1"] [data-action="mt-menu"]'); await p.waitForTimeout(200);
  await p.click("h1"); await p.waitForTimeout(250);
  ok("toque fora fecha o menu", (await p.locator(".mt-menu").count()) === 0);
  await p.click('.mt-it[data-k="missoes:1"] [data-action="mt-menu"]'); await p.click('.mt-menu [data-action="mt-tirar"]'); await p.waitForTimeout(300);
  ok("tirar: item riscado, «Desfazer» com foco, 13 de 14", (await p.locator('.mt-it.fora[data-k="missoes:1"]').count()) === 1 && (await st(p, () => document.activeElement.textContent.trim())) === "Desfazer" && /13 de 14 itens entram/.test(await txt(p, ".page-head .sub")));
  await p.click('.mt-it[data-k="missoes:1"] [data-action="mt-desfazer"]'); await p.waitForTimeout(250);
  ok("«Desfazer» devolve o item", (await p.locator(".mt-it.fora").count()) === 0);
  await p.click('.mt-it[data-k="missoes:1"] [data-action="mt-menu"]'); await p.click('.mt-menu [data-action="mt-tirar"]'); await p.waitForTimeout(250);
  // Mudar o dia
  await p.click('.mt-it[data-k="missoes:0"] [data-action="mt-menu"]'); await p.click('.mt-menu [data-action="mt-dia"]'); await p.waitForTimeout(250);
  const dias = await p.locator(".mt-dias [role=radio]").allInnerTexts();
  ok("«Mudar o dia»: sem dia e os sete próximos, com o atual marcado", dias.join("|") === "Sem dia|Hoje 9/12|Qui 10/12|Sex 11/12|Sáb 12/12|Dom 13/12|Seg 14/12|Ter 15/12" && (await txt(p, '.mt-dias [aria-checked="true"]')) === "Hoje 9/12", dias.join("|"));
  await p.click('.mt-dias [data-dia="2026-12-11"]'); await p.waitForTimeout(250);
  ok("tarefa mudou para sexta", /^Sex 11\/12 · Controle de constitucionalidade: teoria · 50 min/.test(await txt(p, '.mt-it[data-k="missoes:0"] b')), await txt(p, '.mt-it[data-k="missoes:0"] b'));
  // Pedir outra
  const n0 = pedidos.length;
  await p.click('.mt-it[data-k="flashcards:0"] [data-action="mt-menu"]'); await p.click('.mt-menu [data-action="mt-trocar"]');
  await p.waitForFunction(() => /Frente nova/.test(document.querySelector('.mt-it[data-k="flashcards:0"] b')?.textContent || ""), null, { timeout: 15000 }).catch(() => {});
  const pedido = pedidos.slice(n0).find((x) => /pediu OUTRA/.test(x.corpo));
  ok("«Pedir outra» troca o item pela IA", (await txt(p, '.mt-it[data-k="flashcards:0"] b')) === "Frente nova, trocada pela IA" && !!pedido && /Prescrição sintética 1/.test(pedido.corpo));
  const aj = await st(p, () => window.app.store.get().config.mentorPlano.ajustes);
  ok("ajustes gravados na proposta (sobrevivem à navegação)", aj.fora["missoes:1"] === true && aj.dias["missoes:0"] === "2026-12-11");
  ok("barra: «Revisar e aplicar 13 itens…»", (await txt(p, '.mt-barra [data-action="mt-revisar"]')) === "Revisar e aplicar 13 itens…");
  await p.screenshot({ path: `${OUT}/tm-ajustar-1366.png`, fullPage: true });

  // Confirmação: nada grava antes de «Aplicar»
  const antes = await contar(p);
  await p.click('.mt-barra [data-action="mt-revisar"]'); await p.waitForTimeout(350);
  const conf = await p.locator(".mt-conf-l li").allInnerTexts();
  ok("confirmação: «Aplicar 13 itens?» com uma linha por destino", (await txt(p, ".mt-conf-t")) === "Aplicar 13 itens?" && conf.length === 6, conf.map((x) => x.split("\n")[0]).join(" | "));
  ok("Planejamento: 4 tarefas, dias e tempo", /Planejamento\n4 tarefas\nqui 10\/12 a sáb 12\/12 · 2h10 no total/.test(conf[0]), conf[0].replace(/\n/g, " | "));
  ok("flashcards de uma disciplina: o baralho dela, dito", /^Flashcards · Direito Civil\n4\nbaralho da disciplina do tópico “Prescrição e decadência”, de onde saem$/.test(conf[1]), conf[1].replace(/\n/g, " | "));
  ok("diz que aplicar não envia nada ao Google", /aplicar não envia nada ao Google/.test(await txt(p, ".mt-conf-n")));
  ok("foco preso na janela", await st(p, () => !!document.activeElement.closest(".mt-conf")));
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  ok("Esc fecha sem gravar nada", (await p.locator(".mt-conf").count()) === 0 && JSON.stringify(await contar(p)) === JSON.stringify(antes));
  await p.click('.mt-barra [data-action="mt-revisar"]'); await p.waitForTimeout(300);
  await p.click('.mt-conf [data-c="ajustar"]'); await p.waitForTimeout(300);
  ok("«Voltar e ajustar» volta à lista, sem perder nada e sem gravar", (await txt(p, "h1")) === "Ajustar a proposta" && (await p.locator(".mt-it.fora").count()) === 1 && JSON.stringify(await contar(p)) === JSON.stringify(antes));
  await p.click('.mt-barra [data-action="mt-revisar"]'); await p.waitForTimeout(300);
  await p.click('.mt-conf [data-c="aplicar"]'); await p.waitForTimeout(600);
  const depois = await contar(p);
  ok("aplicar cria 13 itens nos destinos", depois.m - antes.m === 4 && depois.f - antes.f === 4 && depois.q - antes.q === 2 && depois.r - antes.r === 1 && depois.e - antes.e === 1 && depois.i - antes.i === 1, JSON.stringify({ antes, depois }));
  const ms = await st(p, () => window.app.store.get().missoes.filter((x) => x.origem === "mentor").map((x) => ({ t: x.titulo, d: x.data, e: x.estimMin })));
  ok("tarefas com o dia escolhido e o tempo; a tirada não entra", ms.find((x) => /teoria/.test(x.t)).d === "2026-12-11" && ms.find((x) => /teoria/.test(x.t)).e === 50 && !ms.some((x) => /Simulado curto/.test(x.t)) && ms.find((x) => /Direitos fundamentais/.test(x.t)).d === "2026-12-10", JSON.stringify(ms));
  const fcs = await st(p, () => { const s = window.app.store.get(); const civ = s.disciplinas.find((d) => d.nome === "Direito Civil").id; return s.flashcards.slice(-4).map((f) => ({ f: f.frente, ok: f.disciplinaId === civ, sel: f.selo })); });
  ok("flashcards no baralho de Civil, com o item trocado e selo de origem", fcs.every((x) => x.ok && x.sel === "amarelo") && fcs[0].f === "Frente nova, trocada pela IA", JSON.stringify(fcs));
  ok("proposta encerrada e resultado na tela", (await st(p, () => window.app.store.get().config.mentorPlano)) === null && /13 itens aplicados\. 4 em Planejamento · 4 em Flashcards · Direito Civil/.test(await txt(p, ".mt-resultado")), await txt(p, ".mt-resultado"));
  ok("histórico: tarefa tirada registrada como não seguida", await st(p, () => { const r = window.app.store.recomendacoesComEficacia(); return r.some((x) => /Simulado curto/.test(x.titulo) && x.decisao === "recusada") && r.some((x) => /teoria/.test(x.titulo) && x.decisao === "seguida"); }));
  // Auditoria F70–F72 (V3): depois de aplicar, a tela diz que aplicou (não «Ainda sem proposta») e há UM botão de análise.
  ok("aplicada: card e subtítulo dizem isso, um só botão de análise", /13 itens entraram/.test(await txt(p, ".mt-prop")) && !/Ainda sem proposta/.test(await txt(p, "#content")) && /Proposta aplicada hoje/.test(await txt(p, ".mt-sub")) && (await p.locator('[data-action="analisar"]').count()) === 1 && (await p.locator('.mt-prop [data-action="analisar"]').count()) === 0, (await txt(p, ".mt-sub")) + " | " + (await txt(p, ".mt-prop")));
  for (const [w, h, tema] of [[1366, 860, "claro"], [390, 844, "escuro"]]) {
    await p.setViewportSize({ width: w, height: h }); await p.evaluate((t) => window.app.store.setConfig({ tema: t }), tema); await p.waitForTimeout(300);
    await p.evaluate(() => window.scrollTo(0, 0)); await p.screenshot({ path: path.join(OUT, `v3-mentor-aplicado-${w}-${tema}.png`) });
  }
  await p.setViewportSize({ width: 1366, height: 860 }); await p.evaluate(() => window.app.store.setConfig({ tema: "claro" }));
  // Frente 72: o resultado diz os dias das tarefas e leva até elas.
  ok("resultado diz os dias das tarefas e oferece vê-las", /Tarefas para [^.]*10\/12[^.]*11\/12/.test(await txt(p, ".mt-resultado")) && (await p.locator('[data-action="mt-ver-tarefas"]').count()) === 1, await txt(p, ".mt-resultado"));
  await p.click('[data-action="mt-ver-tarefas"]'); await p.waitForTimeout(800);
  ok("«Ver as tarefas» abre o Planejamento com a tarefa à vista", (await st(p, () => location.hash + "|" + (document.querySelector("#content") || {}).innerText)).includes("teoria"), await st(p, () => location.hash));
  // Tarefa de OUTRA semana (domingo: o Mentor agenda para segunda): a grade não a mostra; abre na Lista.
  const idProx = await st(p, () => window.app.store.addMissao({ titulo: "Tarefa da semana que vem (F72)", data: "2026-12-15" }).id);
  await p.evaluate((id) => window.app.navigate("planejamento", { focoMissaoId: id }), idProx); await p.waitForTimeout(800);
  ok("tarefa de outra semana: aparece em «Depois desta semana», com o dia, e o foco vai até ela", await st(p, (id) => { const it = document.querySelector(`.plan-depois [data-foco-id="${id}"]`); return !!it && /Ter 15\/12/.test(it.textContent) && /Tarefa da semana que vem/.test(it.textContent) && !!document.querySelector('[data-action="ver-semana"].on'); }, idProx), await txt(p, ".plan-depois"));
  await p.locator(".plan-depois").scrollIntoViewIfNeeded().catch(() => {}); await p.screenshot({ path: path.join(OUT, "f72-plan-depois-1366-claro.png") });
  await p.setViewportSize({ width: 390, height: 844 }); await p.evaluate(() => window.app.store.setConfig({ tema: "escuro" })); await p.waitForTimeout(400);
  await p.locator(".plan-depois").scrollIntoViewIfNeeded().catch(() => {}); await p.screenshot({ path: path.join(OUT, "f72-plan-depois-390-escuro.png") });
  ok("«Depois desta semana» no celular sem rolagem lateral", await st(p, () => document.documentElement.scrollWidth <= window.innerWidth + 2));
  await p.setViewportSize({ width: 1366, height: 860 }); await p.evaluate(() => window.app.store.setConfig({ tema: "claro" })); await p.waitForTimeout(300);
  // Auditoria F70–F72 (L11): na lista de depois desta semana dá para concluir a tarefa.
  await p.locator(`.plan-depois [data-foco-id="${idProx}"] .missao-check`).click(); await p.waitForTimeout(500);
  ok("«Depois desta semana»: concluir pela caixa tira a tarefa da lista", await st(p, (id) => !!window.app.store.get().missoes.find((m) => m.id === id).concluida && !document.querySelector(`.plan-depois [data-foco-id="${id}"]`), idProx));
  ok("computador: sem erros de página", !erros.length, erros.join(" | "));
  await ctx.close();
}

// ---------- 2. Baralho a escolher (várias disciplinas) e falha dita pelo nome ----------
{
  const { ctx, p, erros } = await sessao({ pop: { flashcards: "varias" } });
  await st(p, () => { const s = window.app.store; const pl = s.get().config.mentorPlano; pl.acoes.questoes[1].correta = null; s.setMentorPlano(pl); });
  await ir(p, "mentor");
  await p.click('[data-action="mt-revisar"]'); await p.waitForTimeout(350);
  const fc = await p.locator(".mt-conf-l li").nth(1).innerText();
  ok("várias disciplinas: «escolha o baralho» com as opções", /^Flashcards · escolha o baralho/.test(fc) && /2 disciplinas \(Direito Civil e Direito Constitucional\)/.test(fc) && (await p.locator(".mt-dest button").allInnerTexts()).join("|") === "Direito Civil|Direito Constitucional|Outro…", fc.replace(/\n/g, " | "));
  ok("«Aplicar» desativado até a escolha, com o motivo", (await p.locator('.mt-conf [data-c="aplicar"]').isDisabled()) && /Escolha o baralho dos flashcards para aplicar/.test(await txt(p, "#mt-conf-falta")));
  await p.click('.mt-dest [data-baralho]:has-text("Direito Constitucional")'); await p.waitForTimeout(300);
  const fc2 = await p.locator(".mt-conf-l li").nth(1).innerText();
  ok("escolhido: libera e diz o que acontece com os de outra disciplina", !(await p.locator('.mt-conf [data-c="aplicar"]').isDisabled()) && /^Flashcards · Direito Constitucional/.test(fc2) && /Os 2 de outra disciplina entram sem o tópico/.test(fc2) && (await p.locator('.mt-dest [aria-checked="true"]').innerText()) === "Direito Constitucional", fc2.replace(/\n/g, " | "));
  ok("o foco continua na opção escolhida", (await st(p, () => document.activeElement.textContent.trim())) === "Direito Constitucional");
  await p.click('.mt-conf [data-c="aplicar"]'); await p.waitForTimeout(600);
  const f = await st(p, () => { const s = window.app.store.get(); const con = s.disciplinas.find((d) => d.nome === "Direito Constitucional").id; return s.flashcards.slice(-4).map((x) => ({ con: x.disciplinaId === con, top: !!x.topicoId })); });
  ok("os 4 no baralho escolhido; os de Civil sem tópico, os de Constitucional com", f.every((x) => x.con) && f.filter((x) => x.top).length === 2, JSON.stringify(f));
  const r = await txt(p, ".mt-resultado");
  ok("falha dita pelo nome, com o motivo", /Não entrou: “Questão sintética B sobre controle difuso\.” \(a IA não indicou a alternativa certa\)/.test(r) && /13 itens aplicados/.test(r), r);
  ok("sem erros de página", !erros.length, erros.join(" | "));
  await ctx.close();
}

// ---------- 3. Sem tópico: escolher em «Outro…» ----------
{
  const { ctx, p, erros } = await sessao({ pop: { flashcards: "nenhuma" } });
  await ir(p, "mentor");
  await p.click('[data-action="mt-revisar"]'); await p.waitForTimeout(350);
  ok("sem tópico: pede o baralho e explica", /os 4 não têm tópico, então não há disciplina de origem/.test(await p.locator(".mt-conf-l li").nth(1).innerText()));
  await p.click('.mt-dest [data-baralho="_outro"]'); await p.waitForTimeout(400);
  await p.locator(".modal-overlay").last().locator('text="Direito Penal"').click(); await p.waitForTimeout(400);
  ok("«Outro…» escolhe qualquer disciplina", /^Flashcards · Direito Penal/.test(await p.locator(".mt-conf-l li").nth(1).innerText()) && (await txt(p, '.mt-dest [aria-checked="true"]')) === "Direito Penal…" && !(await p.locator('.mt-conf [data-c="aplicar"]').isDisabled()));
  await p.click('.mt-conf [data-c="aplicar"]'); await p.waitForTimeout(600);
  ok("aplicados no baralho de Penal", await st(p, () => { const s = window.app.store.get(); const pen = s.disciplinas.find((d) => d.nome === "Direito Penal").id; return s.flashcards.slice(-4).every((x) => x.disciplinaId === pen && !x.topicoId); }));
  ok("sem erros de página", !erros.length, erros.join(" | "));
  await ctx.close();
}

// ---------- 4. Chat: a proposta só vai com a etiqueta ativa ----------
{
  const { ctx, p, erros } = await sessao();
  await ir(p, "mentor");
  await p.click('[data-action="mt-conversar"]'); await p.waitForTimeout(500);
  ok("«Conversar sobre este plano» abre o chat com a etiqueta", (await st(p, () => !document.getElementById("chat-panel").classList.contains("oculto"))) && (await txt(p, ".chat-assunto-txt")) === "Conversando sobre: a proposta desta semana");
  const envia = await txt(p, ".chat-assunto-envia");
  ok("linha sempre à vista: o que vai junto e o tamanho", /^Vai junto com cada mensagem: a proposta resumida \(cerca de \d+ caracteres\)$/.test(envia), envia);
  ok("× diz que para de enviar a proposta", (await p.locator(".chat-assunto-x").getAttribute("aria-label")) === "Tirar o assunto e parar de enviar a proposta desta semana");
  ok("saudação do assunto, com perguntas e a regra no fim", (await txt(p, ".chat-ctx-t")) === "Sobre a proposta desta semana" && (await p.locator(".chat-ctx .chat-chip").count()) === 3 && /Tire a etiqueta no × para parar de enviar a proposta/.test(await txt(p, ".chat-ctx-n")));
  ok("sem rótulos em caixa alta na saudação do assunto", !(await p.locator(".chat-ctx .chat-boas-rot").count()));
  let n0 = pedidos.length;
  await p.locator(".chat-ctx .chat-chip").nth(1).click();
  await p.waitForSelector(".chat-msg.bot >> text=Resposta simulada", { timeout: 15000 }); await p.waitForTimeout(300);
  const comEtiqueta = pedidos.slice(n0).find((x) => x.u.includes("streamGenerateContent"));
  ok("com a etiqueta: a proposta resumida vai na mensagem", !!comEtiqueta && /propostaEmConversa/.test(comEtiqueta.corpo) && /Proposta da semana com 14 itens/.test(comEtiqueta.corpo));
  ok("rodapé «Enviado ao Google» cita a proposta", /a proposta resumida/.test(await p.evaluate(() => { const d = [...document.querySelectorAll("#chat-msgs .chat-det-resp")].pop(); if (!d) return ""; d.open = true; const t = d.querySelector(".chat-envio-tit"); return t ? t.innerText : ""; })));
  await p.click(".chat-assunto-x"); await p.waitForTimeout(250);
  ok("× tira a etiqueta e avisa na conversa", (await p.locator(".chat-assunto").isHidden()) && /Parei de enviar a proposta desta semana/.test(await p.locator("#chat-msgs").innerText()));
  n0 = pedidos.length;
  await p.fill("#chat-in", "E agora, sem a proposta?"); await p.keyboard.press("Enter");
  await p.waitForFunction(() => document.querySelectorAll(".chat-msg.bot:not(.chat-pensando)").length >= 3 && [...document.querySelectorAll(".chat-msg.bot")].pop().innerText.includes("Resposta simulada"), null, { timeout: 15000 }); await p.waitForTimeout(300);
  const sem = pedidos.slice(n0).find((x) => x.u.includes("streamGenerateContent"));
  ok("sem a etiqueta: nenhuma proposta nem plano antigo vai", !!sem && !/propostaEmConversa|ultimoPlano|Proposta da semana com/.test(sem.corpo), sem ? ((sem.corpo.match(/.{0,80}(propostaEmConversa|ultimoPlano|Proposta da semana com).{0,80}/) || [""])[0]) : "sem pedido");
  ok("rodapé sem a proposta", !/a proposta resumida/.test(await p.evaluate(() => { const d = [...document.querySelectorAll("#chat-msgs .chat-det-resp")].pop(); if (!d) return ""; d.open = true; const t = d.querySelector(".chat-envio-tit"); return t ? t.innerText : ""; })));
  ok("sem erros de página", !erros.length, erros.join(" | "));
  await ctx.close();
}

// ---------- 5. Check-in no Hoje ----------
{
  const { ctx, p, erros } = await sessao();
  await ir(p, "hoje");
  ok("check-in sob o título, no lugar de «Mentor sugere»", (await p.locator(".page-head + .mt-ck").count()) === 1 && (await p.locator(".hoje-mentor-voz").count()) === 0 && !/Mentor sugere/.test(await p.locator("#content").innerText()));
  ok("proposta nova: texto e ação", (await txt(p, ".mt-ck-tx")) === "Mentor: a proposta desta semana está pronta, com 14 itens para você revisar." && (await txt(p, ".mt-ck-acao")) === "Ver a proposta");
  ok("discreto: sem modal e sem notificação", (await p.locator(".modal-overlay").count()) === 0 && (await p.locator(".mt-ck[role=status]").count()) === 1);
  await p.click(".mt-ck-acao"); await p.waitForTimeout(500);
  ok("«Ver a proposta» abre o Mentor", (await txt(p, "h1")) === "Mentor");
  await ir(p, "hoje");
  ok("depois de agir, não volta no mesmo dia", (await p.locator(".mt-ck").count()) === 0);
  await st(p, () => window.app.store.setConfig({ mentorCheckinDia: "" })); await ir(p, "hoje");
  ok("proposta vista: check-in das revisões atrasadas", (await txt(p, ".mt-ck-tx")) === "Mentor: 3 revisões atrasadas; a mais antiga é de Direitos fundamentais, há 6 dias. Fazer 10 min agora?" && (await txt(p, ".mt-ck-acao")) === "Revisar 10 min", await txt(p, ".mt-ck-tx"));
  await p.click(".mt-ck-acao"); await p.waitForTimeout(500);
  ok("«Revisar 10 min» põe a revisão em foco, com 10 min", /Direitos fundamentais/.test(await txt(p, ".foco-hero")) && (await txt(p, ".seg-fases button.on")) === "Revisão" && (await st(p, () => document.querySelector("#toasts")?.innerText || "")).includes("10 min no cronômetro"));
  await st(p, () => window.app.store.setConfig({ mentorCheckinDia: "" })); await ir(p, "hoje");
  await p.click(".mt-ck-disp"); await p.waitForTimeout(300);
  ok("«Dispensar» esconde até amanhã", (await p.locator(".mt-ck").count()) === 0 && (await st(p, () => window.app.store.get().config.mentorCheckinDia)) === "2026-12-09");
  await st(p, () => window.app.store.setConfig({ mentorCheckinDia: "" })); await ir(p, "hoje");
  await p.click(".mt-ck-m"); await p.click('[data-action="ck-desligar"]'); await p.waitForTimeout(300);
  ok("«Não mostrar mais» desliga", (await p.locator(".mt-ck").count()) === 0 && (await st(p, () => window.app.store.get().config.mentorCheckinDesligado)) === true);
  await ir(p, "mentor");
  await p.click('details[data-sec="autonomia"] summary');
  const cb = p.locator('[data-action="aut-checkin"]');
  ok("religar em «Quanto o Mentor faz sozinho»: caixa desmarcada", !(await cb.isChecked()));
  await cb.click(); await p.waitForTimeout(300);
  ok("religado: caixa marcada e config gravada", (await p.locator('[data-action="aut-checkin"]').isChecked()) && (await st(p, () => window.app.store.get().config.mentorCheckinDesligado)) === false);
  await ir(p, "hoje");
  ok("check-in volta depois de religado", (await p.locator(".mt-ck").count()) === 1);
  ok("sem erros de página", !erros.length, erros.join(" | "));
  await ctx.close();
}

// ---------- 6. Pouca amostra e sem IA ----------
{
  const { ctx, p, erros } = await sessao({ pop: { amostra: "pouca" }, ia: false });
  await ir(p, "mentor");
  const ind = await p.locator(".mt-ind > div").nth(1).innerText();
  ok("pouca amostra: «Ainda sem medida» com o que falta", /Ainda sem medida\n11 de 30 questões para medir\nFazer questões/.test(ind), ind.replace(/\n/g, " | "));
  ok("pouca amostra: sem falar em queda", (await txt(p, ".mt-tend-t")) === "Sem tendência ainda" && (await txt(p, ".mt-tend small")) === "7 questões nesta quinzena, 4 na anterior: poucas para comparar", await txt(p, ".mt-tend small"));
  ok("sem IA: aviso e a proposta salva continua", (await p.locator(".mentor-sem-ia").count()) === 1 && (await p.locator(".mt-pri li").count()) === 3);
  await p.click('[data-action="mt-ajustar"]'); await p.click('.mt-it[data-k="questoes:0"] [data-action="mt-menu"]'); await p.waitForTimeout(200);
  ok("sem IA: «Pedir outra» desativado e dito", (await p.locator('.mt-menu [data-action="mt-trocar"]').isDisabled()) && /precisa de IA/.test(await txt(p, '.mt-menu [data-action="mt-trocar"]')));
  ok("sem erros de página", !erros.length, erros.join(" | "));
  await ctx.close();
}

// ---------- 7. Celular (390 e 360) ----------
for (const [w, h] of [[390, 844], [360, 740]]) {
  const { ctx, p, erros } = await sessao({ w, h });
  await ir(p, "mentor");
  ok(`${w}: início sem transbordo`, (await transborda(p)) <= 0);
  await p.click('[data-action="mt-ajustar"]'); await p.waitForTimeout(300);
  await p.click('.mt-it[data-k="missoes:0"] [data-action="mt-menu"]'); await p.waitForTimeout(200);
  const menu = await p.locator(".mt-menu").boundingBox();
  ok(`${w}: menu ⋯ inteiro na tela`, menu && menu.x >= 0 && menu.x + menu.width <= w && (await transborda(p)) <= 0, JSON.stringify(menu));
  const alvo = await p.locator('.mt-it[data-k="missoes:1"] [data-action="mt-menu"]').boundingBox();
  ok(`${w}: área de toque do ⋯ de 36 px`, alvo.width >= 36 && alvo.height >= 36);
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  await p.click('.mt-barra [data-action="mt-revisar"]'); await p.waitForTimeout(400);
  const bt = await p.locator('.mt-conf [data-c="aplicar"]').boundingBox();
  ok(`${w}: «Aplicar» à vista sem rolar a janela`, bt && bt.y + bt.height <= h && bt.y > 0, JSON.stringify(bt));
  ok(`${w}: confirmação sem transbordo`, (await transborda(p)) <= 0);
  // O corpo da janela rola até o fim e o último aviso fica inteiro acima do rodapé fixo.
  await p.locator(".mt-conf-modal").hover();
  for (let i = 0; i < 12; i++) { await p.mouse.wheel(0, 400); await p.waitForTimeout(50); }
  await p.waitForTimeout(300);
  const fim = await st(p, () => { const m = document.querySelector(".mt-conf-modal"); const n = [...m.querySelectorAll(".mt-conf-n")].pop().getBoundingClientRect(); const r = m.querySelector(".modal-acoes").getBoundingClientRect(); return { noFim: Math.ceil(m.scrollTop + m.clientHeight) >= m.scrollHeight - 1, folga: Math.round(r.top - n.bottom) }; });
  ok(`${w}: confirmação rola até o fim e o aviso não fica sob o rodapé`, fim.noFim && fim.folga >= 0, JSON.stringify(fim));
  await p.keyboard.press("Escape"); await p.waitForTimeout(250);
  await ir(p, "hoje");
  ok(`${w}: check-in sem transbordo e com a ação inteira`, (await transborda(p)) <= 0 && (await p.locator(".mt-ck-acao").isVisible()));
  ok(`${w}: sem erros de página`, !erros.length, erros.join(" | "));
  await ctx.close();
}

const nOk = res.filter((l) => l.startsWith("OK")).length, nF = res.length - nOk;
fs.writeFileSync(path.join(OUT, "e2e-tela-mentor.txt"), res.join("\n"));
console.log(`\n${nOk} OK, ${nF} FALHA`);
process.exit(nF ? 1 : 0);

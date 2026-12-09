// Ponta a ponta v0.28b (pedido do usuário de 07/12/2026). node e2e-v028b.mjs <saida>
// 1. Tempo DIGITADO no editor de tarefa: «1h30» → 90, «45 min» → 45, «2h» → 120; vazio = sem tempo;
//    texto que não é tempo avisa e não grava; ao sair do campo, o valor fica escrito por extenso.
// 2. Sem «Modo Reta Final» manual (cartão, botão e config). Aviso compacto só com a prova a até
//    30 dias; nada a 60 dias.
// 3. Tarefas atrasadas antes da agenda, com contagem, até 3 à vista e «Ver todas», «Hoje»,
//    «Outro dia» (escolha própria, sem calendário nativo) e «Redistribuir» com confirmação certa.
//    A barra da Semana não repete mais «Adaptar atrasadas».
// 4. «folga» discreta no computador (aparece ao passar o mouse); o dia de folga segue à vista.
import { chromium } from "playwright-core"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
// Segunda-feira, 10h, hora local: cenário igual em qualquer dia em que o teste rode.
const DATA_FIXA = "2026-12-07T10:00:00";
// Quarta-feira da mesma semana: o caso em que tarefas da PRÓPRIA semana (do popular()) já passaram.
const DATA_QUARTA = "2026-12-09T10:00:00";
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

async function sessao({ w = 1366, h = 768, data = DATA_FIXA, diaSemana = 1 } = {}) {
  const movel = w <= 560;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "v28b-")), { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  // Data CONGELADA antes de abrir o app: o popular() data tarefas na semana atual e conclui só a
  // primeira de cada dia, então, sem isto, as atrasadas variavam com o dia da semana real (5 na
  // segunda e na terça, 6 a partir de quarta). Numa segunda-feira, a semana não tem dia passado e
  // as atrasadas são só as 5 que este teste cria. O tempo continua andando a partir daí (timers normais).
  await ctx.clock.install({ time: new Date(data) });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  const dia = await p.evaluate(() => new Date().getDay());
  if (dia !== diaSemana) throw new Error(`relógio não congelou na ${DIAS[diaSemana]} (getDay = ${dia})`);
  return { ctx, p, erros };
}
const ir = async (p, rota) => { await p.evaluate((r) => window.app.navigate(r), rota); await p.waitForTimeout(600); };
const clicar = async (p, sel) => { await p.locator(sel).first().click(); await p.waitForTimeout(350); };
const st = (p, f, a) => p.evaluate(f, a);

{
  const { ctx, p, erros } = await sessao();
  // Atrasadas: 5 tarefas em dias passados, não concluídas.
  await st(p, () => {
    const s = window.app.store; const d = new Date();
    const loc = (k) => { const x = new Date(d); x.setDate(x.getDate() - k); return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
    for (let k = 1; k <= 5; k++) s.addMissao({ titulo: `Atrasada ${k}`, data: loc(7 + k), categoria: "Revisão", origem: "manual" });
  });
  await ir(p, "planejamento");

  // ---------- 2. Reta final ----------
  ok("Sem cartão nem botão do Modo Reta Final", (await p.locator('.reta-final-card, [data-action="reta-ativar"], [data-action="reta-desativar"]').count()) === 0);
  ok("Sem aviso com a prova longe", (await p.locator(".reta-aviso").count()) === 0);
  await st(p, () => { const x = new Date(); x.setDate(x.getDate() + 20); window.app.store.setConfig({ dataProva: new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }); });
  await ir(p, "planejamento");
  const aviso = (await p.locator(".reta-aviso").innerText().catch(() => "")).replace(/\s+/g, " ");
  ok("Aviso de reta final a 20 dias, com o que muda", /Faltam 20 dias/.test(aviso) && /Montar a semana/.test(aviso) && /não recebem leitura nem questões novas/.test(aviso), aviso.slice(0, 160));
  ok("Aviso aponta para plano e revisão", (await p.locator('.reta-aviso [data-action="pedir-plano"]').count()) === 1 && (await p.locator('.reta-aviso [data-action="reta-ir"]').count()) === 1);
  await p.locator(".reta-aviso").screenshot({ path: path.join(OUT, "v028b-reta.png") });
  await clicar(p, '.reta-aviso [data-action="reta-ir"]');
  ok("«Revisar no Hoje» abre o Hoje na fase Revisão", (await p.locator('.seg-fases button.on').innerText()).includes("Revis"));
  // Dia da prova: só «Boa prova.», sem regra que o gerador não garante; status só no texto.
  await st(p, () => { const d = new Date(); window.app.store.setConfig({ dataProva: new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }); });
  await ir(p, "planejamento");
  const av0 = (await p.locator(".reta-aviso").innerText()).replace(/\s+/g, " ");
  ok("Dia da prova: «A prova é hoje. Boa prova.», sem promessa", /A prova é hoje\. Boa prova\./.test(av0) && !/Nada novo/.test(av0) && (await p.locator(".reta-aviso button").count()) === 0, av0);
  await st(p, () => { const x = new Date(); x.setDate(x.getDate() + 20); window.app.store.setConfig({ dataProva: new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }); });
  await ir(p, "planejamento");
  ok("Acessibilidade: status só no texto, atalhos fora", (await p.locator(".reta-aviso[role=status]").count()) === 0 && (await p.locator('.reta-aviso-txt[role=status]').count()) === 1 && (await p.locator("[role=status] button").count()) === 0);
  // Relevância efetiva na reta: «mais cai» sem % conta como Alta (recebe estudo); sem relevância, só prática.
  const rel = await st(p, () => {
    const s = window.app.store; const ts = s.get().topicos;
    const ant = ts.map((t) => [t.id, t.peso, t.maisCai]);
    ts.forEach((t) => s.setRelevancia(t.id, { peso: 0, maisCai: false }));
    const alvo = ts[ts.length - 1], outro = ts[ts.length - 2];
    s.setRelevancia(alvo.id, { peso: 0, maisCai: true });
    const pl = s.gerarPlanoSemana(); const itens = pl.itens || pl;
    const r = { alvo: itens.some((i) => i.topicoId === alvo.id && i.categoria === "Materiais"), outro: itens.some((i) => i.topicoId === outro.id && i.categoria === "Materiais") };
    ant.forEach(([id, peso, mc]) => s.setRelevancia(id, { peso, maisCai: mc }));
    return r;
  });
  ok("Reta final: «mais cai» sem % recebe estudo; sem relevância, não", rel.alvo && !rel.outro, JSON.stringify(rel));
  await st(p, () => window.app.store.setConfig({ dataProva: "2027-06-01" }));
  await ir(p, "planejamento");

  // ---------- 3. Atrasadas ----------
  const ordem = await p.evaluate(() => { const a = document.querySelector(".atr-card"), c = document.querySelector(".cronograma-card"); return !!(a && c && (a.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING)); });
  ok("Atrasadas antes da agenda", ordem);
  const tit = await p.locator(".atr-h").innerText();
  ok("Contagem das atrasadas", /5 tarefas atrasadas/.test(tit), tit);
  ok("Até 3 à vista e «Ver todas (5)»", (await p.locator(".atr-item").count()) === 3 && (await p.locator(".atr-mais").innerText()).includes("Ver todas (5)"));
  ok("Sem calendário nativo no cartão", (await p.locator('.atr-card input[type="date"]').count()) === 0);
  ok("A barra da Semana não repete a redistribuição", (await p.locator('.add-toolbar [data-action="adaptar-atrasadas"]').count()) === 0);
  await clicar(p, ".atr-mais");
  ok("«Ver todas» mostra as 5", (await p.locator(".atr-item").count()) === 5);
  const id1 = await p.locator('.atr-item [data-action="atrasada-hoje"]').first().getAttribute("data-id");
  await clicar(p, `.atr-item [data-action="atrasada-hoje"][data-id="${id1}"]`);
  ok("«Hoje» traz a tarefa para hoje", await st(p, (id) => { const m = window.app.store.get().missoes.find((x) => x.id === id); const d = new Date(); return m.data === new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }, id1));
  const id2 = await p.locator('.atr-item [data-action="agendar-miss"]').first().getAttribute("data-id");
  await clicar(p, `.atr-item [data-action="agendar-miss"][data-id="${id2}"]`);
  const dlg = p.locator(".modal-overlay").last();
  ok("«Outro dia» abre a escolha de dia", (await dlg.innerText()).includes("Em que dia?"));
  await dlg.locator("button, [role=option]").filter({ hasText: "Amanhã" }).first().click(); await p.waitForTimeout(400);
  ok("«Outro dia» grava amanhã", await st(p, (id) => { const m = window.app.store.get().missoes.find((x) => x.id === id); const d = new Date(); d.setDate(d.getDate() + 1); return m.data === new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }, id2));
  await clicar(p, '.atr-card [data-action="adaptar-atrasadas"]');
  const conf = p.locator(".modal-overlay").last();
  const txtConf = (await conf.innerText()).replace(/\s+/g, " ");
  ok("Confirmação diz o que faz e o botão é «Redistribuir»", /Redistribuir as 3 tarefas atrasadas/.test(txtConf) && (await conf.locator("button", { hasText: "Redistribuir" }).count()) === 1, txtConf.slice(0, 140));
  await conf.locator("button", { hasText: "Redistribuir" }).click(); await p.waitForTimeout(500);
  ok("Depois de redistribuir, o cartão some", (await p.locator(".atr-card").count()) === 0 && (await st(p, () => window.app.store.tarefasAtrasadas().length)) === 0);

  // ---------- 1. Tempo digitado ----------
  await clicar(p, '[data-action="ver-soltas"]');
  const idAv = await p.locator(".lista-missoes .missao-item").first().getAttribute("data-id");
  const testar = async (txt) => {
    await clicar(p, `.missao-item[data-id="${idAv}"] [data-action="edit-titulo"]`);
    await p.locator(".ted .ted-estim").fill(txt);
    await clicar(p, ".ted .ted-ok");
    return st(p, (id) => window.app.store.get().missoes.find((x) => x.id === id).estimMin, idAv);
  };
  ok("«1h30» grava 90 min", (await testar("1h30")) === 90);
  ok("«45 min» grava 45", (await testar("45 min")) === 45);
  ok("«2h» grava 120", (await testar("2h")) === 120);
  ok("«1,5h» grava 90", (await testar("1,5h")) === 90);
  ok("Vazio grava sem tempo", (await testar("")) == null);
  await clicar(p, `.missao-item[data-id="${idAv}"] [data-action="edit-titulo"]`);
  await p.locator(".ted .ted-estim").fill("abc");
  await clicar(p, ".ted .ted-ok");
  ok("Tempo que não é tempo: marca o campo, explica por escrito e não fecha", (await p.locator(".ted .ted-prop-erro").count()) === 1 && (await p.locator(".ted").count()) === 1 && /Não entendi o tempo/.test(await p.locator(".ted .ted-ajuda-erro").innerText()));
  ok("Sem dica flutuante cobrindo o editor no erro", (await p.locator(".tip-on").count()) === 0);
  const recusa = async (txt, re) => { await p.locator(".ted .ted-estim").fill(txt); await clicar(p, ".ted .ted-ok"); const m = await p.locator(".ted .ted-ajuda-erro").innerText().catch(() => ""); return (await p.locator(".ted").count()) === 1 && re.test(m); };
  ok("«1h90» recusado (minutos até 59), sem virar 2h30", await recusa("1h90", /até 59/));
  ok("«0» recusado (zero não é tempo)", await recusa("0", /Zero não é um tempo/));
  ok("«25h» recusado, sem cortar para 24h", await recusa("25h", /até 24h/));
  ok("«2000» recusado", await recusa("2000", /até 24h/));
  ok("Nada gravado nas recusas", (await st(p, (id) => window.app.store.get().missoes.find((x) => x.id === id).estimMin, idAv)) == null);
  await p.locator(".ted .ted-estim").fill("24h"); await clicar(p, ".ted .ted-ok");
  ok("«24h» aceito (1440)", (await st(p, (id) => window.app.store.get().missoes.find((x) => x.id === id).estimMin, idAv)) === 1440);
  await clicar(p, `.missao-item[data-id="${idAv}"] [data-action="edit-titulo"]`);
  await p.locator(".ted .ted-estim").fill("50");
  await p.locator(".ted .ted-titulo").focus(); await p.waitForTimeout(150);
  ok("Ao sair do campo, o tempo fica por extenso", (await p.locator(".ted .ted-estim").inputValue()) === "50 min");
  await p.locator(".ted .ted-estim").fill("1h15");
  await p.locator(".ted .ted-estim").press("Enter"); await p.waitForTimeout(400);
  ok("Enter no tempo salva", (await st(p, (id) => window.app.store.get().missoes.find((x) => x.id === id).estimMin, idAv)) === 75 && (await p.locator(".ted").count()) === 0);

  // ---------- 4. «folga» discreta ----------
  await clicar(p, '[data-action="ver-semana"]');
  const linha = p.locator(".dia-linha:not(.dia-folga)").nth(2);
  await p.mouse.move(5, 5); await p.waitForTimeout(250);
  const antes = await linha.locator(".dia-folga-set").evaluate((e) => getComputedStyle(e).opacity);
  await linha.hover(); await p.waitForTimeout(250);
  const depois = await linha.locator(".dia-folga-set").evaluate((e) => getComputedStyle(e).opacity);
  ok("«folga» só ao passar o mouse", antes === "0" && depois === "1", `${antes} → ${depois}`);
  await linha.locator(".dia-folga-set").click(); await p.waitForTimeout(400);
  ok("Dia de folga segue visível na semana", (await p.locator(".dia-linha.dia-folga").count()) >= 1 && (await p.locator(".dia-linha.dia-folga .folga-rotulo").first().isVisible()));

  ok("Sem erro de página", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ---------- Quarta-feira fixa: tarefas da própria semana que já passaram contam como atrasadas ----------
// O popular() cria, em cada dia da semana, (i % 3) + 1 tarefas e conclui só a primeira. Na quarta,
// segunda (1 tarefa, concluída) e terça (2 tarefas, 1 concluída) já passaram: sobra 1 atrasada da
// própria semana, que se soma às 5 criadas aqui. A contagem esperada é tirada dos dados, e também
// conferida explicitamente (6), sem depender da data real em que a suíte roda.
{
  const { ctx, p, erros } = await sessao({ data: DATA_QUARTA, diaSemana: 3 });
  await st(p, () => {
    const s = window.app.store; const d = new Date();
    const loc = (k) => { const x = new Date(d); x.setDate(x.getDate() - k); return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
    for (let k = 1; k <= 5; k++) s.addMissao({ titulo: `Atrasada ${k}`, data: loc(7 + k), categoria: "Revisão", origem: "manual" });
  });
  const dados = await st(p, () => {
    const s = window.app.store; const sem = s.semanaAtual(); const atr = s.tarefasAtrasadas();
    return { semana: [sem[0], sem[6]], total: atr.length, criadas: atr.filter((m) => /^Atrasada \d$/.test(m.titulo)).length, daSemana: atr.filter((m) => sem.includes(m.data)).map((m) => m.data) };
  });
  ok("Quarta fixa: além das 5 criadas, 1 tarefa da própria semana (terça) já conta como atrasada", dados.criadas === 5 && dados.daSemana.length === 1 && dados.daSemana[0] === "2026-12-08" && dados.total === 6, JSON.stringify(dados));
  await st(p, () => window.app.store.setConfig({ dataProva: "2027-06-01" }));
  await ir(p, "planejamento");
  const titQ = await p.locator(".atr-h").innerText();
  ok("Quarta fixa: o cartão conta as 6 (5 criadas + 1 da semana), igual aos dados", titQ.includes(`${dados.total} tarefas atrasadas`) && /(^|\D)6 tarefas atrasadas/.test(titQ), titQ);
  ok("Quarta fixa: até 3 à vista e «Ver todas (6)»", (await p.locator(".atr-item").count()) === 3 && (await p.locator(".atr-mais").innerText()).includes("Ver todas (6)"));
  await clicar(p, ".atr-mais");
  const nomes = await p.locator(".atr-item").allInnerTexts();
  ok("Quarta fixa: «Ver todas» mostra as 6, incluindo a da terça", nomes.length === 6 && nomes.filter((t) => /Atrasada \d/.test(t)).length === 5, String(nomes.length));
  ok("Sem erro de página (quarta fixa)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ---------- Celular: atrasadas e editor ----------
{
  const { ctx, p, erros } = await sessao({ w: 360, h: 740 });
  await st(p, () => { const s = window.app.store; const x = new Date(); x.setDate(x.getDate() - 9); s.addMissao({ titulo: "Atrasada com um título bem comprido para ver a quebra", data: new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10), categoria: "Prática", origem: "manual" }); });
  await ir(p, "planejamento");
  const m = await p.evaluate(() => { const c = document.querySelector(".atr-card"); const b = c.getBoundingClientRect(); const alt = [...c.querySelectorAll(".atr-acoes .btn")].map((x) => Math.round(x.getBoundingClientRect().height)); return { dentro: b.right <= innerWidth + 0.5, rolagem: document.documentElement.scrollWidth > innerWidth, alt }; });
  ok("Celular: cartão das atrasadas dentro da tela, botões de 44 px", m.dentro && !m.rolagem && m.alt.every((h) => h >= 44), JSON.stringify(m));
  ok("Atrasadas em tom neutro (o dourado fica com a reta)", await p.evaluate(() => { const c = getComputedStyle(document.querySelector(".atr-card")).backgroundColor; const sf = getComputedStyle(document.documentElement).getPropertyValue("--surface").trim(); const t = document.createElement("i"); t.style.color = sf; document.body.append(t); const v = getComputedStyle(t).color; t.remove(); return c === v; }));
  await p.locator('[data-action="ver-soltas"]').first().click(); await p.waitForTimeout(350);
  await p.locator('.missao-item [data-action="edit-titulo"]').first().click(); await p.waitForTimeout(350);
  await p.locator(".ted .ted-estim").fill("abc"); await p.locator(".ted .ted-ok").click(); await p.waitForTimeout(400);
  const cob = await p.evaluate(() => { const aj = document.querySelector(".ted-ajuda-erro"); const ed = document.querySelector(".ted").getBoundingClientRect(); const b = aj && aj.getBoundingClientRect(); return { erro: !!aj, dentro: !!b && b.right <= ed.right + 0.5 && b.left >= ed.left - 0.5, tip: !!document.querySelector(".tip-on") }; });
  ok("Celular: erro do tempo escrito dentro do editor, sem balão", cob.erro && cob.dentro && !cob.tip, JSON.stringify(cob));
  await p.locator(".ted").screenshot({ path: path.join(OUT, "v028b-tempo-erro-360.png") });
  await p.locator('.ted [data-action="cancelar-edit"]').click(); await p.waitForTimeout(300);
  await p.locator('[data-action="ver-semana"]').first().click(); await p.waitForTimeout(300);
  ok("Celular: «folga» visível no toque", (await p.locator(".dia-linha:not(.dia-folga) .dia-folga-set").first().evaluate((e) => getComputedStyle(e).opacity)) === "1");
  await p.locator(".atr-card").screenshot({ path: path.join(OUT, "v028b-atrasadas-360.png") });
  ok("Sem erro de página (celular)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

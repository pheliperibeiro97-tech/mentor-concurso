// Ponta a ponta v0.30a: «Refinar com IA» nas sugestões de avulsas. node e2e-v030a.mjs <saida>
// 1. Botão no topo do painel; sem IA conectada, avisa e não muda nada.
// 2. A IA (simulada) anota a proposta: o que ela sugere tirar ganha a nota e CONTINUA marcado; o
//    que ela acrescenta entra DESMARCADO, com o selo IA e o motivo. Nada é gravado até «Adicionar».
// 3. Regra mecânica: só candidatos do app; na reta, tópico < 50 entra com a prática direcionada
//    do app (o texto da IA é ignorado); tópico fora da regra é descartado e contado.
// 4. Falha da IA: aviso, lista intacta, botão de volta. Celular (360): sem vazamento lateral.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

let resposta = {}; let modo = "ok"; const pedidos = [];
async function sessao({ w = 1366, h = 768 } = {}) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("v30a-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (u.startsWith("https://generativelanguage.googleapis.com/")) {
      pedidos.push(r.request().postData() || "");
      if (modo === "erro") return r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: 500, message: "falha simulada", status: "INTERNAL" } }) });
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(resposta) }] } }] }) });
    }
    return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  return { ctx, p, erros };
}
const st = (p, f, a) => p.evaluate(f, a);
const isoMais = `(k) => { const x = new Date(); x.setDate(x.getDate() + k); return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }`;
// Reta final (20 dias): 6 tópicos sem classificação com 1 erro (4 entram na lista, 2 sobram como
// candidatos de tarefa fixa), 10 tópicos Alta não estudados (8 na lista, como estudo e destaque; 2 candidatos livres) e um
// tópico Baixa sem sinal (fora da regra: não pode ser candidato).
const cenario = (isoSrc) => {
  const iso = eval(isoSrc); const s = window.app.store;
  s.setConfig({ dataProva: iso(20), iaProvider: "", iaKey: "" });
  const d = s.addDisciplina("Direito Tributário", true);
  const L = [1, 2, 3, 4, 5, 6].map((k) => s.addTopico(d.id, `Erro ${k}`, true));
  L.forEach((t, k) => { const q = s.addQuestao({ topicoId: t.id, enunciado: "L" + k, alternativas: ["c", "e"], gabarito: 0 }); s.registrarTentativa({ questaoId: q.id, escolha: 1, tempoSeg: 60 }); });
  const N = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((k) => { const t = s.addTopico(d.id, `Alta ${k}`, true); s.setRelevancia(t.id, { peso: 80 + k, maisCai: true }); return t; });
  const M = s.addTopico(d.id, "Baixa sem sinal", true); s.setRelevancia(M.id, { peso: 20, maisCai: true });
  return { M: M.id };
};
const abrirPainel = async (p) => {
  await p.evaluate(() => window.app.navigate("planejamento")); await p.waitForTimeout(700);
  await p.evaluate(() => document.querySelector('[data-action="toggle-replan"]').click()); await p.waitForTimeout(700);
};
const rotuloPe = (p) => p.locator(".replan-panel .pv-pe .btn-primary").innerText().then((t) => t.trim());

{
  const { ctx, p, erros } = await sessao();
  const { M } = await st(p, cenario, isoMais);
  await abrirPainel(p);
  const pan = p.locator(".replan-panel");
  const btn = pan.locator('.replan-topo [data-action="refinar-avulsas"]');
  ok("Botão «Refinar com IA» no topo do painel de avulsas", (await btn.count()) === 1 && /Refinar com IA/.test(await btn.innerText()));

  // Transparência: «O que a IA recebe?» recolhido, abre pelo teclado e sobrevive ao redesenho.
  const info = pan.locator(".replan-ia-recebe");
  ok("«O que a IA recebe?» existe e começa recolhido", (await info.count()) === 1 && !(await info.evaluate((e) => e.open)) && /O que a IA recebe\?/.test(await info.locator("summary").innerText()));
  await info.locator("summary").focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(200);
  const infoTxt = (await info.innerText()).replace(/\s+/g, " ");
  ok("Abre pelo teclado e lista lista, candidatos e resumo do progresso", (await info.evaluate((e) => e.open)) && /A lista desta proposta/.test(infoTxt) && /Até 25 tópicos candidatos/.test(infoTxt) && /a relevância, o aproveitamento nas questões, os erros pendentes/.test(infoTxt) && /dias até a prova/.test(infoTxt) && /cobertura do edital/.test(infoTxt), infoTxt.slice(0, 160));
  ok("Texto preciso: cita o ID técnico dos tópicos, diz que são indicadores do estudo, que o perfil não vai e que o texto digitado vai como está", /identificador técnico interno/.test(infoTxt) && /indicadores do seu estudo/.test(infoTxt) && /não envia os dados do seu perfil \(nome, e-mail\)/.test(infoTxt) && /títulos das tarefas e os nomes dos tópicos vão como você os escreveu/.test(infoTxt) && /esse texto vai junto/.test(infoTxt) && !/dados pessoais/.test(infoTxt));
  await pan.locator('.pv-item [data-action="pv-incluir"]').first().click(); await p.waitForTimeout(300);
  ok("Continua aberto depois de um redesenho (marcar/desmarcar)", await pan.locator(".replan-ia-recebe").evaluate((e) => e.open));
  await pan.locator('.pv-item [data-action="pv-incluir"]').first().click(); await p.waitForTimeout(300);
  await pan.screenshot({ path: path.join(OUT, "v030a-ia-recebe-1366.png") });
  await pan.locator(".replan-ia-recebe summary").click(); await p.waitForTimeout(200);

  // 1. Sem IA conectada: aviso, nada muda.
  const n0 = await pan.locator(".pv-item").count();
  await btn.click(); await p.waitForTimeout(500);
  const t0 = await p.locator(".toast").last().innerText().catch(() => "");
  ok("Sem IA conectada: avisa e não chama nada", /Conecte a IA/.test(t0) && pedidos.length === 0 && (await pan.locator(".pv-item").count()) === n0, t0);

  // 2. Com IA (simulada). A resposta usa os candidatos reais do app + um tópico fora da regra.
  await st(p, () => window.app.store.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "" }));
  const cand = await st(p, () => {
    const s = window.app.store; const itens = [...document.querySelectorAll(".replan-panel .replan-txt-ler")].map((e) => e.textContent);
    const lista = s.sugerirPlano().map((x) => ({ titulo: x.titulo, categoria: x.categoria, topicoId: x.topicoId || null }));
    return { itens, ...s.candidatosRefinoAvulsas(lista) };
  });
  const fixo = cand.candidatos.find((c) => c.fixo);
  const livre = cand.candidatos.find((c) => !c.fixo);
  ok("Candidatos na reta: tarefa fixa para tópico sem classificação, livre para Alta; Baixa sem sinal fora", !!fixo && !!livre && !cand.candidatos.some((c) => c.id === M) && /^Refazer 1 erro de /.test(fixo.fixo.titulo), JSON.stringify(cand.candidatos.map((c) => [c.nome, c.fixo && c.fixo.titulo])));
  resposta = {
    comentario: "Comece pelos erros; a lista está equilibrada.",
    ajustes: [
      { acao: "tirar", item: 1, motivo: "Os flashcards podem esperar um dia." },
      { acao: "acrescentar", topicoId: fixo.id, titulo: "Estudar esse tópico do zero", categoria: "Materiais", motivo: "Erro recente." },
      { acao: "acrescentar", topicoId: livre.id, titulo: `Resolver 10 questões de ${livre.nome}`, categoria: "Prática", motivo: "Relevância alta e ainda não praticado." },
      { acao: "acrescentar", topicoId: M, titulo: "Ler Baixa sem sinal", categoria: "Materiais", motivo: "x" },
      { acao: "tirar", item: 99, motivo: "x" },
    ],
  };
  const rot0 = await rotuloPe(p);
  const missoes0 = await st(p, () => window.app.store.get().missoes.length);
  await pan.locator('[data-action="refinar-avulsas"]').click(); await p.waitForTimeout(1200);
  const pedido = pedidos.at(-1) || "";
  ok("O pedido leva o ID técnico de cada candidato (como o painel avisa)", /id=\S+ \| /.test(pedido));
  ok("O pedido traz o que o painel descreve (cobertura, erros no caderno, candidatos com relevância e aproveitamento)", /Cobertura do edital/.test(pedido) && /Erros no caderno/.test(pedido) && /relevância .* \| aproveitamento .* \| erros pendentes/.test(pedido));
  ok("O pedido leva a reta final, a lista numerada e a tarefa fixa («SÓ PODE»)", /reta final/i.test(pedido) && /1\. /.test(pedido) && /SÓ PODE/.test(pedido) && !pedido.includes("Baixa sem sinal"));
  const box = (await pan.locator(".replan-ia").innerText()).replace(/\s+/g, " ");
  ok("Refino aparece acima da lista, com comentário, resumo e descartes", /Comece pelos erros/.test(box) && /sugere tirar 1 item \(continua marcado\)/.test(box) && /acrescentou 2 tarefas/.test(box) && /2 sugestões fora da regra foram descartadas/.test(box), box);
  ok("Depois do refino, o botão sai (uma vez por proposta)", (await pan.locator('[data-action="refinar-avulsas"]').count()) === 0);
  const item1 = pan.locator('.pv-item[data-i="0"]');
  ok("Item que a IA sugere tirar: nota com o motivo e continua marcado", /A IA sugere tirar: Os flashcards podem esperar um dia\./.test(await item1.innerText()) && !(await item1.getAttribute("class")).includes("is-fora"));
  const novos = pan.locator(".pv-item", { has: p.locator(".replan-chip-ia") });
  const txtNovos = await novos.allInnerTexts();
  ok("Duas tarefas da IA, com selo IA e motivo, desmarcadas", (await novos.count()) === 2 && (await novos.evaluateAll((l) => l.every((e) => e.classList.contains("is-fora")))), txtNovos.join(" | ").replace(/\s+/g, " "));
  ok("Na reta, a tarefa do tópico sem classificação é a do app, não o texto da IA", txtNovos.some((t) => t.includes(fixo.fixo.titulo)) && !txtNovos.some((t) => /do zero/.test(t)));
  ok("Tópico Alta: entra com o texto da IA", txtNovos.some((t) => t.includes(`Resolver 10 questões de ${livre.nome}`)));
  ok("O rodapé não muda (as da IA entram desmarcadas) e nada foi gravado", (await rotuloPe(p)) === rot0 && (await st(p, () => window.app.store.get().missoes.length)) === missoes0, `${rot0} → ${await rotuloPe(p)}`);
  await p.screenshot({ path: path.join(OUT, "v030a-refino-1366.png"), fullPage: false });
  await pan.screenshot({ path: path.join(OUT, "v030a-painel-1366.png") });
  // Marcar a tarefa Alta da IA e adicionar.
  const iLivre = await novos.filter({ hasText: livre.nome }).getAttribute("data-i");
  await pan.locator(`.pv-item[data-i="${iLivre}"] [data-action="pv-incluir"]`).click(); await p.waitForTimeout(300);
  const nAntes = parseInt(rot0.match(/\d+/)[0], 10);
  ok("Marcar a sugestão da IA soma no rodapé", (await rotuloPe(p)).includes(String(nAntes + 1)), await rotuloPe(p));
  await pan.locator(".pv-pe .btn-primary").click(); await p.waitForTimeout(600);
  const grav = await st(p, (id) => window.app.store.get().missoes.filter((m) => m.origem === "replan").map((m) => ({ t: m.titulo, top: m.topicoId })), livre.id);
  ok("Adicionar grava a da IA marcada (com o tópico) e não a desmarcada", grav.length === nAntes + 1 && grav.some((g) => g.top === livre.id) && !grav.some((g) => g.t === fixo.fixo.titulo), JSON.stringify(grav.length));

  // 3. Falha da IA: aviso, lista intacta, botão de volta.
  modo = "erro";
  // Onda 5 (§7): o sistema insiste sozinho antes de desistir (aqui, com esperas curtas) e o aviso diz o motivo real.
  await p.evaluate(() => { window.app.store.get().config._esperasInsistir = [100, 100]; });
  await abrirPainel(p);
  const nL = await pan.locator(".pv-item").count();
  await pan.locator('[data-action="refinar-avulsas"]').click();
  await p.waitForFunction(() => [...document.querySelectorAll(".toast")].some((t) => /insistir|Não consegui refinar|fora do ar|Confira/.test(t.textContent) && !/Tento de novo sozinho/.test(t.textContent)), null, { timeout: 90000 }).catch(() => {});
  await p.waitForTimeout(400);
  const tErr = [...(await p.locator(".toast").allInnerTexts())].filter((t) => !/Tento de novo sozinho/.test(t)).pop() || "";
  ok("Falha da IA: aviso com o motivo real, lista intacta e botão disponível de novo", /insistir|Não consegui refinar|Confira/.test(tErr) && (await pan.locator(".pv-item").count()) === nL && (await pan.locator('[data-action="refinar-avulsas"]').count()) === 1 && (await pan.locator(".replan-ia").count()) === 0, tErr);
  modo = "ok";
  await p.evaluate(() => document.querySelector('[data-action="cancelar-replan"]')?.click()); await p.waitForTimeout(300);

  // 4. Tema escuro.
  await p.evaluate(() => { window.app.store.setConfig({ tema: "escuro" }); document.documentElement.setAttribute("data-tema", "escuro"); });
  await abrirPainel(p);
  await pan.locator('[data-action="refinar-avulsas"]').click(); await p.waitForTimeout(1200);
  await pan.screenshot({ path: path.join(OUT, "v030a-painel-escuro-1366.png") });
  ok("1366: sem erro de página", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

{
  const { ctx, p, erros } = await sessao({ w: 360, h: 760 });
  await st(p, cenario, isoMais);
  await st(p, () => window.app.store.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "" }));
  const cand = await st(p, () => { const s = window.app.store; return s.candidatosRefinoAvulsas(s.sugerirPlano().map((x) => ({ titulo: x.titulo, categoria: x.categoria, topicoId: x.topicoId || null }))); });
  const livre = cand.candidatos.find((c) => !c.fixo);
  resposta = { comentario: "Lista boa; um acréscimo opcional para um tópico de alta relevância que ainda não apareceu.", ajustes: [{ acao: "tirar", item: 2, motivo: "Já há tarefa parecida na semana." }, { acao: "acrescentar", topicoId: livre.id, titulo: `Resolver 10 questões de ${livre.nome}, com atenção aos prazos`, categoria: "Prática", motivo: "Relevância alta." }] };
  await abrirPainel(p);
  const pan = p.locator(".replan-panel");
  await pan.locator('[data-action="refinar-avulsas"]').click(); await p.waitForTimeout(1200);
  const lado = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  const corte = await p.evaluate(() => [...document.querySelectorAll(".replan-ia, .replan-nota-ia, .replan-panel .replan-txt-ler")].some((e) => e.scrollWidth > e.clientWidth + 1));
  ok("360: refino legível, sem vazamento lateral nem texto cortado", !lado && !corte && (await pan.locator(".replan-ia").count()) === 1);
  ok("Singular: «acrescentou 1 tarefa … (entra desmarcada)»", /acrescentou 1 tarefa com o selo IA \(entra desmarcada\)/.test((await pan.locator(".replan-ia").innerText()).replace(/\s+/g, " ")));
  await pan.screenshot({ path: path.join(OUT, "v030a-painel-360.png") });
  ok("360: sem erro de página", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

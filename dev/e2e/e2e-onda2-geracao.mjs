// Ponta a ponta da Onda 2 (geração com o material como base e "pediu N, recebe N"), IA simulada, dados sintéticos.
// node e2e-onda2-geracao.mjs <saida>
//  - prática: depois de responder, o porquê de cada alternativa aparece embaixo dela, com os selos
//    "Revisada pela IA" e "Conhecimento geral" (computador e celular, claro e escuro);
//  - geração que não fecha de primeira: o app repõe sozinho, o carregamento diz "N de M prontas" e
//    "Parar e guardar as prontas" grava o que já está pronto, sem janela de decisão;
//  - flashcards: completa a quantidade em rodadas automáticas, sem perguntar;
//  - treino da lei seca: repõe o que a blindagem do diff derrubou até chegar a N;
//  - Estúdio: a modalidade Jurisprudencial fica disponível mesmo sem tribunal citado no material.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-onda2"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

const TEXTO = "FONTE SINTÉTICA DA ONDA 2. A pretensão de reparação civil prescreve em três anos. O dano moral dispensa prova do prejuízo na inscrição indevida. A responsabilidade objetiva dispensa a demonstração de culpa do agente. A garantia contratual é complementar à legal.";
// Questões bem diferentes entre si (a conferência derruba as repetidas).
const TEMAS = [
  ["Qual é o prazo prescricional da pretensão de reparação civil?", "Três anos", "Cinco anos", "Dez anos", "Um ano"],
  ["Na inscrição indevida em cadastro, o consumidor precisa provar o prejuízo moral?", "Não, o dano é presumido", "Sim, sempre por documento", "Só com perícia contábil", "Só se houver protesto"],
  ["O que a responsabilidade objetiva dispensa para gerar o dever de indenizar?", "A culpa do agente", "O nexo causal", "O dano efetivo", "A conduta humana"],
  ["Como a garantia contratual se relaciona com a garantia legal no consumo?", "É complementar à legal", "Substitui a legal", "Exclui a legal", "Depende da legal vencer"],
  ["Quem responde pelo fato do produto perante o consumidor lesado?", "O fabricante, objetivamente", "Só o comerciante", "Só o importador culpado", "Ninguém sem contrato"],
  ["Qual efeito tem a citação válida sobre a prescrição em curso?", "Interrompe a prescrição", "Suspende por um ano", "Não produz efeito", "Extingue a pretensão"],
  ["Quando começa o prazo decadencial do vício oculto no produto durável?", "Quando o defeito se evidencia", "Na entrega do produto", "Na assinatura do contrato", "Na emissão da nota"],
];
const questao = (k) => {
  const [e, c, ...errs] = TEMAS[k % TEMAS.length];
  return { trecho: "", enunciado: e, alemDoMaterial: k % 2 === 1, justificativa: `Fundamento sintético ${k}.`,
    alternativas: [{ texto: c, certa: true, porque: `Certa: ${c.toLowerCase()} (sintético).` }, ...errs.map((t) => ({ texto: t, certa: false, porque: `Errada: ${t.toLowerCase()} não é a regra.` }))] };
};
const CARTOES = [
  ["Qual o prazo da reparação civil?", "Três anos, contados da ciência do dano e de quem o causou."],
  ["O dano moral por inscrição indevida exige prova do prejuízo?", "Não: o dano é presumido (in re ipsa), basta provar a inscrição indevida."],
  ["O que a responsabilidade objetiva dispensa?", "A prova da culpa do agente; bastam conduta, dano e nexo causal."],
  ["A garantia contratual substitui a legal?", "Não: é complementar à legal e conferida por termo escrito."],
  ["Que efeito tem a citação válida sobre a prescrição?", "Interrompe a prescrição, que volta a correr do zero após o ato interruptivo."],
];

const ctx = await abrirPerfil("o2-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
let modo = "normal", geradas = 0, fcGerados = 0, leiRodada = 0; const pedidos = [];
await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (!u.startsWith("https://generativelanguage.googleapis.com/")) return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (_) {}
  const sys = ((b.systemInstruction || {}).parts || []).map((x) => x.text).join("");
  const txt = (b.contents || []).map((c) => (c.parts || []).map((x) => x.text).join("")).join("");
  const json = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }], usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 400 } }) });
  if (/professor revisor/.test(sys)) {
    pedidos.push("revisao");
    let lista = []; try { lista = JSON.parse(txt.slice(txt.indexOf("A REVISAR (JSON):") + 17).trim()); } catch (_) {}
    return json({ pareceres: lista.map((x) => ({ idx: x.idx, veredito: "ok", motivo: "confere com a lei (simulado)" })) });
  }
  if (/elabora questões de múltipla escolha/.test(sys)) {
    pedidos.push("mc");
    // "devagar": a primeira chamada traz 2; as seguintes, 1 nova cada, com espera (dá tempo de ver o progresso).
    if (modo === "devagar") {
      const ini = geradas; const k = ini === 0 ? 2 : 1; geradas += k;
      if (ini > 0) await new Promise((ok2) => setTimeout(ok2, 2500));
      return json({ questoes: Array.from({ length: k }, (_, i) => questao(ini + i)) });
    }
    return json({ questoes: [questao(0), questao(1)] });
  }
  if (/cria flashcards de estudo/.test(sys)) {
    pedidos.push("fc");
    const i = fcGerados; fcGerados += 2; // 2 por chamada: pedir 4 exige rodada automática
    return json({ cards: [i, i + 1].filter((k) => k < CARTOES.length).map((k) => ({ conceito: `conceito ${k}`, tipo: "lembranca", regras: [], frente: CARTOES[k][0], verso: CARTOES[k][1], trecho: "" })), suportados: 0, motivo: "" });
  }
  if (/decoreba/.test(sys)) {
    pedidos.push("lei"); leiRodada++;
    const it = (a, g, o = "", al = "") => ({ afirmacao: a, gabarito: g, trechoOriginal: o, trechoAlterado: al, justificativa: "Conforme o texto." });
    if (leiRodada === 1) return json({ itens: [
      it("A pretensão de reparação civil prescreve em três anos.", "certo"),
      it("A pretensão de reparação civil prescreve em cinco anos.", "errado", "três anos", "cinco anos"),
      it("O dano moral exige prova do prejuízo na inscrição indevida.", "errado", "", ""), // sem diff: a blindagem derruba
      it("A garantia contratual exclui a legal.", "errado", "trecho que não está no texto", "exclui"), // trecho inexistente
    ] });
    return json({ itens: [
      it("A responsabilidade objetiva dispensa a demonstração de culpa do agente.", "certo"),
      it("A garantia contratual é alternativa à legal.", "errado", "complementar", "alternativa"),
    ] });
  }
  return json({});
});
const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
const ids = await p.evaluate((texto) => {
  const s = window.app.store; const st = s.get();
  s.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "", iaModelo: "" });
  const t1 = st.topicos[0]; const id = (x) => (x && x.id) || x;
  return {
    t1: t1.id,
    r: id(s.addResumo({ titulo: "Resumo sintético da Onda 2", conteudoHTML: `<p>${texto}</p>`, topicoId: t1.id })),
    d: id(s.addDocumento({ titulo: "Material sintético", texto, topicoId: t1.id })),
    i: id(s.addIndicacao({ tipo: "lei", referencia: "Art. sintético", texto: "A pretensão de reparação civil prescreve em três anos. A garantia contratual é complementar à legal. A responsabilidade objetiva dispensa a demonstração de culpa do agente.", topicoId: t1.id })),
  };
}, TEXTO);

// 1) Prática: o porquê embaixo de cada alternativa e os selos.
{
  const lote = await p.evaluate((t1) => {
    const s = window.app.store; const lote = s.iniciarLoteGeracao("da Onda 2");
    s.addQuestao({ topicoId: t1, enunciado: "Qual é o prazo prescricional da pretensão de reparação civil, segundo o Código Civil?", alternativas: ["Três anos", "Cinco anos", "Dez anos", "Um ano"], gabarito: 0,
      porques: ["Certa: art. 206, § 3º, V, do Código Civil fixa três anos.", "Errada: cinco anos é o prazo do fato do produto no CDC (art. 27).", "Errada: dez anos é o prazo geral (art. 205), que não se aplica aqui.", "Errada: um ano vale para outras pretensões do art. 206, § 1º."],
      justificativa: "A reparação civil prescreve em três anos (art. 206, § 3º, V, do CC).", selo: "amarelo",
      geracao: { nivelPedido: "medio", alemDoMaterial: true, revisaoIA: { status: "confirmada", motivo: "Confere com o art. 206, § 3º, V, do CC." } } });
    s.encerrarLoteGeracao(); return lote;
  }, ids.t1);
  for (const [w, h] of [[1366, 860], [390, 844]]) for (const tema of ["claro", "escuro"]) {
    await p.setViewportSize({ width: w, height: h });
    await p.evaluate(([lote, tema]) => { window.app.store.setConfig({ tema }); window.app.navigate("pratica", { lote, loteRotulo: "da Onda 2" }); }, [lote, tema]);
    await p.waitForTimeout(700);
    await p.locator('.alt-btn[data-action="responder"]').nth(1).click(); await p.waitForTimeout(500);
    const r = await p.evaluate(() => ({
      porques: [...document.querySelectorAll(".alt.com-porque .alt-porque")].map((x) => x.textContent),
      selos: [...document.querySelectorAll(".q-selos-ia .q-selo-ia")].map((x) => x.textContent.trim()),
      altura: (() => { const a = document.querySelector(".alt.com-porque"); return a ? a.getBoundingClientRect().height : 0; })(),
      transborda: [...document.querySelectorAll(".alt.com-porque")].some((a) => a.scrollWidth > a.clientWidth + 1),
    }));
    if (w === 1366 && tema === "claro") {
      ok("prática: o porquê aparece embaixo de cada uma das 4 alternativas", r.porques.length === 4 && /art\. 206, § 3º, V/.test(r.porques[0]) && /art\. 27/.test(r.porques[1]), JSON.stringify(r.porques));
      ok("prática: selos Revisada pela IA e Conhecimento geral", r.selos.join("|") === "Revisada pela IA|Conhecimento geral", r.selos.join("|"));
    }
    ok(`prática ${w} ${tema}: nada transborda`, !r.transborda && r.altura > 30, JSON.stringify({ altura: r.altura }));
    const alvo = p.locator(".questao-card, .q-card, .questao").first();
    await (await alvo.count() ? alvo.screenshot({ path: `${OUT}/pratica-porque-${w}-${tema}.png` }) : p.screenshot({ path: `${OUT}/pratica-porque-${w}-${tema}.png` }));
    const desf = p.locator('[data-action="desfazer-tentativa"]').first(); if (await desf.count()) { await desf.click(); await p.waitForTimeout(300); }
  }
  await p.setViewportSize({ width: 1366, height: 860 }); await p.evaluate(() => window.app.store.setConfig({ tema: "claro" }));
}

// 2) Progresso e "Parar e guardar as prontas".
{
  modo = "devagar"; geradas = 0;
  const n0 = await p.evaluate(() => window.app.store.get().questoes.length);
  await p.evaluate(async (rid) => {
    const ui = await import("/src/ui.js"); window.__fim = null;
    ui.comOcupado(() => window.app.store.gerarQuestoesDeResumo(rid, 5), { msg: "Gerando questões…" }).then((x) => { window.__fim = { n: Array.isArray(x) ? x.length : -1 }; });
  }, ids.r);
  await p.waitForFunction(() => /de 5 questões prontas/.test(document.querySelector("#toasts")?.innerText || ""), null, { timeout: 30000 }).catch(() => {});
  const t = await p.evaluate(() => { const x = [...document.querySelectorAll("#toasts .toast-load")].pop(); return x ? { txt: x.innerText.replace(/\s+/g, " "), parar: !!x.querySelector(".toast-parar") } : null; });
  ok("progresso: o carregamento diz quantas estão prontas e oferece parar", !!t && /\d de 5 questões prontas\. Completando o que falta/.test(t.txt) && t.parar, JSON.stringify(t));
  for (const [w, h] of [[1366, 860], [390, 844]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(200); await p.screenshot({ path: `${OUT}/progresso-parar-${w}.png` }); }
  await p.setViewportSize({ width: 1366, height: 860 });
  const prontasAoParar = await p.evaluate(() => Number((((document.querySelector("#toasts")?.innerText || "").match(/(\d) de 5 questões prontas/)) || [0, 0])[1]));
  await p.click(".toast-parar");
  await p.waitForFunction(() => window.__fim, null, { timeout: 30000 }).catch(() => {});
  const fim = await p.evaluate(() => window.__fim);
  const n1 = await p.evaluate(() => window.app.store.get().questoes.length);
  const janela = await p.locator(".fc-decisao").count();
  ok("parar: grava as prontas, sem janela de decisão", !!fim && fim.n >= prontasAoParar && fim.n < 5 && n1 - n0 === fim.n && !janela, JSON.stringify({ fim, prontasAoParar, gravadas: n1 - n0, janela }));
  const salvas = await p.evaluate((n0) => window.app.store.get().questoes.slice(n0).map((q) => ({ porques: (q.porques || []).length, rev: q.geracao && q.geracao.revisaoIA && q.geracao.revisaoIA.status, alem: !!(q.geracao && q.geracao.alemDoMaterial) })), n0);
  ok("as gravadas trazem os porquês, a marca da revisão e o além do material", salvas.length > 0 && salvas.every((q) => q.porques === 4 && q.rev === "confirmada") && salvas.some((q) => q.alem), JSON.stringify(salvas));
  modo = "normal";
}

// 3) Repor sozinho até fechar: 5 pedidas, 2 por rodada no começo e 1 nas seguintes → fecha 5 sem perguntar.
{
  modo = "devagar"; geradas = 0; const c0 = pedidos.length;
  const n0 = await p.evaluate(() => window.app.store.get().questoes.length);
  await p.evaluate(() => { for (const q of window.app.store.get().questoes) if (q.geracao) { q.enunciado = "Anterior " + q.id; q.alternativas = q.alternativas.map((_, i) => "Opção " + i + " " + q.id); q.trecho = ""; } });
  const r = await p.evaluate(async (rid) => { try { const x = await window.app.store.gerarQuestoesDeResumo(rid, 5); return { n: x.length }; } catch (e) { return { erro: e.code || String(e) }; } }, ids.r);
  const n1 = await p.evaluate(() => window.app.store.get().questoes.length);
  ok("pediu 5, recebe 5: o app repõe em rodadas, sem janela", r.n === 5 && n1 - n0 === 5 && !(await p.locator(".fc-decisao").count()), JSON.stringify({ r, gravadas: n1 - n0, pedidos: pedidos.slice(c0).join(",") }));
  modo = "normal";
}

// 4) Flashcards: 4 pedidos, 2 por chamada → rodada automática, sem perguntar.
{
  fcGerados = 0; const f0 = await p.evaluate(() => window.app.store.get().flashcards.length);
  const r = await p.evaluate(async (rid) => { try { const x = await window.app.store.gerarFlashcardsDeResumo(rid, 4); return { n: Array.isArray(x) ? x.length : -1 }; } catch (e) { return { erro: e.code || String(e) }; } }, ids.r);
  const novos = await p.evaluate((f0) => window.app.store.get().flashcards.slice(f0).map((f) => ({ rev: f.geracao && f.geracao.revisaoIA && f.geracao.revisaoIA.status })), f0);
  ok("flashcards: pediu 4, recebe 4 em rodadas automáticas, revisados pela IA", r.n === 4 && novos.length === 4 && novos.every((f) => f.rev === "confirmada") && !(await p.locator(".fc-decisao").count()), JSON.stringify({ r, novos }));
}

// 5) Treino da lei seca: a blindagem do diff derruba 2 na primeira rodada; o app repõe até 4.
{
  leiRodada = 0;
  const r = await p.evaluate(async (iid) => { const x = await window.app.store.gerarTreinoDeIndicacao(iid, 4); return x.map((q) => ({ e: q.enunciado, diff: !!q.diff, g: q.gabarito })); }, ids.i);
  ok("lei seca: pediu 4, recebe 4 (repõe o que a blindagem derrubou), errados com diff", r.length === 4 && leiRodada === 2 && r.filter((q) => q.g === 1).every((q) => q.diff), JSON.stringify({ r, leiRodada }));
}

// 6) Estúdio: Jurisprudencial disponível sem tribunal citado no material.
{
  await p.evaluate(async (did) => { (await import("/src/screens/seletor-escopo.js")).abrirSeletorEscopo(window.app, { tipo: "questoes", titulo: "Gerar com IA", docId: did }); }, ids.d);
  await p.waitForSelector('[data-se="gerar"]'); await p.waitForTimeout(400);
  const aj = p.locator('[data-se="ajustar"]'); if (await aj.count() && (await aj.getAttribute("aria-expanded")) !== "true") { await aj.click(); await p.waitForTimeout(300); }
  const chip = await p.evaluate(() => { const c = document.querySelector('[data-se="modalidade"][data-v="jurisprudencial"]'); return c ? { desab: c.disabled, cls: c.className } : null; });
  const aviso = await p.locator(".est-aviso-mod").count();
  ok("Estúdio: Jurisprudencial disponível e sem aviso de bloqueio", !!chip && !chip.desab && !/is-indisp/.test(chip.cls) && !aviso, JSON.stringify({ chip, aviso }));
  await p.screenshot({ path: `${OUT}/estudio-jurisprudencial.png` });
}

// 7) Fila de gerações (B14): a segunda geração não é recusada; espera a vez, avisa e começa sozinha.
{
  modo = "devagar"; geradas = 0;
  for (let k = 0; k < 3 && (await p.locator(".modal-overlay, .janela-fluxo, [role=dialog]").count()); k++) { await p.keyboard.press("Escape"); await p.waitForTimeout(250); }
  await p.evaluate(() => document.querySelectorAll("#toasts .toast").forEach((x) => x.remove()));
  await p.evaluate(async ([rid, did]) => {
    const s = window.app.store; window.__fila = { ordem: [] };
    const tela = async (nome, gerar) => {
      await s.esperarVezDeGerar(nome);
      const lote = s.iniciarLoteGeracao(nome); window.__fila.ordem.push("começa " + nome);
      try { const x = await gerar(); window.__fila[nome] = { lote, ids: (x || []).map((q) => q.id) }; }
      catch (e) { window.__fila[nome] = { lote, erro: e.code || String(e) }; }
      finally { s.encerrarLoteGeracao(); window.__fila.ordem.push("termina " + nome); }
    };
    // As questões das seções anteriores não podem contar como repetidas (senão abriria a janela de decisão).
    for (const q of s.get().questoes) if (q.geracao) { q.enunciado = "Anterior " + q.id; q.alternativas = q.alternativas.map((_, i) => "Opção " + i + " " + q.id); q.trecho = ""; }
    tela("A", () => s.gerarQuestoesDeResumo(rid, 3));
    await new Promise((ok) => setTimeout(ok, 400));
    tela("B", () => s.gerarQuestoesDeDoc(did, 2));
    window.__fila.naFilaDurante = s.geracoesNaFila();
  }, [ids.r, ids.d]);
  await p.waitForFunction(() => /Na fila \(B\): começa sozinha/.test(document.querySelector("#toasts")?.innerText || ""), null, { timeout: 8000 }).catch(() => {});
  const aviso = await p.evaluate(() => (document.querySelector("#toasts")?.innerText || "").replace(/\s+/g, " "));
  await p.screenshot({ path: `${OUT}/fila-geracao.png` });
  // O Estúdio, pedido com a fila andando: o botão diz «Na fila…» e a geração começa sozinha depois.
  await p.evaluate(async (did) => { (await import("/src/screens/seletor-escopo.js")).abrirSeletorEscopo(window.app, { tipo: "questoes", titulo: "Gerar com IA", docId: did }); }, ids.d);
  await p.waitForSelector('[data-se="gerar"]'); await p.waitForTimeout(300);
  await p.click('[data-se="gerar"]');
  await p.waitForFunction(() => /Na fila/.test(document.querySelector('[data-se="gerar"]')?.innerText || ""), null, { timeout: 8000 }).catch(() => {});
  const botaoFila = await p.evaluate(() => document.querySelector('[data-se="gerar"]')?.innerText.trim() || "");
  await p.screenshot({ path: `${OUT}/fila-estudio.png` });
  ok("fila no Estúdio: o botão diz «Na fila…» enquanto espera", /Na fila/.test(botaoFila), botaoFila);
  await p.waitForFunction(() => window.__fila.A && window.__fila.B, null, { timeout: 90000 }).catch(() => {});
  const f = await p.evaluate(() => { const st = window.app.store.get(); const lote = (ids) => (ids || []).map((id) => (st.questoes.find((q) => q.id === id) || {}).geracaoId); return { ...window.__fila, loteA: lote(window.__fila.A && window.__fila.A.ids), loteB: lote(window.__fila.B && window.__fila.B.ids) }; });
  ok("fila: a segunda geração espera, com aviso, em vez de ser recusada", f.naFilaDurante === 1 && /Na fila \(B\): começa sozinha quando a geração em andamento terminar/.test(aviso) && !/Já há questões sendo geradas/.test(aviso), JSON.stringify({ naFila: f.naFilaDurante, aviso: aviso.slice(0, 160) }));
  ok("fila: B só começa depois que A termina, e as duas gravam", f.ordem.join(",") === "começa A,termina A,começa B,termina B" && f.A && f.A.ids && f.A.ids.length === 3 && f.B && f.B.ids && f.B.ids.length === 2, JSON.stringify(f));
  ok("fila: cada geração grava no próprio lote", f.loteA.length && f.loteA.every((x) => x === f.A.lote) && f.loteB.length && f.loteB.every((x) => x === f.B.lote) && f.A.lote !== f.B.lote, JSON.stringify({ loteA: f.loteA, loteB: f.loteB }));
  await p.waitForFunction(() => !window.app.store.geracaoEmAndamento() && !document.querySelector(".fc-decisao"), null, { timeout: 120000 }).catch(() => {});
  for (let k = 0; k < 3 && (await p.locator(".modal-overlay, .fc-decisao").count()); k++) { await p.keyboard.press("Escape"); await p.waitForTimeout(250); }
  // Lote dentro de lote (anexos do chat → questões): fechar o de dentro devolve o de fora.
  const pilha = await p.evaluate(() => {
    const s = window.app.store, fora = s.iniciarLoteGeracao("fora"); s.iniciarLoteGeracao("dentro"); s.encerrarLoteGeracao();
    const c = s.addFlashcard({ topicoId: s.get().topicos[0].id, frente: "Pilha de lotes?", verso: "O de fora volta." });
    s.encerrarLoteGeracao(); const id = (c && c.id) || c; const g = s.get().flashcards.find((x) => x.id === id);
    s.removerFlashcard(id); return { fora, gravado: g && g.geracaoId, emAndamento: s.geracaoEmAndamento() };
  });
  ok("pilha: fechar o lote de dentro devolve o de fora", pilha.gravado === pilha.fora && !pilha.emAndamento, JSON.stringify(pilha));
  modo = "normal";
}

ok("sem erro de página", !erros.length, erros.join(" | "));
fs.writeFileSync(path.join(OUT, "resultado.txt"), res.join("\n"));
console.log(`\n${res.filter((x) => x.startsWith("OK")).length} OK, ${res.filter((x) => x.startsWith("FALHA")).length} FALHA`);
await ctx.close();

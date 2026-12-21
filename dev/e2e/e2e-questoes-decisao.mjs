// Ponta a ponta: QUESTÕES geradas passam na conferência do código antes de serem gravadas.
// node e2e-questoes-decisao.mjs <saida>. IA simulada, dados sintéticos, nenhuma chave real.
//  - fonte curta: a janela aparece, nada é gravado enquanto ela está aberta, uma correção só;
//  - «Cancelar» e «Acrescentar fontes» não gravam; «Criar k» grava só as que passaram;
//  - cota esgotada no meio: oferece as prontas e diz o motivo;
//  - lote completo grava direto, com nível pedido, modelo, tempo e custo registrados;
//  - falha total: motivo e «Tentar de novo», que soma às prontas; chave recusada leva a Configurações;
//  - nenhum nome de modelo na tela; o limite da checagem aparece na janela e no aviso do lote;
//  - troca automática aparece na tela; banca, cargo e nome do arquivo não vão no pedido (D5).
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

const A = "A pretensão de reparação civil prescreve em três anos";
const B = "O dano moral dispensa prova do prejuízo na inscrição indevida em cadastro de inadimplentes";
const C = "A responsabilidade objetiva dispensa a demonstração de culpa do agente";
const CURTA = `FONTE CURTA SINTÉTICA. ${A}. ${B}.`;
const COMPLETA = `FONTE COMPLETA SINTÉTICA. ${A}. ${B}. ${C}.`;
const alts = (certa) => [
  { texto: certa, certa: true },
  { texto: "Distrator sintético um com extensão equivalente", certa: false },
  { texto: "Distrator sintético dois com extensão equivalente", certa: false },
  { texto: "Distrator sintético três com extensão equivalente", certa: false },
];
const qA = { regras: [A, B], trecho: A, enunciado: "Qual é o prazo da pretensão de reparação civil?", alternativas: alts("Prescreve em três anos"), justificativa: "A reparação civil prescreve em três anos." };
const qB = { regras: [B, A], trecho: B, enunciado: "João foi inscrito indevidamente em cadastro de inadimplentes. Precisa provar o prejuízo?", alternativas: alts("Não, o dano moral dispensa prova do prejuízo"), justificativa: "Na inscrição indevida, o dano moral dispensa prova do prejuízo." };
const qC = { regras: [C, A, B], trecho: C, enunciado: 'Considere o trecho: "A responsabilidade objetiva dispensa a demonstração de culpa do agente". O que caracteriza essa responsabilidade?', alternativas: alts("A dispensa da demonstração de culpa"), justificativa: "A responsabilidade objetiva dispensa a culpa." };
// As que a conferência tem de barrar: sem gabarito, trecho inventado, artigo fora da fonte, repetida.
const RUINS = [
  { ...qC, enunciado: "RUIM sem gabarito?", alternativas: alts("x").map((a) => ({ texto: a.texto, certa: false })) },
  { ...qC, enunciado: "RUIM trecho inventado?", trecho: "frase que não consta de lugar nenhum do material" },
  { ...qA, enunciado: "RUIM artigo fora da fonte?", justificativa: "Conforme o art. 944." },
  { ...qA, enunciado: "RUIM repetida?" },
];
const item = (trecho, afirmacao, gabarito, justificativa) => ({ regras: [trecho, trecho === A ? B : A], trecho, afirmacao, gabarito, justificativa }); // regras: o nível difícil combina duas frases
const ceA = item(A, "A pretensão de reparação civil prescreve em cinco anos.", "errado", "Prescreve em três anos.");
const ceB = item(B, "Na inscrição indevida em cadastro de inadimplentes, o dano moral dispensa prova do prejuízo.", "certo", "O dano moral dispensa prova do prejuízo.");
const ceRuim = item(C, "RUIM sem gabarito", "", "x");

const ctx = await abrirPerfil("qd-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
const corpos = [], corposRev = []; let modo = "normal";
await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (!u.startsWith("https://generativelanguage.googleapis.com/")) return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  const corpo = r.request().postData() || "";
  let b = {}; try { b = JSON.parse(corpo); } catch (_) {}
  const sys = ((b.systemInstruction || {}).parts || []).map((x) => x.text).join("");
  const txt = (b.contents || []).map((c) => (c.parts || []).map((x) => x.text).join("")).join("");
  const json = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }], usageMetadata: { promptTokenCount: 1200, candidatesTokenCount: 600 } }) });
  // Revisão da IA (Onda 2): a revisora simulada pega as RUINS (como a de verdade pegaria o trecho inventado e o
  // artigo errado) e confirma as outras.
  if (/professor revisor/.test(sys)) {
    corposRev.push(corpo);
    let lista = []; try { lista = JSON.parse(txt.slice(txt.indexOf("A REVISAR (JSON):") + 17).trim()); } catch (_) {}
    return json({ pareceres: lista.map((x) => (/RUIM/.test(JSON.stringify(x)) ? { idx: x.idx, veredito: "descartar", motivo: "erro jurídico sem conserto (simulado)" } : { idx: x.idx, veredito: "ok", motivo: "confere (simulado)" })) });
  }
  const mc = /elaborador de questões|elabora questões de múltipla escolha/.test(sys), ce = /itens CERTO\/ERRADO/.test(sys);
  if (mc || ce) {
    corpos.push(corpo);
    const correcao = /Esta é a CORREÇÃO/.test(txt);
    if (modo === "cota" && correcao) return r.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: { message: "quota (simulado)" } }) });
    if (modo === "fora" || modo === "chave") return r.fulfill({ status: modo === "fora" ? 503 : 403, contentType: "application/json", body: JSON.stringify({ error: { message: "models/gemini-x (simulado)" } }) });
    if (modo === "soA") return json({ questoes: [qA] });
    if (modo === "sfLonga") {
      const sfL = (i) => ({ enunciado: `Questão conceitual longa ${i} sobre responsabilidade civil.`, alternativas: [`A responsabilidade objetiva dispensa a demonstração de culpa do agente causador do dano, bastando conduta, resultado e nexo causal (${i})`, `Exige dolo específico (${i})`, `Dispensa nexo causal (${i})`, `Dispensa dano (${i})`], correta: 0 });
      const sfB1 = { enunciado: "Qual distinção conceitual separa responsabilidade objetiva e subjetiva?", alternativas: ["A responsabilidade objetiva dispensa culpa do agente", "A responsabilidade subjetiva dispensa nexo causal", "A responsabilidade objetiva exige dolo direto", "Ambas dispensam a existência de dano efetivo"], correta: 0 };
      const sfB2 = { enunciado: "Em que consiste a excludente de responsabilidade por caso fortuito externo?", alternativas: ["Evento imprevisível e alheio ao risco da atividade", "Fato interno previsível ligado à organização empresarial", "Culpa concorrente leve atribuída ao próprio fornecedor", "Descumprimento voluntário de dever contratual acessório"], correta: 0 };
      return json({ questoes: correcao ? [sfL(5), sfL(6)] : [sfL(1), sfL(2), sfL(3), sfL(4), sfB1, sfB2] });
    }
    if (modo === "comExtras") {
      return json({ questoes: [qA, qB, qC] });
    }
    if (modo === "webMisto") {
      const payload = correcao
        ? { itens: [{ afirmacao: "A responsabilidade objetiva exige comprovação de dolo específico do causador.", gabarito: "errado", justificativa: "Não exige dolo." }] }
        : { itens: [{ afirmacao: "A responsabilidade objetiva prescinde da prova de culpa do agente causador.", gabarito: "certo", justificativa: "Dispensa culpa." }] };
      const grounding = correcao ? {} : { groundingChunks: [{ web: { uri: "https://exemplo.gov.br/rodada1", title: "Fonte Rodada 1" } }] };
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] }, groundingMetadata: grounding }], usageMetadata: { promptTokenCount: 800, candidatesTokenCount: 400 } }) });
    }
    // Onda 1: gerar questões começa no 3 Flash (escada forte); a troca é para o degrau seguinte.
    if (modo === "troca" && u.includes("gemini-3-flash-preview")) return r.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: { message: "quota (simulado)" } }) });
    if (/FONTE COMPLETA/.test(txt)) return json(ce ? { itens: [ceA, ceB] } : { questoes: [qA, qB, qC] });
    return json(ce ? { itens: [ceA, ceB, ceRuim] } : { questoes: correcao ? RUINS : [qA, qB, ...RUINS] });
  }
  return json({});
});
const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
const ids = await p.evaluate(([curta, completa]) => {
  const s = window.app.store; const st = s.get();
  s.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "", iaModelo: "" });
  st.concurso.banca = "Banca Sintética"; st.concurso.cargo = "Cargo do Órgão Sintético";
  const t1 = st.topicos[0], t2 = st.topicos[1]; const id = (x) => (x && x.id) || x;
  const m = curta.split(". ");
  return {
    rc: id(s.addResumo({ titulo: "Resumo curto VUNESP 2023", conteudoHTML: `<p>${curta}</p>`, topicoId: t1.id })),
    rk: id(s.addResumo({ titulo: "Resumo completo sintético", conteudoHTML: `<p>${completa}</p>`, topicoId: t1.id })),
    d: id(s.addDocumento({ titulo: "Prova VUNESP 2023", texto: curta, topicoId: t1.id })),
    i: id(s.addIndicacao({ tipo: "lei", referencia: "Art. 1 (sintético)", texto: curta, topicoId: t1.id })),
    m: id(s.addMapaMental({ titulo: "Mapa curto", arvore: { titulo: m[0], ramos: m.slice(1).map((f) => ({ titulo: f, ramos: [] })) }, topicoId: t1.id })),
    t1: t1.id, t2: t2.id,
  };
}, [CURTA, COMPLETA]);

const nQ = () => p.evaluate(() => window.app.store.get().questoes.length);
const ultimas = (n0) => p.evaluate((n0) => window.app.store.get().questoes.slice(n0).map((q) => ({ e: q.enunciado, g: q.alternativas[q.gabarito], f: q.formato, banca: q.banca, nivel: q.nivel, j: q.justificativa, t: q.trecho, ger: q.geracao })), n0);
// A IA simulada devolve sempre as mesmas questões, e o app recusa as que já existem: cada cenário começa
// com as anteriores irreconhecíveis (sem mudar a contagem).
const ESQUECER = `for (const q of window.app.store.get().questoes) if (q.geracao && !q.cenario) { q.cenario = 1; q.trecho = ""; q.enunciado = "Cenário anterior " + q.id; if (q.formato !== "ce") q.alternativas = q.alternativas.map((_, i) => "Opção " + i + " de " + q.id); }`;
const disparar = async (expr) => { await p.evaluate(ESQUECER); return p.evaluate(([e, ids]) => {
  window.__q = null; const s = window.app.store;
  Promise.resolve().then(() => new Function("s", "ids", "return (async () => " + e + ")()")(s, ids))
    .then((r) => { window.__q = { n: Array.isArray(r) ? r.length : -1 }; }, (err) => { window.__q = { erro: (err && err.code) || String(err) }; });
}, [expr, ids]); };
const desfecho = async () => { await p.waitForFunction(() => window.__q, null, { timeout: 15000 }).catch(() => {}); return p.evaluate(() => window.__q); };
const janela = async () => { await p.waitForSelector(".fc-decisao", { timeout: 15000 }).catch(() => {}); return p.evaluate(() => { const j = document.querySelector(".fc-decisao"); if (j) j.querySelectorAll("details.fc-decisao-det").forEach((d) => { d.open = true; }); /* V9: o detalhe vem recolhido; o aluno abre «Ver detalhes», lê e fecha */ if (!j) return null; const r = { txt: j.innerText.replace(/\s+/g, " "), botoes: [...j.querySelectorAll("[data-v]")].map((b) => b.getAttribute("data-v")).join() }; j.querySelectorAll("details.fc-decisao-det").forEach((d) => { d.open = false; }); return r; }); };
const escolher = (v) => p.click(`.fc-decisao [data-v="${v}"]`);
const fechar = async () => { for (let k = 0; k < 3 && (await p.locator(".modal-overlay, .janela-fluxo, [role=dialog]").count()); k++) { await p.keyboard.press("Escape"); await p.waitForTimeout(250); } };

const MODELO = /gemini|flash-lite|\bmodelo/i;
const J = JSON.stringify(CURTA);
const CAMINHOS = [ // nome, expressão, formato, escolha, gravadas, máximo de pedidos à IA
  ["trecho", `s.gerarQuestoesDeTrecho({ texto: ${J}, contexto: 'Prova VUNESP 2023', fonteId: ids.d, tipo: 'material', n: 5, dificuldade: 'dificil' })`, "mc", "criar", 2, 6],
  ["material", "s.gerarQuestoesDeDoc(ids.d, 5)", "mc", "cancelar", 0, 6],
  ["material C/E", "s.gerarQuestoesCEDeDoc(ids.d, 5)", "ce", "criar", 2, 6],
  ["material em partes (laço da tela)", "s.gerarQuestoesDecidindo({ pedidos: 10, origem: {} }, async () => { await s.gerarQuestoesDeDoc(ids.d, 5); await s.gerarQuestoesDeDoc(ids.d, 5); })", "mc", "criar", 2, 12],
  ["tópico", `s.gerarQuestoesDeTopico(ids.t1, ${J}, 5)`, "mc", "criar", 2, 6],
  ["tópico C/E", `s.gerarQuestoesDeTopico(ids.t1, ${J}, 5, 'medio', null, 'ce')`, "ce", "criar", 2, 6],
  ["vários tópicos", `s.gerarQuestoesDeTopicos(ids.t1, ${J}, [ids.t2], 10)`, "mc", "criar", 2, 12],
  ["lei seca", "s.gerarQuestoesDeIndicacao(ids.i, 5)", "mc", "criar", 2, 6],
  ["lei seca C/E", "s.gerarQuestoesDeIndicacao(ids.i, 5, 'medio', 'ce')", "ce", "criar", 2, 6],
  ["mapa mental", "s.gerarQuestoesDeMapa(ids.m, 5)", "mc", "criar", 2, 6],
  ["mapa mental C/E", "s.gerarQuestoesCEDeMapa(ids.m, 5)", "ce", "criar", 2, 6],
  ["resumo", "s.gerarQuestoesDeResumo(ids.rc, 5)", "mc", "fontes", 0, 6],
  ["resumo C/E", "s.gerarQuestoesCEDeResumo(ids.rc, 5)", "ce", "criar", 2, 6],
  ["várias fontes", "(async () => { const f = await import('/src/fontes-multi.js'); const e = await f.montarEscopoMulti(s, ['res:' + ids.rc, 'doc:' + ids.d]); return s.gerarQuestoesDeEscopo(e, 5); })()", "mc", "criar", 2, 18],
];
for (const [nome, expr, formato, escolha, esperado, maxIA] of CAMINHOS) {
  const n0 = await nQ(), c0 = corpos.length;
  await disparar(expr);
  const j = await janela();
  ok(`${nome}: pergunta antes de gravar, e nada é gravado com a janela aberta`, !!j && /(2 questões ficaram prontas|2 itens ficaram prontos), e você pediu (5|10)/.test(j.txt) && /Nada foi gravado ainda/.test(j.txt) && (await nQ()) === n0, j ? j.txt.slice(0, 260) : "(sem janela)");
  // Onda 2 (pediu N, recebe N): repõe sozinho, em rodadas, e para quando nada novo aparece (teto contra laço).
  ok(`${nome}: repõe sozinho e para quando nada novo aparece`, corpos.slice(c0).filter((c) => /Esta é a CORREÇÃO/.test(c)).length >= 2 && corpos.length - c0 <= maxIA, String(corpos.length - c0));
  if (nome === "trecho") {
    ok("a janela diz o que descartou, inclusive o que a revisão da IA recusou", /com defeito de formato ou de gabarito/.test(j.txt) && /refeitas? porque a revisão da IA achou erro sem conserto/.test(j.txt) && /repetida/.test(j.txt) && !/citação que não está na fonte/.test(j.txt), j.txt);
    ok("a janela diz o que a revisão da IA confere, sem nome de modelo", /filtros de formato, repetição e extensão das alternativas/.test(j.txt) && /a revisão da IA confere o gabarito e a correção jurídica/.test(j.txt) && !MODELO.test(j.txt), j.txt);
    await p.screenshot({ path: `${OUT}/questoes-decisao.png` });
  }
  if (!j) continue;
  await escolher(escolha);
  const f = await desfecho(); await p.waitForTimeout(250);
  const nov = await ultimas(n0);
  ok(`${nome}: «${escolha}» grava ${esperado}`, nov.length === esperado && (esperado ? f.n === esperado : f.erro === "FC_NADA_GRAVADO"), JSON.stringify(f) + " " + nov.length);
  ok(`${nome}: nada barrado foi gravado, e o formato é o pedido`, nov.every((q) => !/RUIM/.test(q.e) && q.f === formato && !q.banca && q.t && q.j && q.ger.nivelPedido && q.ger.lote.modelos.length), JSON.stringify(nov).slice(0, 300));
  if (formato === "mc" && esperado) ok(`${nome}: o gabarito acompanha o embaralhamento`, nov.every((q) => /três anos|dispensa prova/.test(q.g)), nov.map((q) => q.g).join(" | "));
  if (escolha === "fontes") {
    await p.waitForTimeout(600);
    ok("«Acrescentar fontes» abre «Várias fontes» com a origem marcada", await p.evaluate((rid) => { const c = document.querySelector(`input[data-se="fonte"][value="res:${rid}"]`); return !!c && c.checked; }, ids.rc));
    await fechar();
  }
}
ok("D5: nenhum pedido leva banca, cargo, nome de arquivo ou ano de prova", corpos.length > 10 && !corpos.some((c) => /Banca Sintética|Órgão Sintético|VUNESP|Cebraspe|FGV|2023/i.test(c)), (corpos.join(" ").match(/.{40}(Banca Sintética|Órgão Sintético|VUNESP|Cebraspe|FGV|2023).{20}/i) || [""])[0]);

// Cota esgotada no meio: oferece as prontas, diz o motivo e não sugere mais fontes.
{
  // Onda 5 (§7): o sistema insiste sozinho no limite por minuto antes de desistir; aqui com esperas curtas.
  await p.evaluate(() => { window.app.store.get().config._esperasInsistir = [200, 200]; });
  modo = "cota"; const n0 = await nQ();
  await disparar("s.gerarQuestoesDeResumo(ids.rc, 5)");
  const j = await janela();
  ok("cota no meio: diz que falhou, por quê e o que fazer", !!j && /A geração falhou antes de terminar: o limite por minuto da IA continuou atingido em todas as opções, mesmo depois de eu esperar e tentar de novo/.test(j.txt) && !MODELO.test(j.txt) && j.botoes === "criar,repetir,ajustar,cancelar" && (await nQ()) === n0, JSON.stringify(j));
  await p.screenshot({ path: `${OUT}/questoes-decisao-cota.png` });
  await escolher("criar"); await desfecho(); ok("cota no meio: «Criar» grava as 2 prontas", (await nQ()) === n0 + 2);
  modo = "normal";
}
// Falha total: nada pronto, motivo conhecido e próxima ação. «Tentar de novo» soma às prontas.
{
  modo = "fora"; const n0 = await nQ();
  await disparar("s.gerarQuestoesDeResumo(ids.rk, 3)");
  let j = await (async () => { await p.waitForSelector(".fc-decisao", { timeout: 60000 }).catch(() => {}); return janela(); })();
  ok("falha total: motivo simples, «Tentar de novo» e «Ajustar o pedido»", !!j && /Nenhuma questão ficou pronta/.test(j.txt) && /A geração falhou: o serviço (da IA está (sobrecarregado|fora do ar)|da IA do Google ficou fora do ar em todas as opções, mesmo depois de eu insistir)/.test(j.txt) && !MODELO.test(j.txt) && j.botoes === "repetir,ajustar,cancelar", JSON.stringify(j));
  for (const [w, h] of [[1366, 860], [390, 844]]) for (const tema of ["claro", "escuro"]) { await p.setViewportSize({ width: w, height: h }); await p.evaluate((t) => window.app.store.setConfig({ tema: t }), tema); await p.waitForTimeout(350); await p.screenshot({ path: `${OUT}/falha-total-${w}-${tema}.png` }); }
  await p.setViewportSize({ width: 1366, height: 860 });
  modo = "soA"; await escolher("repetir"); await p.waitForTimeout(300); j = await janela();
  ok("«Tentar de novo»: gera outra vez, e a falha anterior some do texto", !!j && /1 questão ficou pronta, e você pediu 3/.test(j.txt) && !/falhou/.test(j.txt) && (await nQ()) === n0, JSON.stringify(j));
  modo = "normal"; await escolher("repetir");
  const f = await desfecho(); const nov = await ultimas(n0);
  ok("«Tentar de novo» soma às prontas, sem repetir nem passar do pedido", f.n === 3 && nov.length === 3 && new Set(nov.map((q) => q.e)).size === 3, JSON.stringify(f) + nov.map((q) => q.e).join(" | "));
  modo = "fora"; await disparar("s.gerarQuestoesDeResumo(ids.rk, 3)"); await p.waitForSelector(".fc-decisao", { timeout: 60000 }); await escolher("ajustar"); await p.waitForTimeout(700);
  ok("«Ajustar o pedido» abre a geração com a fonte marcada", await p.evaluate((rid) => { const c = document.querySelector(`input[data-se="fonte"][value="res:${rid}"]`); return !!c && c.checked; }, ids.rk)); await fechar();
  modo = "chave"; await disparar("s.gerarQuestoesDeResumo(ids.rk, 3)"); await p.waitForSelector(".fc-decisao", { timeout: 60000 }); j = await janela();
  ok("chave recusada: leva a Configurações, sem insistir", /a chave da IA não foi aceita/.test(j.txt) && j.botoes === "config,cancelar", JSON.stringify(j));
  await p.evaluate(() => { const n = window.app.navigate; window.__rota = ""; window.app.navigate = (r, ...x) => { window.__rota = r; window.app.navigate = n; return n.call(window.app, r, ...x); }; });
  await escolher("config"); await p.waitForTimeout(700); ok("«Abrir Configurações» abre a tela", (await p.evaluate(() => window.__rota)) === "config");
  modo = "normal";
}
// Lote completo, com o modelo configurado fora do ar: grava direto e a tela diz quem respondeu.
for (const [m, nome] of [["normal", "modelo configurado"], ["troca", "outro modelo"]]) {
  modo = m; const n0 = await nQ();
  await p.evaluate(() => { window.__lote = window.app.store.iniciarLoteGeracao("do resumo sintético"); });
  await disparar("s.gerarQuestoesDeResumo(ids.rk, 3, 'dificil')");
  const f = await desfecho();
  await p.evaluate(() => { const s = window.app.store; s.encerrarLoteGeracao(); window.app.navigate("pratica", { lote: window.__lote, loteRotulo: "do resumo sintético" }); });
  await p.waitForSelector(".lote-banner"); await p.waitForTimeout(400);
  // Frente 63 (C11): desde o #186 (bb0b252) o banner traz só o resumo; o limite da checagem, a troca de
  // IA e o tempo ficam no detalhe do «i» (`lote-toggle-detalhe`). O custo não aparece mais na tela.
  const btI = p.locator('.lote-banner [data-action="lote-toggle-detalhe"]').first();
  if ((await btI.count()) && !(await p.locator(".lote-detalhe").count())) { await btI.click(); await p.waitForSelector(".lote-detalhe"); await p.waitForTimeout(200); } // o aberto/fechado persiste entre as rodadas
  const b = await p.evaluate(() => { const x = document.querySelector(".lote-banner"); const i = x.querySelector(".lote-info-btn"); return { txt: x.innerText.replace(/\s+/g, " "), dica: i ? i.getAttribute("data-tip") || "" : "", temI: !!i }; });
  const nov = await ultimas(n0);
  ok(`${nome}: lote completo grava direto, sem janela`, f.n === 3 && nov.length === 3 && !(await p.locator(".fc-decisao").count()), JSON.stringify(f));
  const badgesNivel = await p.evaluate(() => [...document.querySelectorAll(".nivel-badge")].map((el) => el.textContent.trim()));
  ok(`${nome}: registra nível pedido e tempo, sem custo (Onda 1), e exibe como Pedido à IA`, nov.every((q) => q.ger.nivelPedido === "dificil" && q.nivel === "Difícil" && q.ger.lote.usd === undefined && q.ger.lote.ms >= 0) && badgesNivel.length >= 3 && badgesNivel.every((t) => t === "Pedido à IA: Difícil"), JSON.stringify({ ger: nov[0] && nov[0].ger, nivel: nov[0] && nov[0].nivel, badgesNivel }));
  ok(`${nome}: o detalhe do «i» traz o limite da checagem e o tempo; sem custo nem nome de modelo`, b.temI && /Praticando só as 3 questões/.test(b.txt) && /filtros de formato, repetição e extensão das alternativas/.test(b.txt) && /a revisão da IA confere o gabarito e a correção jurídica/.test(b.txt) && /Revisão da IA \(gabarito e correção jurídica\): 3 confirmadas/.test(b.txt) && /respostas? da IA, \d+ s\./.test(b.txt) && !/US\$|custo/i.test(b.txt + b.dica) && !MODELO.test(b.txt + b.dica) && !/conferid|com apoio/i.test(b.txt + b.dica), b.txt + " / " + b.dica);
  for (const [w, h] of [[1366, 860], [390, 844]]) for (const tema of ["claro", "escuro"]) { await p.setViewportSize({ width: w, height: h }); await p.evaluate((t) => window.app.store.setConfig({ tema: t }), tema); await p.waitForTimeout(350); await p.screenshot({ path: `${OUT}/aviso-lote-${m}-${w}-${tema}.png` }); }
  await p.setViewportSize({ width: 1366, height: 860 }); await p.waitForTimeout(300);
  ok(`${nome}: ${m === "troca" ? "a troca aparece na tela" : "sem aviso de troca"}`, /troca automática da IA/.test(b.txt) === (m === "troca"), b.txt);
  if (m === "normal") {
    // Responder mostra a justificativa também na múltipla escolha.
    await p.locator('.alt-btn[data-action="responder"]').first().click(); await p.waitForTimeout(400);
    ok("múltipla escolha: a justificativa aparece depois da resposta", /Justificativa:/.test(await p.locator(".ce-justif").first().innerText().catch(() => "")));
  }
}
modo = "normal";
// Geração sem material: a banca digitada no tema não vai à IA; só a banca, pede o assunto sem chamar.
for (const tema of ["FGV", "questões da banca Banca Sintética", "estilo Cebraspe 2023"]) {
  const c0 = corpos.length;
  const e = await p.evaluate(async (t) => { try { await window.app.store.gerarQuestoesSemFonte(t, 2); return ""; } catch (x) { return (await import("/src/util.js")).humanizarErroIA(x); } }, tema);
  ok(`sem material, tema «${tema}»: pede o assunto e não chama a IA`, /^Diga o assunto/.test(e) && corpos.length === c0, e);
}
{
  const c0 = corpos.length;
  for (const f of ["mc", "ce"]) { await disparar(`s.gerarQuestoesSemFonte('Prescrição, estilo da banca Banca Sintética (FGV 2023)', 2, 'medio', false, '${f}')`); if (f === "mc") await desfecho(); else { await p.waitForFunction(() => window.__q || document.querySelector(".fc-decisao")); if (await p.locator(".fc-decisao").count()) await escolher("cancelar"); await desfecho(); } }
  const c = corpos.slice(c0);
  ok("sem material, tema com banca: só a matéria vai à IA (múltipla escolha e C/E)", c.length >= 2 && c.every((x) => /Tema: Prescrição/.test(x) && !/Banca Sintética|FGV|2023/.test(x)), String(c.length));
}
// Sem material, 4+ descartes por tamanho (< n prontas após 1 reposição): não grava em silêncio e abre a janela de decisão.
{
  modo = "sfLonga"; const n0 = await nQ(); const c0 = corpos.length;
  await disparar("s.gerarQuestoesSemFonte('Responsabilidade civil', 3, 'medio', false, 'mc')");
  const j = await janela();
  ok("sem material, < n itens por tamanho: repõe em rodadas, para sem progresso, e nada é gravado enquanto janela está aberta", (await nQ()) === n0 && corpos.length - c0 >= 3 && corpos.length - c0 <= 6, `${await nQ()} vs ${n0} (${corpos.length - c0} chamadas)`);
  ok("sem material, < n itens por tamanho: janela mostra quantidade, motivo de tamanho e opções",
    !!j && /2 questões ficaram prontas, e você pediu 3/.test(j.txt) && /\d+ com a alternativa correta muito mais longa que as erradas/.test(j.txt) && /criar/.test(j.botoes) && /repetir/.test(j.botoes) && /cancelar/.test(j.botoes),
    JSON.stringify(j));
  await escolher("criar"); await desfecho();
  ok("sem material, < n itens por tamanho: «Criar» grava só as 2 equilibradas", (await nQ()) === n0 + 2, `${await nQ()} vs ${n0 + 2}`);
  modo = "normal";
}
// Lote completo com extras: grava só n, exibe «Incluir +k extras» na .lote-banner sem pop-up e inclusão é idempotente.
{
  modo = "comExtras"; const n0 = await nQ();
  await p.evaluate(() => { window.__loteEx = window.app.store.iniciarLoteGeracao("do resumo com extras"); });
  await disparar("s.gerarQuestoesDeResumo(ids.rk, 1, 'medio')");
  const f = await desfecho();
  await p.evaluate(() => { window.app.store.encerrarLoteGeracao(); window.app.navigate("pratica", { lote: window.__loteEx, loteRotulo: "do resumo com extras" }); });
  await p.waitForSelector(".lote-banner"); await p.waitForTimeout(300);
  const btnEx = await p.evaluate(() => ({ n: window.app.store.get().questoes.length, ex: window.app.store.extrasDoLote(window.__loteEx).length, txt: document.querySelector('[data-action="lote-incluir-extras"]')?.textContent?.trim() || "" }));
  ok("extras na faixa: grava só n, sem pop-up, e oferece «Incluir +2 extras»", f.n === 1 && btnEx.n === n0 + 1 && btnEx.ex === 2 && btnEx.txt === "Incluir +2 extras", JSON.stringify(btnEx));
  // Falha de persistência simulada: rollback em memória, preserva os 2 extras e mantém o botão para nova tentativa.
  await p.evaluate(() => {
    window.__origGravarAgora = window.app.store.gravarAgora;
    window.app.store.gravarAgora = async () => false;
    document.querySelector('[data-action="lote-incluir-extras"]').click();
  });
  await p.waitForTimeout(350);
  const posFalha = await p.evaluate(() => {
    window.app.store.gravarAgora = window.__origGravarAgora;
    return { n: window.app.store.get().questoes.length, ex: window.app.store.extrasDoLote(window.__loteEx).length, txt: document.querySelector('[data-action="lote-incluir-extras"]')?.textContent?.trim() || "" };
  });
  ok("extras na faixa: falha de persistência faz rollback, preserva extras e mantém botão", posFalha.n === n0 + 1 && posFalha.ex === 2 && posFalha.txt === "Incluir +2 extras", JSON.stringify(posFalha));
  // Nova tentativa com duplo clique: aguarda persistência real, inclui uma única vez (idempotente) e remove o botão.
  await p.evaluate(() => {
    const b = document.querySelector('[data-action="lote-incluir-extras"]');
    b.click(); b.click();
  });
  await p.waitForTimeout(450);
  const posEx = await p.evaluate(() => ({ n: window.app.store.get().questoes.length, ex: window.app.store.extrasDoLote(window.__loteEx).length, temBtn: !!document.querySelector('[data-action="lote-incluir-extras"]') }));
  ok("extras na faixa: nova tentativa com duplo clique inclui uma única vez e remove o botão", posEx.n === n0 + 3 && posEx.ex === 0 && !posEx.temBtn, JSON.stringify(posEx));
  modo = "normal";
}
// Sem fonte com rodadas mistas (web na 1ª, sem grounding na 2ª): cada questão preserva selo e fontes da sua chamada.
{
  modo = "webMisto"; const n0 = await nQ();
  await disparar("s.gerarQuestoesSemFonte('Responsabilidade civil', 2, 'medio', true, 'ce')");
  await desfecho();
  const qsWeb = await p.evaluate((i0) => window.app.store.get().questoes.slice(i0).map((q) => ({ selo: q.selo, fonte: q.fonte })), n0);
  const aWeb = qsWeb.find((q) => q.selo === "web"), aSem = qsWeb.find((q) => q.selo === "semfonte");
  ok("sem fonte web rodadas mistas: cada questão guarda selo e links apenas da sua chamada",
    qsWeb.length === 2 && !!aWeb && /^Fonte na web/.test(aWeb.fonte?.titulo || "") && (aWeb.fonte?.web || []).length === 1 && !!aSem && /^Sem fonte/.test(aSem.fonte?.titulo || "") && !aSem.fonte?.web,
    JSON.stringify(qsWeb));
  modo = "normal";
}
// Nenhum aviso sobre a janela: nem o «Nada foi criado» anterior, nem o «Gerando…», nem um que chegue depois.
for (const [w, h] of [[390, 844], [360, 640], [1366, 860]]) for (const m of ["normal", "cota"]) {
  modo = m; await p.setViewportSize({ width: w, height: h });
  const abrir = () => p.evaluate(ESQUECER).then(() => p.evaluate(async (ids) => { const ui = await import("/src/ui.js"); window.__q = null; ui.comOcupado(() => window.app.store.gerarQuestoesDeResumo(ids.rc, 5), { msg: "Gerando questões…" }).then(() => { window.__q = 1; }); }, ids));
  await abrir(); await janela(); await escolher("cancelar"); await desfecho(); // deixa o «Nada foi criado» na tela
  await abrir(); await janela();
  await p.evaluate(async () => { (await import("/src/ui.js")).toast("Aviso que chegou depois", "erro"); }); await p.waitForTimeout(450);
  const r = await p.evaluate(() => {
    const j = document.querySelector(".fc-decisao").getBoundingClientRect();
    const av = [...document.querySelectorAll("#toasts .toast")].map((t) => ({ t: t.textContent, r: t.getBoundingClientRect() })).filter((x) => x.r.height);
    const livres = [...document.querySelectorAll(".fc-decisao [data-v]")].every((b) => { const q = b.getBoundingClientRect(); return [0.1, 0.5, 0.9].every((f) => b.contains(document.elementFromPoint(q.left + q.width * f, q.top + q.height / 2))); });
    return { visiveis: av.map((x) => x.t), sobre: av.filter((x) => x.r.bottom > j.top && x.r.top < j.bottom && x.r.right > j.left && x.r.left < j.right).map((x) => x.t), livres };
  });
  ok(`${w}×${h} (${m}): nenhum aviso sobre a janela e botões livres`, !r.sobre.length && r.livres && r.visiveis.includes("Aviso que chegou depois") && !r.visiveis.some((t) => /Nada foi criado|Gerando/.test(t)), JSON.stringify(r));
  if (w === 360 && m === "cota") { // V9: «Ver detalhes» aberto no celular pequeno não corta a janela; ela rola até os botões
    const d = await p.evaluate(async () => { const j = document.querySelector(".fc-decisao"); j.querySelectorAll("details.fc-decisao-det").forEach((x) => { x.open = true; }); await new Promise((r) => setTimeout(r, 80)); const a = j.getBoundingClientRect(); const b = j.querySelector("[data-v]:last-of-type"); b.scrollIntoView({ block: "nearest" }); await new Promise((r) => setTimeout(r, 80)); const q = b.getBoundingClientRect(); const ok = a.top >= 0 && a.bottom <= innerHeight && q.top >= 0 && q.bottom <= innerHeight && b.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)); return { ok, topo: a.top, base: a.bottom, alt: innerHeight }; });
    await p.screenshot({ path: path.join(OUT, "v9-detalhe-aberto-360.png") }).catch(() => {});
    await p.evaluate(() => document.querySelectorAll(".fc-decisao details.fc-decisao-det").forEach((x) => { x.open = false; }));
    ok("360×640: com «Ver detalhes» aberto a janela cabe na tela e rola até os botões", d.ok, JSON.stringify(d));
  }
  await p.waitForTimeout(2600);
  for (const tema of ["claro", "escuro"]) { await p.evaluate((t) => window.app.store.setConfig({ tema: t }), tema); await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/decisao-${m}-${w}-${tema}-depois.png` }); }
  await escolher("cancelar"); await desfecho();
}
modo = "normal"; await p.setViewportSize({ width: 1366, height: 860 });
// Segunda geração antes de a primeira terminar: recusada com aviso; a primeira não perde nada.
{
  const n0 = await nQ();
  const r = await p.evaluate(async (ids) => {
    const s = window.app.store;
    s.iniciarLoteGeracao("primeira"); const a = s.gerarQuestoesDeResumo(ids.rk, 3);
    s.iniciarLoteGeracao("segunda"); let e = ""; try { await s.gerarQuestoesDeResumo(ids.rk, 3); } catch (x) { e = (await import("/src/util.js")).humanizarErroIA(x); }
    s.encerrarLoteGeracao(); const k = (await a).length; s.encerrarLoteGeracao(); return { e, k };
  }, ids);
  ok("duas gerações ao mesmo tempo: a segunda é recusada com aviso, a primeira fica inteira", /Já há questões sendo geradas/.test(r.e) && r.k === 3 && (await nQ()) === n0 + 3, JSON.stringify(r));
}
// Dispositivo sem texto: erro claro, sem chamar a IA.
{
  const c0 = corpos.length;
  await p.evaluate(() => { const s = window.app.store; window.__ind = s.addIndicacao({ tipo: "lei", referencia: "Art. 2 (sem texto)", texto: "", topicoId: null }); });
  const e = await p.evaluate(async () => { const s = window.app.store; const i = window.__ind; try { await s.gerarQuestoesDeIndicacao((i && i.id) || i, 2); return ""; } catch (x) { return (await import("/src/util.js")).humanizarErroIA(x); } });
  ok("dispositivo sem texto: avisa e não chama a IA", /está sem o texto/.test(e) && corpos.length === c0, e);
}
ok("sem erro de JavaScript", !erros.length, erros.join(" | "));
await ctx.close();
const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - f} OK, ${f} FALHA`); process.exit(f ? 1 : 0);

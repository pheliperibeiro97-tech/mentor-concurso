// Onda 6 (seção 8, decisões do usuário): a IA age sozinha onde o aluno mais precisa. IA simulada, dados sintéticos.
//  1. Errou a questão: o professor comenta SOZINHO (carregando → comentário), uma vez; acertou: nada automático.
//  2. Esqueceu o flashcard («Errei»): a explicação chega sozinha no painel «Por que você errou?» (normal e foco).
//  3. Configurações › IA: desligar volta a ser só pelo botão.
// node e2e-onda6-presenca.mjs <saida>
import { abrirPerfil } from "./perfil.mjs"; import { popular } from "./popular.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-onda6p"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const pedidos = []; let atraso = 1800;
const ctx = await abrirPerfil("o6p-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (!u.startsWith("https://generativelanguage.googleapis.com/")) return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (_) {}
  const sys = ((b.systemInstruction || {}).parts || []).map((x) => x.text).join("");
  const txt = (b.contents || []).map((c) => (c.parts || []).map((x) => x.text).join("")).join("\n");
  const json = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }] }) });
  if (/Comente o gabarito/.test(sys)) {
    pedidos.push({ tipo: "comentar", sys, txt }); emVoo++; maxEmVoo = Math.max(maxEmVoo, emVoo); await new Promise((x) => setTimeout(x, atraso)); emVoo--;
    return json({ resumido: "O juiz está **impedido**: o irmão advogado da parte é hipótese objetiva do art. 144, III, do CPC.", detalhado: "**O instituto.** Impedimento (art. 144) é objetivo; suspeição (art. 145) é subjetiva.", porques: ["Certa: art. 144, III.", "Errada: suspeição é o art. 145.", "Errada: o juiz não pode julgar.", "Errada: não há afastamento."] });
  }
  if (/Explique o conteúdo deste flashcard/.test(sys)) {
    pedidos.push({ tipo: "fc", sys, txt }); await new Promise((x) => setTimeout(x, atraso));
    return json({ resumido: "Parente até o 3º grau advogando para a parte gera **impedimento** (art. 144, III, do CPC).", detalhado: "O impedimento é objetivo e não depende de prova de parcialidade." });
  }
  if (/revisor jurídico/.test(sys)) return json({ erros: [] });
  if (/Recebe o RESUMO DA SEMANA/.test(sys)) {
    pedidos.push({ tipo: "semana", sys, txt }); await new Promise((x) => setTimeout(x, atraso));
    return json({ comentario: "Semana boa de prática, mas a revisão ficou para trás: 3 tópicos vencidos.", ajustes: [{ texto: "Reserve 30 minutos amanhã para as revisões vencidas.", onde: "revisoes" }] });
  }
  if (/ROTEADOR de comandos/.test(sys)) {
    pedidos.push({ tipo: "roteador", sys, txt });
    const top = (sys.match(/TÓPICOS existentes: ([^·\n]+)/) || [])[1] || "";
    if (/me ajuda a estudar|quero treinar/i.test(txt)) return json({ acao: "agendar_revisao", params: { topico: top.trim() }, vago: true, resumo: `Proponho: agendar a revisão de ${top.trim()}, para você fixar o que estudou.` });
    return json({ acao: null });
  }
  return json({});
});
let emVoo = 0, maxEmVoo = 0;
const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
const ids = await p.evaluate(() => {
  const s = window.app.store, st = s.get(), t1 = st.topicos[0], id = (x) => (x && x.id) || x;
  s.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "", iaModelo: "" });
  for (const q of [...st.questoes]) s.removerQuestao(q.id);
  for (const f of [...st.flashcards]) s.removerFlashcard ? s.removerFlashcard(f.id) : null;
  const q1 = id(s.addQuestao({ topicoId: t1.id, enunciado: "Juiz cujo irmão advoga para uma das partes está:", alternativas: ["Impedido", "Suspeito", "Livre para julgar", "Afastado"], gabarito: 0, justificativa: "Art. 144, III, do CPC." }));
  const q2 = id(s.addQuestao({ topicoId: t1.id, enunciado: "A suspeição do juiz decorre de vínculo:", alternativas: ["Objetivo", "Subjetivo", "Funcional", "Hierárquico"], gabarito: 1, justificativa: "Art. 145 do CPC." }));
  return { q1, q2 };
});

// 0. Erro ANTIGO na tela (respondido há 2 dias) não dispara pedido: só a resposta dada agora é comentada sozinha.
const qVelha = await p.evaluate(() => {
  const s = window.app.store, t = s.get().topicos[0];
  const q = s.addQuestao({ topicoId: t.id, enunciado: "Erro antigo: prazo de prescrição da reparação civil?", alternativas: ["Três anos", "Cinco anos", "Dez anos", "Um ano"], gabarito: 0 });
  const id = (q && q.id) || q; const tt = s.registrarTentativa({ questaoId: id, escolha: 2, tempoSeg: 30 });
  const real = s.get().tentativas.find((x) => x.id === tt.id); real.data = new Date(Date.now() - 2 * 86400000).toISOString(); s.save ? s.save() : null;
  return id;
});
await p.evaluate(() => window.app.navigate("pratica")); await p.waitForTimeout(1200);
const temVelha = await p.evaluate((id) => !!document.querySelector(`.card.questao[data-foco-id="${id}"] .pr-posresp, .card.questao[data-foco-id="${id}"] [data-action="comentar-ia"], .card.questao[data-foco-id="${id}"] .resultado`), qVelha);
ok("erro antigo na tela não dispara o comentário automático (só a resposta de agora)", pedidos.filter((x) => x.tipo === "comentar").length === 0, `card do erro antigo visível: ${temVelha}`);

// 1. Questão errada: o comentário chega sozinho.
await p.evaluate(() => window.app.navigate("pratica")); await p.waitForTimeout(700);
const card = (id) => p.locator(`.card.questao[data-foco-id="${id}"]`);
await card(ids.q1).locator('[data-action="responder"][data-i="1"]').click(); await p.waitForTimeout(500);
const carregando = await card(ids.q1).evaluate((c) => !!c.querySelector(".pr-coment-auto") && /comentando o seu erro/.test(c.textContent));
ok("errou: aparece «O professor está comentando o seu erro…» sem clique", carregando);
await card(ids.q1).scrollIntoViewIfNeeded();
for (const tema of ["claro", "escuro"]) { await p.evaluate((t) => window.app.store.setConfig({ tema: t }), tema); await p.waitForTimeout(200); await card(ids.q1).screenshot({ path: path.join(OUT, `onda6-erro-comentando-1366-${tema}.png`) }); }
await p.waitForSelector(`.card.questao[data-foco-id="${ids.q1}"] .pr-coment:not(.pr-coment-auto)`, { timeout: 15000 }).catch(() => {});
const depois = await card(ids.q1).evaluate((c) => ({ coment: !!c.querySelector(".pr-coment-resumido"), txt: (c.querySelector(".pr-coment") || {}).textContent || "", carregando: !!c.querySelector(".pr-coment-auto") }));
const pc = pedidos.filter((x) => x.tipo === "comentar");
ok("o comentário chega e fica na questão, com a alternativa marcada no pedido", depois.coment && !depois.carregando && /art\. 144/.test(depois.txt) && pc.length === 1 && /\[MARCADA PELO ALUNO\]/.test(pc[0].txt), JSON.stringify({ ...depois, txt: depois.txt.slice(0, 80), n: pc.length }));
for (const tema of ["claro", "escuro"]) { await p.evaluate((t) => window.app.store.setConfig({ tema: t }), tema); await p.waitForTimeout(200); await card(ids.q1).screenshot({ path: path.join(OUT, `onda6-erro-comentado-1366-${tema}.png`) }); }
await p.evaluate(() => window.app.store.setConfig({ tema: "claro" }));
ok("o pedido ao professor não manda usar termos genéricos", !/termos genéricos/.test(pc[0].sys));
await card(ids.q2).locator('[data-action="responder"][data-i="1"]').click(); await p.waitForTimeout(1200);
ok("acertou: nada automático", pedidos.filter((x) => x.tipo === "comentar").length === 1 && !(await card(ids.q2).evaluate((c) => !!c.querySelector(".pr-coment"))));
await p.evaluate(() => window.app.refresh()); await p.waitForTimeout(800);
ok("repintar a tela não pede o comentário de novo", pedidos.filter((x) => x.tipo === "comentar").length === 1);

ok("comentários automáticos saem um de cada vez (fila), nunca juntos", maxEmVoo === 1, `máximo simultâneo: ${maxEmVoo}`);

// 2. Flashcard esquecido: a explicação chega no painel do motivo.
const fcId = await p.evaluate(() => { const s = window.app.store; const t = s.get().topicos[0]; return s.addFlashcard({ topicoId: t.id, frente: "Parente de 3º grau do juiz advogando para a parte gera o quê?", verso: "Impedimento (art. 144, III, do CPC)." }).id; });
await p.evaluate(() => window.app.navigate("flashcards")); await p.waitForTimeout(800);
await p.evaluate(() => document.querySelector('[data-action="revelar"]')?.click()); await p.waitForTimeout(400);
await p.locator(`[data-action="nota"][data-q="0"][data-id="${fcId}"]`).click(); await p.waitForTimeout(400);
const fcCarr = await p.evaluate(() => { const m = document.querySelector(".fc-motivo"); return m ? /explicando este cartão/.test(m.textContent) : false; });
ok("«Errei»: o painel do motivo mostra a IA explicando, sem clique", fcCarr);
await p.waitForFunction(() => /impedimento/i.test((document.querySelector(".fc-motivo .fc-motivo-expl") || {}).textContent || "") && !document.querySelector(".fc-motivo .pr-coment-auto"), null, { timeout: 15000 }).catch(() => {});
const fcDep = await p.evaluate((id) => ({ expl: (document.querySelector(".fc-motivo .fc-motivo-expl") || {}).textContent || "", salvo: !!window.app.store.get().flashcards.find((f) => f.id === id).comentarioIA, chips: document.querySelectorAll(".fc-motivo .fc-motivo-chip").length }), fcId);
ok("a explicação chega no painel, fica salva no cartão, e os motivos continuam ali", /art\. 144/.test(fcDep.expl) && fcDep.salvo && fcDep.chips > 0, JSON.stringify({ ...fcDep, expl: fcDep.expl.slice(0, 80) }));
ok("o pedido do flashcard cita o dispositivo exato (sem termos genéricos)", pedidos.some((x) => x.tipo === "fc" && /dispositivo exato/.test(x.sys) && !/termos genéricos/.test(x.sys)));
for (const [w, h] of [[1366, 860], [390, 844]]) for (const tema of ["claro", "escuro"]) { await p.setViewportSize({ width: w, height: h }); await p.evaluate((t) => window.app.store.setConfig({ tema: t }), tema); await p.waitForTimeout(300); await p.evaluate(() => document.querySelector(".fc-motivo")?.scrollIntoView({ block: "start" })); await p.waitForTimeout(150); await p.screenshot({ path: path.join(OUT, `onda6-flashcard-esquecido-${w}-${tema}.png`) }); }
await p.setViewportSize({ width: 1366, height: 860 }); await p.evaluate(() => window.app.store.setConfig({ tema: "claro" }));
await p.evaluate(() => document.querySelector(".fc-motivo-pular")?.click()); await p.waitForTimeout(300);

// 3. Desligado em Configurações: só pelo botão.
await p.evaluate(() => window.app.navigate("config")); await p.waitForTimeout(700);
await p.evaluate(() => { const t = [...document.querySelectorAll("[data-action], .seg-btn, button")].find((b) => /^\s*IA\s*$/.test(b.textContent)); if (t) t.click(); }); await p.waitForTimeout(400);
const temOpcao = await p.locator("#cfg-coment-auto").count();
ok("Configurações › IA tem a opção, ligada por padrão", temOpcao === 1 && (await p.locator("#cfg-coment-auto").isChecked()));
if (temOpcao) { await p.locator("#cfg-coment-auto").scrollIntoViewIfNeeded(); await p.locator("#cfg-coment-auto").locator("xpath=..").screenshot({ path: path.join(OUT, "onda6-config-comentario-auto.png") }); await p.locator("#cfg-coment-auto").uncheck(); await p.waitForTimeout(300); }
const q3 = await p.evaluate(() => { const s = window.app.store; const t = s.get().topicos[0]; const q = s.addQuestao({ topicoId: t.id, enunciado: "Prazo da contestação no procedimento comum:", alternativas: ["15 dias úteis", "10 dias", "30 dias", "5 dias"], gabarito: 0 }); return (q && q.id) || q; });
await p.evaluate(() => window.app.navigate("pratica")); await p.waitForTimeout(700);
const n0 = pedidos.filter((x) => x.tipo === "comentar").length;
await card(q3).locator('[data-action="responder"][data-i="2"]').click(); await p.waitForTimeout(1200);
ok("desligado: errar não pede comentário; o botão continua", pedidos.filter((x) => x.tipo === "comentar").length === n0 && (await card(q3).locator('[data-action="pr-comentar"]').count()) === 1);
// 5. Resumo da semana: a IA explica sozinha, uma vez por dia (guardada); voltar à tela não pede de novo.
await p.evaluate(() => window.app.navigate("diagnostico")); await p.waitForTimeout(500);
const lendo = await p.evaluate(() => !!document.querySelector(".acp-semana-card .acp-semana-ia-carregando"));
ok("Acompanhamento: a IA começa a ler a semana sozinha", lendo);
await p.locator(".acp-semana-card").scrollIntoViewIfNeeded().catch(() => {});
await p.locator(".acp-semana-card").screenshot({ path: path.join(OUT, "onda6-semana-lendo-1366-claro.png") }).catch(() => {});
await p.waitForFunction(() => /revisão ficou para trás/.test((document.querySelector(".acp-semana-card") || {}).textContent || ""), null, { timeout: 15000 }).catch(() => {});
const sem = await p.evaluate(() => { const c = document.querySelector(".acp-semana-card"); return { txt: c ? c.textContent : "", botao: (c.querySelector('[data-action="explicar-semana"]') || {}).textContent || "" }; });
ok("a explicação chega sem clique, e o botão vira «Explicar de novo»", /revisão ficou para trás/.test(sem.txt) && /Explicar de novo/.test(sem.botao) && pedidos.filter((x) => x.tipo === "semana").length === 1, sem.botao);
for (const [w, h] of [[1366, 860], [390, 844]]) for (const tema of ["claro", "escuro"]) { await p.setViewportSize({ width: w, height: h }); await p.evaluate((t) => window.app.store.setConfig({ tema: t }), tema); await p.waitForTimeout(300); await p.locator(".acp-semana-card").scrollIntoViewIfNeeded(); await p.locator(".acp-semana-card").screenshot({ path: path.join(OUT, `onda6-semana-explicada-${w}-${tema}.png`) }); }
await p.setViewportSize({ width: 1366, height: 860 }); await p.evaluate(() => window.app.store.setConfig({ tema: "claro" }));
await p.evaluate(() => window.app.navigate("hoje")); await p.waitForTimeout(300); await p.evaluate(() => window.app.navigate("diagnostico")); await p.waitForTimeout(800);
ok("voltar à tela usa a explicação guardada do dia (sem novo pedido)", pedidos.filter((x) => x.tipo === "semana").length === 1 && /revisão ficou para trás/.test(await p.evaluate(() => document.querySelector(".acp-semana-card").textContent)));
await p.reload(); await p.waitForTimeout(2500);
await p.evaluate(() => window.app.navigate("diagnostico")); await p.waitForTimeout(800);
ok("depois de recarregar o app, a explicação do dia continua guardada", pedidos.filter((x) => x.tipo === "semana").length === 1 && /revisão ficou para trás/.test(await p.evaluate(() => (document.querySelector(".acp-semana-card") || {}).textContent || "")));

// 6. Análise do Mentor: uma vez ao dia, na primeira entrada do dia (decisão do usuário), com ou sem estudo novo.
const an = await p.evaluate(() => {
  const s = window.app.store, marcar = (v) => s.setConfig({ mentorUltimaAnalise: v });
  marcar(new Date().toISOString()); const hoje = s.mentorAnaliseAutoDevida();
  marcar(new Date(Date.now() - 86400000).toISOString()); const ontem = s.mentorAnaliseAutoDevida();
  // Bug achado no ensaio (Frente 72): o carimbo é UTC; feita hoje às 23h30 no Brasil, já é «amanhã» em UTC.
  const noite = new Date(); noite.setHours(23, 30, 0, 0); marcar(noite.toISOString()); const hojeNoite = s.mentorAnaliseAutoDevida();
  const madr = new Date(Date.now() - 86400000); madr.setHours(23, 30, 0, 0); marcar(madr.toISOString()); const ontemNoite = s.mentorAnaliseAutoDevida();
  return { hoje, ontem, hojeNoite, ontemNoite };
});
// Auditoria F70–F72 (G1): a análise diária gravava por cima da proposta que o aluno ajustou (os ajustes sumiam).
const g1 = await p.evaluate(() => {
  const s = window.app.store, ontem = new Date(Date.now() - 86400000).toISOString();
  s.setConfig({ mentorUltimaAnalise: ontem, mentorPlano: { analise: "x", acoes: { missoes: [{ titulo: "T" }] }, ajustes: { fora: { "missoes:0": true }, dias: {}, porque: {} } } });
  const comAjuste = s.mentorAnaliseAutoDevida();
  s.setConfig({ mentorPlano: { analise: "x", acoes: { missoes: [{ titulo: "T" }] } } });
  const semAjuste = s.mentorAnaliseAutoDevida();
  // Auditoria R2 (L-N1): o item que o APP tirou (repetia a agenda) e a escolha do baralho não são trabalho do aluno.
  s.setConfig({ mentorPlano: { analise: "x", acoes: { missoes: [{ titulo: "T" }] }, ajustes: { fora: { "missoes:0": true }, dias: {}, porque: { "missoes:0": "repete a agenda" }, baralho: "b1" } } });
  const soDoApp = s.mentorAnaliseAutoDevida();
  s.setConfig({ mentorPlano: null });
  return { comAjuste, semAjuste, soDoApp };
});
ok("proposta ajustada e não aplicada: a análise diária não a troca; sem ajustes, troca", g1.comAjuste === false && g1.semAjuste === true, JSON.stringify(g1));
ok("item tirado pelo app e baralho escolhido não congelam a análise diária (L-N1)", g1.soDoApp === true, JSON.stringify(g1));
ok("análise feita hoje à noite (já é amanhã em UTC) não repete; a de ontem à noite roda hoje", an.hojeNoite === false && an.ontemNoite === true, JSON.stringify(an));
ok("análise do Mentor: já feita hoje não repete; feita ontem, roda na entrada de hoje", an.hoje === false && an.ontem === true, JSON.stringify(an));

// 4. Chat: pedido vago vira proposta concreta, que só roda depois do Confirmar.
await p.evaluate(() => { window.app.store.setConfig({ comentarioAutoErro: true }); window.app.navigate("hoje"); }); await p.waitForTimeout(500);
await p.click("[data-tb-mentor]"); await p.waitForTimeout(400);
const nRev0 = await p.evaluate(() => (window.app.store.get().revisoes || []).length);
await p.fill("#chat-in", "me ajuda a estudar isso, tô perdido"); await p.keyboard.press("Enter");
await p.waitForSelector(".chat-acao.is-vago", { timeout: 15000 }).catch(() => {});
const prop = await p.evaluate(() => { const a = [...document.querySelectorAll(".chat-acao.is-vago")].pop(); return a ? { txt: a.querySelector(".chat-acao-txt").textContent, nota: (a.querySelector(".chat-acao-vago") || {}).textContent || "", btn: !!a.querySelector(".chat-acao-ok") } : null; });
ok("pedido vago: a IA propõe a ação concreta, explica que é proposta e espera o Confirmar", !!prop && /^Proponho:/.test(prop.txt.trim()) && /proponho isto/.test(prop.nota) && prop.btn, JSON.stringify(prop));
ok("nada roda antes do Confirmar", (await p.evaluate(() => (window.app.store.get().revisoes || []).length)) === nRev0);
for (const [w, h] of [[1366, 860], [390, 844]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, `onda6-chat-vago-${w}-claro.png`) }); }
await p.setViewportSize({ width: 1366, height: 860 });

// 7. Certo/Errado na Prática: errou → comenta sozinho também (sem «escolha»: o C/E não tem alternativa).
await p.evaluate(() => { const b = document.querySelector("#chat-panel .chat-x"); if (b) b.click(); window.app.navigate("pratica-ce"); }); await p.waitForTimeout(600);
const qce = await p.evaluate(() => { const s = window.app.store, t = s.get().topicos[0]; const r = s.addQuestao({ topicoId: t.id, formato: "ce", enunciado: "O impedimento do juiz pode ser alegado a qualquer tempo, mesmo depois do trânsito em julgado, por ação rescisória.", alternativas: ["Certo", "Errado"], gabarito: 0 }); return (r && r.id) || r; });
await p.evaluate(() => window.app.refresh()); await p.waitForTimeout(600);
const nCom0 = pedidos.filter((x) => x.tipo === "comentar").length;
await card(qce).locator('[data-action="responder"][data-i="1"]').click();
await p.waitForFunction((id) => { const c = document.querySelector(`.card.questao[data-foco-id="${id}"]`); return c && c.querySelector(".pr-coment") && !c.querySelector(".pr-coment-auto"); }, qce, { timeout: 15000 }).catch(() => {});
const ceRes = await card(qce).evaluate((c) => ({ coment: !!c.querySelector(".pr-coment:not(.pr-coment-auto)"), btn: (c.querySelector('[data-action="pr-comentar"]') || {}).className || "", rot: ((c.querySelector('[data-action="pr-comentar"]') || {}).textContent || "").trim() }));
ok("Certo/Errado errado: o comentário chega sozinho", pedidos.filter((x) => x.tipo === "comentar").length === nCom0 + 1 && ceRes.coment, JSON.stringify(ceRes));
const pedCe = pedidos.filter((x) => x.tipo === "comentar").pop();
ok("C/E: o pedido diz à IA o que você marcou (sem isso ela presumia «você marcou errado e fez bem»)", /O ALUNO MARCOU: Errado \(errou\)/.test(pedCe?.txt || "") && /O aluno marcou Errado, e errou/.test(pedCe?.sys || ""), (pedCe?.txt || "").slice(-160));
ok("com o comentário pronto, «Comentar de novo» fica secundário (não compete com o comentário)", /btn-ghost/.test(ceRes.btn) && !/btn-ia/.test(ceRes.btn) && /Comentar de novo/.test(ceRes.rot), JSON.stringify(ceRes));
for (const tema of ["claro", "escuro"]) { await p.evaluate((t) => window.app.store.setConfig({ tema: t }), tema); await p.waitForTimeout(250); await card(qce).scrollIntoViewIfNeeded(); await card(qce).screenshot({ path: path.join(OUT, `onda6-ce-comentado-1366-${tema}.png`) }); }
await p.evaluate(() => window.app.store.setConfig({ tema: "claro" }));

// 8. Simulado: ao corrigir, os erros desta prova são comentados sozinhos, um de cada vez; o histórico antigo não.
const simIds = await p.evaluate(() => { const s = window.app.store, t = s.get().topicos[0]; const mk = (e) => { const r = s.addQuestao({ topicoId: t.id, enunciado: e, alternativas: ["Alfa", "Beta", "Gama", "Delta"], gabarito: 0, justificativa: "Teste." }); return (r && r.id) || r; }; return [mk("Simulado: primeira questão de teste da Onda 6?"), mk("Simulado: segunda questão de teste da Onda 6?")]; });
const nCom1 = pedidos.filter((x) => x.tipo === "comentar").length; maxEmVoo = 0;
await p.evaluate(() => window.app.navigate("simulados")); await p.waitForTimeout(900);
await p.click('[data-action="sim-rapido"]').catch((e) => console.log("sim-rapido:", e.message)); await p.waitForTimeout(800);
for (let i = 0; i < 40; i++) {
  const alvo = await p.evaluate(() => { const b = document.querySelector(".sim-alt[data-q]"); if (!b) return null; const qid = b.getAttribute("data-q"); const q = window.app.store.get().questoes.find((x) => x.id === qid); const errada = [...document.querySelectorAll(`.sim-alt[data-q="${qid}"]`)].find((x) => Number(x.getAttribute("data-i")) !== q.gabarito); return errada ? { qid, i: errada.getAttribute("data-i") } : null; });
  if (!alvo) break;
  await p.click(`.sim-alt[data-q="${alvo.qid}"][data-i="${alvo.i}"]`); await p.waitForTimeout(150);
  const fim = await p.evaluate(() => { const dots = [...document.querySelectorAll(".fq-simdot")]; return dots.length && dots.every((d) => d.classList.contains("resp")); });
  if (fim) break;
  await p.evaluate(() => document.querySelector('[data-action="foco-proximo"]')?.click()); await p.waitForTimeout(200);
}
await p.click('[data-action="finalizar"]'); await p.waitForTimeout(500);
await p.evaluate(() => document.querySelector(".modal [data-c=\"ok\"]")?.click()); await p.waitForTimeout(800);
const nErrSim = await p.evaluate(() => document.querySelectorAll(".sim-status.erro").length);
await p.waitForFunction((n) => document.querySelectorAll(".card.questao .pr-coment:not(.pr-coment-auto)").length >= n, nErrSim, { timeout: 60000 }).catch(() => {});
const simRes = await p.evaluate(() => ({ prontos: document.querySelectorAll(".card.questao .pr-coment:not(.pr-coment-auto)").length, chegando: document.querySelectorAll(".card.questao .pr-coment-auto").length }));
const novosSim = pedidos.filter((x) => x.tipo === "comentar").length - nCom1;
ok("simulado corrigido: cada erro desta prova ganha o comentário sozinho, um pedido de cada vez", nErrSim > 0 && simRes.prontos >= nErrSim && novosSim >= 1 && maxEmVoo === 1, JSON.stringify({ nErrSim, ...simRes, novosSim, maxEmVoo }));
await p.locator(".card.questao").first().screenshot({ path: path.join(OUT, "onda6-simulado-comentado-1366-claro.png") }).catch(() => {});

ok("sem erro de página", !erros.length, erros.join(" | "));
fs.writeFileSync(path.join(OUT, "resultado-onda6-presenca.txt"), res.join("\n"));
console.log(`\n${res.filter((l) => l.startsWith("OK")).length} OK, ${res.filter((l) => l.startsWith("FALHA")).length} FALHA`);
await ctx.close();

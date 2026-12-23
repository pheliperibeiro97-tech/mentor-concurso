// Frente 72 (ensaio de uso real com IA real, 20/12/2026): cada atrito achado vira teste permanente. IA simulada.
//  1. «Crie flashcards do art. 144 do CPC», com o artigo DENTRO de um material e fora da Lei Seca: era recusado
//     («importe o dispositivo»); agora gera dos trechos do material que citam o artigo.
//  2. «Cai muito?» no chat: a regra «você não cria nada aqui» fazia a IA mandar «peça: crie 5 questões» em vez de
//     responder. O pedido leva a regra de que pergunta se responde.
//  3. Fonte com questões de prova: a janela «Retirei questões de prova» travava cada geração; agora segue e avisa.
//  4. Tela «Tudo pronto»: o Mentor IA não é mais «(opcional)».
// node e2e-f72-ensaio.mjs <saida>
import { abrirPerfil } from "./perfil.mjs"; import { popular } from "./popular.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-f72"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const pedidos = [];
let travarStream = false; // M1: o Google aceita o pedido e não manda nada
const ctx = await abrirPerfil("f72-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (!u.startsWith("https://generativelanguage.googleapis.com/")) return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (_) {}
  const sys = ((b.systemInstruction || {}).parts || []).map((x) => x.text).join("");
  const txt = (b.contents || []).map((c) => (c.parts || []).map((x) => x.text).join("")).join("\n");
  const json = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }] }) });
  if (/ROTEADOR de comandos/.test(sys + txt)) {
    pedidos.push({ tipo: "roteador", txt });
    // O pedido leva a conversa anterior: decide pela mensagem mais recente (a última que aparece no texto).
    const ult = ["Cai muito?", "flashcards do art. 999", "flashcards sobre as hipóteses de impedimento"].map((k) => [k, txt.lastIndexOf(k)]).sort((x, y) => y[1] - x[1])[0];
    if (ult[1] >= 0 && ult[0] === "flashcards do art. 999") return json({ acao: "criar_flashcards", params: { origem: "lei", alvo: "art. 999 CPC", n: 3 }, resumo: "Criar 3 flashcards do art. 999 do CPC." });
    if (ult[1] >= 0 && ult[0] === "flashcards sobre as hipóteses de impedimento") return json({ acao: "criar_flashcards", params: { origem: "lei", alvo: "art. 144 CPC", n: 3 }, resumo: "Criar 3 flashcards do art. 144 do CPC." });
    return json({ acao: null });
  }
  if (u.includes("streamGenerateContent")) {
    pedidos.push({ tipo: "chat", sys, txt });
    if (travarStream) { await new Promise((ok2) => setTimeout(ok2, 20000)); return r.fulfill({ status: 200, contentType: "text/event-stream", body: "" }).catch(() => {}); }
    return r.fulfill({ status: 200, contentType: "text/event-stream", body: `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "Cai bastante: é tema clássico das provas de tribunal." }] } }] })}\n\n` });
  }
  if (/Você cria flashcards de estudo/.test(sys)) {
    pedidos.push({ tipo: "flashcards", txt });
    return json({ cards: [
      { conceito: "Impedimento por atuação anterior", tipo: "lembranca", frente: "Em que funções anteriores no mesmo processo o juiz fica impedido de julgá-lo (art. 144, I, do CPC)?", verso: "Se interveio como mandatário da parte, oficiou como perito, funcionou como membro do Ministério Público ou prestou depoimento como testemunha.", trecho: "oficiou como perito" },
      { conceito: "Impedimento por decisão em outro grau", tipo: "aplicacao", frente: "Por que o juiz que proferiu decisão no processo em primeiro grau não pode julgar a apelação no tribunal?", verso: "Porque conheceu do processo em outro grau de jurisdição, tendo proferido decisão: é impedimento objetivo do art. 144, II, do CPC.", trecho: "de que conheceu em outro grau de jurisdição, tendo proferido decisão" },
      { conceito: "Parente advogado superveniente", tipo: "excecao", frente: "Quando o parente advogado de uma das partes gera o impedimento do juiz, segundo o art. 144, § 1º, do CPC?", verso: "Só quando o advogado já integrava o processo antes do início da atividade judicante do juiz; o ingresso posterior não afasta o juiz.", trecho: "já integrava o processo antes do início da atividade judicante do juiz" },
    ] });
  }
  if (/revisor/.test(sys)) return json({ pareceres: [], erros: [] });
  return json({});
});
const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
await p.evaluate(() => { const s = window.app.store; s.chatLimpar && s.chatLimpar(); s.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "", mentorPlano: null, comentarioAutoErro: false }); });
const docId = await p.evaluate(() => {
  const s = window.app.store, t = s.get().topicos[0];
  const enchimento = "Teoria geral do processo e jurisdição. ".repeat(300);
  const texto = `${enchimento}\nCAPÍTULO — DO IMPEDIMENTO E DA SUSPEIÇÃO\nArt. 144. Há impedimento do juiz, sendo-lhe vedado exercer suas funções no processo: I - em que interveio como mandatário da parte, oficiou como perito, funcionou como membro do Ministério Público ou prestou depoimento como testemunha; II - de que conheceu em outro grau de jurisdição, tendo proferido decisão. § 1º Na hipótese do inciso III, o impedimento só se verifica quando o defensor público, o advogado ou o membro do Ministério Público já integrava o processo antes do início da atividade judicante do juiz.\n${enchimento}`;
  const d = s.addDocumento({ titulo: "Apostila sintética de Processo Civil", texto, topicoId: t.id });
  return (d && d.id) || d;
});

// 1. Dispositivo num material, fora da Lei Seca.
await p.click("[data-tb-mentor]"); await p.waitForTimeout(500);
const fc0 = await p.evaluate(() => window.app.store.get().flashcards.length);
await p.fill("#chat-in", "Crie 3 flashcards sobre as hipóteses de impedimento do art. 144 do CPC."); await p.keyboard.press("Enter");
await p.waitForSelector(".chat-acao .chat-acao-ok", { timeout: 15000 }).catch(() => {});
const prop = await p.evaluate(() => { const m = [...document.querySelectorAll("#chat-msgs > *")].pop(); return m ? m.innerText.replace(/\s+/g, " ") : ""; });
ok("art. 144 no material (fora da Lei Seca): o chat propõe, não recusa com «importe o dispositivo»", !/Importe o dispositivo|Não encontrei/.test(prop) && (await p.locator(".chat-acao .chat-acao-ok").count()) > 0, prop.slice(0, 200));
await p.locator(".chat-acao .chat-acao-ok").last().click().catch(() => {});
await p.waitForFunction((n) => window.app.store.get().flashcards.length > n || document.querySelector("#chat-msgs .chat-acao [class*='decisao'] .btn-primary, #chat-msgs .fc-dec-btns .btn-primary"), fc0, { timeout: 20000 }).catch(() => {});
const decChat = await p.evaluate(() => { const m = [...document.querySelectorAll("#chat-msgs > *")].pop(); return m ? m.innerText.replace(/\s+/g, " ") : ""; });
if (/Nada foi gravado ainda/.test(decChat)) { await p.evaluate(() => [...document.querySelectorAll("#chat-msgs details")].pop()?.setAttribute("open", "")); console.log("  (decisão no chat: " + (await p.evaluate(() => [...document.querySelectorAll("#chat-msgs > *")].pop().innerText.replace(/\s+/g, " "))).slice(0, 700) + ")"); }
const pedFc = pedidos.filter((x) => x.tipo === "flashcards").pop();
const fc1 = await p.evaluate(() => window.app.store.get().flashcards.length);
ok("gera dos trechos do material que citam o artigo (o texto do art. 144 vai no pedido, sem o enchimento inteiro)", !!pedFc && /Art\. 144\. Há impedimento/.test(pedFc.txt) && pedFc.txt.length < 30000 && fc1 > fc0, `${pedFc ? pedFc.txt.length : 0} caracteres · ${fc1 - fc0} cartões`);
await p.screenshot({ path: path.join(OUT, "f72-chat-art144.png") });
// Sem o artigo em lugar nenhum: a recusa continua, agora dizendo que procurou também nos materiais.
await p.fill("#chat-in", "Crie 3 flashcards do art. 999 do CPC."); await p.keyboard.press("Enter"); await p.waitForTimeout(2500);
const rec = await p.evaluate(() => { const m = [...document.querySelectorAll("#chat-msgs > *")].pop(); return m ? m.innerText.replace(/\s+/g, " ") : ""; });
ok("artigo que não está em lugar nenhum: diz que procurou na Lei Seca e nos materiais", /nem nos seus materiais/.test(rec), rec.slice(0, 200));

// 2. «Cai muito?» se responde.
await p.fill("#chat-in", "Qual a diferença entre impedimento e suspeição? Cai muito?"); await p.keyboard.press("Enter");
await p.waitForFunction(() => /tema clássico/.test(document.querySelector("#chat-msgs")?.innerText || ""), null, { timeout: 15000 }).catch(() => {});
const pedChat = pedidos.filter((x) => x.tipo === "chat").pop();
ok("o chat leva a regra: pergunta («cai muito?») se responde, não vira «peça: crie questões»", !!pedChat && /Pergunta NÃO é pedido de gerar/.test(pedChat.sys) && /cai muito\?/.test(pedChat.sys), pedChat ? "" : "sem pedido de chat");
await p.click("#chat-panel .chat-x").catch(() => {});

// 3. Fonte com questões de prova: segue e avisa (sem janela).
await p.evaluate(() => { window.__retirou = 0; window.addEventListener("mentor:retirou-prova", () => { window.__retirou++; }); });
const comProva = await p.evaluate(() => {
  const s = window.app.store, t = s.get().topicos[0];
  const teoria = "A prescrição extingue a pretensão; a decadência extingue o próprio direito potestativo. ".repeat(80);
  const prova = "\nQuestão 1 (VUNESP 2023) Assinale a alternativa correta sobre prescrição.\nA) primeira opção\nB) segunda opção\nC) terceira opção\nD) quarta opção\nGabarito: B\n".repeat(6);
  const d = s.addDocumento({ titulo: "Apostila com questões de prova", texto: teoria + prova + teoria, topicoId: t.id });
  return (d && d.id) || d;
});
const fcA = await p.evaluate(() => window.app.store.get().flashcards.length);
await p.evaluate((id) => { window.__fim = null; window.app.store.gerarFlashcardsDeDoc(id, 3).then(() => { window.__fim = "ok"; }, (e) => { window.__fim = "erro:" + ((e && e.code) || e); }); }, comProva);
await p.waitForFunction(() => window.__fim || document.querySelector(".fc-decisao"), null, { timeout: 20000 }).catch(() => {});
const janela = await p.evaluate(() => document.querySelector(".fc-decisao")?.innerText.replace(/\s+/g, " ") || "");
for (let k = 0; k < 3 && (await p.locator('.fc-decisao [data-v="criar"]').count()); k++) { await p.click('.fc-decisao [data-v="criar"]'); await p.waitForTimeout(800); }
await p.waitForFunction(() => window.__fim, null, { timeout: 20000 }).catch(() => {});
const toastTxt = await p.evaluate(() => (document.querySelector("#toasts")?.innerText || "").replace(/\s+/g, " "));
ok("fonte com questões de prova: nenhuma janela de «Retirei questões de prova»; a geração segue", !/Retirei questões de prova/.test(janela) && (await p.evaluate(() => window.app.store.get().flashcards.length)) > fcA, janela.slice(0, 160));
ok("…e a tela avisa, uma vez, que a prova ficou de fora", (await p.evaluate(() => window.__retirou)) === 1 && /questões de prova: gero pela teoria/.test(toastTxt), toastTxt.slice(0, 220));
await p.screenshot({ path: path.join(OUT, "f72-aviso-prova-1366-claro.png") });
await p.setViewportSize({ width: 390, height: 844 }); await p.evaluate(() => window.app.store.setConfig({ tema: "escuro" }));
await p.evaluate((id) => { localStorage.removeItem("mentor-retirada-aceita"); window.app.store.gerarFlashcardsDeDoc(id, 1).catch(() => {}); }, comProva);
await p.waitForTimeout(1500); await p.screenshot({ path: path.join(OUT, "f72-aviso-prova-390-escuro.png") });
await p.setViewportSize({ width: 1366, height: 860 }); await p.evaluate(() => window.app.store.setConfig({ tema: "claro" }));

// 4. «Tudo pronto»: Mentor IA sem «(opcional)».
const cartao = await p.evaluate(async () => { const m = await import("/src/screens/comecar.js"); const div = document.createElement("div"); try { m.default(div, window.app); } catch (_) {} return div.innerText || ""; });
ok("«Tudo pronto»: o cartão do Mentor IA não diz mais «(opcional)»", /Mentor IA/.test(cartao) && !/\(opcional\)/.test(cartao), cartao.match(/Mentor IA[^\n]*\n[^\n]*/)?.[0] || "");

// 5. Celular com cargo longo: o seletor do concurso, na gaveta fechada, não aparece no canto da tela («SP ⌄»).
await p.setViewportSize({ width: 390, height: 844 });
await p.evaluate(() => { const s = window.app.store; s.get().concurso.cargo = "Juiz de Direito Substituto — TJSP"; s.get().concurso.nome = "Juiz de Direito Substituto — TJSP"; window.app.navigate("hoje"); });
await p.waitForTimeout(900);
const vaza = await p.evaluate(() => { const l = document.querySelector(".tb-perfil--lateral")?.getBoundingClientRect(), sb = document.querySelector(".sidebar, aside")?.getBoundingClientRect(); return { perfilDir: l && Math.round(l.right), gavetaDir: sb && Math.round(sb.right), canto: document.elementFromPoint(8, 62)?.className || "" }; });
ok("celular, cargo longo: o seletor fica dentro da gaveta (nada no canto da tela)", vaza.perfilDir <= vaza.gavetaDir && !/tb-perfil/.test(vaza.canto), JSON.stringify(vaza));
await p.setViewportSize({ width: 1366, height: 860 });

// 6. Lei colada SEM o nome da norma (2ª rodada do ensaio): o leitor a agrupa em «Outros», mas o Estudar filtrava pelo
//    nome cru (vazio) e mostrava «0 artigos», com Certo/Errado e Completar desligados.
const decAberta = await p.evaluate(() => (document.querySelector(".fc-decisao") || {}).innerText || "");
if (decAberta) console.log("  (janela de decisão aberta de antes:", decAberta.replace(/\s+/g, " ").slice(0, 300), ")");
for (let k = 0; k < 3 && (await p.locator(".modal-overlay").count()); k++) { await p.keyboard.press("Escape"); await p.waitForTimeout(250); }
await p.evaluate(() => window.app.navigate("leiseca")); await p.waitForTimeout(600);
await p.evaluate(async () => (await import("/src/screens/leiseca/importar.js")).abrirImportarLei(window.app)); await p.waitForTimeout(500);
await p.locator('[data-imp-aba="colar"]').click(); await p.waitForTimeout(200);
await p.fill("#imp-html", "Art. 144. Há impedimento do juiz, sendo-lhe vedado exercer suas funções no processo:\nI - em que interveio como mandatário da parte;\nArt. 145. Há suspeição do juiz:\nI - amigo íntimo ou inimigo de qualquer das partes;\nArt. 146. No prazo de 15 (quinze) dias, a contar do conhecimento do fato, a parte alegará o impedimento ou a suspeição.");
await p.locator('[data-action="imp-preparar"]').click(); await p.waitForSelector('[data-action="imp-gravar"]', { timeout: 15000 });
await p.locator('[data-action="imp-gravar"]').click(); await p.waitForTimeout(900);
for (let k = 0; k < 3 && (await p.locator(".modal-overlay, .janela-fluxo").count()); k++) { await p.keyboard.press("Escape"); await p.waitForTimeout(250); }
await p.evaluate(() => window.app.navigate("leiseca")); await p.waitForTimeout(600);
await p.locator('[data-action="abrir-lei"]').first().click().catch(() => {}); await p.waitForTimeout(600);
await p.locator('[data-action="modo"][data-modo="estudar"]').first().click(); await p.waitForTimeout(700);
const est = await p.evaluate(() => ({ escopo: (document.querySelector(".estudar-escopo, .est-escopo") || document.querySelector("#content")).innerText.slice(0, 200), ce: !document.querySelector('[data-action="estudar-ce"]')?.disabled, cloze: !document.querySelector('[data-action="estudar-cloze"]')?.disabled }));
await p.screenshot({ path: path.join(OUT, "f72-leiseca-estudar-outros.png") });
ok("lei colada sem nome: o Estudar conta os 3 artigos e libera Certo/Errado e Completar", /3 artigos/.test(est.escopo) && est.ce && est.cloze, JSON.stringify(est));
// 7. Auditoria F70–F72 (G2): a nota do aluno da 0.36 (texto em tentativa.comentarioIA) aparecia como comentário da IA,
//    com o selo «Criado pelo Mentor». Ao abrir o app, ela vira a anotação da questão; no erro manual, «Sua anotação».
const g2 = await p.evaluate(() => {
  const st = window.app.store, s = st.get();
  st.setConfig({ comentarioAutoErro: false });
  const q = st.addQuestao({ topicoId: (s.topicos[0] || {}).id || null, enunciado: "F72 G2: questão com nota antiga", alternativas: ["a1", "a2", "a3", "a4"], gabarito: 0 });
  const t = st.registrarTentativa({ questaoId: q.id, escolha: 1, tempoSeg: 30 });
  st.get().tentativas.find((x) => x.id === t.id).comentarioIA = "MINHA NOTA ANTIGA: confundi prazo com termo inicial"; // formato da 0.36
  const m = st.addErroManual({ descricao: "F72 G2: erro manual", correto: "certo", comentario: "MINHA NOTA DO ERRO MANUAL" });
  st.setConfig({});
  return { q: q.id, t: t.id, m: m.id };
});
await p.waitForTimeout(800); await p.reload(); await p.waitForTimeout(2500);
const g2b = await p.evaluate(async (ids) => {
  const st = window.app.store;
  const q = st.get().questoes.find((x) => x.id === ids.q), t = st.get().tentativas.find((x) => x.id === ids.t);
  window.app.navigate("erros"); await new Promise((r) => setTimeout(r, 1200));
  document.querySelectorAll("details.erro-linha").forEach((d) => { d.open = true; }); // F74 E5: linhas fechadas; aqui só se lê o conteúdo
  const card = document.querySelector(`[data-foco-id="${ids.t}"]`);
  const cardM = document.querySelector(`[data-foco-id="${ids.m}"]`);
  return {
    anotacao: q.anotacao || "", tentComent: t.comentarioIA,
    comoIA: !!(card && [...card.querySelectorAll(".pr-coment")].some((x) => /MINHA NOTA ANTIGA/.test(x.innerText))),
    noCampo: !!(card && card.querySelector("textarea.pr-anot") && /MINHA NOTA ANTIGA/.test(card.querySelector("textarea.pr-anot").value)),
    manualComoAluno: !!(cardM && /Sua anotação/i.test(cardM.innerText) && /MINHA NOTA DO ERRO MANUAL/.test(cardM.innerText)),
    manualSeloIA: !!(cardM && cardM.querySelector(".erro-nota-aluno") && cardM.querySelector(".erro-nota-aluno").closest(".pr-coment")),
  };
}, g2);
ok("nota antiga do aluno: vira a anotação da questão, nunca comentário da IA", /MINHA NOTA ANTIGA/.test(g2b.anotacao) && g2b.tentComent === null && !g2b.comoIA, JSON.stringify(g2b));
ok("erro manual: a nota aparece como «Sua anotação», sem o selo da IA", g2b.manualComoAluno && !g2b.manualSeloIA, JSON.stringify(g2b));
await p.locator(`[data-foco-id="${g2.m}"]`).scrollIntoViewIfNeeded().catch(() => {}); await p.screenshot({ path: path.join(OUT, "f72-g2-nota-manual-1366-claro.png") });
// 8. Auditoria F70–F72 (M1): a conversa da questão tem «Parar». Parada, a pergunta volta ao campo e não fica na
//    conversa uma fala do aluno sem resposta.
travarStream = true;
const card8 = p.locator(`[data-foco-id="${g2.t}"]`);
await card8.locator('[data-action="pr-perguntar"]').click(); await p.waitForTimeout(400);
await card8.locator("textarea.pr-campo").fill("Por que não é suspeição?");
await card8.locator('[data-action="pr-enviar"]').click(); await p.waitForTimeout(1200);
const m1a = await p.evaluate((qid) => ({ parar: !!document.querySelector('[data-action="pr-parar"]'), pensando: /Pensando/.test((document.querySelector(".pr-msg.is-chegando") || {}).innerText || ""), conv: ((window.app.store.conversaDe("questao", qid) || {}).mensagens || []).length }), g2.q);
await card8.scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(OUT, "f72-m1-parar-1366-claro.png") });
await card8.locator('[data-action="pr-parar"]').click(); await p.waitForTimeout(1000);
const m1b = await p.evaluate((qid) => ({ campo: (document.querySelector("textarea.pr-campo") || {}).value || "", conv: ((window.app.store.conversaDe("questao", qid) || {}).mensagens || []).length, toast: [...document.querySelectorAll(".toast")].map((x) => x.innerText).join(" | "), enviar: !!document.querySelector('[data-action="pr-enviar"]') }), g2.q);
ok("conversa: enquanto a IA pensa, o botão é «Parar»", m1a.parar && m1a.pensando && m1a.conv === 1, JSON.stringify(m1a));
ok("parar: a pergunta volta ao campo, sai da conversa e não há toast de erro", m1b.campo === "Por que não é suspeição?" && m1b.conv === 0 && !/erro|não respondeu/i.test(m1b.toast) && m1b.enviar, JSON.stringify(m1b));
travarStream = false;
// 9. Auditoria F70–F72 (M4): «art. 144 do CC» não pode trazer o art. 144 do CPC (o material com mais menções).
const m4 = await p.evaluate(async () => {
  const st = window.app.store;
  const cpc = st.addDocumento({ titulo: "M4 Código de Processo Civil anotado", texto: "Art. 144. Há impedimento do juiz (CPC). ".repeat(8) + "Art. 145. Há suspeição do juiz." });
  const cc = st.addDocumento({ titulo: "M4 Apostila de Direito Civil", texto: "Introdução às obrigações. ".repeat(40) + "Nos termos do art. 144 do CC, a anulabilidade do negócio por erro não se pronuncia quando a pessoa a quem a manifestação de vontade se dirige se oferecer para executá-la. " + "Teoria geral. ".repeat(40) });
  const { trechoDoDispositivo, leiCitada } = await import("/src/chat-acoes.js");
  const id = (x) => (x && x.id) || x;
  const r1 = trechoDoDispositivo(st, "art. 144 do CC"), r2 = trechoDoDispositivo(st, "art. 144 CPC"), r3 = trechoDoDispositivo(st, "art. 144 do Código Penal");
  const r4 = leiCitada("art. 1º da Lei nº 8.078/1990");
  st.removerDocumento ? (st.removerDocumento(id(cpc)), st.removerDocumento(id(cc))) : null;
  return { cc: r1 && r1.docId === id(cc), ccTrecho: !!(r1 && /anulabilidade/.test(r1.textoOverride)), cpc: r2 && r2.docId === id(cpc), cp: r3 === null || !/impedimento do juiz|anulabilidade/.test(r3.textoOverride), lei: r4 && r4.sigla === "Lei 8078" && r4.re.test("Lei 8.078") };
});
ok("art. N com a lei citada: traz o artigo da lei pedida, nunca o de outra", m4.cc && m4.ccTrecho && m4.cpc && m4.cp && m4.lei, JSON.stringify(m4));
ok("sem erro de página", !erros.length, erros.join(" | "));
fs.writeFileSync(path.join(OUT, "resultado-f72.txt"), res.join("\n"));
console.log(`\n${res.filter((l) => l.startsWith("OK")).length} OK, ${res.filter((l) => l.startsWith("FALHA")).length} FALHA`);
await ctx.close();

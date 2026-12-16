// Ponta a ponta (Frente 63, consistência da IA). node e2e-consistencia-63.mjs <saida>
// IA simulada (Gemini interceptado, respostas sintéticas; nenhuma chave real, nenhuma chamada sai da máquina).
// Confere no app de verdade:
//  C1–C4  explicação de flashcard, questão (com dúvida) e erro: o pedido leva o TRECHO DO MATERIAL e a regra das
//         camadas; a gravação é v2 (base, hash); sem trecho, base «geral» e complemento descartado; a tela
//         desenha o bloco «Complemento da IA · confira», alinhado à esquerda;
//  C5     relatório do resumo: linha do artigo do material que aparece só no complemento;
//  C6     material longo sem paginação: o subtrecho certo (art. 413) vai ao pedido, e no máximo 3 trechos do
//         mesmo material quando outro material também tem resultado;
//  C7     pergunta longa começando com «Mas» continua a anterior;
//  C8     guia na frente só em pergunta sobre o app;
//  C9     conversa reaberta: rodapé redesenhado de `origem`; material apagado: «Trecho indisponível neste
//         aparelho» e o clique dá o aviso de sempre, sem erro de página.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

// ---- material sintético longo (sem paginação) e um segundo material curto ---------------------------
const TIT_A = "Apostila sintética de obrigações (arts. 380 a 430)";
const TIT_B = "Material sintético B sobre cláusula penal";
const tema = (n) => (n % 4 === 0 ? "pagamento" : n % 4 === 1 ? "mora do devedor" : n % 4 === 2 ? "perdas e danos" : "cláusula penal");
const artsA = [];
for (let n = 380; n <= 430; n++) {
  let t = `Art. ${n}. Regra sintética número ${n} sobre ${tema(n)}, com texto de enchimento para dar ao dispositivo o tamanho de um artigo de lei comum na apostila.`;
  if (n === 413) t = "Art. 413. A penalidade deve ser reduzida equitativamente pelo juiz se a obrigação principal tiver sido cumprida em parte, ou se o montante da penalidade for manifestamente excessivo.";
  artsA.push(t);
}
const TEXTO_A = artsA.join("\n");
const TEXTO_B = "A cláusula penal é pacto acessório. A penalidade da cláusula penal não pode exceder o valor da obrigação principal, e o juiz controla a penalidade excessiva.";
// Material C: menciona a mora do devedor uma vez, num texto mais longo. Sem o teto, fica atrás de 6 subtrechos do A.
const TIT_C = "Material sintético C de leitura complementar";
const TEXTO_C = "Material sintético C, de leitura complementar. Trata de vários assuntos de direito civil em linhas gerais, como contratos, posse e propriedade, sem aprofundar nenhum deles. Em uma passagem lembra que a mora do devedor gera responsabilidade pelos prejuízos. O restante do texto fala de prazos de prescrição e decadência, de capacidade civil e de domicílio, sempre de forma introdutória e sintética. " + "Texto de enchimento sobre temas gerais de direito civil, sem relação com o assunto da pergunta. ".repeat(4);
const TRECHO_FC = "A penalidade deve ser reduzida equitativamente pelo juiz se a obrigação principal tiver sido cumprida em parte";

const pedidos = []; // { tipo, sys, user }
const sse = (txt) => `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: txt }] } }] })}\n\n`;
const ctx = await abrirPerfil("c63-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
const rede = [];
await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (!u.startsWith("https://generativelanguage.googleapis.com/")) {
    if (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) return r.continue();
    rede.push(u.slice(0, 60)); return r.abort();
  }
  let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (_) {}
  const sys = ((b.systemInstruction || {}).parts || []).map((p) => p.text).join("");
  const user = (b.contents || []).map((c) => (c.parts || []).map((p) => p.text).join("")).join("\n");
  const json = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: typeof o === "string" ? o : JSON.stringify(o) }] } }] }) });
  if (/ROTEADOR de comandos/.test(sys)) return json({ acao: null });
  if (u.includes("streamGenerateContent")) {
    pedidos.push({ tipo: "chat", sys, user });
    // C13: a IA real citou em lista («[1, 2]») com complemento; o rodapé tem de dizer «Baseei-me em…».
    if (/citações em lista/.test(user)) return r.fulfill({ status: 200, contentType: "text/event-stream", body: sse("A penalidade é reduzida pelo juiz [1, 2].\n\n[complemento] Acréscimo sintético da IA.") });
    return r.fulfill({ status: 200, contentType: "text/event-stream", body: sse("Resposta simulada apoiada no trecho [1].") });
  }
  if (/RESUMO DIDÁTICO/.test(sys)) {
    pedidos.push({ tipo: "resumo", sys, user });
    return json("<h3>Cláusula penal</h3><p>A penalidade é reduzida pelo juiz (art. 413).</p><aside><b>Por quê:</b> o art. 412 limita o valor da cominação.</aside>");
  }
  const tipo = /tutor de concursos/.test(sys) ? "flashcard" : /professor de cursinho/.test(sys) ? "questao" : /erro/i.test(sys) && /resumido/.test(sys) ? "erro" : "outro";
  pedidos.push({ tipo, sys, user });
  if (tipo !== "outro") return json({ resumido: "A regra do trecho resolve o caso.", detalhado: "O trecho diz que a penalidade é reduzida equitativamente pelo juiz.", complemento: "Na doutrina, a redução protege contra o enriquecimento sem causa." });
  return json({});
});
const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
const ids = await p.evaluate(({ TIT_A, TEXTO_A, TIT_B, TEXTO_B, TIT_C, TEXTO_C, TRECHO_FC }) => {
  const st = window.app.store;
  for (const r of [...st.get().resumos]) st.removerResumo(r.id);
  for (const d of [...(st.get().documentos || [])]) st.removerDocumento(d.id);
  st.chatLimpar();
  st.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "", mentorPlano: null });
  const a = st.addDocumento({ titulo: TIT_A, texto: TEXTO_A, origem: "texto" });
  const b = st.addDocumento({ titulo: TIT_B, texto: TEXTO_B, origem: "texto" });
  st.addDocumento({ titulo: TIT_C, texto: TEXTO_C, origem: "texto" });
  const f = st.addFlashcard({ frente: "Quando a penalidade da cláusula penal é reduzida?", verso: "Quando a obrigação foi cumprida em parte.", selo: "amarelo", trecho: TRECHO_FC, fonte: { tipo: "material", titulo: TIT_A } });
  const f0 = st.addFlashcard({ frente: "Flashcard sem trecho?", verso: "Sim, sem trecho.", selo: "amarelo" });
  const q = st.addQuestao({ enunciado: "Sobre a cláusula penal, assinale a correta.", alternativas: ["A penalidade nunca é reduzida.", "A penalidade é reduzida se a obrigação foi cumprida em parte.", "A penalidade sempre dobra.", "A penalidade é vedada."], gabarito: 1, selo: "amarelo", trecho: TRECHO_FC });
  return { a: a.id || a, b: b.id || b, f: f.id, f0: f0.id, q: q.id };
}, { TIT_A, TEXTO_A, TIT_B, TEXTO_B, TIT_C, TEXTO_C, TRECHO_FC });

// ---- C1–C4: explicações ------------------------------------------------------------------------------
const ult = (tipo) => [...pedidos].reverse().find((x) => x.tipo === tipo);
await p.evaluate((id) => window.app.navigate("flashcards", { lote: [id], loteRotulo: "sintético" }), ids.f); await p.waitForTimeout(700);
await p.evaluate(() => document.querySelector('#content [data-action="revelar"]').click()); await p.waitForTimeout(400);
await p.evaluate(() => document.querySelector('#content [data-action="comentar-fc"]').click());
await p.waitForSelector("#content .ia-comentario", { timeout: 15000 });
const pf = ult("flashcard") || {};
ok("C1 flashcard: pedido leva o TRECHO DO MATERIAL", /TRECHO DO MATERIAL/.test(pf.user || "") && (pf.user || "").includes(TRECHO_FC.slice(0, 50)));
ok("C1 flashcard: pedido traz a regra das camadas e proíbe frequência de banca", /DUAS CAMADAS/.test(pf.sys || "") && /frequência de cobrança/.test(pf.sys || "") && /"complemento"/.test(pf.sys || ""));
const gf = await p.evaluate((id) => window.app.store.get().flashcards.find((x) => x.id === id).comentarioIA, ids.f);
ok("C1 flashcard: gravado v2 com base material, complemento e hash", gf && gf.v === 2 && gf.base === "material" && !!gf.complemento && /^[0-9a-f]{8}$/.test(gf.h || ""));
await p.evaluate(() => { const d = document.querySelector("#content .ia-coment-det"); if (d) d.open = true; });
const tela = await p.evaluate(() => { const c = document.querySelector("#content .ia-comentario"); const bq = c.querySelector("blockquote.rt-complemento"); return { n: c.querySelectorAll("blockquote.rt-complemento").length, rot: bq ? getComputedStyle(bq, "::before").content : "", alin: getComputedStyle(c).textAlign, txt: bq ? bq.textContent : "" }; });
ok("C3 tela: um bloco «Complemento da IA · confira» com o texto da IA", tela.n === 1 && /Complemento da IA/.test(tela.rot) && /enriquecimento/.test(tela.txt), JSON.stringify(tela));
ok("C3 tela: explicação alinhada à esquerda", tela.alin === "left" || tela.alin === "start", tela.alin);
await p.screenshot({ path: `${OUT}/c63-flashcard.png` });

await p.evaluate((id) => window.app.store.comentarFlashcardIA(id), ids.f0);
const pf0 = ult("flashcard") || {};
const gf0 = await p.evaluate((id) => window.app.store.get().flashcards.find((x) => x.id === id).comentarioIA, ids.f0);
ok("C1 sem trecho: pedido sem bloco do material", !/TRECHO DO MATERIAL/.test(pf0.user || ""));
ok("C1 sem trecho: base geral e complemento descartado", gf0 && gf0.base === "geral" && gf0.complemento === "" && gf0.v === 2);

await p.evaluate((id) => window.app.store.comentarQuestaoIA(id, "Por que não a alternativa D?"), ids.q);
const pq = ult("questao") || {};
ok("C1 questão com dúvida: trecho no pedido e dúvida na camada certa", /TRECHO DO MATERIAL/.test(pq.user || "") && /A DÚVIDA do aluno/.test(pq.sys || "") && /nunca responde à dúvida/.test(pq.sys || ""));
const gq = await p.evaluate((id) => window.app.store.get().questoes.find((x) => x.id === id).comentarioIA, ids.q);
ok("C1 questão: gravada v2", gq && gq.v === 2 && gq.base === "material");

const tId = await p.evaluate((id) => window.app.store.registrarTentativa({ questaoId: id, escolha: 0 }).id, ids.q);
await p.evaluate((t) => window.app.store.comentarErroIA(t), tId);
const pe = [...pedidos].reverse().find((x) => x.tipo === "erro" || (x.tipo !== "chat" && /errou|erro/i.test(x.sys))) || {};
ok("C1 erro: o trecho da questão vai no pedido", /TRECHO DO MATERIAL/.test(pe.user || "") && (pe.user || "").includes(TRECHO_FC.slice(0, 50)));
const ge = await p.evaluate((t) => window.app.store.get().tentativas.find((x) => x.id === t).comentarioIA, tId);
ok("C1 erro: gravado v2 com base material", ge && ge.v === 2 && ge.base === "material");

// ---- C5: relatório do resumo ---------------------------------------------------------------------------
const rel = await p.evaluate(async (texto) => {
  const iaProv = await import("/src/ia-provider.js");
  const r = await iaProv.sintetizarResumo(window.app.store.get().config, { texto });
  return r.relatorio.linhas;
}, TEXTO_A.slice(0, 3000) + "\n" + artsA.slice(30, 35).join("\n"));
ok("C5 relatório: art. do material só no complemento vira linha", rel.some((l) => /aparecem só nos complementos: art\. 412\b/.test(l)), rel.join(" | ").slice(0, 300));
ok("C5 relatório: art. que está no corpo não é listado", !rel.some((l) => /só nos complementos:[^.]*\b413\b/.test(l)));

// ---- C6–C8: chat ----------------------------------------------------------------------------------------
await p.evaluate(() => window.app.navigate("hoje")); await p.waitForTimeout(400);
await p.evaluate(() => window.app.perguntarNoChat()); await p.waitForTimeout(500);
async function perguntar(q) {
  const n0 = await p.locator(".chat-msg.bot").count();
  const k0 = pedidos.length;
  await p.fill("#chat-in", q); await p.keyboard.press("Enter");
  await p.waitForFunction((n) => { const b = [...document.querySelectorAll(".chat-msg.bot")]; return b.length > n && !document.querySelector(".chat-parar") && b[b.length - 1].querySelector(".chat-nota, .chat-origem-det"); }, n0, { timeout: 20000 });
  await p.waitForTimeout(300);
  const ped = pedidos.slice(k0).find((x) => x.tipo === "chat") || { user: "" };
  // Ponto 3 da auditora: o que o rodapé lista é o que a IA recebeu, inteiro (o corte de segurança não age).
  ped.nRodape = await p.evaluate(() => { const b = [...document.querySelectorAll(".chat-msg.bot")].pop(); return b.querySelectorAll(".chat-fonte").length; });
  ped.cortado = /\n\[\.\.\.\]/.test(ped.user);
  return ped;
}
const cabecalhos = (u) => [...u.matchAll(/^\[\d+\] \((.*)\)$/gm)].map((m) => m[1]);
const P1 = await perguntar("A penalidade da cláusula penal pode ser reduzida equitativamente pelo juiz quando a obrigação principal for cumprida em parte?");
const cab1 = cabecalhos(P1.user);
ok("C6: o subtrecho do art. 413 vai ao pedido", /Art\. 413\. A penalidade deve ser reduzida/.test(P1.user));
ok("C6: o outro material também entra", cab1.some((c) => c.includes(TIT_B)), cab1.join(" ; "));
// Teto: o 4º trecho do material longo só vem depois de todos os outros resultados (preenchimento da vaga que sobra).
const posA = cab1.map((c, i) => (c.includes(TIT_A) ? i : -1)).filter((i) => i >= 0);
const outros = cab1.map((c, i) => (!c.includes(TIT_A) && !/^Guia do sistema/.test(c) ? i : -1)).filter((i) => i >= 0);
ok("C6: no máximo 3 trechos do material longo antes dos outros resultados", posA.length >= 3 && (posA.length === 3 || outros.every((i) => i < posA[3])), `A em ${posA.join(",")} · outros em ${outros.join(",")}`);
ok("C6: subtrecho vai inteiro, não a janela de 600 (começa num «Art.»)", /\n(Art\. \d+\.)/.test(P1.user));
ok("C8: pergunta de direito não põe o guia na frente", !/Guia do sistema/.test(cab1[0] || ""), cab1[0]);
const P2 = await perguntar("Mas o magistrado pode agir de ofício, sem requerimento expresso do devedor?");
ok("C7: «Mas …» longa continua a anterior (o art. 413 volta ao pedido)", /Art\. 413\./.test(P2.user));
const P3 = await perguntar("Como faço para sincronizar meus dados com a nuvem em outro aparelho?");
ok("C8: pergunta sobre o app põe o guia na frente", /Guia do sistema/.test(cabecalhos(P3.user)[0] || ""), cabecalhos(P3.user)[0]);

// Teto com vários documentos: o material C (fraco na busca) entra depois de no máximo 3 subtrechos do A.
const PT = await perguntar("Quais são as consequências da mora do devedor?");
const cabT = cabecalhos(PT.user);
const iC = cabT.findIndex((c) => c.includes(TIT_C));
ok("C6 teto: o material C entra, depois de no máximo 3 subtrechos do material longo", iC >= 0 && cabT.slice(0, iC).filter((c) => c.includes(TIT_A)).length <= 3, cabT.map((c) => (c.includes(TIT_A) ? "A" : c.includes(TIT_C) ? "C" : c.slice(0, 12))).join(" "));
ok("C6: o subtrecho vai inteiro ao pedido (sem corte em 700)", (() => { const m = /^\[\d+\] \(Material: Apostila[^\n]*\n([^\n]*)/m.exec(PT.user); return !!m && m[1].length > 700; })());

for (const [nome, P] of [["P1", P1], ["P2", P2], ["P3", P3], ["teto", PT]])
  ok(`ponto 3: ${nome} — trechos do rodapé = trechos no pedido, sem corte`, !P.cortado && P.nRodape === cabecalhos(P.user).length, `rodapé ${P.nRodape} · pedido ${cabecalhos(P.user).length} · ${P.user.length} caracteres`);

// C13: resposta com citação em lista e complemento
const PL = await perguntar("Teste de citações em lista: quando a penalidade da cláusula penal é reduzida pelo juiz?");
const rodPL = await p.evaluate(() => { const b = [...document.querySelectorAll(".chat-msg.bot")].pop(); return ((b.querySelector(".chat-origem-det summary") || b.querySelector(".chat-nota")) || {}).textContent || ""; });
ok("C13: citação «[1, 2]» com complemento recebe «Baseei-me em…»", /Baseei-me em/.test(rodPL) && PL.nRodape >= 2, rodPL.trim().slice(0, 90));
const ogPL = await p.evaluate(() => { const h = window.app.store.chatHistorico().filter((m) => m.who === "bot"); return h[h.length - 1].origem; });
ok("C13: a origem gravada é «material»", ogPL && ogPL.modo === "material", JSON.stringify(ogPL && ogPL.modo));

// ---- C9: origem gravada e rodapé da conversa reaberta -------------------------------------------------------
const hist = await p.evaluate(() => window.app.store.chatHistorico().filter((m) => m.who === "bot").map((m) => m.origem || null));
ok("C9: cada resposta grava a origem (modo e fontes)", hist.length === 5 && hist.every((o) => o && o.modo === "material" && o.fontes.length >= 1 && o.fontes.length <= 5), JSON.stringify(hist.map((o) => o && [o.modo, o.fontes.length])));
ok("C9: a origem não guarda o texto dos trechos", !JSON.stringify(hist).includes("reduzida equitativamente"));
await p.evaluate(async () => await window.app.store.aguardarGravacao());
await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(2500);
await p.evaluate(() => window.app.perguntarNoChat()); await p.waitForTimeout(600);
const reab = await p.evaluate(() => [...document.querySelectorAll(".chat-msg.bot")].map((b) => ({ s: (b.querySelector(".chat-origem-det summary") || {}).textContent || "", abrir: b.querySelectorAll(".chat-abrir-fonte").length, indisp: b.querySelectorAll(".chat-trecho-indisp").length })));
ok("C9 reaberta: rodapé «Baseei-me em…» de volta nas respostas", reab.length === 5 && reab.every((x) => /Baseei-me em/.test(x.s)), JSON.stringify(reab));
ok("C9 reaberta: fontes com «abrir» e sem aviso de indisponível", reab.every((x) => x.indisp === 0) && reab[0].abrir >= 1);
await p.screenshot({ path: `${OUT}/c63-chat-reaberto.png` });
// Ponto 1 da auditora: registro antigo (sem origem) e origem sem `tipo` (outra versão) não quebram a reabertura.
await p.evaluate(() => {
  const st = window.app.store;
  st.chatRegistrar("user", "Pergunta antiga sintética");
  st.chatRegistrar("bot", "Resposta antiga, gravada antes da frente 63 (sem origem).");
  st.chatRegistrar("user", "Pergunta de outra versão sintética");
  st.chatRegistrar("bot", "Resposta com origem sem tipo.", { origem: { modo: "material", fontes: [{ titulo: "Fonte sem tipo", fonteId: "id-que-nao-existe", pagina: 2 }] } });
});
await p.evaluate(async () => await window.app.store.aguardarGravacao());
await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(2500);
await p.evaluate(() => window.app.perguntarNoChat()); await p.waitForTimeout(600);
const legado = await p.evaluate(() => { const b = [...document.querySelectorAll(".chat-msg.bot")]; const ant = b.find((x) => /Resposta antiga/.test(x.textContent)); const st = b.find((x) => /origem sem tipo/.test(x.textContent)); return { ant: ant ? ant.querySelectorAll(".chat-origem-det, .chat-fontes-det").length : -1, st: st ? (st.querySelector(".chat-origem-det summary") || {}).textContent || "" : null, stFonte: st ? st.querySelector(".chat-fonte") && st.querySelector(".chat-fonte").textContent : "" }; });
ok("C9 legado: resposta antiga sem origem reabre sem rodapé", legado.ant === 0, JSON.stringify(legado));
ok("C9 sem tipo: reabre com a fonte listada, sem erro", legado.st !== null && /Fonte sem tipo/.test(legado.stFonte || ""));
ok("C9 legado/sem tipo: nenhum erro de página até aqui", !erros.length, erros.join(" | "));
// material apagado
await p.evaluate((id) => window.app.store.removerDocumento(id), ids.a);
await p.evaluate(async () => await window.app.store.aguardarGravacao());
await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(2500);
await p.evaluate(() => window.app.perguntarNoChat()); await p.waitForTimeout(600);
const nIndisp = await p.evaluate(() => { document.querySelectorAll(".chat-msg.bot details").forEach((d) => (d.open = true)); return document.querySelectorAll(".chat-trecho-indisp").length; });
ok("C9 fonte apagada: aviso «Trecho indisponível neste aparelho»", nIndisp >= 1 && /Trecho indisponível neste aparelho/.test(await p.textContent(".chat-trecho-indisp")));
await p.evaluate(() => { const b = document.querySelector(".chat-fonte:has(.chat-trecho-indisp) .chat-abrir-fonte"); b.scrollIntoView(); b.click(); });
const aviso = await p.waitForFunction(() => [...document.querySelectorAll("#toasts .toast")].some((t) => /Não achei mais esse trecho/.test(t.innerText)), null, { timeout: 8000 }).then(() => true).catch(() => false);
ok("C9 fonte apagada: clicar dá o aviso de sempre", aviso);
await p.screenshot({ path: `${OUT}/c63-chat-fonte-apagada.png` });

ok("sem erros de página", !erros.length, erros.join(" | "));
ok("nenhum host externo além do Gemini simulado", !rede.length, rede.slice(0, 3).join(" "));
await ctx.close();
fs.writeFileSync(path.join(OUT, "e2e-consistencia-63.txt"), res.join("\n"));
const falhas = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - falhas} OK, ${falhas} FALHA`);
process.exit(falhas ? 1 : 0);

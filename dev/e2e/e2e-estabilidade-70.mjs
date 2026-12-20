// Frente de estabilidade (README 70, §16–§18): bugs D2, D5, D7 e D8 da auditoria, como teste permanente.
//  D2  Modo foco, depois de ERRAR: chips «Por que errou?», campo de dúvida e o comentário da IA gravado na
//      TENTATIVA (aparece no Caderno de Erros); o comentário que a tentativa já tinha aparece no foco.
//      Depois de ACERTAR: campo de dúvida, como no modo normal.
//  D5  Modo foco, questão respondida: Enter/Espaço num botão ou «summary» do cartão acionam o próprio
//      elemento; sem nada focado, continuam indo para a próxima questão.
//  D7  Correção do simulado de múltipla escolha mostra a justificativa (já mostrava no Certo/Errado).
//  D8  «Ver explicação detalhada» tem o triângulo (não a barra vertical).
// IA SIMULADA: o pedido ao Gemini é respondido aqui; nada sai da máquina, nenhuma chave real.
// Uso: npm run dev (porta 1420) e `node dev/e2e/e2e-estabilidade-70.mjs`. E2E_FOTOS=<pasta> grava capturas
// em 1366×768 e 1920×1080 (claro e escuro) e 390×844 (celular, claro e escuro).
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import path from "node:path";
const CANAL = process.env.E2E_CANAL || "msedge", APP = process.env.E2E_APP || "http://localhost:1420", FOTOS = process.env.E2E_FOTOS;
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
let falhas = 0; const ok = (n, c, x = "") => { if (!c) falhas++; console.log(`${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`); };

const RESP_COMENT = { resumido: "A redução é obrigatória quando a obrigação foi cumprida em parte (art. 413 do CC).", detalhado: "O art. 413 do Código Civil impõe ao juiz o dever de reduzir equitativamente a penalidade se a obrigação principal tiver sido cumprida em parte, ou se o montante for manifestamente excessivo. Não é faculdade: é dever. As demais alternativas contrariam a regra." };
const corpoIA = (t) => JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text: t }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10, totalTokenCount: 20 } });

const TAMANHOS = FOTOS ? [[1366, 768, false], [1920, 1080, false], [390, 844, true]] : [[1366, 768, false]];
for (const [w, h, movel] of TAMANHOS) for (const tema of FOTOS ? ["claro", "escuro"] : ["claro"]) {
  const T = `${w}x${h}-${tema}`;
  const cx = await abrirPerfil("estab70-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  let pedidosIA = 0;
  await cx.route("**/*", (r) => {
    const u = r.request().url();
    if (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) return r.continue();
    if (!u.startsWith("https://generativelanguage.googleapis.com/")) return r.abort();
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "*" } });
    // Só os pedidos de comentário: a segunda leitura (Onda 3a, «revisor jurídico») vem logo depois e não conta aqui.
    if (!/revisor jurídico/.test(r.request().postData() || "")) pedidosIA++;
    return r.fulfill({ status: 200, headers: { "content-type": "application/json", "access-control-allow-origin": "*" }, body: corpoIA(JSON.stringify(RESP_COMENT)) });
  });
  const p = cx.pages()[0]; p.setDefaultTimeout(8000); const errs = []; p.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2000);
  const ids = await p.evaluate((tema) => {
    const st = window.app.store; const s = st.get(); s.meta.onboarded = true; s.concurso = { nome: "Concurso sintético", dataProva: "2027-06-01" };
    st.setConfig({ tema: tema === "escuro" ? "escuro" : "claro", iaProvider: "gemini", iaKey: "chave-ficticia-sintetica", iaModelo: "" });
    const d = st.addDisciplina("Direito Civil", true); const t = st.addTopico(d.id, "Cláusula penal", true);
    const alts = ["A penalidade nunca pode ser reduzida pelo juiz.", "A penalidade deve ser reduzida se a obrigação foi cumprida em parte.", "A penalidade sempre dobra no inadimplemento.", "A cláusula penal é vedada nos contratos civis."];
    const just = "O juiz deve reduzir equitativamente a penalidade quando a obrigação principal tiver sido cumprida em parte (art. 413 do CC).";
    const q1 = st.addQuestao({ topicoId: t.id, enunciado: "Sobre a cláusula penal no Código Civil, assinale a alternativa correta.", alternativas: alts, gabarito: 1, justificativa: just });
    const q2 = st.addQuestao({ topicoId: t.id, enunciado: "Ainda sobre a cláusula penal (enunciado sintético), assinale a correta.", alternativas: alts, gabarito: 1, justificativa: just });
    const q3 = st.addQuestao({ topicoId: t.id, enunciado: "Terceira questão sintética sobre a cláusula penal.", alternativas: alts, gabarito: 1, justificativa: just });
    // simulado salvo (múltipla escolha): q1 errada, q2 certa
    st.registrarSimulado({ origem: "app", nome: "Simulado sintético", formato: "mc", total: 2, acertos: 1, erros: 1, brancos: 0, questaoIds: [q1.id, q2.id], respostas: { [q1.id]: 0, [q2.id]: 1 } });
    return { q1: q1.id, q2: q2.id, q3: q3.id, t: t.id };
  }, tema);
  await p.waitForTimeout(300);
  // No foco, a foto mostra a parte de baixo do cartão (feedback, análise e comentário), rolando como o aluno rolaria.
  const foto = async (n) => { if (!FOTOS) return; await p.evaluate(() => { for (const e of document.querySelectorAll(".fq-qcard, .fq-palco")) e.scrollTop = e.scrollHeight; }); await p.waitForTimeout(150); await p.screenshot({ path: path.join(FOTOS, `${n}-${T}.png`) }); };
  // Volta à questão `id` (na main com o bug, o Enter/Espaço pula de questão e o resto do roteiro se perderia).
  const irPara = async (id) => { for (let k = 0; k < 4; k++) { const atual = await p.evaluate(() => document.querySelector(".fq-qcard")?.dataset.id); if (atual === id) return; await p.evaluate(() => document.querySelector('[data-action="foco-anterior"]:not([disabled])')?.click()); await p.waitForTimeout(400); } };
  const clicar = (sel) => p.evaluate((x) => { const e = document.querySelector(x); if (!e) throw new Error("sem " + x); e.click(); }, sel);

  // ---------- D2: foco, erro ----------
  await p.evaluate(() => window.app.navigate("pratica")); await p.waitForTimeout(700);
  await clicar('[data-action="entrar-foco"], [data-action="praticar-agora"]'); await p.waitForTimeout(700);
  // A fila do «Praticar agora» não garante a ordem de questões criadas no mesmo instante: vale a que está na tela.
  const q1 = await p.evaluate(() => document.querySelector(".fq-qcard")?.dataset.id);
  await clicar('.fq-qalts [data-action="selecionar-alt"][data-i="0"]'); await p.waitForTimeout(200);
  await clicar('[data-action="confirmar-resposta"]'); await p.waitForTimeout(600);
  // Onda 3a: a peça pós-resposta é outra (src/pos-resposta.js). O que D2, D5 e D8 protegiam continua verificado:
  // chips e comentário no foco, comentário que chega ao Caderno, teclas que respeitam o controle focado.
  const erro0 = await p.evaluate(() => ({ chips: document.querySelectorAll('.fq-qcard [data-action="pr-motivo"]').length, anot: !!document.querySelector(".fq-qcard [data-pr-anot]"), botao: document.querySelector('.fq-qcard [data-action="pr-comentar"]')?.dataset.action, perguntar: !!document.querySelector('.fq-qcard [data-action="pr-perguntar"]') }));
  ok(`D2 ${T}: foco com erro mostra os chips «Por que errou?»`, erro0.chips >= 3, JSON.stringify(erro0));
  ok(`D2 ${T}: foco com erro mostra Sua anotação e Perguntar à IA`, erro0.anot && erro0.perguntar);
  ok(`D2 ${T}: no erro, há «Comentar com IA»`, erro0.botao === "pr-comentar", erro0.botao);
  await foto("d2-foco-erro-antes-de-comentar");
  if (erro0.chips) { await clicar('.fq-qcard [data-action="pr-motivo"]'); await p.waitForTimeout(200); }
  if (erro0.anot) { await p.fill(".fq-qcard [data-pr-anot]", "Confundi redução com dobra."); await p.evaluate(() => document.querySelector(".fq-qcard [data-pr-anot]").blur()); await p.waitForTimeout(200); }
  await clicar('.fq-qcard [data-action="pr-comentar"]'); await p.waitForSelector(".fq-qcard .pr-coment", { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(500);
  const gravado = await p.evaluate((q) => { const s = window.app.store.get(); const t = s.tentativas.filter((x) => x.questaoId === q).at(-1); const qq = s.questoes.find((x) => x.id === q); return { naQuestao: !!qq.comentarioIA, motivo: t?.motivoErro || "", anotacao: qq.anotacao || "", naTela: !!document.querySelector(".fq-qcard .pr-coment") }; }, q1);
  ok(`D2 ${T}: comentário feito no foco fica na questão (um só, D3) e aparece no foco`, gravado.naQuestao && gravado.naTela, JSON.stringify(gravado));
  ok(`D2 ${T}: motivo e anotação do foco ficam gravados`, !!gravado.motivo && /redução/.test(gravado.anotacao), JSON.stringify(gravado));
  await foto("d2-foco-erro-comentado");

  // ---------- D8 (agora): Resumido | Detalhado em botões segmentados ----------
  const seg = await p.evaluate(() => [...document.querySelectorAll(".fq-qcard .pr-seg .seg-btn")].map((b) => b.innerText.trim()));
  ok(`D8 ${T}: o comentário tem Resumido | Detalhado`, seg.join("|") === "Resumido|Detalhado", JSON.stringify(seg));

  // ---------- D5: Enter no «Detalhado» focado troca a aba e não troca de questão; sem foco, Espaço vai à próxima ----------
  const temSeg = await p.evaluate(() => { const b = document.querySelector('.fq-qcard .pr-seg [data-v="detalhado"]'); if (!b) return false; b.focus(); return document.activeElement === b; });
  let d5 = { aba: "", idx: -1 };
  if (temSeg) { await p.keyboard.press("Enter"); await p.waitForTimeout(300); d5 = await p.evaluate(() => ({ aba: document.querySelector(".fq-qcard .pr-coment")?.dataset.aba, idx: document.querySelector(".fq-qcard")?.dataset.id })); }
  ok(`D5 ${T}: Enter em «Detalhado» mostra o detalhado e não troca de questão`, temSeg && d5.aba === "detalhado" && d5.idx === q1, JSON.stringify(d5));
  await foto("d5-detalhado-aberto-por-enter");
  await irPara(q1);
  // Botão focado («Comentar de novo»): Espaço aciona o botão, não a próxima questão.
  const antesPed = pedidosIA;
  await p.evaluate(() => document.querySelector('.fq-qcard [data-action="pr-comentar"]')?.focus());
  await p.keyboard.press(" "); await p.waitForTimeout(900);
  const d5b = await p.evaluate(() => document.querySelector(".fq-qcard")?.dataset.id);
  ok(`D5 ${T}: Espaço em «Comentar com IA» comenta e fica na questão`, d5b === q1 && pedidosIA === antesPed + 1, `questão=${d5b === q1 ? "mesma" : "outra"} pedidos=${pedidosIA - antesPed}`);
  await irPara(q1);
  await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press(" "); await p.waitForTimeout(600);
  const prox = await p.evaluate(() => document.querySelector(".fq-qcard")?.dataset.id);
  ok(`D5 ${T}: sem nada focado, Espaço continua indo para a próxima`, !!prox && prox !== q1, prox !== q1 ? "outra questão" : "a mesma");

  // ---------- D2: foco, acerto (q2) ----------
  await clicar('.fq-qalts [data-action="selecionar-alt"][data-i="1"]'); await p.waitForTimeout(200);
  await clicar('[data-action="confirmar-resposta"]'); await p.waitForTimeout(600);
  const ac = await p.evaluate(() => ({ anot: !!document.querySelector(".fq-qcard [data-pr-anot]"), chips: document.querySelectorAll('.fq-qcard [data-action="pr-motivo"]').length, botao: document.querySelector('.fq-qcard [data-action="pr-comentar"]')?.dataset.action }));
  ok(`D2 ${T}: foco com acerto mostra a peça (sem chips de erro)`, ac.anot && ac.chips === 0 && ac.botao === "pr-comentar", JSON.stringify(ac));
  await foto("d2-foco-acerto");
  await clicar('[data-action="sair-foco"]'); await p.waitForTimeout(500);

  // ---------- D2: o comentário do foco aparece no Caderno de Erros ----------
  await p.evaluate(() => window.app.navigate("erros")); await p.waitForTimeout(800);
  const cad = await p.evaluate(() => ({ coment: !!document.querySelector("#content .pr-coment"), anot: document.querySelector("#content [data-pr-anot]")?.value || "" }));
  ok(`D2 ${T}: comentário e anotação feitos no foco aparecem no Caderno de Erros`, cad.coment && /redução/.test(cad.anot), JSON.stringify(cad));
  await foto("d2-caderno-erros");

  // ---------- D7: correção do simulado de múltipla escolha mostra a justificativa ----------
  await p.evaluate(() => window.app.navigate("simulados")); await p.waitForTimeout(800);
  await clicar('[data-sub="historico"]'); await p.waitForTimeout(600);
  await clicar('[data-action="sim-ver-correcao"]'); await p.waitForTimeout(700);
  const sim = await p.evaluate(() => [...document.querySelectorAll(".sim-corr .card.questao, .modal .card.questao, .card.questao")].filter((c) => c.closest(".modal, .mm-overlay, .modal-overlay, .jan, [role=dialog]")).map((c) => !!c.querySelector(".ce-justif")));
  ok(`D7 ${T}: correção do simulado de múltipla escolha mostra a justificativa de cada questão`, sim.length === 2 && sim.every(Boolean), JSON.stringify(sim));
  await foto("d7-simulado-correcao");

  ok(`${T}: sem erro de página`, !errs.length, errs.join(" | "));
  await cx.close();
}
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);

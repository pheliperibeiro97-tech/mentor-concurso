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
    pedidosIA++;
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
  const erro0 = await p.evaluate(() => ({ chips: document.querySelectorAll('.fq-qcard [data-action="motivo-chip"]').length, campo: !!document.querySelector(".fq-qcard .duvida-row input"), botao: document.querySelector('.fq-qcard [data-action^="comentar-"]')?.dataset.action }));
  ok(`D2 ${T}: foco com erro mostra os chips «Por que errou?»`, erro0.chips >= 3, JSON.stringify(erro0));
  ok(`D2 ${T}: foco com erro mostra o campo de dúvida`, erro0.campo);
  ok(`D2 ${T}: no erro, «Comentar com IA» comenta a TENTATIVA`, erro0.botao === "comentar-ia", erro0.botao);
  await foto("d2-foco-erro-antes-de-comentar");
  if (erro0.chips) { await clicar('.fq-qcard [data-action="motivo-chip"]'); await p.waitForTimeout(200); }
  if (erro0.campo) await p.fill(".fq-qcard .duvida-row input", "Por que a alternativa A está errada?");
  await clicar('.fq-qcard [data-action^="comentar-"]'); await p.waitForSelector(".fq-qcard .ia-comentario", { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(500);
  const gravado = await p.evaluate((q) => { const s = window.app.store.get(); const t = s.tentativas.filter((x) => x.questaoId === q).at(-1); return { naTentativa: !!t?.comentarioIA, naQuestao: !!s.questoes.find((x) => x.id === q).comentarioIA, motivo: t?.motivoErro || "", duvida: t?.duvida || "", naTela: !!document.querySelector(".fq-qcard .ia-comentario") }; }, q1);
  ok(`D2 ${T}: comentário feito no foco vai para a tentativa (Caderno de Erros)`, gravado.naTentativa && !gravado.naQuestao, JSON.stringify(gravado));
  ok(`D2 ${T}: motivo e dúvida do foco ficam gravados na tentativa`, !!gravado.motivo && /alternativa A/.test(gravado.duvida), JSON.stringify(gravado));
  ok(`D2 ${T}: o comentário aparece no foco`, gravado.naTela);
  await foto("d2-foco-erro-comentado");

  // ---------- D8: triângulo do «Ver explicação detalhada» ----------
  const tri = await p.evaluate(() => { const s = document.querySelector(".fq-qcard .ia-coment-det > summary"); if (!s) return null; const b = getComputedStyle(s, "::before"); return { disp: getComputedStyle(s).display, before: b.display, bl: b.borderLeftWidth, bt: b.borderTopWidth }; });
  ok(`D8 ${T}: «Ver explicação detalhada» desenha o triângulo (summary em flex, seta de 5×8 px)`, !!tri && /flex/.test(tri.disp) && tri.bl === "5px" && tri.bt === "4px", JSON.stringify(tri));
  if (FOTOS && tri) { const el = p.locator(".fq-qcard .ia-coment-det > summary").first(); await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: path.join(FOTOS, `d8-triangulo-fechado-${T}.png`) }); }

  // ---------- D5: Enter num summary abre o detalhado; sem foco, Espaço vai à próxima ----------
  const temSum = await p.evaluate(() => { const s = document.querySelector(".fq-qcard .ia-coment-det > summary"); if (!s) return false; s.focus(); return document.activeElement === s; });
  let d5 = { aberto: false, idx: -1 };
  if (temSum) { await p.keyboard.press("Enter"); await p.waitForTimeout(300); d5 = await p.evaluate(() => ({ aberto: !!document.querySelector(".fq-qcard .ia-coment-det")?.open, idx: document.querySelector(".fq-qcard")?.dataset.id })); }
  ok(`D5 ${T}: Enter em «Ver explicação detalhada» abre o detalhado e não troca de questão`, temSum && d5.aberto && d5.idx === q1, JSON.stringify(d5));
  await foto("d5-detalhado-aberto-por-enter");
  await irPara(q1);
  if (FOTOS && temSum && await p.locator(".fq-qcard .ia-coment-det > summary").count()) { const el = p.locator(".fq-qcard .ia-coment-det > summary").first(); await el.screenshot({ path: path.join(FOTOS, `d8-triangulo-aberto-${T}.png`) }); }
  // Botão focado («Comentar com IA»): Espaço aciona o botão, não a próxima questão.
  const antesPed = pedidosIA;
  await p.evaluate(() => document.querySelector('.fq-qcard [data-action^="comentar-"]')?.focus());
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
  const ac = await p.evaluate(() => ({ campo: !!document.querySelector(".fq-qcard .duvida-row input"), chips: document.querySelectorAll('.fq-qcard [data-action="motivo-chip"]').length, botao: document.querySelector('.fq-qcard [data-action^="comentar-"]')?.dataset.action }));
  ok(`D2 ${T}: foco com acerto mostra o campo de dúvida (sem chips de erro)`, ac.campo && ac.chips === 0 && ac.botao === "comentar-questao", JSON.stringify(ac));
  await foto("d2-foco-acerto");
  await clicar('[data-action="sair-foco"]'); await p.waitForTimeout(500);

  // ---------- D2: o comentário do foco aparece no Caderno de Erros ----------
  await p.evaluate(() => window.app.navigate("erros")); await p.waitForTimeout(800);
  const cad = await p.evaluate(() => ({ coment: !!document.querySelector("#content .ia-comentario"), texto: (document.querySelector("#content .ia-comentario")?.textContent || "").slice(0, 60) }));
  ok(`D2 ${T}: comentário feito no foco aparece no Caderno de Erros`, cad.coment, JSON.stringify(cad));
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

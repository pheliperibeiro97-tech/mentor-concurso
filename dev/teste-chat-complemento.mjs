// Frente 62 (Etapa A) — «Complemento da IA» no chat (Node, IA SIMULADA por fetch local).
// C1: o pedido com trechos pede as duas camadas e o marcador [complemento]; sem trechos, o aviso de sempre;
//     na busca na web, nada muda (D-62d). C2: mdChat desenha o complemento como blockquote.rt-complemento,
//     sem o marcador e com o escape de sempre; o marcador incompleto do stream some. C3: rodapé
//     «conhecimento geral» quando há complemento e nenhuma citação [n] válida na camada principal.
if (!globalThis.localStorage) { const m = new Map(); globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; }
const { mdChat, blocosDaResposta, semMarcaIncompleta, respostaSoDeConhecimentoGeral } = await import("../src/chat-complemento.js");
const { md } = await import("../src/md.js");
const { responderChatStream, regraCamadasChat } = await import("../src/ia-provider.js");

let falhas = 0;
const ok = (c, msg) => { if (!c) { falhas++; console.log("FALHA:", msg); } };
const BQ = /<blockquote class="rt-complemento">/g;
const nBQ = (h) => (String(h).match(BQ) || []).length;

// ---- C2: desenho
{
  const sem = "O juiz **deve** reduzir a pena [1].\n\nAlém disso, não pode exceder a obrigação [1].";
  ok(mdChat(sem) === `<p>${md(sem)}</p>`, "C2: sem complemento, o balão fica igual ao de antes");
  const um = "Regra do material [1].\n\n[complemento] Na prática, os tribunais reduzem de ofício.";
  const h1 = mdChat(um);
  ok(nBQ(h1) === 1 && !/\[complemento\]/i.test(h1), "C2: um complemento vira um bloco, sem o marcador");
  ok(/^<p>Regra do material \[1\]\.<br><\/p><blockquote/.test(h1), "C2: a camada principal vem antes, em <p>");
  const varios = "A [1].\n\n[complemento] B.\n\nC [2].\n\n[COMPLEMENTO] D.\nE (mesmo bloco).\n\nF.";
  const bl = blocosDaResposta(varios);
  ok(JSON.stringify(bl.map((b) => [b.complemento, b.texto])) === JSON.stringify([[false, "A [1]."], [true, "B."], [false, "C [2]."], [true, "D.\nE (mesmo bloco)."], [false, "F."]]), "C2: vários blocos, maiúsculas, o bloco vai até a linha em branco");
  ok(nBQ(mdChat(varios)) === 2, "C2: dois complementos, dois blocos");
  const linhaSimples = "A [1].\n[complemento] B.";
  ok(nBQ(mdChat(linhaSimples)) === 1, "C2: marcador numa linha logo depois (sem linha em branco) também abre o bloco");
  const meio = "A regra [1] e o [complemento] no meio da linha.";
  ok(nBQ(mdChat(meio)) === 0, "C2: marcador no meio da linha não conta");
  const xss = "[complemento] <img src=x onerror=alert(1)> **ok**";
  const hx = mdChat(xss);
  ok(!/<img/i.test(hx) && /&lt;img/.test(hx) && /<b>ok<\/b>/.test(hx), "C2: dentro do bloco, o escape continua valendo");
  ok(mdChat("[complemento]") === "", "C2: marcador sem texto não gera bloco vazio");
}

// ---- C2: stream (marcador incompleto no fim do pedaço)
{
  for (const corte of ["[", "[c", "[comple", "[COMPLEMENT", "  [complemen"]) ok(semMarcaIncompleta("A [1].\n\n" + corte) === "A [1].\n", `C2: «${corte.trim()}» no fim some`);
  ok(semMarcaIncompleta("[comp") === "", "C2: incompleto no começo da resposta some");
  ok(semMarcaIncompleta("A [1].\n\n[complemento] B") === "A [1].\n\n[complemento] B", "C2: marcador completo fica");
  ok(semMarcaIncompleta("A [1].\n[2] outra") === "A [1].\n[2] outra", "C2: citação [n] no começo da linha não é marcador");
  ok(semMarcaIncompleta("A [1") === "A [1", "C2: colchete no meio da linha fica");
}

// ---- C3: rodapé
{
  ok(respostaSoDeConhecimentoGeral("[complemento] Os trechos encontrados não tratam disso. A prescrição intercorrente…", 3) === true, "C3: só complemento → conhecimento geral");
  ok(respostaSoDeConhecimentoGeral("Os trechos encontrados não tratam disso.\n\n[complemento] A prescrição intercorrente…", 3) === true, "C3: frase de ausência FORA do complemento, sem [n] → conhecimento geral (ajuste 1 da auditora)");
  ok(respostaSoDeConhecimentoGeral("Regra [2].\n\n[complemento] Exemplo.", 3) === false, "C3: com [n] válido na principal → material");
  ok(respostaSoDeConhecimentoGeral("Regra [7].\n\n[complemento] Exemplo.", 3) === true, "C3: [n] fora do número de trechos não vale");
  ok(respostaSoDeConhecimentoGeral("Regra sem citação.", 3) === false, "C3: sem complemento → como antes");
  ok(respostaSoDeConhecimentoGeral("Texto.\n\n[complemento] Citei [1] aqui.", 3) === true, "C3: [n] só dentro do complemento não conta");
}

// ---- C1: pedido (IA simulada)
const pedidos = [];
globalThis.fetch = async (url, op) => {
  pedidos.push({ url, corpo: JSON.parse(op.body) });
  return { ok: true, status: 200, body: null, json: async () => ({ candidates: [{ content: { parts: [{ text: "Resposta [1]." }] } }], usageMetadata: {} }) };
};
const CFG = { iaProvider: "gemini", iaKey: "chave-ficticia-de-teste", iaModelo: "" };
const sys = () => pedidos[pedidos.length - 1].corpo.systemInstruction.parts.map((p) => p.text).join("");
{
  const fontes = [{ origem: "Material: CC", trecho: "Art. 413. A penalidade deve ser reduzida equitativamente pelo juiz…", tipo: "material" }];
  await responderChatStream(CFG, { pergunta: "Quando o juiz reduz a cláusula penal?", fontes, web: false, historico: [] });
  const s1 = sys();
  ok(s1.includes(regraCamadasChat(true)) && /começa exatamente com \[complemento\]/.test(s1), "C1: com trechos, o pedido traz as duas camadas e o marcador");
  ok(!/Se não bastarem, responda/.test(s1) && !/AVISE que é conhecimento geral/.test(s1), "C1: com trechos, sai o «se não bastarem… AVISE»");
  ok(/não tratarem da pergunta, diga isso dentro de um parágrafo \[complemento\]/.test(s1), "C1: ausência dita DENTRO do complemento");
  await responderChatStream(CFG, { pergunta: "O que é prescrição intercorrente?", fontes: [], web: false, historico: [] });
  const s2 = sys();
  ok(s2.includes(regraCamadasChat(false)) && !/\[complemento\]/.test(s2), "C1: sem trechos, o aviso de sempre e nada de marcador (D-62c)");
  await responderChatStream(CFG, { pergunta: "Quando o juiz reduz a cláusula penal?", fontes, web: true, historico: [] });
  const s3 = sys();
  ok(/BUSCA NA WEB/.test(s3) && !/\[complemento\]/.test(s3), "C1: busca na web sem mudança (D-62d)");
}

console.log(falhas ? `teste-chat-complemento: ${falhas} falha(s)` : "teste-chat-complemento: ok");
process.exit(falhas ? 1 : 0);

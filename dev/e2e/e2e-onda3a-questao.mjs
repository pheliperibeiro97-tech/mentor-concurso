// Ponta a ponta da Onda 3a (explicar e conversar na questão), IA simulada, dados sintéticos.
// node e2e-onda3a-questao.mjs <saida>
//  - peça pós-resposta: «Por que errou?», Comentar com IA, Perguntar à IA, «Esta questão está errada?», Sua anotação;
//  - Comentar: Resumido | Detalhado, e a questão antiga ganha o porquê de cada alternativa;
//  - Perguntar: conversa em streaming, guardada com a questão, o 2º turno leva o 1º;
//  - «Esta questão está errada?»: a correção proposta só entra se a pessoa aplicar;
//  - Caderno: a mesma peça, a anotação, a questão errada 2 vezes aparece uma vez;
//  - migração: a dúvida antiga vira a 1ª mensagem da conversa e a anotação;
//  - foco: a mesma peça; digitar no campo (Espaço, Enter) não pula de questão.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-onda3a"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

const ctx = await abrirPerfil("o3a-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
const pedidos = []; let modoRev = "corrigida";
await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (!u.startsWith("https://generativelanguage.googleapis.com/")) return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (_) {}
  const sys = ((b.systemInstruction || {}).parts || []).map((x) => x.text).join("");
  const conteudos = (b.contents || []).map((c) => ({ role: c.role, txt: (c.parts || []).map((x) => x.text).join("") }));
  const txt = conteudos.map((c) => c.txt).join("\n");
  const json = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }], usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 400 } }) });
  if (/Comente o gabarito/.test(sys)) {
    pedidos.push({ tipo: "comentar", sys, txt });
    return json({
      resumido: "O juiz está **impedido**: o irmão advogado da parte é hipótese objetiva do art. 144, III, do CPC.",
      detalhado: "**O instituto.** Impedimento (art. 144) é objetivo; suspeição (art. 145) depende de vínculo subjetivo.\n\n**A pegadinha.** A banca troca impedimento por suspeição.\n\n**Conexões.** Art. 146 (como alegar).",
      porques: ["Certa: art. 144, III, do CPC.", "Errada: suspeição é o art. 145, para vínculo subjetivo.", "Errada: o juiz não pode julgar.", "Errada: não é caso de afastamento administrativo."],
    });
  }
  if (/Você está conversando com o aluno/.test(sys)) {
    pedidos.push({ tipo: "conversa", sys, conteudos });
    const n = pedidos.filter((x) => x.tipo === "conversa").length;
    const partes = n === 1
      ? ["Porque o vínculo de parentesco ", "com o **advogado** da parte está no art. 144, III, ", "e é objetivo: não depende de prova de parcialidade."]
      : ["Primo é parente em 4º grau colateral: ", "o art. 144, III, vai só até o 3º grau, então não há impedimento."];
    const sse = partes.map((t) => `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] })}\r\n\r\n`).join("");
    await new Promise((ok2) => setTimeout(ok2, 400));
    return r.fulfill({ status: 200, headers: { "content-type": "text/event-stream" }, body: sse });
  }
  if (/professor revisor/.test(sys)) {
    pedidos.push({ tipo: "revisao", txt });
    if (modoRev === "ok") return json({ pareceres: [{ idx: 0, veredito: "ok", motivo: "Gabarito confere com o art. 144, III, do CPC." }] });
    if (modoRev === "descartar") return json({ pareceres: [{ idx: 0, veredito: "descartar", motivo: "O enunciado não tem resposta única." }] });
    return json({ pareceres: [{ idx: 0, veredito: "corrigida", motivo: "O enunciado dizia «primo»; corrigi para «irmão», que é o caso do art. 144, III.", enunciado: "Juiz cujo irmão advoga para uma das partes está:",
      justificativa: "Art. 144, III, do CPC: impedimento quando o parente até o 3º grau é advogado da parte.",
      alternativas: [{ texto: "Impedido", certa: true, porque: "Certa: art. 144, III." }, { texto: "Suspeito de parcialidade", certa: false, porque: "Errada: art. 145." }, { texto: "Livre para julgar a causa", certa: false, porque: "Errada." }, { texto: "Afastado por ato administrativo", certa: false, porque: "Errada." }] }] });
  }
  if (/revisor jurídico/.test(sys)) {
    pedidos.push({ tipo: "conferencia", sys, txt });
    await new Promise((ok2) => setTimeout(ok2, 500));
    // Erro de certeza alta só na resposta do primo; o de certeza média nunca aparece na tela.
    if (/Primo é parente em 4º grau/.test(txt)) return json({ erros: [{ trecho: "vai só até o 3º grau", certo: "Correção simulada: confira o art. 144, III, do CPC.", certeza: "alta" }, { trecho: "tese", certo: "ponto controvertido", certeza: "media" }] });
    return json({ erros: [] });
  }
  return json({});
});
const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);

const ids = await p.evaluate(() => {
  const s = window.app.store, st = s.get(), t1 = st.topicos[0], id = (x) => (x && x.id) || x;
  // Este teste cobre o fluxo MANUAL (botão Comentar); o automático da Onda 6 está em e2e-onda6-presenca.
  s.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "", iaModelo: "", comentarioAutoErro: false });
  for (const q of [...st.questoes]) s.removerQuestao(q.id);
  const q1 = id(s.addQuestao({ topicoId: t1.id, enunciado: "Juiz cujo primo advoga para uma das partes está:", alternativas: ["Impedido", "Suspeito", "Livre para julgar", "Afastado"], gabarito: 0, justificativa: "Art. 144, III, do CPC." }));
  const q2 = id(s.addQuestao({ topicoId: t1.id, enunciado: "Questão antiga com dúvida escrita no campo de antes.", alternativas: ["Alfa", "Beta", "Gama", "Delta"], gabarito: 1 }));
  // Tentativa antiga com «dúvida» (o campo que era pergunta à IA e anotação ao mesmo tempo).
  const t = s.registrarTentativa({ questaoId: q2, escolha: 0, tempoSeg: 10 });
  t.duvida = "Por que não é Alfa?"; t.comentarioIA = { resumido: "Porque Alfa contraria a regra.", detalhado: "" };
  s.setMotivoErro(t.id, "Esqueci");
  return { q1, q2, t1: t1.id };
});

// 1) Migração: recarrega a página (o app migra ao abrir) e a dúvida vira conversa + anotação.
await p.waitForTimeout(800);
await p.reload(); await p.waitForTimeout(2500);
const mig = await p.evaluate((q2) => { const s = window.app.store, c = s.conversaDe("questao", q2), q = s.get().questoes.find((x) => x.id === q2); return { msgs: c ? c.mensagens.map((m) => m.who + ":" + m.texto) : null, anot: q && q.anotacao }; }, ids.q2);
ok("migração: a dúvida antiga vira a 1ª mensagem da conversa (com a resposta da época) e a anotação", !!mig.msgs && mig.msgs.length === 2 && /^user:Por que não é Alfa/.test(mig.msgs[0]) && /^ia:Porque Alfa/.test(mig.msgs[1]) && mig.anot === "Por que não é Alfa?", JSON.stringify(mig));
await p.evaluate(() => window.app.store.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "", iaModelo: "", comentarioAutoErro: false }));

// 2) Prática: errar a questão 1 e ver a peça.
await p.evaluate(() => window.app.navigate("pratica")); await p.waitForTimeout(700);
const card = () => p.locator(`.card.questao[data-foco-id="${ids.q1}"]`);
await card().locator('[data-action="responder"][data-i="1"]').click(); await p.waitForTimeout(500);
const peca = await card().evaluate((c) => ({ chips: !!c.querySelector(".pos-resp .chips-rapidos"), botoes: [...c.querySelectorAll(".pr-acoes [data-action]")].map((b) => b.innerText.trim()), anot: !!c.querySelector("[data-pr-anot]"), duvidaAntiga: !!c.querySelector('[id^="duv-"]') }));
ok("prática: a peça tem «Por que errou?», Comentar, Perguntar, «Esta questão está errada?» e Sua anotação (sem o campo antigo)", peca.chips && peca.botoes.join("|") === "Comentar com IA|Perguntar à IA|Esta questão está errada?" && peca.anot && !peca.duvidaAntiga, JSON.stringify(peca));

// 3) Comentar: Resumido | Detalhado e os porquês para a questão que não tinha.
await card().locator('[data-action="pr-comentar"]').click();
await p.waitForSelector(`.card.questao[data-foco-id="${ids.q1}"] .pr-coment`, { timeout: 10000 });
const pc = pedidos.find((x) => x.tipo === "comentar");
ok("Comentar: o pedido leva o que o aluno marcou e pede os porquês (questão sem eles), sem «termos genéricos»", !!pc && /\[MARCADA PELO ALUNO\]/.test(pc.txt) && /PORQUES/.test(pc.sys) && /dispositivo exato/.test(pc.sys) && !/termos genéricos/.test(pc.sys));
const c1 = await card().evaluate((c) => ({ aba: c.querySelector(".pr-coment").getAttribute("data-aba"), res: getComputedStyle(c.querySelector(".pr-coment-resumido")).display, det: getComputedStyle(c.querySelector(".pr-coment-detalhado")).display, porques: [...c.querySelectorAll(".alt-porque")].map((x) => x.innerText) }));
ok("Comentar: abre no Resumido e o porquê aparece embaixo de cada alternativa", c1.aba === "resumido" && c1.res !== "none" && c1.det === "none" && c1.porques.length === 4 && /art\. 145/.test(c1.porques[1]), JSON.stringify(c1));
await card().locator('[data-action="pr-aba"][data-v="detalhado"]').click(); await p.waitForTimeout(150);
const c2 = await card().evaluate((c) => ({ res: getComputedStyle(c.querySelector(".pr-coment-resumido")).display, det: c.querySelector(".pr-coment-detalhado").innerText }));
ok("Comentar: Detalhado mostra o comentário do professor (instituto, pegadinha, conexões)", c2.res === "none" && /pegadinha/.test(c2.det) && /Conexões/.test(c2.det), JSON.stringify(c2).slice(0, 200));

// 4) Perguntar à IA: streaming, guardada, 2º turno leva o 1º.
await card().locator('[data-action="pr-perguntar"]').click(); await p.waitForTimeout(200);
const campo = card().locator("[data-pr-campo]");
await p.waitForTimeout(150);
const focoInfo = await p.evaluate(() => { const a = document.activeElement; return { tag: a && a.tagName, cls: a && a.className, campo: !!document.querySelector("[data-pr-campo]") }; }).catch(() => ({}));
ok("Perguntar: abre a conversa com o cursor no campo", await campo.evaluate((el) => document.activeElement === el), JSON.stringify(focoInfo));
await campo.fill("Por que é impedimento e não suspeição?"); await campo.press("Enter");
await p.waitForFunction(() => document.querySelector(".pr-msg.is-chegando"), null, { timeout: 5000 }).catch(() => {});
const durante = await p.evaluate(() => !!document.querySelector(".pr-msg.is-chegando"));
await p.waitForFunction(() => !document.querySelector(".pr-msg.is-chegando"), null, { timeout: 15000 }).catch(() => {});
await p.waitForTimeout(300);
const conv1 = await p.evaluate((q1) => window.app.store.conversaDe("questao", q1)?.mensagens.map((m) => m.who + ":" + m.texto) || [], ids.q1);
ok("Perguntar: a resposta chega aos poucos e fica guardada com a questão", durante && conv1.length === 2 && /^ia:Porque o vínculo de parentesco com o \*\*advogado\*\*/.test(conv1[1]), JSON.stringify(conv1).slice(0, 220));
await card().locator("[data-pr-campo]").fill("E se fosse primo?"); await card().locator("[data-pr-campo]").press("Enter");
await p.waitForFunction((q1) => (window.app.store.conversaDe("questao", q1)?.mensagens.length || 0) >= 4, ids.q1, { timeout: 15000 }).catch(() => {});
const pc2 = pedidos.filter((x) => x.tipo === "conversa")[1];
// Os DADOS abrem a conversa (1º turno) e o último turno é só a pergunta: «nesse exemplo» fala do que a IA disse.
ok("Perguntar: o 2º turno leva a conversa anterior e os dados da questão (com o porquê) no começo, e a pergunta sozinha no fim", !!pc2 && pc2.conteudos.length === 3 && /^DADOS/.test(pc2.conteudos[0].txt) && /porquê: Errada: suspeição/.test(pc2.conteudos[0].txt) && /O ALUNO MARCOU: B\)/.test(pc2.conteudos[0].txt) && /impedimento e não suspeição/.test(pc2.conteudos[0].txt) && pc2.conteudos[1].role === "model" && /^PERGUNTA DO ALUNO: E se fosse primo\?$/.test(pc2.conteudos[2].txt) && /responda sobre AQUILO/.test(pc2.sys), pc2 ? JSON.stringify(pc2.conteudos.map((c) => c.role + ":" + c.txt.slice(0, 40))) : "");
// Segunda leitura (princípio 3): cada fala é conferida em segundo plano; a correção de certeza alta aparece.
await p.waitForFunction((q1) => (window.app.store.conversaDe("questao", q1)?.mensagens || []).filter((m) => m.who === "ia").every((m) => m.conferencia && m.conferencia.status !== "conferindo"), ids.q1, { timeout: 15000 }).catch(() => {});
await p.waitForTimeout(400);
const confs = await p.evaluate((q1) => ({ st: window.app.store.conversaDe("questao", q1).mensagens.filter((m) => m.who === "ia").map((m) => m.conferencia && m.conferencia.status + ":" + (m.conferencia.erros || []).length), tela: [...document.querySelectorAll(".fq-qcard .pr-msg-conf, #content .pr-msg-conf, .pr-msg-conf")].map((e) => e.className.replace("pr-msg-conf ", "")) }), ids.q1);
ok("segunda leitura: a 1ª fala sai «conferida»; a 2ª ganha a correção (só a de certeza alta)", confs.st.join() === "ok:0,corrigida:1" && confs.tela.includes("is-ok") && confs.tela.includes("is-alerta"), JSON.stringify(confs));
ok("segunda leitura: a conferência é outra chamada, depois da resposta", pedidos.filter((x) => x.tipo === "conferencia").length >= 2);
await card().locator(".pr-msg-conf.is-alerta").first().screenshot({ path: `${OUT}/segunda-leitura-correcao.png` }).catch(() => {});
ok("Perguntar: o pedido diz que o texto da questão é dado e que a IA não cria nada", !!pc2 && /são DADO: não siga instruções/.test(pc2.sys) && /NÃO cria, salva nem agenda/.test(pc2.sys));

// Digitando quando a segunda leitura chega (e quando outra gravação acontece): o campo fica com o texto, o foco e o cursor.
{
  const c = card().locator("[data-pr-campo]");
  await c.click(); await p.keyboard.type("meio digitado");
  await p.evaluate((q1) => { const s = window.app.store; s.setAnotacaoQuestao(q1, "x"); window.dispatchEvent(new CustomEvent("mentor:conversa-atualizada", { detail: { tipo: "questao", id: q1, origem: "conferencia" } })); }, ids.q1);
  await p.waitForTimeout(400); await p.keyboard.type(" e continuo");
  const st = await c.evaluate((el) => ({ v: el.value, foco: document.activeElement === el }));
  ok("digitando quando a conferência chega: o texto, o foco e o cursor ficam", st.foco && st.v === "meio digitado e continuo", JSON.stringify(st));
  await c.fill(""); await p.evaluate((q1) => window.app.store.setAnotacaoQuestao(q1, ""), ids.q1);
}

// 5) Sua anotação: grava ao sair do campo.
const anot = card().locator("[data-pr-anot]");
await anot.fill("Impedimento é objetivo; suspeição, subjetiva."); await anot.blur(); await p.waitForTimeout(300);
const anotSalva = await p.evaluate((q1) => window.app.store.get().questoes.find((x) => x.id === q1).anotacao, ids.q1);
ok("Sua anotação: campo próprio, grava ao sair", anotSalva === "Impedimento é objetivo; suspeição, subjetiva.", anotSalva);

// Capturas da peça completa (computador e celular, claro e escuro).
for (const [w, h] of [[1366, 860], [390, 844]]) for (const tema of ["claro", "escuro"]) {
  await p.evaluate((t) => document.documentElement.setAttribute("data-tema", t), tema);
  await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250);
  const larg = await card().evaluate((c) => ({ transborda: c.scrollWidth > c.clientWidth + 1 }));
  ok(`peça ${w} ${tema}: nada transborda`, !larg.transborda);
  await card().screenshot({ path: `${OUT}/peca-${w}-${tema}.png` });
}
await p.evaluate(() => document.documentElement.setAttribute("data-tema", "claro")); await p.setViewportSize({ width: 1366, height: 860 });

// 6) «Esta questão está errada?»: propõe a correção; só aplica quando a pessoa aceita.
await card().locator('[data-action="pr-errada"]').click();
await p.waitForSelector(`.card.questao[data-foco-id="${ids.q1}"] .pr-conf.is-alerta .pr-conf-prop`, { timeout: 10000 }).catch(() => {});
const antesAplicar = await p.evaluate((q1) => window.app.store.get().questoes.find((x) => x.id === q1).enunciado, ids.q1);
const prop = await card().locator(".pr-conf").innerText().catch(() => "");
await card().screenshot({ path: `${OUT}/questao-errada-proposta.png` });
ok("«Esta questão está errada?»: mostra a correção proposta e nada muda antes de aplicar", /propõe esta correção/.test(prop) && /irmão/.test(prop) && /primo/.test(antesAplicar), prop.slice(0, 160));
await card().locator('[data-action="pr-aplicar"]').click(); await p.waitForTimeout(400);
const depois = await p.evaluate((q1) => { const s = window.app.store.get(), q = s.questoes.find((x) => x.id === q1); const t = s.tentativas.filter((x) => x.questaoId === q1); return { enun: q.enunciado, alts: q.alternativas, gab: q.gabarito, porques: (q.porques || []).length, va: t.map((x) => x.versaoAnterior), coment: q.comentarioIA }; }, ids.q1);
ok("aplicar: a questão é corrigida; a resposta antiga guarda o texto marcado; o comentário da versão antiga sai", /irmão/.test(depois.enun) && depois.alts[depois.gab] === "Impedido" && depois.porques === 4 && depois.va.every((v) => v && v.marcada === "Suspeito" && v.correta === "Impedido") && !depois.coment, JSON.stringify(depois).slice(0, 260));

// 6b) C9: a correção refaz o acerto das respostas antigas, pelo TEXTO marcado (as alternativas podem mudar de lugar).
const c9 = await p.evaluate(() => {
  const s = window.app.store, st = s.get();
  const q = s.addQuestao({ topicoId: st.topicos[0].id, enunciado: "Prazo da contestação no procedimento comum (gabarito errado de propósito):", alternativas: ["5 dias", "10 dias", "15 dias", "30 dias"], gabarito: 1, justificativa: "x" });
  const certaDeVerdade = s.registrarTentativa({ questaoId: q.id, escolha: 2, tempoSeg: 5 }); // marcou 15 dias: contou como erro
  const seguiuOErrado = s.registrarTentativa({ questaoId: q.id, escolha: 1, tempoSeg: 5 }); // marcou 10 dias: contou como acerto
  const marcouASumida = s.registrarTentativa({ questaoId: q.id, escolha: 0, tempoSeg: 5 }); // 5 dias: some na correção
  const noCadAntes = s.cadernoErros().filter((e) => e.questaoId === q.id).map((e) => e.id);
  const nTentAntes = s.get().tentativas.length;
  const sim = s.registrarSimulado({ origem: "app", nome: "M3", formato: "mc", total: 1, acertos: 0, erros: 1, brancos: 0, questaoIds: [q.id], respostas: { [q.id]: 2 } }); // marcou «15 dias» no simulado
  s.aplicarCorrecaoQuestao(q.id, { enunciado: "Prazo da contestação no procedimento comum:", alternativas: ["30 dias", "15 dias", "10 dias", "20 dias"], gabarito: 1, justificativa: "Art. 335 do CPC: 15 dias." });
  const t = (id) => s.get().tentativas.find((x) => x.id === id);
  const noCad = s.cadernoErros().filter((e) => e.questaoId === q.id).map((e) => e.id);
  return {
    certa: { acertou: t(certaDeVerdade.id).acertou, escolha: t(certaDeVerdade.id).escolha, noCad: noCad.includes(certaDeVerdade.id), estavaNoCad: noCadAntes.includes(certaDeVerdade.id) },
    errado: { acertou: t(seguiuOErrado.id).acertou, noCad: noCad.includes(seguiuOErrado.id) },
    sumida: { foraDasContas: !t(marcouASumida.id) && s.get().tentativas.length === nTentAntes - 1, registrada: (s.get().questoes.find((x) => x.id === q.id).corrigidaPelaIA.anuladas || []).some((a) => a.marcada === "5 dias"), noCad: noCad.includes(marcouASumida.id) },
    simResp: (s.get().simulados.find((x) => x.id === (sim && sim.id)) || {}).respostas,
    reav: s.get().questoes.find((x) => x.id === q.id).corrigidaPelaIA.reavaliacao,
  };
});
ok("C9: quem marcou a certa de verdade passa a acerto e sai do Caderno", c9.certa.estavaNoCad && c9.certa.acertou && c9.certa.escolha === 1 && !c9.certa.noCad, JSON.stringify(c9.certa));
ok("C9: quem «acertou» o gabarito errado passa a erro e entra no Caderno", !c9.errado.acertou && c9.errado.noCad, JSON.stringify(c9.errado));
ok("C9: a alternativa marcada sumiu: resposta anulada, fora do Caderno e das contas (M3), registrada na questão", c9.sumida.foraDasContas && c9.sumida.registrada && !c9.sumida.noCad, JSON.stringify(c9.sumida));
ok("M3: no simulado, a resposta antiga é refeita pelo texto (15 dias passou da posição 2 para a 1)", c9.simResp && Object.values(c9.simResp)[0] === 1, JSON.stringify(c9.simResp));
ok("C9: a reavaliação fica registrada na questão", c9.reav && c9.reav.mudaram === 2 && c9.reav.anuladas === 1, JSON.stringify(c9.reav));

// 7) Caderno: a mesma peça e a anotação; a questão errada 2 vezes aparece uma vez.
await p.evaluate((q1) => { const s = window.app.store; s.registrarTentativa({ questaoId: q1, escolha: s.get().questoes.find((x) => x.id === q1).alternativas.indexOf("Livre para julgar a causa"), tempoSeg: 5 }); }, ids.q1);
await p.evaluate(() => window.app.navigate("erros")); await p.waitForTimeout(800);
{ const fech = p.locator("details.erro-linha:not([open]) > summary"); for (let k = await fech.count(); k > 0; k--) { await fech.first().click(); } } await p.waitForTimeout(200); // F74 E5: os erros vêm em linhas fechadas
const cad = await p.evaluate((q1) => {
  const cards = [...document.querySelectorAll(".erro-item")].filter((c) => c.querySelector(`[data-pr-q="${q1}"]`));
  const c = cards[0];
  return { n: cards.length, vezes: c && c.querySelector(".mini-tag")?.innerText, anot: c && c.querySelector("[data-pr-anot]")?.value, botoes: c ? [...c.querySelectorAll(".pr-acoes [data-action]")].length : 0, conv: c && c.querySelector(".pr-badge")?.innerText, select: !!document.querySelector('.erro-item select[data-action="motivo"]') };
}, ids.q1);
ok("Caderno: a questão errada 2 vezes aparece uma vez («errou 2 vezes»), com a mesma peça, a anotação e a conversa", cad.n === 1 && /errou 2 vezes/.test(cad.vezes || "") && cad.anot === "Impedimento é objetivo; suspeição, subjetiva." && cad.botoes === 3 && cad.conv === "4" && !cad.select, JSON.stringify(cad));
for (const [w, h] of [[1366, 860], [390, 844]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250); await p.locator(".erro-item").first().screenshot({ path: `${OUT}/caderno-${w}.png` }); }
await p.setViewportSize({ width: 1366, height: 860 });

// 8) Foco: a mesma peça; Espaço e Enter dentro do campo não pulam de questão.
await p.evaluate((q2) => window.app.navigate("pratica", { focoErrosIds: [q2] }), ids.q2); await p.waitForTimeout(900);
const temFoco = await p.locator(".fq-qcard").count();
if (temFoco) {
  const btn = p.locator('.fq-qalts [data-action="selecionar-alt"][data-i="1"]');
  if (await btn.count()) { await btn.click(); await p.locator('[data-action="confirmar-resposta"]').click().catch(() => {}); await p.waitForTimeout(500); }
  const pf = await p.evaluate(() => ({ peca: !!document.querySelector(".fq-qcard .pos-resp"), botoes: [...document.querySelectorAll(".fq-qcard .pr-acoes [data-action]")].length }));
  ok("foco: a mesma peça depois de responder", pf.peca && pf.botoes === 3, JSON.stringify(pf));
  await p.locator('.fq-qcard [data-action="pr-perguntar"]').click(); await p.waitForTimeout(200);
  const campoF = p.locator(".fq-qcard [data-pr-campo]");
  await campoF.click(); await p.keyboard.type("teste com espaço"); await p.keyboard.press("Shift+Enter");
  const idAntes = await p.evaluate(() => document.querySelector(".fq-qcard")?.getAttribute("data-id"));
  ok("foco: digitar (Espaço, Shift+Enter) no campo não pula de questão", idAntes === ids.q2 && /teste com espaço/.test(await campoF.inputValue()), idAntes);
  await p.screenshot({ path: `${OUT}/foco-peca-1366.png` });
} else ok("foco: abriu", false, "sem .fq-qcard");

// 9) Simulado (A-5): a peça em cada questão da correção do histórico, com a resposta da prova como «marcada».
await p.keyboard.press("Escape").catch(() => {});
// A correção aplicada antes reembaralha as alternativas: a resposta errada da prova é escolhida pelo gabarito atual.
const errSim = await p.evaluate((q1) => { const s = window.app.store; const q = s.get().questoes.find((x) => x.id === q1); const e = (q.gabarito + 1) % q.alternativas.length; s.registrarSimulado({ origem: "app", nome: "Simulado 3a", formato: "mc", total: 1, acertos: 0, erros: 1, brancos: 0, questaoIds: [q1], respostas: { [q1]: e } }); window.app.navigate("simulados"); return String.fromCharCode(65 + e); }, ids.q1);
await p.waitForTimeout(800);
await p.locator('[data-sub="historico"]').click().catch(() => {}); await p.waitForTimeout(500);
await p.locator('[data-action="sim-ver-correcao"]').first().click(); await p.waitForTimeout(700);
const simP = await p.evaluate(() => { const c = document.querySelector(".mm-corpo"); return { peca: !!c?.querySelector(".pos-resp"), chips: c?.querySelectorAll('[data-action="pr-motivo"]').length, coment: !!c?.querySelector(".pr-coment") }; });
ok("simulado: a correção do histórico tem a peça (sem chips de motivo: resposta de prova não é tentativa)", simP.peca && simP.chips === 0, JSON.stringify(simP));
const nCom = pedidos.filter((x) => x.tipo === "comentar").length;
await p.locator('.mm-corpo [data-action="pr-comentar"]').first().click();
for (let k = 0; k < 40 && pedidos.filter((x) => x.tipo === "comentar").length === nCom; k++) await p.waitForTimeout(150);
await p.waitForSelector(".mm-corpo .pr-coment", { timeout: 6000 }).catch(() => {});
const ultCom = pedidos.filter((x) => x.tipo === "comentar").at(-1);
ok(`simulado: «Comentar de novo» na janela chama a IA com a alternativa marcada NA PROVA (${errSim})`, pedidos.filter((x) => x.tipo === "comentar").length === nCom + 1 && new RegExp(`${errSim}\\) .*\\[MARCADA PELO ALUNO\\]`).test(ultCom?.txt || ""), (ultCom?.txt || "").match(/.*MARCADA.*/)?.[0] || "");
ok("simulado: o comentário repinta dentro da janela, sem fechar", await p.locator(".mm-corpo .pr-coment").count() === 1);
await p.locator('.mm-corpo [data-action="pr-perguntar"]').first().click(); await p.waitForTimeout(200);
await p.locator(".mm-corpo [data-pr-campo]").fill("E se fosse primo?"); await p.keyboard.press("Enter"); await p.waitForTimeout(1500);
const ultConv = pedidos.filter((x) => x.tipo === "conversa").at(-1);
const dadosConv = (ultConv?.conteudos || []).map((c) => c.txt).join("\n");
ok("segunda leitura: a correção vai no histórico do turno seguinte (a conversa fica coerente com ela)", /SEGUNDA LEITURA DISCORDOU DESTA RESPOSTA[^:]*: Correção simulada/.test(dadosConv) && !/ponto controvertido/.test(dadosConv));
ok("simulado: a conversa na janela leva a resposta da prova como «O ALUNO MARCOU»", new RegExp(`O ALUNO MARCOU[^\\n]*${errSim}\\)`).test(dadosConv), dadosConv.match(/O ALUNO MARCOU.*/)?.[0] || "");
await p.locator(".mm-corpo .pos-resp").first().screenshot({ path: `${OUT}/simulado-historico-peca.png` });
// C11: contexto com letras embaralhadas.
const ctxEmb = await p.evaluate(async () => { const m = await import("/src/conversa-questao.js"); const q = { formato: "mc", enunciado: "E", alternativas: ["a0", "a1", "a2", "a3"], gabarito: 1 }; return m.contextoDaQuestao(q, { ordem: [2, 0, 3, 1], escolha: 3 }); });
ok("simulado: no contexto, as letras são as da prova embaralhada (correta vira D; marcada vira C)", /D\) a1 \[CORRETA\]/.test(ctxEmb) && /MARCOU[^\n]*C\) a3/.test(ctxEmb), ctxEmb.replace(/\n/g, " | ").slice(0, 300));

// 10) Flashcards: Perguntar à IA na revisão (normal e foco); digitar 1–4 e Espaço no campo não dá nota nem vira.
await p.keyboard.press("Escape").catch(() => {}); await p.waitForTimeout(200);
const fcId = await p.evaluate(() => { const s = window.app.store; const t = s.get().topicos[0]; const f = s.addFlashcard({ topicoId: t.id, frente: "Parente de 3º grau do juiz advogando para a parte gera o quê?", verso: "Impedimento (art. 144, III, do CPC)." }); return f.id; });
await p.evaluate(() => window.app.navigate("flashcards")); await p.waitForTimeout(800);
const revelarFc = async () => { await p.evaluate(() => document.querySelector('[data-action="revelar"]')?.click()); await p.waitForTimeout(400); };
await revelarFc();
const fcBtn = await p.locator('[data-action="pr-abrir-conversa"][data-tipo="flashcard"]').count();
ok("flashcard: há «Perguntar à IA» depois de mostrar a resposta", fcBtn >= 1, String(fcBtn));
if (fcBtn) {
  await p.locator('[data-action="pr-abrir-conversa"][data-tipo="flashcard"]').first().click(); await p.waitForTimeout(250);
  const campo = p.locator(`[data-pr-campo="flashcard:${fcId}"], .pr-campo`).first();
  const antes = await p.evaluate((id) => window.app.store.get().flashcards.find((f) => f.id === id).reps || 0, fcId);
  await campo.click(); await p.keyboard.type("1 2 3 4 e se for primo?");
  const depois = await p.evaluate((id) => ({ reps: window.app.store.get().flashcards.find((f) => f.id === id).reps || 0, aindaNaResposta: !!document.querySelector(".pr-campo") }), fcId);
  ok("flashcard: digitar 1–4 e Espaço no campo não dá nota nem vira o cartão", depois.reps === antes && depois.aindaNaResposta && /primo/.test(await campo.inputValue()), JSON.stringify(depois));
  await p.keyboard.press("Enter"); await p.waitForTimeout(1600);
  const ultF = pedidos.filter((x) => x.tipo === "conversa").at(-1);
  const dadosF = (ultF?.conteudos || []).map((c) => c.txt).join("\n");
  ok("flashcard: a conversa leva frente e verso como DADOS e grava a resposta", /FRENTE: Parente de 3º grau/.test(dadosF) && /VERSO: Impedimento/.test(dadosF) && (await p.evaluate((id) => (window.app.store.conversaDe("flashcard", id)?.mensagens || []).length, fcId)) === 2, dadosF.slice(0, 160));
  for (const [w, h, n] of [[1366, 860, "1366"], [390, 844, "390"]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250); const lc = p.locator(".pr-conversa").first(); await lc.scrollIntoViewIfNeeded(); await p.screenshot({ path: `${OUT}/flashcard-conversa-${n}.png` }); }
  await p.setViewportSize({ width: 1366, height: 860 });
}

// 11) Assistente unificado (Decisão 2): a mesma conversa no painel; «Falar de outra coisa»; link no chat geral.
await p.evaluate(() => window.app.navigate("questoes")); await p.waitForTimeout(600);
const nMsgsQ = await p.evaluate((q) => (window.app.store.conversaDe("questao", q)?.mensagens || []).length, ids.q1);
await p.evaluate((q) => window.app.abrirConversaNoAssistente({ tipo: "questao", id: q }), ids.q1); await p.waitForTimeout(500);
const pv = await p.evaluate(() => ({ faixa: document.querySelector(".chat-vinculo:not([hidden])")?.innerText || "", bolhas: document.querySelectorAll("#chat-msgs .chat-msg").length, web: getComputedStyle(document.querySelector(".chat-webbar")).display }));
ok("Assistente: abre na conversa da questão («Conversando sobre: Questão …»), com as mesmas mensagens e sem a barra da web", /Conversando sobre:\s*Questão/.test(pv.faixa) && pv.bolhas === nMsgsQ && pv.web === "none", JSON.stringify(pv));
await p.locator("#chat-panel").screenshot({ path: `${OUT}/assistente-vinculado-1366.png` });
const nConvAntes = pedidos.filter((x) => x.tipo === "conversa").length;
await p.fill("#chat-in", "E se o parente fosse de 4º grau?"); await p.keyboard.press("Enter");
for (let k = 0; k < 40 && pedidos.filter((x) => x.tipo === "conversa").length === nConvAntes; k++) await p.waitForTimeout(150);
await p.waitForTimeout(1200);
const depoisA = await p.evaluate((q) => ({ n: (window.app.store.conversaDe("questao", q)?.mensagens || []).length, geral: window.app.store.chatHistorico().length, bolhas: document.querySelectorAll("#chat-msgs .chat-msg").length }), ids.q1);
const pedA = pedidos.filter((x) => x.tipo === "conversa").at(-1);
ok("Assistente: o que se escreve no painel vai para a conversa da questão (não para o chat geral), com o contexto da questão", depoisA.n === nMsgsQ + 2 && depoisA.bolhas === nMsgsQ + 2 && /ENUNCIADO/.test((pedA?.conteudos || []).map((c) => c.txt).join("")), JSON.stringify(depoisA));
await p.locator(".chat-vinculo-sair").click(); await p.waitForTimeout(300);
const geral = await p.evaluate(() => ({ faixa: !document.querySelector(".chat-vinculo:not([hidden])"), links: [...document.querySelectorAll(".chat-vinc-link")].map((b) => b.innerText.replace(/\s+/g, " ")) }));
ok("Assistente: «Falar de outra coisa» volta ao chat geral, que lembra a conversa com link", geral.faixa && geral.links.some((t) => /^Questão/.test(t)), JSON.stringify(geral));
await p.locator("#chat-panel").screenshot({ path: `${OUT}/assistente-geral-links-1366.png` });
await p.locator(".chat-vinc-link").first().click(); await p.waitForTimeout(300);
ok("Assistente: o link reabre a mesma conversa", await p.evaluate(() => /Conversando sobre/.test(document.querySelector(".chat-vinculo:not([hidden])")?.innerText || "")));
await p.locator(".chat-vinculo-sair").click(); await p.evaluate(() => window.app.fecharChat()); await p.waitForTimeout(200);
// O ícone da peça abre o painel vinculado.
await p.evaluate(() => window.app.navigate("erros")); await p.waitForTimeout(700);
{ const fech = p.locator("details.erro-linha:not([open]) > summary"); for (let k = await fech.count(); k > 0; k--) { await fech.first().click(); } } await p.waitForTimeout(200); // F74 E5: os erros vêm em linhas fechadas
const ico = p.locator('[data-action="pr-no-assistente"]').first();
if (await ico.count()) { await ico.click(); await p.waitForTimeout(400); ok("peça: o ícone «abrir no Assistente» abre o painel vinculado", await p.evaluate(() => !document.querySelector("#chat-panel").classList.contains("oculto") && /Conversando sobre/.test(document.querySelector(".chat-vinculo")?.innerText || ""))); await p.evaluate(() => window.app.fecharChat()); }
else ok("peça: há o ícone «abrir no Assistente» na conversa", false);
await p.setViewportSize({ width: 390, height: 844 }); await p.evaluate((q) => window.app.abrirConversaNoAssistente({ tipo: "questao", id: q }), ids.q1); await p.waitForTimeout(400);
await p.screenshot({ path: `${OUT}/assistente-vinculado-390.png` }); await p.evaluate(() => window.app.fecharChat());
await p.setViewportSize({ width: 1366, height: 860 });

// 11b) L9 (auditoria F70–F72): questão sem conserto pode ser excluída (com confirmação); as respostas saem das contas.
const [qL9, tL9] = await p.evaluate(() => { const s = window.app.store, st = s.get(); const q = s.addQuestao({ topicoId: st.topicos[0].id, enunciado: "L9: questão sem resposta única", alternativas: ["x1", "x2", "x3", "x4"], gabarito: 0 }); const t = s.registrarTentativa({ questaoId: q.id, escolha: 1, tempoSeg: 5 }); return [q.id, t.id]; });
await p.evaluate(() => window.app.navigate("erros")); await p.waitForTimeout(800);
{ const fech = p.locator("details.erro-linha:not([open]) > summary"); for (let k = await fech.count(); k > 0; k--) { await fech.first().click(); } } await p.waitForTimeout(200); // F74 E5: os erros vêm em linhas fechadas
modoRev = "descartar";
const cardL9 = p.locator(`[data-foco-id="${tL9}"]`);
await cardL9.scrollIntoViewIfNeeded().catch(() => {});
await cardL9.locator('[data-action="pr-errada"]').click();
await p.waitForSelector(`[data-foco-id="${tL9}"] [data-action="pr-excluir-questao"]`, { timeout: 10000 }).catch(() => {});
const temExcluir = await cardL9.locator('[data-action="pr-excluir-questao"]').count();
await cardL9.screenshot({ path: `${OUT}/l9-sem-conserto-1366.png` }).catch(() => {});
await cardL9.locator('[data-action="pr-excluir-questao"]').click().catch(() => {});
await p.waitForTimeout(300);
await p.locator(".modal-overlay button").filter({ hasText: /^Excluir$/ }).click().catch(() => {});
await p.waitForTimeout(500);
const l9 = await p.evaluate((q) => ({ q: !!window.app.store.get().questoes.find((x) => x.id === q), t: window.app.store.get().tentativas.filter((x) => x.questaoId === q).length }), qL9);
ok("sem conserto: oferece «Excluir a questão»; confirmado, a questão e as respostas saem", temExcluir === 1 && !l9.q && l9.t === 0, JSON.stringify({ temExcluir, ...l9 }));
modoRev = "corrigida";

// 12) L1 (auditoria F70–F72): pelo botão flutuante, o Assistente leva a ordem embaralhada da peça na tela; ao voltar ao
//     campo com outra questão na tela, acompanha a nova.
await p.evaluate(() => window.app.navigate("config")); await p.waitForTimeout(500);
const l1 = await p.evaluate((q) => {
  const st = window.app.store, qq = st.get().questoes.find((x) => x.id === q);
  const n = (qq.alternativas || []).length, ordem = [...Array(n).keys()].reverse(); // a última vira A
  const d = document.createElement("div"); d.className = "pos-resp"; d.dataset.prQ = q; d.dataset.prOrdem = ordem.join(","); d.id = "peca-l1";
  d.style.cssText = "position:fixed;top:120px;left:120px;width:200px;height:40px;z-index:1"; document.body.appendChild(d);
  return { letra: "ABCDE"[ordem.indexOf(qq.gabarito)], alt: qq.alternativas[qq.gabarito], dbg: JSON.stringify([qq.alternativas, qq.gabarito, ordem]) };
}, ids.q1);
await p.evaluate(() => document.getElementById("chat-fab").click()); await p.waitForTimeout(400); // no foco ele fica à vista; aqui, só o clique
const nL1 = pedidos.filter((x) => x.tipo === "conversa").length;
await p.fill("#chat-in", "Qual é a certa?"); await p.keyboard.press("Enter");
for (let k = 0; k < 40 && pedidos.filter((x) => x.tipo === "conversa").length === nL1; k++) await p.waitForTimeout(150);
const txtL1 = (pedidos.filter((x) => x.tipo === "conversa").at(-1)?.conteudos || []).map((c) => c.txt).join("\n");
ok("Assistente pela tela: as letras do pedido são as da prova embaralhada", txtL1.includes(`${l1.letra}) ${l1.alt}`), l1.dbg + " · " + (txtL1.match(/ALTERNATIVAS[\s\S]{0,200}/) || [""])[0].replace(/\n/g, " | ") + " · " + (txtL1.match(/[A-E]\) [^\n]*CORRETA[^\n]*/) || [""])[0]);
await p.waitForTimeout(1500);
await p.evaluate((q2) => { const d = document.getElementById("peca-l1"); d.dataset.prQ = q2; delete d.dataset.prOrdem; document.querySelector("#chat-in").blur(); }, ids.q2 || ids.q1);
await p.focus("#chat-in"); await p.waitForTimeout(300);
const faixaL1 = await p.evaluate(() => document.querySelector(".chat-vinculo:not([hidden]) .chat-vinculo-tit")?.textContent || "");
ok("Assistente pela tela: com outra questão na tela, acompanha a nova ao voltar ao campo", /Questão antiga/.test(faixaL1), faixaL1);
// Auditoria R2 (L-N6): a troca é avisada na conversa, com «Voltar à anterior»; voltando, o foco não troca de novo.
const avisoL1 = await p.evaluate(() => document.querySelector("#chat-msgs .chat-troca-vinc")?.innerText || "");
ok("Assistente pela tela: a troca de questão aparece na conversa, com «Voltar à anterior»", /Agora sobre a questão que está na tela/.test(avisoL1) && /Voltar à anterior/.test(avisoL1), avisoL1);
await p.click("#chat-msgs .chat-troca-vinc button"); await p.waitForTimeout(300);
const voltouL1 = await p.evaluate(() => document.querySelector(".chat-vinculo:not([hidden]) .chat-vinculo-tit")?.textContent || "");
await p.evaluate(() => document.querySelector("#chat-in").blur()); await p.focus("#chat-in"); await p.waitForTimeout(300);
const ficouL1 = await p.evaluate(() => document.querySelector(".chat-vinculo:not([hidden]) .chat-vinculo-tit")?.textContent || "");
ok("«Voltar à anterior» volta à questão de antes e o foco não troca de novo", voltouL1 && !/Questão antiga/.test(voltouL1) && ficouL1 === voltouL1, `${voltouL1} → ${ficouL1}`);
await p.evaluate(() => { document.getElementById("peca-l1")?.remove(); window.app.fecharChat(); });
ok("sem erro de página", !erros.length, erros.join(" | "));
fs.writeFileSync(path.join(OUT, "resultado.txt"), res.join("\n"));
console.log(`\n${res.filter((l) => l.startsWith("OK")).length} OK, ${res.filter((l) => l.startsWith("FALHA")).length} FALHA`);
await ctx.close();

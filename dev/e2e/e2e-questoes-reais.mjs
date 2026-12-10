// Ponta a ponta: QUESTÕES DE PROVA que estão no material não vão à IA como fonte (regra D5).
// node e2e-questoes-reais.mjs <saida>. IA simulada, apostila sintética, nenhuma chave real.
//  - em todos os caminhos de geração (questões, C/E e flashcards), o corpo do pedido não leva
//    enunciado, alternativa, gabarito nem comentário, mesmo quando a parte começa no meio do comentário;
//  - a janela aparece ANTES do primeiro pedido, diz o limite e oferece outra fonte;
//  - trecho escolhido na parte duvidosa: pergunta; material só com questões: não chama a IA;
//  - extrair questões, resumo e mapa continuam com o material inteiro.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

const A = "A pretensão de reparação civil prescreve em três anos";
const B = "O dano moral dispensa prova do prejuízo na inscrição indevida em cadastro de inadimplentes";
const ENCHE = "A responsabilidade civil reúne conduta, dano e nexo causal, e a lei distribui o ônus da prova conforme o caso concreto.";
const COMENT = "SEGREDOCOMENTARIO o credor que remite a dívida responde aos demais pela parte que lhes caiba no total recebido.";
const PAGS = [
  `11.1 Prescrição\n${A}. ${ENCHE}\nQuestão 4000800001 2025 XYZ - Questões Avulsas\nSEGREDOENUNCIADO João deve a Pedro e a Maria.\nA) SEGREDOALTERNATIVA um\nB) SEGREDOALTERNATIVA dois\nC) SEGREDOALTERNATIVA três`,
  `Gabarito: B) SEGREDOGABARITO\nComentário do professor:\n${COMENT}`,
  `${COMENT} Continua sem marca nenhuma nesta página, SEGREDOCOMENTARIO final.`,
  `11.2 Dano moral\n${B}. ${ENCHE}`,
];
const SO_QUESTOES = "Questão 1\nSEGREDOENUNCIADO único.\nA) SEGREDOALTERNATIVA\nB) SEGREDOALTERNATIVA\nGabarito: A";
const alts = (certa) => [{ texto: certa, certa: true }, { texto: "Distrator um", certa: false }, { texto: "Distrator dois", certa: false }, { texto: "Distrator três", certa: false }];
const qA = { trecho: A, enunciado: "Qual é o prazo da pretensão de reparação civil?", alternativas: alts("Prescreve em três anos"), justificativa: "A reparação civil prescreve em três anos." };
const qB = { trecho: B, enunciado: "A inscrição indevida exige prova do prejuízo?", alternativas: alts("Não, o dano moral dispensa prova do prejuízo"), justificativa: "O dano moral dispensa prova do prejuízo." };
const ceA = { trecho: A, afirmacao: "A pretensão de reparação civil prescreve em cinco anos.", gabarito: "errado", justificativa: "Prescreve em três anos." };
const ceB = { trecho: B, afirmacao: "Na inscrição indevida em cadastro de inadimplentes, o dano moral dispensa prova do prejuízo.", gabarito: "certo", justificativa: "O dano moral dispensa prova do prejuízo." };

const ctx = await abrirPerfil("qr-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
const corpos = [];
await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (!u.startsWith("https://generativelanguage.googleapis.com/")) return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  const corpo = r.request().postData() || ""; corpos.push(corpo);
  const ce = /itens CERTO\/ERRADO/.test(corpo), mc = /elaborador de questões/.test(corpo);
  const o = ce ? { itens: [ceA, ceB] } : mc ? { questoes: [qA, qB] } : { cards: [{ frente: "Qual é o prazo da reparação civil?", verso: "Três anos", trecho: A }], questoes: [] };
  return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10 } }) });
});
const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
const ids = await p.evaluate(([pags, soQ]) => {
  const s = window.app.store, st = s.get(), id = (x) => (x && x.id) || x;
  s.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "", iaModelo: "" });
  const [t1, t2, t3] = ["Tópico sintético um", "Tópico sintético dois", "Tópico sintético três"].map((nome) => id(s.addTopico(st.disciplinas[0].id, nome)));
  const html = pags.join("\n").split("\n").map((l) => `<p>${l}</p>`).join("");
  const d = id(s.addDocumento({ titulo: "Apostila sintética", texto: pags.join("\n\n"), topicoId: t1 }));
  const doc = s.get().documentos.find((x) => x.id === d);
  doc.paginas = pags.map((texto, i) => ({ n: i + 1, texto }));
  doc.estrutura = { blocos: [{ numero: "1", titulo: "Parte um", pIni: 1, pFim: 2, topicoId: t1 }, { numero: "2", titulo: "Parte dois", pIni: 3, pFim: 4, topicoId: t1 }, { numero: "3", titulo: "Só comentário", pIni: 3, pFim: 3, topicoId: t1 }] };
  const q = (extra) => s.addQuestao({ enunciado: "SEGREDOENUNCIADO do caderno", alternativas: ["SEGREDOGABARITO", "x", "y", "z"], gabarito: 0, topicoId: t3, selo: "manual", ...extra });
  const real = q({}); s.get().tentativas.push({ id: "tent-sint", questaoId: id(real), topicoId: t3, acertou: false, data: new Date().toISOString() });
  s.addErroManual({ topicoId: t3, descricao: "SEGREDOENUNCIADO manual", correto: "SEGREDOGABARITO" });
  return { d, t1, t2, t3, soQ: id(s.addDocumento({ titulo: "Só questões", texto: soQ, topicoId: t2 })), r: id(s.addResumo({ titulo: "Resumo sintético", conteudoHTML: html, topicoId: t1 })), real: id(real) };
}, [PAGS, SO_QUESTOES]);

const disparar = (expr) => p.evaluate(([e, ids]) => {
  window.__q = null; const s = window.app.store;
  Promise.resolve().then(() => new Function("s", "ids", "return (async () => " + e + ")()")(s, ids))
    .then((r) => { window.__q = { n: Array.isArray(r) ? r.length : -1 }; }, async (err) => { window.__q = { erro: (err && err.code) || String(err), msg: (await import("/src/util.js")).humanizarErroIA(err) }; });
}, [expr, ids]);
const esperar = async () => { await p.waitForFunction(() => window.__q || document.querySelector(".fc-decisao"), null, { timeout: 15000 }).catch(() => {}); return p.evaluate(() => { const j = document.querySelector(".fc-decisao"); return { q: window.__q, txt: j ? j.innerText.replace(/\s+/g, " ") : "", botoes: j ? [...j.querySelectorAll("[data-v]")].map((b) => b.getAttribute("data-v")).join() : "" }; }); };
const escolher = async (v) => { await p.click(`.fc-decisao [data-v="${v}"]`); await p.waitForTimeout(150); };
// Segue até o fim: na janela de quantidade, cria o que houver (ou cancela).
const terminar = async () => { for (let k = 0; k < 4; k++) { const e = await esperar(); if (e.q) return e.q; await escolher(/criar/.test(e.botoes) ? "criar" : "cancelar"); } return (await esperar()).q; };
const SEGREDO = /SEGREDO[A-Z]+/;
const multi = (fn, fonte) => `(async () => { const f = await import('/src/fontes-multi.js'); const e = await f.montarEscopoMulti(s, [${fonte}]); return s.${fn}(e, 2); })()`;
const ANEXO = `(async () => { const f = await import('/src/fontes-multi.js'); const pg = s.get().documentos.find((x) => x.id === ids.d).paginas; const arquivos = { z: { nome: 'anexo.pdf', texto: '', secoes: [{ rotulo: 'anexo.pdf', unidade: 'paginas', itens: pg.map((x) => ({ ref: x.n, texto: x.texto })) }] } }; return s.gerarQuestoesDeEscopo(await f.montarEscopoMulti(s, ['arq:z'], { arquivos }), 2); })()`;
const CAMINHOS = [
  ["material", "s.gerarQuestoesDeDoc(ids.d, 2)"], ["material C/E", "s.gerarQuestoesCEDeDoc(ids.d, 2)"], ["material, flashcards", "s.gerarFlashcardsDeDoc(ids.d, 2)"],
  ["parte que começa no meio do comentário", "s.gerarQuestoesDeEscopo(s.resolverEscopo({ docId: ids.d, bi: 1 }), 2)"],
  ["várias partes do índice", "s.gerarQuestoesDeEscopo(s.resolverEscopo({ docId: ids.d, bis: [0, 1, 2] }), 2)"],
  ["várias partes, C/E", "s.gerarQuestoesCEDeEscopo(s.resolverEscopo({ docId: ids.d, bis: [0, 1, 2] }), 2)"],
  ["várias partes, flashcards", "s.gerarFlashcardsDeEscopo(s.resolverEscopo({ docId: ids.d, bis: [0, 1, 2] }), 2)"],
  ["tópico somado", "s.gerarQuestoesDeEscopo(s.resolverEscopo({ topicoIds: [ids.t1] }), 2)"],
  ["tópico somado, C/E", "s.gerarQuestoesCEDeEscopo(s.resolverEscopo({ topicoIds: [ids.t1] }), 2)"],
  ["tópico somado, flashcards", "s.gerarFlashcardsDeEscopo(s.resolverEscopo({ topicoIds: [ids.t1] }), 2)"],
  ["várias fontes", multi("gerarQuestoesDeEscopo", "'doc:' + ids.d, 'res:' + ids.r")], ["várias fontes, C/E", multi("gerarQuestoesCEDeEscopo", "'doc:' + ids.d")],
  ["várias fontes, flashcards", multi("gerarFlashcardsDeEscopo", "'res:' + ids.r")], ["arquivo anexado", ANEXO],
  ["resumo", "s.gerarQuestoesDeResumo(ids.r, 2)"], ["resumo C/E", "s.gerarQuestoesCEDeResumo(ids.r, 2)"], ["resumo, flashcards", "s.gerarFlashcardsDeResumo(ids.r, 2)"],
  ["revisão do tópico", "s.gerarQuestoesDeTopico(ids.t1, s.palavrasParaReler(ids.t1, { soTeoria: true }).texto, 2)"],
  ["outros tópicos somados", "s.gerarQuestoesDeTopicos(ids.t3, 'Texto digitado. ' + s.get().documentos.find((x) => x.id === ids.d).paginas[3].texto, [ids.t1], 2)"],
];
let capturou = false;
for (const [nome, expr] of CAMINHOS) {
  const c0 = corpos.length;
  await disparar(expr);
  const j = await esperar();
  const avisou = /Há questões de prova nesta fonte/.test(j.txt);
  // «Outros tópicos»: a primeira parte não tem questões e pode sair antes do aviso da segunda.
  ok(`${nome}: avisa antes de enviar e diz o limite`, avisou && /Nada foi enviado à IA ainda/.test(j.txt) && /sem essas marcas pode passar/.test(j.txt) && !/99%/.test(j.txt) && j.botoes === "criar,outra,cancelar" && (corpos.length === c0 || nome === "outros tópicos somados"), j.txt.slice(0, 160) + JSON.stringify(j.q));
  if (!capturou) {
    capturou = true;
    for (const [w, h] of [[1366, 860], [390, 844]]) for (const tema of ["claro", "escuro"]) { await p.setViewportSize({ width: w, height: h }); await p.evaluate((t) => window.app.store.setConfig({ tema: t }), tema); await p.waitForTimeout(350); await p.screenshot({ path: `${OUT}/fonte-com-questoes-${w}-${tema}.png` }); }
    await p.setViewportSize({ width: 1366, height: 860 });
  }
  await terminar();
  const novos = corpos.slice(c0);
  ok(`${nome}: nenhum pedido leva questão de prova, e a teoria vai`, novos.length > 0 && !novos.some((c) => SEGREDO.test(c) || /Gabarito: B|Questão 4000|/.test(c)) && novos.some((c) => c.includes(A) || c.includes(B)), `${novos.length} pedido(s) ${(novos.join(" ").match(/.{30}SEGREDO.{20}/) || [""])[0]}`);
}
// Cancelar e «Escolher outra fonte» não enviam nada.
for (const v of ["cancelar", "outra"]) {
  const c0 = corpos.length; await disparar("s.gerarQuestoesDeDoc(ids.d, 2)"); await esperar(); await escolher(v); await p.waitForTimeout(700);
  ok(`«${v}»: nada é enviado`, corpos.length === c0 && (await p.evaluate(() => window.__q.erro)) === "FC_NADA_GRAVADO");
  if (v === "outra") { ok("«Escolher outra fonte» abre a geração sem a fonte recusada", await p.evaluate((d) => { const l = [...document.querySelectorAll('input[data-se="fonte"]')]; return l.length > 0 && !l.some((c) => c.checked); }, ids.d)); await p.keyboard.press("Escape"); await p.waitForTimeout(300); await p.keyboard.press("Escape"); }
}
// Registro do lote.
{
  const n0 = await p.evaluate(() => window.app.store.get().questoes.length);
  await disparar("s.gerarQuestoesDeDoc(ids.d, 2)"); await terminar();
  const g = await p.evaluate((n) => (window.app.store.get().questoes[n] || {}).geracao, n0);
  ok("o registro do lote diz que houve retirada e o que não foi verificado", !!g && g.lote.questoesRetiradas === true && g.lote.checagem.citacaoSustentaGabarito === "não verificado" && g.checagem.merito === "não verificado", JSON.stringify(g));
}
// Trecho no miolo do comentário, sem marca: pergunta antes; teoria segue direto.
const trecho = (t) => `{ texto: ${JSON.stringify(t)}, contexto: 'x', fonteId: ids.d, tipo: 'material', n: 1 }`;
const MIOLO = COMENT.replace("SEGREDOCOMENTARIO ", "");
const sel = (t, fn) => `s.${fn}({ texto: ${JSON.stringify(t)}, topicoId: ids.t1, contexto: 'x', fonte: { tipo: 'documento', id: ids.d, titulo: 'x' }, docIds: [ids.d], bloco: null, modo: 'trecho' }, 1)`;
for (const [nome, expr] of [["busca, questões", `s.gerarQuestoesDeTrecho(${trecho(MIOLO)})`], ["busca, flashcards", `s.gerarFlashcardsDeTrecho(${trecho(MIOLO)})`], ["seleção no leitor", sel(MIOLO, "gerarQuestoesDeEscopo")], ["revisão do tópico", `s.gerarQuestoesDeTopico(ids.t1, ${JSON.stringify(MIOLO)}, 1)`]]) {
  const c0 = corpos.length; await disparar(expr); const j = await esperar();
  ok(`trecho duvidoso (${nome}): pergunta antes de enviar`, /Este trecho pode ser de uma questão de prova/.test(j.txt) && corpos.length === c0, j.txt.slice(0, 120) + JSON.stringify(j.q));
  if (nome === "busca, questões") await p.waitForTimeout(500), await p.screenshot({ path: `${OUT}/trecho-duvidoso.png` });
  if (j.txt) await escolher("cancelar");
  ok(`trecho duvidoso (${nome}): cancelar não envia`, corpos.length === c0);
}
{ const c0 = corpos.length; await disparar(`s.gerarQuestoesDeTrecho(${trecho(A + ". " + ENCHE)})`); const j = await esperar(); ok("trecho de teoria: segue sem pergunta sobre a fonte", !/questões? de prova/.test(j.txt) && corpos.length > c0, j.txt); await terminar(); }
// Só questões, ou caderno de erros com questão de prova: não chama a IA e diz o que fazer.
for (const [nome, expr] of [["material só com questões", "s.gerarQuestoesDeDoc(ids.soQ, 2)"], ["flashcards de material só com questões", "s.gerarFlashcardsDeDoc(ids.soQ, 2)"], ["várias fontes só com questões", multi("gerarQuestoesDeEscopo", "'doc:' + ids.soQ")], ["caderno de erros", multi("gerarQuestoesDeEscopo", "'err:' + ids.t3")]]) {
  const c0 = corpos.length; await disparar(expr); const j = await esperar();
  ok(`${nome}: não chama a IA e sugere outra saída`, corpos.length === c0 && j.q && /não sobrou teoria suficiente/.test(j.q.msg) && /Extrair/.test(j.q.msg), JSON.stringify(j));
}
// Extrair questões precisa do material inteiro: continua como era.
{ const c0 = corpos.length; await disparar("s.extrairQuestoesDeDoc(ids.d)"); await esperar(); ok("extrair questões continua lendo as questões do material", corpos.slice(c0).some((c) => /SEGREDOENUNCIADO/.test(c))); }
ok("sem erro de JavaScript", !erros.length, erros.join(" | "));
await ctx.close();
const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - f} OK, ${f} FALHA`); process.exit(f ? 1 : 0);

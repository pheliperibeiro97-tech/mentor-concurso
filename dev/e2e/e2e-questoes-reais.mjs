// Ponta a ponta: QUESTÕES DE PROVA que estão no material não vão à IA como fonte (regra D5).
// node e2e-questoes-reais.mjs <saida>. IA simulada, apostila sintética, nenhuma chave real.
//  - em todos os caminhos de geração (questões, C/E e flashcards), o corpo do pedido não leva
//    enunciado, alternativa, gabarito nem comentário, mesmo quando a parte começa no meio do comentário;
//  - a janela aparece ANTES do primeiro pedido, diz que o filtro pode falhar, e a prévia recolhida traz
//    TODOS os textos do lote: o que sai é exatamente o que foi mostrado;
//  - pouco texto restante ou trecho duvidoso: «Gerar» não é o principal e só libera com a prévia aberta;
//  - cancelar, Esc, clicar fora e «Escolher outra fonte» não enviam nada;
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
const esperar = async () => { await p.waitForFunction(() => window.__q || document.querySelector(".fc-decisao"), null, { timeout: 15000 }).catch(() => {}); return p.evaluate(() => { const j = document.querySelector(".fc-decisao"); return { q: window.__q, txt: j ? j.innerText.replace(/\s+/g, " ") : "", botoes: j ? [...j.querySelectorAll("[data-v]")].map((b) => b.getAttribute("data-v")).join() : "", principal: j ? [...j.querySelectorAll(".btn-primary")].map((b) => b.getAttribute("data-v")).join() : "", travado: !!(j && j.querySelector('[data-v="criar"]:disabled')), aberta: !!(j && j.querySelector(".fc-previa[open]")), previa: j ? [...j.querySelectorAll(".fc-previa-texto")].map((x) => x.textContent) : [], medida: j && j.querySelector(".fc-previa-medida") ? j.querySelector(".fc-previa-medida").innerText.replace(/\s+/g, " ") : "" }; }); };
const abrirPrevia = async () => { await p.click(".fc-previa > summary"); await p.waitForTimeout(200); };
const conteudo = (c) => { const t = JSON.parse(c).contents.map((x) => x.parts.map((y) => y.text).join("")).join(""); return (t.match(/CONTEÚDO:\n"""\n([\s\S]*?)\n"""/) || ["", "(sem conteúdo)"])[1]; };
const fotos = async (nome) => { for (const [w, h] of [[1366, 860], [390, 844], [360, 640]]) for (const tema of ["claro", "escuro"]) { await p.setViewportSize({ width: w, height: h }); await p.evaluate((t) => window.app.store.setConfig({ tema: t }), tema); await p.waitForTimeout(350); await p.screenshot({ path: `${OUT}/${nome}-${w}-${tema}.png` }); } await p.setViewportSize({ width: 1366, height: 860 }); };
const escolher = async (v) => { await p.click(`.fc-decisao [data-v="${v}"]`); await p.waitForTimeout(150); };
// Segue até o fim: na janela de quantidade, cria o que houver (ou cancela).
const terminar = async () => { for (let k = 0; k < 4; k++) { const e = await esperar(); if (e.q) return e.q; if (e.travado) await abrirPrevia(); await escolher(/criar/.test(e.botoes) ? "criar" : "cancelar"); } return (await esperar()).q; };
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
  ok(`${nome}: avisa antes de enviar e diz o limite`, avisou && /Nada foi enviado à IA ainda/.test(j.txt) && /pode ter deixado passar/.test(j.txt) && j.botoes === "criar,outra,cancelar" && corpos.length === c0, j.txt.slice(0, 160) + JSON.stringify(j.q));
  const pct = (j.medida.match(/\d+/g) || []).map(Number);
  ok(`${nome}: prévia recolhida, com a proporção retirada e restante`, !j.aberta && j.previa.length > 0 && pct.length === 2 && pct[0] + pct[1] === 100 && pct[0] > 5 && pct[1] > 5, j.medida + " " + j.previa.length);
  if (!capturou) {
    capturou = true;
    ok("restante razoável: «Gerar» é o principal e está livre; o foco começa na prévia", j.principal === "criar" && !j.travado && (await p.evaluate(() => document.activeElement.tagName)) === "SUMMARY", JSON.stringify([j.principal, j.travado]));
    await fotos("previa-recolhida"); await abrirPrevia(); await fotos("previa-aberta");
    ok("abrir a prévia não envia nada", corpos.length === c0 && (await esperar()).aberta);
  }
  await terminar();
  const novos = corpos.slice(c0);
  ok(`${nome}: só sai o texto que a prévia mostrou, inteiro`, novos.length > 0 && novos.every((c) => j.previa.includes(conteudo(c))) && j.previa.every((x) => novos.some((c) => conteudo(c) === x)), JSON.stringify([j.previa.length, novos.map((c) => conteudo(c).slice(0, 60))]));
  ok(`${nome}: nenhum pedido leva questão de prova, e a teoria vai`, novos.length > 0 && !novos.some((c) => SEGREDO.test(c) || /Gabarito: B|Questão 4000|/.test(c)) && novos.some((c) => c.includes(A) || c.includes(B)), `${novos.length} pedido(s) ${(novos.join(" ").match(/.{30}SEGREDO.{20}/) || [""])[0]}`);
}
// Cancelar e «Escolher outra fonte» não enviam nada.
for (const v of ["cancelar", "esc", "fora", "outra"]) for (const gerador of v === "outra" ? ["gerarQuestoesDeDoc"] : ["gerarQuestoesDeDoc", "gerarFlashcardsDeDoc"]) {
  const c0 = corpos.length; await disparar(`s.${gerador}(ids.d, 2)`); await esperar(); await abrirPrevia();
  if (v === "esc") await p.keyboard.press("Escape"); else if (v === "fora") await p.mouse.click(5, 5); else await escolher(v); await p.waitForTimeout(700);
  ok(`«${v}» com a prévia aberta (${gerador}): nada é enviado`, corpos.length === c0 && (await p.evaluate(() => window.__q.erro)) === "FC_NADA_GRAVADO");
  if (v === "outra") { ok("«Escolher outra fonte» abre a geração sem a fonte recusada", await p.evaluate((d) => { const l = [...document.querySelectorAll('input[data-se="fonte"]')]; return l.length > 0 && !l.some((c) => c.checked); }, ids.d)); await p.keyboard.press("Escape"); await p.waitForTimeout(300); await p.keyboard.press("Escape"); }
}
// Sobrou pouco: «Gerar» não é o principal e fica travado até a pessoa abrir o texto.
{
  const pouco = await p.evaluate(([a, e]) => { const s = window.app.store; const x = s.addDocumento({ titulo: "Quase só questões", texto: `11.1 Tema\n${a}. ${e} ${e}\nQuestão 3\n${"SEGREDOENUNCIADO longo do caso concreto. ".repeat(80)}`, topicoId: null }); return (x && x.id) || x; }, [A, ENCHE]);
  const c0 = corpos.length; await disparar(`s.gerarQuestoesDeDoc('${pouco}', 2)`); let j = await esperar();
  ok("sobrou pouco: diz quanto, e o principal é escolher outra fonte", /sobrou só \d+% do texto/.test(j.txt) && j.principal === "outra" && j.travado && !j.aberta, JSON.stringify(j).slice(0, 400));
  await p.locator('.fc-decisao [data-v="criar"]').click({ force: true, timeout: 1500 }).catch(() => {}); await p.waitForTimeout(200);
  ok("sobrou pouco: «Gerar» travado não envia", corpos.length === c0 && (await p.locator(".fc-decisao").count()) === 1);
  await fotos("pouco-texto-recolhida");
  await p.focus(".fc-previa > summary"); await p.keyboard.press("Enter"); await p.waitForTimeout(250); j = await esperar();
  ok("sobrou pouco: abrir o texto (pelo teclado) libera «Gerar», sem enviar e sem torná-lo principal", j.aberta && !j.travado && j.principal === "outra" && corpos.length === c0);
  await fotos("pouco-texto-aberta");
  await escolher("criar"); await terminar();
  ok("sobrou pouco: confirmado, envia só o texto mostrado", corpos.length > c0 && corpos.slice(c0).every((c) => conteudo(c) === j.previa[0] && !SEGREDO.test(c)));
}
// Texto maior que o limite: a prévia diz quanto vai e mostra só isso.
{
  const longo = await p.evaluate(([a, e]) => { const s = window.app.store; const x = s.addDocumento({ titulo: "Longo", texto: `11.1 Tema\n${a}. ${(e + "\n").repeat(90)}Questão 3\nSEGREDOENUNCIADO`, topicoId: null }); return (x && x.id) || x; }, [A, ENCHE]);
  const c0 = corpos.length; await disparar(`s.gerarQuestoesDeDoc('${longo}', 2)`); const j = await esperar(); await abrirPrevia();
  ok("texto longo: diz que vão só os primeiros 6.000 caracteres", /Vão só os primeiros 6\.000 de/.test((await esperar()).txt) && j.previa[0].length < 6020 && corpos.length === c0);
  await terminar(); ok("texto longo: sai o que a prévia mostrou", corpos.slice(c0).every((c) => conteudo(c) === j.previa[0]));
}
// Laço da Lei Seca, que engole erros: cancelar vale para todos os artigos, e a janela é uma só.
{
  const c0 = corpos.length;
  await p.evaluate(([a, b]) => { const s = window.app.store; window.__inds = [a, b].map((x, i) => { const r = s.addIndicacao({ tipo: "lei", referencia: `Art. ${i + 1} (sintético)`, texto: `11.1 Tema\n${x}. ${x}. ${x}.\nQuestão 3\nSEGREDOENUNCIADO`, topicoId: null }); return (r && r.id) || r; }); }, [A + " " + ENCHE, B + " " + ENCHE]);
  await disparar("s.gerarFlashcardsDecidindo({ pedidos: 2, origem: {} }, async () => { for (const i of window.__inds) { try { await s.gerarFlashcardsIADeIndicacao(i, 1); } catch (e) {} } return []; })");
  const j = await esperar(); ok("vários artigos: uma janela, com os dois textos", j.previa.length === 2 && j.previa.some((x) => x.includes(A)) && j.previa.some((x) => x.includes(B)), String(j.previa.length));
  await escolher("cancelar"); await p.waitForTimeout(500);
  ok("vários artigos: cancelar não envia nenhum", corpos.length === c0 && !(await p.locator(".fc-decisao").count()) && (await p.evaluate(() => window.__q.erro)) === "FC_NADA_GRAVADO");
}
// Fonte sem marcas: nenhuma janela abriria; o limite é dito antes, onde se escolhe a quantidade.
{
  await p.evaluate(async () => { (await import("/src/ui.js")).pedirNumero("Quantas questões a IA deve gerar?", { nivel: true, formato: true }); }); await p.waitForTimeout(5000); // sem o aviso «Nada foi criado» na captura
  ok("janela de quantidade avisa o limite do reconhecimento", /só reconhece questões de prova com marcas/.test(await p.locator(".modal .aviso-fonte").innerText())); await fotos("quantidade"); await p.click('.modal [data-c="cancel"]');
  await p.evaluate(async () => { (await import("/src/screens/seletor-escopo.js")).abrirSeletorEscopo(window.app, { tipo: "questoes", varias: true }); }); await p.waitForTimeout(700);
  for (const [w, h] of [[390, 844], [360, 640], [1366, 860]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(300); ok(`janela de geração: o aviso está à vista, sem rolar (${w}×${h})`, await p.evaluate(() => { const r = document.querySelector(".aviso-fonte--topo").getBoundingClientRect(); return r.height > 0 && r.top >= 0 && document.querySelector(".aviso-fonte--topo").contains(document.elementFromPoint(r.left + 5, r.bottom - 4)); })); }
  ok("janela de geração avisa o limite do reconhecimento", /só reconhece questões de prova com marcas/.test(await p.locator(".aviso-fonte").first().innerText())); await fotos("geracao"); await p.keyboard.press("Escape"); await p.waitForTimeout(300);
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
  ok(`trecho duvidoso (${nome}): pergunta antes de enviar`, /Este trecho pode ser de uma questão de prova/.test(j.txt) && j.principal === "outra" && j.travado && j.previa.length === 1 && corpos.length === c0, j.txt.slice(0, 120) + JSON.stringify(j.q));
  if (nome === "busca, questões") await fotos("trecho-duvidoso");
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

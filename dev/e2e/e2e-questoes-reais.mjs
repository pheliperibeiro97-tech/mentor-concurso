// Ponta a ponta: QUESTÕES DE PROVA que estão no material não vão à IA como fonte (regra D5).
// node e2e-questoes-reais.mjs <saida>. IA simulada, apostila sintética, nenhuma chave real.
//  - em todos os caminhos de geração (questões, C/E e flashcards), o corpo do pedido não leva
//    enunciado, alternativa, gabarito nem comentário, mesmo quando a parte começa no meio do comentário;
//  - uma janela curta vem ANTES do primeiro pedido: gerar com o restante, outra fonte ou cancelar;
//  - trecho escolhido na parte retirada: recusado, sem chamar a IA; material só com questões: idem;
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
const qA = { regras: [A, B], trecho: A, enunciado: "Qual é o prazo da pretensão de reparação civil?", alternativas: alts("Prescreve em três anos"), justificativa: "A reparação civil prescreve em três anos." };
const qB = { regras: [B, A], trecho: B, enunciado: "A inscrição indevida exige prova do prejuízo?", alternativas: alts("Não, o dano moral dispensa prova do prejuízo"), justificativa: "O dano moral dispensa prova do prejuízo." };
const ceA = { trecho: A, afirmacao: "A pretensão de reparação civil prescreve em cinco anos.", gabarito: "errado", justificativa: "Prescreve em três anos." };
const ceB = { trecho: B, afirmacao: "Na inscrição indevida em cadastro de inadimplentes, o dano moral dispensa prova do prejuízo.", gabarito: "certo", justificativa: "O dano moral dispensa prova do prejuízo." };

const ctx = await abrirPerfil("qr-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
const corpos = [];
await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (!u.startsWith("https://generativelanguage.googleapis.com/")) return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  const corpo = r.request().postData() || ""; corpos.push(corpo);
  const ce = /itens CERTO\/ERRADO/.test(corpo), mc = /elaborador de questões|elabora questões de múltipla escolha/.test(corpo);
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

// A IA simulada devolve sempre as mesmas questões, e o app recusa as que já existem: cada cenário começa
// com as anteriores irreconhecíveis (sem mudar a contagem).
const ESQUECER = `for (const q of window.app.store.get().questoes) if (q.geracao && !q.cenario) { q.cenario = 1; q.trecho = ""; q.enunciado = "Cenário anterior " + q.id; if (q.formato !== "ce") q.alternativas = q.alternativas.map((_, i) => "Opção " + i + " de " + q.id); }`;
const disparar = async (expr) => { await p.evaluate(ESQUECER); return p.evaluate(([e, ids]) => {
  window.__q = null; const s = window.app.store;
  Promise.resolve().then(() => new Function("s", "ids", "return (async () => " + e + ")()")(s, ids))
    .then((r) => { window.__q = { n: Array.isArray(r) ? r.length : -1 }; }, async (err) => { window.__q = { erro: (err && err.code) || String(err), msg: (await import("/src/util.js")).humanizarErroIA(err) }; });
}, [expr, ids]); };
const esperar = async () => { await p.waitForFunction(() => window.__q || document.querySelector(".fc-decisao"), null, { timeout: 15000 }).catch(() => {}); return p.evaluate(() => { const j = document.querySelector(".fc-decisao"); return { q: window.__q, txt: j ? j.innerText.replace(/\s+/g, " ") : "", botoes: j ? [...j.querySelectorAll("[data-v]")].map((b) => b.getAttribute("data-v")).join() : "" }; }); };
const fotos = async (nome) => { for (const [w, h] of [[1366, 860], [390, 844], [360, 640]]) for (const tema of ["claro", "escuro"]) { await p.setViewportSize({ width: w, height: h }); await p.evaluate((t) => window.app.store.setConfig({ tema: t }), tema); await p.waitForTimeout(350); await p.screenshot({ path: `${OUT}/${nome}-${w}-${tema}.png` }); } await p.setViewportSize({ width: 1366, height: 860 }); };
const escolher = async (v) => { await p.click(`.fc-decisao [data-v="${v}"]`); await p.waitForTimeout(150); };
// Segue até o fim: na janela de quantidade, cria o que houver (ou cancela).
const terminar = async () => { for (let k = 0; k < 4; k++) { const e = await esperar(); if (e.q) return e.q; await escolher(/criar/.test(e.botoes) ? "criar" : "cancelar"); } return (await esperar()).q; };
const SEGREDO = /SEGREDO[A-Z]+/;
const multi = (fn, fonte, op = "{}") => `(async () => { const f = await import('/src/fontes-multi.js'); const e = await f.montarEscopoMulti(s, [${fonte}], ${op}); return s.${fn}(e, 2); })()`;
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
  // Onda 1: o aviso é lembrado por fonte e tipo; cada caminho começa sem a memória, para testar o aviso.
  await p.evaluate(() => localStorage.removeItem("mentor-retirada-aceita")); 
  await disparar(expr);
  const j = await esperar();
  ok(`${nome}: aviso curto antes do primeiro pedido`, /^Retirei questões de prova desta fonte Excluí as que reconheci\. Parte da teoria pode ter saído junto\. Gerar com o restante/.test(j.txt) && !/%/.test(j.txt) && j.botoes === "criar,outra,cancelar" && corpos.length === c0, j.txt.slice(0, 200) + JSON.stringify(j.q));
  if (!capturou) {
    capturou = true; await fotos("retirada");
    await p.setViewportSize({ width: 360, height: 640 }); await p.waitForTimeout(300);
    ok("360×640: os três botões cabem na tela, livres e com 44 px ou mais", await p.evaluate(() => [...document.querySelectorAll(".fc-decisao [data-v]")].every((b) => { const r = b.getBoundingClientRect(); return r.height >= 44 && r.top >= 0 && r.bottom <= innerHeight && b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); })));
    const ordem = []; for (let k = 0; k < 3; k++) { ordem.push(await p.evaluate(() => document.activeElement.getAttribute("data-v"))); await p.keyboard.press("Tab"); }
    ok("360×640: o teclado alcança os três, na ordem", ordem.join() === "criar,outra,cancelar", ordem.join());
    await p.setViewportSize({ width: 1366, height: 860 });
  }
  await terminar();
  const novos = corpos.slice(c0);
  ok(`${nome}: nenhum pedido leva questão de prova, e a teoria vai`, novos.length > 0 && !novos.some((c) => SEGREDO.test(c) || /Gabarito: B|Questão 4000|/.test(c)) && novos.some((c) => c.includes(A) || c.includes(B)), `${novos.length} pedido(s) ${(novos.join(" ").match(/.{30}SEGREDO.{20}/) || [""])[0]}`);
}
// Onda 1: aceito «Gerar com o restante», a mesma fonte não pergunta de novo (o aviso não se repete).
{
  await p.evaluate(() => localStorage.removeItem("mentor-retirada-aceita")); 
  await disparar("s.gerarQuestoesDeDoc(ids.d, 2)"); let j = await esperar(); await escolher("criar"); await terminar();
  await disparar("s.gerarQuestoesDeDoc(ids.d, 2)"); j = await esperar();
  ok("mesma fonte, 2ª vez: o aviso de retirada não se repete", !/^Retirei questões de prova/.test(j.txt || ""), (j.txt || "").slice(0, 120));
  if (!j.q) await terminar();
}
// Cancelar e «Escolher outra fonte» não enviam nada.
for (const v of ["cancelar", "esc", "fora", "outra"]) for (const gerador of v === "outra" ? ["gerarQuestoesDeDoc"] : ["gerarQuestoesDeDoc", "gerarFlashcardsDeDoc"]) {
  await p.evaluate(() => localStorage.removeItem("mentor-retirada-aceita")); const c0 = corpos.length; await disparar(`s.${gerador}(ids.d, 2)`); await esperar();
  if (v === "esc") await p.keyboard.press("Escape"); else if (v === "fora") await p.mouse.click(5, 5); else await escolher(v); await p.waitForTimeout(700);
  ok(`«${v}» (${gerador}): nada é enviado`, corpos.length === c0 && (await p.evaluate(() => window.__q.erro)) === "FC_NADA_GRAVADO");
  if (v === "outra") { ok("«Escolher outra fonte» abre a geração sem a fonte recusada", await p.evaluate((d) => { const l = [...document.querySelectorAll('input[data-se="fonte"]')]; return l.length > 0 && !l.some((c) => c.checked); }, ids.d)); await p.keyboard.press("Escape"); await p.waitForTimeout(300); await p.keyboard.press("Escape"); }
}
// Laço da Lei Seca, que engole erros: cancelar vale para todos os artigos, e a janela é uma só.
{
  const c0 = corpos.length;
  await p.evaluate(([a, b]) => { const s = window.app.store; window.__inds = [a, b].map((x, i) => { const r = s.addIndicacao({ tipo: "lei", referencia: `Art. ${i + 1} (sintético)`, texto: `11.1 Tema\n${x}. ${x}. ${x}.\nQuestão 3\nSEGREDOENUNCIADO`, topicoId: null }); return (r && r.id) || r; }); }, [A + " " + ENCHE, B + " " + ENCHE]);
  await disparar("s.gerarFlashcardsDecidindo({ pedidos: 2, origem: {} }, async () => { for (const i of window.__inds) { try { await s.gerarFlashcardsIADeIndicacao(i, 1); } catch (e) {} } return []; })");
  const j = await esperar(); ok("vários artigos: aviso antes do primeiro pedido", /Retirei questões/.test(j.txt) && corpos.length === c0);
  await escolher("cancelar"); await p.waitForTimeout(500);
  ok("vários artigos: cancelar não envia nenhum", corpos.length === c0 && !(await p.locator(".fc-decisao").count()) && (await p.evaluate(() => window.__q.erro)) === "FC_NADA_GRAVADO");
}
// Fonte sem nada retirado: nenhuma janela e nenhum aviso fixo nas telas de geração.
{
  await p.evaluate(async () => { (await import("/src/ui.js")).pedirNumero("Quantas questões a IA deve gerar?", { nivel: true, formato: true }); }); await p.waitForTimeout(300);
  ok("janela de quantidade sem aviso fixo", !/questões de prova/.test(await p.locator(".modal").innerText())); await p.click('.modal [data-c="cancel"]');
}
// Registro do lote.
{
  const n0 = await p.evaluate(() => window.app.store.get().questoes.length);
  await disparar("s.gerarQuestoesDeDoc(ids.d, 2)"); await terminar();
  const g = await p.evaluate((n) => (window.app.store.get().questoes[n] || {}).geracao, n0);
  ok("o registro do lote diz que houve retirada e o que não foi verificado", !!g && g.lote.questoesRetiradas === true && g.lote.checagem.citacaoSustentaGabarito === "não verificado" && g.checagem.merito === "não verificado", JSON.stringify(g));
}
// Trecho no miolo do comentário, sem marca: recusado, sem dizer que é questão; teoria segue direto.
const trecho = (t) => `{ texto: ${JSON.stringify(t)}, contexto: 'x', fonteId: ids.d, tipo: 'material', n: 1 }`;
const MIOLO = COMENT.replace("SEGREDOCOMENTARIO ", "");
const sel = (t, fn) => `s.${fn}({ texto: ${JSON.stringify(t)}, topicoId: ids.t1, contexto: 'x', fonte: { tipo: 'documento', id: ids.d, titulo: 'x' }, docIds: [ids.d], bloco: null, modo: 'trecho' }, 1)`;
for (const [nome, expr] of [["busca, questões", `s.gerarQuestoesDeTrecho(${trecho(MIOLO)})`], ["busca, flashcards", `s.gerarFlashcardsDeTrecho(${trecho(MIOLO)})`], ["seleção no leitor", sel(MIOLO, "gerarQuestoesDeEscopo")], ["revisão do tópico", `s.gerarQuestoesDeTopico(ids.t1, ${JSON.stringify(MIOLO)}, 1)`]]) {
  const c0 = corpos.length; await disparar(expr); const j = await esperar();
  ok(`trecho da parte retirada (${nome}): recusado, com o motivo e o que fazer`, corpos.length === c0 && !j.txt && j.q && /não consegui separar a teoria das questões com segurança/.test(j.q.msg) && /Selecione outro trecho ou use outra fonte/.test(j.q.msg) && !/(é|pode ser) (de )?uma questão/.test(j.q.msg), JSON.stringify(j));
}
// A recusa na tela: nota junto do trecho, sem faixa vermelha e sem cobrir nada.
const TELAS = [[1366, 860], [390, 844], [360, 640]];
const nota = () => p.evaluate(() => {
  const n = document.querySelector(".nota-recusa"); if (!n) return { n: 0 };
  const r = n.getBoundingClientRect(), meio = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { n: document.querySelectorAll(".nota-recusa").length, txt: n.innerText.replace(/\s+/g, " ").trim(), visivel: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && n.contains(meio), fixa: getComputedStyle(n).position, onde: !!n.closest(".sem-item, .est-trecho, .revtop-feedback"), alto: Math.round(r.height), erro: document.querySelectorAll(".toast-erro").length, gerando: [...document.querySelectorAll("#toasts .toast")].some((x) => /Gerando/.test(x.textContent)) };
});
const DIZ = /^Nada foi enviado à IA\. Este texto está numa parte do material em que não consegui separar a teoria das questões com segurança\. Selecione outro trecho ou use outra fonte\.$/;
const DIZ_REVISAO = new RegExp(DIZ.source.replace("Nada foi enviado à IA", "O pedido de geração não foi enviado à IA")); // a tela já mostra uma avaliação da IA
const certa = (x, diz = DIZ) => x.n === 1 && diz.test(x.txt) && x.visivel && x.fixa === "static" && x.onde && !x.erro && !x.gerando;
const fotosNota = async (onde, pedir, diz) => { // trocar o tema redesenha a tela: o pedido é refeito
  for (const [w, h] of TELAS) for (const tema of ["claro", "escuro"]) {
    await p.setViewportSize({ width: w, height: h }); await p.evaluate((x) => window.app.store.setConfig({ tema: x }), tema); await p.waitForTimeout(300); await pedir();
    const x = await nota(); ok(`recusa na ${onde}, ${w} ${tema}: nota no lugar, inteira e sem aviso de erro`, certa(x, diz), JSON.stringify(x));
    await p.screenshot({ path: `${OUT}/trecho-recusado-${onde}-${w}-${tema}.png` });
  }
  await p.setViewportSize({ width: 1366, height: 860 });
};
{ // Busca por significado, com o resultado simulado (sem IA).
  const c0 = corpos.length;
  await p.evaluate(([t, ids]) => { const s = window.app.store; document.querySelectorAll("#toasts .toast").forEach((x) => x.remove()); const st = s.statusIndice.bind(s); s.statusIndice = (...a) => ({ ...st(...a), temIndice: true }); s.buscaSemantica = async () => [{ trecho: t, titulo: "Apostila sintética", origem: "Apostila sintética, p. 3", fonteId: ids.d, tipo: "material", pagina: 3, score: 0.82 }, { trecho: "A pretensão de reparação civil prescreve em três anos.", titulo: "Apostila sintética", origem: "Apostila sintética, p. 1", fonteId: ids.d, tipo: "material", pagina: 1, score: 0.7 }]; window.app.navigate("documentos"); }, [MIOLO, ids]);
  await p.waitForTimeout(600);
  await p.evaluate(() => { document.querySelector(".buscas-card").open = true; document.querySelector("#busca").value = "remissão"; document.querySelector('[data-action="buscar-sem"]').click(); });
  await p.waitForSelector(".sem-item");
  const pedir = async (acao = "result-questoes") => {
    await p.evaluate(() => { document.querySelector(".buscas-card").open = true; });
    await p.click(`.sem-item >> nth=0 >> [data-action="${acao}"]`);
    await p.click(".modal-overlay [data-c=ok]"); await p.waitForSelector(".modal-overlay", { state: "detached" });
    await p.waitForFunction(() => { const n = document.querySelector(".nota-recusa"); return n && n.textContent && !document.querySelector(".toast-load"); }, null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(400);
  };
  for (const acao of ["result-flashcards", "result-questoes"]) { await pedir(acao); const x = await nota(); ok(`busca, ${acao}: a nota aparece no cartão do resultado, uma só`, certa(x) && corpos.length === c0, JSON.stringify(x)); }
  await fotosNota("busca", pedir);
}
{ // Trecho selecionado no leitor: a janela «Gerar» continua aberta, com a nota junto do trecho.
  const c0 = corpos.length;
  await p.evaluate(async ([t, ids]) => { const m = await import("/src/screens/seletor-escopo.js"); window.app.navigate("hoje"); m.abrirSeletorEscopo(window.app, { tipo: "questoes", escolherTipo: true, trecho: { texto: t, fonteId: ids.d, titulo: "Apostila sintética", pagina: 3, topicoId: ids.t1 } }); }, [MIOLO, ids]);
  const pedir = async () => { await p.click('[data-se="gerar"]'); await p.waitForSelector('[data-se="gerar"]:not([disabled])'); await p.waitForSelector(".est-trecho .nota-recusa", { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(400); };
  await p.waitForSelector('[data-se="gerar"]'); await pedir();
  const x = await nota(); ok("seleção: a janela continua aberta, com a nota junto do trecho", certa(x) && corpos.length === c0, JSON.stringify(x));
  await fotosNota("selecao", pedir);
  await p.click('[data-se="trecho-material"]'); await p.waitForTimeout(200);
  ok("seleção: ao trocar a fonte, a nota some", (await nota()).n === 0);
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
}
{ // Revisão do tópico, pela tela: o que a pessoa escreveu copia a parte retirada. A avaliação é simulada.
  await p.evaluate(([ids]) => { const s = window.app.store; document.querySelectorAll("#toasts .toast").forEach((x) => x.remove()); s.avaliarRecallTopico = async () => ({ texto: "Você lembrou o ponto principal. Faltou dizer o prazo.", selo: "amarelo" }); window.app.navigate("revtopico", { topicoId: ids.t1 }); }, [ids]);
  await p.click('[data-action="modo-escrever"]'); await p.fill("#revtop-braindump", MIOLO); await p.click('[data-action="avaliar-ia"]');
  await p.waitForSelector('[data-action="exp-questoes"]'); await p.waitForTimeout(1200);
  const c0 = corpos.length;
  const pedir = async (acao = "exp-questoes") => {
    await p.click(`[data-action="${acao}"]`); await p.click(".modal-overlay [data-c=ok]"); await p.waitForSelector(".modal-overlay", { state: "detached" });
    await p.waitForFunction(() => { const n = document.querySelector(".nota-recusa"); return n && n.textContent && !document.querySelector(".toast-load"); }, null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(400);
  };
  for (const acao of ["exp-flashcards", "exp-questoes"]) { await pedir(acao); const x = await nota(); ok(`revisão, ${acao}: a nota aparece junto dos botões, uma só, e fala só do pedido de geração`, certa(x, DIZ_REVISAO) && corpos.length === c0, JSON.stringify(x)); }
  await fotosNota("revisao", pedir, DIZ_REVISAO);
}
{ // Pedido feito de um menu que já fechou: aviso comum do app, sem o vermelho de erro.
  await p.evaluate(async (ids) => { const ui = await import("/src/ui.js"); await ui.comOcupado(async () => { const f = await import("/src/fontes-multi.js"); return f.montarEscopoMulti(window.app.store, ["doc:" + ids.soQ]); }, { msg: "Gerando…" }); }, ids); await p.waitForTimeout(300);
  ok("sem lugar próprio: aviso comum, não o de erro", await p.evaluate(() => /^Nada foi enviado à IA/.test((document.querySelector(".toast-info") || {}).textContent || "") && !document.querySelector(".toast-erro")));
}
{ const c0 = corpos.length; await disparar(`s.gerarQuestoesDeTrecho(${trecho(A + ". " + ENCHE)})`); const j = await esperar(); ok("trecho de teoria: segue sem pergunta sobre a fonte", !/questões? de prova/.test(j.txt) && corpos.length > c0, j.txt); await terminar(); }
// Só questões (Onda 4, princípio 5): em vez de parar, o sistema gera pelo TEMA (questões e flashcards), sem levar à
// IA nada das questões da prova. Mapa e resumo continuam avisando.
for (const [nome, expr] of [["flashcards de material só com questões", "s.gerarFlashcardsDeDoc(ids.soQ, 2)"], ["material só com questões", "s.gerarQuestoesDeDoc(ids.soQ, 2)"], ["várias fontes só com questões", multi("gerarQuestoesDeEscopo", "'doc:' + ids.soQ", "{ temaSeSemTeoria: true }")], ["caderno de erros", multi("gerarQuestoesDeEscopo", "'err:' + ids.t3", "{ temaSeSemTeoria: true }")]]) {
  await p.evaluate(ESQUECER); const c0 = corpos.length; await disparar(expr); const q = await terminar();
  const novos = corpos.slice(c0);
  ok(`${nome}: gera pelo tema (Onda 4), sem nada da prova no pedido`, novos.length > 0 && novos.some((c) => /Tema: Tópico sintético/.test(c)) && !novos.some((c) => SEGREDO.test(c)) && q && !q.erro, JSON.stringify({ q, n: novos.length, tema: novos.map((c) => (c.match(/Tema: [^\\]*/) || [""])[0]).filter(Boolean)[0] }));
}
// Extrair questões precisa do material inteiro: continua como era.
{ const c0 = corpos.length; await disparar("s.extrairQuestoesDeDoc(ids.d)"); await esperar(); ok("extrair questões continua lendo as questões do material", corpos.slice(c0).some((c) => /SEGREDOENUNCIADO/.test(c))); }
ok("sem erro de JavaScript", !erros.length, erros.join(" | "));
await ctx.close();
const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - f} OK, ${f} FALHA`); process.exit(f ? 1 : 0);

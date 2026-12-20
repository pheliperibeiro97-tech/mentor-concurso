// E2E Etapa 3 — item 22 do plano: o que chega à IA em cada caminho (matriz C1–C13).
// Provedor SIMULADO: as requisições ao Gemini são respondidas aqui, com respostas gravadas na Etapa 2
// (sintéticas) ou um texto curto; nenhuma chamada sai da máquina e nenhuma chave real é usada.
// Para cada caminho, lê o CORPO da requisição enviada (não a saída de formulasComoTex).
// Uso: node dev/e2e/e2e-caderno-3-ia.mjs   (E2E_APP=http://localhost:1421 SO_CASOS=C11,C12 para a main)
// Grava os corpos em $CORPOS (pasta do pacote de auditoria), um arquivo por chamada.
import fs from "node:fs";
import path from "node:path";
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";
import { MARCA_INI, MARCA_FIM, REGRA_COMPLEMENTO } from "../../src/complementos.js";
// Etapa 5 (§14, parecer da auditora): COMPLEMENTO=1 acrescenta um bloco de complemento da IA às páginas
// da fixture e confere, caso a caso, que todo pedido que leva o complemento o leva entre marcadores e com
// a regra. Sem a variável, o teste é o da Etapa 3, sem mudança.
const COMPL = process.env.COMPLEMENTO === "1";
const SO_NO_COMPL = "dobra automaticamente";
const BLOCO_COMPL = '<blockquote class="rt-complemento"><p><b>Contexto:</b> Segundo a teoria da capivara contratual, a multa compensatória dobra automaticamente quando o devedor reside em zona rural.</p></blockquote>';

const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const SO = (process.env.SO_CASOS || "").split(",").filter(Boolean);
const PKG = "C:/Users/User/MentorConcurso/RECONSTRUCAO/59_AUDITORIA_CADERNO_RESUMOS/";
const CORPOS = process.env.CORPOS || PKG + "etapa-3-matematica-katex/ia-simulada/corpos-branch";
fs.mkdirSync(CORPOS, { recursive: true });
for (const f of fs.readdirSync(CORPOS)) fs.unlinkSync(path.join(CORPOS, f));
const RESP = PKG + "etapa-2-caderno-ui/ia-real/respostas/";
const R = { fc: fs.readFileSync(RESP + "resposta-01.json", "utf8"), mc: fs.readFileSync(RESP + "resposta-02.json", "utf8"), conf: fs.readFileSync(RESP + "resposta-03.json", "utf8") };
const textoResp = (t) => JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text: t }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20, totalTokenCount: 120 } });
const GENERICA = textoResp("Boa recordação: você lembrou a fórmula de Bhaskara e os juros compostos. Faltou o sistema linear.");

let certos = 0, falhas = 0;
const resultados = [];
const ok = (nome, cond, det = "") => {
  resultados.push({ nome, ok: !!cond, det });
  if (cond) { certos++; console.log(`OK    ${nome}${det ? " · " + det : ""}`); } else { falhas++; console.log(`FALHA ${nome}${det ? " · " + det : ""}`); }
};

// ---- provedor simulado
let caso = "setup";
let fila = [];
const chamadas = [];
const externos = [];
const ctx = await abrirPerfil("e2e3-ia-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
await ctx.addInitScript(() => { window.__MAT_TESTE = true; });
await ctx.route("**/*", async (route) => {
  const req = route.request(), u = req.url();
  if (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) return route.continue();
  const host = new URL(u).hostname;
  if (host !== "generativelanguage.googleapis.com") { externos.push(host); return route.abort(); }
  if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "*" } });
  let corpo = null;
  try { corpo = JSON.parse(req.postData() || "null"); } catch (_) { corpo = req.postData(); }
  const n = chamadas.filter((c) => c.caso === caso).length + 1;
  const texto = corpo && typeof corpo === "object" ? JSON.stringify([corpo.systemInstruction, corpo.system_instruction, corpo.contents].map((x) => x || null), null, 0) : String(corpo);
  // o texto que a IA lê: as partes de texto do pedido, sem o escape do JSON
  const partes = [];
  const coletar = (x) => { if (!x) return; if (Array.isArray(x)) return x.forEach(coletar); if (typeof x === "object") { if (typeof x.text === "string") partes.push(x.text); Object.values(x).forEach((v) => typeof v === "object" && coletar(v)); } };
  coletar(corpo && corpo.systemInstruction); coletar(corpo && corpo.system_instruction); coletar(corpo && corpo.contents);
  const lido = partes.join("\n\n");
  chamadas.push({ caso, n, lido, bytes: texto.length });
  fs.writeFileSync(path.join(CORPOS, `${caso}-${n}.json`), JSON.stringify({ caso, n, caminho: new URL(u).pathname.replace(/key=[^&]+/, "key=[omitida]"), textoEnviado: lido }, null, 2));
  // Onda 2: a revisão da IA não consome a fila do caso; confirma tudo (o que se confere aqui é o LaTeX enviado).
  let lista = null;
  if (/professor revisor/.test(lido)) { try { lista = JSON.parse(lido.slice(lido.indexOf("A REVISAR (JSON):") + 17).trim()); } catch (_) { lista = []; } }
  const body = lista ? textoResp(JSON.stringify({ pareceres: lista.map((x) => ({ idx: x.idx, veredito: "ok", motivo: "confere (simulado)" })) })) : fila.length ? fila.shift() : GENERICA;
  // O chat de perguntas usa streamGenerateContent?alt=sse: a mesma resposta vai como um evento SSE.
  if (/:streamGenerateContent/.test(u)) return route.fulfill({ status: 200, headers: { "content-type": "text/event-stream", "access-control-allow-origin": "*" }, body: `data: ${body}\r\n\r\n` });
  return route.fulfill({ status: 200, headers: { "content-type": "application/json", "access-control-allow-origin": "*" }, body });
});
const p = ctx.pages()[0];
const errosPag = [];
p.on("pageerror", (e) => errosPag.push(String(e.message || e)));
await p.goto(APP + "/");
await p.waitForTimeout(2500);
await popular(p);
await p.evaluate(() => { window.app.store.setConfig({ iaProvider: "gemini", iaKey: "chave-ficticia-teste", iaModelo: "" }); });

// ---- fixture: a mesma da linha de base (§1), colada numa página vinculada a um tópico sintético,
// com um parágrafo de prosa sintética (o filtro de teoria exige texto corrido).
const LATEX = [
  "Bhaskara: $$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$",
  "Juros compostos: \\(M = C(1 + i)^t\\)",
  "Soma: \\[\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}\\]",
  "Integral: \\[\\int_0^1 x^2\\,dx = \\frac{1}{3}\\]",
  "Matriz: \\[A = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}\\]",
  "Sistema: \\[\\begin{cases} x + y = 5 \\\\ x - y = 1 \\end{cases}\\]",
  "Raiz cúbica: \\(\\sqrt[3]{27} = 3\\)",
  "Prosa com dinheiro: custa R$ 10,00 e R$ 20,00.",
].join("\n");
const PROSA = "A equação do segundo grau tem a forma geral com coeficientes reais, e o discriminante decide quantas raízes reais existem. Quando o discriminante é positivo, existem duas raízes distintas; quando é nulo, uma raiz dupla; quando é negativo, nenhuma raiz real. Nos juros compostos, o montante cresce de forma exponencial com o tempo, porque os juros de cada período passam a render juros nos períodos seguintes. A soma dos primeiros números naturais segue a fórmula de Gauss, e a integral definida mede a área sob a curva no intervalo considerado.";
const TITULO = "Fórmulas de matemática (sintético)";
const UNICO = "\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}";

const ids = await p.evaluate(({ TITULO }) => {
  const st = window.app.store;
  for (const r of [...st.get().resumos]) st.removerResumo(r.id);
  for (const c of [...(st.get().cadernos || [])]) if (!c.entrada) st.removerCaderno(c.id);
  const d = st.addDisciplina("Matemática (sintética)");
  const t1 = st.addTopico(d.id, "Álgebra e cálculo (sintético)");
  const t2 = st.addTopico(d.id, "Geometria plana (sintético)");
  const t3 = st.addTopico(d.id, "Estatística básica (sintético)");
  const c = st.addCaderno("Matemática (sintético)", null);
  const pag = st.addResumo({ titulo: TITULO, cadernoId: c.id, topicoId: t1.id, conteudoHTML: "<p>Anotações de fórmulas.</p>" });
  const geo = st.addResumo({ titulo: "Geometria (sintético)", cadernoId: c.id, topicoId: t2.id, conteudoHTML: "<p>O triângulo retângulo tem um ângulo reto, e o teorema de Pitágoras relaciona a hipotenusa com os catetos. A área do círculo depende do quadrado do raio, e o perímetro cresce linearmente com ele. Polígonos regulares têm lados e ângulos iguais, e a soma dos ângulos internos depende do número de lados do polígono considerado.</p>" });
  localStorage.setItem("mentor_caderno_abertos_v1", JSON.stringify([c.id]));
  localStorage.setItem("mentor_resumos_visao", "caderno");
  return { disc: d.id, t1: t1.id, t2: t2.id, t3: t3.id, c: c.id, pag: pag.id, geo: geo.id };
}, { TITULO });

const irCaderno = async () => {
  await p.evaluate(() => { window.app.navigate("hoje"); window.app.navigate("resumos"); });
  await p.waitForTimeout(250);
  if (!(await p.locator(".cad-app").count())) { await p.locator('[data-action="res-visao"][data-v="caderno"]').first().click(); await p.waitForTimeout(250); }
  await p.waitForSelector(".cad-app");
  for (let i = 0; i < 4; i++) { const f = p.locator('.cad-seta[aria-expanded="false"]'); if (!(await f.count())) break; await f.first().click(); await p.waitForTimeout(100); }
};
const abrirPagina = async (tit) => { await irCaderno(); await p.locator(".cad-no-pag", { hasText: tit }).first().click(); await p.waitForSelector("[data-cad-editor]"); await p.waitForTimeout(300); };
const colarTexto = (txt) => p.evaluate((txt) => {
  const ed = document.querySelector("[data-cad-editor]"); ed.focus();
  const s = getSelection(), rg = document.createRange(); rg.selectNodeContents(ed.lastElementChild); rg.collapse(false); s.removeAllRanges(); s.addRange(rg);
  const dt = new DataTransfer(); dt.setData("text/plain", txt);
  ed.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
}, txt);

await abrirPagina(TITULO);
await colarTexto(LATEX);
await p.waitForTimeout(400);
await p.evaluate((t) => { const ed = document.querySelector("[data-cad-editor]"); ed.focus(); const s = getSelection(), rg = document.createRange(); rg.selectNodeContents(ed); rg.collapse(false); s.removeAllRanges(); s.addRange(rg); document.execCommand("insertParagraph"); document.execCommand("insertText", false, t); }, PROSA);
await p.waitForTimeout(400);
await p.evaluate(() => document.querySelector("[data-cad-editor]").blur());
await p.waitForTimeout(900);
// 2ª página com fórmula (C10: relações entre duas páginas com fórmula)
const pag2 = await p.evaluate(({ c, t1 }) => window.app.store.addResumo({ titulo: "Juros (sintético)", cadernoId: c, topicoId: null, conteudoHTML: '<p>Juros compostos: <span class="rt-math" data-tex="M = C(1 + i)^t">M = C(1 + i)<sup>t</sup></span>. O montante cresce exponencialmente com o tempo, porque os juros de um período rendem juros nos seguintes; já nos juros simples o crescimento é linear e proporcional ao prazo da aplicação.</p>' }).id, ids);
const salvo = await p.evaluate((id) => window.app.store.get().resumos.find((r) => r.id === id).conteudoHTML, ids.pag);
ok("fixture: página salva com as 7 fórmulas desenhadas e a prosa", (salvo.match(/data-tex=/g) || []).length === 7 && salvo.includes(UNICO) && salvo.includes("discriminante"), `${(salvo.match(/data-tex=/g) || []).length} fórmulas; Bhaskara ${salvo.includes(UNICO)}; prosa ${salvo.includes("discriminante")}`);

if (COMPL) {
  const n = await p.evaluate(({ ids, pag2, BLOCO }) => { const st = window.app.store; let k = 0; for (const id of [ids.pag, ids.geo, pag2]) { const r = st.get().resumos.find((x) => x.id === id); if (!r) continue; st.editarResumo(id, { conteudoHTML: r.conteudoHTML + BLOCO }); k++; } return k; }, { ids, pag2, BLOCO: BLOCO_COMPL });
  const salvoC = await p.evaluate((id) => window.app.store.get().resumos.find((r) => r.id === id).conteudoHTML, ids.pag);
  ok("COMPLEMENTO: bloco acrescentado às páginas da fixture (principal, Geometria, Juros)", n === 3 && salvoC.includes("rt-complemento") && (salvoC.match(/data-tex=/g) || []).length === 7, `${n} página(s)`);
}
// ---- critérios
const corposDo = (c) => chamadas.filter((x) => x.caso === c);
const temLatex = (t) => /\\\(|\\\[/.test(t) && t.includes(UNICO) && !/\bb 2\b/.test(t);
const LINEAR = "(−b ± √(b";
async function rodar(c, filaCaso, acao, { esperar = 1, timeout = 15000 } = {}) {
  if (SO.length && !SO.includes(c)) return false;
  caso = c; fila = [...filaCaso];
  await p.evaluate(() => { document.querySelectorAll(".toast").forEach((x) => x.remove()); });
  const ini = Date.now();
  const erro = await acao().then(() => null, (e) => String(e && e.message || e));
  while (corposDo(c).length < esperar && Date.now() - ini < timeout) await p.waitForTimeout(150);
  await p.waitForTimeout(400);
  for (let i = 0; i < 3; i++) { await p.keyboard.press("Escape").catch(() => {}); await p.waitForTimeout(80); }
  await p.evaluate(() => document.querySelectorAll(".modal-overlay, .overlay, .janela-overlay").forEach((x) => x.remove())).catch(() => {});
  const pe = await p.evaluate(() => { const e = window.__pendErro; window.__pendErro = null; return e; });
  if (erro || pe) console.log(`      (${c}: ${(erro || pe).slice(0, 200)})`);
  return true;
}
const disparar = (fn, arg) => p.evaluate(({ fn, arg }) => { const f = new Function("arg", `return (async () => { ${fn} })();`); window.__pend = f(arg).catch((e) => { window.__pendErro = String(e && e.message || e); }); return true; }, { fn, arg });
const checar = (c, rotulo, extra) => {
  const cs = corposDo(c);
  const todos = cs.length > 0 && cs.every((x) => temLatex(x.lido));
  ok(`${c} ${rotulo}`, todos && (extra ? extra(cs) : true), `${cs.length} chamada(s); ` + cs.map((x) => `#${x.n}: ${temLatex(x.lido) ? "LaTeX" : /\bb 2\b/.test(x.lido) ? "«b 2»" : x.lido.includes(UNICO) ? "sem delimitador" : "sem a fórmula"}`).join(", "));
};

// C1/C2: «⋯» da árvore (interface)
async function menuArvore(opcao, quantidade = "3") {
  await irCaderno();
  const l = p.locator(".cad-no-linha", { hasText: TITULO }).first();
  await l.hover();
  await l.locator('[data-action="cad-pag-arvore"]').click();
  await p.waitForSelector(".modal-overlay .escolha-item");
  await p.locator(".modal-overlay .escolha-item", { hasText: opcao }).first().click();
  await p.waitForSelector(".modal-overlay .num-input");
  await p.locator(".modal-overlay .num-input").fill(quantidade);
  await p.locator('.modal-overlay [data-c="ok"]').click();
}
if (await rodar("C1", [R.fc], () => menuArvore("Gerar flashcards"))) checar("C1", "«⋯» da árvore → flashcards (interface)");
if (await rodar("C2", [R.mc, R.conf], () => menuArvore("Gerar questões"), { esperar: 2 })) checar("C2", "«⋯» da árvore → questões + conferência do gabarito (interface)", (cs) => cs.length >= 2);
if (await rodar("C3", [], () => disparar("await window.app.store.gerarQuestoesCEDeResumo(arg, 3);", ids.pag))) checar("C3", "store.gerarQuestoesCEDeResumo");
if (await rodar("C4a", [R.fc, R.mc, R.conf], async () => {
  await disparar("await window.app.store.gerarFlashcardsDeTopicos(arg.t3, 'Texto do tópico principal sintético sobre estatística básica.', [arg.t1], 3);", ids);
  while (corposDo("C4a").length < 1) await p.waitForTimeout(150);
  await p.waitForTimeout(600); await p.keyboard.press("Escape").catch(() => {});
  await disparar("await window.app.store.gerarQuestoesDeTopicos(arg.t3, 'Texto do tópico principal sintético sobre estatística básica.', [arg.t1], 3);", ids);
  // Onda 2: a revisão da IA dos flashcards também conta como chamada; por isso espera 6 (antes 4).
}, { esperar: 6, timeout: 30000 })) {
  // O app manda o tópico principal e cada extra em chamadas separadas: a do extra (o tópico da
  // fixture) tem de levar o LaTeX, em flashcards e em questões; nenhuma pode levar «b 2».
  const cs = corposDo("C4a");
  const fc = cs.filter((x) => /cria flashcards/.test(x.lido)), mc = cs.filter((x) => /elaborador de questões|elabora questões de múltipla escolha/.test(x.lido));
  const nenhumB2 = cs.every((x) => !/\bb 2\b/.test(x.lido));
  ok("C4a tópico extra (ramo soTeoria): flashcards e questões levam o LaTeX do extra", fc.some((x) => temLatex(x.lido)) && mc.some((x) => temLatex(x.lido)) && nenhumB2, `${cs.length} chamadas; flashcards ${fc.map((x) => temLatex(x.lido) ? "LaTeX" : x.lido.includes("estatística") ? "principal" : "?").join("+")}; questões ${mc.map((x) => temLatex(x.lido) ? "LaTeX" : x.lido.includes("estatística") ? "principal" : "?").join("+")}; «b 2» em nenhuma: ${nenhumB2}`);
}
if (await rodar("C4b", [], () => disparar("await window.app.store.gerarMapaMentalDeTopico(arg);", ids.t1))) checar("C4b", "mapa mental de um tópico (ramo sem soTeoria)");
if (await rodar("C4d", [], () => disparar("await window.app.store.gerarMapaMentalDeTopicos([arg.t1, arg.t2]);", ids))) {
  const cs = corposDo("C4d");
  const t = cs[0] ? cs[0].lido : "";
  const iA = t.indexOf("Tópico: Álgebra e cálculo"), iG = t.indexOf("Tópico: Geometria plana");
  const blocoA = iA >= 0 ? t.slice(iA, iG > iA ? iG : undefined) : "", blocoG = iG >= 0 ? t.slice(iG, iA > iG ? iA : undefined) : "";
  ok("C4d mapa mental de dois tópicos: uma chamada; LaTeX só no bloco do tópico com fórmula", cs.length === 1 && temLatex(blocoA) && blocoG.includes("Pitágoras") && !/\\\(|\\\[/.test(blocoG), `${cs.length} chamada(s); bloco A ${temLatex(blocoA) ? "LaTeX" : "?"}; bloco G ${/\\\(|\\\[/.test(blocoG) ? "com delimitador" : "sem delimitador"}`);
}

// C4c e C13: revisão do tópico pela interface (avaliar → flashcards → questões)
if (!SO.length || SO.includes("C13") || SO.includes("C4c")) {
  const cond = await p.evaluate(({ t1, TITULO }) => {
    const st = window.app.store;
    const kw = st.palavrasChaveDoTopico(t1) || [];
    const res = st.get().resumos.filter((r) => r.topicoId === t1);
    const mats = (st.get().documentos || []).filter((d) => d.topicoId === t1 || (d.topicoIds || []).includes(t1));
    const pr = st.palavrasParaReler(t1, { soTeoria: true, paraIA: true });
    return { kw: kw.length, resumos: res.length, mats: mats.length, fonte: pr && pr.fonte, esperado: "Resumo: " + TITULO };
  }, { t1: ids.t1, TITULO });
  ok("C4c/C13 condições da fixture: sem palavras-chave, um resumo, nenhum material, fonte = o resumo da fixture", cond.kw === 0 && cond.resumos === 1 && cond.mats === 0 && cond.fonte === cond.esperado, JSON.stringify(cond));
  await p.evaluate((t1) => window.app.navigate("revtopico", { topicoId: t1 }), ids.t1);
  await p.waitForTimeout(500);
  await p.locator('[data-action="modo-escrever"]').first().click();
  await p.locator("#revtop-braindump").fill("Lembro da fórmula de Bhaskara e dos juros compostos.");
  if (await rodar("C13", [GENERICA], () => p.locator('[data-action="avaliar-ia"]').first().click())) checar("C13", "avaliar a recordação do tópico (interface)");
  await p.waitForSelector('[data-action="exp-flashcards"]', { timeout: 10000 }).catch(() => {});
  // Resposta curta (não é JSON de itens): a geração termina sem criar nada e a tela fica na
  // revisão, o que permite pedir as duas gerações em seguida. O que se confere é o pedido.
  if (await rodar("C4c", [GENERICA, GENERICA], async () => {
    await p.locator('[data-action="exp-flashcards"]').first().click();
    await p.locator(".modal-overlay .num-input").fill("3"); await p.locator('.modal-overlay [data-c="ok"]').click();
    while (corposDo("C4c").length < 1) await p.waitForTimeout(150);
    await p.waitForTimeout(1200);
    await p.evaluate(() => document.querySelectorAll(".toast").forEach((x) => x.remove()));
    await p.locator(".modal-overlay button", { hasText: "Fechar" }).first().click().catch(() => {}); // diálogo «nenhum flashcard ficou pronto»
    await p.waitForTimeout(300);
    await p.locator('[data-action="exp-questoes"]').first().click();
    await p.locator(".modal-overlay .num-input").fill("3"); await p.locator('.modal-overlay [data-c="ok"]').click();
}, { esperar: 2 })) checar("C4c", "revisão do tópico → flashcards e questões (interface; fonte = resumo da fixture)", (cs) => cs.some((x) => /cria flashcards/.test(x.lido)) && cs.some((x) => /elaborador de questões|elabora questões de múltipla escolha/.test(x.lido)));
}

if (await rodar("C5a", [R.fc], () => disparar("const st = window.app.store; await st.gerarFlashcardsDeEscopo(st.resolverEscopo({ topicoIds: [arg] }), 3);", ids.t1))) checar("C5a", "escopo por tópico, ramo soTeoria (flashcards)");
if (await rodar("C5b", [], () => disparar("const st = window.app.store; await st.gerarMapaMentalDeEscopo(st.resolverEscopo({ topicoIds: [arg] }));", ids.t1))) checar("C5b", "escopo por tópico, ramo sem soTeoria (mapa mental)");
if (await rodar("C5c", [R.fc], () => disparar("const st = window.app.store; st.addAula('Aula sintética', arg.disc); const a = st.get().aulas[st.get().aulas.length - 1]; a.topicoIds.push(arg.t1); const e = st.resolverEscopo({ topicoIds: [arg.t1], aulaId: a.id }); window.__escopoAula = e.fonte && e.fonte.titulo; await st.gerarFlashcardsDeEscopo(e, 3);", ids))) checar("C5c", "escopo com aula sintética", () => true);
if (await rodar("C6a", [R.mc, R.conf], () => disparar("const { montarEscopoMulti } = await import('/src/fontes-multi.js'); const st = window.app.store; const e = await montarEscopoMulti(st, ['res:' + arg], { semQuestoes: true }); await st.gerarQuestoesDeEscopo(e, 3);", ids.pag))) checar("C6a", "várias fontes, com semQuestoes (questões)");
if (await rodar("C6b", [], () => disparar("const { montarEscopoMulti } = await import('/src/fontes-multi.js'); const st = window.app.store; const e = await montarEscopoMulti(st, ['res:' + arg], { integral: true }); await st.gerarResumoDeEscopo(e);", ids.pag))) checar("C6b", "várias fontes, sem semQuestoes (resumo)");
if (await rodar("C7", [], () => disparar("await window.app.store.gerarPerguntaDiscursiva({ fonte: 'topico', alvo: arg });", ids.t1))) checar("C7", "discursiva a partir do tópico");
if (await rodar("C8a", [R.fc], () => disparar("const m = await import('/src/chat-acoes.js'); await m.executarComando(window.app.store, window.app, 'criar_flashcards', { alvo: arg, origem: 'resumo' });", TITULO))) checar("C8a", "chat: criar_flashcards sobre a página");
if (await rodar("C8b", [R.mc, R.conf], () => disparar("const m = await import('/src/chat-acoes.js'); await m.executarComando(window.app.store, window.app, 'criar_questoes', { alvo: arg, origem: 'resumo' });", TITULO), { esperar: 2 })) checar("C8b", "chat: criar_questoes sobre a página + conferência do gabarito", (cs) => cs.length >= 2);
if (await rodar("C9", [], () => disparar("await window.app.store.gerarMapaMentalDeResumo(arg);", ids.pag))) checar("C9", "mapa mental de uma página");
if (await rodar("C10", [], () => disparar("await window.app.store.sugerirRelacoesDe(arg);", ids.pag))) checar("C10", "sugerir relações entre páginas com fórmula", (cs) => cs.some((x) => x.lido.includes("M = C(1 + i)^t")));

// C11: anexos — o corpo é comparado com o da main (mesmo roteiro, E2E_APP da main)
const ANEXO = { a1: { nome: "anotacoes-sinteticas.txt", texto: "Anotações sintéticas sobre juros: no regime composto, o montante cresce de forma exponencial, porque os juros de cada período passam a render juros nos períodos seguintes. No regime simples, os juros incidem apenas sobre o capital inicial e o crescimento é linear. A taxa equivalente converte taxas entre períodos diferentes sem alterar o resultado financeiro da aplicação considerada." } };
if (await rodar("C11", [R.fc], () => disparar("const m = await import('/src/chat-acoes.js'); await m.executarComAnexos(window.app.store, window.app, 'criar_flashcards', {}, arg);", ANEXO))) {
  const cs = corposDo("C11");
  fs.writeFileSync(path.join(CORPOS, "C11-texto.txt"), cs.map((x) => x.lido).join("\n=====\n"));
  ok("C11 anexos: o pedido leva o anexo e nenhuma fórmula", cs.length >= 1 && cs[0].lido.includes("regime composto") && !/\\\(|\\\[/.test(cs[0].lido), `${cs.length} chamada(s)`);
}

// C12: pergunta no chat sobre a página (interface). O chat recebe os trechos da busca, que é linear
// (o índice não muda nesta etapa), e mostra esses MESMOS trechos ao aluno em «Trechos do seu material».
// O teste confere: o pedido é linear; o trecho mostrado está no pedido; o aluno abre o bloco recolhido
// e clica em «abrir» com clique real; a janela mostra o texto integral da página (sem destaque), que
// contém o trecho. Nenhum clique pelo DOM.
if (!SO.length || SO.includes("C12")) {
  caso = "C12"; fila = [textoResp("A fórmula de Bhaskara resolve a equação do segundo grau.")];
  await p.evaluate(() => { window.app.navigate("hoje"); });
  await p.waitForTimeout(400);
  await p.click("[data-tb-mentor]");
  await p.waitForSelector("#chat-in");
  await p.locator("#chat-in").fill("Qual é a fórmula de Bhaskara do discriminante?");
  await p.keyboard.press("Enter");
  const ini = Date.now();
  while (corposDo("C12").length < 1 && Date.now() - ini < 15000) await p.waitForTimeout(150);
  await p.waitForTimeout(1200);
  const cs = corposDo("C12");
  const comTrechos = cs.find((x) => x.lido.includes("TRECHOS DO MATERIAL")) || cs[0];
  const t = comTrechos ? comTrechos.lido : "";
  ok("C12 chat de perguntas: o pedido leva o texto linear da página (sem \\( nem \\[)", cs.length >= 1 && t.includes(LINEAR) && cs.every((x) => !/\\\(|\\\[/.test(x.lido)), `${cs.length} chamada(s); linear ${t.includes(LINEAR)}`);
  const fonte = p.locator(".chat-fonte", { hasText: "Resumo: " + TITULO }).last();
  const trecho = (await fonte.count()) ? (await fonte.locator(".chat-trecho").textContent()) : null;
  const norm = (s) => String(s || "").replace(/\s+/g, " ").trim();
  const nucleo = norm(trecho).replace(/…$/, "").trim().slice(0, 120);
  ok("C12 o trecho mostrado ao aluno é o mesmo que a IA recebeu", !!trecho && norm(t).includes(nucleo), trecho ? `«${nucleo.slice(0, 70)}…» ${norm(t).includes(nucleo) ? "está" : "NÃO está"} no pedido` : "sem trecho de resumo");
  let abriu = false, contem = false, destaque = null, det = "sem trecho de resumo";
  if (trecho) {
    const resumo = fonte.locator("xpath=ancestor::details[1]/summary");
    const sumTxt = norm(await resumo.textContent().catch(() => ""));
    await resumo.click();
    const bt = fonte.locator(".chat-abrir-fonte").first();
    await bt.scrollIntoViewIfNeeded().catch(() => {});
    const vis = await bt.isVisible();
    if (vis) {
      await bt.click();
      abriu = await p.waitForSelector(".chat-pagina-texto", { timeout: 8000 }).then(() => true).catch(() => false);
      const jan = await p.evaluate(() => { const e = document.querySelector(".chat-pagina-texto"); return e ? { txt: e.textContent, marcas: e.querySelectorAll("mark, .destaque, [data-destaque]").length } : null; });
      contem = !!jan && norm(jan.txt).includes(nucleo); destaque = jan ? jan.marcas : null;
    }
    det = `bloco «${sumTxt.slice(0, 50)}» aberto por clique; botão visível ${vis}; janela ${abriu ? "aberta" : "NÃO aberta"}; trecho ${contem ? "está" : "NÃO está"} no texto integral; marcas de destaque na janela: ${destaque}`;
  }
  ok("C12 o aluno abre a citação pela interface (clique real) e a janela mostra a página integral com o trecho", abriu && contem, det);
}

let matrizCompl = null;
if (COMPL) {
  const dentro = (t) => { const k = t.indexOf(SO_NO_COMPL); if (k < 0) return false; const i = t.lastIndexOf(MARCA_INI, k), j = t.indexOf(MARCA_FIM, k); if (i < 0 || t.lastIndexOf(MARCA_FIM, k) >= i) return false; if (j > k) return true; const f = t.indexOf("\n\n", k); return t.slice(k, f < 0 ? undefined : f).trimEnd().endsWith("…"); };
  matrizCompl = {};
  for (const c of [...new Set(chamadas.map((x) => x.caso))]) {
    const cs = chamadas.filter((x) => x.caso === c), com = cs.filter((x) => x.lido.includes(SO_NO_COMPL));
    const marcados = com.filter((x) => dentro(x.lido) && x.lido.includes(REGRA_COMPLEMENTO));
    matrizCompl[c] = { chamadas: cs.length, comComplemento: com.length, marcadosComRegra: marcados.length };
    ok(`COMPLEMENTO ${c}: todo pedido que leva o complemento o leva entre marcadores e com a regra`, marcados.length === com.length, com.length ? `${marcados.length}/${com.length} pedido(s) marcados com a regra` : `complemento AUSENTE dos ${cs.length} pedido(s): não verificado neste caso`);
  }
}
fs.writeFileSync(path.join(CORPOS, "_resumo.json"), JSON.stringify({ app: APP, complemento: COMPL, matrizComplemento: matrizCompl, chamadas: chamadas.map(({ caso, n, bytes }) => ({ caso, n, bytes })), externosAbortados: [...new Set(externos)], errosPagina: errosPag, resultados }, null, 2));
ok("nenhuma requisição externa além do Gemini simulado", externos.length === 0, [...new Set(externos)].join(", "));
console.log(`\n${certos} OK · ${falhas} FALHA · ${chamadas.length} chamadas simuladas · erros de página: ${errosPag.length}`);
await ctx.close();
process.exit(falhas ? 1 : 0);

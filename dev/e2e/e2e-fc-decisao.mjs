// Ponta a ponta (revisão 2 do #163): DECISÃO ANTES DE GRAVAR FLASHCARDS em todos os geradores.
// node e2e-fc-decisao.mjs <saida>. IA simulada, dados sintéticos, nenhuma chave real.
// Para cada caminho que gera flashcards com IA (trecho do leitor, material, tópico, tópicos,
// lei seca, mapa, resumo, várias fontes, e os laços de várias partes das telas), confere que:
//  - com fonte curta, a janela aparece e NADA é gravado enquanto ela está aberta;
//  - «Cancelar» e «Acrescentar fontes» não gravam nada; «Criar k» grava só os que passaram;
//  - no pedido difícil, os de lembrança direta não contam como difíceis («nível misto» à parte);
//  - «Acrescentar fontes» abre «Várias fontes» com a fonte de origem já marcada (somar, não trocar);
//  - com fonte suficiente, grava direto, sem janela;
//  - nenhum cartão repetido, com acréscimo ou com exclusividade inferida chega a ser gravado.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

const CURTA = "FONTE CURTA SINTÉTICA. A pretensão de reparação civil prescreve em três anos. O dano moral dispensa prova do prejuízo na inscrição indevida em cadastro de inadimplentes.";
const COMPLETA = "FONTE COMPLETA SINTÉTICA. A responsabilidade subjetiva exige culpa. A responsabilidade objetiva dispensa a culpa.";
// Resposta simulada para a fonte curta: 1 difícil de verdade, 1 de lembrança e 5 que a conferência
// tem de barrar (repetição, art. 944, trecho fora da fonte, vocabulário novo, «só» inferido).
const CARDS_CURTA = [
  { conceito: "Dano in re ipsa", tipo: "aplicacao", frente: "João teve o nome inscrito indevidamente em cadastro de inadimplentes. Ele precisa provar o prejuízo para ser indenizado?", verso: "Não: o dano moral dispensa prova do prejuízo na inscrição indevida.", trecho: "O dano moral dispensa prova do prejuízo na inscrição indevida em cadastro de inadimplentes" },
  { conceito: "Prazo da reparação civil", tipo: "lembranca", frente: "Em quanto tempo prescreve a pretensão de reparação civil?", verso: "Em três anos.", trecho: "A pretensão de reparação civil prescreve em três anos" },
  { conceito: "dano in re ipsa", tipo: "aplicacao", frente: "Maria foi negativada por engano. Precisa provar prejuízo?", verso: "Não, o dano moral dispensa prova.", trecho: "O dano moral dispensa prova do prejuízo" },
  { conceito: "Medida da indenização", tipo: "aplicacao", frente: "Como se mede a indenização?", verso: "Pela extensão do dano (art. 944).", trecho: "A pretensão de reparação civil prescreve em três anos" },
  { conceito: "Ato ilícito", tipo: "aplicacao", frente: "O que define o ato ilícito?", verso: "Ação ou omissão voluntária que viola direito.", trecho: "o art. 186 define o ato ilícito como ação ou omissão voluntária" },
  { conceito: "Prazo para toda responsabilidade", tipo: "excecao", frente: "O prazo vale para toda responsabilidade?", verso: "Sim, para toda responsabilidade contratual, extracontratual, objetiva e subjetiva, sem exceção legal.", trecho: "A pretensão de reparação civil prescreve em três anos" },
  { conceito: "Única hipótese", tipo: "aplicacao", frente: "Em que hipótese o dano moral dispensa prova do prejuízo?", verso: "Só na inscrição indevida em cadastro de inadimplentes.", trecho: "O dano moral dispensa prova do prejuízo na inscrição indevida em cadastro de inadimplentes" },
];
const CARDS_COMPLETA = [
  { conceito: "Culpa na subjetiva", tipo: "aplicacao", frente: "Pedro causou dano a Ana sem culpa, numa hipótese de responsabilidade subjetiva. Responde?", verso: "Não: a responsabilidade subjetiva exige culpa.", trecho: "A responsabilidade subjetiva exige culpa" },
  { conceito: "Culpa na objetiva", tipo: "contraste", frente: "Diferencie a responsabilidade subjetiva da objetiva quanto à culpa.", verso: "A subjetiva exige culpa; a objetiva dispensa a culpa.", trecho: "A responsabilidade objetiva dispensa a culpa" },
];
const ruins = ["art. 944", "ação ou omissão", "sem exceção", "Maria foi negativada", "Só na inscrição"];

const ctx = await abrirPerfil("fcd-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
let chamadasIA = 0;
await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (!u.startsWith("https://generativelanguage.googleapis.com/")) return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (_) {}
  const sys = ((b.systemInstruction || {}).parts || []).map((x) => x.text).join("");
  const txt = (b.contents || []).map((c) => (c.parts || []).map((x) => x.text).join("")).join("");
  const json = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }] }) });
  // Revisão da IA (Onda 2): o material é base, não teto. O que vai além dele (art. 944, art. 186) deixou de cair
  // na conferência local e vai à revisora; a simulada recusa os juridicamente errados («sem exceção», «só na
  // inscrição»), como a real faria, e confirma o resto.
  if (/professor revisor/.test(sys)) {
    let lista = []; try { lista = JSON.parse(txt.slice(txt.indexOf("A REVISAR (JSON):") + 17).trim()); } catch (_) {}
    return json({ pareceres: lista.map((x) => (/sem exceção|Só na inscrição/.test(JSON.stringify(x)) ? { idx: x.idx, veredito: "descartar", motivo: "afirma exclusividade que a lei não traz (simulado)" } : { idx: x.idx, veredito: "ok", motivo: "confere (simulado)" })) });
  }
  if (/Você cria flashcards de estudo/.test(sys)) {
    chamadasIA++;
    if (/FONTE CURTA SINTÉTICA/.test(txt)) return json({ cards: CARDS_CURTA, suportados: 2, motivo: "O texto tem só dois fatos; um sustenta caso concreto." });
    if (/FONTE COMPLETA SINTÉTICA/.test(txt)) return json({ cards: CARDS_COMPLETA, suportados: 2, motivo: "" });
    return json({ cards: [] });
  }
  if (u.includes(":embedContent") || u.includes(":batchEmbedContents")) return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ embedding: { values: [] }, embeddings: [] }) });
  return json({});
});
const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
const ids = await p.evaluate(([curta, completa]) => {
  const s = window.app.store; const st = s.get();
  s.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "" });
  const t1 = st.topicos[0], t2 = st.topicos[1];
  const rc = s.addResumo({ titulo: "Resumo curto sintético", conteudoHTML: `<p>${curta}</p>`, topicoId: t1.id });
  const rk = s.addResumo({ titulo: "Resumo completo sintético", conteudoHTML: `<p>${completa}</p>`, topicoId: t1.id });
  const d = s.addDocumento({ titulo: "Material curto sintético", texto: curta, topicoId: t1.id });
  const i = s.addIndicacao({ tipo: "lei", referencia: "Art. 1 (sintético)", texto: curta, topicoId: t1.id });
  const frases = curta.split(". ");
  const m = s.addMapaMental({ titulo: "Mapa curto sintético", arvore: { titulo: frases[0], ramos: frases.slice(1).map((f) => ({ titulo: f.endsWith(".") ? f : f + "." , ramos: [] })) }, topicoId: t1.id });
  const id = (x) => (x && x.id) || x;
  return { rc: id(rc), rk: id(rk), d: id(d), i: id(i), m: id(m), t1: t1.id, t2: t2.id };
}, [CURTA, COMPLETA]);
ok("dados sintéticos criados", ids.rc && ids.d && ids.i && ids.m, JSON.stringify(ids));

const nFc = () => p.evaluate(() => window.app.store.get().flashcards.length);
const ultimos = (n0) => p.evaluate((n0) => window.app.store.get().flashcards.slice(n0).map((c) => c.frente + " → " + c.verso), n0);
// Dispara a geração SEM esperar (a janela fica aberta) e guarda o desfecho em window.__fc.
const disparar = (expr) => p.evaluate(([e, ids]) => {
  window.__fc = null;
  const s = window.app.store;
  Promise.resolve().then(() => new Function("s", "ids", "return (async () => " + e + ")()")(s, ids))
    .then((r) => { window.__fc = { n: Array.isArray(r) ? r.length : -1 }; }, (err) => { window.__fc = { erro: (err && err.code) || String(err) }; });
}, [expr, ids]);
const desfecho = async () => { await p.waitForFunction(() => window.__fc, null, { timeout: 15000 }).catch(() => {}); return p.evaluate(() => window.__fc); };
const janela = async () => { await p.waitForSelector(".fc-decisao", { timeout: 15000 }).catch(() => {}); return p.evaluate(() => { const j = document.querySelector(".fc-decisao"); if (j) j.querySelectorAll("details.fc-decisao-det").forEach((d) => { d.open = true; }); /* V9: o detalhe vem recolhido; o aluno abre «Ver detalhes», lê e fecha */ if (!j) return null; const r = { txt: j.innerText.replace(/\s+/g, " "), botoes: [...j.querySelectorAll("[data-v]")].map((b) => b.getAttribute("data-v")) }; j.querySelectorAll("details.fc-decisao-det").forEach((d) => { d.open = false; }); return r; }); };
const escolher = (v) => p.click(`.fc-decisao [data-v="${v}"]`);
const fecharEstudio = async () => { for (let k = 0; k < 3 && (await p.locator(".modal-overlay, .janela-fluxo, [role=dialog]").count()); k++) { await p.keyboard.press("Escape"); await p.waitForTimeout(250); } };

// Cada caminho: expressão que gera (difícil, 6 pedidos, fonte curta), a escolha e o esperado.
const CAMINHOS = [
  ["leitor: «Gerar do trecho»", "s.gerarFlashcardsDeTrecho({ texto: " + JSON.stringify(CURTA) + ", contexto: 'Trecho', fonteId: ids.d, tipo: 'material', n: 6, dificuldade: 'dificil' })", "criar", 1],
  ["material (um bloco)", "s.gerarFlashcardsDeDoc(ids.d, 6, 'dificil')", "misto", 3],
  ["material em várias partes (laço da tela: uma janela só)", "s.gerarFlashcardsDecidindo({ pedidos: 6, dificuldade: 'dificil', origem: { preSel: ['doc:' + ids.d] } }, async () => [...await s.gerarFlashcardsDeDoc(ids.d, 3, 'dificil'), ...await s.gerarFlashcardsDeDoc(ids.d, 3, 'dificil')])", "criar", 1],
  ["tópico", "s.gerarFlashcardsDeTopico(ids.t1, " + JSON.stringify(CURTA) + ", 6, 'dificil')", "cancelar", 0],
  ["vários tópicos (uma janela só)", "s.gerarFlashcardsDeTopicos(ids.t1, " + JSON.stringify(CURTA) + ", [ids.t2], 6, 'dificil')", "criar", 1],
  ["lei seca (um dispositivo)", "s.gerarFlashcardsIADeIndicacao(ids.i, 6, 'dificil')", "misto", 3],
  ["lei seca (vários dispositivos: uma janela só)", "s.gerarFlashcardsDecidindo({ pedidos: 12, dificuldade: 'dificil', origem: {} }, async () => [...await s.gerarFlashcardsIADeIndicacao(ids.i, 6, 'dificil'), ...await s.gerarFlashcardsIADeIndicacao(ids.i, 6, 'dificil')])", "criar", 1],
  ["mapa mental", "s.gerarFlashcardsDeMapa(ids.m, 6, 'dificil')", "criar", 1],
  ["resumo", "s.gerarFlashcardsDeResumo(ids.rc, 6, 'dificil')", "fontes", 0],
  ["várias fontes (estúdio)", "(async () => { const f = await import('/src/fontes-multi.js'); const e = await f.montarEscopoMulti(s, ['res:' + ids.rc]); return s.gerarFlashcardsDeEscopo(e, 6, 'dificil'); })()", "criar", 1],
];
// Frente 63 (C11): cada caminho começa sem os cartões que os caminhos anteriores gravaram. Desde a
// Etapa 6 eles entram como «existentes» na conferência e, com a barreira do C10, barram a mesma fonte.
const baseFc = await p.evaluate(() => window.app.store.get().flashcards.map((c) => c.id));
const limparGerados = () => p.evaluate((base) => { const s = window.app.store; for (const c of [...s.get().flashcards]) if (!base.includes(c.id)) s.removerFlashcard(c.id); }, baseFc);
for (const [nome, expr, escolha, esperado] of CAMINHOS) {
  await limparGerados();
  const n0 = await nFc(); const ch0 = chamadasIA;
  await disparar(expr);
  const j = await janela();
  const durante = await nFc();
  ok(`${nome}: a janela aparece antes de gravar`, !!j && /sustenta 1 flashcard difícil, e você pediu (6|12)/.test(j.txt), j ? j.txt.slice(0, 160) : "(sem janela)");
  ok(`${nome}: nada gravado com a janela aberta`, durante === n0, `${n0} → ${durante}`);
  if (nome.startsWith("leitor")) {
    ok("a janela explica os de lembrança e o que foi descartado", /2 de lembrança direta/.test(j.txt) && /Descartei: \d+ repetiam? outros? cart(ão|ões)/.test(j.txt) && /Tentei completar sozinho/.test(j.txt) && !/o que a fonte não diz/.test(j.txt) && /Nada foi gravado ainda/.test(j.txt), j.txt);
    ok("opções: criar 1 difícil, nível misto, acrescentar fontes, cancelar", JSON.stringify(j.botoes) === JSON.stringify(["criar", "misto", "fontes", "cancelar"]) && /Criar 1 difícil/.test(j.txt) && /Criar 3 mistos/.test(j.txt) && /1 difícil e 2 de lembrança direta/.test(j.txt) && /somam-se/.test(j.txt), JSON.stringify(j.botoes));
  }
  if (nome.includes("uma janela só")) ok(`${nome}: uma única janela para as várias partes`, (await p.locator(".fc-decisao").count()) === 1 && chamadasIA - ch0 >= 2);
  await escolher(escolha);
  const f = await desfecho();
  await p.waitForTimeout(300);
  const novos = await ultimos(n0);
  ok(`${nome}: «${escolha}» grava ${esperado}`, novos.length === esperado && (esperado ? f && f.n === esperado : f && f.erro === "FC_NADA_GRAVADO"), `${JSON.stringify(f)} · ${novos.join(" | ")}`);
  ok(`${nome}: nenhum cartão barrado foi gravado`, !novos.some((x) => ruins.some((r) => x.includes(r))), novos.join(" | "));
  if (escolha === "criar") ok(`${nome}: o gravado é o caso concreto (o difícil de verdade)`, /^João teve o nome inscrito/.test(novos[0] || ""), novos[0]);
  if (escolha === "fontes") {
    await p.waitForTimeout(600);
    const marcada = await p.evaluate((rid) => { const c = document.querySelector(`input[data-se="fonte"][value="res:${rid}"]`); return c ? c.checked : null; }, ids.rc);
    ok(`${nome}: «Acrescentar fontes» abre «Várias fontes» com a fonte de origem já marcada`, marcada === true, String(marcada));
    await fecharEstudio();
  }
  await p.waitForTimeout(200);
}

// Pedido médio com fonte curta: conta todos os aceitos (3 de 6: o do art. 186 vai além do material e está certo); sem «nível misto».
{
  const n0 = await nFc();
  await disparar("s.gerarFlashcardsDeResumo(ids.rc, 6, 'medio')");
  const j = await janela();
  ok("nível médio: «A fonte sustenta 3 flashcards, e você pediu 6», sem a opção de nível misto", !!j && /sustenta 3 flashcards, e você pediu 6/.test(j.txt) && !j.botoes.includes("misto"), j ? j.txt.slice(0, 140) + " " + JSON.stringify(j.botoes) : "");
  await escolher("criar"); await desfecho();
  ok("nível médio: «Criar 3 flashcards» grava os 3", (await nFc()) === n0 + 3);
}
// Fonte suficiente: grava direto, sem janela.
{
  const n0 = await nFc();
  await disparar("s.gerarFlashcardsDeResumo(ids.rk, 2, 'dificil')");
  const f = await desfecho();
  ok("fonte suficiente (2 difíceis de 2): grava direto, sem janela", f && f.n === 2 && (await p.locator(".fc-decisao").count()) === 0 && (await nFc()) === n0 + 2, JSON.stringify(f) + " · janela " + ((await janela()) || {}).txt);
}
// Estúdio pela interface: «Acrescentar fontes» mantém o estúdio aberto (não abre outro).
{
  await p.evaluate(async (rid) => { const m = await import("/src/screens/seletor-escopo.js"); m.abrirSeletorEscopo(window.app, { tipo: "flashcards", varias: true, preSel: ["res:" + rid], n: 6, dificuldade: "dificil" }); }, ids.rc);
  await p.waitForTimeout(700);
  const n0 = await nFc();
  await p.click('[data-se="gerar"]');
  const j = await janela();
  ok("estúdio: gerar com fonte curta abre a janela", !!j && /Marque mais fontes nesta janela/.test(j.txt), j ? j.txt.slice(0, 120) : "");
  await escolher("fontes"); await p.waitForTimeout(800);
  ok("estúdio: «Acrescentar fontes» não grava e deixa o mesmo estúdio aberto, com a fonte marcada", (await nFc()) === n0 && (await p.locator('[data-se="gerar"]').count()) === 1 && await p.evaluate((rid) => document.querySelector(`input[data-se="fonte"][value="res:${rid}"]`)?.checked, ids.rc));
  await fecharEstudio();
}
ok("nenhum cartão gravado leva marca de nível no banco (só na memória)", await p.evaluate(() => !JSON.stringify(window.app.store.get().flashcards).includes('"nivel"')));
ok("sem erros de página", erros.length === 0, erros.join(" | "));
await ctx.close();
const falhas = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - falhas} OK, ${falhas} FALHA`);
fs.writeFileSync(path.join(OUT, "e2e-fc-decisao.txt"), res.join("\n"));
process.exit(falhas ? 1 : 0);

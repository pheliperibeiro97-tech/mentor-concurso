// Ponta a ponta: as questões saem de partes diferentes do material, e não se repetem.
// node e2e-partes-material.mjs <saida>. IA simulada, apostila sintética de ~150 mil caracteres, nenhuma
// chave real. A IA simulada é a PIOR possível: cobra sempre as primeiras frases do texto que recebe. Então
// a posição das questões mostra o que o app mandou, e não o capricho do modelo.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

// Cada frase é única: tema e regra viram palavras próprias, para a checagem de repetição ter o que comparar.
const SIL = ["ba", "ce", "di", "fo", "gu", "la", "me", "ni", "po", "ru", "sa", "te", "vi", "zo"];
const nome = (n) => { let x = n + 200, s = ""; while (x > 0) { s += SIL[x % 14]; x = Math.floor(x / 14); } return s + "ndra"; };
const TEMAS = 100, REGRAS = 12;
const frase = (i, j) => `O instituto ${nome(i * 40 + j)} exige ${nome(5000 + i * 40 + j)} e ${nome(9000 + i * 40 + j)}, salvo quando o contrato de ${nome(13000 + i)} dispõe de modo diverso.`;
const titulo = (i) => `${Math.floor(i / 10) + 1}.${(i % 10) + 1} Tema ${nome(13000 + i)}`;
const CORPO = Array.from({ length: TEMAS }, (_, i) => [titulo(i), ...Array.from({ length: REGRAS }, (_, j) => frase(i, j))].join("\n")).join("\n\n");
const SUMARIO = "Sumário\n" + Array.from({ length: TEMAS }, (_, i) => `${titulo(i)} ${".".repeat(40)} ${i + 4}`).join("\n");
const MATERIAL = `${SUMARIO}\n\n${CORPO}`;
const PROVA = { enunciado: `Antônio contratou com Beatriz a entrega de ${nome(1)} em data certa, mas deixou de cumprir o combinado porque o fornecedor exclusivo encerrou as atividades sem aviso prévio a nenhum cliente.`, alternativas: ["Antônio responde pelo descumprimento apesar da falta do fornecedor exclusivo", "Beatriz perde o direito de exigir a entrega na data que foi combinada", "o contrato é nulo desde a origem por falta de objeto determinado", "nenhuma das partes pode pedir a resolução antes de um ano"] };

const ctx = await abrirPerfil("pm-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
let pedidos = [], fixa = null, falharNo = 0;
await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (!u.startsWith("https://generativelanguage.googleapis.com/")) return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  const corpo = JSON.parse(r.request().postData() || "{}"), user = JSON.stringify(corpo).includes("CONTEÚDO") ? corpo.contents.flatMap((c) => c.parts.map((x) => x.text || "")).join("\n") : "";
  const conteudo = (user.match(/CONTEÚDO:\n"""\n([\s\S]*?)\n"""/) || ["", ""])[1], n = Number((user.match(/(?:Gere|Crie) (\d+)/) || [0, 1])[1]);
  pedidos.push({ user, conteudo, n });
  if (falharNo && pedidos.length >= falharNo) return r.fulfill({ status: 503, contentType: "application/json", body: '{"error":{"code":503,"message":"overloaded"}}' });
  const frases = fixa ? Array(n).fill(fixa) : (conteudo.match(/O instituto [^.]*\./g) || []).slice(0, n);
  const partes = (f) => f.match(/^O instituto (\S+) exige (\S+) e (\S+?),/);
  const certos = Number((user.match(/(\d+) com gabarito certo/) || [0, 0])[1]);
  const o = /Certo\/Errado a partir/.test(user)
    ? { itens: frases.map((f, i) => ({ trecho: f, afirmacao: i < certos ? f : f.replace(" exige ", " nunca exige "), gabarito: i < certos ? "certo" : "errado", justificativa: `O instituto ${partes(f)[1]} exige ${partes(f)[2]}.` })) }
    : /flashcards a partir|flashcards com base/.test(user) ? { cards: frases.map((f) => ({ frente: `O que exige o instituto ${partes(f)[1]}?`, verso: `${partes(f)[2]} e ${partes(f)[3]}`, trecho: f, conceito: partes(f)[1], tipo: "lembranca" })) }
    : { questoes: frases.map((f) => ({ trecho: f, enunciado: `O que se exige no instituto ${partes(f)[1]}?`, alternativas: [{ texto: `${partes(f)[2]} e ${partes(f)[3]}`, certa: true }, ...["Um", "Dois", "Três"].map((x) => ({ texto: `Distrator ${x} de ${partes(f)[1]}`, certa: false }))], justificativa: `Exige ${partes(f)[2]}.` })) };
  return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10 } }) });
});
const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
const ids = await p.evaluate(([mat, corpo, temas]) => {
  const s = window.app.store, st = s.get(), id = (x) => (x && x.id) || x;
  s.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "", iaModelo: "" });
  const tops = ["um", "dois", "três", "quatro", "cinco", "seis", "sete"].map((n) => id(s.addTopico(st.disciplinas[0].id, "Tópico sintético " + n)));
  const doc = (i, x = mat) => id(s.addDocumento({ titulo: "Apostila sintética " + i, texto: x, topicoId: tops[i] }));
  const d = [0, 1, 2, 3].map((i) => doc(i));
  // O mesmo material com páginas e índice (dois capítulos grandes).
  const secoes = corpo.split("\n\n"), dd = s.get().documentos.find((x) => x.id === d[2]);
  dd.paginas = secoes.map((texto, i) => ({ n: i + 1, texto }));
  dd.estrutura = { blocos: [{ numero: "1", titulo: "Primeira metade", pIni: 1, pFim: temas / 2 }, { numero: "2", titulo: "Segunda metade", pIni: temas / 2 + 1, pFim: temas }] };
  // Um tópico que só três seções (61 a 63) mencionam: as questões têm de sair delas.
  const usu = id(s.addTopico(st.disciplinas[0].id, "Usucapião"));
  const comUsu = corpo.split("\n\n").map((sec, i) => (i >= 60 && i <= 62 ? sec + "\nA usucapião aparece nesta seção." : sec)).join("\n\n");
  s.addDocumento({ titulo: "Apostila sintética com usucapião", texto: comUsu, topicoId: usu });
  return { d, tops, usu };
}, [MATERIAL, CORPO, TEMAS]);

const limpar = () => p.evaluate(() => { const st = window.app.store.get(); st.questoes = st.questoes.filter((q) => !q.geracao); });
const gerar = async (expr, decisao = "criar") => {
  pedidos = [];
  await p.evaluate(([e, ids]) => { window.__q = null; const s = window.app.store; Promise.resolve().then(() => new Function("s", "ids", "return (async () => " + e + ")()")(s, ids)).then((r) => { window.__q = { qs: (r || []).map((q) => ({ t: q.trecho || "", e: q.enunciado, lote: q.geracao && q.geracao.lote })) }; }, (x) => { window.__q = { erro: x.code || String(x) }; }); }, [expr, ids]);
  let janela = "";
  for (let k = 0; k < 3; k++) {
    await p.waitForFunction(() => window.__q || document.querySelector(".fc-decisao"), null, { timeout: 60000 });
    if (await p.evaluate(() => !!window.__q)) break;
    janela = await p.evaluate(() => document.querySelector(".fc-decisao").innerText.replace(/\s+/g, " "));
    const b = p.locator(`.fc-decisao [data-v="${decisao}"]`); await (await b.count() ? b : p.locator('.fc-decisao [data-v="cancelar"]')).click(); await p.waitForTimeout(200);
  }
  return { ...(await p.evaluate(() => window.__q)), janela };
};
const onde = (t) => Math.round((CORPO.indexOf(t) / CORPO.length) * 100); // posição da frase, em %
const quintos = (l) => new Set(l.map((x) => Math.min(4, Math.floor(x / 20)))).size;
const semSum = () => !pedidos.some((x) => /\.{10}|Sumário/.test(x.conteudo));

// Frente 63 (C11, D-63f opção a): desde o #186 (bb0b252) o contrato é outro. Escopo maior que 24 mil
// caracteres: as seções entram em ordem até encher o limite, num pedido só à IA geradora, mais 1 chamada
// revisora (#185). A distribuição pelo material num único lote NÃO é mais garantida (D-63f); o que se
// confere é o contrato: limite, sumário fora, chamadas por lote, partes certas no capítulo e no tópico, e
// lotes seguidos andando pelo material sem repetir.
const LIMITE = 60000; // Onda 4 (princípio 2): o escopo inteiro vai num pedido até 60 mil (eram 24 mil)
const geradores = () => pedidos.filter((x) => x.conteudo);
// Onda 2: a revisão da IA que corrige vai em pedidos de até 5 itens (5 titulares + 2 reservas = 2 pedidos).
const revisoras = () => pedidos.filter((x) => !x.conteudo && /A REVISAR \(JSON\)/.test(x.user));
const multi = (fn) => `(async () => { const f = await import('/src/fontes-multi.js'); return s.${fn}(await f.montarEscopoMulti(s, ['doc:' + ids.d[3]]), 5); })()`;
for (const [n, expr, faixaPos] of [
  ["material inteiro", "s.gerarQuestoesDeDoc(ids.d[0], 5)", null], ["material inteiro, C/E", "s.gerarQuestoesCEDeDoc(ids.d[0], 5)", null],
  ["tópico", "s.gerarQuestoesDeEscopo(s.resolverEscopo({ topicoIds: [ids.tops[1]] }), 5)", null], ["várias fontes", multi("gerarQuestoesDeEscopo"), null],
  ["um capítulo do índice", "s.gerarQuestoesDeEscopo(s.resolverEscopo({ docId: ids.d[2], bi: 1 }), 5)", [50, 100]], ["dois capítulos do índice", "s.gerarQuestoesDeEscopo(s.resolverEscopo({ docId: ids.d[2], bis: [0, 1] }), 5)", null],
]) {
  await limpar();
  const r = await gerar(expr), pos = (r.qs || []).map((q) => onde(q.t)).sort((a, b) => a - b);
  ok(`${n}: 5 questões gravadas${faixaPos ? `, todas do capítulo pedido (${faixaPos[0]}–${faixaPos[1]}%)` : ""}`, pos.length === 5 && (!faixaPos || pos.every((x) => x >= faixaPos[0] && x <= faixaPos[1])), `posições no material: ${pos.map((x) => x + "%").join(", ")} · ${pedidos.length} pedido(s)`);
  ok(`${n}: o sumário não vai à IA, e nenhum pedido passa de 60 mil caracteres`, semSum() && geradores().every((x) => x.conteudo.length <= LIMITE + 100), geradores().map((x) => x.conteudo.length).join(", "));
  // Com 60 mil, dois capítulos vão inteiros e a revisão agrupa pela parte de origem: até 3 pedidos.
  ok(`${n}: 1 pedido à IA geradora e a revisão em até 3 pedidos`, geradores().length === 1 && revisoras().length >= 1 && revisoras().length <= 3 && pedidos.length <= 4, `${geradores().length} + ${revisoras().length} · itens por revisão: ${revisoras().map((x) => (x.user.match(/"id"\s*:/g) || []).length).join(",")} · n gerador: ${geradores().map((x) => x.n).join(",")}`);
}
await limpar();
let r = await gerar("s.gerarQuestoesDeDoc(ids.d[0], 20)");
// Onda 2: até 8 itens por chamada (resposta menor não é cortada), e a revisão vai em pedidos de até 5 itens.
ok("20 questões: gravadas as 20, em pedidos de até 8 itens (com folga) e revisadas", r.qs.length === 20 && geradores().length >= 3 && geradores().every((x) => x.n <= 8) && geradores().reduce((a, x) => a + x.n, 0) >= 20 && revisoras().length >= 4, `${r.qs.length} em ${geradores().length} + ${revisoras().length} · pediu ${geradores()[0] && geradores()[0].n}`);
ok("o lote registra a cobertura (só no registro técnico): por capítulos, com as seções usadas", !!(r.qs[0].lote && r.qs[0].lote.cobertura && r.qs[0].lote.cobertura.modoCobertura === "capitulos" && r.qs[0].lote.cobertura.secoesUsadas > 0 && r.qs[0].lote.cobertura.totalSecoes > r.qs[0].lote.cobertura.secoesUsadas), JSON.stringify(r.qs[0].lote && r.qs[0].lote.cobertura || null).slice(0, 300));
await limpar();
r = await gerar("s.gerarFlashcardsDeDoc(ids.d[0], 3)");
ok("flashcards: o sumário também não vai, e o material não é cortado no começo: 3 partes de até 24 mil (Onda 4; eram 6.000)", geradores().length === 3 && semSum() && geradores().every((x) => x.conteudo.length <= 24100) && new Set(geradores().map((x) => x.conteudo.slice(0, 80))).size === 3, `${geradores().length} pedido(s) geradores + ${pedidos.length - geradores().length} de revisão`);

// 1b. Com tópico: as seções que falam dele; o detalhe do lote (botão «i», #186) diz a cobertura.
await limpar();
await p.evaluate(() => { window.__lote = window.app.store.iniciarLoteGeracao("do tópico Usucapião"); });
r = await gerar("s.gerarQuestoesDeEscopo(s.resolverEscopo({ topicoIds: [ids.usu] }), 3)");
await p.evaluate(() => window.app.store.encerrarLoteGeracao());
const posU = (r.qs || []).map((q) => onde(q.t));
// Contrato da frente 64 (D-64a, substitui o do #186): SÓ as seções que falam do tópico vão no pedido. Antes,
// o espaço que sobrava até 24 mil era completado com outras seções, e a IA simulada cobrava das seções 1.1–1.5.
const genU = (geradores()[0] || { conteudo: "" }).conteudo;
ok("tópico: as 3 seções que falam dele (61 a 63 de 100) vão no pedido à IA", (genU.match(/A usucapião aparece nesta seção/g) || []).length === 3 && posU.length === 3, `${(genU.match(/A usucapião aparece nesta seção/g) || []).length} seções · posições das questões: ${posU.map((x) => x + "%").join(", ")}`);
const secU = [...new Set(genU.match(/\[Seção: [^\]]+\]/g) || [])];
ok("tópico (D-64a): nenhuma seção de fora no pedido, e as questões saem de 60–63%", secU.length === 3 && posU.every((x) => x >= 60 && x <= 63), `${secU.length} seções: ${secU.join(" ")}`);
await p.evaluate(() => window.app.navigate("pratica", { lote: window.__lote, loteRotulo: "do tópico Usucapião" }));
await p.waitForSelector(".lote-banner"); await p.waitForTimeout(400);
if (!(await p.locator(".lote-detalhe").count())) { await p.click('.lote-banner [data-action="lote-toggle-detalhe"]'); await p.waitForSelector(".lote-detalhe"); await p.waitForTimeout(200); }
const faixa = await p.evaluate(() => document.querySelector(".lote-banner").innerText.replace(/\s+/g, " "));
ok("o detalhe do lote diz a cobertura (capítulos usados)", /Cobertura:/.test(faixa) && /Usucapi|Tema|seç|capítul/i.test(faixa), faixa);
for (const [w, h] of [[1366, 860], [390, 844]]) for (const tema of ["claro", "escuro"]) { await p.setViewportSize({ width: w, height: h }); await p.evaluate((x) => window.app.store.setConfig({ tema: x }), tema); await p.waitForTimeout(350); await p.screenshot({ path: `${OUT}/faixa-partes-${w}-${tema}.png` }); }
await p.setViewportSize({ width: 1366, height: 860 }); await p.evaluate(() => window.app.store.setConfig({ tema: "claro" }));

// 2. Lotes seguidos: andam pelo material (seções ainda não usadas primeiro), sem questão repetida.
await limpar();
const todas = []; const LOTES = 5; const inicios = [];
for (let l = 0; l < LOTES; l++) { const x = await gerar("s.gerarQuestoesDeDoc(ids.d[0], 5)"); todas.push(...(x.qs || [])); const g = geradores()[0]; const f1 = g && (g.conteudo.match(/O instituto [^.]*\./) || [""])[0]; inicios.push(f1 ? onde(f1) : -1); }
ok(`${LOTES} lotes de 5: 25 questões, nenhuma repetida`, todas.length === 25 && new Set(todas.map((q) => q.t)).size === 25, `${todas.length} questões, ${new Set(todas.map((q) => q.t)).size} pontos`);
ok("cada lote seguinte começa mais adiante no material (seções ainda não usadas)", inicios.every((x, i) => i === 0 || x > inicios[i - 1]), `início de cada lote: ${inicios.map((x) => x + "%").join(", ")}`);

const sexto = await gerar("s.gerarQuestoesDeDoc(ids.d[0], 5)");
ok("sexto lote: nenhuma repetida e completa com novas frases", sexto.qs.length === 5 && new Set([...todas, ...sexto.qs].map((q) => q.t)).size === 30, `${sexto.qs.length} novas · ${sexto.janela.slice(0, 120)}`);

// 3. A IA insiste numa questão que já existe.
const doc2 = await p.evaluate(([c, t]) => { const s = window.app.store, d = s.addDocumento({ titulo: "Curto", texto: c, topicoId: t }); return (d && d.id) || d; }, [CORPO.slice(0, 5000), ids.tops[4]]);
await limpar();
r = await gerar(`s.gerarQuestoesDeDoc("${doc2}", 2)`); const ja = r.qs.map((q) => q.t);
fixa = ja[0];
r = await gerar(`s.gerarQuestoesDeDoc("${doc2}", 1)`);
ok("questão igual a uma guardada não é gravada, e o app diz por quê", !(r.qs || []).length && /repetida/.test(r.janela), r.janela.slice(0, 220));
ok("o pedido diz à IA os pontos já cobrados por questões do próprio app", /Já existem questões sobre os pontos abaixo/.test(pedidos[0].user) && ja.every((t) => pedidos[0].user.split("Já existem")[1].includes(t.match(/^O instituto (\S+)/)[1])));
fixa = null;

// 4. Prova guardada no app e presente no material, sem marca nenhuma; e nunca na lista de pontos (D5).
await limpar();
const doc3 = await p.evaluate(([c, q, t]) => { const s = window.app.store; s.addQuestao({ ...q, gabarito: 0, topicoId: t, selo: "oficial", banca: "XYZ" }); const d = s.addDocumento({ titulo: "Com prova solta", texto: c, topicoId: t }); return (d && d.id) || d; }, [`${CORPO.slice(0, 2500)}\n${PROVA.enunciado}\n${PROVA.alternativas.join("\n")}\n${CORPO.slice(2500, 5000)}`, PROVA, ids.tops[5]]);
await p.evaluate(() => { window.__retirou = 0; window.addEventListener("mentor:retirou-prova", () => { window.__retirou++; }); });
r = await gerar(`s.gerarQuestoesDeDoc("${doc3}", 2)`);
// Frente 72: o aviso não trava mais a geração (era a janela «Retirei questões de prova»).
ok("prova guardada, sem marcas no material: não vai à IA, e o aviso aparece sem travar", (await p.evaluate(() => window.__retirou)) === 1 && !/Retirei questões de prova/.test(r.janela) && pedidos.length > 0 && !pedidos.some((x) => /Antônio|Beatriz|desde a origem/.test(x.user)) && pedidos[0].conteudo.length > 4000, `${pedidos.length} pedido(s)`);

// 5. A IA cai no meio: as prontas não se perdem, e o app não insiste nas outras partes.
// Desde o #186 são 2 chamadas por lote (geradora + revisora): não há «terceira parte».
// Onda 5: o sistema insiste sozinho antes de desistir; aqui, com esperas curtas.
await p.evaluate(() => { window.app.store.get().config._esperasInsistir = [100, 100]; });
await limpar(); falharNo = 1;
r = await gerar("s.gerarQuestoesDeDoc(ids.d[1], 5)");
ok("a IA geradora cai: a janela diz que o serviço está fora do ar (ou sobrecarregado) e nada é gravado", !(r.qs || []).length && /sobrecarregad|fora do ar/.test(r.janela) && /Nada foi gravado ainda/.test(r.janela), `${(r.qs || []).length} · ${r.janela.slice(0, 160)}`);
await limpar(); falharNo = 2;
r = await gerar("s.gerarQuestoesDeDoc(ids.d[1], 5)");
ok("só a revisora cai: as questões geradas não se perdem", (r.qs || []).length === 5, `${(r.qs || []).length}`);
falharNo = 0;
ok("sem erro de JavaScript", !erros.length, erros.join(" | "));
await ctx.close();
const f = res.filter((l) => l.startsWith("FALHA")).length; const fim = `\n${res.length - f} OK, ${f} FALHA`; console.log(fim);
fs.writeFileSync(`${OUT}/e2e-partes-material.txt`, res.join("\n") + fim); process.exit(f ? 1 : 0);

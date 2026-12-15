// Frente 61 (Etapa A) — consistência do resumo pela IA (Node, IA SIMULADA por fetch local).
// R1: perguntas numa seção única (pedido sem contradição + juntarPerguntas, inclusive a reserva);
// R2/R3: regra (1) sem «o material não trata disso» e com o reforço do artigo;
// R4: formas pedidas e não entregues (formasNaoEntregues + linha no relatório, fora do HTML).
// Fixtures reais: respostas da IA gravadas na frente 60 (§12): C6 (5 formas) e C7 (3 partes).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
if (!globalThis.localStorage) { const m = new Map(); globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; }
const { sintetizarResumo, limparHTMLResumo, juntarPerguntas, formasNaoEntregues, FORMAS_RESUMO } = await import("../src/ia-provider.js");

let falhas = 0;
const ok = (c, msg) => { if (!c) { falhas++; console.log("FALHA:", msg); } };
const FIX = path.join(AQUI, "fixtures-office", "complementos");
const fx = (n) => fs.readFileSync(path.join(FIX, n), "utf8");
const FONTE = fx("fonte-clausula-penal.txt");
const FONTE_LONGA = Array.from({ length: 14 }, (_, i) => `Parte ${i + 1}.\n\n${FONTE}`).join("\n\n");
const TIT = /<h3\b[^>]*>[^<]*Perguntas para se testar[^<]*<\/h3>/gi;
const nTit = (h) => (String(h).match(TIT) || []).length;

// ---- IA simulada: responde a fila (ou a última resposta) e guarda os pedidos
let fila = [], ultima = "<p>ok</p>";
const pedidos = [];
globalThis.fetch = async (url, op) => {
  const c = JSON.parse(op.body), t = (x) => (x && x.parts ? x.parts.map((p) => p.text || "").join("") : "");
  pedidos.push({ system: t(c.systemInstruction || c.system_instruction), user: (c.contents || []).map(t).join("\n") });
  const texto = fila.length ? fila.shift() : ultima;
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: texto }], role: "model" }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 } }), { status: 200, headers: { "content-type": "application/json" } });
};
const CFG = { iaProvider: "gemini", iaKey: "chave-ficticia-de-teste", iaModelo: "" };

// ---- R1: pedido sem contradição (várias partes) e regra própria por parte
for (const prof of ["explicativo", "completo"]) {
  pedidos.length = 0; fila = [];
  await sintetizarResumo(CFG, { texto: FONTE_LONGA, contexto: "teste", profundidade: prof, forma: ["quadros", "perguntas"] });
  ok(pedidos.length > 1, `${prof}: há várias partes (${pedidos.length})`);
  ok(pedidos.every((p) => !p.user.includes("NÃO inclua perguntas")), `${prof}: nenhuma parte recebe «NÃO inclua perguntas»`);
  ok(pedidos.every((p) => !(p.user.includes("Feche com uma seção <h3>Perguntas para se testar</h3> com 5 a 10") )), `${prof}: a regra de 5 a 10 perguntas não vai em resumo de várias partes`);
  ok(pedidos.every((p) => p.user.includes("2 a 4 perguntas de recuperação ativa sobre ESTA parte")), `${prof}: cada parte pede 2 a 4 perguntas da parte`);
}
{ // parte única: a regra normal, no formato novo (D-61b)
  pedidos.length = 0; fila = [];
  await sintetizarResumo(CFG, { texto: FONTE, contexto: "teste", profundidade: "equilibrado", forma: ["perguntas"] });
  ok(pedidos.length === 1, "parte única: um pedido");
  ok(pedidos[0].user.includes("5 a 10 perguntas de recuperação ativa, numa única <ol>") && pedidos[0].user.includes("<li><b>Pergunta?</b> Resposta.</li>"), "parte única: formato pergunta + resposta no mesmo item");
  ok(!pedidos[0].user.includes("2 a 4 perguntas"), "parte única: sem a regra por parte");
}

// ---- R1: juntarPerguntas
const secao = (qs) => `<h3>Perguntas para se testar</h3><ol>${qs.map((q) => `<li><b>${q}?</b> Resposta ${q}.</li>`).join("")}</ol>`;
for (const n of [1, 2, 3]) { // formato novo: itens em ordem, sem perda nem repetição
  const partes = Array.from({ length: n }, (_, i) => `<h3>Tema ${i + 1}</h3><p>Texto ${i + 1}.</p>${secao([`Q${i + 1}a`, `Q${i + 1}b`])}`);
  const out = juntarPerguntas(partes);
  ok(nTit(out) === 1, `junção ${n} parte(s): uma seção`);
  ok(/<h3>Perguntas para se testar<\/h3><ol>(?:<li>[\s\S]*?<\/li>)+<\/ol>$/.test(out), `junção ${n} parte(s): seção no fim, numa <ol> só`);
  const ordem = [...out.matchAll(/<li><b>(Q\d[ab])\?/g)].map((m) => m[1]);
  ok(JSON.stringify(ordem) === JSON.stringify(partes.flatMap((_, i) => [`Q${i + 1}a`, `Q${i + 1}b`])), `junção ${n} parte(s): itens em ordem, sem perda nem repetição: ${ordem}`);
  for (let i = 1; i <= n; i++) ok(out.includes(`<h3>Tema ${i}</h3><p>Texto ${i}.</p>`), `junção ${n} parte(s): o resto da parte ${i} fica`);
}
{ // conteúdo depois da seção (outro <h3>) fica; título com variação é reconhecido
  const p1 = `<h3>A</h3><p>a</p><h3>PERGUNTAS PARA SE TESTAR (parte 1)</h3><ol><li><b>Q1?</b> R1.</li></ol><h3>Depois</h3><p>fica aqui</p>`;
  const p2 = `<h3>B</h3><p>b</p><h3><b>Perguntas para se testar</b></h3><ol><li><b>Q2?</b> R2.</li></ol>`;
  const out = juntarPerguntas([p1, p2]);
  ok(nTit(out) === 1 && !/PERGUNTAS PARA SE TESTAR \(parte 1\)/.test(out) && !out.includes("<h3><b>Perguntas"), "variação de título reconhecida e retirada");
  ok(out.indexOf("<h3>Depois</h3><p>fica aqui</p>") > -1 && out.indexOf("<h3>Depois</h3>") < out.indexOf("<h3>Perguntas"), "conteúdo depois da seção fica no lugar");
  ok(/<ol><li><b>Q1\?<\/b> R1\.<\/li><li><b>Q2\?<\/b> R2\.<\/li><\/ol>$/.test(out), "itens das duas partes numa <ol>");
}
{ // reserva: parte sem <ol> e parte sem seção; item com lista aninhada
  const pa = `<h3>A</h3><p>a</p><h3>Perguntas para se testar</h3><p>1. Q1? R1. 2. Q2? R2.</p>`;
  const pb = `<h3>B</h3><p>b, sem perguntas</p>`;
  const pc = `<h3>C</h3><h3>Perguntas para se testar</h3><ol><li><b>Q3?</b> R3:<ul><li>x</li><li>y</li></ul></li><li><b>Q4?</b> R4.</li></ol>`;
  const out = juntarPerguntas([pa, pb, pc]);
  ok(nTit(out) === 1, "reserva: uma seção só");
  ok(out.includes("<p>1. Q1? R1. 2. Q2? R2.</p>"), "reserva: bloco fora do formato entra inteiro");
  ok(out.includes("<h3>B</h3><p>b, sem perguntas</p>"), "reserva: parte sem seção fica igual");
  ok(out.includes("<li><b>Q3?</b> R3:<ul><li>x</li><li>y</li></ul></li><li><b>Q4?</b> R4.</li>"), "lista aninhada dentro de um item fica inteira");
  ok(out.indexOf("<p>1. Q1?") < out.indexOf("<li><b>Q3?"), "reserva: ordem das partes mantida");
}
ok(juntarPerguntas(["<h3>A</h3><p>a</p>", "<p>b</p>"]) === "<h3>A</h3><p>a</p><p>b</p>", "sem nenhuma seção: só junta as partes");
{ // C7 real (frente 60): formato antigo nas 3 partes → reserva; uma seção, as 15 perguntas, nada perdido
  const partes = [1, 2, 3].map((i) => limparHTMLResumo(fx(`real-c7-parte${i}.html`)));
  const antes = partes.reduce((a, p) => a + nTit(p), 0);
  const out = juntarPerguntas(partes);
  ok(antes === 3 && nTit(out) === 1, `C7 real: ${antes} seções viram ${nTit(out)}`);
  const perguntas = partes.flatMap((p) => { const i = p.search(TIT); const ol = p.slice(i).match(/<ol>([\s\S]*?)<\/ol>/); return [...ol[1].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => m[1].trim()); });
  ok(perguntas.length === 15 && perguntas.every((q) => out.split(q).length === 2), `C7 real: as ${perguntas.length} perguntas aparecem uma vez cada`);
  ok(out.lastIndexOf("<h3>Perguntas para se testar</h3>") > out.lastIndexOf("<h3>", out.lastIndexOf("<h3>Perguntas para se testar</h3>") - 1), "C7 real: a seção é a última");
}
{ // pelo caminho inteiro: sintetizarResumo com o C7 real → uma seção, antes do rodapé dos citados
  pedidos.length = 0; fila = [1, 2, 3].map((i) => fx(`real-c7-parte${i}.html`));
  const r = await sintetizarResumo(CFG, { texto: FONTE_LONGA + "\n\nLei 10.406/2002.", contexto: "teste", profundidade: "completo", forma: ["quadros", "perguntas"] });
  ok(pedidos.length === 3, `sintetizar C7 real: 3 partes (${pedidos.length})`);
  ok(nTit(r.html) === 1, "sintetizar C7 real: uma seção no HTML final");
  const iRod = r.html.indexOf("<p><i>Citados no material");
  ok(iRod < 0 || r.html.indexOf("<h3>Perguntas para se testar</h3>") < iRod, "sintetizar C7 real: a seção fica antes do rodapé dos citados");
}
{ // parte única: estrutura não muda
  pedidos.length = 0; fila = [secao(["Q1", "Q2"]) + "<p>depois</p>"];
  const r = await sintetizarResumo(CFG, { texto: FONTE, contexto: "teste", profundidade: "equilibrado", forma: ["perguntas"] });
  ok(r.html.startsWith(limparHTMLResumo(secao(["Q1", "Q2"]) + "<p>depois</p>")), "parte única: o HTML sai como a limpeza deixa, sem junção");
}

// ---- R2 e R3: regra (1)
{
  pedidos.length = 0; fila = [];
  await sintetizarResumo(CFG, { texto: FONTE, contexto: "teste", profundidade: "equilibrado", forma: [] });
  const sys = pedidos[0].system;
  ok(!sys.includes("o material não trata disso"), "R2: a regra (1) não manda mais dizer «o material não trata disso»");
  ok(sys.includes("não afirme que o material não trata, não detalha ou não menciona algo"), "R2: a regra (1) proíbe afirmar ausência");
  ok(sys.includes("Se um complemento citar um artigo do material, a regra desse artigo aparece também na camada principal"), "R3: reforço do artigo na camada principal");
}

// ---- R4: formas pedidas e não entregues
{ // reforço no pedido só com 3 formas ou mais
  const reforco = "Inclua TODAS as formas acima; confira antes de terminar.";
  for (const [formas, quer] of [[["quadros", "exemplos"], false], [["quadros", "exemplos", "pegadinhas"], true], [Object.keys(FORMAS_RESUMO), true]]) {
    pedidos.length = 0; fila = [];
    await sintetizarResumo(CFG, { texto: FONTE, contexto: "teste", profundidade: "equilibrado", forma: formas });
    ok(pedidos[0].user.includes(reforco) === quer, `R4: reforço ${quer ? "presente" : "ausente"} com ${formas.length} formas`);
  }
}
{ // reconhecimento de cada forma no HTML pós-processado
  const tudo = limparHTMLResumo(`<h3>T</h3><table><tr><th>a</th></tr></table><aside><b>Exemplo:</b> x</aside><blockquote><b>Importante:</b> y</blockquote><aside><b>Mnemônico:</b> z</aside><h3>Perguntas para se testar</h3><ol><li><b>Q?</b> R.</li></ol>`);
  ok(formasNaoEntregues(tudo, Object.keys(FORMAS_RESUMO)).length === 0, "R4: as 5 formas reconhecidas (Importante: conta como pegadinha)");
  ok(JSON.stringify(formasNaoEntregues(limparHTMLResumo("<h3>T</h3><p>x</p>"), Object.keys(FORMAS_RESUMO))) === JSON.stringify(Object.keys(FORMAS_RESUMO)), "R4: nada entregue, todas faltam");
  ok(formasNaoEntregues(limparHTMLResumo("<aside><b>Atenção:</b> isto não é pegadinha</aside>"), ["pegadinhas"]).length === 1, "R4: «Atenção» dentro de complemento não conta como pegadinha");
  ok(formasNaoEntregues(limparHTMLResumo("<p><b>Exemplo:</b> solto</p>"), ["exemplos"]).length === 1, "R4: «Exemplo» fora do complemento não conta");
}
{ // C6 real (5 formas): falta «Quadros comparativos»; linha no relatório, fora do HTML
  pedidos.length = 0; fila = [fx("real-c6-cinco-formas.html")];
  const r = await sintetizarResumo(CFG, { texto: FONTE, contexto: "teste", profundidade: "equilibrado", forma: ["quadros", "exemplos", "pegadinhas", "perguntas", "mnemonicos"] });
  const linha = (r.relatorio.linhas || []).find((l) => l.startsWith("Formas pedidas que a IA não entregou"));
  ok(linha === "Formas pedidas que a IA não entregou: Quadros comparativos. Gere de novo ou acrescente à mão, se precisar.", "R4 C6 real: linha com «Quadros comparativos»: " + linha);
  ok(!r.html.includes("Formas pedidas que a IA não entregou"), "R4 C6 real: a linha não entra no HTML da página (nem na impressão)");
  pedidos.length = 0; fila = [limparHTMLResumo(`<h3>T</h3><table><tr><th>a</th></tr></table>`)];
  const r2 = await sintetizarResumo(CFG, { texto: FONTE, contexto: "teste", profundidade: "equilibrado", forma: ["quadros"] });
  ok(!(r2.relatorio.linhas || []).some((l) => l.startsWith("Formas pedidas")), "R4: tudo entregue, sem linha");
}

console.log(falhas ? `teste-resumo-perguntas: ${falhas} falha(s)` : "teste-resumo-perguntas: ok");
process.exit(falhas ? 1 : 0);

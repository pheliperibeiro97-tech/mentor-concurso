// Etapa 5 (§12–§13) — complementos da IA: testes unitários (Node, IA SIMULADA por fetch local).
// T1: o pedido nas 4 profundidades (regras R1–R5 e a meta configurada); T2: limpeza do <aside>;
// T3/T4: conferidor de origem (HEURÍSTICO) sobre fixtures sintéticas passadas por sintetizarResumo;
// T5: o conferidor sobre os dois resumos reais de 15/12 (formato antigo); marcadores e regra (§13.4).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
if (!globalThis.localStorage) { const m = new Map(); globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; }
const { sintetizarResumo, limparHTMLResumo, complementosDaIA, PROFUNDIDADES_RESUMO, FORMAS_RESUMO } = await import("../src/ia-provider.js");
const { marcarComplementos, semComplementos, comRegraComplemento, MARCA_INI, MARCA_FIM, REGRA_COMPLEMENTO } = await import("../src/complementos.js");
const { comFormulasTex, linhasDeHTML } = await import("../src/questoes-reais.js");
const { conferirOrigem } = await import("./conferir-origem-resumo.mjs");

let falhas = 0;
const ok = (c, msg) => { if (!c) { falhas++; console.log("FALHA:", msg); } };
const FIX = path.join(AQUI, "fixtures-office", "complementos");
const FONTE = fs.readFileSync(path.join(FIX, "fonte-clausula-penal.txt"), "utf8");
const fx = (n) => fs.readFileSync(path.join(FIX, n + ".html"), "utf8");

// ---- IA simulada: guarda os pedidos e responde com o texto da vez
let resposta = "<p>ok</p>";
const pedidos = [];
globalThis.fetch = async (url, op) => {
  const corpo = JSON.parse(op.body);
  const txt = (x) => (x && x.parts ? x.parts.map((p) => p.text || "").join("") : "");
  pedidos.push({ system: txt(corpo.systemInstruction || corpo.system_instruction), user: (corpo.contents || []).map(txt).join("\n") });
  const body = JSON.stringify({ candidates: [{ content: { parts: [{ text: resposta }], role: "model" }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10, totalTokenCount: 20 } });
  return new Response(body, { status: 200, headers: { "content-type": "application/json" } });
};
const CFG = { iaProvider: "gemini", iaKey: "chave-ficticia-de-teste", iaModelo: "" };

// ---- T1: pedido nas quatro profundidades (fonte sintética de ~20 mil caracteres, por repetição)
const FONTE_LONGA = Array.from({ length: 14 }, (_, i) => `Parte ${i + 1}.\n\n${FONTE}`).join("\n\n");
ok(FONTE_LONGA.length > 19000 && FONTE_LONGA.length < 23000, "fonte longa com ~20 mil caracteres: " + FONTE_LONGA.length);
const metas = {};
for (const prof of ["rapida", "equilibrado", "explicativo", "completo"]) {
  pedidos.length = 0;
  await sintetizarResumo(CFG, { texto: FONTE_LONGA, contexto: "teste", profundidade: prof, forma: ["pegadinhas"] });
  ok(pedidos.length >= 1, prof + ": houve pedido");
  const sys = pedidos[0].system, us = pedidos.map((p) => p.user).join("\n");
  ok(sys.includes("(1) DUAS CAMADAS") && sys.includes("<aside>"), prof + ": R1 no system");
  ok(sys.includes("a exceção principal") && !sys.includes("a exceção que mais cai"), prof + ": R5 (grifo sem frequência)");
  ok(us.includes("dizendo qual é a confusão possível") && us.includes("Não afirme frequência"), prof + ": R4 no pedido");
  ok(!us.includes("as bancas costumam trocar") && !sys.includes("as bancas costumam trocar"), prof + ": frase antiga das bancas ausente");
  const regraComp = { rapida: "nenhum <aside>", equilibrado: "no máximo um <aside> por seção", explicativo: "um <aside> com <b>Por quê:</b>", completo: "curtos, só nos pontos difíceis" }[prof];
  ok(us.includes(regraComp), prof + ": regra de complemento da profundidade (R2)");
  // D-5m (§18): só quatro rótulos; nada do material em <aside>; Atenção só em <blockquote>
  ok(sys.includes("<b>Por quê:</b>, <b>Exemplo:</b>, <b>Contexto:</b> ou <b>Mnemônico:</b> (só esses rótulos"), prof + ": D-5m rótulos: Por quê, Exemplo, Contexto, Mnemônico");
  ok(!/<b>Para entender:<\/b>|<b>Para lembrar:<\/b>/.test(sys + us), prof + ": D-5m «Para entender»/«Para lembrar» fora do pedido");
  ok(sys.includes("Nenhuma regra, requisito, exceção, prazo ou artigo do material fica dentro de <aside>"), prof + ": D-5m material fora do <aside>");
  ok(sys.includes("nunca <b>Atenção:</b> nem <b>Importante:</b> em <aside>") && sys.includes("nunca vai em <aside>"), prof + ": D-5m Atenção nunca em <aside>");
  ok(us.includes("cada uma em <blockquote> começando com <b>Atenção:</b> (nunca em <aside>)"), prof + ": D-5m pegadinhas em <blockquote>");
  // Frente 60 (P5, D-5o): pegadinha compara só o que está no conteúdo; termo consagrado pode; o de fora vai para «Contexto»
  ok(us.includes("Cada pegadinha compara pontos que ESTÃO no conteúdo") && us.includes("pode usar o nome técnico consagrado") && us.includes("não entra no <blockquote> de Atenção; a pegadinha clássica do tema que o conteúdo não traz também vale e vai, sinalizada, num complemento <aside> com <b>Contexto:</b>"), prof + ": P5 regra da forma «Pegadinhas» (Onda 4, 2.11: a clássica do tema entra, sinalizada)");
  ok(sys.includes("ela compara só o que ESTÁ no conteúdo") && sys.includes("não entra nela (se ajudar, vai num <aside> com <b>Contexto:</b>)"), prof + ": P5 restrição na regra (5), a caixa Atenção");
  // Frente 60 (P6): com mais de uma parte, cada pedido avisa que a IA vê só aquela parte
  const aviso = "Você vê só esta parte do material: não afirme que o material não trata de um assunto";
  if (pedidos.length > 1) ok(pedidos.every((p) => p.user.includes(aviso)), prof + ": P6 aviso de visão parcial em todas as " + pedidos.length + " partes");
  else ok(!us.includes(aviso), prof + ": P6 sem aviso de visão parcial quando há uma parte só");
  // meta configurada pelo app: soma das metas dos pedidos (o tamanho do pedaço lido varia por nível)
  metas[prof] = pedidos.reduce((a, p) => a + +(((p.user.match(/(?:cerca de|NO MÁXIMO) (\d+) palavras/) || [])[1]) || 0), 0);
}
ok(metas.rapida < metas.equilibrado && metas.equilibrado < metas.explicativo && metas.explicativo < metas.completo, "meta configurada cresce com a profundidade: " + JSON.stringify(metas));
{ // D-5m: forma «Mnemônicos» usa o rótulo próprio
  pedidos.length = 0;
  await sintetizarResumo(CFG, { texto: FONTE, contexto: "teste", profundidade: "equilibrado", forma: ["mnemonicos"] });
  const us = pedidos.map((p) => p.user).join("\n");
  ok(us.includes("dentro de <aside>, começando com <b>Mnemônico:</b>") && !us.includes("<b>Para lembrar:</b>"), "D-5m: Mnemônicos com <b>Mnemônico:</b>");
}
{ // D-5m: conferidor — rótulos fora dos quatro, dentro do complemento, viram achado (d)
  const tipoD = (h) => conferirOrigem(h, FONTE).achados.filter((x) => x.tipo === "d").map((x) => x.termo);
  const base = (r) => `<p>A cláusula penal é pacto acessório.</p><blockquote class="rt-complemento"><p><b>${r}:</b> texto</p></blockquote>`;
  for (const r of ["Por quê", "Exemplo", "Contexto", "Mnemônico"]) ok(tipoD(base(r)).length === 0, `D-5m conferidor: «${r}» aceito`);
  for (const r of ["Para lembrar", "Para entender", "Atenção"]) ok(tipoD(base(r)).some((t) => t.startsWith("complemento sem rótulo")), `D-5m conferidor: «${r}» em complemento vira achado (d)`);
}
console.log("T1 metas configuradas (o que o app PEDE, não o que a IA devolve):", JSON.stringify(metas));

// ---- T2: limpeza do <aside>
{
  const h = limparHTMLResumo('<h3>A</h3><p>x <mark>um</mark></p><aside><b>Por quê:</b> razão <mark>grifo</mark></aside><blockquote><b>Atenção:</b> y</blockquote><aside><ul><li><b>Exemplo:</b> z</li></ul></aside><aside>  </aside><aside><p></p></aside>');
  ok((h.match(/<blockquote class="rt-complemento">/g) || []).length === 2, "T2: 2 complementos (vazios somem)");
  ok(/<blockquote class="rt-complemento"><p><b>Por quê:<\/b> razão grifo<\/p><\/blockquote>/.test(h), "T2: texto embrulhado em <p>, grifo tirado do complemento");
  ok(/<blockquote class="rt-complemento"><ul><li><b>Exemplo:<\/b> z<\/li><\/ul><\/blockquote>/.test(h), "T2: lista dentro do complemento preservada");
  ok(/<blockquote class="rt-callout"><b>Atenção:<\/b> y<\/blockquote>/.test(h), "T2: Destaque intacto");
  ok(!/<aside/i.test(h), "T2: nenhum <aside> sobra");
  ok((h.match(/<mark/g) || []).length === 1, "T2: grifo só na camada do material");
  ok(complementosDaIA("<p>sem aside</p>") === "<p>sem aside</p>", "T2: sem <aside>, nada muda");
}

// ---- marcadores e regra (§13.4)
{
  const html = '<p>Material A.</p><blockquote class="rt-complemento"><p><b>Por quê:</b> só no complemento XYZ.</p></blockquote><p>Material B.</p>';
  const m = marcarComplementos(html);
  ok(m.includes(`<p>${MARCA_INI}</p><blockquote>`) && m.includes(`</blockquote><p>${MARCA_FIM}</p>`) && !m.includes("rt-complemento"), "marcarComplementos põe os marcadores");
  const lin = comFormulasTex(html, linhasDeHTML);
  ok(lin.includes(MARCA_INI) && lin.includes("XYZ") && lin.includes(MARCA_FIM), "comFormulasTex (todos os caminhos paraIA) leva o complemento marcado");
  const s = semComplementos(lin);
  ok(!s.includes("XYZ") && s.includes("Material A") && s.includes("Material B"), "semComplementos tira só o complemento");
  // parecer §15: trecho de busca cortado no meio de um complemento
  const { fecharMarcas } = await import("../src/complementos.js");
  const meioIni = "XYZ do complemento " + MARCA_FIM + " Material A";
  const meioFim = "Material B " + MARCA_INI + " XYZ cortado…";
  ok(semComplementos(meioIni).trim() === "Material A", "trecho que começa no meio do complemento: sai só o material — " + JSON.stringify(semComplementos(meioIni)));
  ok(semComplementos(meioFim).trim() === "Material B", "trecho que termina no meio do complemento: sai só o material — " + JSON.stringify(semComplementos(meioFim)));
  ok(fecharMarcas(meioIni).startsWith(MARCA_INI) && fecharMarcas(meioFim).endsWith(MARCA_FIM), "fecharMarcas completa os marcadores que o corte levou");
  ok(fecharMarcas("só material") === "só material" && fecharMarcas(lin) === lin, "fecharMarcas não mexe em texto sem marcador nem em marcadores já fechados");
  ok(comRegraComplemento("SYS", lin).endsWith(REGRA_COMPLEMENTO), "regra acrescentada quando há marcador");
  ok(comRegraComplemento("SYS", "texto comum") === "SYS", "sem marcador, system intacto");
  ok(marcarComplementos("<p>nada</p>") === "<p>nada</p>", "sem complemento, HTML intacto");
}

// ---- T3/T4: fixtures sintéticas pelo caminho de sintetizarResumo (limpeza + relatório) + conferidor
const ESPERADO = {
  "rapida-boa": { prof: "rapida", achados: [], complementos: 0 },
  "equilibrado-bom": { prof: "equilibrado", achados: [], complementos: 1 },
  "explicativo-bom": { prof: "explicativo", achados: [], complementos: 3, termosEmComplemento: ["ordem pública", "doutrina"] },
  "completo-bom": { prof: "completo", achados: [], complementos: 1 },
  "equilibrado-ruim": { prof: "equilibrado", achados: ["b:bancas costumam", "c:art. 420"], complementos: 0 },
  "explicativo-ruim": { prof: "explicativo", achados: ["a:ordem pública", "d"], complementos: 0 },
  // Frente 60 (P5): Destaque «Atenção» (camada do material) com artigo que a fonte não traz → achado (c) que já existe
  "pegadinha-ruim": { prof: "equilibrado", achados: ["c:art. 233"], complementos: 0 },
  // Frente 61 (R2): complemento que afirma ausência no material → achado (e)
  "ausencia-ruim": { prof: "equilibrado", achados: ["e:material não detalha"], complementos: 1 },
  // Frente 61 (R3): artigo da fonte citado só no complemento → achado (f)
  "artigo-so-no-complemento": { prof: "equilibrado", achados: ["f:art. 412"], complementos: 1 },
};
const tabela = [];
for (const [nome, esp] of Object.entries(ESPERADO)) {
  resposta = fx(nome);
  const r = await sintetizarResumo(CFG, { texto: FONTE, contexto: "teste", profundidade: esp.prof, forma: ["pegadinhas"] });
  const c = conferirOrigem(r.html, FONTE);
  const got = c.achados.map((a) => (a.tipo === "d" ? "d" : `${a.tipo}:${a.termo}`)).sort();
  ok(JSON.stringify(got) === JSON.stringify([...esp.achados].sort()), `T4 ${nome}: achados ${JSON.stringify(got)} (esperado ${JSON.stringify(esp.achados)})`);
  ok(c.complementos === esp.complementos, `T4 ${nome}: ${c.complementos} complementos (esperado ${esp.complementos})`);
  if (esp.termosEmComplemento) ok(JSON.stringify(c.termosEmComplemento) === JSON.stringify(esp.termosEmComplemento), `T4 ${nome}: termos contados no complemento ${JSON.stringify(c.termosEmComplemento)}`);
  const linhaRel = (r.relatorio.linhas || []).some((l) => /Complemento da IA · confira/.test(l));
  ok(linhaRel === esp.complementos > 0, `T4 ${nome}: linha do «Como este resumo foi feito» ${linhaRel ? "presente" : "ausente"}`);
  tabela.push({ fixture: nome, achados: got, complementos: c.complementos, rotulos: c.rotulos, termosEmComplemento: c.termosEmComplemento, linhaNoRelatorio: linhaRel });
}
console.log("T4", JSON.stringify(tabela));

// ---- T5: os dois resumos reais de 15/12 (formato antigo, sem complementos)
const REAL = path.join(AQUI, "..", "..", "RECONSTRUCAO", "59_AUDITORIA_CADERNO_RESUMOS", "etapa-5-resumos", "ia-real", "html-guardado");
if (fs.existsSync(REAL)) {
  const ex = conferirOrigem(fs.readFileSync(path.join(REAL, "resumo-explicativo-t1.html"), "utf8"), FONTE);
  const eq = conferirOrigem(fs.readFileSync(path.join(REAL, "resumo-equilibrado-t1.html"), "utf8"), FONTE);
  const t = (c) => c.achados.map((a) => `${a.tipo}:${a.termo}`);
  ok(t(ex).includes("a:ordem pública") && t(ex).includes("b:bancas adoram"), "T5 Explicativo real: aponta «ordem pública» e «bancas adoram» — " + JSON.stringify(t(ex)));
  ok(t(eq).includes("b:bancas costumam"), "T5 Equilibrado real: aponta «bancas costumam» — " + JSON.stringify(t(eq)));
  console.log("T5", JSON.stringify({ explicativo: t(ex), equilibrado: t(eq) }));
} else console.log("T5: pasta dos resumos reais ausente nesta máquina (pulado)");

void PROFUNDIDADES_RESUMO; void FORMAS_RESUMO;
if (falhas) { console.log(`teste-complementos: ${falhas} falha(s)`); process.exit(1); }
console.log("teste-complementos: ok");

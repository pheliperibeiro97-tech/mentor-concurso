// Revisão pela IA que CORRIGE (Onda 2, src/revisao-ia.js e revisarECorrigir no ia-provider), com a IA simulada.
// Cobre: divisão em pedidos (nada fica de fora por tamanho), os três vereditos, correção malformada,
// item sem parecer, porquês que acompanham a alternativa no embaralhamento, flashcards e o texto do lote.
// Uso: node dev/teste-revisao-ia.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

const aqui = dirname(fileURLToPath(import.meta.url));
const imp = (f) => import(pathToFileURL(resolve(aqui, "..", f)).href);
const R = await imp("src/revisao-ia.js");
const Q = await imp("src/questoes-conferencia.js");
const IA = await imp("src/ia-provider.js");
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };

const questao = (i, extra = {}) => ({
  enunciado: `Pergunta ${i} sobre o prazo decadencial do vício oculto?`,
  alternativas: [`Noventa dias da evidência do defeito (${i})`, `Trinta dias da entrega do produto (${i})`, `Cinco anos do conhecimento do dano (${i})`, `Um ano da assinatura do contrato (${i})`],
  gabarito: 0,
  porques: ["Certa: art. 26, II e § 3º.", "Errada: trinta dias é para não duráveis.", "Errada: cinco anos é fato do produto.", "Errada: não há esse prazo."],
  justificativa: "Produto durável, vício oculto: noventa dias contados da evidência do defeito.",
  trecho: "Tratando-se de vício oculto, o prazo decadencial inicia-se no momento em que ficar evidenciado o defeito.",
  geracao: { nivelPedido: "medio" },
  ...extra,
});

// 1) Pedidos: até 5 itens cada, teto de caracteres, e a parte do material vai uma vez por pedido.
const itens12 = Array.from({ length: 12 }, (_, i) => questao(i, { _parteIdx: i % 2 }));
const peds = R.montarPedidosRevisao(itens12, ["PARTE ZERO do material", "PARTE UM do material"]);
ok(peds.length === 3 && peds.map((p) => p.indices.length).join() === "5,5,2", "12 itens em 3 pedidos de até 5: " + peds.map((p) => p.indices.length));
ok(peds.flatMap((p) => p.indices).join() === itens12.map((_, i) => i).join(), "todos os itens vão a algum pedido, na ordem");
ok(peds.every((p) => (p.user.match(/PARTE ZERO/g) || []).length === 1 && (p.user.match(/PARTE UM/g) || []).length === 1), "cada parte do material vai uma vez por pedido");
const grandes = Array.from({ length: 4 }, (_, i) => questao(i, { justificativa: "x".repeat(20000) }));
const pedsG = R.montarPedidosRevisao(grandes, [], { teto: 45000 });
ok(pedsG.length === 2 && pedsG.flatMap((p) => p.indices).length === 4, "o teto de caracteres divide, e nada fica de fora: " + pedsG.map((p) => p.indices.length));
ok(/"sinais":\["o trecho/.test(R.montarPedidosRevisao([questao(1, { _sinais: ["o trecho indicado não está escrito assim no material"] })], [])[0].user), "os sinais da conferência vão à revisora");
ok(/"certa":true/.test(peds[0].user) && /"porque"/.test(peds[0].user), "a revisora recebe o gabarito e os porquês (confere, não adivinha)");
ok(!/«|»/.test(R.systemRevisao("mc") + R.systemRevisao("ce") + R.systemRevisao("fc")), "prompts da revisão sem aspas angulares");
ok(/NUNCA é motivo de erro/.test(R.systemRevisao("mc")) && /STF e do STJ/.test(R.systemRevisao("mc")), "a revisora resolve pelo direito, não pelo material");
ok(["mc", "ce", "fc"].every((f) => /VIGÊNCIA/.test(R.systemRevisao(f)) && /declarado inconstitucional pelo STF/.test(R.systemRevisao(f)) && /mesmo que o material o transcreva/.test(R.systemRevisao(f))),
  "a revisora confere se o dispositivo ainda vale (regressão real: art. 144, VIII, CPC, ADI 5953)");
// Fundamento trocado (FC7 da IA real: resposta certa, artigo errado) e absoluto indevido (o que a revisão às cegas cobria).
ok(["mc", "ce", "fc"].every((f) => /artigo ou razão trocados é defeito, e o veredito é corrigida/.test(R.systemRevisao(f)) && /Absoluto indevido/.test(R.systemRevisao(f))),
  "a revisão corrige fundamento trocado e absoluto indevido nos três formatos");
ok(R.limparTransitoriosRevisao({ a: 1, _parteIdx: 2 })._parteIdx === undefined && R.limparTransitoriosRevisao({ a: 1 }).a === 1, "limparTransitoriosRevisao mudou para revisao-ia.js");

// 2) Vereditos.
const base = [questao(0), questao(1), questao(2), questao(3), questao(4), questao(5)];
const corrigida = {
  idx: 1, veredito: "corrigida", motivo: "o gabarito estava trocado",
  enunciado: "Pergunta 1 corrigida?",
  alternativas: [
    { texto: "Trinta dias da entrega", certa: false, porque: "não duráveis" },
    { texto: "Noventa dias da evidência", certa: true, porque: "art. 26, II e § 3º" },
    { texto: "Cinco anos do dano", certa: false, porque: "fato do produto" },
    { texto: "Um ano do contrato", certa: false, porque: "não existe" },
  ],
  justificativa: "Noventa dias da evidência do defeito.",
};
const malformada = { idx: 3, veredito: "corrigida", motivo: "x", enunciado: "E?", alternativas: [{ texto: "Só uma", certa: true, porque: "" }], justificativa: "j" };
const pareceres = [
  { idx: 0, veredito: "ok", motivo: "confere com o art. 26" },
  corrigida,
  { idx: 2, veredito: "descartar", motivo: "tema sem resposta segura" },
  malformada,
  { idx: 4, veredito: "ok", motivo: "a" }, { idx: 4, veredito: "ok", motivo: "b" }, // parecer duplicado: não confia
  // idx 5 sem parecer
];
const ap = R.aplicarRevisao(base, pareceres, { formato: "mc", revisados: new Set([0, 1, 2, 3, 4, 5]), sorteio: () => 0.5 });
ok(ap.resumo.confirmadas === 1 && ap.resumo.corrigidas === 1 && ap.resumo.descartadas === 2 && ap.resumo.naoRevisadas === 2, "contagem dos vereditos: " + JSON.stringify(ap.resumo));
ok(ap.itens.length === 4 && ap.descartados.length === 2 && ap.descartados.every((d) => d.tipo === "revisao"), "descartadas saem com tipo revisao");
const conf0 = ap.itens.find((q) => q.enunciado === base[0].enunciado);
ok(conf0.geracao.revisaoIA.status === "confirmada" && conf0.geracao.nivelPedido === "medio", "confirmada mantém o resto da geração");
const corr = ap.itens.find((q) => q.enunciado === "Pergunta 1 corrigida?");
ok(corr && corr.geracao.revisaoIA.status === "corrigida" && corr.alternativas[corr.gabarito] === "Noventa dias da evidência", "corrigida entra com o gabarito novo: " + JSON.stringify(corr && corr.alternativas));
ok(corr && corr.porques[corr.gabarito] === "art. 26, II e § 3º", "o porquê acompanha a alternativa no embaralhamento");
ok(ap.itens.filter((q) => q.geracao.revisaoIA.status === "nao_revisada").length === 2, "duplicado e sem parecer ficam como não revisados");
ok(ap.itens.every((q) => !("_sinais" in q) && !("_parteIdx" in q)), "campos transitórios saem antes de gravar");
const semRev = R.aplicarRevisao(base, [], { formato: "mc", revisados: new Set() });
ok(!semRev.resumo.executada && semRev.itens.length === 6 && /não pôde ser feita/.test(R.resumoRevisaoIA(semRev.resumo)), "revisão que não respondeu: nada se perde e o lote diz isso");
ok(/1 confirmada, 1 corrigida, 2 refeitas por erro sem conserto, 2 sem revisão/.test(R.resumoRevisaoIA(ap.resumo)), "frase do lote: " + R.resumoRevisaoIA(ap.resumo));

// Correção que deixa a correta muito mais longa (o aluno aprenderia a burlar) não entra.
const longa = { ...corrigida, idx: 0, alternativas: corrigida.alternativas.map((a) => (a.certa ? { ...a, texto: "Noventa dias, contados do momento em que ficar evidenciado o defeito oculto do produto durável, nos termos do CDC" } : a)) };
ok(R.aplicarRevisao([questao(0)], [longa], { formato: "mc", revisados: new Set([0]) }).descartados.length === 1, "correção com a correta muito mais longa é recusada");

// 3) Certo/Errado.
const ce = { afirmacao: "No vício oculto, o prazo conta da entrega.", certo: true, justificativa: "j", trecho: "t", geracao: {} };
const apCE = R.aplicarRevisao([ce], [{ idx: 0, veredito: "corrigida", motivo: "gabarito invertido", afirmacao: "No vício oculto, o prazo conta da entrega.", gabarito: "errado", justificativa: "Conta da evidência do defeito." }], { formato: "ce", revisados: new Set([0]) });
ok(apCE.itens[0].certo === false && apCE.itens[0].geracao.revisaoIA.status === "corrigida", "C/E: a revisão inverte o gabarito errado");

// 4) Flashcards: a correção passa pela checagem de qualidade e os metadados não enumeráveis sobrevivem.
const card = { frente: "Qual o prazo do vício oculto em produto durável?", verso: "Trinta dias.", trecho: "t" };
Object.defineProperty(card, "_faixa", { value: 2, enumerable: false, configurable: true });
const apFC = R.aplicarRevisao([card, { ...card, frente: "Outra?" }], [
  { idx: 0, veredito: "corrigida", motivo: "prazo errado", frente: card.frente, verso: "Noventa dias, contados da evidência do defeito (art. 26, II e § 3º, do CDC)." },
  { idx: 1, veredito: "corrigida", motivo: "x", frente: "Vale?", verso: "Sim." }, // sim/não seco: recusado
], { formato: "fc", revisados: new Set([0, 1]) });
ok(apFC.itens.length === 1 && /Noventa dias/.test(apFC.itens[0].verso) && apFC.itens[0]._faixa === 2, "flashcard corrigido mantém a faixa de nível: " + JSON.stringify(apFC.itens[0]));
ok(apFC.descartados.length === 1, "correção de flashcard com defeito de qualidade é recusada");

// 5) revisarECorrigir com a IA simulada: pedidos em paralelo, registro no lote e texto do lote.
const cfg = { iaProvider: "gemini", iaKey: "chave-falsa", iaModelo: "" };
const corpos = [];
globalThis.fetch = async (url, o) => {
  const corpo = String(o && o.body); corpos.push(corpo);
  const idxs = [...corpo.matchAll(/\\"idx\\":(\d+)/g)].map((m) => Number(m[1]));
  const pareceres = idxs.map((idx) => (idx === 2 ? { idx, veredito: "descartar", motivo: "sem conserto" } : { idx, veredito: "ok", motivo: "confere" }));
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ pareceres }) }] } }] }), { status: 200 });
};
const { lote, fechar } = Q.abrirLote();
let rev;
try { rev = await IA.revisarECorrigir(cfg, { itens: itens12, partes: ["PARTE ZERO", "PARTE UM"], formato: "mc" }); } finally { fechar(); }
ok(corpos.length === 3, "12 questões: 3 pedidos de revisão: " + corpos.length);
ok(rev.itens.length === 11 && rev.resumo.confirmadas === 11 && rev.resumo.descartadas === 1, "revisarECorrigir aplica os pareceres: " + JSON.stringify(rev.resumo));
const reg = Q.registroDoLote(lote.conferencias);
ok(reg.revisaoIA && reg.revisaoIA.confirmadas === 11 && reg.revisaoIA.executada, "o lote registra a revisão: " + JSON.stringify(reg.revisaoIA));
const sit = Q.situacaoLote({ ...reg, questoes: 11, pedidas: 11 }) + " " + Q.detalheLote({ ...reg, questoes: 11, pedidas: 11 }) + " " + Q.blocosDetalheLote({ ...reg, questoes: 11, pedidas: 11 }).map((b) => b.texto).join(" ");
ok(/Revisão da IA \(gabarito e correção jurídica\): 11 confirmadas, 1 refeita/.test(sit) && /a revisão da IA confere o gabarito e a correção jurídica/.test(sit), "a tela diz o que a revisão fez: " + sit);
ok(!/gemini|flash/i.test(sit), "sem nome de modelo na tela");

if (erros.length) { console.error("FALHAS:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("revisao-ia: tudo certo.");

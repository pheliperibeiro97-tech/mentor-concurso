// Conferência estrutural das questões geradas (src/questoes-conferencia.js) e o motor do provedor
// (uma correção por lote, falta de cota, troca de modelo, regra D5), com a IA simulada.
// Uso: node dev/teste-questoes-conferencia.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

const aqui = dirname(fileURLToPath(import.meta.url));
const imp = (f) => import(pathToFileURL(resolve(aqui, "..", f)).href);
const Q = await imp("src/questoes-conferencia.js");
const IA = await imp("src/ia-provider.js");
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };

const FONTE = "Art. 26. O direito de reclamar pelos vícios aparentes caduca em: I - trinta dias, tratando-se de produtos não duráveis; II - noventa dias, tratando-se de produtos duráveis. § 3º Tratando-se de vício oculto, o prazo decadencial inicia-se no momento em que ficar evidenciado o defeito. A garantia contratual é complementar à legal e será conferida mediante termo escrito. O fornecedor não pode recusar atendimento às demandas dos consumidores.";
const T = {
  oculto: "Tratando-se de vício oculto, o prazo decadencial inicia-se no momento em que ficar evidenciado o defeito.",
  garantia: "A garantia contratual é complementar à legal e será conferida mediante termo escrito.",
  recusa: "O fornecedor não pode recusar atendimento às demandas dos consumidores.",
  duraveis: "noventa dias, tratando-se de produtos duráveis",
};
const alt = (certa, ...erradas) => [{ texto: certa, certa: true }, ...erradas.map((texto) => ({ texto, certa: false }))];
const mc = {
  oculto: { trecho: T.oculto, enunciado: "Quando começa o prazo decadencial no vício oculto?", alternativas: alt("No momento em que ficar evidenciado o defeito", "Na entrega do produto", "Na assinatura do contrato", "Na emissão da nota fiscal"), justificativa: "O prazo inicia-se quando o defeito fica evidenciado." },
  garantia: { trecho: T.garantia, enunciado: "Como se relacionam a garantia contratual e a legal?", alternativas: alt("A contratual é complementar à legal", "A contratual substitui a legal", "A legal depende da contratual", "Uma exclui a outra"), justificativa: "A garantia contratual é complementar." },
  recusa: { trecho: T.recusa, enunciado: "O que é vedado ao fornecedor diante da demanda do consumidor?", alternativas: alt("Recusar atendimento à demanda", "Cobrar pelo produto", "Emitir nota fiscal", "Anunciar o produto"), justificativa: "O fornecedor não pode recusar atendimento." },
};
const conf = (lista, o = {}) => Q.conferirItens(lista, { formato: "mc", fonte: FONTE, ...o });
const cai = (q, tipo, re, nome, o) => { const r = conf([q], o); ok(!r.aceitos.length && r.descartados[0]?.tipo === tipo && re.test(r.descartados[0].motivo), `${nome}: ${JSON.stringify(r.descartados)} aceitos ${r.aceitos.length}`); };

// 1) Formato, gabarito e resposta única.
ok(conf(Object.values(mc)).aceitos.length === 3, "as três boas passam: " + JSON.stringify(conf(Object.values(mc)).descartados));
const com = (b, p) => ({ ...b, ...p });
cai(com(mc.oculto, { alternativas: mc.oculto.alternativas.slice(0, 3) }), "formato", /3 alternativas/, "3 alternativas");
cai(com(mc.oculto, { alternativas: mc.oculto.alternativas.map((a) => ({ texto: a.texto })) }), "formato", /sem gabarito/, "sem gabarito não vira A");
cai(com(mc.oculto, { alternativas: mc.oculto.alternativas.map((a, i) => ({ texto: a.texto, certa: i < 2 })) }), "formato", /mais de uma/, "duas corretas");
cai(com(mc.oculto, { alternativas: alt("X igual", "x IGUAL.", "Y", "Z") }), "formato", /iguais/, "alternativas iguais");
cai(com(mc.oculto, { alternativas: alt("Uma coisa", "Outra", "Terceira", "Todas as anteriores") }), "formato", /posição/, "todas as anteriores");
cai(com(mc.oculto, { enunciado: "Segundo o texto, quando começa o prazo?" }), "formato", /não aparece/, "enunciado depende do texto");
ok(Q.lerIndice(undefined, 4) === null && Q.lerIndice("", 4) === null && Q.lerIndice("2", 4) === 2 && Q.lerIndice(4, 4) === null, "lerIndice nunca presume a primeira");
ok(Q.limparAlternativa("B) texto") === "texto" && Q.limparAlternativa("A posse direta") === "A posse direta", "tira a letra, não o artigo «A»");

// 2) Apoio na fonte.
cai(com(mc.oculto, { trecho: "" }), "fonte", /não indicou/, "sem trecho");
cai(com(mc.oculto, { trecho: "O prazo do vício oculto é de cinco anos contados da compra" }), "fonte", /não está na fonte/, "trecho inventado");
cai(com(mc.oculto, { justificativa: "É o que dispõe o art. 445 do Código Civil." }), "fonte", /art\. 445/, "artigo que a fonte não traz");
ok(Q.trechoLiteral("Art. 26 [...] § 3º Tratando-se de vício oculto, o prazo decadencial inicia-se", FONTE), "cabeçalho curto com reticências vale");
ok(!Q.trechoLiteral("Art. 26 [...] § 3º", FONTE), "só cabeçalho não é apoio");
ok(!Q.trechoLiteral("O fornecedor pode recusar atendimento às demandas dos consumidores.", FONTE), "trecho sem o «não» é recusado");
ok(!Q.trechoLiteral("caduca em: I - noventa dias, tratando-se de produtos não duráveis", FONTE), "troca de prazo é recusada");

// 3) Repetição, no mesmo lote e entre partes.
cai(com(mc.oculto, { enunciado: "No vício oculto, qual o termo inicial do prazo?" }), "repeticao", /mesma resposta/, "repete", { jaAceitos: conf([mc.oculto]).aceitos });
const gravada = (q) => ({ formato: "mc", enunciado: q.enunciado, alternativas: q.alternativas.map((a) => a.texto), gabarito: 0, trecho: q.trecho });
ok(Q.tirarRepetidos([gravada(mc.oculto), gravada(mc.garantia), gravada(mc.oculto)]).aceitos.length === 2, "repetição entre partes");

// 4) Embaralhar leva a correta junto e varia a posição.
const lida = conf([mc.oculto]).aceitos[0], pos = [0, 0, 0, 0];
for (let i = 0; i < 400; i++) { const e = Q.embaralhar(lida); pos[e.gabarito]++; if (e.alternativas[e.gabarito] !== lida.alternativas[lida.gabarito]) erros.push("embaralhar perdeu a correta"); }
ok(pos.every((x) => x > 50), "a correta varia de posição: " + pos);

// 5) Certo/Errado: gabarito, justificativa, equilíbrio e a versão invertida da mesma afirmação.
const ce = {
  c1: { trecho: T.oculto, afirmacao: "No vício oculto, o prazo decadencial inicia-se quando ficar evidenciado o defeito.", gabarito: "certo", justificativa: "O prazo inicia-se com a evidência do defeito." },
  e1: { trecho: T.garantia, afirmacao: "A garantia contratual substitui a garantia legal.", gabarito: "errado", justificativa: "A garantia contratual é complementar à legal." },
  c2: { trecho: T.recusa, afirmacao: "É vedado ao fornecedor recusar atendimento às demandas dos consumidores.", gabarito: "certo", justificativa: "O fornecedor não pode recusar atendimento." },
  e2: { trecho: T.duraveis, afirmacao: "Para produtos duráveis, o direito de reclamar caduca em trinta dias.", gabarito: "errado", justificativa: "São noventa dias para produtos duráveis." },
};
const confCE = (l, o = {}) => Q.conferirItens(l, { formato: "ce", fonte: FONTE, ...o });
ok(confCE(Object.values(ce), { cotas: { certo: 2, errado: 2 } }).aceitos.length === 4, "C/E: os quatro passam: " + JSON.stringify(confCE(Object.values(ce)).descartados));
ok(confCE([com(ce.c1, { gabarito: "" })]).descartados[0]?.motivo === "veio sem gabarito", "C/E sem gabarito não vira «errado»");
ok(confCE([ce.c1, ce.c2], { cotas: { certo: 1, errado: 1 } }).descartados[0]?.tipo === "equilibrio", "C/E: passou da cota de certos");
ok(confCE([ce.c1, com(ce.c1, { afirmacao: "No vício oculto, o prazo decadencial não se inicia quando ficar evidenciado o defeito.", gabarito: "errado" })]).aceitos.length === 1, "C/E: versão invertida é repetição");
ok(JSON.stringify(Q.cotasCE(6, { certos: 0, errados: 0 })) === '{"certo":3,"errado":3}' && Q.cotasCE(3, { certos: 1, errados: 2 }).certo === 2, "cotas: metade, e o ímpar compensa");

// 6) Regra D5: nome de banca e ano de prova saem dos rótulos.
ok(Q.semBanca("Direito Civil · Posse (FGV 2023)") === "Direito Civil · Posse", "semBanca: " + Q.semBanca("Direito Civil · Posse (FGV 2023)"));
ok(Q.semBanca("prescrição no estilo da banca Banca Sintética", ["Banca Sintética"]) === "prescrição", "semBanca com a banca do concurso: " + Q.semBanca("prescrição no estilo da banca Banca Sintética", ["Banca Sintética"]));
ok(Q.semBanca("Lei 8.112/1990 e regimento", ["própria"]) === "Lei 8.112/1990 e regimento", "semBanca não mexe no resto");

ok(Q.semBanca("questões da FGV sobre posse") === "questões sobre posse", "semBanca sem sobra: " + Q.semBanca("questões da FGV sobre posse"));
// Tema só com a banca: fica vazio (quem chama pede o assunto), nunca volta ao original.
for (const x of ["FGV", "Vunesp 2023", "estilo da banca Cebraspe", "questões da FGV", "Banca Sintética", "itens certo e errado do Cespe", "  "]) ok(Q.temaSemBanca(x, ["Banca Sintética"]) === "", `tema só com banca «${x}» → «${Q.temaSemBanca(x, ["Banca Sintética"])}»`);
ok(Q.temaSemBanca("Posse (FGV 2023)") === "Posse" && Q.temaSemBanca("Dolo") === "Dolo" && Q.temaSemBanca("Lei 8.112") === "Lei 8.112", "tema com matéria fica");

// 7) O motor, com a IA simulada.
const cfg = { iaProvider: "gemini", iaKey: "chave-falsa", iaModelo: "", banca: "FGV", cargo: "Juiz do TJXX" };
let pedidos = [], fila = [];
globalThis.fetch = async (url, o) => {
  pedidos.push({ url: String(url), corpo: String(o && o.body) });
  const x = fila.shift();
  if (typeof x === "number") return new Response(JSON.stringify({ error: { message: "sem cota (simulado)" } }), { status: x });
  const text = typeof x === "string" ? x : JSON.stringify(x);
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }], usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 500 } }), { status: 200 });
};
const rodar = async (respostas, fn) => {
  pedidos = []; fila = [...respostas];
  const { lote, fechar } = Q.abrirLote();
  let itens = null, erro = null;
  try { itens = await fn(); } catch (e) { erro = e; } finally { fechar(); }
  return { itens, erro, lote, n: pedidos.length };
};
const gera = (n, extra = {}) => () => IA.gerarQuestoes(cfg, { texto: FONTE, contexto: "Direito do Consumidor", n, dificuldade: "medio", ...extra }); // nível: testes próprios em teste-niveis-variedade
const ruim = com(mc.recusa, { trecho: "frase que a fonte não traz em lugar nenhum do seu texto" });

let r = await rodar([{ questoes: [mc.oculto, mc.garantia] }], gera(2));
ok(r.itens?.length === 2 && r.n === 1, "lote completo: um pedido só");
ok(r.itens?.every((q) => q.geracao.nivelPedido === "medio" && q.trecho && q.justificativa && q.gabarito >= 0), "leva nível pedido, trecho e justificativa");
let reg = Q.registroDoLote(r.lote.conferencias);
ok(reg.entrada === 1000 && reg.saida === 500 && reg.usd > 0 && !reg.trocou && reg.modelos[0] === IA.MODELO_PADRAO.gemini, "registro de modelo, tokens e custo: " + JSON.stringify(reg));
ok(/responseSchema/.test(pedidos[0].corpo), "pede a estrutura à API");

r = await rodar([{ questoes: [mc.oculto, ruim] }, { questoes: [mc.garantia] }], gera(2));
ok(r.itens?.length === 2 && r.n === 2 && r.lote.correcoes === 1, "uma correção completa o lote");
ok(/CORREÇÃO/.test(pedidos[1].corpo) && /Gere 1 questão/.test(pedidos[1].corpo) && /não está na fonte/.test(pedidos[1].corpo), "a correção pede só o que falta e diz o defeito");

r = await rodar([{ questoes: [mc.oculto, ruim] }, { questoes: [ruim] }, { questoes: [mc.garantia] }], gera(2));
ok(r.itens?.length === 1 && r.n === 2, "nunca mais de uma correção, e não completa com o que foi barrado");
let plano = Q.avaliarQuestoes({ itens: r.itens, conferencias: r.lote.conferencias }, 2);
ok(!plano.ok && /2 com citação ou norma que não está na fonte/.test(plano.descartes), "o plano pede decisão: " + plano.descartes);

r = await rodar([{ questoes: [mc.oculto] }, { questoes: [] }, { questoes: [mc.garantia] }], async () => [...await gera(2)(), ...await gera(2)()]);
ok(r.n === 3 && r.lote.correcoes === 1, "a correção é uma por LOTE, não por parte");

r = await rodar([{ questoes: [mc.oculto] }, ...Array(12).fill(429)], gera(2));
plano = r.itens && Q.avaliarQuestoes({ itens: r.itens, conferencias: r.lote.conferencias }, 2);
ok(r.itens?.length === 1 && plano && !plano.ok && /limite de uso/.test(plano.falha.motivo) && /tente de novo/.test(plano.falha.acao), "cota esgotada na correção: guarda a pronta e diz a falha");
r = await rodar(Array(12).fill(429), gera(2));
ok(r.erro && r.erro.status === 429, "cota esgotada de início: erro, sem correção");

r = await rodar([429, { questoes: [mc.oculto] }], gera(1));
reg = Q.registroDoLote(r.lote.conferencias);
ok(r.itens?.length === 1 && reg.trocou && /troca automática/.test(Q.avisoTroca(reg)), "a troca fica registrada e é dita");
const MODELO = /gemini|flash|gpt|claude|\bmodelo/i;
for (const x of [{ ...reg, questoes: 1, pedidas: 1 }, { ...reg, questoes: 1, pedidas: 3 }]) ok(!MODELO.test(Q.situacaoLote(x) + Q.detalheLote(x)) && /não confirma que a citação sustente o gabarito/.test(Q.situacaoLote(x)), "tela sem nome de modelo e com o limite da checagem: " + Q.situacaoLote(x) + Q.detalheLote(x));
ok(/em parte: 1 de 3/.test(Q.situacaoLote({ ...reg, questoes: 1, pedidas: 3 })), "lote menor que o pedido é dito");
for (const c of [reg.checagem, r.itens[0].geracao.checagem]) ok(c.formato === "verificado" && c.citacaoNaFonte === "verificado" && c.citacaoSustentaGabarito === "não verificado" && c.merito === "não verificado", "o registro diz o que não foi verificado: " + JSON.stringify(c));
for (const e of [{ status: 429 }, { status: 503 }, { status: 404 }, { status: 401 }, { status: 400, message: "API key not valid" }, { code: "TIMEOUT" }, { code: "NETWORK" }, { code: "TETO_IA" }, { code: "FORMATO_IA" }, { status: 418 }]) {
  const f = IA.falhaDaIA(Object.assign(new Error(e.message || "models/gemini-x"), e));
  ok(f && f.motivo && f.acao && !MODELO.test(f.motivo + f.acao), "falha com motivo e ação, sem modelo: " + JSON.stringify([e, f]));
}
ok(IA.falhaDaIA(Object.assign(new Error("x"), { code: "SEM_TEXTO" })) === null && IA.falhaDaIA(new TypeError("x")) === null, "erro que não é da IA não vira falha da IA");
// Duas rodadas somadas no C/E: nenhum lado passa da metade.
ok(Q.avaliarQuestoes({ itens: [0, 0, 0, 1, 1].map((gabarito) => ({ gabarito })), rodadas: 2 }, 4, "ce").paraCriar.filter((q) => !q.gabarito).length === 2, "rodadas somadas mantêm o equilíbrio");

r = await rodar(["isto não é JSON", { questoes: [mc.oculto] }], gera(1));
ok(r.itens?.length === 1 && r.n === 2, "resposta ilegível conta como tentativa e é corrigida uma vez");
r = await rodar(["nada", "nada"], gera(1));
ok(r.erro && r.n === 2, "ilegível duas vezes: erro");

r = await rodar([{ itens: [ce.c1, ce.c2, ce.e1] }, { itens: [ce.e2] }], () => IA.gerarQuestoesCE(cfg, { texto: FONTE, contexto: "x", n: 4 }));
ok(r.itens?.filter((x) => x.certo).length === 2 && r.itens?.filter((x) => !x.certo).length === 2, "C/E sai equilibrado: " + JSON.stringify(r.itens?.map((x) => x.certo)));
ok(/0 com gabarito certo e 1 com gabarito errado/.test(pedidos[1].corpo), "a correção do C/E pede o lado que falta");

// D5 no pedido inteiro: mesmo que alguém passe banca e cargo, nada sai para a IA.
const PROIBIDO = /FGV|Cebraspe|VUNESP|\bFCC\b|TJXX|Juiz do/i;
for (const [nome, f, resp] of [
  ["múltipla escolha", (x) => IA.gerarQuestoes(cfg, x), { questoes: [mc.oculto] }],
  ["C/E", (x) => IA.gerarQuestoesCE(cfg, x), { itens: [ce.c1, ce.e1] }],
  ["flashcards", (x) => IA.gerarFlashcards(cfg, x), { cards: [] }],
  ["treino da lei", (x) => IA.gerarLeiSecaCE(cfg, { ...x, referencia: "Art. 26", tipo: "lei", literal: true }), { itens: [] }],
  ["sem fonte", (x) => IA.gerarQuestoesSemFonte(cfg, { ...x, assunto: "Vícios do produto" }), { questoes: [] }],
]) for (const dificuldade of ["facil", "medio", "dificil", "muito_dificil", "avancada"]) {
  await rodar([resp, resp, resp], () => f({ texto: FONTE, contexto: "Direito do Consumidor", topico: "Vícios", n: 1, dificuldade, banca: "FGV", cargo: "Juiz do TJXX", orgao: "TJXX" }));
  ok(pedidos.length && !pedidos.some((p) => PROIBIDO.test(p.corpo)), `D5 (${nome}, ${dificuldade}): ${(pedidos.map((p) => p.corpo).join(" ").match(PROIBIDO) || ["sem pedido"])[0]}`);
}

if (erros.length) { console.error("FALHAS:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("questoes-conferencia: tudo certo.");

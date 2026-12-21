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
  oculto: { trecho: T.oculto, enunciado: "Quando começa o prazo decadencial no vício oculto?", alternativas: alt("No momento em que ficar evidenciado o defeito", "Na data da entrega efetiva do produto", "Na data da assinatura do contrato", "Na data da emissão da nota fiscal"), justificativa: "O prazo inicia-se quando o defeito fica evidenciado." },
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

// 2) Apoio na fonte: desde a Onda 2 (princípio 3, material é base e não teto) nada cai por não estar escrito
// no material. Vira sinal para a revisão da IA, que confere a correção jurídica.
const fica = (q, re, nome) => { const r = conf([q]); ok(r.aceitos.length === 1 && (r.aceitos[0].sinais || []).some((x) => re.test(x)), `${nome}: ${JSON.stringify(r.aceitos[0]?.sinais)} descartes ${JSON.stringify(r.descartados)}`); };
ok(conf([com(mc.oculto, { trecho: "" })]).aceitos.length === 1, "sem trecho: a questão fica (o trecho é opcional)");
fica(com(mc.oculto, { trecho: "O prazo do vício oculto é de cinco anos contados da compra" }), /não está escrito assim/, "trecho que o material não traz vira sinal");
fica(com(mc.oculto, { justificativa: "É o que dispõe o art. 445 do Código Civil." }), /art\. 445/, "artigo que o material não traz vira sinal");
ok(!(conf([mc.oculto]).aceitos[0].sinais || []).length, "questão apoiada no material não leva sinal");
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
const cfg = { iaProvider: "gemini", iaKey: "chave-falsa", iaModelo: "", _esperasInsistir: [10, 10], banca: "FGV", cargo: "Juiz do TJXX" };
let pedidos = [], fila = [];
let revisoesSF = 0; // Onda 4: a geração sem material termina com a revisão da IA que corrige; o simulador responde «sem parecer» e não a conta
globalThis.fetch = async (url, o) => {
  if (/professor revisor/.test(String(o && o.body))) { revisoesSF++; return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ pareceres: [] }) }] } }] }), { status: 200 }); }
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
const ruim = com(mc.recusa, { alternativas: mc.recusa.alternativas.slice(0, 3) }); // defeito mecânico (formato)

let r = await rodar([{ questoes: [mc.oculto, mc.garantia] }], gera(2));
ok(r.itens?.length === 2 && r.n === 1, "lote completo: um pedido só");
ok(r.itens?.every((q) => q.geracao.nivelPedido === "medio" && q.trecho && q.justificativa && q.gabarito >= 0), "leva nível pedido, trecho e justificativa");
let reg = Q.registroDoLote(r.lote.conferencias);
// Frente 70, Onda 1: sem custo; gerar questões começa na escada forte (3 Flash).
ok(reg.entrada === 1000 && reg.saida === 500 && reg.usd === undefined && !reg.trocou && reg.modelos[0] === IA.MODELO_TAREFA_DIFICIL, "registro de modelo e tokens, sem custo: " + JSON.stringify(reg));
ok(/responseSchema/.test(pedidos[0].corpo), "pede a estrutura à API");

r = await rodar([{ questoes: [mc.oculto, ruim] }, { questoes: [mc.garantia] }], gera(2));
ok(r.itens?.length === 2 && r.n === 2 && r.lote.correcoes === 1, "uma correção completa o lote");
ok(/CORREÇÃO/.test(pedidos[1]?.corpo) && /Gere 3 questões/.test(pedidos[1]?.corpo) && /3 alternativas/.test(pedidos[1]?.corpo), "a correção pede com sobra para o que falta e diz o defeito");

// Pediu N, recebe N (princípio 4): a reposição continua enquanto progride, até o teto de rodadas.
r = await rodar([{ questoes: [mc.oculto, ruim] }, { questoes: [ruim] }, { questoes: [mc.garantia] }], gera(2));
ok(r.itens?.length === 2 && r.n === 3, "a reposição não para na primeira correção: " + JSON.stringify({ n: r.n, len: r.itens?.length }));
r = await rodar([{ questoes: [mc.oculto, ruim] }, ...Array(8).fill({ questoes: [ruim] })], gera(2));
let plano = Q.avaliarQuestoes({ itens: r.itens, conferencias: r.lote.conferencias }, 2);
ok(r.itens?.length === 1 && r.n === 3 && !plano.ok && /formato/.test(plano.descartes), "duas rodadas seguidas sem nada novo param, e o plano diz o que faltou: " + JSON.stringify({ n: r.n, d: plano.descartes }));

r = await rodar([{ questoes: [mc.oculto] }, ...Array(60).fill(429)], gera(2));
plano = r.itens && Q.avaliarQuestoes({ itens: r.itens, conferencias: r.lote.conferencias }, 2);
ok(r.itens?.length === 1 && plano && !plano.ok && /limite (de uso|por minuto)/.test(plano.falha.motivo) && /peça de novo/.test(plano.falha.acao), "cota esgotada na correção: guarda a pronta e diz a falha");
r = await rodar(Array(60).fill(429), gera(2));
ok(r.erro && r.erro.status === 429, "cota esgotada de início: erro, sem correção");

r = await rodar([429, { questoes: [mc.oculto] }], gera(1));
reg = Q.registroDoLote(r.lote.conferencias);
ok(r.itens?.length === 1 && reg.trocou && /troca automática/.test(Q.avisoTroca(reg)), "a troca fica registrada e é dita");
const MODELO = /gemini|flash|gpt|claude|\bmodelo/i;
for (const x of [{ ...reg, questoes: 1, pedidas: 1 }, { ...reg, questoes: 1, pedidas: 3 }]) ok(!MODELO.test(Q.situacaoLote(x) + Q.detalheLote(x)) && /filtros de formato, repetição e extensão das alternativas/.test(Q.situacaoLote(x)) && /não confirma o mérito, que a citação sustente o gabarito, a correção jurídica nem o nível pedido/.test(Q.situacaoLote(x)), "tela sem nome de modelo e com o limite da checagem: " + Q.situacaoLote(x) + Q.detalheLote(x));
ok(/em parte: 1 de 3/.test(Q.situacaoLote({ ...reg, questoes: 1, pedidas: 3 })), "lote menor que o pedido é dito");
for (const c of [reg.checagem, r.itens[0].geracao.checagem]) ok(c.formato === "verificado" && c.citacaoNaFonte === "verificado" && c.citacaoSustentaGabarito === "não verificado" && c.merito === "não verificado", "o registro diz o que não foi verificado: " + JSON.stringify(c));
for (const e of [{ status: 429 }, { status: 503 }, { status: 404 }, { status: 401 }, { status: 400, message: "API key not valid" }, { code: "TIMEOUT" }, { code: "NETWORK" }, { code: "FORMATO_IA" }, { status: 418 }]) {
  const f = IA.falhaDaIA(Object.assign(new Error(e.message || "models/gemini-x"), e));
  ok(f && f.motivo && f.acao && !MODELO.test(f.motivo + f.acao), "falha com motivo e ação, sem modelo: " + JSON.stringify([e, f]));
}
ok(IA.falhaDaIA(Object.assign(new Error("x"), { code: "SEM_TEXTO" })) === null && IA.falhaDaIA(new TypeError("x")) === null, "erro que não é da IA não vira falha da IA");
// Duas rodadas somadas no C/E: nenhum lado passa da metade.
ok(Q.avaliarQuestoes({ itens: [0, 0, 0, 1, 1].map((gabarito) => ({ gabarito })), rodadas: 2 }, 4, "ce").paraCriar.filter((q) => !q.gabarito).length === 2, "rodadas somadas mantêm o equilíbrio");

r = await rodar(["isto não é JSON", { questoes: [mc.oculto] }], gera(1));
ok(r.itens?.length === 1 && r.n === 2, "resposta ilegível conta como tentativa e é corrigida uma vez");
// Resposta cortada pelo teto de saída (MAX_TOKENS): divide o pedido ao meio e repete, sem perguntar nada.
{
  const fAnt = globalThis.fetch; const corpos = []; let k = 0;
  globalThis.fetch = async (url, o) => {
    corpos.push(String(o.body)); k++;
    if (k === 1) return new Response(JSON.stringify({ candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: '{"questoes":[{"trecho"' }] } }] }), { status: 200 });
    const q = k === 2 ? [mc.oculto, mc.garantia] : [mc.recusa];
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ questoes: q }) }] } }] }), { status: 200 });
  };
  const { fechar } = Q.abrirLote(); let rc = null;
  try { rc = await gera(3)(); } finally { fechar(); globalThis.fetch = fAnt; }
  const pedidosN = corpos.map((c) => Number((c.match(/Gere (\d+)/) || [0, 0])[1]));
  ok(rc?.length === 3 && pedidosN[0] === 5 && pedidosN[1] === 3 && pedidosN[2] === 2, "resposta cortada: divide ao meio e completa: " + JSON.stringify({ len: rc?.length, pedidosN }));
}
// Auditoria F70–F72 (M2): resposta ilegível é falha do modelo; a escada inteira tenta antes do erro.
r = await rodar(Array(10).fill("nada"), gera(1));
ok(r.erro && r.erro.code === "FORMATO_IA" && r.n === 10 && new Set(pedidos.map((x) => (x.url.match(/models\/([^:]+)/) || [])[1])).size === 5, "ilegível em toda a escada, na geração e na única correção do lote (5 + 5): erro de formato só no fim · " + r.n);

r = await rodar([{ itens: [ce.c1, ce.c2, ce.e1] }, { itens: [ce.e2] }], () => IA.gerarQuestoesCE(cfg, { texto: FONTE, contexto: "x", n: 4 }));
ok(r.itens?.filter((x) => x.certo).length === 2 && r.itens?.filter((x) => !x.certo).length === 2, "C/E sai equilibrado: " + JSON.stringify(r.itens?.map((x) => x.certo)));
ok(/0 com gabarito certo e 3 com gabarito errado/.test(pedidos[1].corpo), "a correção do C/E pede 100% da sobra no lado que falta");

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

// 8) Alternativa correta visivelmente mais longa (§4.3): MC sim, C/E não.
const longa = com(mc.oculto, {
  alternativas: alt(
    "No momento em que ficar evidenciado o defeito oculto no produto durável ou não durável, independentemente da data de entrega efetiva",
    "Na data da entrega efetiva do produto ao consumidor",
    "Na data da assinatura do contrato de compra e venda",
    "Na data da emissão da nota fiscal pelo fornecedor"
  ),
});
cai(longa, "tamanho", /muito mais longa/, "MC com correta muito mais longa é descartada");
ok(/1 com a alternativa correta muito mais longa que as erradas/.test(Q.resumoDescartesQ([{ tipo: "tamanho", motivo: "x" }])), "resumoDescartesQ inclui descarte por tamanho");
// Fronteira calibrada nos 106 itens da auditoria: >= 25% E >= 20 chars.
ok(!Q.corretaMaisLonga({ alternativas: ["trinta dias, contados da entrega efetiva ou do término da execução.", "trinta dias, contados da evidência do defeito oculto.", "noventa dias da entrega.", "cinco anos do dano."], gabarito: 0 }), "diff=14 e rel=26% (falso positivo curto da auditoria) passa");
ok(Q.corretaMaisLonga({ alternativas: ["cinco anos, contados a partir do conhecimento do dano e de sua autoria.", "noventa dias, contados do término da execução.", "trinta dias da compra.", "um ano da entrega."], gabarito: 0 }), "diff=25 e rel=54% (caso real da auditoria) é barrada");
ok(!Q.corretaMaisLonga({ alternativas: ["Noventa dias.", "Um ano.", "Três dias.", "Cinco dias."], gabarito: 0 }), "alternativas curtas protegidas pela folga mínima de 20 chars");
ok(!Q.corretaMaisLonga({ alternativas: ["A".repeat(120), "B".repeat(115), "C".repeat(60), "D".repeat(55)], gabarito: 0 }), "correta acompanhada de ao menos uma errada longa passa");
ok(!Q.corretaMaisLonga({ alternativas: ["A".repeat(60), "B".repeat(120), "C".repeat(55), "D".repeat(50)], gabarito: 0 }), "correta mais curta que errada passa");
ok(!Q.corretaMaisLonga({ alternativas: ["A)   " + "a ".repeat(25) + "   ", "B) " + "b ".repeat(24), "C) " + "c ".repeat(20), "D) " + "d ".repeat(20)], gabarito: 0 }), "prefixo A) e espaços extras não distorcem medição");

// Motor MC: descarte por tamanho aciona a única correção do lote com dica de equilíbrio.
r = await rodar([{ questoes: [longa] }, { questoes: [mc.oculto] }], gera(1));
ok(r.itens?.length === 1 && r.n === 2, "correta longa aciona 1 correção e aceita questão equilibrada: " + JSON.stringify({ n: r.n, len: r.itens?.length }));
ok(/extensão e detalhamento equivalentes/.test(pedidos[1].corpo), "pedido de correção traz orientação para equilibrar distratores");
// Se a correção também falhar por tamanho, tenta mais uma rodada (pediu N, recebe N).
r = await rodar([{ questoes: [longa] }, { questoes: [longa] }, { questoes: [mc.oculto] }], gera(1));
ok(r.itens?.length === 1 && r.n === 3, "segunda reposição completa o que a primeira não conseguiu: " + JSON.stringify({ n: r.n, len: r.itens?.length }));

// gerarQuestoesSemFonte: sobra n+3 absorve até 3 descartes; com 4+ descartes retorna < n e avaliarQuestoes marca ok:false.
const sfOk1 = { enunciado: "Qual distinção conceitual separa responsabilidade objetiva e subjetiva?", alternativas: ["A responsabilidade objetiva dispensa culpa do agente", "A responsabilidade subjetiva dispensa nexo causal", "A responsabilidade objetiva exige dolo direto", "Ambas dispensam a ocorrência de dano efetivo"], correta: 0 };
const sfOk2 = { enunciado: "Em que consiste a excludente de responsabilidade por caso fortuito externo?", alternativas: ["Evento imprevisível e alheio ao risco da atividade", "Fato interno previsível ligado à organização empresarial", "Culpa concorrente leve atribuída ao próprio fornecedor", "Descumprimento voluntário de dever contratual acessório"], correta: 0 };
const sfLonga = (i) => ({ enunciado: `Questão conceitual longa ${i} sobre responsabilidade civil.`, alternativas: [`A responsabilidade objetiva dispensa a demonstração de culpa do agente causador do dano, bastando a conduta, o resultado lesivo e o nexo de causalidade (${i})`, `Exige dolo específico (${i})`, `Dispensa nexo causal (${i})`, `Dispensa dano (${i})`], correta: 0 });
r = await rodar([{ questoes: [sfLonga(1), sfLonga(2), sfLonga(3), sfOk1, sfOk2] }], () => IA.gerarQuestoesSemFonte(cfg, { assunto: "Responsabilidade civil", n: 2, formato: "mc" }));
ok(r.itens?.questoes?.length === 2 && r.n === 1, "sem fonte: sobra n+3 absorve 3 descartes por tamanho sem chamada extra");
r = await rodar([{ questoes: [sfLonga(1), sfLonga(2), sfLonga(3), sfLonga(4), sfOk1] }, { questoes: [sfLonga(5), sfLonga(6)] }, { questoes: [] }], () => IA.gerarQuestoesSemFonte(cfg, { assunto: "Responsabilidade civil", n: 2, formato: "mc" }));
const avSF = Q.avaliarQuestoes({ itens: r.itens?.questoes || [], conferencias: r.lote.conferencias }, 2, "mc", "medio");
ok(r.itens?.questoes?.length === 1 && r.n === 3 && r.lote.correcoes === 2 && !avSF.ok && /muito mais longa/.test(avSF.descartes), "sem fonte (Onda 4): repõe em rodadas e para depois de duas sem nada novo; ainda faltando, retorna < n e avaliarQuestoes marca ok:false: " + JSON.stringify({ len: r.itens?.questoes?.length, n: r.n, ok: avSF.ok, d: avSF.descartes }));
r = await rodar([{ questoes: [sfLonga(1), sfLonga(2), sfLonga(3), sfLonga(4), sfOk1] }, { questoes: [sfLonga(5), sfLonga(6)] }, { questoes: [sfOk2] }], () => IA.gerarQuestoesSemFonte(cfg, { assunto: "Responsabilidade civil", n: 2, formato: "mc" }));
ok(r.itens?.questoes?.length === 2 && r.n === 3 && revisoesSF > 0, "sem fonte (Onda 4, pediu N recebe N): a segunda rodada de reposição completa o que a primeira não conseguiu, e o lote passa pela revisão da IA: " + JSON.stringify({ len: r.itens?.questoes?.length, n: r.n }));

// C/E nunca é descartado por tamanho, mesmo com afirmação/justificativa longas.
const ceLongo = { trecho: T.oculto, afirmacao: "Tratando-se de vício oculto em produto ou serviço, o prazo decadencial inicia-se somente no momento em que ficar evidenciado o defeito, e não na data da entrega efetiva.", gabarito: "certo", justificativa: "Conforme a fonte, tratando-se de vício oculto, o prazo decadencial inicia-se no momento em que ficar evidenciado o defeito." };
ok(confCE([ceLongo]).aceitos.length === 1, "C/E com afirmação longa nunca cai por tamanho");

// 9) Buffer (fatiasDeChamada): Onda 2, no máximo 8 itens por chamada (lote menor sai melhor e não corta).
const F = (n, o) => Q.fatiasDeChamada(n, o).join();
ok(F(1) === "3" && F(5) === "7" && F(6) === "8" && F(8) === "8", "fatiasDeChamada pequena: n + folga, teto 8: " + [F(1), F(5), F(6), F(8)]);
ok(F(1, { minFolga: 3 }) === "4" && F(5, { minFolga: 3 }) === "8", "fatiasDeChamada com folga 3");
const f30 = Q.fatiasDeChamada(30, { minFolga: 3 }), f50 = Q.fatiasDeChamada(50, { minFolga: 3 });
ok(f30.every((x) => x <= 8) && f30.reduce((a, b) => a + b, 0) >= 30, "alvo 30 em blocos <= 8 com soma >= 30: " + f30);
ok(f50.every((x) => x <= 8) && f50.reduce((a, b) => a + b, 0) >= 50, "alvo 50 em blocos <= 8 com soma >= 50: " + f50);

// cotasReposicaoCE: 1 lado só e 2 lados com sobra par/ímpar (desempate determinístico).
ok(JSON.stringify(Q.cotasReposicaoCE({ certo: 0, errado: 2 }, 4)) === '{"certo":0,"errado":4}', "reposição C/E com 1 lado faltando manda 100% da sobra para ele");
ok(JSON.stringify(Q.cotasReposicaoCE({ certo: 2, errado: 0 }, 5)) === '{"certo":5,"errado":0}', "reposição C/E só certos manda 100% para certos");
ok(JSON.stringify(Q.cotasReposicaoCE({ certo: 1, errado: 2 }, 5)) === '{"certo":2,"errado":3}', "reposição C/E 2 lados sobra par");
ok(JSON.stringify(Q.cotasReposicaoCE({ certo: 1, errado: 2 }, 6)) === '{"certo":2,"errado":4}', "reposição C/E 2 lados sobra ímpar desempata pela maior falta");
ok(JSON.stringify(Q.cotasReposicaoCE({ certo: 1, errado: 1 }, 5, { certos: 0, errados: 0 })) === '{"certo":3,"errado":2}', "reposição C/E empate de falta desempata por baseCE (certos<=errados → certo)");
ok(JSON.stringify(Q.cotasReposicaoCE({ certo: 1, errado: 1 }, 5, { certos: 2, errados: 1 })) === '{"certo":2,"errado":3}', "reposição C/E empate de falta desempata por baseCE (errados<certos → errado)");

// Consolidação C/E entre partes: parte 1 (3C+1E) + parte 2 (0C+2E) fecha 2C+2E + 1C+1E extras sem equilibrio.
const ceC = (i) => ({ afirmacao: `Afirmação certa sintética ${i}`, certo: true, trecho: T.oculto, justificativa: "ok" });
const ceE = (i) => ({ afirmacao: `Afirmação errada sintética ${i}`, certo: false, trecho: T.garantia, justificativa: "ok" });
const consEntre = Q.consolidarLote([ceC(1), ceC(2), ceC(3), ceE(1), ceE(2), ceE(3)], { formato: "ce", n: 4, cotas: { certo: 2, errado: 2 }, registrarEquilibrio: true });
ok(consEntre.aceitos.length === 4 && consEntre.extras.length === 2 && consEntre.descartados.length === 0, "C/E entre partes (3C+1E + 0C+2E) fecha 2C+2E + 1C+1E extras sem defeito equilibrio");
const consOrd = Q.consolidarLote([ceE(1), ceE(2), ceE(3), ceC(1), ceC(2), ceC(3)], { formato: "ce", n: 4, cotas: { certo: 2, errado: 2 }, registrarEquilibrio: true });
ok(consOrd.aceitos.length === 4 && consOrd.extras.length === 2 && consOrd.descartados.length === 0, "C/E ordem inversa (3E+3C) também fecha sem defeito equilibrio");

// Snapshot baseCE: candidatos excedentes (4C+2E para n=2) NÃO inflam lote.certos/lote.errados.
const ceExtraC3 = { trecho: T.oculto, afirmacao: "No vício oculto em bens duráveis, o prazo decadencial inicia-se quando o defeito se evidencia.", gabarito: "certo", justificativa: "O prazo inicia-se com a evidência do defeito." };
const ceExtraC4 = { trecho: T.recusa, afirmacao: "O fornecedor não pode recusar o atendimento às demandas apresentadas pelos consumidores.", gabarito: "certo", justificativa: "O fornecedor não pode recusar atendimento." };
r = await rodar([{ itens: [ce.c1, ce.c2, ceExtraC3, ceExtraC4, ce.e1, ce.e2] }], () => IA.gerarQuestoesCE(cfg, { texto: FONTE, contexto: "x", n: 2 }));
ok(r.itens?.length === 2 && r.lote.certos === 1 && r.lote.errados === 1 && r.itens.extras?.length === 2, "C/E atualiza lote.certos/errados apenas com o alvo (1 e 1), não com 4C+2E: " + JSON.stringify({ c: r.lote.certos, e: r.lote.errados, ex: r.itens?.extras?.length }));

// escolherParteReposicao: 4 caminhos determinísticos.
const partesMock = ["p0", "p1", "p2", "p3"];
ok(Q.escolherParteReposicao(partesMock, [2], new Map()) === 2, "escolherParteReposicao: 1 parte usa ela mesma");
ok(Q.escolherParteReposicao(partesMock, [0, 1], new Map([[0, { aceitos: 1, descartados: [{ tipo: "tamanho" }] }], [1, { aceitos: 0, descartados: [{ tipo: "nivel" }, { tipo: "formato" }] }]])) === 1, "escolherParteReposicao: mais descartes recuperáveis vence");
ok(Q.escolherParteReposicao(partesMock, [0, 1], new Map([[0, { aceitos: 1, descartados: [{ tipo: "repeticao" }] }], [1, { aceitos: 1, descartados: [{ tipo: "fonte" }, { tipo: "copia" }] }]]), (nl) => nl[1]) === 3, "escolherParteReposicao: só fonte/repeticao/copia escolhe parte não lida");
ok(Q.escolherParteReposicao(["p0", "p1"], [0, 1], new Map([[0, { aceitos: 2, descartados: [{ tipo: "repeticao" }] }], [1, { aceitos: 1, descartados: [{ tipo: "fonte" }] }]])) === 1, "escolherParteReposicao: todas lidas sem recuperáveis escolhe menor aceitos");

// Pedido de 50 que nada rende: blocos de até 8, e o laço para (duas rodadas seguidas sem nada novo).
r = await rodar(Array(40).fill({ questoes: [] }), () => IA.gerarQuestoesSemFonte(cfg, { assunto: "Direito administrativo", n: 50, formato: "mc" }));
const pedNums = pedidos.map((p) => Number((p.corpo.match(/Gere (\d+)/) || [0, 0])[1]));
ok(pedNums.length > 0 && pedNums.length < 40 && pedNums.every((x) => x > 0 && x <= 8), "pedido de 50 sem resultado: blocos <= 8 e para sozinho: " + JSON.stringify({ n: r.n, pedNums }));

// gerarQuestoesSemFonte C/E (sem web): cotas explícitas na 1ª chamada, reposição só do lado faltante e extras equilibradas.
const sfCE_C1 = { afirmacao: "A responsabilidade objetiva prescinde da prova de culpa do agente causador.", gabarito: "certo", justificativa: "Dispensa culpa." };
const sfCE_C2 = { afirmacao: "O caso fortuito externo rompe o nexo de causalidade na atividade empresarial.", gabarito: "certo", justificativa: "Rompe o nexo." };
const sfCE_E1 = { afirmacao: "A responsabilidade objetiva exige comprovação de dolo específico do causador.", gabarito: "errado", justificativa: "Não exige dolo." };
const sfCE_E2 = { afirmacao: "O dano moral por inscrição indevida exige prova documental de prejuízo financeiro.", gabarito: "errado", justificativa: "É presumido." };
r = await rodar([{ itens: [sfCE_C1, sfCE_C2] }, { itens: [sfCE_E1, sfCE_E2] }], () => IA.gerarQuestoesSemFonte(cfg, { assunto: "Responsabilidade civil", n: 2, formato: "ce" }));
ok(r.itens?.questoes?.length === 2 && r.n === 2 && /com gabarito certo e \d+ com gabarito errado/.test(pedidos[0].corpo) && /0 com gabarito certo e 4 com gabarito errado/.test(pedidos[1].corpo) && r.itens?.extras?.length === 2, "sem fonte C/E: cotas explícitas na 1ª, reposição só do lado faltante e extras equilibradas");

// gerarQuestoesSemFonte com web: true (MC e C/E): 2ª chamada preserva responderChatWebGemini (google_search), reúne fontes/custos e preserva selo por chamada.
const respWeb = (payload, urls) => ({
  candidates: [{
    content: { parts: [{ text: JSON.stringify(payload) }] },
    groundingMetadata: urls.length ? { groundingChunks: urls.map((u, i) => ({ web: { uri: u, title: `Fonte ${i}` } })) } : {},
  }],
  usageMetadata: { promptTokenCount: 800, candidatesTokenCount: 400 },
});
const fetchAnt = globalThis.fetch;
pedidos = [];
const filaWeb = [
  respWeb({ questoes: [sfLonga(1), sfLonga(2), sfLonga(3), sfLonga(4), sfOk1] }, ["https://exemplo.gov.br/a"]),
  respWeb({ questoes: [sfOk2] }, ["https://exemplo.gov.br/a", "https://exemplo.gov.br/b"]),
];
globalThis.fetch = async (url, o) => {
  if (/professor revisor/.test(String(o && o.body))) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ pareceres: [] }) }] } }] }), { status: 200 });
  pedidos.push({ url: String(url), corpo: String(o && o.body) });
  return new Response(JSON.stringify(filaWeb.shift()), { status: 200 });
};
const loteWeb = Q.abrirLote();
const resWeb = await IA.gerarQuestoesSemFonte(cfg, { assunto: "Responsabilidade civil", n: 2, formato: "mc", web: true });
loteWeb.fechar();
ok(pedidos.length === 2 && pedidos.every((p) => /google_search/.test(p.corpo)), "sem fonte web: reposição preserva google_search (não cai para sem busca)");
ok(resWeb.questoes.length === 2 && resWeb.questoes.every((q) => q.selo === "web") && resWeb.fontesWeb.length === 2 && loteWeb.lote.conferencias[0].chamadas.length === 2, "sem fonte web: reúne fontes deduplicadas, custos das 2 chamadas e mantém selo web");
ok(resWeb.questoes[0].fontesWeb.length === 1 && resWeb.questoes[1].fontesWeb.length === 2, "sem fonte web: cada questão carrega apenas as fontes da chamada que a gerou");

// Web C/E: 1ª chamada com fonte (web) + 2ª chamada sem groundingChunks (semfonte) — preserva selo e fontes por questão.
pedidos = [];
const filaWebCE = [
  respWeb({ itens: [sfCE_C1] }, ["https://exemplo.gov.br/ce"]),
  respWeb({ itens: [sfCE_E1] }, []),
];
globalThis.fetch = async (url, o) => {
  if (/professor revisor/.test(String(o && o.body))) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ pareceres: [] }) }] } }] }), { status: 200 });
  pedidos.push({ url: String(url), corpo: String(o && o.body) });
  return new Response(JSON.stringify(filaWebCE.shift()), { status: 200 });
};
const loteWebCE = Q.abrirLote();
const resWebCE = await IA.gerarQuestoesSemFonte(cfg, { assunto: "Responsabilidade civil", n: 2, formato: "ce", web: true });
loteWebCE.fechar();
globalThis.fetch = fetchAnt;
const qWebCE = resWebCE.questoes.find((q) => q.selo === "web"), qSemCE = resWebCE.questoes.find((q) => q.selo === "semfonte");
ok(pedidos.length === 2 && pedidos.every((p) => /google_search/.test(p.corpo)) && resWebCE.questoes.length === 2 && qWebCE && qWebCE.fontesWeb.length === 1 && qSemCE && qSemCE.fontesWeb.length === 0, "sem fonte web C/E: preserva selo e fontes por chamada (web na 1ª, semfonte sem links na 2ª)");

if (erros.length) { console.error("FALHAS:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("questoes-conferencia: tudo certo.");

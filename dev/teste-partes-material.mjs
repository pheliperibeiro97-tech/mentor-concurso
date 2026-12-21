// De que parte do material saem as questões (src/partes-material.js) e repetição contra as guardadas.
// Textos sintéticos. Uso: node dev/teste-partes-material.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const mod = (x) => import(pathToFileURL(resolve(aqui, "..", "src", x)).href);
const P = await mod("partes-material.js"), R = await mod("questoes-reais.js"), C = await mod("questoes-conferencia.js"), F = await mod("fontes-multi.js");
const erros = []; const ok = (c, m) => { if (!c) erros.push(m); };

// ---- sumário ----
const corpo = "Decadência\nA decadência extingue o próprio direito pelo decurso do prazo fixado em lei ou no contrato.\nPrescrição\nA prescrição atinge a pretensão, e não o direito, e por isso admite renúncia depois de consumada.";
for (const [nome, s] of Object.entries({
  pontilhado: "Sumário\n1. Decadência ........ 4\n2. Prescrição ........ 9\n2.1 Prazos ........ 12",
  "pontilhado sem cabeçalho": "Decadência ............ 4\nPrescrição ............ 9\nPrazos ................ 12",
  "números e títulos separados pelo PDF": "11.1 4\n11.2 5\n11.2.1 10\nDecadência ................\nPrescrição ................",
  "título e página, sem pontos": "ÍNDICE\nDecadência 4\nPrescrição 9\nPrazos especiais 12",
  "numerado, sem página": "Índice\n5.1) Decadência\n5.2) Prescrição\n5.3) Listas de temas",
  "só os títulos, que voltam no corpo": "Sumário\nDecadência\nPrescrição",
})) ok(P.semSumario(`${s}\n\n${corpo}`) === corpo, `sumário (${nome}): ${P.semSumario(`${s}\n\n${corpo}`)}`);
for (const t of [
  corpo,
  "Art. 26. O direito caduca em:\nI - trinta dias;\nII - noventa dias.\nArt. 27. Prescreve em cinco anos a pretensão.",
  "São aplicáveis:\nSúmula 370\nSúmula 385\nSúmula 387\nSúmula 402\nSúmula 479\nSúmula 532",
  "O índice de correção é o IPCA.\nÍndice\nde correção monetária aplicável às dívidas civis, conforme a lei e o contrato firmado entre as partes.",
  "1. Conceito\nA posse é o exercício de fato de algum dos poderes da propriedade.\n2. Efeitos\nO possuidor tem direito aos frutos.",
]) ok(P.semSumario(t) === t, "sem sumário, o texto fica igual: " + P.semSumario(t));

// ---- divisão ----
const secao = (i) => `${Math.floor(i / 10) + 1}.${(i % 10) + 1} Tema sintético ${i}\n` + Array.from({ length: 12 }, (_, j) => `A regra ${i}x${j} do tema sintético número ${i} exige requisito próprio, prazo contado do fato e prova a cargo de quem alega.`).join("\n");
const grande = Array.from({ length: 100 }, (_, i) => secao(i)).join("\n\n"); // ~150 mil caracteres
const partes = P.dividir(grande, 6000);
ok(partes.join("") === grande, "as partes somadas são o texto inteiro");
ok(partes.every((p) => p.length <= 6000) && Math.min(...partes.map((p) => p.length)) > 1500, "tamanho das partes: " + partes.map((p) => p.length).join());
ok(partes.slice(1).every((p) => /^\d+\.\d+ Tema/.test(p)), "corta nos títulos");
ok(P.dividir("curto", 6000).length === 1 && P.dividir("x".repeat(20000), 6000).every((p) => p.length <= 6000), "texto curto e texto sem quebra");

// ---- escolha ----
const total = partes.length, decil = (i) => Math.floor((i * 5) / total);
const lote1 = P.escolherPartes(partes, 5);
ok(new Set(lote1.map(decil)).size === 5, "5 questões: uma em cada quinto do material: " + lote1);
ok(!lote1.includes(0), "não começa pela abertura");
// Lotes seguidos: cada parte é usada uma vez antes de qualquer repetição.
const feitas = [], vistas = [];
for (let l = 0; l < Math.ceil(total / 5); l++) for (const i of P.escolherPartes(partes, 5, feitas)) { vistas.push(i); feitas.push({ trecho: partes[i].split("\n")[2] }); }
ok(new Set(vistas.slice(0, total)).size === total, `${total} partes em ${Math.ceil(total / 5)} lotes, sem repetir: ${vistas}`);
ok(P.usosPorParte(partes, [{ trecho: "a REGRA 50x3, do tema sintético número 50 exige requisito próprio" }, { trecho: "frase que não está em parte nenhuma do material" }, {}]).reduce((a, b) => a + b) === 1, "uso contado pelo trecho, sem depender de caixa e pontuação");
// Sinal fraco de questão: perde a vez, mas não é cortado.
const comSinal = partes.slice(0, 6).map((p, i) => (i === 3 ? p + "\nNesse caso, João responde por quê?" : p));
ok(P.pareceQuestao(comSinal[3]) && !P.escolherPartes(comSinal, 5).includes(3) && P.escolherPartes(comSinal, 6).includes(3), "sinal fraco: prefere outra parte, e usa se não houver outra");
ok(P.escolherPartes(["https://exemplo.invalid", partes[0]], 2).join() === "1", "parte sem teoria não entra");

// ---- amostra de várias fontes ----
const trechos = partes.map((texto, i) => ({ rotulo: "p" + i, texto: texto.slice(0, 1500) }));
const am = (q) => F.selecionarTrechos([{ fonte: { titulo: "x" }, trechos }], "", 15000, q).escolhidos; // 5 trechos de 3.000 (Onda 4)
const am1 = am([]), am2 = am(am1.map((t) => ({ trecho: t.texto.split("\n")[2] })));
ok(am1.length === 5 && am2.length === 5 && !am2.some((t) => am1.some((x) => x.ordem === t.ordem)), "várias fontes: a segunda amostra usa trechos novos");

// ---- questões já guardadas no app que aparecem no material ----
const enun = "João celebrou contrato de compra e venda com Pedro, que faleceu antes da entrega do bem, deixando dois herdeiros menores e nenhum testamento conhecido pela família.";
const altsR = ["os herdeiros respondem nos limites das forças da herança recebida", "a obrigação se extingue de pleno direito com a morte do devedor"];
const guardada = [{ enunciado: enun, alternativas: altsR }];
const antes = "A herança responde pelo pagamento das dívidas do falecido.", depois = "Feita a partilha, cada herdeiro responde na proporção da parte que lhe coube.";
let s = R.tirarConhecidas([{ n: 1, texto: `${antes}\n${enun.slice(0, 90)}\n${enun.slice(90)}` }, { n: 2, texto: `${altsR[0]}\n${altsR[1]}\n${depois}` }], guardada);
ok(!/João|pleno direito|forças da herança/.test(s.map((x) => x.texto).join()) && s[0].texto.startsWith(antes) && s[1].texto.endsWith(depois) && s[1].n === 2 && s[0].texto.includes(R.MARCA), "prova guardada sai sem marca, e só ela: " + JSON.stringify(s));
const lei = "Art. 1.997. A herança responde pelo pagamento das dívidas do falecido; mas, feita a partilha, só respondem os herdeiros, cada qual em proporção da parte que na herança lhe coube.";
s = R.tirarConhecidas([{ texto: lei }], [{ enunciado: `Maria e José são herdeiros de Antônio e discutem em juízo quem paga o credor habilitado depois de encerrado o inventário. ${"O juiz ouviu as partes e o Ministério Público antes de decidir a controvérsia. ".repeat(4)} ${lei}`, alternativas: [] }]);
ok(s[0].texto === lei, "artigo de lei transcrito numa questão não sai do material");

// ---- repetição contra as guardadas ----
const q = (trecho, enunciado, certa, outras = ["Distrator sintético um com extensão equivalente", "Distrator sintético dois com extensão equivalente", "Distrator sintético três com extensão equivalente"]) => ({ trecho, enunciado, alternativas: [{ texto: certa, certa: true }, ...outras.map((texto) => ({ texto, certa: false }))], justificativa: "Consta da fonte." });
const T1 = "A pretensão de reparação civil prescreve em três anos, contados do conhecimento do dano e da autoria.", T2 = "A pretensão relativa à tutela prescreve em quatro anos, contados da aprovação das contas do tutor.";
const exist = [C.fatoGuardado({ formato: "mc", enunciado: "Em quanto tempo prescreve a pretensão de reparação civil por dano?", alternativas: ["x", "Em três anos, contados do conhecimento do dano"], gabarito: 1, trecho: T1 })];
const conf = (x, e = exist, formato = "mc") => C.conferirItens([x], { formato, fonte: T1 + "\n" + T2, existentes: e });
ok(conf(q(T1, "Qual o prazo para pedir reparação civil?", "Três anos, contados do conhecimento do dano")).descartados[0]?.motivo === "repete uma questão que já existe", "mesmo ponto com outra redação: repetida");
ok(conf(q(T2, "Em quanto tempo prescreve a pretensão relativa à tutela?", "Em quatro anos, contados da aprovação das contas")).aceitos.length === 1, "outro ponto do mesmo texto: aceita");
const ce = { trecho: T1, afirmacao: "A pretensão de reparação civil prescreve em cinco anos, contados do conhecimento do dano.", gabarito: "errado", justificativa: "Prescreve em três anos." };
ok(conf(ce, [C.fatoGuardado({ formato: "ce", enunciado: "A pretensão de reparação civil prescreve em três anos, contados do conhecimento do dano.", trecho: T1 })], "ce").aceitos.length === 0, "C/E: a versão errada do mesmo ponto é repetição");
ok(conf(q(T2, "O prazo da tutela corre de quando?", "Da aprovação das contas"), [C.fatoGuardado({ formato: "mc", enunciado: "Na curatela, qual é o termo inicial da prestação anual devida ao juízo?", alternativas: ["Da aprovação das contas"], gabarito: 0 })]).aceitos.length === 1, "mesma resposta para outra pergunta não é repetição");
const muitas = Array.from({ length: 3000 }, (_, i) => C.fatoGuardado({ formato: "mc", enunciado: `Pergunta sintética ${i} sobre o requisito do tema ${i * 7} no contrato`, alternativas: [`Resposta sintética ${i} com requisito próprio`], gabarito: 0, trecho: `A regra ${i} do tema exige requisito próprio e prazo` }));
const t0 = Date.now(); conf(q(T2, "Em quanto tempo prescreve a pretensão relativa à tutela?", "Em quatro anos"), muitas);
ok(Date.now() - t0 < 2000, `3.000 questões guardadas: ${Date.now() - t0} ms`);

if (erros.length) { console.error("FALHAS:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("partes-material: tudo certo.");

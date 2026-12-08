// Teste da conferência dos flashcards gerados (src/flashcards-fonte.js): repetição e acréscimo
// ao que a fonte diz. Os cartões «reais» abaixo são os 10 que o Gemini devolveu no teste real
// de 08/12/2026 (resumo sintético de Responsabilidade civil), em que o usuário apontou os
// problemas: 4 e 5 repetem o dano in re ipsa, 2 e 7 a atividade de risco, 9 vai além do
// resumo sobre o art. 186 e 10 generaliza o prazo. Uso: node dev/teste-flashcards-fonte.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

const aqui = dirname(fileURLToPath(import.meta.url));
const F = await import(pathToFileURL(resolve(aqui, "..", "src/flashcards-fonte.js")).href);
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };

const FONTE = "Responsabilidade civil subjetiva: exige ato ilícito, culpa, dano e nexo causal (arts. 186 e 927 do Código Civil). A objetiva dispensa culpa nos casos previstos em lei ou quando a atividade implicar risco (art. 927, parágrafo único). Prescrição: a pretensão de reparação civil prescreve em três anos (art. 206, § 3º, V, do Código Civil), contados, em regra, da ciência do dano e de sua autoria (actio nata). Dano moral: lesão a direito da personalidade; dispensa prova do prejuízo em hipóteses como inscrição indevida em cadastro de inadimplentes (dano in re ipsa).";
const c = (frente, verso, extra = {}) => ({ frente, verso, ...extra });
const REAIS = [
  c("Qual é o requisito essencial que distingue a responsabilidade civil objetiva da subjetiva, conforme o Código Civil?", "A culpa (elemento subjetivo), que é dispensada na responsabilidade objetiva."),
  c("Em que hipótese a atividade de um agente impõe a aplicação da responsabilidade civil objetiva, independentemente de previsão legal específica?", "Quando a atividade normalmente desenvolvida pelo autor do dano implicar, por sua natureza, risco para os direitos de outrem (art. 927, parágrafo único, CC)."),
  c("Qual o prazo prescricional aplicável à pretensão de reparação civil e qual o seu marco inicial segundo a teoria da actio nata?", "Três anos; o prazo inicia-se a partir da ciência inequívoca do dano e de sua autoria."),
  c("O que caracteriza o dano moral 'in re ipsa' e qual a sua principal consequência processual?", "É o dano que decorre da própria gravidade do fato (presumido); sua consequência é a dispensa da prova do prejuízo sofrido."),
  c("A inscrição indevida em cadastro de inadimplentes configura qual tipo de dano na responsabilidade civil?", "Dano moral in re ipsa (dano presumido)."),
  c("Para a configuração da responsabilidade civil subjetiva, quais são os quatro pressupostos cumulativos necessários?", "Ato ilícito, culpa (lato sensu), dano e nexo causal."),
  c("É possível a aplicação da responsabilidade objetiva fora das hipóteses expressamente previstas em lei?", "Sim, quando a atividade normalmente desenvolvida pelo autor do dano implicar, por sua natureza, risco para os direitos de outrem."),
  c("O conceito de 'lesão a direito da personalidade' está intrinsecamente ligado a qual modalidade de dano?", "Dano moral."),
  c("Na responsabilidade civil subjetiva, o dever de indenizar surge da conjugação dos arts. 186 e 927 do CC. O que o art. 186 define?", "Define o ato ilícito, caracterizado pela ação ou omissão voluntária, negligência ou imprudência que viola direito e causa dano a outrem."),
  c("A prescrição de três anos para a reparação civil aplica-se a todas as formas de responsabilidade (subjetiva e objetiva)?", "Sim, o art. 206, § 3º, V, do Código Civil estabelece o prazo de três anos para a pretensão de reparação civil, sem distinguir a natureza da responsabilidade."),
];

// 1) Os 10 reais: 4 (vai além) e 9 (art. 186 além do resumo) caem por falta de apoio; 7 repete o 2.
const r = F.conferirFlashcards(REAIS, FONTE, 10);
const idx = (lista) => lista.map((x) => REAIS.indexOf(x.card || x) + 1);
ok(idx(r.descartados).includes(4), "cartão 4 (dano in re ipsa com o que a fonte não diz) descartado");
ok(idx(r.descartados).includes(7), "cartão 7 (repete o 2: atividade de risco) descartado");
ok(idx(r.descartados).includes(9), "cartão 9 (definição do art. 186 que o resumo não traz) descartado");
ok(r.descartados.find((d) => REAIS.indexOf(d.card) === 6).motivo.startsWith("repete"), "o 7 sai como repetição");
ok(/sem apoio/.test(r.descartados.find((d) => REAIS.indexOf(d.card) === 8).motivo), "o 9 sai por falta de apoio");
ok(idx(r.aceitos).includes(1) && idx(r.aceitos).includes(3) && idx(r.aceitos).includes(6) && idx(r.aceitos).includes(8), "cartões bons ficam (1, 3, 6, 8)");
ok(r.aceitos.length < 10, "a fonte curta não fecha 10 cartões");

// 2) Trecho de apoio: tem de estar na fonte (reticências e acento tolerados; paráfrase não).
ok(F.trechoNaFonte("a pretensão de reparação civil prescreve em três anos", FONTE), "trecho literal aceito");
ok(F.trechoNaFonte("A PRETENSAO DE REPARACAO CIVIL prescreve em tres anos...", FONTE), "trecho sem acento e com reticências aceito");
ok(!F.trechoNaFonte("o art. 186 define ato ilícito como ação ou omissão voluntária", FONTE), "trecho inventado recusado");
const comTrecho = F.conferirFlashcards([c("Prazo da reparação civil?", "Três anos.", { trecho: "prescreve em três anos" }), c("Quem define ato ilícito?", "O art. 186.", { trecho: "art. 186 define ato ilícito por ação ou omissão voluntária" })], FONTE, 5);
ok(comTrecho.aceitos.length === 1 && /trecho citado/.test(comTrecho.descartados[0].motivo), "cartão com trecho fora da fonte descartado");

// 3) Artigo e número que a fonte não tem.
ok(/art\. 944/.test(F.semApoio(c("Indenização?", "Mede-se pela extensão do dano (art. 944)."), FONTE)), "artigo ausente da fonte acusado");
ok(/10/.test(F.semApoio(c("Prazo?", "10 anos."), FONTE)), "número ausente da fonte acusado");
ok(F.semApoio(c("Prazo da pretensão de reparação civil?", "Três anos (art. 206, § 3º, V)."), FONTE) === "", "artigo e número da fonte aceitos");

// 4) Repetição: mesmo conceito declarado, mesmo trecho, mesma resposta.
ok(F.repete(c("a?", "x", { conceito: "Dano in re ipsa" }), c("b?", "y", { conceito: "dano in re ipsa" })) === "mesmo conceito", "conceito igual (caixa diferente) = repetição");
ok(/trecho/.test(F.repete(c("a?", "x", { trecho: "dispensa prova do prejuízo em hipóteses como inscrição indevida" }), c("b?", "y", { trecho: "dispensa prova do prejuízo em hipóteses como inscrição indevida em cadastro" }))), "mesmo trecho = repetição");
ok(F.repete(c("Prazo?", "Três anos."), c("Pressupostos?", "Ato ilícito, culpa, dano e nexo causal.")) === "", "cartões diferentes não são repetição");
ok(F.repete(c("Dano moral é o quê?", "Dano moral."), c("Inscrição indevida gera?", "Dano moral in re ipsa.")) === "", "resposta curta parecida não basta para acusar repetição");

// 5) n corta o excesso; sem fonte, só a repetição é conferida.
const muitos = [c("P1?", "Ato ilícito, culpa, dano."), c("P2?", "Três anos de prazo prescricional."), c("P3?", "Lesão a direito da personalidade.")];
ok(F.conferirFlashcards(muitos, FONTE, 2).aceitos.length === 2, "n=2 devolve 2");
ok(F.conferirFlashcards([c("x?", "Qualquer coisa inventada sobre outro assunto completamente."), c("x?", "Qualquer coisa inventada sobre outro assunto completamente.")], "", 5).aceitos.length === 1, "sem fonte: só tira a repetição");

// 6) Coletor e resumo do descarte.
const col = [];
const antes = F.coletarConferencias(col);
F.registrarConferencia({ pedidos: 3 });
F.coletarConferencias(antes);
F.registrarConferencia({ pedidos: 9 });
ok(col.length === 1 && col[0].pedidos === 3, "coletor recebe só enquanto ativo");
ok(F.resumoDescartes(r.descartados) === `${r.descartados.filter((d) => d.motivo.startsWith("repete")).length === 1 ? "1 repetia outro cartão" : r.descartados.filter((d) => d.motivo.startsWith("repete")).length + " repetiam outros cartões"}; ${r.descartados.filter((d) => !d.motivo.startsWith("repete")).length} traziam o que a fonte não diz`, "resumo do descarte conta os dois motivos");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("teste-flashcards-fonte: tudo ok");

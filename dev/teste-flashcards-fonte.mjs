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

// 1) Os 10 reais. Onda 2 (princípio 3, material é base e não teto): 4 (vai além) e 9 (art. 186, correto pelo
// Código Civil, que o resumo não traz) FICAM, com sinal para a revisão da IA e marcados «conhecimento geral».
// Só o 7 cai: repete o 2.
const r = F.conferirFlashcards(REAIS, FONTE, 10);
const idx = (lista) => lista.map((x) => REAIS.indexOf(x.card || x) + 1);
ok(idx(r.descartados).join() === "7" && r.descartados[0].motivo.startsWith("repete"), "só o 7 sai, como repetição: " + JSON.stringify(r.descartados.map((d) => d.motivo)));
const c9 = r.aceitos.find((x) => REAIS.indexOf(x) === 8);
ok(c9 && c9._sinais && c9._sinais.length === 1 && c9.alemDoMaterial === true, "o 9 fica com sinal e marcado além do material: " + JSON.stringify(c9 && c9._sinais));
ok(!Object.keys(c9 || {}).includes("_sinais"), "o sinal não é enumerável (não vai ao banco)");
ok([1, 3, 6, 8].every((k) => idx(r.aceitos).includes(k)), "cartões bons ficam (1, 3, 6, 8)");
ok(!r.aceitos.find((x) => REAIS.indexOf(x) === 0)._sinais, "cartão apoiado no material não leva sinal");

// 2) Trecho de apoio: tem de estar na fonte (reticências e acento tolerados; paráfrase não).
ok(F.trechoNaFonte("a pretensão de reparação civil prescreve em três anos", FONTE), "trecho literal aceito");
ok(F.trechoNaFonte("A PRETENSAO DE REPARACAO CIVIL prescreve em tres anos...", FONTE), "trecho sem acento e com reticências aceito");
ok(!F.trechoNaFonte("o art. 186 define ato ilícito como ação ou omissão voluntária", FONTE), "trecho inventado recusado");
const comTrecho = F.conferirFlashcards([c("Prazo da reparação civil?", "Três anos.", { trecho: "prescreve em três anos" }), c("Quem define ato ilícito?", "O art. 186.", { trecho: "art. 186 define ato ilícito por ação ou omissão voluntária" })], FONTE, 5);
ok(comTrecho.aceitos.length === 2 && /trecho citado/.test(comTrecho.aceitos[1]._sinais[0]) && !comTrecho.aceitos[1].alemDoMaterial, "cartão com trecho fora da fonte fica com sinal (trecho errado não é «conhecimento geral»)");

// 3) Artigo e número que a fonte não tem.
ok(/art\. 944/.test(F.semApoio(c("Indenização?", "Mede-se pela extensão do dano (art. 944)."), FONTE)), "artigo ausente da fonte acusado");
ok(/10/.test(F.semApoio(c("Prazo?", "10 anos."), FONTE)), "número ausente da fonte acusado");
ok(F.semApoio(c("Prazo da pretensão de reparação civil?", "Três anos (art. 206, § 3º, V)."), FONTE) === "", "artigo e número da fonte aceitos");

// 4) Repetição: mesmo conceito declarado, mesmo trecho, mesma resposta.
ok(F.repete(c("João foi negativado por engano. Precisa provar o prejuízo?", "Não: o dano moral dispensa prova do prejuízo na inscrição indevida.", { conceito: "Dano in re ipsa" }), c("Maria foi negativada. Precisa provar?", "Não, o dano moral dispensa prova.", { conceito: "dano in re ipsa" })) === "mesmo conceito", "conceito igual (caixa diferente) e mesmo conteúdo = repetição");
ok(F.repete(c("O que caracteriza o dano moral sob a ótica da lesão a direitos?", "O dano moral é caracterizado pela lesão a direito da personalidade.", { conceito: "Dano Moral", trecho: "Dano moral: lesão a direito da personalidade" }), c("Em um caso de inscrição indevida em cadastro de inadimplentes, o autor precisa produzir provas específicas do prejuízo sofrido para configurar o dano moral?", "Não, pois trata-se de dano in re ipsa, que dispensa a prova do prejuízo.", { conceito: "Dano Moral", trecho: "dispensa prova do prejuízo em hipóteses como inscrição indevida em cadastro de inadimplentes (dano in re ipsa)" })) === "", "real r3: o mesmo rótulo amplo com fatos distintos (definição x in re ipsa) não é repetição");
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
ok(F.resumoDescartes([{ motivo: "repete outro cartão (mesmo conceito)" }, { motivo: "sem apoio na fonte: art. 944 não está na fonte" }, { motivo: "sem apoio na fonte: diz «só», e a fonte não afirma isso" }, { motivo: "sem apoio na fonte: a pergunta pede o único meio ou ato, e a fonte não diz que é o único" }]) === "1 repetia outro cartão; 1 trazia o que a fonte não diz; 2 davam a entender exclusividade ou regra geral que a fonte não afirma (“só”, “único”, “sempre”, “qual é o ato”)", "resumo do descarte separa repetição, acréscimo e exclusividade");

// 7) Exclusividade inferida (revisão 2): a fonte diz que o despacho INTERROMPE, não que é o único.
const FONTE_C = "A interrupção da prescrição somente poderá ocorrer uma vez (art. 202), e o despacho do juiz que ordenar a citação a interrompe (art. 202, I). A renúncia da prescrição só vale depois que ela se consumar e sem prejuízo de terceiro (art. 191).";
const card6 = c("Quantas vezes pode ocorrer a interrupção da prescrição e qual ato judicial a deflagra?", "A interrupção só pode ocorrer uma vez, sendo deflagrada pelo despacho do juiz que ordenar a citação.", { trecho: "A interrupção da prescrição somente poderá ocorrer uma vez (art. 202), e o despacho do juiz que ordenar a citação a interrompe (art. 202, I)." });
ok(/único/.test(F.semApoio(card6, FONTE_C)), "cartão 6 real («qual ato judicial a deflagra») descartado: pede o único ato");
ok(/só\/somente\/apenas/.test(F.exclusividade(c("O que interrompe a prescrição?", "Só o despacho do juiz que ordena a citação."), "o despacho do juiz que ordenar a citação a interrompe")), "«só o despacho» sem «só» na fonte: descartado");
ok(F.exclusividade(c("Que efeito tem o despacho que ordena a citação sobre a prescrição?", "Interrompe a prescrição."), "o despacho do juiz que ordenar a citação a interrompe") === "", "a pergunta pelo efeito (o que a fonte afirma) passa");
ok(F.exclusividade(c("Quantas vezes a prescrição pode ser interrompida?", "Somente uma vez."), "A interrupção da prescrição somente poderá ocorrer uma vez") === "", "«somente» que está na fonte passa");
ok(F.exclusividade(c("A renúncia vale antes da consumação?", "Não: só vale depois de consumada."), "A renúncia da prescrição só vale depois que ela se consumar") === "", "«só vale» da fonte passa");
ok(/todos\/qualquer/.test(F.semApoio(REAIS[9], FONTE)), "cartão 10 real («a todas as formas») agora descartado por generalidade");
ok(/único/.test(F.exclusividade(c("Qual é o meio de interromper a prescrição?", "O despacho que ordena a citação."), FONTE_C)), "«qual é o meio» pede o único");
ok(F.exclusividade(c("Qual é o único meio?", "O despacho."), "o único meio é o despacho") === "", "com «único» na fonte, a pergunta pelo único passa");

// 8) Nível: lembrança direta não conta como difícil, mesmo marcada como aplicação.
ok(F.ehLembranca(c("Qual o prazo prescricional para a reparação civil?", "Três anos.", { nivel: "aplicacao" })), "forma de lembrança vence a marca «aplicacao»");
ok(F.ehLembranca(c("Quais são os quatro elementos da responsabilidade subjetiva?", "Ato ilícito, culpa, dano e nexo.", { nivel: "contraste" })), "«quais são os quatro elementos» é lembrança");
ok(F.ehLembranca(c("Pergunta qualquer de caso concreto bem longa?", "Resposta.", { nivel: "lembranca" })), "marca «lembranca» é lembrança");
ok(F.ehLembranca(c("Pergunta sem marca de tipo?", "Resposta.")), "sem marca: não conta como difícil");
ok(F.ehLembranca(c("Se uma lei não estipular um prazo prescricional específico para uma pretensão, qual é o prazo geral aplicado?", "O prazo é de dez anos.", { nivel: "aplicacao" })), "real r3: verso que só dá o prazo é lembrança, mesmo em forma de caso");
ok(F.ehLembranca(c("João sofreu um dano civil. Qual o prazo para que sua pretensão de reparação prescreva?", "A pretensão prescreve em três anos.", { nivel: "aplicacao" })), "real r3: «A pretensão prescreve em três anos» é lembrança");
ok(F.ehLembranca(c("A partir de que momento inicia-se, em regra, a contagem do prazo prescricional para a pretensão de reparação civil?", "Inicia-se a partir da ciência do dano e de sua autoria (actio nata).", { nivel: "aplicacao" })), "real r3: pergunta pelo marco inicial é lembrança");
ok(!F.ehLembranca(c("Um devedor deseja renunciar à prescrição antes de ela se completar. A renúncia vale?", "Não: a renúncia só vale depois que a prescrição se consumar e sem prejuízo de terceiro.", { nivel: "excecao" })), "real r3: caso com regra e condição continua difícil");
ok(!F.ehLembranca(c("Um autor ajuizou uma ação e o juiz ordenou a citação. Qual o efeito desse despacho na contagem do prazo prescricional?", "O despacho que ordena a citação interrompe a prescrição.", { nivel: "aplicacao" })), "real r3: caso com efeito jurídico continua difícil");
ok(!F.ehLembranca(c("João teve o nome inscrito indevidamente no cadastro de inadimplentes. Precisa provar o prejuízo para ter indenização?", "Não: nessa hipótese o dano moral dispensa prova do prejuízo.", { nivel: "aplicacao" })), "caso concreto marcado como aplicação é difícil");
ok(!F.ehLembranca(c("Diferencie o objeto da decadência do objeto da prescrição.", "A prescrição atinge a pretensão; a decadência, o direito potestativo.", { nivel: "contraste" })), "contraste é difícil");
// Revisão 4: enumeração e regra em abstrato são lembrança, seja qual for a marca da IA.
ok(F.ehLembranca(c("Em quais circunstâncias a responsabilidade civil objetiva é aplicada segundo o Código Civil?", "Nos casos previstos em lei ou quando a atividade desenvolvida implicar risco.", { nivel: "excecao" })), "real r3: «em quais circunstâncias» (enumeração) é lembrança, mesmo marcada como exceção");
ok(F.ehLembranca(c("Em que hipóteses a responsabilidade civil dispensa a comprovação de culpa?", "Nos casos previstos em lei ou quando a atividade implicar risco.", { nivel: "excecao" })), "real r3: «em que hipóteses» (enumeração) é lembrança");
ok(F.ehLembranca(c("As causas que impedem, suspendem ou interrompem a prescrição aplicam-se à decadência?", "Não, salvo disposição legal em contrário.", { nivel: "excecao" })), "real r3: regra em abstrato (sem caso nem contraste) é lembrança");
ok(F.ehLembranca(c("Quais são os requisitos cumulativos para que a renúncia da prescrição seja válida?", "Depois da consumação e sem prejuízo de terceiro.", { nivel: "excecao" })), "real r3: «quais são os requisitos» é lembrança");
ok(!F.ehLembranca(c("Um indivíduo sofre um dano e descobre sua autoria hoje. A partir de quando começa a fluir o prazo prescricional de três anos para a reparação civil?", "A partir da ciência do dano e de sua autoria.", { nivel: "aplicacao" })), "real r3: regra aplicada a um caso concreto é difícil");
ok(!F.ehLembranca(c("Qual a diferença de atuação do juiz frente à decadência legal e à decadência convencional?", "Na legal, conhece de ofício; na convencional, não pode suprir a alegação.", { nivel: "contraste" })), "real r3: contraste entre conceitos é difícil");
ok(F.ehLembranca(c("Qual a regra da decadência convencional?", "A parte pode alegá-la em qualquer grau; o juiz não pode suprir.", { nivel: "contraste" })), "marca «contraste» sem pedir diferença é lembrança");
ok(F.ehLembranca(c("Um devedor pode renunciar à prescrição antes de ela se consumar? Quais requisitos devem ser observados?", "Não, a renúncia só vale depois que a prescrição se consumar e sem prejuízo de terceiro.", { nivel: "excecao" })), "real r4: sujeito genérico numa pergunta só (sem fato narrado) é lembrança");
ok(F.exclusividade(c("Um indivíduo sofreu um dano, mas só descobriu a autoria do ato ilícito seis meses após o evento danoso. A partir de qual momento começa a fluir o prazo prescricional de três anos?", "O prazo começa a fluir a partir da ciência do dano e de sua autoria."), "A pretensão de reparação civil prescreve em três anos, contados, em regra, da ciência do dano e de sua autoria.") === "", "real r4: «só» no fato narrado do caso não é exclusividade inferida");
ok(F.exclusividade(c("João foi negativado. Em que hipótese o dano dispensa prova?", "Só na inscrição indevida."), "O dano moral dispensa prova do prejuízo na inscrição indevida.") !== "", "«só» na resposta de um caso continua barrado");
ok(!F.ehLembranca(c("Em um contrato, as partes estipularam um prazo decadencial. O juiz pode reconhecê-lo de ofício se a parte interessada não o alegar?", "Não, o juiz não pode suprir a alegação de decadência convencional.", { nivel: "aplicacao" })), "real r4: fato narrado (as partes estipularam) e pergunta é caso concreto: difícil");
ok(F.ehLembranca(c("Se a decadência for convencional, o juiz pode reconhecê-la de ofício?", "Não, o juiz não pode suprir a alegação.", { nivel: "aplicacao" })), "«se» sem sujeito determinado é regra em abstrato: lembrança");
ok(!F.ehLembranca(c("Se uma empresa inscreve indevidamente o nome de um consumidor em cadastro de inadimplentes, o consumidor precisa provar o prejuízo?", "Não: o dano é in re ipsa.", { nivel: "aplicacao" })), "«se» com sujeito determinado é caso concreto: difícil");

// 9) avaliarGeracao: pedido difícil conta só os difíceis; misto completa com lembrança; médio conta todos.
const dif = (i) => c(`João, no caso ${i}, precisa provar o prejuízo para a indenização número ${i}?`, `Não ${i}.`, { nivel: "aplicacao" });
const lem = (i) => c(`Qual o prazo ${i}?`, `Três anos ${i}.`, { nivel: "lembranca" });
const ger = { cards: [dif(1), lem(1), dif(2), lem(2), lem(3)], conferencias: [{ descartados: [{ motivo: "repete outro cartão (mesmo conceito)" }], limite: { motivo: "Só dois casos." } }] };
let pl = F.avaliarGeracao(ger, 5, "dificil");
ok(!pl.ok && pl.paraCriar.length === 2 && pl.nDificeis === 2 && pl.nLembranca === 3 && pl.misto.length === 5, `difícil: 2 difíceis, 3 de lembrança, misto 5 (${pl.paraCriar.length}/${pl.nLembranca}/${pl.misto.length})`);
ok(pl.misto[0] === ger.cards[0] && pl.misto[1] === ger.cards[2], "no misto, os difíceis vêm primeiro");
ok(pl.descartes === "1 repetia outro cartão" && pl.motivo === "Só dois casos.", "o plano traz descarte e motivo");
pl = F.avaliarGeracao(ger, 5, "medio");
ok(pl.ok && pl.paraCriar.length === 5, "médio: os 5 contam");
pl = F.avaliarGeracao(ger, 2, "dificil");
ok(pl.ok && pl.paraCriar.length === 2, "difícil com 2 pedidos e 2 difíceis: grava direto");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }

// Onda 2: o descarte da revisão da IA tem nome próprio (não é «trazia o que a fonte não diz»).
ok(F.resumoDescartes([{ motivo: "repete outro cartão (mesmo conceito)" }, { motivo: "revisão da IA: ADI 5953 declarou o inciso VIII inconstitucional" }]) === "1 repetia outro cartão; 1 tinha erro que a revisão da IA não conseguiu corrigir", "resumo nomeia o descarte da revisão da IA");
console.log("teste-flashcards-fonte: tudo ok");

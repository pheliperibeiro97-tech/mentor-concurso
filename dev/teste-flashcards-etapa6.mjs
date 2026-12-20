// Testes unitários da Etapa 6: níveis em 4 faixas, qualidade calibrada (bons vs ruins),
// regras verificáveis na fonte em muito_dificil, exclusividade em cláusula condicional,
// repetição contra existentes e avaliarGeracao com falha técnica vs insuficiência.
import {
  conferirFlashcards,
  defeitoQualidade,
  omiteRessalvaDaFonte,
  exclusividade,
  regrasValidasNaFonte,
  faixaNivelFlashcard,
  avaliarGeracao,
  resumoDescartes,
  MAX_TENTATIVAS_FC,
  chaveSubpedidoFC,
} from "../src/flashcards-fonte.js";

const falhas = [];
const ok = (c, msg) => { if (!c) falhas.push(msg); };

const FONTE = [
  "A pretensão de reparação civil prescreve em três anos, contados, em regra, da ciência do dano e de sua autoria (art. 206, § 3º, V, do Código Civil).",
  "A responsabilidade civil objetiva dispensa a demonstração de culpa nos casos previstos em lei ou quando a atividade normalmente desenvolvida implicar risco para os direitos de outrem (art. 927, parágrafo único).",
  "A renúncia da prescrição só vale depois que ela se consumar e sem prejuízo de terceiro (art. 191).",
  "A interrupção da prescrição somente poderá ocorrer uma vez, e o despacho do juiz que ordenar a citação a interrompe (art. 202, I).",
].join(" ");

// 1) Calibração de qualidade: defeitos objetivos caem; exemplos bons (termos técnicos repetidos e verso explicativo) passam!
{
  // Ruins (devem ser descartados)
  ok(/certo\/errado/.test(defeitoQualidade({ frente: "Qual o efeito do despacho que ordena a citação?", verso: "Incorreto. O despacho interrompe a prescrição." })),
    "verso começando com «Incorreto.» em pergunta aberta é descartado");
  ok(/sim\/não sem motivo/.test(defeitoQualidade({ frente: "João pode renunciar à prescrição antes da consumação?", verso: "Não." })),
    "sim/não seco («Não.») é descartado");
  ok(/sim\/não sem motivo/.test(defeitoQualidade({ frente: "Vale a renúncia?", verso: "Sim, é possível." })),
    "sim/não sem fundamento substantivo é descartado");
  ok(/entrega literalmente/.test(defeitoQualidade({
    frente: "A pretensão de reparação civil prescreve em três anos contados da ciência do dano; qual o prazo?",
    verso: "a pretensão de reparação civil prescreve em três anos contados da ciência do dano",
  })), "frente que entrega literalmente o verso longo é descartada");
  ok(/longo demais/.test(defeitoQualidade({ frente: "Explique a prescrição.", verso: "x".repeat(1505) })),
    "teto extremo de sanidade (> 1500 chars) é descartado");

  // Bons (NÃO podem sofrer falso positivo!)
  ok(defeitoQualidade({
    frente: "Na responsabilidade civil objetiva por atividade de risco, o que a regra do art. 927 dispensa para a configuração do dever de indenizar?",
    verso: "Dispensa a demonstração de culpa do agente quando a atividade normalmente desenvolvida implicar risco para os direitos de outrem.",
  }) === "", "pergunta que repete termos técnicos do tema sem entregar a resposta passa");
  ok(defeitoQualidade({
    frente: "João renunciou à prescrição antes de ela se consumar. A renúncia é válida?",
    verso: "Não: a renúncia da prescrição só vale depois que ela se consumar e sem prejuízo de terceiro (art. 191).",
  }) === "", "sim/não com motivo/fundamento passa");
  const versoExplicativo420 =
    "A responsabilidade civil objetiva dispensa a demonstração de culpa do agente nos casos previstos em lei ou quando a atividade normalmente desenvolvida implicar risco para os direitos de outrem, conforme o parágrafo único do art. 927 do Código Civil. Assim, mesmo sem negligência ou imprudência comprovada, basta demonstrar o dano e o nexo causal com a atividade de risco para que surja o dever de indenizar.";
  ok(versoExplicativo420.length > 350 && versoExplicativo420.length < 450 && defeitoQualidade({
    frente: "Qual o fundamento e o alcance prático da responsabilidade civil objetiva por atividade de risco?",
    verso: versoExplicativo420,
  }) === "", "resposta explicativa de ~400 caracteres passa sem falso positivo");
}

// 2) Refino de exclusividade: «apenas»/«só» na oração condicional inicial do fato narrado não gera falso positivo
{
  ok(exclusividade({
    frente: "Se João apenas descobriu a autoria do dano seis meses depois, a partir de quando corre o prazo?",
    verso: "A partir da ciência do dano e de sua autoria.",
  }, FONTE) === "", "«apenas» no fato condicional antes da vírgula não é exclusividade inferida");
  ok(exclusividade({
    frente: "Se João sofreu dano, qual ato interrompe?",
    verso: "Apenas a citação interrompe a prescrição.",
  }, "o despacho do juiz que ordenar a citação a interrompe") !== "", "«apenas» no verso continua barrado");
}

// 3) Regras verificáveis na fonte e classificação em 4 faixas
{
  const f1 = { frente: "Qual o prazo prescricional da reparação civil?", verso: "Três anos.", nivel: "lembranca", trecho: "A pretensão de reparação civil prescreve em três anos" };
  const f2 = { frente: "Qual o efeito do despacho do juiz que ordena a citação sobre a prescrição?", verso: "Interrompe a prescrição, podendo ocorrer uma vez (art. 202, I).", nivel: "lembranca", trecho: "o despacho do juiz que ordenar a citação a interrompe" };
  const f3 = {
    frente: "João exerce atividade de risco e causou dano sem culpa. Ele responde pelo dano?",
    verso: "Sim: na atividade de risco a responsabilidade objetiva dispensa a demonstração de culpa.",
    nivel: "aplicacao",
    trecho: "A responsabilidade civil objetiva dispensa a demonstração de culpa nos casos previstos em lei ou quando a atividade normalmente desenvolvida implicar risco",
    regras: ["A responsabilidade civil objetiva dispensa a demonstração de culpa nos casos previstos em lei"],
  };
  const f4 = {
    frente: "João ajuizou ação após três anos da ciência do dano, mas o juiz já havia ordenado a citação anteriormente. A nova interrupção vale?",
    verso: "Não: a interrupção da prescrição somente pode ocorrer uma vez, e a pretensão prescreve em três anos da ciência do dano.",
    nivel: "aplicacao",
    trecho: "A interrupção da prescrição somente poderá ocorrer uma vez, e o despacho do juiz que ordenar a citação a interrompe",
    regras: [
      "A pretensão de reparação civil prescreve em três anos, contados, em regra, da ciência do dano e de sua autoria",
      "A interrupção da prescrição somente poderá ocorrer uma vez, e o despacho do juiz que ordenar a citação a interrompe",
    ],
  };
  const f4Falso = {
    ...f3,
    frente: "Maria exerce atividade de risco e causou dano. Há dever de indenizar?",
    regras: [
      "A responsabilidade civil objetiva dispensa a demonstração de culpa nos casos previstos em lei",
      "Regra inventada que não existe na fonte sobre multa administrativa de cinquenta salários",
    ],
  };
  const f4Duplicado = {
    ...f3,
    frente: "Pedro exerce atividade de risco e causou dano. Responde?",
    regras: [
      "A responsabilidade civil objetiva dispensa a demonstração de culpa nos casos previstos em lei",
      "A responsabilidade civil objetiva dispensa a demonstração de culpa nos casos previstos em lei",
    ],
  };

  ok(regrasValidasNaFonte(f4, FONTE).length === 2, "f4 tem 2 regras literais distintas verificáveis na fonte");
  ok(regrasValidasNaFonte(f4Falso, FONTE).length === 1, "regra inventada fora da fonte não conta para muito_dificil");
  ok(regrasValidasNaFonte(f4Duplicado, FONTE).length === 1, "regras duplicadas contam como apenas 1");

  const conf = conferirFlashcards([f1, f2, f3, f4, f4Falso], FONTE, 10);
  ok(conf.aceitos.length === 4, `4 cartões distintos aceitos (f4Falso repete f3: ${conf.aceitos.length})`);
  ok(faixaNivelFlashcard(f1, FONTE) === 1, "f1 classificado na Faixa 1 (lembrança)");
  ok(faixaNivelFlashcard(f2, FONTE) === 2, "f2 classificado na Faixa 2 (médio/efeito)");
  ok(faixaNivelFlashcard(f3, FONTE) === 3, "f3 classificado na Faixa 3 (difícil)");
  ok(faixaNivelFlashcard(f4, FONTE) === 4, "f4 classificado na Faixa 4 (muito difícil)");
  ok(faixaNivelFlashcard(f4Falso, FONTE) === 3, "f4Falso sem 2ª regra válida fica na Faixa 3, não 4");

  // avaliarGeracao em muito_dificil: paraCriar só Faixa 4; misto ordena f4 -> f3 -> f2 -> f1 e reporta faixasExtras
  const plMD = avaliarGeracao({ cards: [f1, f2, f3, f4] }, 4, "muito_dificil");
  ok(!plMD.ok && plMD.paraCriar.length === 1 && plMD.paraCriar[0] === f4, "muito_dificil coloca só Faixa 4 em paraCriar");
  ok(plMD.misto.length === 4 && plMD.misto[0] === f4 && plMD.misto[1] === f3 && plMD.misto[2] === f2 && plMD.misto[3] === f1,
    "misto em muito_dificil ordena f4 -> f3 -> f2 -> f1");
  ok(plMD.faixasExtras.f3 === 1 && plMD.faixasExtras.f2 === 1 && plMD.faixasExtras.f1 === 1,
    "faixasExtras distingue f3, f2 e f1 corretamente");

  // avaliarGeracao em medio: prioriza Faixa 2+ antes de Faixa 1, sem bloquear
  const plMed = avaliarGeracao({ cards: [f1, f2] }, 2, "medio");
  ok(plMed.ok && plMed.paraCriar[0] === f2 && plMed.paraCriar[1] === f1, "medio ordena Faixa 2 antes de Faixa 1");

  // avaliarGeracao com falha técnica: ok=false mesmo se atingiu parcial, preserva paraCriar e expõe falha e podeRepetir
  const plFalha = avaliarGeracao({ cards: [f3, f4], falha: { motivo: "limite de cota atingido", acao: "Espere alguns minutos.", config: false }, rodadas: 1 }, 4, "dificil");
  ok(!plFalha.ok && !!plFalha.falha && plFalha.paraCriar.length === 2 && plFalha.podeRepetir === true, "falha técnica na rodada 1 preserva cartões prontos e permite repetir");
  const plLimite = avaliarGeracao({ cards: [f3], falha: { motivo: "limite de cota atingido", acao: "Espere.", config: false }, rodadas: MAX_TENTATIVAS_FC }, 4, "dificil");
  ok(plLimite.podeRepetir === false && plLimite.rodadas === MAX_TENTATIVAS_FC, "ao atingir MAX_TENTATIVAS_FC, podeRepetir vira false");

  // repetição contra existentes do escopo
  const repEx = conferirFlashcards([f1, f2], FONTE, 5, { existentes: [f1] });
  ok(repEx.aceitos.length === 1 && repEx.aceitos[0] === f2 && repEx.descartados.length === 1,
    "conferirFlashcards barra repetição contra cartões já existentes do escopo");

  // avaliarGeracao: pedido 5 com 7 válidos separa 5 em paraCriar e 2 em extras (sem perder excedentes)
  const sete = Array.from({ length: 7 }, (_, i) => ({ frente: `Pergunta válida ${i + 1}?`, verso: `Resposta válida número ${i + 1}.`, nivel: "lembranca" }));
  const plEx = avaliarGeracao({ cards: sete }, 5, "facil");
  ok(plEx.ok && plEx.paraCriar.length === 5 && plEx.extras.length === 2,
    `pedido 5 com 7 válidos separa paraCriar=5 e extras=2 (${plEx.paraCriar.length}/${plEx.extras.length})`);

  // titulares vs sobras: sobras da Fonte A não deslocam titulares da Fonte B e vão para extras
  const a1 = { frente: "A1?", verso: "Resposta A1.", nivel: "lembranca", _sobraSub: false };
  const a2 = { frente: "A2?", verso: "Resposta A2.", nivel: "lembranca", _sobraSub: false };
  const aSobra1 = { frente: "A3 sobra?", verso: "Resposta A3.", nivel: "lembranca", _sobraSub: true };
  const aSobra2 = { frente: "A4 sobra?", verso: "Resposta A4.", nivel: "lembranca", _sobraSub: true };
  const b1 = { frente: "B1?", verso: "Resposta B1.", nivel: "lembranca", _sobraSub: false };
  const b2 = { frente: "B2?", verso: "Resposta B2.", nivel: "lembranca", _sobraSub: false };
  const plDist = avaliarGeracao({ cards: [a1, a2, aSobra1, aSobra2, b1, b2] }, 4, "facil");
  ok(plDist.ok && plDist.paraCriar.includes(a1) && plDist.paraCriar.includes(a2) && plDist.paraCriar.includes(b1) && plDist.paraCriar.includes(b2)
    && plDist.extras.length === 2 && plDist.extras.includes(aSobra1) && plDist.extras.includes(aSobra2),
    "avaliarGeracao prioriza titulares de cada fonte e envia sobras excedentes para extras");

  // chaveSubpedidoFC: sem colisão quando blocos têm mesmo tamanho, mesmo prefixo e mesmo sufixo (diferindo só no meio)
  const pre = "A".repeat(80);
  const suf = "Z".repeat(80);
  const k1 = chaveSubpedidoFC({ fonte: { tipo: "documento", id: "doc1" }, topicoId: "t1", texto: `${pre}MIOLO_ALPHA${suf}` });
  const k2 = chaveSubpedidoFC({ fonte: { tipo: "documento", id: "doc1" }, topicoId: "t1", texto: `${pre}MIOLO_BETAA${suf}` });
  const k1Rep = chaveSubpedidoFC({ fonte: { tipo: "documento", id: "doc1" }, topicoId: "t1", texto: `${pre}MIOLO_ALPHA${suf}` });
  ok(k1 !== k2 && k1 === k1Rep, "chaveSubpedidoFC distingue blocos com início/fim/tamanho iguais e é determinística ao repetir");

  // Regressão real de L4_muito_dificil_CDC: frente narra reclamação ao fornecedor e pergunta prazo,
  // mas verso omite que a reclamação obsta a decadência até resposta negativa inequívoca (art. 26, § 2º, I)
  const fonteCDC = "Não sendo o vício sanado no prazo máximo de trinta dias, pode o consumidor exigir substituição, restituição ou abatimento. O direito de reclamar pelos vícios aparentes caduca em noventa dias para produtos duráveis. Obstam a decadência: I - a reclamação comprovadamente formulada pelo consumidor perante o fornecedor até a resposta negativa correspondente, que deve ser transmitida de forma inequívoca.";
  const l4Incompleto = {
    frente: "Após a compra de um produto durável, o consumidor identifica um vício aparente e reclama ao fornecedor. Se o fornecedor não sanar o vício em 30 dias, quais opções o consumidor possui e qual o prazo para reclamar judicialmente?",
    verso: "O consumidor pode exigir substituição, restituição ou abatimento. O prazo para reclamar é de noventa dias, contados da entrega efetiva do produto.",
  };
  const l4SoRespostaNegativa = {
    frente: l4Incompleto.frente,
    verso: "O prazo decadencial é de noventa dias contados da entrega, mesmo após a resposta negativa do fornecedor.",
  };
  const l4NegaEfeito = {
    frente: l4Incompleto.frente,
    verso: "A reclamação ao fornecedor não obsta nem impede a decadência; o prazo de noventa dias corre da entrega.",
  };
  const l4OutroContexto = {
    frente: l4Incompleto.frente,
    verso: "O vício impede o uso normal do produto; o prazo para reclamar é de noventa dias contados da entrega.",
  };
  const l4Completo = {
    frente: l4Incompleto.frente,
    verso: "Pode exigir substituição, restituição ou abatimento. O prazo decadencial é de noventa dias, mas a reclamação comprovadamente formulada ao fornecedor obsta a decadência até a resposta negativa inequívoca.",
  };
  ok(/omite ressalva/.test(omiteRessalvaDaFonte(l4Incompleto, fonteCDC)), "regressão L4: cartão que omite causa obstativa da reclamação é barrado");
  ok(/omite ressalva/.test(omiteRessalvaDaFonte(l4SoRespostaNegativa, fonteCDC)), "regressão L4: citar apenas «resposta negativa» sem dizer que obsta/impede a decadência também é barrado");
  ok(/omite ressalva/.test(omiteRessalvaDaFonte(l4NegaEfeito, fonteCDC)), "regressão L4: negar o efeito («não obsta nem impede a decadência») é barrado");
  ok(/omite ressalva/.test(omiteRessalvaDaFonte(l4OutroContexto, fonteCDC)), "regressão L4: verbo obstativo em outro contexto («vício impede o uso») é barrado");
  ok(omiteRessalvaDaFonte(l4Completo, fonteCDC) === "", "regressão L4: cartão que inclui a ressalva obstativa passa");

  // resumoDescartes inclui qualidade
  const resQ = resumoDescartes([{ motivo: "qualidade: resposta de sim/não sem motivo" }]);
  ok(/qualidade/.test(resQ), "resumoDescartes reporta descartes de qualidade");
}

if (falhas.length) {
  console.error("FALHAS:\n" + falhas.map((f) => "  - " + f).join("\n"));
  process.exit(1);
}
console.log("OK: flashcards-etapa6");

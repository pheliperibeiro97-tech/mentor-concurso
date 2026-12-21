// Testes unitários da Etapa 4: modalidades atribuídas pelo app, conferência estrutural de
// interpretativa/jurisprudencial, associação posicional pré-filtro, perfis genéricos de estilo,
// regra D5 estrita e suporte completo a 5 alternativas.
import * as M from "../src/modalidades-banca.js";
import * as Q from "../src/questoes-conferencia.js";
import * as IA from "../src/ia-provider.js";

const falhas = [];
const ok = (cond, msg) => { if (!cond) falhas.push(msg); };

const FONTE_LEI = [
  "Art. 206. Prescreve em três anos a pretensão de reparação civil.",
  "O prazo decadencial para reclamar de vícios aparentes de produtos duráveis é de noventa dias a contar da entrega efetiva do bem.",
  "A responsabilidade civil objetiva dispensa a comprovação de culpa do agente quando a atividade normalmente desenvolvida implicar risco.",
  "O inadimplemento absoluto ocorre quando a prestação se torna inútil ao credor, autorizando a resolução contratual com perdas e danos.",
  "A mora do devedor exige atraso culposo no cumprimento da obrigação ainda útil ao credor.",
].join(" ");

const FONTE_JURIS = [
  FONTE_LEI,
  "Segundo a Súmula 479 do STJ, as instituições financeiras respondem objetivamente pelos danos gerados por fortuito interno relativo a fraudes e delitos praticados por terceiros no âmbito de operações bancárias.",
  "No Tema 1068 de repercussão geral, o STF firmou entendimento sobre a responsabilidade civil estatal em situações específicas previstas no texto constitucional.",
].join(" ");

// 1. Heurística textual de jurisprudência
ok(M.temJurisprudencia(FONTE_JURIS), "temJurisprudencia detecta Súmula/STJ/STF/Tema");
ok(!M.temJurisprudencia(FONTE_LEI), "temJurisprudencia retorna false para texto sem menção a tribunal ou súmula");
ok(!M.temJurisprudencia(""), "temJurisprudencia retorna false para texto vazio");

// 2. resolverModalidadesParaFonte: Onda 2 (material é base, não teto) nunca bloqueia nem remove.
// A jurisprudencial pode cobrar entendimento consolidado do STF/STJ que o material não traz; a revisão da IA confere.
for (const [mods, o, nome] of [
  [["jurisprudencial"], { comFonte: true, temJuris: false }, "jurisprudencial única, fonte sem jurisprudência"],
  [["jurisprudencial"], { comFonte: false, temJuris: false }, "jurisprudencial única sem fonte"],
  [["caso", "jurisprudencial"], { comFonte: true, temJuris: false }, "seleção múltipla"],
  [["jurisprudencial"], { comFonte: true, temJuris: true }, "fonte com jurisprudência"],
]) {
  const r = M.resolverModalidadesParaFonte(mods, o);
  ok(r.bloqueada === false && r.removidas.length === 0 && r.modalidades.join() === mods.join(), `${nome}: mantém o pedido: ${JSON.stringify(r)}`);
}

// 3. temTrechoInterpretavel — regra verificável e proteção contra falsos positivos
{
  // Positivo: citação delimitada contígua com variações apenas de acento/pontuação/espaços + comando fora dela
  const enunOk = 'Considere o trecho: "O prazo decadencial para reclamar de vicios aparentes de produtos duraveis e de noventa dias a contar da entrega efetiva do bem". A partir dessa regra, qual o termo inicial?';
  ok(M.temTrechoInterpretavel(enunOk, FONTE_LEI, { ce: false, trechoLiteralFn: Q.trechoLiteral }), "interpretativa aceita trecho literal delimitado com comando fora");

  // Falso positivo 1: frase genérica sem delimitação de citação (mesmo coincidindo palavras com a fonte)
  const enunSemAspas = "De acordo com a lei, o prazo decadencial para reclamar de vícios aparentes de produtos duráveis é de noventa dias a contar da entrega efetiva do bem. Qual o prazo?";
  ok(!M.temTrechoInterpretavel(enunSemAspas, FONTE_LEI, { ce: false, trechoLiteralFn: Q.trechoLiteral }), "interpretativa rejeita texto coincidente sem delimitação explícita de citação");

  // Falso positivo 2: citação entre aspas inventada que não existe contígua na fonte
  const enunInventada = 'Analise o trecho: "A responsabilidade contratual subjetiva exige prova cabal de dolo específico do fornecedor em qualquer hipótese". Assinale a correta.';
  ok(!M.temTrechoInterpretavel(enunInventada, FONTE_LEI, { ce: false, trechoLiteralFn: Q.trechoLiteral }), "interpretativa rejeita citação entre aspas que não está contígua na fonte");

  // Falso positivo 3: enunciado que é só a citação colada, sem comando interpretativo fora dela
  const enunSoCitacao = '"O prazo decadencial para reclamar de vícios aparentes de produtos duráveis é de noventa dias a contar da entrega efetiva do bem."';
  ok(!M.temTrechoInterpretavel(enunSoCitacao, FONTE_LEI, { ce: false, trechoLiteralFn: Q.trechoLiteral }), "interpretativa MC rejeita enunciado que é apenas a citação sem comando");

  // Falso positivo 4: citação muito curta / genérica
  const enunCurta = 'Sobre "a mora do devedor", assinale a alternativa correta segundo o conteúdo.';
  ok(!M.temTrechoInterpretavel(enunCurta, FONTE_LEI, { ce: false, trechoLiteralFn: Q.trechoLiteral }), "interpretativa rejeita citação curta/genérica");
}

// 4. Associação posicional ANTES da filtragem + escopo explícito de verificação por modalidade
{
  const qInvalidaPos0 = {
    enunciado: "", // inválida de formato na posição 0 (lei_seca)
    alternativas: [{ texto: "A", certa: true }],
    trecho: "Art. 206. Prescreve em três anos a pretensão de reparação civil.",
    justificativa: "Prazo de três anos.",
    regras: ["Art. 206. Prescreve em três anos a pretensão de reparação civil."],
    modalidade: "caso", // autodeclaração da IA: deve ser ignorada!
  };
  const qInterpSemTrechoPos1 = {
    enunciado: "Qual o prazo decadencial para reclamar de vícios aparentes em produtos duráveis?",
    alternativas: [
      { texto: "O prazo decadencial previsto para produtos duráveis é de noventa dias.", certa: true },
      { texto: "O prazo decadencial previsto para produtos duráveis é de trinta dias.", certa: false },
      { texto: "O prazo decadencial previsto para produtos duráveis é de sessenta dias.", certa: false },
      { texto: "O prazo decadencial previsto para produtos duráveis é de cento e vinte dias.", certa: false },
    ],
    trecho: "O prazo decadencial para reclamar de vícios aparentes de produtos duráveis é de noventa dias a contar da entrega efetiva do bem.",
    justificativa: "O texto fixa o prazo de noventa dias.",
    regras: ["O prazo decadencial para reclamar de vícios aparentes de produtos duráveis é de noventa dias a contar da entrega efetiva do bem."],
    modalidade: "lei_seca", // IA tenta declarar lei_seca, mas o app atribuiu interpretativa na posição 1!
  };
  const qCasoPos2 = {
    enunciado: "Determinada empresa exerce atividade de risco e causa dano a terceiro. Como se caracteriza sua responsabilidade?",
    alternativas: [
      { texto: "É objetiva e dispensa a comprovação de culpa do agente causador.", certa: true },
      { texto: "É subjetiva e exige prova de dolo específico do agente causador.", certa: false },
      { texto: "É subsidiária e depende de prévia condenação penal definitiva.", certa: false },
      { texto: "É excluída automaticamente sempre que houver atividade de risco.", certa: false },
    ],
    trecho: "A responsabilidade civil objetiva dispensa a comprovação de culpa do agente quando a atividade normalmente desenvolvida implicar risco.",
    justificativa: "A responsabilidade objetiva dispensa prova de culpa em atividade de risco.",
    regras: ["A responsabilidade civil objetiva dispensa a comprovação de culpa do agente quando a atividade normalmente desenvolvida implicar risco."],
    modalidade: "interpretativa", // autodeclaração da IA ignorada: posição 2 é "caso"
  };

  const plano = [{ modalidade: "lei_seca" }, { modalidade: "interpretativa" }, { modalidade: "caso" }];
  const r = Q.conferirItens([qInvalidaPos0, qInterpSemTrechoPos1, qCasoPos2], {
    formato: "mc", fonte: FONTE_LEI, dificuldade: "medio", planoModalidades: plano,
  });
  // Onda 2: só o defeito mecânico (formato) derruba; modalidade não cumprida vira sinal para a revisão.
  const pos2 = r.aceitos.find((q) => q.modalidadePedido === "caso"), pos1 = r.aceitos.find((q) => q.modalidadePedido === "interpretativa");
  ok(r.aceitos.length === 2 && r.descartados.length === 1 && r.descartados[0].tipo === "formato", "associação posicional: a posição 0 cai por formato, as outras ficam: " + JSON.stringify(r.descartados));
  ok(pos2 && pos2.modalidadeVerificada === false, "posição 2 preserva modalidadePedido='caso' (orientação) sem deslocamento nem confiar na IA");
  ok(pos1 && (pos1.sinais || []).length > 0, "posição 1 (interpretativa sem trecho que permita interpretação) fica e leva sinal à revisão: " + JSON.stringify(pos1 && pos1.sinais));
  ok(Q.checagemFeita(true, { modalidadePedido: "caso" }).modalidade === "orientacao", "checagemFeita marca 'caso' como orientacao");
  ok(Q.checagemFeita(true, { modalidadePedido: "interpretativa" }).modalidade === "verificado_estrutural", "checagemFeita marca 'interpretativa' como verificado_estrutural");
  ok(Q.checagemFeita(true, { modalidadePedido: "jurisprudencial" }).modalidade === "orientacao", "checagemFeita marca 'jurisprudencial' como orientação (a revisão da IA confere)");
  ok(/fora da modalidade pedida/.test(Q.resumoDescartesQ([{ tipo: "modalidade", motivo: "x" }])), "resumoDescartesQ ainda sabe dizer descarte por modalidade (lotes antigos)");
}

// 5. Jurisprudencial: confere na fonte (trecho literal com jurisprudência + sem súmula/tribunal inventado)
{
  const qJurisFalsaApoioLei = {
    enunciado: "Segundo o STJ, qual o prazo prescricional da pretensão de reparação civil?",
    alternativas: [
      { texto: "A pretensão de reparação civil prescreve no prazo de três anos.", certa: true },
      { texto: "A pretensão de reparação civil prescreve no prazo de cinco anos.", certa: false },
      { texto: "A pretensão de reparação civil prescreve no prazo de dez anos.", certa: false },
      { texto: "A pretensão de reparação civil prescreve no prazo de dois anos.", certa: false },
    ],
    trecho: "Art. 206. Prescreve em três anos a pretensão de reparação civil.", // trecho de lei seca, sem jurisprudência!
    justificativa: "O art. 206 fixa três anos.",
    regras: ["Art. 206. Prescreve em três anos a pretensão de reparação civil."],
  };
  const qJurisOk = {
    enunciado: "Qual o entendimento sumulado pelo STJ sobre danos por fortuito interno em operações bancárias?",
    alternativas: [
      { texto: "As instituições financeiras respondem objetivamente pelos danos de fortuito interno.", certa: true },
      { texto: "As instituições financeiras respondem apenas se comprovada culpa grave do gerente.", certa: false },
      { texto: "As instituições financeiras ficam isentas sempre que o delito for de terceiro.", certa: false },
      { texto: "As instituições financeiras respondem somente em operações de crédito imobiliário.", certa: false },
    ],
    trecho: "Segundo a Súmula 479 do STJ, as instituições financeiras respondem objetivamente pelos danos gerados por fortuito interno relativo a fraudes e delitos praticados por terceiros no âmbito de operações bancárias.",
    justificativa: "A Súmula 479 do STJ prevê responsabilidade objetiva por fortuito interno.",
    regras: ["Segundo a Súmula 479 do STJ, as instituições financeiras respondem objetivamente pelos danos gerados por fortuito interno relativo a fraudes e delitos praticados por terceiros no âmbito de operações bancárias."],
  };
  const qJurisTribunalInventado = {
    ...qJurisOk,
    enunciado: "Conforme entendimento do TST sobre a Súmula 479, como respondem as instituições financeiras?",
  };

  const r = Q.conferirItens([qJurisFalsaApoioLei, qJurisTribunalInventado, qJurisOk], {
    formato: "mc", fonte: FONTE_JURIS, dificuldade: "medio",
    planoModalidades: [{ modalidade: "jurisprudencial" }, { modalidade: "jurisprudencial" }, { modalidade: "jurisprudencial" }],
  });
  // Onda 2: nada cai por modalidade. A que cita o STJ apoiada em lei seca passa sem sinal mecânico (o código não
  // julga se o STJ disse isso: a revisão da IA julga); a do TST cobra a mesma resposta da boa e cai por repetição.
  const sinal = (q) => (q.sinais || []).length > 0;
  ok(r.aceitos.length === 2 && r.descartados.length === 1 && r.descartados[0].tipo === "repeticao", "jurisprudenciais ficam, só a repetida cai: " + JSON.stringify(r.descartados));
  ok(!r.descartados.some((d) => d.tipo === "modalidade"), "nenhum descarte por modalidade");
  const semPrec = Q.conferirItens([{ ...qJurisFalsaApoioLei, enunciado: "Qual o prazo prescricional da pretensão de reparação civil?" }], {
    formato: "mc", fonte: FONTE_JURIS, dificuldade: "medio", planoModalidades: [{ modalidade: "jurisprudencial" }] });
  ok(semPrec.aceitos.length === 1 && sinal(semPrec.aceitos[0]), "jurisprudencial que não cita precedente nem súmula leva sinal à revisão: " + JSON.stringify(semPrec.aceitos[0]?.sinais));

  // Falsos positivos específicos em jurisprudenciaForaDaFonte (tipo + identificador exato, incluindo TJ/TRF/TRT)
  const fonteArt479 = "Art. 479 do Código Civil trata de resolução contratual. Segundo o STJ, a boa-fé orienta os contratos.";
  ok(M.jurisprudenciaForaDaFonte("Conforme a Súmula 479 do STJ, aplica-se responsabilidade objetiva.", fonteArt479).length > 0,
    "rejeita Súmula 479 inventada mesmo quando o número 479 aparece como Art. 479 na fonte");
  const fonteTema100 = "No Tema 100 de repercussão geral, o STF fixou a tese vinculante.";
  ok(M.jurisprudenciaForaDaFonte("Segundo o Informativo 100 do STF, aplica-se a tese.", fonteTema100).length > 0,
    "rejeita Informativo 100 quando a fonte traz apenas Tema 100");
  ok(M.jurisprudenciaForaDaFonte("Segundo a Súmula 100 do STF, aplica-se a tese.", fonteTema100).length > 0,
    "rejeita Súmula 100 quando a fonte traz apenas Tema 100");
  ok(M.jurisprudenciaForaDaFonte("O TJSP e o TRF-3 adotaram a Súmula 479 do STJ.", FONTE_JURIS).length >= 2,
    "rejeita siglas de tribunais não presentes na fonte (TJSP, TRF-3)");
  const fonteReg = "O TJSP e o TRF-3 aplicam a Súmula Vinculante 13 do STF nos casos de nepotismo.";
  ok(M.jurisprudenciaForaDaFonte("Conforme o TJSP, o TRF 3 e a SV 13 do STF, veda-se o nepotismo.", fonteReg).length === 0,
    "aceita TJSP, TRF-3 e SV 13 quando constam na fonte");
  ok(M.jurisprudenciaForaDaFonte("Conforme o Tema 13 do STF, veda-se o nepotismo.", fonteReg).length > 0,
    "rejeita Tema 13 quando a fonte traz apenas Súmula Vinculante 13");
}

// 5b. Pureza de planejarModalidades, Mista com interpretativa em MC+material e consolidação C/E por modalidade
{
  const pA = M.planejarModalidades(5, ["mista"], { dificuldade: "dificil", comFonte: true, formato: "mc" });
  const pB = M.planejarModalidades(5, ["mista"], { dificuldade: "dificil", comFonte: true, formato: "mc" });
  ok(JSON.stringify(pA) === JSON.stringify(pB), "planejarModalidades é puro: mesma entrada gera exatamente o mesmo plano");
  for (const niv of ["facil", "medio", "dificil", "muito_dificil"]) {
    const pMC = M.planejarModalidades(5, ["mista"], { dificuldade: niv, comFonte: true, formato: "mc" });
    const pCE = M.planejarModalidades(5, ["mista"], { dificuldade: niv, comFonte: true, formato: "ce" });
    const pSF = M.planejarModalidades(5, ["mista"], { dificuldade: niv, comFonte: false, formato: "mc" });
    ok(pMC.some((x) => x.modalidade === "interpretativa"), `Mista MC com material inclui interpretativa em ${niv}`);
    ok(!pCE.some((x) => x.modalidade === "interpretativa"), `Mista C/E exclui interpretativa automática em ${niv}`);
    ok(!pSF.some((x) => x.modalidade === "interpretativa"), `Mista sem fonte exclui interpretativa automática em ${niv}`);
  }

  // Consolidação C/E com buffer + planoAlvoModalidades preserva cotas C/E E distribuição de modalidades
  const candsCE = [
    { id: "c1", certo: true, modalidadePedido: "caso" },
    { id: "c2", certo: true, modalidadePedido: "caso" },
    { id: "c3", certo: true, modalidadePedido: "lei_seca" },
    { id: "c4", certo: true, modalidadePedido: "comparativa" },
    { id: "e1", certo: false, modalidadePedido: "caso" },
    { id: "e2", certo: false, modalidadePedido: "caso" },
    { id: "e3", certo: false, modalidadePedido: "conceitual" },
    { id: "e4", certo: false, modalidadePedido: "lei_seca" },
  ];
  const consCE = Q.consolidarLote(candsCE, {
    formato: "ce", n: 4, cotas: { certo: 2, errado: 2 }, registrarEquilibrio: true,
    planoAlvoModalidades: ["caso", "lei_seca", "comparativa", "conceitual"],
  });
  const modsCE = consCE.aceitos.map((x) => x.modalidadePedido).sort().join(",");
  ok(consCE.aceitos.length === 4 && consCE.aceitos.filter((x) => x.certo).length === 2 && consCE.aceitos.filter((x) => !x.certo).length === 2,
    "consolidarLote C/E com planoAlvoModalidades mantém equilíbrio 2C+2E");
  ok(modsCE === "caso,comparativa,conceitual,lei_seca", "consolidarLote C/E prioriza as 4 modalidades do plano alvo: " + modsCE);
  ok(consCE.extras.length === 4 && consCE.extras.filter((x) => x.certo).length === 2 && consCE.extras.filter((x) => !x.certo).length === 2,
    "consolidarLote C/E mantém extras em pares equilibrados");
}

// 6. Perfis genéricos locais (Preferência B) + D5 estrita
{
  const PROIBIDO = /FGV|Cebraspe|CESPE|VUNESP|\bFCC\b|TJXX/i;
  ok(M.ESTILOS_GERACAO.every((e) => !PROIBIDO.test(e.rot) && !PROIBIDO.test(e.desc) && !PROIBIDO.test(M.instrucoesEstiloPrompt(e.v, "mc")) && !PROIBIDO.test(M.instrucoesEstiloPrompt(e.v, "ce"))),
    "rótulos, descrições e instruções de estilo nunca citam nomes de banca (Preferência B + D5)");
  ok(M.sugerirEstiloPorBanca("FGV") === "narrativo_5", "mapeamento local FGV -> narrativo_5");
  ok(M.sugerirEstiloPorBanca("VUNESP") === "direto_4", "mapeamento local VUNESP -> direto_4");
  ok(M.sugerirEstiloPorBanca("Cebraspe (CESPE)") === "conciso_5", "mapeamento local Cebraspe -> conciso_5");
  ok(M.sugerirEstiloPorBanca("FCC") === "analitico_5", "mapeamento local FCC -> analitico_5");
  ok(M.sugerirEstiloPorBanca("Banca Desconhecida") === null, "banca sem perfil medido retorna null (usa geral)");
}

// 7. 5 alternativas ponta a ponta (conferirItens, embaralhar, corretaMaisLonga, gerarQuestoes, gerarQuestoesSemFonte, reposição e extras)
{
  const q5 = (id, enun, certa, trecho = "Art. 206. Prescreve em três anos a pretensão de reparação civil.") => ({
    enunciado: enun,
    alternativas: [
      { texto: certa, certa: true },
      { texto: `Distrator concreto um da questão ${id} com extensão equivalente.`, certa: false },
      { texto: `Distrator concreto dois da questão ${id} com extensão equivalente.`, certa: false },
      { texto: `Distrator concreto três da questão ${id} com extensão equivalente.`, certa: false },
      { texto: `Distrator concreto quatro da questão ${id} com extensão equivalente.`, certa: false },
    ],
    trecho,
    justificativa: "Justificativa fiel ao conteúdo fornecido.",
    regras: [trecho],
  });

  // conferirItens rejeita 4 quando estilo pede 5, e aceita 5
  const q4 = { ...q5(0, "Qual o prazo?", "A pretensão de reparação civil prescreve em três anos."), alternativas: q5(0, "Qual o prazo?", "A pretensão de reparação civil prescreve em três anos.").alternativas.slice(0, 4) };
  const c5 = Q.conferirItens([q4, q5(1, "Qual o prazo da reparação civil?", "A pretensão de reparação civil prescreve em três anos.")], {
    formato: "mc", fonte: FONTE_LEI, nAlternativas: 5,
  });
  ok(c5.aceitos.length === 1 && c5.aceitos[0].alternativas.length === 5 && c5.descartados.some((d) => d.tipo === "formato" && /4 alternativas, e não 5/.test(d.motivo)),
    "conferirItens com nAlternativas=5 rejeita 4 alternativas e aceita 5");
  const emb = Q.embaralhar(c5.aceitos[0], () => 0.1);
  ok(emb.alternativas.length === 5 && emb.alternativas[emb.gabarito] === "A pretensão de reparação civil prescreve em três anos.", "embaralhar preserva gabarito em 5 alternativas");

  // Motor completo gerarQuestoes com estilo narrativo_5 (5 alt.), reposição, extras e verificação estrita de D5
  const cfg = { iaProvider: "gemini", iaKey: "k", iaModelo: "gemini-3.1-flash-lite" };
  const fetchAnt = globalThis.fetch;
  const pedidos = [];
  const resp = (payload) => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }] });
  const fila = [
    // 1ª chamada: 1 com 4 alt (rejeitada!) + 1 válida de 5 alt
    resp({ questoes: [q4, q5(1, "Qual é o prazo da pretensão de reparação civil?", "A pretensão de reparação civil prescreve no prazo de três anos.")] }),
    // reposição: 2 válidas de 5 alt (completa n=2 e gera 1 extra de 5 alt!)
    resp({ questoes: [
      q5(2, "Quando ocorre a responsabilidade objetiva sem culpa?", "A responsabilidade objetiva dispensa culpa em atividade de risco.", "A responsabilidade civil objetiva dispensa a comprovação de culpa do agente quando a atividade normalmente desenvolvida implicar risco."),
      q5(3, "Quando se configura o inadimplemento absoluto?", "O inadimplemento absoluto ocorre quando a prestação se torna inútil.", "O inadimplemento absoluto ocorre quando a prestação se torna inútil ao credor, autorizando a resolução contratual com perdas e danos."),
    ] }),
  ];
  globalThis.fetch = async (url, o) => {
    pedidos.push(String(o && o.body));
    return new Response(JSON.stringify(fila.shift()), { status: 200 });
  };
  const lote = Q.abrirLote();
  const out = await IA.gerarQuestoes(cfg, {
    texto: FONTE_LEI, contexto: "Direito Civil", n: 2, dificuldade: "medio",
    modalidades: ["caso", "conceitual"], estilo: "narrativo_5",
  });
  lote.fechar();
  ok(pedidos.length === 2, "gerarQuestoes com 5 alternativas faz 1 reposição quando 1ª chamada devolve item com 4 alt");
  ok(pedidos.every((p) => /"minItems":5,"maxItems":5/.test(p) && !/FGV|Cebraspe|VUNESP|\bFCC\b/i.test(p)),
    "ESQUEMA_MC fixa 5 alternativas em todas as chamadas e nunca envia nome de banca (D5)");
  ok(out.length === 2 && out.every((q) => q.alternativas.length === 5 && q.geracao.estiloAplicado === "narrativo_5" && q.geracao.modalidadePedido),
    "questões aceitas têm 5 alternativas, estiloAplicado='narrativo_5' e modalidadePedido");
  ok(out.extras.length === 1 && out.extras[0].alternativas.length === 5 && out.extras[0].geracao.estiloAplicado === "narrativo_5",
    "extras também preservam 5 alternativas e estiloAplicado");

  // Sem fonte com 5 alternativas (conciso_5)
  const pedidosSF = [];
  const q5SF = (id, enun, certa) => ({
    enunciado: enun,
    alternativas: [
      certa,
      `Alternativa incorreta um do item ${id} com texto equilibrado.`,
      `Alternativa incorreta dois do item ${id} com texto equilibrado.`,
      `Alternativa incorreta três do item ${id} com texto equilibrado.`,
      `Alternativa incorreta quatro do item ${id} com texto equilibrado.`,
    ],
    correta: 0,
  });
  const filaSF = [
    resp({ questoes: [
      q5SF(1, "O que caracteriza a responsabilidade objetiva?", "Dispensa a comprovação de culpa do agente causador do dano."),
      q5SF(2, "Qual a diferença entre prescrição e decadência?", "A prescrição atinge a pretensão e a decadência o direito potestativo."),
    ] }),
  ];
  globalThis.fetch = async (url, o) => {
    if (/professor revisor/.test(String(o && o.body))) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ pareceres: [] }) }] } }] }), { status: 200 }); // Onda 4: revisão da IA no fim
    pedidosSF.push(String(o && o.body));
    return new Response(JSON.stringify(filaSF.shift()), { status: 200 });
  };
  const loteSF = Q.abrirLote();
  const resSF = await IA.gerarQuestoesSemFonte(cfg, { assunto: "Responsabilidade civil", n: 2, formato: "mc", estilo: "conciso_5" });
  loteSF.fechar();
  ok(resSF.questoes.length === 2 && resSF.questoes.every((q) => q.alternativas.length === 5 && q.geracao.estiloAplicado === "conciso_5"),
    "gerarQuestoesSemFonte com conciso_5 gera e valida 5 alternativas");
  ok(pedidosSF.every((p) => /5 alternativas cada/.test(p) && !/Cebraspe|CESPE|FGV|VUNESP|\bFCC\b/i.test(p)),
    "gerarQuestoesSemFonte pede 5 alternativas sem nome de banca (D5)");

  // Jurisprudencial única: gera (Onda 2), sem erro de modalidade indisponível.
  let errMod = null;
  globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ questoes: [] }) }] } }] }), { status: 200 });
  for (const f of [() => IA.gerarQuestoes(cfg, { texto: FONTE_LEI, contexto: "Civil", n: 1, modalidades: ["jurisprudencial"] }),
    () => IA.gerarQuestoesSemFonte(cfg, { assunto: "Civil", n: 1, modalidades: ["jurisprudencial"] })]) {
    const l = Q.abrirLote();
    try { await f(); } catch (e) { errMod = errMod || e; } finally { l.fechar(); }
  }
  ok(!errMod || errMod.code !== "MODALIDADE_INDISPONIVEL", "jurisprudencial única gera com e sem material: " + (errMod && errMod.code));

  globalThis.fetch = fetchAnt;
}

if (falhas.length) {
  console.error("FALHAS:\n" + falhas.map((f) => "  - " + f).join("\n"));
  process.exit(1);
}
console.log("OK: modalidades-banca");

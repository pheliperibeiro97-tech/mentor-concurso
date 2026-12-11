// Testes unitários da Seleção de Escopo e Capítulos por Relevância (P45):
// sanitização D5 de rótulos preservando referências legais, limpeza por fonte com sentinela de
// questão real antes da seleção, escopo inteiro <= 24.000 chars, seleção de capítulos inteiros,
// capítulo único > 24.000 chars, fallback amostra, consolidação multi-fontes, textos honestos
// de transparência e orçamento da revisão cega no maior lote permitido pela interface (n = 30).
import * as S from "../src/selecao-escopo.js";
import * as Q from "../src/questoes-conferencia.js";
import * as R from "../src/revisao-cega.js";
import { consolidarMultiParaQuestoes } from "../src/fontes-multi.js";

const falhas = [];
const ok = (cond, msg) => { if (!cond) falhas.push(msg); };

// 1. Sanitização D5 de rótulos: remove banca/órgão/ano e preserva referências legais
const r1 = S.sanitizarRotuloD5("Apostila FGV 2024 — Lei 8.078/1990");
ok(!/FGV|2024/i.test(r1) && /Lei 8\.078\/1990/.test(r1), "sanitizarRotuloD5 remove FGV 2024 e preserva Lei 8.078/1990: " + r1);

const r2 = S.sanitizarRotuloD5("Caderno CESPE TJSP 2023 — Art. 206 CC");
ok(!/CESPE|TJSP|2023/i.test(r2) && /Art\. 206 CC/.test(r2), "sanitizarRotuloD5 remove CESPE TJSP 2023 e preserva Art. 206 CC: " + r2);

const r3 = S.sanitizarRotuloD5("FGV 2024", ["FGV"], "Material de apoio");
ok(r3 === "Material de apoio", "rótulo composto só por banca e ano cai no fallback neutro: " + r3);

const r4 = S.sanitizarRotuloD5("Súmula 385 STJ e CF/88 (VUNESP 2022)");
ok(!/VUNESP|2022/i.test(r4) && /Súmula 385/.test(r4) && /CF\/88/.test(r4), "preserva Súmula 385 e CF/88: " + r4);

// 2. Limpeza por fonte ANTES da seleção: retira questão real reconhecível (sentinela) e sumário
const textoComQuestaoESumario = [
  "Sumário",
  "1. Dos Vícios ............ 1",
  "2. Da Decadência ......... 5",
  "3. Da Prescrição ......... 9",
  "",
  "CAPÍTULO I - Dos Vícios do Produto",
  "Os fornecedores de produtos de consumo duráveis ou não duráveis respondem solidariamente pelos vícios de qualidade ou quantidade que os tornem impróprios ou inadequados ao consumo a que se destinam ou lhes diminuam o valor. Não sendo o vício sanado no prazo máximo de trinta dias, pode o consumidor exigir, alternativamente e à sua escolha, a substituição do produto, a restituição imediata da quantia paga ou o abatimento proporcional do preço. ".repeat(3),
  "",
  "CAPÍTULO II - Da Decadência",
  "O direito de reclamar pelos vícios aparentes ou de fácil constatação caduca em trinta dias para fornecimento de serviço e de produtos não duráveis, e em noventa dias para fornecimento de serviço e de produtos duráveis. Inicia-se a contagem do prazo decadencial a partir da entrega efetiva do produto ou do término da execução dos serviços. ".repeat(3),
  "",
  "Questões de Concurso",
  "1. (FGV/2023 - TJSP) QUESTAO_REAL_SENTINELA_NAO_ENVIAR Assinale a alternativa correta sobre vícios:",
  "a) O prazo é de dez dias.",
  "b) O prazo é de trinta dias.",
  "c) O prazo é de sessenta dias.",
  "d) O prazo é de noventa dias.",
  "Gabarito: B",
].join("\n");
const limpo = S.limparFonteParaSelecao(textoComQuestaoESumario, []);
ok(limpo.retirouQuestoes === true && !limpo.texto.includes("QUESTAO_REAL_SENTINELA_NAO_ENVIAR"),
  "limparFonteParaSelecao remove questão real reconhecível (sentinela) antes da seleção");
ok(limpo.retirouSumario === true && !/1\. Dos Vícios \.\.\.\.\.\./.test(limpo.texto),
  "limparFonteParaSelecao remove sumário e marca retirouSumario=true");
ok(limpo.texto.includes("noventa dias para fornecimento de serviço e de produtos duráveis"), "teoria legítima preservada após limpeza");

// 3. Escopo <= 24.000 chars vai inteiro em 1 bloco
const escPeq = S.selecionarEscopoQuestoes(limpo.texto, {
  retirouQuestoes: limpo.retirouQuestoes,
  retirouSumario: limpo.retirouSumario,
});
ok(escPeq.modoCobertura === "inteiro" && escPeq.partes.length === 1 && escPeq.texto === limpo.texto,
  "escopo <= 24.000 chars vai inteiro em 1 única parte");

// 4. Escopo > 24.000 chars com capítulos: seleciona capítulos inteiros relevantes, reordena, sanitiza e marca omissão
const mkCap = (tit, frase, rep) => `${tit}\n\n${frase.repeat(rep)}`;
const docCaps = [
  mkCap("1. Introdução Geral FGV 2024", "A introdução apresenta noções gerais sobre relações privadas e princípios básicos do ordenamento. ", 90),
  mkCap("2. Da Decadência na Lei 8.078/1990", "O direito de reclamar pelos vícios aparentes caduca em noventa dias para produtos duráveis e trinta dias para não duráveis. ", 90),
  mkCap("3. Do Abatimento de Preço", "O consumidor pode optar pelo abatimento proporcional do preço quando não sanado o vício no prazo legal de trinta dias. ", 90),
  mkCap("4. Da Prescrição Civil TJSP 2023", "Prescreve em três anos a pretensão de reparação civil. A interrupção da prescrição somente poderá ocorrer uma vez. ", 90),
].join("\n\n");
ok(docCaps.length > S.LIMITE_ESCOPO_INTEIRO_QUESTOES, "fixture de capítulos excede 24.000 chars");

const selCap = S.selecionarEscopoQuestoes(docCaps, { topico: "Prescrição civil", limite: S.LIMITE_ESCOPO_INTEIRO_QUESTOES });
ok(selCap.modoCobertura === "capitulos" && selCap.partes.length === 1 && selCap.texto.length <= S.LIMITE_ESCOPO_INTEIRO_QUESTOES,
  `seleção por capítulos respeita 24.000 chars (${selCap.texto.length})`);
ok(selCap.nomesSecoes.some((n) => /Prescrição/.test(n)), "capítulo mais relevante ao tópico foi selecionado");
ok(!/FGV|2024|TJSP|2023/.test(selCap.texto), "rótulos [Seção: ...] sanitizados por D5 no payload enviado à IA");
ok(/Lei 8\.078\/1990/.test(selCap.texto) || selCap.nomesSecoes.every((n) => !/Lei 8\.078/.test(n)),
  "referência legal preservada nos rótulos selecionados");
// Verifica ordem original dos capítulos e marcador de omissão quando há lacuna entre índices
const posPresc = selCap.texto.indexOf("Da Prescrição Civil");
const posOutro = selCap.texto.indexOf("[Seção:");
ok(posPresc >= posOutro, "capítulos selecionados são reordenados na ordem original do documento");
if (selCap.secoesUsadas >= 2) {
  const idxCaps = selCap.nomesSecoes.map((n) => parseInt(n, 10));
  const temLacuna = idxCaps.some((v, i) => i > 0 && v > idxCaps[i - 1] + 1);
  if (temLacuna) ok(selCap.texto.includes(S.MARCADOR_OMISSAO_SECAO), "marcador de omissão inserido entre capítulos não contíguos");
}

// 5. Capítulo único > 24.000 chars quebra por subtítulos preservando abertura e sem ultrapassar limite
const capGigante = [
  "CAPÍTULO I - Obrigações",
  "Abertura essencial do capítulo sobre o conceito geral de obrigação jurídica e seus elementos subjetivos e objetivos.",
  "1.1 Obrigações de Dar",
  "Na obrigação de dar coisa certa o credor não é obrigado a receber prestação diversa ainda que mais valiosa. ".repeat(140),
  "1.2 Obrigações de Fazer",
  "Na obrigação de fazer infungível a recusa do devedor resolve-se em perdas e danos conforme a lei civil. ".repeat(140),
  "CAPÍTULO II - Notas Finais",
  "Considerações breves de encerramento sobre a disciplina das obrigações no direito privado. ".repeat(5),
].join("\n\n");
const selGig = S.selecionarEscopoQuestoes(capGigante, { topico: "Obrigações de fazer", limite: S.LIMITE_ESCOPO_INTEIRO_QUESTOES });
ok(selGig.texto.length <= S.LIMITE_ESCOPO_INTEIRO_QUESTOES && selGig.texto.includes("Abertura essencial do capítulo"),
  "capítulo único > 24.000 chars preserva abertura e respeita limite");

// 6. Texto longo sem títulos reconhecíveis -> fallback amostra espalhada
const textoSemTitulos = "A responsabilidade civil objetiva dispensa a demonstração de culpa do agente nos casos especificados em lei ou quando a atividade normalmente desenvolvida implicar risco para os direitos de outrem. ".repeat(180);
const selAmostra = S.selecionarEscopoQuestoes(textoSemTitulos, { limite: S.LIMITE_ESCOPO_INTEIRO_QUESTOES });
ok(selAmostra.modoCobertura === "amostra" && selAmostra.partes.length === 1 && selAmostra.texto.length <= S.LIMITE_ESCOPO_INTEIRO_QUESTOES,
  "texto > 24.000 sem títulos cai em modoCobertura='amostra' dentro do limite");

// 7. Consolidação multi-fontes sanitiza [Fonte: ...] por D5 sem alterar nomes salvos
const escMulti = {
  fonte: { fontes: ["Apostila FGV 2024 — Lei 8.078/1990", "Caderno CESPE TJSP 2023 — Art. 206 CC", "Resumo Extra VUNESP 2022"] },
  _escolhidos: [
    { fonte: { id: "doc:1", titulo: "Apostila FGV 2024 — Lei 8.078/1990" }, texto: "A decadência em produtos duráveis é de noventa dias. ".repeat(220) },
    { fonte: { id: "doc:2", titulo: "Caderno CESPE TJSP 2023 — Art. 206 CC" }, texto: "A prescrição da reparação civil é de três anos. ".repeat(220) },
    { fonte: { id: "doc:3", titulo: "Resumo Extra VUNESP 2022" }, texto: "A interrupção da prescrição ocorre uma única vez. ".repeat(220) },
  ],
};
const consMulti = consolidarMultiParaQuestoes(escMulti, { limite: S.LIMITE_ESCOPO_INTEIRO_QUESTOES });
ok(consMulti.texto.length <= S.LIMITE_ESCOPO_INTEIRO_QUESTOES && consMulti.fontesTotal === 3 && consMulti.fontesUsadas === 2 && consMulti.fontesFora.length === 1,
  "consolidarMultiParaQuestoes respeita 24.000 chars e informa fontes usadas e fora: " + JSON.stringify({ len: consMulti.texto.length, u: consMulti.fontesUsadas, fora: consMulti.fontesFora }));
ok(!/FGV|CESPE|TJSP|VUNESP|2024|2023|2022/.test(consMulti.texto) && /Lei 8\.078\/1990/.test(consMulti.texto) && /Art\. 206 CC/.test(consMulti.texto),
  "rótulos [Fonte: ...] sanitizados por D5 preservando referências legais");
ok(escMulti.fonte.fontes[0] === "Apostila FGV 2024 — Lei 8.078/1990", "nomes originais da interface permanecem inalterados");

// 8. Textos honestos de transparência em situacaoLote / coberturaLote
const tIntLimpo = Q.coberturaLote({ modoCobertura: "inteiro", retirouQuestoes: false, retirouSumario: false });
const tIntRet = Q.coberturaLote({ modoCobertura: "inteiro", retirouQuestoes: true, retirouSumario: true });
const tCap = Q.coberturaLote({ modoCobertura: "capitulos", secoesUsadas: 2, totalSecoes: 5, nomesSecoes: ["Cap 1", "Cap 2"], retirouQuestoes: true });
const tAmo = Q.coberturaLote({ modoCobertura: "amostra", secoesUsadas: 3, totalSecoes: 8 });
const tMul = Q.coberturaLote({ modoCobertura: "multi", fontesUsadas: 2, fontesTotal: 3, fontesFora: ["Resumo Extra"] });
ok(/toda a teoria aproveitável deste escopo\.$/.test(tIntLimpo) && !/texto inteiro|material inteiro/i.test(tIntLimpo),
  "texto de escopo inteiro usa 'toda a teoria aproveitável': " + tIntLimpo);
ok(/sem o sumário e sem as questões de prova reconhecidas/.test(tIntRet),
  "texto informa remoção de sumário e questões reconhecidas: " + tIntRet);
ok(/2 de 5 capítulos: Cap 1, Cap 2/.test(tCap) && /sem as questões de prova reconhecidas/.test(tCap),
  "texto de capítulos lista capítulos e ressalva de retirada: " + tCap);
ok(/amostra, não o material inteiro/.test(tAmo), "texto de amostra deixa explícito que não é o material inteiro: " + tAmo);
ok(/Fontes usadas: 2 de 3 \(fora deste lote: Resumo Extra\)/.test(tMul), "texto multi informa fontes fora: " + tMul);

// 9. Maior lote permitido pela interface (n = 30) com fonte de 24.000 chars na revisão cega:
// contabiliza OVERHEAD_PROVEDOR_REVISAO, respeita TETO_PAYLOAD_REVISAO_CEGA, zero truncamento silencioso,
// itens excedentes ficam nao_revisada e resumo.parcial === true.
const fonte24k = "O direito de reclamar pelos vícios aparentes caduca em noventa dias para produtos duráveis. ".repeat(260).slice(0, S.LIMITE_ESCOPO_INTEIRO_QUESTOES);
const tit30 = Array.from({ length: 30 }, (_, i) => ({
  enunciado: `Questão ${i + 1} do maior lote da interface sobre o prazo decadencial para reclamação de vício aparente em produto durável no caso concreto.`,
  alternativas: [
    "Alternativa A descrevendo o prazo decadencial de noventa dias para produtos duráveis.",
    "Alternativa B descrevendo o prazo decadencial de trinta dias para produtos duráveis.",
    "Alternativa C descrevendo o prazo decadencial de cento e oitenta dias para produtos duráveis.",
    "Alternativa D descrevendo o prazo decadencial de um ano para produtos duráveis.",
  ],
  gabarito: 0,
  _parteIdx: 0,
  geracao: { nivelPedido: "medio", modalidadePedido: "lei_seca", checagem: Q.checagemFeita(true) },
}));
const pay30 = R.montarPayloadRevisaoCega(tit30, [], [fonte24k], { formato: "mc" });
ok(pay30.totalChars <= R.TETO_PAYLOAD_REVISAO_CEGA && pay30.enviadas.length > 0 && pay30.omitidas.length > 0,
  `n=30 + fonte 24k respeita teto (${pay30.totalChars} <= ${R.TETO_PAYLOAD_REVISAO_CEGA}), enviadas=${pay30.enviadas.length}, omitidas=${pay30.omitidas.length}`);
ok(pay30.user.includes(fonte24k), "fonte de 24.000 chars incluída inteira na revisora sem truncamento silencioso");
const cls30 = R.classificarRevisaoCega(
  pay30.enviadas,
  pay30.enviadas.map((e) => ({ idx: e.idx, resposta: 0, trechoProva: "caduca em noventa dias para produtos duráveis", problema: "nenhum", motivo: "" })),
  "mc",
);
const ap30 = R.aplicarRevisaoCega(tit30, [], { enviadas: pay30.enviadas, omitidas: pay30.omitidas, classificacoes: cls30, formato: "mc", executada: true });
ok(ap30.resumo.parcial === true && ap30.resumo.naoRevisadas === pay30.omitidas.length && ap30.resumo.revisadas === pay30.enviadas.length,
  "em n=30 com omitidas, resumo marca parcial=true e contabiliza exatamente as não revisadas: " + JSON.stringify(ap30.resumo));
ok(/não revisada/.test(Q.resumoRevisaoCegaLote(ap30.resumo)),
  "resumoRevisaoCegaLote informa explicitamente as questões não revisadas em lote parcial");

// 10. D5 no caminho de material inteiro <= 24.000 chars: cabeçalho identificador no corpo é limpo preservando Lei 8.078/1990
const textoComCabD5 = [
  "Apostila FGV 2024 - TJSP",
  "",
  "Lei 8.078/1990 — Dos Vícios do Produto",
  "Os fornecedores de produtos de consumo duráveis ou não duráveis respondem solidariamente pelos vícios de qualidade ou quantidade. Não sendo o vício sanado no prazo máximo de trinta dias, pode o consumidor exigir substituição, restituição ou abatimento proporcional do preço. ".repeat(3),
].join("\n");
const limpoCab = S.limparFonteParaSelecao(textoComCabD5, []);
const selCab = S.selecionarEscopoQuestoes(limpoCab.texto);
ok(selCab.modoCobertura === "inteiro" && !/FGV|2024|TJSP/.test(selCab.texto)
  && /Lei 8\.078\/1990/.test(selCab.texto) && /respondem solidariamente/.test(selCab.texto),
  "caminho <= 24k limpa cabeçalhos D5 preservando Lei 8.078/1990 e teoria: " + selCab.texto.slice(0, 140));
const cabCespe = S.sanitizarCabecalhosD5NoTexto("CESPE / CEBRASPE — Concurso 2023\nArt. 206 CC — Prescrição trienal");
ok(!/CESPE|CEBRASPE|2023/.test(cabCespe) && /Art\. 206 CC/.test(cabCespe), "sanitizarCabecalhosD5NoTexto limpa CESPE/CEBRASPE preservando Art. 206 CC");

// 11. consolidarBlocosDocParaQuestoes (material-multi): 3 blocos -> 1 payload <= 24k, com todos os 3 representados e D5
const consBlocos = S.consolidarBlocosDocParaQuestoes([
  { titulo: "1. Vícios FGV 2024", texto: "BLOCO_UM_CONTEUDO. Os fornecedores respondem solidariamente pelos vícios de qualidade. ".repeat(110) },
  { titulo: "2. Decadência na Lei 8.078/1990", texto: "BLOCO_DOIS_CONTEUDO. O direito de reclamar caduca em noventa dias para produtos duráveis. ".repeat(110) },
  { titulo: "3. Prescrição TJSP 2023", texto: "BLOCO_TRES_CONTEUDO. Prescreve em três anos a pretensão de reparação civil. ".repeat(110) },
], { limite: S.LIMITE_ESCOPO_INTEIRO_QUESTOES, totalBlocosDoc: 5 });
ok(consBlocos.texto.length <= S.LIMITE_ESCOPO_INTEIRO_QUESTOES && consBlocos.cobertura.secoesUsadas === 3 && consBlocos.cobertura.totalSecoes === 5
  && consBlocos.texto.includes("BLOCO_UM_CONTEUDO") && consBlocos.texto.includes("BLOCO_DOIS_CONTEUDO") && consBlocos.texto.includes("BLOCO_TRES_CONTEUDO")
  && !/FGV|2024|TJSP|2023/.test(consBlocos.texto) && /Lei 8\.078\/1990/.test(consBlocos.texto),
  "consolidarBlocosDocParaQuestoes reúne 3 blocos em 1 payload <= 24k preservando todos os blocos e D5");

// 12. detalheLote inclui cobertura (recolhida no ⓘ) sem depender da faixa aberta
const detCob = Q.detalheLote({
  pedidosIA: 2, ms: 3000, usd: 0.002,
  cobertura: { modoCobertura: "capitulos", secoesUsadas: 2, totalSecoes: 3, nomesSecoes: ["Cap 1", "Cap 2"], retirouQuestoes: true },
});
ok(/2 de 3 capítulos: Cap 1, Cap 2/.test(detCob) && /sem as questões de prova reconhecidas/.test(detCob)
  && !/custo estimado|US\$/i.test(detCob)
  && Q.blocosDetalheLote({ pedidosIA: 2, ms: 3000, usd: 0.0085 }).every((b) => !/custo estimado|US\$/i.test(b.texto)),
  "detalheLote e blocosDetalheLote levam cobertura para o botão ⓘ sem exibir custo estimado ao usuário: " + detCob);

// 13. Regressão de trecho composto em questão comparativa (regras distintas separadas por " [...] ")
const fonteComp = [
  "O fabricante, o produtor, o construtor e o importador respondem, independentemente da existência de culpa, pela reparação dos danos causados aos consumidores.",
  "Parágrafo intermediário tratando de excludentes de responsabilidade e conservação de produtos perecíveis.",
  "A responsabilidade pessoal dos profissionais liberais será apurada mediante a verificação de culpa.",
].join("\n\n");
const qCompValida = {
  regras: [
    "O fabricante, o produtor, o construtor e o importador respondem, independentemente da existência de culpa, pela reparação dos danos causados aos consumidores.",
    "A responsabilidade pessoal dos profissionais liberais será apurada mediante a verificação de culpa.",
  ],
  trecho: "O fabricante, o produtor, o construtor e o importador respondem, independentemente da existência de culpa, pela reparação dos danos causados aos consumidores. [...] A responsabilidade pessoal dos profissionais liberais será apurada mediante a verificação de culpa.",
  enunciado: "Qual a diferença entre a responsabilidade do fabricante e a dos profissionais liberais?",
  alternativas: [
    { texto: "O fabricante responde independentemente de culpa, enquanto o profissional liberal depende de verificação de culpa.", certa: true },
    { texto: "Ambos respondem somente mediante comprovação prévia de dolo ou culpa grave em qualquer hipótese.", certa: false },
    { texto: "O profissional liberal responde objetivamente, enquanto o fabricante exige demonstração de negligência.", certa: false },
    { texto: "Nenhum dos dois responde por danos causados aos consumidores quando o serviço for prestado no mercado.", certa: false },
  ],
  justificativa: "O fabricante tem responsabilidade objetiva; o profissional liberal responde mediante verificação de culpa.",
};
const confCompOk = Q.conferirItens([qCompValida], { formato: "mc", fonte: fonteComp, n: 1, dificuldade: "medio" });
ok(confCompOk.aceitos.length === 1, "questão comparativa com duas frases literais separadas por ' [...] ' no trecho é aceita");

const qCompInventada = {
  ...qCompValida,
  trecho: "O fabricante responde independentemente de culpa. [...] Frase completamente inventada que não existe na fonte.",
};
const confCompBarrada = Q.conferirItens([qCompInventada], { formato: "mc", fonte: fonteComp, n: 1, dificuldade: "medio" });
ok(confCompBarrada.aceitos.length === 0, "trecho composto com uma das frases inventada é rejeitado por trechoLiteral");

// 14. Regressão anti-absolutos indevidos (Rodada 3: "O fabricante responde sempre")
ok(/sempre.*extrapolando condi/i.test(R.systemRevisaoCega("mc")) && /sempre.*extrapolando condi/i.test(R.systemRevisaoCega("ce")),
  "systemRevisaoCega (MC e C/E) orienta a sinalizar absolutos indevidos que extrapolem condições/exceções da fonte");

const qAbsolutoIndevido = {
  enunciado: "Quanto à responsabilidade pelo fato do produto, assinale a alternativa correta.",
  alternativas: [
    "O fabricante responde sempre pelos danos alegados pelo consumidor.",
    "O fabricante responde apenas se provada sua negligência grave.",
    "O profissional liberal responde independentemente da verificação de culpa.",
    "O fabricante não responde por defeitos de fabricação em produtos importados.",
  ],
  gabarito: 0,
  _parteIdx: 0,
};
const envAbs = R.montarPayloadRevisaoCega([qAbsolutoIndevido], [], [fonteComp], { formato: "mc" });
const clAbs = R.classificarRevisaoCega(envAbs.enviadas, [
  {
    idx: 0,
    resposta: 0,
    trechoProva: "O fabricante, o produtor, o construtor e o importador respondem, independentemente da existência de culpa, pela reparação dos danos causados aos consumidores.",
    problema: "sem_apoio",
    motivo: "A alternativa usa 'sempre', extrapolando a regra da fonte que limita a responsabilidade aos danos causados por defeitos e admite excludentes.",
  },
], { formato: "mc" });
const apAbs = R.aplicarRevisaoCega([qAbsolutoIndevido], [], {
  enviadas: envAbs.enviadas,
  omitidas: envAbs.omitidas,
  classificacoes: clAbs,
  formato: "mc",
  executada: true,
});
ok(clAbs.get(0)?.status === "sinal_atencao"
  && apAbs.titulares[0].geracao.revisaoCega.status === "sinalizada"
  && apAbs.resumo.sinalizadas === 1 && apAbs.resumo.revisadas === 1,
  "parecer da revisora marcando 'sem_apoio' por absoluto indevido ('sempre') gera sinal_atencao/sinalizada e nunca concordou");

// 15. Regressão de 40 blocos (e 60 blocos) em consolidarBlocosDocParaQuestoes:
// garante texto.length <= 24.000 (descontando cabeçalhos e separadores) e cobertura exata sem omissão silenciosa.
const blocos40 = Array.from({ length: 40 }, (_, i) => ({
  titulo: `Capítulo ${String(i + 1).padStart(2, "0")} — Regra Civil`,
  texto: `MARCA_BLOCO_${String(i + 1).padStart(2, "0")}. `.repeat(1) +
    `O devedor responde pelos prejuízos a que sua mora der causa, mais juros e atualização monetária. `.repeat(14),
}));
const cons40 = S.consolidarBlocosDocParaQuestoes(blocos40, { limite: S.LIMITE_ESCOPO_INTEIRO_QUESTOES, totalBlocosDoc: 40 });
ok(cons40.texto.length <= S.LIMITE_ESCOPO_INTEIRO_QUESTOES,
  `40 blocos respeitam limite <= 24.000 (veio ${cons40.texto.length})`);
ok(cons40.cobertura.secoesUsadas + cons40.cobertura.secoesFora === 40,
  `40 blocos: usadas (${cons40.cobertura.secoesUsadas}) + fora (${cons40.cobertura.secoesFora}) === 40`);
ok(cons40.cobertura.nomesSecoes.length === cons40.cobertura.secoesUsadas
  && cons40.cobertura.nomesSecoesFora.length === cons40.cobertura.secoesFora,
  "40 blocos: nomesSecoes e nomesSecoesFora batem com as contagens");
const todosUsadosNoTexto40 = cons40.cobertura.nomesSecoes.every((nome) => {
  const num = nome.match(/\d{2}/)[0];
  return cons40.texto.includes(`MARCA_BLOCO_${num}`);
});
const nenhumForaNoTexto40 = cons40.cobertura.nomesSecoesFora.every((nome) => {
  const num = nome.match(/\d{2}/)[0];
  return !cons40.texto.includes(`MARCA_BLOCO_${num}`);
});
ok(todosUsadosNoTexto40 && nenhumForaNoTexto40,
  "40 blocos: exatamente os capítulos listados em nomesSecoes estão no payload, e nenhum de nomesSecoesFora");

// Com 60 blocos longos, necessariamente parte fica fora por causa do corpo mínimo útil (400 chars) + separadores
const blocos60 = Array.from({ length: 60 }, (_, i) => ({
  titulo: `Capítulo ${String(i + 1).padStart(2, "0")} — Obrigações`,
  texto: `MARCA60_${String(i + 1).padStart(2, "0")}. ` + "A obrigação de dar coisa certa abrange os acessórios dela embora não mencionados. ".repeat(12),
}));
const cons60 = S.consolidarBlocosDocParaQuestoes(blocos60, { limite: S.LIMITE_ESCOPO_INTEIRO_QUESTOES, totalBlocosDoc: 60 });
const txtCob60 = Q.coberturaLote(cons60.cobertura);
ok(cons60.texto.length <= S.LIMITE_ESCOPO_INTEIRO_QUESTOES && cons60.cobertura.secoesFora > 0
  && cons60.cobertura.cortouCapitulo === true
  && cons60.cobertura.secoesUsadas + cons60.cobertura.secoesFora === 60
  && cons60.cobertura.nomesSecoes.every((n) => cons60.texto.includes(`MARCA60_${n.match(/\d{2}/)[0]}`))
  && cons60.cobertura.nomesSecoesFora.every((n) => !cons60.texto.includes(`MARCA60_${n.match(/\d{2}/)[0]}`))
  && /trechos principais dos capítulos incluídos/i.test(txtCob60)
  && /fora deste lote por limite de tamanho/i.test(txtCob60),
  `60 blocos: <= 24k (${cons60.texto.length}), fora=${cons60.cobertura.secoesFora}, informa redução e exclusão juntas: ${txtCob60}`);

if (falhas.length) {
  console.error("FALHAS:\n" + falhas.map((f) => "  - " + f).join("\n"));
  process.exit(1);
}
console.log("OK: selecao-escopo");

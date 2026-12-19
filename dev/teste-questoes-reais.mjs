// Questões de prova DENTRO do material não servem de fonte (src/questoes-reais.js, regra D5).
// Textos sintéticos, nas formas em que as apostilas trazem as questões. Cada pedaço de questão leva
// «SEGREDO»; cada pedaço de teoria que tem de ficar, «TEORIA».
// Uso: node dev/teste-questoes-reais.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const R = await import(pathToFileURL(resolve(aqui, "..", "src/questoes-reais.js")).href);
const erros = []; const ok = (c, m) => { if (!c) erros.push(m); };

const T1 = "11.6.3 Solidariedade ativa\nTEORIA1: cada credor pode exigir a prestação por inteiro.";
const T2 = "11.6.4 Solidariedade passiva\nTEORIA2: o credor pode cobrar de qualquer devedor.";
const alts = "A) SEGREDO alternativa um\nB) SEGREDO alternativa dois\nC) SEGREDO alternativa três\nD) SEGREDO alternativa quatro";
const fim = "Solução:\nGabarito: D)\nSEGREDO do gabarito\nComentário do professor:\nSEGREDO comentário.\nO mesmo ocorre na renúncia, SEGREDO emendado sem marca.";
const formas = {
  "Questão com código e ano": `Questão 4000800001 2025 XYZ - Questões Avulsas\nSEGREDO enunciado.\n${alts}\n${fim}`,
  "número na linha seguinte": `Questão 2022 FGV Tribunal Sintético Juiz\n329816345\nSEGREDO enunciado.\n${alts}\n${fim}`,
  "código Q": `Q1234567 Direito Civil\nSEGREDO enunciado.\n${alts}`,
  "banca e ano entre parênteses": `12. (VUNESP/2020/TJ-XX/Juiz) SEGREDO enunciado.\n${alts}`,
  "banca pequena e ano": `3) (Instituto Sintético - Prefeitura - 2019) SEGREDO enunciado.\n${alts}`,
  "ano antes da banca": `2021 - CESPE - Analista\nSEGREDO enunciado.`,
  "Certo ou Errado": `Questão 7\nJulgue o item a seguir. SEGREDO.\n( ) Certo ( ) Errado\nGabarito: Errado`,
  "letra sozinha na linha": `Questão 9\nSEGREDO enunciado\nA)\nSEGREDO um\nB)\nSEGREDO dois\nGabarito definitivo - Letra B\nLetras A e D - incorretas. SEGREDO`,
  "numerada com alternativas minúsculas": `4. SEGREDO caso de João. É correto afirmar que:\na) SEGREDO\nb) SEGREDO\nc) SEGREDO\nd) SEGREDO`,
  "lista de questões": `LISTA DE QUESTÕES\n1. SEGREDO uma\n2. SEGREDO duas\nGABARITO\n1. SEGREDO C 2. SEGREDO D`,
  "tudo numa linha": `Questão 5 SEGREDO enunciado A) SEGREDO um B) SEGREDO dois C) SEGREDO três Gabarito: B Comentário: SEGREDO`,
};
for (const [nome, q] of Object.entries(formas)) {
  const r = R.separarQuestoes(`${T1}\n${q}\n${T2}`); const s = R.semMarcas(r.texto);
  ok(r.retirou && !/SEGREDO/.test(s), `${nome}: vazou «${(s.match(/.{0,30}SEGREDO.{0,30}/) || [""])[0]}»`);
  ok(/TEORIA1/.test(s) && /TEORIA2/.test(s), `${nome}: a teoria dos dois lados fica: ${s}`);
  ok(!s.includes(R.MARCA), `${nome}: a marca não segue`);
  ok(R.semMarcas(R.separarQuestoes(s).texto) === s, `${nome}: limpar de novo não muda`);
}
// Sem começo marcado (o enunciado vem solto): recua até o último título.
for (const [nome, q] of Object.entries({
  alternativas: `SEGREDO caso concreto de Maria.\n${alts}`,
  comando: "SEGREDO caso concreto.\nAssinale a alternativa correta.\nSEGREDO",
  gabarito: "SEGREDO afirmação solta.\nGabarito: Certo\nSEGREDO",
  comentário: "SEGREDO afirmação.\nA alternativa B está incorreta, SEGREDO.\nSEGREDO",
  "alternativas com ponto": "SEGREDO caso.\nA. SEGREDO\nB. SEGREDO\nGabarito: A",
})) {
  const s = R.semMarcas(R.separarQuestoes(`${T1}\n11.6.3.1 Exemplos\n${q}\n${T2}`).texto);
  ok(!/SEGREDO/.test(s) && /TEORIA1/.test(s) && /TEORIA2/.test(s), `sem começo marcado (${nome}): ${s}`);
}
// Questão sem cabeçalho, nos quatro formatos. O que o filtro reconhece E o que ele não reconhece: o
// limite fica no teste, para ninguém ler esta suíte como garantia.
const formato = (linhas) => R.semMarcas(R.separarQuestoes(`${T1}\n11.6.3.1 Exemplos\n${linhas}\n${T2}`).texto);
const reconhece = {
  "alternativas com letras": ["SEGREDO João deve a Pedro.\nA) SEGREDO\nB) SEGREDO\nC) SEGREDO"],
  "alternativas sem letras": ["SEGREDO João deve a Pedro. Assinale a alternativa correta.\nSEGREDO um\nSEGREDO dois\nSEGREDO três", "SEGREDO sobre o tema, é correto afirmar:\nSEGREDO um\nSEGREDO dois"],
  "só o enunciado": ["SEGREDO João deve a Pedro. Julgue o item seguinte.", "SEGREDO caso. Marque a opção correta."],
  "só o comentário": ["SEGREDO a assertiva está errada porque a lei exige outra coisa.", "SEGREDO. As demais alternativas, por tratarem de outro\ninstituto, estão incorretas.", "Errada, pois o prazo é outro. SEGREDO", "SEGREDO. A banca cobrou a literalidade do artigo.", "O erro da afirmativa está no prazo. SEGREDO", "SEGREDO. O examinador trocou o sujeito."],
};
for (const [nome, l] of Object.entries(reconhece)) for (const x of l) { const r = formato(x); ok(!/SEGREDO/.test(r) && /TEORIA1/.test(r) && /TEORIA2/.test(r), `sem cabeçalho (${nome}): ${r}`); }
for (const [nome, x] of Object.entries({
  "alternativas sem letras": "João deve a Pedro e morre. Nesse caso,\na dívida se extingue\no herdeiro responde nos limites da herança",
  "só o enunciado": "João deve a Pedro e morre antes do vencimento. A dívida passa aos herdeiros.",
  "só o comentário": "O herdeiro responde apenas nos limites da herança, como visto no caso de João.",
})) ok(formato(x).includes(x), `LIMITE CONHECIDO (${nome}): se passou a ser reconhecido, atualize a limitação na Ajuda`);

// Sem título depois da questão não há fronteira segura: sai até o fim.
ok(R.semMarcas(R.separarQuestoes(`${T1}\n${formas["código Q"]}\n${fim}\nTexto que pode ser teoria ou SEGREDO.`).texto) === T1, "sem título seguinte, corta até o fim");
// Retoma na sequência da teoria («II.» depois do «I.»), mas não na enumeração do próprio comentário.
let s = R.semMarcas(R.separarQuestoes(`11.1 Tema\nI. Perspectiva externa\nTEORIA1\n${formas["Questão com código e ano"]}\nII. Perspectiva interna\nAqui, TEORIA2`).texto);
ok(/TEORIA1/.test(s) && /TEORIA2/.test(s) && !/SEGREDO/.test(s), "retoma na sequência da teoria: " + s);
s = R.semMarcas(R.separarQuestoes(`11.1 Tema\nI. Perspectiva externa\nTEORIA1\nQuestão 8\nI. SEGREDO\nGabarito: C\nII. Perspectiva do item\nAqui, SEGREDO`).texto);
ok(!/SEGREDO/.test(s), "enumeração da questão não retoma: " + s);
// Cabeçalho repetido em toda página não encerra o corte.
s = R.semMarcas(R.separarQuestoes(`9.1 Curso Sintético\nTEORIA\n9.1 Curso Sintético\nQuestão 3\nSEGREDO\n9.1 Curso Sintético\nSEGREDO`).texto);
ok(!/SEGREDO/.test(s), "cabeçalho de página não retoma: " + s);

// Teoria e lei sem questões passam intactas.
for (const t of [
  "Art. 5º São penas:\na) reclusão;\nb) detenção;\nc) multa.\nParágrafo único. A questão da prova cabe ao autor.",
  "Questão interessante é o prazo do vício oculto. A resposta correta depende do caso.\nNas obrigações alternativas, a escolha cabe ao devedor.",
  "A. Direito à prestação: interesse do credor.\nB. Dever de prestar: ônus do devedor.\nC. Garantia: patrimônio.",
  "(REsp 1.234.567/SP, Terceira Turma, julgado em 10/03/2020)\n1. Recurso provido.\n2. Comentários gerais.",
  "As questões sobre o tema caem com frequência nas provas. O examinador, em geral, tenta confundir os institutos.",
  "A banca cobra muito este prazo: memorize a tabela.",
  "A questão foi tratada no Tema 123 do STJ. O Enunciado 412 da Jornada exige prova do dano.",
  "Na obrigação alternativa, a prestação é certa depois da escolha. A letra da lei é clara.",
  "A premissa é falsa quando o credor consente. Certa a dívida, cabe a execução.",
  "É verdadeira a paternidade reconhecida em juízo. Os itens do contrato são essenciais.",
]) { const r = R.separarQuestoes(t); ok(!r.retirou && r.texto === t, "teoria intacta: " + r.texto); }

// Páginas: a questão que começa numa continua cortada na seguinte.
const pags = R.separarPaginas([{ n: 1, texto: `${T1}\nQuestão 12\nSEGREDO enunciado` }, { n: 2, texto: "SEGREDO comentário corrido, sem marca nenhuma." }, { n: 3, texto: T2 }]);
ok(pags.length === 3 && pags[1].n === 2 && !/SEGREDO/.test(JSON.stringify(pags)) && /TEORIA1/.test(pags[0].texto) && /TEORIA2/.test(pags[2].texto), "entre páginas: " + JSON.stringify(pags));
// Planilha de questões.
ok(!/SEGREDO/.test(R.separarPaginas([{ texto: "Colunas: Enunciado | A | B | Gabarito" }, { texto: "Linha 2 · Enunciado: SEGREDO; A: SEGREDO; Gabarito: B" }]).map((x) => x.texto).join("")), "planilha de questões");
// Página do Caderno: os blocos viram linhas.
ok(!/SEGREDO/.test(R.separarQuestoes(R.linhasDeHTML(`<h3>1.1 Tema sintético</h3><p>TEORIA</p><p>Questão 4</p><p>SEGREDO</p><ul><li>A) SEGREDO</li></ul>`)).texto), "página do Caderno");
// Trecho escolhido no miolo de um comentário, sem marca: comparado com o material.
const completo = `${T1}\n${formas["Questão com código e ano"]}\nO credor que remite a dívida responde aos outros pela parte que lhes caiba no total.\n${T2}`;
const teoria = R.separarQuestoes(completo).texto;
ok(R.trechoEmQuestao("O credor que remite a dívida  responde aos outros\npela parte que lhes caiba no total.", completo, teoria), "trecho da parte retirada é reconhecido");
ok(!R.trechoEmQuestao("TEORIA2: o credor pode cobrar de qualquer devedor.", completo, teoria), "trecho de teoria passa");
ok(!R.temTeoria(R.semMarcas("1.1 Tema\nhttps://exemplo.invalid/curso")) && R.temTeoria("palavra ".repeat(30)), "mínimo de teoria");

// v0.36.2: apostila de LEI SECA, sem títulos numerados («11.6.3»): os marcos são «Art. 145» sozinho na
// linha e CAPÍTULO/TÍTULO. Antes, a primeira questão cortava até o fim e não sobrava teoria nenhuma.
const LS1 = "Art. 144\nTEORIA1 Há impedimento do juiz nas hipóteses da lei.";
const LS2 = "Art. 145\nTEORIA2 Há suspeição do juiz amigo íntimo da parte.";
const LS3 = "CAPÍTULO III: DOS AUXILIARES\nArt. 149\nTEORIA3 São auxiliares o escrivão e o perito.";
for (const [nome, q] of Object.entries({
  "emoji antes da banca e do gabarito": "📝VUNESP - Cargo Sintético (TJ XX) 2021\nSEGREDO caso.\nA) SEGREDO\nB) SEGREDO\n☑ Gabarito \"B\"\nSEGREDO comentário curto.",
  "chamada no passado e cargo com ano": "Veja como a Vunesp cobrou antes:\n📝Analista (TRE XX) 2017\nSEGREDO caso.\nA) SEGREDO\nB) SEGREDO",
  "chamada «extraído de questão»": "Veja exemplo extraído de questão da CESPE:\n📝Órgão Sintético - Cargo\nSEGREDO julgue o item a seguir.\nSEGREDO afirmação.\n❎ Gabarito errado.\nSEGREDO trata-se de outro caso.",
  "sem chamada, só o gabarito": "SEGREDO afirmação solta sobre o tema.\n☑ Correto!\nSEGREDO comentário.",
})) {
  const s = R.semMarcas(R.separarQuestoes(`${LS1}\n${q}\n${LS2}\n${LS3}`).texto);
  ok(!/SEGREDO/.test(s), `lei seca (${nome}): vazou ${s}`);
  ok(/TEORIA2/.test(s) && /TEORIA3/.test(s), `lei seca (${nome}): o marco seguinte encerra o corte: ${s}`);
  ok(nome.startsWith("sem chamada") || /TEORIA1/.test(s), `lei seca (${nome}): a teoria antes fica: ${s}`);
}
// Passado o gabarito, a lei que volta («§ 6º…», inciso) encerra o corte; antes do gabarito, não.
s = R.semMarcas(R.separarQuestoes(`${LS1}\n📝2023 - Escrevente Sintético (TJ XX)\nSEGREDO caso.\nA) SEGREDO\nB) SEGREDO\n☑ Gabarito "C"\n§ 6º TEORIA2 Reconhecido o impedimento, o tribunal fixa o momento.`).texto);
ok(!/SEGREDO/.test(s) && /TEORIA2/.test(s), "§ depois do gabarito retoma: " + s);
s = R.semMarcas(R.separarQuestoes(`${LS1}\nI - TEORIA1 Em que interveio como mandatário;\nQuestão 3\nSEGREDO caso.\nQuem errou assinalou a alternativa «e», mas SEGREDO.\nII - TEORIA2 Declarar-se-á impedido se souber dos fatos;`).texto);
ok(!/SEGREDO/.test(s) && /TEORIA2/.test(s), "inciso que continua a lei, depois do comentário de gabarito, retoma: " + s);
// Auditoria: inciso que NÃO continua a lei (comentário enumerado, assertivas) não retoma.
s = R.semMarcas(R.separarQuestoes(`${LS1}\nQUESTÃO 3 (VUNESP 2022)\nSEGREDO enunciado.\nA) SEGREDO\nB) SEGREDO\nGabarito: A\nComentário:\nI – Conforme o art. 144, SEGREDO.\nII – Amizade íntima gera suspeição SEGREDO.\nIII – Por isso a resposta é a letra A SEGREDO.`).texto);
ok(!/SEGREDO/.test(s), "comentário enumerado em incisos não retoma: " + s);
s = R.semMarcas(R.separarQuestoes(`${LS1}\nI - TEORIA1 Em que interveio como mandatário;\nQuestão 4\nAssinale a alternativa em que as afirmativas estão corretas.\nI – O juiz é impedido quando parente SEGREDO.\nII – O juiz é suspeito quando amigo SEGREDO.\nA) SEGREDO\nB) SEGREDO`).texto);
ok(!/SEGREDO/.test(s), "assertivas enumeradas não retomam, nem a que parece continuar a lei: " + s);
// «(Art. 452)» sozinho, depois do comentário de gabarito, é a lei que volta; antes do gabarito, não.
s = R.semMarcas(R.separarQuestoes(`${LS1}\nQuestão 5\nSEGREDO caso.\nA) SEGREDO\nB) SEGREDO\nQuem errou assinalou a alternativa «e», mas SEGREDO.\n(Art. 452)\nQuando for arrolado como testemunha, TEORIA2 o juiz:`).texto);
ok(!/SEGREDO/.test(s) && /TEORIA2/.test(s), "referência de artigo depois do gabarito retoma: " + s);
s = R.semMarcas(R.separarQuestoes(`${LS1}\nQuestão 5\nSEGREDO caso:\n(Art. 452)\nSEGREDO transcrito.\nA) SEGREDO\nB) SEGREDO`).texto);
ok(!/SEGREDO/.test(s), "referência de artigo antes do gabarito não retoma: " + s);
// Livro sem títulos: a questão sem começo marcado não leva o livro inteiro (recuo de no máximo 80 linhas).
{
  const antes = Array.from({ length: 200 }, (_, k) => `TEORIA${k} linha de texto corrido do livro.`).join("\n");
  const r = R.semMarcas(R.separarQuestoes(`${antes}\nSEGREDO julgue os itens subsequentes.\nSEGREDO afirmação.`).texto);
  ok(/TEORIA0 /.test(r) && /TEORIA100 /.test(r) && !/SEGREDO/.test(r) && !/TEORIA199 /.test(r), "recuo limitado sem título: " + r.slice(-200));
  const c = R.semMarcas(R.separarQuestoes(`TEORIA Em 2013, a prova do MPU para Analista\nde Direito trouxe o seguinte enunciado:\nSEGREDO julgue os itens.\nSEGREDO afirmação.`).texto);
  ok(/TEORIA/.test(c) && !/SEGREDO/.test(c), "chamada «trouxe o seguinte enunciado:»: " + c);
}
// Auditoria: frases de teoria que pareciam cabeçalho cargo + ano ou chamada no passado.
for (const t of [
  "Art. 3º-B\nCom o Pacote Anticrime de 2019 o Juiz das garantias passou\na controlar a legalidade da investigação.\nTEORIA",
  "Agente público que em 2021 passou a responder por improbidade\nTEORIA continua aqui.",
  "O Pacote Anticrime de 2019 criou o Juiz das garantias que\natua na fase de investigação.",
  "O laudo extraído do exame de corpo de delito deve conter:\na descrição minuciosa das lesões.",
]) { const r = R.separarQuestoes(t); ok(!r.retirou && r.texto === t, "teoria intacta: " + r.texto); }
s = R.semMarcas(R.separarQuestoes(`${LS1}\nQuestão 3\nSEGREDO enunciado:\n§ 1º SEGREDO transcrito no enunciado.\nA) SEGREDO\nB) SEGREDO`).texto);
ok(!/SEGREDO/.test(s), "§ antes do gabarito não retoma: " + s);
s = R.semMarcas(R.separarQuestoes(`${LS1}\nQuestão 3\nSEGREDO\nGabarito: B\nI - Correta, SEGREDO.\nII - Errada, SEGREDO.`).texto);
ok(!/SEGREDO/.test(s), "inciso com linguagem de correção não retoma: " + s);
// Lei e esquemas que NÃO são questão: alíneas depois de «EXCETO:» e «DE QUEM?» com a), b).
for (const t of [
  "Art. 152\nIV - manter os autos, não permitindo que saiam do cartório, EXCETO:\na) quando tenham de seguir à conclusão do juiz;\nb) com vista a procurador;",
  "QUALQUER DAS PARTES É CREDORA\nDE QUEM?\na) PRÓPRIO JUIZ\nb) CÔNJUGE\nc) COMPANHEIRO",
  "Lei nº 13.105/2015\nCódigo de Processo Civil de 2015\nO juiz e o perito estão sujeitos ao impedimento.",
]) { const r = R.separarQuestoes(t); ok(!r.retirou && r.texto === t, "lei/esquema intacto: " + r.texto); }
// Cabeçalho «Art. N» repetido em toda página não encerra o corte.
s = R.semMarcas(R.separarQuestoes(`TEORIA\nArt. 9\nQuestão 3\nSEGREDO\nArt. 9\nSEGREDO\nArt. 9\nSEGREDO`).texto);
ok(!/SEGREDO/.test(s), "marco repetido não retoma: " + s);

if (erros.length) { console.error("FALHAS:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("questoes-reais: tudo certo.");

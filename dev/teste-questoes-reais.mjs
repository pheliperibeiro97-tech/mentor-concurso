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
  "As questões sobre o tema caem com frequência nas provas.",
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

if (erros.length) { console.error("FALHAS:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("questoes-reais: tudo certo.");

// Teste do leitor do PDF do Qconcursos (src/qconcursos.js) com um caderno SINTÉTICO no formato
// real conferido em 01/12/2026: corpo «Ano/Banca/Órgão», cabeçalho deslocado para o pé da página,
// rodapé de página, questão que continua na página seguinte, C/E e o bloco «Respostas».
// Uso: node dev/teste-qconcursos.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const { parseQconcursos, ehQconcursos } = await import(pathToFileURL(resolve(aqui, "..", "src/qconcursos.js")).href);
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };

const TEXTO = `www.qconcursos.com
Ano: 2024 Banca: FGV Órgão: TJ-SP
Sobre a prescrição, assinale a alternativa
correta.
A Corre contra os absolutamente incapazes.
B Não corre contra os absolutamente incapazes.
C É sempre de dez anos, sem
exceção alguma.
D Pode ser renunciada antes de consumada.
E Não admite interrupção.
Ano: 2023 Banca: CEBRASPE (CESPE) Órgão: TJ-DFT
Julgue o item a seguir.
A decadência legal pode ser
1 Q1111111 >Direito Civil Prescrição e Decadência
Prova: FGV - 2024 - TJ-SP - Juiz
Substituto
01/12/2026, 00:03 Questões de Provas - Questões de Concursos | Qconcursos.com
https://www.qconcursos.com/questoes-de-concursos/questoes?per_page=10 1/2

reconhecida de ofício pelo juiz.
C Certo
E Errado
Respostas
1: B 2: C
www.qconcursos.com
2 Q2222222 >Direito Civil Decadência
Prova: CEBRASPE (CESPE) - 2023 - TJ-DFT - Analista
01/12/2026, 00:03 Questões de Provas - Questões de Concursos | Qconcursos.com
https://www.qconcursos.com/questoes-de-concursos/questoes?per_page=10 2/2`;

ok(ehQconcursos(TEXTO), "reconhece o PDF do Qconcursos");
ok(!ehQconcursos("Apostila de Direito Civil, p. 3"), "não confunde apostila");
const qs = parseQconcursos(TEXTO);
ok(qs.length === 2, `duas questões (${qs.length})`);
const [q1, q2] = qs;
ok(q1.referencia === "Q1111111" && q1.banca === "FGV" && q1.ano === "2024", "código, banca e ano da 1ª");
ok(q1.assunto === "Direito Civil Prescrição e Decadência" && /Juiz Substituto$/.test(q1.orgao), "assunto e prova (com a linha de continuação)");
ok(q1.alternativas.length === 5 && q1.gabarito === 1, "5 alternativas e gabarito B");
ok(q1.alternativas[2] === "É sempre de dez anos, sem exceção alguma.", "alternativa em duas linhas é juntada");
ok(q1.enunciado === "Sobre a prescrição, assinale a alternativa correta.", "enunciado partido no meio da frase vira uma linha");
ok(q2.ce === true && q2.certo === true, "C/E reconhecido, gabarito Certo");
ok(/pode ser reconhecida de ofício/.test(q2.enunciado), "questão que continua na página seguinte é juntada");
ok(q2.referencia === "Q2222222", "cabeçalho da 2ª casado pela ordem");

if (erros.length) { console.log("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: leitor do Qconcursos (cabeçalho deslocado, página quebrada, C/E, gabarito)");

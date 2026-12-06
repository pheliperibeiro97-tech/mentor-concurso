// contextoDoTrecho: o «Perguntar à IA» do leitor manda a página com o trecho marcado entre ⟦ ⟧
// e as bordas das páginas vizinhas — e não só o trecho solto.
// Uso: node dev/teste-contexto-trecho.mjs
import { contextoDoTrecho, localizarTrecho, blocoDaQuestao, instrucaoDeContexto } from "../src/contexto-trecho.js";
const erros = []; const ok = (c, m) => { if (!c) erros.push(m); };
const pags = [
  { n: 1, texto: "Questão 4. Sobre a economia do Nordeste, julgue os itens a seguir." },
  { n: 2, texto: "I. A fruticultura irrigada no Vale do São Francisco é relevante.\nII. O Polo Petrolina-Juazeiro exporta manga e uva.\nAssinale a alternativa correta." },
  { n: 3, texto: "a) Apenas I.\nb) I e II." },
];
// 1. pelos offsets (grifo ancorado no texto)
{
  const t = pags[1].texto, a = t.indexOf("O Polo"), b = a + "O Polo Petrolina-Juazeiro".length;
  const r = contextoDoTrecho({ paginas: pags, idx: 1, trecho: "O Polo Petrolina-Juazeiro", inicio: a, fim: b, titulo: "Questões" });
  ok(r.achado, "offsets: achado");
  ok(r.fontes.length === 3, "três fontes: fim da anterior, a página, começo da seguinte");
  ok(r.fontes[1].trecho.includes("II. ⟦O Polo Petrolina-Juazeiro⟧ exporta"), "o trecho vai marcado dentro da página");
  ok(r.fontes[0].trecho.includes("julgue os itens") && /fim da pág\. 1/.test(r.fontes[0].origem), "o enunciado da página anterior vai junto");
  ok(r.fontes[2].trecho.includes("a) Apenas I.") && /começo da pág\. 3/.test(r.fontes[2].origem), "as alternativas da página seguinte vão junto");
  ok(/⟦ ⟧/.test(r.fontes[1].origem), "a origem avisa da marca");
}
// 2. sem offsets (grifo só no PDF / seleção): procura com espaços flexíveis
{
  const r = contextoDoTrecho({ paginas: pags, idx: 1, trecho: "Vale do   São\nFrancisco", titulo: "Q" });
  ok(r.achado && r.fontes[1].trecho.includes("⟦Vale do São Francisco⟧"), "sem offsets: acha com espaços diferentes");
}
// 3. não achado: vai a página sem marca, e a origem não promete marca
{
  const r = contextoDoTrecho({ paginas: pags, idx: 1, trecho: "texto de uma tabela que o extrator não leu", titulo: "Q" });
  ok(!r.achado && r.fontes.length === 1 && !r.fontes[0].trecho.includes("⟦") && !/⟦/.test(r.fontes[0].origem), "não achado: só a página atual, sem marca");
  ok(!r.fontes.some((f) => /fim da pág|começo da pág/.test(f.origem)), "não achado: sem as páginas vizinhas");
  ok(/como contexto geral/.test(r.fontes[0].rotulo), "não achado: o rótulo diz que é contexto geral");
}
// 4. primeira e última página: sem vizinha inexistente
{
  ok(contextoDoTrecho({ paginas: pags, idx: 0, trecho: "Questão 4", titulo: "Q" }).fontes.length === 2, "1ª página: sem anterior");
  ok(contextoDoTrecho({ paginas: pags, idx: 2, trecho: "Apenas I", titulo: "Q" }).fontes.length === 2, "última página: sem seguinte");
}
// 5. página longa: recorta em volta do trecho, até o máximo, sem perder o trecho
{
  const longo = "palavra ".repeat(2000) + "ALVO DO MEIO " + "outra ".repeat(2000);
  const r = contextoDoTrecho({ paginas: [{ n: 1, texto: longo }], idx: 0, trecho: "ALVO DO MEIO", titulo: "Q", max: 1000 });
  const c = r.fontes[0].trecho;
  ok(c.includes("⟦ALVO DO MEIO⟧") && c.length <= 1010 && c.startsWith("…") && c.endsWith("…"), `página longa recortada em volta (${c.length})`);
}
// 6. caracteres especiais de expressão regular no trecho
ok(localizarTrecho("art. 5º (caput) [x]", "(caput) [x]") !== null, "trecho com parênteses e colchetes");
// 7. v0.26g: caderno de questões — o contexto fica só na questão do trecho
{
  const Q = (ano, i1, i2) => `Ano: ${ano} Banca: ADM&TEC Órgão: Prefeitura\nLeia as afirmativas a seguir:\nI. ${i1}\nII. ${i2}\nMarque a alternativa CORRETA:\nA As duas afirmativas são verdadeiras.\nB A afirmativa I é verdadeira, e a II é falsa.\n`;
  const pg1 = "www.qconcursos.com\n" + Q(2018, "A fruticultura visa produzir de forma ineficiente.", "A silvicultura é rentável.") + Q(2019, "A escolha das peneiras deve ser pouco criteriosa.", "O fluxo de ar deve ser maximizado.") + Q(2020, "A ecotoxicologia estuda tóxicos.", "A secagem ao sol é pouco usada.");
  const pq = [{ n: 1, texto: "Página anterior: final de outra questão." }, { n: 2, texto: pg1 }, { n: 3, texto: "a) continuação na página seguinte" }];
  // questão do MEIO
  const a = pg1.indexOf("pouco criteriosa"), b = a + "pouco criteriosa".length;
  const r = contextoDoTrecho({ paginas: pq, idx: 1, trecho: "pouco criteriosa", inicio: a, fim: b, titulo: "Q" });
  const c = r.fontes.map((f) => f.trecho).join(" ");
  ok(r.delimitado && r.achado, "questão do meio: delimitada");
  ok(c.includes("⟦pouco criteriosa⟧") && c.includes("Ano: 2019") && c.includes("O fluxo de ar") && c.includes("B A afirmativa I é verdadeira"), "vai a questão inteira (enunciado, afirmativas, alternativas)");
  ok(!c.includes("fruticultura") && !c.includes("ecotoxicologia"), "as outras questões da página não vão");
  ok(r.fontes.length === 1, "questão do meio: sem as páginas vizinhas");
  ok(/só a questão do trecho/.test(r.fontes[0].origem) && /a questão do trecho \(pág\. 2\)/.test(r.fontes[0].rotulo), "a origem e o rótulo dizem que é só a questão");
  // a mesma alternativa B existe nas 3 questões: vale a posição da seleção (a da 3ª)
  const a3 = pg1.lastIndexOf("B A afirmativa I"), b3 = a3 + "B A afirmativa I é verdadeira, e a II é falsa.".length;
  const r3 = contextoDoTrecho({ paginas: pq, idx: 1, trecho: "B A afirmativa I é verdadeira, e a II é falsa.", inicio: a3, fim: b3, titulo: "Q" });
  const c3 = r3.fontes.map((f) => f.trecho).join(" ");
  ok(c3.includes("ecotoxicologia") && !c3.includes("peneiras") && r3.fontes.length === 2 && /começo da pág\. 3/.test(r3.fontes[1].origem), "alternativa repetida: vai a questão selecionada (a última, que pode continuar na página seguinte)");
  // trecho antes da 1ª marca: continuação da página anterior
  const r0 = contextoDoTrecho({ paginas: pq, idx: 1, trecho: "www.qconcursos.com", inicio: 0, fim: 18, titulo: "Q" });
  ok(r0.delimitado && /fim da pág\. 1/.test(r0.fontes[0].origem) && r0.fontes.length === 2, "antes da 1ª questão: vai o fim da página anterior");
  // seleção que atravessa duas questões: não delimita
  const ax = pg1.indexOf("ineficiente"), bx = pg1.indexOf("peneiras") + 3;
  ok(blocoDaQuestao(pg1, ax, bx) === null, "seleção atravessando duas questões: página inteira");
  // apostila sem marcas de questão: página inteira
  ok(contextoDoTrecho({ paginas: pags, idx: 1, trecho: "O Polo Petrolina-Juazeiro", titulo: "Q" }).delimitado === false, "sem marcas de questão: não delimita");
  ok(blocoDaQuestao("Questão 1. Enunciado sobre prazos.", 5, 10) === null, "uma questão só, ocupando a página: nada a delimitar");
}
// 8. v0.26g: a instrução só fala das marcas ⟦ ⟧ quando elas existem
{
  const sim = instrucaoDeContexto({ achado: true, delimitado: false, tema: "Prescrição (Direito Civil)" });
  ok(/entre ⟦ ⟧/.test(sim) && /Tema: Prescrição/.test(sim), "achado: cita as marcas e o tema");
  ok(/questão do material/.test(instrucaoDeContexto({ achado: true, delimitado: true })), "delimitado: fala da questão");
  const nao = instrucaoDeContexto({ achado: false });
  ok(!/⟦/.test(nao) && /NÃO foi localizado/.test(nao) && /sem marcação/.test(nao), "não achado: não promete marca e avisa que o trecho não foi localizado");
  const rn = contextoDoTrecho({ paginas: pags, idx: 1, trecho: "célula da tabela que o extrator não leu", titulo: "Q" });
  ok(!rn.achado && rn.fontes.length === 1 && !rn.fontes.some((f) => /⟦/.test(f.trecho) || /⟦/.test(f.origem)) && /não foi localizado/.test(rn.fontes[0].origem), "não achado: uma fonte só, sem marca, e a origem diz que não foi localizado");
}
if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("contexto-trecho: ok");

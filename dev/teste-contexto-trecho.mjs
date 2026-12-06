// contextoDoTrecho: o «Perguntar à IA» do leitor manda a página com o trecho marcado entre ⟦ ⟧
// e as bordas das páginas vizinhas — e não só o trecho solto.
// Uso: node dev/teste-contexto-trecho.mjs
import { contextoDoTrecho, localizarTrecho } from "../src/contexto-trecho.js";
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
  ok(!r.achado && !r.fontes[1].trecho.includes("⟦") && !/⟦/.test(r.fontes[1].origem), "não achado: página inteira, sem marca");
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
if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("contexto-trecho: ok");

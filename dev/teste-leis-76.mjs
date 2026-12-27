// Frente 76: número de artigo com milhar, recorte do edital e leitura de norma em PDF.
import assert from "node:assert/strict";
import { numeroDoArtigo, selecionarArtigos, recortarEdital, CATALOGO_LEIS, EDITAIS_LEIS } from "../src/legis.js";
import { textoDaLeiEmPdf } from "../src/legis-fontes.js";

assert.equal(numeroDoArtigo("Art. 1.003, CPC"), 1003);
assert.equal(numeroDoArtigo("Art. 1º, CPC"), 1);
const a = ["Art. 1º, CP", "Art. 311, CP", "Art. 311-A, CP", "Art. 337, CP", "Art. 337-A, CP", "Art. 1.003, CPC", "Art. 5º, ADCT"].map((referencia) => ({ referencia }));
const refs = (l) => l.map((x) => x.referencia.split(",")[0]);
assert.deepEqual(refs(selecionarArtigos(a, "311-A, 337, 5", { estrito: true })), ["Art. 311-A", "Art. 337"]);
assert.deepEqual(refs(selecionarArtigos(a, "1.000-1.010")), ["Art. 1.003"]);
for (const e of EDITAIS_LEIS) for (const l of e.leis) assert.ok(CATALOGO_LEIS.some((c) => c.nome === l.nome), `sem fonte: ${l.nome}`);

const nos = (c, s, ss) => [{ nivel: 3, rotulo: "Capítulo " + c }, { nivel: 4, rotulo: "Seção " + s }, ...(ss ? [{ nivel: 5, rotulo: "Subseção " + ss }] : [])];
const n = [["5", "II", "I"], ["6", "II", "I", "II"], ["19", "II", "I", "III"], ["28", "III", "II"], ["30", "III", "III"], ["100", "III", "VIII", "IV"]].map(([k, ...e]) => ({ referencia: `Art. ${k}, NSCGJ`, estrutura: nos(...e) }));
assert.deepEqual(refs(recortarEdital(n, EDITAIS_LEIS[0].leis.find((l) => l.nome === "NSCGJ"))), ["Art. 5", "Art. 6", "Art. 28"]);

// PDF: índice e provimento antes, nota de rodapé menor, linha quebrada, título em duas linhas, número da página.
const L = (y, s, x = 85, t = 11, l = 430) => ({ s, x, y, t, l });
const corpo = Array.from({ length: 12 }, (_, k) => L(500 - k * 15, `Art. ${k + 2}. Dispositivo ${k + 2} com o texto que ocupa a linha.`));
const txt = textoDaLeiEmPdf([
  [L(700, "Art. 1º Aprova as normas."), L(685, "Seção I Do Índice ........ 5")],
  [L(700, "Capítulo I", 270, 11, 60), L(685, "Das disposições gerais e", 200, 11, 200), L(670, "finais", 285, 11, 30), L(655, "Art. 1º O serviço é público"), L(640, "e gratuito."), L(625, "1 Prov. CGJ 1/2020", 85, 9, 90), ...corpo, L(60, "12", 295, 11, 10)],
]);
assert.equal(txt.split("\n").slice(0, 3).join("|"), "CAPÍTULO I|Das disposições gerais e finais|Art. 1º O serviço é público e gratuito.");
assert.ok(!/Prov\. CGJ|Aprova|\n12$/.test(txt));
console.log("leis-76 ok");

// As leis saem do edital do ALUNO (disciplinas e tópicos do concurso ativo), em qualquer concurso.
const { leisDoEdital, enderecosDaLei } = await import("../src/leis-edital.js");
const { separarEdital } = await import("../src/ia.js");
const doTexto = (texto, concurso) => {
  const est = separarEdital(texto);
  return leisDoEdital({ concurso, disciplinas: est.map((d, i) => ({ id: "d" + i, nome: d.nome })), topicos: est.flatMap((d, i) => d.topicos.map((nome) => ({ disciplinaId: "d" + i, nome }))) });
};
const esc = doTexto(`TRIBUNAL DE JUSTIÇA DO ESTADO DE SÃO PAULO
1. DIREITO PENAL: Código Penal – artigos 293 a 305; 307; 308; 311-A; 312 a 317; 319 a
333; 336 e 337; 339 a 347; 357 e 359.
2. DIREITO PROCESSUAL PENAL: Código de Processo Penal – artigos 251 a 258; 261 a
267; 274; 351 a 372; 394 a 497; 531 a 538; 541 a 548; 574 a 667 e Lei n.º 9.099 de 26.09.1995
(artigos 60 a 83; 88 e 89).
3. DIREITO PROCESSUAL CIVIL:
3.1. Código de Processo Civil – artigos 144 a 155; 188 a 275; 294 a 311 e do 318 a 538; 994
a 1026;
3.2. Lei n.º 9.099 de 26.09.1995 (artigos 3º ao 19) e
3.3. Lei n.º 12.153 de 22/12/2009.
4. DIREITO CONSTITUCIONAL: Constituição Federal – Título II – Capítulos I, II e III; e Título
III – Capítulo VII com Seções I e II; e também o artigo 92.
5. DIREITO ADMINISTRATIVO:
5.1. Estatuto dos Funcionários Públicos Civis do Estado de São Paulo (Lei n.º 10.261/68) –
artigos 1º a 86; 171 a 175; 239 a 323 e
5.2. Lei Federal n.º 8.429/92 (Lei de Improbidade Administrativa).
6. LEGISLAÇÃO INTERNA:
6.1. Resolução TJSP nº 850/2021 (teletrabalho no âmbito do Tribunal de Justiça do Estado de São Paulo).
6.2. Lei Complementar n° 1.111/ 2010 (Plano de Cargos).
6.3. Regimento Interno do Tribunal de Justiça.
6.4. Normas da Corregedoria Geral da Justiça: Tomo I – Capítulo II: Seção I – subseções I e II; Tomo I – Capítulo III: Seções I, II, V, VI, VII; Tomo I – Capítulo III: Seção VIII – subseções I, II e III; Tomo I – Capítulo III: Seções IX a XIX; Tomo I – Capítulo XI: Seção I a VII.
`, { cargo: "Escrevente", orgao: "TJSP" });
const de = (r, n) => r.citadas.find((l) => l.nome === n);
const pronta = (n) => EDITAIS_LEIS[0].leis.find((l) => l.nome === n);
for (const n of ["CP", "CPP", "CPC", "Lei 12.153/2009", "Lei 10.261/1968", "Lei 8.429/1992", "Res. TJSP 850/2021", "LC 1.111/2010", "Regimento Interno TJSP"]) assert.equal(de(esc, n)?.artigos, pronta(n).artigos, n);
assert.deepEqual(new Set(de(esc, "Lei 9.099/1995").artigos.split(", ")), new Set(["60-83", "88", "89", "3-19"]));
assert.deepEqual(de(esc, "CF").partes, [{ 2: ["II"], 3: ["I", "II", "III"] }, { 2: ["III"], 3: ["VII"], 4: ["I", "II"] }]);
assert.equal(de(esc, "CF").artigos, "92");
const pn = de(esc, "NSCGJ").partes;
assert.equal(pn.length, 5); assert.deepEqual(pn[0], pronta("NSCGJ").partes[0]); assert.deepEqual(pn[4], pronta("NSCGJ").partes[3]);
assert.equal(esc.sugeridas.length, 0);

// Magistratura: poucas leis citadas; os códigos entram à parte, como sugestão da disciplina.
const E = { "Direito Civil": ["Posse e propriedade", "Lei de Introdução às Normas do Direito Brasileiro", "Locação: Lei nº 8.245, de 18 de outubro de 1991"], "Direito Penal": ["Teoria do crime", "Lei Maria da Penha (Lei 11.340/2006)", "Crimes hediondos (Lei nº 8.072/90)"], "Direito Processual Penal": ["Inquérito policial"], "Direito Empresarial": ["Falência (Lei n. 11.101/2005, artigos 1º ao 82-A)"], "Direito Tributário": ["CTN, arts. 96 a 112"], "Direito Ambiental": ["Lei Estadual nº 9.509/97"], "Língua Portuguesa": ["Artigo, numeral e pronome", "Juros de 3 a 5"] };
const nomes = Object.keys(E);
const mag = leisDoEdital({ concurso: { cargo: "Juiz Substituto" }, disciplinas: nomes.map((nome, id) => ({ id: id + 1, nome })), topicos: nomes.flatMap((n, i) => E[n].map((nome) => ({ disciplinaId: i + 1, nome }))) });
assert.deepEqual(mag.citadas.map((l) => l.nome), ["DL 4.657/1942", "Lei 8.245/1991", "Lei 11.340/2006", "Lei 8.072/1990", "Lei 11.101/2005", "CTN", "Lei 9.509/1997"]);
assert.equal(de(mag, "Lei 11.101/2005").artigos, "1-82-A"); assert.equal(de(mag, "CTN").artigos, "96-112"); assert.ok(de(mag, "Lei 9.509/1997").local);
assert.deepEqual(mag.sugeridas.map((l) => l.nome), ["CC", "CP", "CPP"]);
assert.ok(enderecosDaLei("Lei 11.340/2006")[0].endsWith("_ato2004-2006/2006/lei/l11340.htm"));
assert.ok(enderecosDaLei("Lei 10.741/2003")[0].endsWith("/leis/2003/l10.741.htm"));
assert.ok(enderecosDaLei("Lei 10.257/2001")[0].endsWith("/leis/leis_2001/l10257.htm"));
assert.ok(enderecosDaLei("Lei 7.210/1984")[0].endsWith("/leis/l7210.htm"));
assert.ok(enderecosDaLei("LC 35/1979")[0].endsWith("/leis/lcp/lcp35.htm"));
assert.deepEqual(enderecosDaLei("Res. CNJ 75/2009"), []);
assert.deepEqual(leisDoEdital({}), { citadas: [], sugeridas: [] });
console.log("leis-76 edital ok");
{
  const { selecionarArtigos, recortarEdital } = await import("../src/legis.js");
  const a = ["Art. 1º", "Art. 81", "Art. 82", "Art. 82-A", "Art. 82-B", "Art. 83"].map((referencia) => ({ referencia }));
  assert.deepEqual(selecionarArtigos(a, "1-82-A", { estrito: true }).map((x) => x.referencia), ["Art. 1º", "Art. 81", "Art. 82", "Art. 82-A"]);
  assert.deepEqual(selecionarArtigos(a, "82-A-83", { estrito: true }).map((x) => x.referencia), ["Art. 82-A", "Art. 82-B", "Art. 83"]);
  // Artigos E partes somam; capítulo homônimo de outro título não entra.
  const cf = [["Art. 5º", "II", "I"], ["Art. 18", "III", "I"], ["Art. 92", "IV", "III"]].map(([referencia, t, c]) => ({ referencia, estrutura: [{ nivel: 2, rotulo: "TÍTULO " + t }, { nivel: 3, rotulo: "CAPÍTULO " + c }] }));
  assert.deepEqual(recortarEdital(cf, { artigos: "92", partes: [{ 2: ["II"], 3: ["I"] }] }).map((x) => x.referencia), ["Art. 5º", "Art. 92"]);
}
console.log("leis-76 recorte ok");

// Frases da auditoria independente (27/12): cada uma já saiu com o recorte errado.
{
  const le = (t) => { const r = doTexto(t, {}); return Object.fromEntries(r.citadas.map((l) => [l.nome, (l.resumo || "inteira") + (l.aviso ? " !" : "")])); };
  const casos = [
    ["DIREITO CONSTITUCIONAL: Constituição Federal: arts. 1º a 14; Constituição do Estado de Minas Gerais: arts. 61 a 118.", { CF: "Arts. 1 a 14", "Constituição Estadual": "Arts. 61 a 118" }],
    ["DIREITO PENAL: Código Penal, arts. 1º a 120; Código Penal Militar, arts. 9º a 30.", { CP: "Arts. 1 a 120", "DL 1.001/1969": "Arts. 9 a 30" }],
    ["DIREITO ADMINISTRATIVO: Lei nº 8.429/1992; Decreto nº 1.171/1994 (Código de Ética); Decreto nº 9.830/2019, arts. 1 a 5.", { "Lei 8.429/1992": "inteira", "Decreto 1.171/1994": "inteira", "Decreto 9.830/2019": "Arts. 1 a 5" }],
    ["DIREITO PENAL: 1 Lei nº 8.072/1990. 2 Crimes contra a administração pública (arts. 312 a 359-H).", { "Lei 8.072/1990": "inteira" }],
    ["DIREITO PENAL: 1 Crimes contra a pessoa (arts. 121 a 154-B do CP). 2 Crimes contra o patrimônio (arts. 155 a 183).", { CP: "Arts. 121 a 154-B !" }],
    ["DIREITO DO TRABALHO: CLT, artigos 1 a 12. Férias. Código Civil, arts. 966 a 1.195. Prescrição.", { CLT: "Arts. 1 a 12", CC: "Arts. 966 a 1.195" }],
    ["LEGISLAÇÃO: Lei nº 10.261/1968, artigos 241, 242, 243. Lei nº 8.429/1992.", { "Lei 10.261/1968": "Arts. 241, 242, 243", "Lei 8.429/1992": "inteira" }],
    ["PROCESSO: Lei nº 9.099/1995, exceto artigos 60 a 92.", { "Lei 9.099/1995": "inteira !" }],
    ["DIREITO CONSTITUCIONAL: Constituição Federal: arts. 5º, incisos I a X, 37, 40 e 41; art. 93, IX; arts. 127, caput, a 130.", { CF: "Arts. 5, 37, 40, 41, 93, 127 a 130" }],
    ["DIREITO PROCESSUAL CIVIL: Código de Processo Civil: Livro IV da Parte Geral; Parte Especial, Livro I, Título I.", { CPC: "Parte Geral, Livro IV; Parte Especial, Livro I, Tít. I" }],
    ["DIREITO CIVIL: Código Civil: Parte Geral; Livro I da Parte Especial.", { CC: "Parte Geral; Parte Especial, Livro I" }],
    ["DIREITO: CPC, arts. 1º a 69; CC, arts. 104 a 232.", { CPC: "Arts. 1 a 69", CC: "Arts. 104 a 232" }],
    ["DIREITO: CF, art. 227; ECA, arts. 1º a 85; CP, arts. 1º a 31; LEP, arts. 10 a 60.", { CF: "Arts. 227", "Lei 8.069/1990": "Arts. 1 a 85", CP: "Arts. 1 a 31", "Lei 7.210/1984": "Arts. 10 a 60" }],
    ["DIREITO: CPP, arts. 1º a 62; CPPM, arts. 8º a 15.", { CPP: "Arts. 1 a 62", "DL 1.002/1969": "Arts. 8 a 15" }],
    ["DIREITO: CF, art. 37; CE, arts. 111 a 137; Estatuto dos Servidores, arts. 5 a 9.", { CF: "Arts. 37 !" }],
    ["DIREITO: CP, arts. 312 a 327; Convenção de Mérida, arts. 15 a 25.", { CP: "Arts. 312 a 327 !" }],
    ["DIREITO: Lei nº 9.784/1999 (Processo Administrativo Federal), arts. 1º a 5º; Lei nº 8.112/1990 – Regime Jurídico Único, arts. 116 a 142.", { "Lei 9.784/1999": "Arts. 1 a 5", "Lei 8.112/1990": "Arts. 116 a 142" }],
    ["DIREITO: Constituição Federal: Dos direitos fundamentais, arts. 5º a 17; Da organização do Estado, arts. 18 a 43.", { CF: "Arts. 5 a 17, 18 a 43" }],
    ["DIREITO: CF, arts. 5º (caput e incisos) a 17; CP, arts. 312 a 327 e respectivos parágrafos, 329 a 333; CPC, art. 926 e ss.", { CF: "Arts. 5 a 17", CP: "Arts. 312 a 327, 329 a 333", CPC: "Arts. 926 !" }],
    ["DIREITO: CF, arts. 5º a 17; Súmula Vinculante 11; arts. 37 a 41.", { CF: "Arts. 5 a 17 !" }],
    ["INFORMÁTICA: Sistemas operacionais: CP/M, Windows; cf. artigo 3 da apostila.", {}],
  ];
  for (const [t, quer] of casos) assert.deepEqual(le(t), quer, t);
  const nomesDe = (t, o) => separarEdital(t, o).map((d) => d.nome + ":" + d.topicos.length);
  const civil = "DIREITO CIVIL\n1. PARTE GERAL: pessoas, bens.\n2. DIREITO DAS OBRIGAÇÕES: modalidades.\n3. DIREITO DAS COISAS: posse.\n4. DIREITO DE FAMÍLIA: casamento.";
  assert.deepEqual(nomesDe(civil), ["Direito Civil:4"]); assert.deepEqual(nomesDe(civil, { porItem: true }), ["Direito Civil:4"]);
  assert.deepEqual(nomesDe("CONTABILIDADE\nFatos contábeis; escrituração e livros\nDIREITO ADMINISTRATIVO: Atos administrativos. Licitações."), ["Contabilidade:2", "Direito Administrativo:2"]);
  // O ano da lei não é artigo: nenhum ponto some, qualquer que seja o ano.
  for (let a = 1988; a <= 2026; a++) {
    const pts = separarEdital(`DIREITO CIVIL\n1. Pessoas; 2. Código, Lei nº 10.406/${a}; 3. Contratos; 4. Mandado, Lei nº 12.016/${a}; 10. Ação popular; 11. Locação.`, { porItem: true })[0].topicos;
    assert.equal(pts.length, 6, `${a}: ${pts.join(" | ")}`);
  }
  assert.deepEqual(nomesDe("DIREITO EMPRESARIAL\n1. DIREITO SOCIETÁRIO: sociedades.\n2. DIREITO FALIMENTAR: falência.\n3. DIREITO CAMBIÁRIO: títulos.", { porItem: true }), ["Direito Empresarial:3"]);
  assert.equal(separarEdital("DIREITO\n1. Crimes, art. 1; 2. Posse; 3. Roubo, art. 157.", { porItem: true })[0].topicos.length, 3);
  const { leisNoTexto } = await import("../src/leis-edital.js"), t0 = performance.now();
  leisNoTexto("CF art. 5 " + ", ".repeat(2000) + "x título i " + ", ".repeat(2000));
  assert.ok(performance.now() - t0 < 500, "texto sujo não pode travar");
}
console.log("leis-76 auditoria ok");

// O edital REAL do escrevente, como sai do PDF, separado sem IA (auditoria externa, X1).
{
  const { readFileSync } = await import("node:fs");
  const texto = readFileSync(new URL("./fixtures-edital/tjsp-escrevente.txt", import.meta.url), "utf8");
  for (const porItem of [false, true]) {
    const est = separarEdital(texto, { porItem });
    const r = leisDoEdital({ disciplinas: est.map((d, i) => ({ id: "d" + i, nome: d.nome })), topicos: est.flatMap((d, i) => d.topicos.map((nome) => ({ disciplinaId: "d" + i, nome }))) });
    const grupo = (g) => r.citadas.filter((l) => l.grupo === g).map((l) => l.nome);
    assert.deepEqual(grupo("Legislação Interna"), ["Res. TJSP 850/2021", "Res. TJSP 963/2025", "LC 1.111/2010", "Regimento Interno TJSP", "NSCGJ"]);
    assert.deepEqual(grupo("Direito Administrativo"), ["Lei 10.261/1968", "Lei 8.429/1992"]);
    assert.deepEqual(grupo("Atualidades"), ["Lei 13.146/2015"]);
    assert.equal(r.citadas.length, 14); assert.ok(r.citadas.every((l) => !l.aviso)); assert.equal(r.sugeridas.length, 0);
    for (const n of ["Matemática", "Informática"]) assert.ok(est.some((d) => d.nome === n), n);
    assert.ok(!est.some((d) => d.nome === "Geral"));
  }
}
console.log("leis-76 edital real ok");

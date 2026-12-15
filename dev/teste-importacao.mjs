// Etapa 4 — importar arquivo para a página do Caderno: SHA-256, leitura única, deduplicação e listas do .docx.
// Uso: node dev/teste-importacao.mjs
// O que depende do navegador (sanitize, inserção no cursor, chip, leitor, PDF real) está no E2E
// (dev/e2e/e2e-caderno-4.mjs).
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { DOMParser } from "@xmldom/xmldom";

globalThis.DOMParser = DOMParser; // docx.js lê o XML do Word com DOMParser
const aqui = dirname(fileURLToPath(import.meta.url));
const src = (f) => pathToFileURL(resolve(aqui, "..", "src", f)).href;
const fx = (f) => resolve(aqui, "fixtures-office", f);
const I = await import(src("importar-material.js"));
const D = await import(src("docx.js"));
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };
const buf = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);

// 2) SHA-256 igual ao de referência, calculado FORA do app (node:crypto) e conferido com os valores
//    do manifesto das fixtures.
const REF = {
  "prescricao.pdf": "83ba3e078be0d5ae2d217c5ce993c153bb3f2d4282a6d8b98fea65515ada6c57",
  "escaneado.pdf": "501ffce721ec0b3fdcd7fe91629e99482e57ce3045dba28e5b8df3f9836d2428",
  "aula-sintetica.docx": "fc2789fdd32390c487220a9b558acc8dec54ed93b981fda9d0c76d2b52f62620",
  "aula-numerada.docx": "4e3627f18b0066cd472684a2338150252a49ce2934b5dc2574d4c36f28101304",
};
for (const [f, h] of Object.entries(REF)) {
  const b = readFileSync(fx(f));
  const fora = createHash("sha256").update(b).digest("hex");
  ok(fora === h, `${f}: referência externa confere com o manifesto (${fora})`);
  ok((await I.sha256Hex(buf(b))) === h, `${f}: sha256Hex do app = referência`);
}

// 3) Listas do .docx (M7).
const htmlSint = await D.docxParaHTML(buf(readFileSync(fx("aula-sintetica.docx"))));
const ul = htmlSint.match(/<ul>([\s\S]*?)<\/ul>/);
ok(ul && (ul[1].match(/<li>/g) || []).length === 2, "aula-sintetica: <ul> com 2 <li>: " + htmlSint);
ok(!/<ol>/.test(htmlSint), "aula-sintetica: sem <ol>");
ok(/<table class="rt-tabela">/.test(htmlSint) && /<h1>/.test(htmlSint), "aula-sintetica: tabela e título continuam");
const htmlNum = await D.docxParaHTML(buf(readFileSync(fx("aula-numerada.docx"))));
const ol = htmlNum.match(/<ol>([\s\S]*?)<\/ol>/);
const itens = ol ? [...ol[1].matchAll(/<li>(.*?)<\/li>/g)].map((m) => m[1]) : [];
ok(itens.length === 3 && /^Primeiro/.test(itens[0]) && /^Segundo/.test(itens[1]) && /^Terceiro/.test(itens[2]), "aula-numerada: <ol> com Primeiro, Segundo, Terceiro: " + htmlNum);
ok(!/<ul>/.test(htmlNum), "aula-numerada: sem <ul>");

// Loja falsa, só com o que anexarPdf usa.
function lojaFalsa(docs, binarios = {}) {
  const st = { documentos: docs };
  const log = { criados: [], marcados: [], binLidos: [] };
  return {
    log,
    get: () => st,
    temPdfDoc: (d) => !!(d && (d.temPdf || d.pdfData)),
    binarioDoc: async (id) => { log.binLidos.push(id); return { pdfData: binarios[id] || null }; },
    marcarHashDocumento: (id, h) => { log.marcados.push([id, h]); const d = st.documentos.find((x) => x.id === id); if (d) d.sha256 = h; },
    addDocumento: (o) => { const d = { id: "doc_novo_" + (log.criados.length + 1), ...o, temPdf: !!o.pdfData }; st.documentos.push(d); log.criados.push(d); return d; },
  };
}
// Arquivo falso que conta as leituras.
function arquivoContado(bytes, name) {
  const f = { name, size: bytes.byteLength, leituras: 0, arrayBuffer: async () => { f.leituras++; return buf(bytes); } };
  return f;
}
const pdf = readFileSync(fx("prescricao.pdf"));
const hPdf = REF["prescricao.pdf"];
const dataUrl = "data:application/pdf;base64," + pdf.toString("base64");
const extrair = async () => ({ paginas: [{ n: 1, texto: "a" }, { n: 2, texto: "b" }], numPaginas: 2 });
const SEM_COPIA = { copia: 1, hash: I.TETO_HASH }; // sem FileReader no Node: a cópia é testada no E2E

// 3b) leitura única e teto do hash.
{
  const loja = lojaFalsa([]);
  const f = arquivoContado(pdf, "prescricao.pdf");
  const r = await I.anexarPdf({ file: f, store: loja, tetos: SEM_COPIA, extrair });
  ok(f.leituras === 1, "o arquivo é lido uma vez só: " + f.leituras);
  ok(r.acao === "criou" && r.doc.sha256 === hPdf, "material criado com o sha256 do arquivo");
  ok(r.semCopia && r.doc.pdfNaoGuardado === "grande" && !r.doc.pdfData, "acima do teto da cópia: só o texto, marcado");
}
{
  const loja = lojaFalsa([{ id: "doc_igual", titulo: "Prescrição", sha256: hPdf, temPdf: true }]);
  const f = arquivoContado(pdf, "prescricao.pdf");
  const r = await I.anexarPdf({ file: f, store: loja, tetos: { copia: 1, hash: 100 }, extrair });
  ok(f.leituras === 1, "acima do teto do hash: uma leitura");
  ok(r.semHash && r.acao === "criou" && !r.doc.sha256, "acima do teto do hash: sem deduplicação (cria, sem sha256), mesmo com um igual");
}
// (a) mesmo sha256: vincula, nada criado, nada extraído.
{
  const loja = lojaFalsa([{ id: "doc_a", titulo: "X", sha256: hPdf, temPdf: true }]);
  let extraiu = 0;
  const r = await I.anexarPdf({ file: arquivoContado(pdf, "p.pdf"), store: loja, tetos: SEM_COPIA, extrair: async () => { extraiu++; return extrair(); } });
  ok(r.acao === "vinculou" && r.motivo === "hash" && r.doc.id === "doc_a" && !loja.log.criados.length && !extraiu, "(a) mesmo sha256 → vincula o existente, 0 novo");
}
// (b) sem sha256, binário local igual: vincula e grava o sha256.
{
  const loja = lojaFalsa([{ id: "doc_b", titulo: "Y", temPdf: true, paginas: [{ n: 1 }, { n: 2 }] }], { doc_b: dataUrl });
  const r = await I.anexarPdf({ file: arquivoContado(pdf, "p.pdf"), store: loja, tetos: SEM_COPIA, extrair });
  ok(r.acao === "vinculou" && r.motivo === "hash-antigo" && r.doc.id === "doc_b" && !loja.log.criados.length, "(b) binário local igual → vincula, 0 novo");
  ok(loja.log.marcados.length === 1 && loja.log.marcados[0][1] === hPdf, "(b) o sha256 passa a existir no material antigo");
}
// (b2) sem número de páginas no antigo: não é descartado; vai ao hash e vincula.
{
  const loja = lojaFalsa([{ id: "doc_b2", titulo: "Z", temPdf: true }], { doc_b2: dataUrl });
  const r = await I.anexarPdf({ file: arquivoContado(pdf, "p.pdf"), store: loja, tetos: SEM_COPIA, extrair });
  ok(r.acao === "vinculou" && r.doc.id === "doc_b2" && r.busca.calculados.includes("doc_b2") && !r.busca.descartados.length, "(b2) sem número de páginas → não descartado, vincula");
}
// (b3) número de páginas conhecido e diferente: descartado sem calcular o hash.
{
  const loja = lojaFalsa([{ id: "doc_b3", titulo: "W", temPdf: true, conteudo: { n: 7 } }], { doc_b3: dataUrl });
  const r = await I.anexarPdf({ file: arquivoContado(pdf, "p.pdf"), store: loja, tetos: SEM_COPIA, extrair });
  ok(r.acao === "criou" && r.busca.descartados.includes("doc_b3") && !loja.log.binLidos.includes("doc_b3"), "(b3) páginas diferentes → descartado sem ler o binário");
}
// (c) sem sha256 e sem binário, mesmo título: só sugestão; recusada → cria; aceita → vincula; nunca automático.
{
  const docs = () => [{ id: "doc_c", titulo: "Prescrição", conteudo: { n: 2, pendente: true } }];
  const lojaR = lojaFalsa(docs());
  let perguntou = 0;
  const r1 = await I.anexarPdf({ file: arquivoContado(pdf, "Prescricao.pdf"), store: lojaR, tetos: SEM_COPIA, extrair, confirmarSugestao: async (d) => { perguntou++; return false; } });
  ok(perguntou === 1 && r1.acao === "criou" && lojaR.log.criados.length === 1 && !lojaR.log.marcados.length, "(c) sugestão recusada → material novo, nenhum vínculo automático");
  const lojaA = lojaFalsa(docs());
  const r2 = await I.anexarPdf({ file: arquivoContado(pdf, "Prescricao.pdf"), store: lojaA, tetos: SEM_COPIA, extrair, confirmarSugestao: async () => true });
  ok(r2.acao === "vinculou" && r2.motivo === "sugestao" && !lojaA.log.criados.length && !lojaA.log.marcados.length, "(c) sugestão aceita → vincula, sem gravar sha256");
  const lojaS = lojaFalsa(docs());
  const r3 = await I.anexarPdf({ file: arquivoContado(pdf, "Prescricao.pdf"), store: lojaS, tetos: SEM_COPIA, extrair });
  ok(r3.acao === "criou", "(c) sem quem confirme → cria (nunca vincula sozinho)");
}
// (c2) marcado com temPdf (veio do sync) mas SEM o binário neste aparelho, mesmo título:
// conta como "sem binário" → sugestão; recusada → material novo, nenhum vínculo automático.
{
  const docs = () => [{ id: "doc_c2", titulo: "Prescrição", temPdf: true, conteudo: { n: 2 } }];
  const lojaR = lojaFalsa(docs()); // sem binário guardado: binarioDoc devolve pdfData null
  let perguntou = 0;
  const r1 = await I.anexarPdf({ file: arquivoContado(pdf, "Prescricao.pdf"), store: lojaR, tetos: SEM_COPIA, extrair, confirmarSugestao: async () => { perguntou++; return false; } });
  ok(perguntou === 1 && r1.busca.tipo === "sugestao" && r1.acao === "criou" && lojaR.log.criados.length === 1 && !lojaR.log.marcados.length, "(c2) temPdf sem binário local → sugestão; recusada → material novo, nenhum vínculo automático");
  ok(lojaR.log.binLidos.includes("doc_c2") && (r1.busca.semBinarioLocal || []).includes("doc_c2"), "(c2) a falta do binário é constatada pela leitura, não pela marca temPdf");
  const lojaA = lojaFalsa(docs());
  const r2 = await I.anexarPdf({ file: arquivoContado(pdf, "Prescricao.pdf"), store: lojaA, tetos: SEM_COPIA, extrair, confirmarSugestao: async () => true });
  ok(r2.acao === "vinculou" && r2.motivo === "sugestao" && !lojaA.log.marcados.length, "(c2) sugestão aceita → vincula, sem gravar sha256");
}
// (c3) binário local presente e DIFERENTE, mesmo título: não é sugestão (o arquivo foi comparado e não é o mesmo).
{
  const outro = "data:application/pdf;base64," + Buffer.from("%PDF-1.4 outro arquivo").toString("base64");
  const loja = lojaFalsa([{ id: "doc_c3", titulo: "Prescrição", temPdf: true, conteudo: { n: 2 } }], { doc_c3: outro });
  let perguntou = 0;
  const r = await I.anexarPdf({ file: arquivoContado(pdf, "Prescricao.pdf"), store: loja, tetos: SEM_COPIA, extrair, confirmarSugestao: async () => { perguntou++; return true; } });
  ok(!perguntou && r.acao === "criou" && r.busca.tipo === "nenhum", "(c3) binário local diferente → sem sugestão, cria");
}
// Títulos parecidos e número de páginas.
ok(I.tituloParecido("Aula 03 - Prescrição.pdf", "aula 03 prescricao"), "título: acento, caixa e extensão não importam");
ok(!I.tituloParecido("Aula 03 - Prescrição", "Aula 04 - Decadência"), "título: aulas diferentes não casam");
ok(I.nPaginasDoc({ paginas: [{}, {}] }) === 2 && I.nPaginasDoc({ conteudo: { n: 5 } }) === 5 && I.nPaginasDoc({}) === null, "nPaginasDoc: páginas, ficha ou desconhecido");

if (erros.length) { console.error("FALHAS:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("teste-importacao: ok");

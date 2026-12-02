// Teste do «Organizar sem IA» (src/fontes-multi.js). Uso: node dev/teste-organizar-sem-ia.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const M = await import(pathToFileURL(resolve(aqui, "..", "src/fontes-multi.js")).href);
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };

const st = {
  topicos: [{ id: "t1", nome: "Prescrição", disciplinaId: "d1" }], disciplinas: [{ id: "d1", nome: "Civil" }],
  documentos: [
    { id: "pdf", titulo: "Apostila PDF", paginas: [{ n: 7, texto: "Primeira página: prescrição extingue a pretensão." }, { n: 8, texto: "Segunda página: decadência extingue o direito." }] },
    { id: "txt", titulo: "Notas soltas", texto: Array.from({ length: 6 }, (_, i) => `Parágrafo ${i + 1}. ` + "palavra ".repeat(300)).join("\n\n") },
    { id: "vazio", titulo: "Escaneado", texto: "" },
  ],
  resumos: [{ id: "r1", titulo: "Minha página", conteudoHTML: "<p>Anotação <b>importante</b> sobre prazos e contagem de prescrição em dias.</p>", origem: null },
    { id: "r2", titulo: "Resumo da IA", conteudoHTML: "<p>Texto gerado pela IA, com bastante conteúdo para virar fonte.</p>", origem: { tipo: "ia-sintese" } }],
  flashcards: [{ id: "f1", topicoId: "t1", frente: "Prazo geral?", verso: "10 anos" }, { id: "f2", topicoId: "t1", frente: "Interrompe?", verso: "Uma vez só" }],
  errosManuais: [], tentativas: [], questoes: [], gravacoes: [], indicacoes: [],
};
const store = { get: () => st, cadernoErros: () => [{ manual: true, topicoId: "t1", descricao: "Confundi prescrição com decadência", correto: "Prescrição atinge a pretensão" }] };

// catálogo: página × resumo gerado; flashcards e erros por tópico
const cat = M.listarFontes(store);
ok(cat.find((f) => f.id === "res:r1").tipo === "pagina" && cat.find((f) => f.id === "res:r2").tipo === "resumo", "página escrita × resumo gerado");
ok(cat.some((f) => f.id === "fc:t1" && f.tipo === "flashcard" && /2 cartões/.test(f.sub)), "flashcards do tópico viram fonte");
ok(cat.some((f) => f.id === "err:t1" && f.tipo === "erro"), "caderno de erros do tópico vira fonte");

const ids = ["doc:pdf", "doc:txt", "res:r1", "fc:t1", "err:t1"];
const r = await M.organizarSemIA(store, ids);
const html = r.paginas.join("");
ok(r.paginas.length === 1, "cabe numa página");
ok(r.relatorio.fontesComTexto === 5 && r.relatorio.fontesMarcadas === 5, "todas as fontes marcadas entraram");
ok(/<i>Apostila PDF, p\. 7<\/i>/.test(html) && /<i>Apostila PDF, p\. 8<\/i>/.test(html), "material paginado: p. N real");
ok(!/Notas soltas, p\./.test(html) && /Notas soltas · trecho 1 de \d+/.test(html), "sem paginação: «trecho N de M», sem número de página inventado");
ok(html.indexOf("Primeira página") < html.indexOf("Segunda página") && html.indexOf("Apostila PDF") < html.indexOf("Notas soltas"), "ordem das fontes e dos trechos preservada");
for (let i = 1; i <= 6; i++) ok(html.includes(`Parágrafo ${i}.`), `parágrafo ${i} do material sem paginação incluído (nada amostrado)`);
ok(html.includes("Prazo geral?") && html.includes("10 anos") && html.includes("Uma vez só"), "flashcards inteiros (frente e verso)");
ok(html.includes("Confundi prescrição") && html.includes("Resposta certa: Prescrição atinge"), "erro com a resposta certa");
const relTxt = (r) => r.relatorios.map((x) => x.linhas.join(" ")).join(" ");
ok(/todos os \d+ trechos/.test(relTxt(r)) && /Nada foi resumido ou reescrito/.test(relTxt(r)), "o relatório (fora do texto) diz a cobertura e que não reescreveu");
ok(!/Como esta página foi montada|Cobertura:/.test(html), "v0.24j: o relatório NÃO está no texto da página (não sai na impressão)");
ok(!/fiel|completo/i.test(html), "não se diz «fiel» nem «completo»");

// fonte sem texto: entra no relatório como «ficou de fora», com o motivo
const r2 = await M.organizarSemIA(store, ["doc:pdf", "doc:vazio"]);
ok(r2.relatorio.vazias.includes("Escaneado") && /Sem texto disponível \(ficaram de fora\): Escaneado/.test(r2.relatorios[0].linhas.join(" ")), "fonte vazia é declarada");

// limite técnico: divide em partes sem cortar trecho, e cada parte diz o que é
const r3 = await M.organizarSemIA(store, ids, { maxPagina: 2500 });
ok(r3.paginas.length > 1, `divide em partes (${r3.paginas.length})`);
ok(r3.relatorios.every((x, k) => x.linhas.join(" ").includes(`Esta é a parte ${k + 1} de ${r3.paginas.length}`)), "cada parte se identifica (no relatório)");
const juntas = r3.paginas.join("");
for (let i = 1; i <= 6; i++) ok(juntas.includes(`Parágrafo ${i}.`), `parte ${i}: nada se perde ao dividir`);
ok(/\(continuação\)/.test(juntas), "fonte que atravessa partes tem cabeçalho de continuação");

// nada marcado / nada com texto
let erro1 = ""; try { await M.organizarSemIA(store, []); } catch (e) { erro1 = e.message; }
ok(/Marque ao menos uma fonte/.test(erro1), "sem fonte marcada: erro claro");
let erro2 = ""; try { await M.organizarSemIA(store, ["doc:vazio"]); } catch (e) { erro2 = e.message; }
ok(/não têm texto/.test(erro2), "só fonte vazia: erro claro");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("organizar sem IA: todos os casos ok.");

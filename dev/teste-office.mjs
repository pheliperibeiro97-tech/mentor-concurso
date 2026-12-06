// Planilha/CSV/apresentação como fontes (v0.24l): partes puras (CSV e trechos por linha).
// A leitura de .xlsx/.pptx usa DOMParser e é testada no navegador (arquivos reais de teste).
// Uso: node dev/teste-office.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const { parseCSV, ehFormatoOffice, formatoAntigo } = await import(pathToFileURL(resolve(aqui, "..", "src/office.js")).href);
const { fatiarSecoes } = await import(pathToFileURL(resolve(aqui, "..", "src/fontes-multi.js")).href);
const erros = []; const ok = (c, m) => { if (!c) erros.push(m); };

// CSV: aspas, aspas dobradas, quebra de linha dentro de aspas, número da linha do registro
const { linhas, aspasAbertas } = parseCSV('a;b\r\n"x;1";"diz ""oi"""\r\n"várias\r\nlinhas";3\r\nfim;4\r\n', ";");
ok(linhas.length === 4, `4 registros (veio ${linhas.length})`);
ok(linhas[1].cels[0] === "x;1" && linhas[1].cels[1] === 'diz "oi"', "separador dentro de aspas e aspas dobradas");
ok(linhas[2].cels[0] === "várias linhas" && linhas[2].n === 3, "quebra dentro de aspas não vira registro novo");
ok(linhas[3].n === 5, `o registro seguinte guarda a linha real do arquivo (veio ${linhas[3].n})`);
ok(!aspasAbertas, "sem aspas abertas");
ok(parseCSV('a,"aberta\n', ",").aspasAbertas, "aspas sem fechamento são detectadas");

// Trechos: juntam linhas inteiras e dizem o intervalo; seção de slide grande vira partes
const itens = Array.from({ length: 60 }, (_, i) => ({ ref: i + 2, texto: `Linha ${i + 2} · Coluna: ${"x".repeat(80)}` }));
const tr = fatiarSecoes([{ rotulo: "a.xlsx · aba «P»", itens, unidade: "linhas" }]);
ok(tr.length > 1 && tr.every((t) => t.local), "vários trechos, marcados como localização pronta");
ok(/^a\.xlsx · aba «P» · linhas 2 a \d+$/.test(tr[0].rotulo) && /linhas \d+ a 61$/.test(tr[tr.length - 1].rotulo), `intervalos de linhas (${tr[0].rotulo} … ${tr[tr.length - 1].rotulo})`);
ok(tr.every((t) => t.texto.split("\n").every((l) => /^Linha \d+ · Coluna: x{80}$/.test(l))), "nenhuma linha cortada ao meio");
const um = fatiarSecoes([{ rotulo: "b.pptx · slide 3", itens: [{ ref: 3, texto: "Título: X" }], unidade: "slide" }]);
ok(um.length === 1 && um[0].rotulo === "b.pptx · slide 3", "slide pequeno: um trecho, rótulo do slide");

// PDF: um trecho por página, com o número e a marca da IA; página longa vira partes da MESMA página
const pg = fatiarSecoes([{ rotulo: "x.pdf", unidade: "paginas", itens: [{ ref: 3, texto: "curta" }, { ref: 4, texto: "lida pela ia", ia: true }, { ref: 9, texto: ("Frase longa de teste. ").repeat(300) }] }]);
ok(pg[0].rotulo === "x.pdf, p. 3" && pg[1].rotulo === "x.pdf, p. 4 (lida pela IA)", `páginas separadas e marcadas (veio ${pg.slice(0, 2).map((t) => t.rotulo).join(" | ")})`);
ok(pg.length > 3 && pg.slice(2).every((t) => /^x\.pdf, p\. 9 \(parte \d+\)$/.test(t.rotulo)), `página longa em partes da p. 9 (veio ${pg.slice(2).map((t) => t.rotulo).join(" | ")})`);

ok(ehFormatoOffice({ name: "A.XLSX" }) && ehFormatoOffice({ name: "b.csv" }) && ehFormatoOffice({ name: "c.pptx" }) && !ehFormatoOffice({ name: "d.docx" }), "formatos reconhecidos pela extensão");
ok(formatoAntigo({ name: "x.xls" }) === ".xlsx" && formatoAntigo({ name: "y.ppt" }) === ".pptx" && formatoAntigo({ name: "z.xlsx" }) === null, "formatos antigos pedem a conversão");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("teste-office: ok");

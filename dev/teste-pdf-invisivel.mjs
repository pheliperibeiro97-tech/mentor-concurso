// Texto invisível em PDF (v0.36.2, src/pdf-invisivel.js): sai da camada de texto e da extração o que
// foi desenhado com transparência total; fica a camada de OCR, o texto branco, o semitransparente e o
// form que volta a ser opaco por dentro. PDF sintético: dev/fixtures-office/texto-invisivel.pdf
// (gerado por gerar-invisivel.py). Se a apostila real existir na máquina (fora do repositório, tem
// marca-d'água com dados do usuário), confere também nela.
// Uso: node dev/teste-pdf-invisivel.mjs   (PDF_INVISIVEL_REAL=<caminho> para apontar outra cópia)
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
import { readFileSync, existsSync } from "node:fs";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
const aqui = dirname(fileURLToPath(import.meta.url));
const M = await import(pathToFileURL(resolve(aqui, "..", "src/pdf-invisivel.js")).href);
const erros = []; const ok = (c, m) => { if (!c) erros.push(m); };

const abrir = async (arq) => pdfjs.getDocument({ data: new Uint8Array(readFileSync(arq)), verbosity: 0 }).promise;
async function pagina(doc, n) {
  const page = await doc.getPage(n);
  const tc = await page.getTextContent();
  const ops = await page.getOperatorList();
  const fica = M.semInvisiveis(tc.items, ops, pdfjs.OPS);
  return { tc, ops, fica, todos: tc.items.map((i) => i.str).join(" "), visivel: fica.map((i) => i.str).join(" ") };
}

// 1. PDF sintético
const sint = await abrir(resolve(aqui, "fixtures-office", "texto-invisivel.pdf"));
const p1 = await pagina(sint, 1);
ok(/LOREMDIRETO/.test(p1.todos) && /LOREMGRUPO/.test(p1.todos), "o pdf.js entrega o texto invisível (premissa do teste)");
ok(!/LOREMDIRETO/.test(p1.visivel), "texto com ca 0 direto sai");
ok(!/LOREMGRUPO/.test(p1.visivel), "texto em grupo de transparência chamado com ca 0 sai");
for (const fica of ["Texto visivel de teoria sobre prescrição.", "Camada de OCR em modo tres fica.", "Titulo branco fica.", "Texto meio transparente fica.", "FORMSEMGRUPO aparece porque volta a ca um.", "Ultima linha visivel da pagina um."])
  ok(p1.visivel.includes(fica), `fica: ${fica}`);
const p2 = await pagina(sint, 2);
ok(p2.fica === p2.tc.items, "página sem nada invisível devolve a MESMA lista (sem custo, sem mudança)");
await sint.destroy();

// 2. Unidades: marcação sem desenho, alinhamento que não casa, âncora com glifo trocado
const OPS = pdfjs.OPS;
const glifos = (s) => [...s].map((c) => ({ unicode: c }));
const opsDe = (partes) => {
  const fnArray = [], argsArray = [];
  for (const [tipo, x] of partes) {
    if (tipo === "gs") { fnArray.push(OPS.setGState); argsArray.push([[["ca", x]]]); }
    else if (tipo === "q") { fnArray.push(OPS.save); argsArray.push(null); }
    else if (tipo === "Q") { fnArray.push(OPS.restore); argsArray.push(null); }
    else { fnArray.push(OPS.showText); argsArray.push([glifos(x)]); }
  }
  return { fnArray, argsArray };
};
const itens = (...s) => s.map((str) => ({ str }));
const d1 = M.caracteresDesenhados(opsDe([["t", "visivel um"], ["q"], ["gs", 0], ["t", "escondido"], ["Q"], ["t", "visivel dois"]]), OPS);
ok(d1.invisiveis === "escondido".length, "conta só os caracteres invisíveis");
ok(JSON.stringify(M.marcarInvisiveis(itens("visivel um", "escondido", "visivel dois"), d1)) === "[false,true,false]", "Q devolve a opacidade");
ok(JSON.stringify(M.marcarInvisiveis(itens("nada a ver", "visivel dois"), d1)) === "[false,false]", "item que não casa fica");
const d2 = M.caracteresDesenhados(opsDe([["gs", 0], ["t", "officaborro quae nienihi llatatium dolorepratum"], ["gs", 1], ["t", "teoria"]]), OPS);
ok(JSON.stringify(M.marcarInvisiveis(itens("ogcaborro quae nienihi llatatium dolorepratum", "teoria"), d2)) === "[true,false]", "âncora acha o item com a ligadura traduzida de outro jeito");
ok(M.semInvisiveis(itens("a"), { fnArray: [], argsArray: [] }, OPS).length === 1, "lista de operadores vazia: nada sai");
// Página-imagem com OCR feito por transparência (sem o modo 3): o texto escondido é o único da página e fica.
const soInvisivel = itens("texto do OCR da página escaneada");
ok(M.semInvisiveis(soInvisivel, opsDe([["gs", 0], ["t", "texto do OCR da página escaneada"]]), OPS) === soInvisivel, "página sem nada visível mantém o texto (OCR transparente)");
ok(M.semInvisiveis(itens("visivel", "escondido"), opsDe([["t", "visivel"], ["gs", 0], ["t", "escondido"]]), OPS).length === 1, "com texto visível na página, o escondido sai");

// 3. A apostila real (opcional)
const REAL = [process.env.PDF_INVISIVEL_REAL, resolve(aqui, "..", "..", "RECONSTRUCAO", "69_PDF_TEXTO_FANTASMA", "pdf", "myra.pdf"), "C:/Users/User/Downloads/PROCESSO CIVIL MYRA EDITORA.pdf"].find((x) => x && existsSync(x));
if (REAL) {
  const doc = await abrir(REAL);
  let antes = 0, depois = 0, lorem = 0;
  for (let n = 1; n <= doc.numPages; n++) {
    const p = await pagina(doc, n);
    antes += p.todos.length; depois += p.visivel.length;
    if (/nonsequam|dolupta|volupta/i.test(p.visivel)) lorem++;
    if (n === 3) ok(/Há IMPEDIMENTO do juiz/.test(p.visivel.replace(/\s+/g, " ")) && /Mandatário/.test(p.visivel), "real: a teoria da página 3 fica");
  }
  ok(lorem === 0, `real: nenhuma página com o texto falso (${lorem})`);
  ok(depois < antes * 0.2 && depois > 40000, `real: sobra só o texto de verdade (${antes} → ${depois})`);
  await doc.destroy();
  console.log("apostila real conferida");
} else console.log("apostila real ausente: só o PDF sintético");

if (erros.length) { console.log("FALHAS:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("teste-pdf-invisivel: tudo OK");

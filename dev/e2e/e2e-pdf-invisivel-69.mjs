// v0.36.2: PDF com TEXTO INVISÍVEL («lorem ipsum» desenhado com transparência total em toda página).
// node e2e-pdf-invisivel-69.mjs <saida>
// 1. Leitor (vista PDF): a camada de texto não tem o texto escondido; arrastar sobre a margem vazia não
//    seleciona nada; o material antigo (importado com o texto escondido) é corrigido e avisa.
// 2. Questões do material, pela tela: o material antigo é corrigido antes de gerar; a IA (simulada)
//    recebe teoria, sem o texto escondido e sem as questões de prova da apostila.
// Usa a apostila real se existir na máquina (fora do repositório: tem marca-d'água com dados do
// usuário) e, sem ela, o PDF sintético dev/fixtures-office/texto-invisivel.pdf (só a parte 1).
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { fileURLToPath } from "node:url";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const aqui = path.dirname(fileURLToPath(import.meta.url));
const REAL = [process.env.PDF_INVISIVEL_REAL, path.resolve(aqui, "..", "..", "..", "RECONSTRUCAO", "69_PDF_TEXTO_FANTASMA", "pdf", "myra.pdf"), "C:/Users/User/Downloads/PROCESSO CIVIL MYRA EDITORA.pdf"].find((x) => x && fs.existsSync(x));
const ARQ = REAL || path.join(aqui, "..", "fixtures-office", "texto-invisivel.pdf");
const real = !!REAL;
console.log("PDF:", real ? "apostila real" : "sintético");
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const LOREM = real ? /nonsequam|dolupta|voluptat|explabo/i : /LOREMDIRETO|LOREMGRUPO/;
const PAG = real ? 3 : 1;

// O texto COMO ERA guardado antes da correção: o getTextContent cru, com o escondido junto.
const BYTES = fs.readFileSync(ARQ);
const docPdf = await pdfjs.getDocument({ data: new Uint8Array(BYTES), verbosity: 0 }).promise;
const paginasVelhas = [];
for (let n = 1; n <= docPdf.numPages; n++) {
  const tc = await (await docPdf.getPage(n)).getTextContent();
  paginasVelhas.push({ n, texto: tc.items.map((i) => i.str + (i.hasEOL ? "\n" : "")).join("").trim(), vazia: false, temImagem: false, ocr: false });
}
await docPdf.destroy();
ok("premissa: o texto antigo tem o escondido", LOREM.test(paginasVelhas.map((p) => p.texto).join("\n")));

const ctx = await abrirPerfil("inv-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 768 } });
const pedidos = [];
await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (!u.startsWith("https://generativelanguage.googleapis.com/")) return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  const corpo = JSON.parse(r.request().postData() || "{}");
  const user = (corpo.contents || []).flatMap((c) => (c.parts || []).map((x) => x.text || "")).join("\n");
  const conteudo = (user.match(/CONTEÚDO:\n"""\n([\s\S]*?)\n"""/) || ["", user])[1];
  pedidos.push({ user, conteudo });
  const n = Number((user.match(/(?:Gere|Crie) (\d+)/) || [0, 3])[1]);
  // A IA simulada cobra frases do próprio conteúdo recebido.
  const frases = (conteudo.match(/[^.\n]{60,220}\./g) || []).slice(0, n);
  const o = { questoes: frases.map((f, i) => ({ trecho: f.trim(), enunciado: `Segundo o material, é correto afirmar (${i + 1})?`, alternativas: [{ texto: f.trim().slice(0, 120), certa: true }, ...["um", "dois", "três"].map((x) => ({ texto: `Distrator ${x} sem base no texto ${i}`, certa: false }))], justificativa: "Conforme o trecho." })) };
  return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10 } }) });
});
const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
const b64 = BYTES.toString("base64");
const ids = await p.evaluate(async ([b64, pags]) => {
  localStorage.removeItem("mentor_pdf_invisivel_v1");
  const st = window.app.store; const s = st.get();
  st.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "", iaModelo: "" });
  const d = s.disciplinas.find((x) => x.nome === "Direito Processual Civil");
  const t = s.topicos.find((x) => x.disciplinaId === d.id);
  const novo = (titulo) => st.addDocumento({ titulo, texto: pags.map((x) => x.texto).join("\n\n"), topicoId: t.id, topicoIds: [t.id], disciplinaId: d.id, origem: "importado", pdfData: "data:application/pdf;base64," + b64, paginas: pags.map((x) => ({ ...x })) }).id;
  // Reparo seguro: material cujo texto foi trocado por um colado (o PDF velho continua guardado) e
  // página com descrição de figura feita pela IA.
  const colado = st.addDocumento({ titulo: "Apostila atualizada com texto colado", texto: "Texto colado pelo aluno sobre impedimento do juiz.", topicoId: t.id, topicoIds: [t.id], disciplinaId: d.id, origem: "importado", pdfData: "data:application/pdf;base64," + b64, paginas: [{ n: 1, texto: "Texto colado pelo aluno sobre impedimento do juiz.", vazia: false, temImagem: false, ocr: false }] }).id;
  const figura = st.addDocumento({ titulo: "Apostila com figura descrita", texto: "", topicoId: t.id, topicoIds: [t.id], disciplinaId: d.id, origem: "importado", pdfData: "data:application/pdf;base64," + b64, paginas: pags.map((x, k) => ({ ...x, texto: k === 0 ? x.texto + "\n\n[Figura descrita pela IA] DESCRICAO-DE-TESTE" : x.texto })) }).id;
  return { leitor: novo("Apostila com texto escondido (leitor)"), gerar: novo("Apostila com texto escondido (gerar)"), colado, figura };
}, [b64, paginasVelhas]);

// ---------- 1. Leitor ----------
await p.evaluate(async ([id, pag]) => { const m = await import("/src/leitor.js"); m.abrirLeitor(window.app, id, pag); }, [ids.leitor, PAG]);
await p.waitForSelector(".leitor"); await p.waitForTimeout(500);
await p.click('.leitor-modo [data-modo="pdf"]');
await p.waitForSelector(".leitor-pdf-pag .textLayer span", { timeout: 20000 }); await p.waitForTimeout(800);
const camada = await p.evaluate(() => [...document.querySelectorAll(".leitor-pdf-pag .textLayer span")].map((s) => s.textContent).join(" "));
ok("leitor: a camada de texto não tem o texto escondido", !LOREM.test(camada), camada.slice(0, 80));
ok("leitor: a camada tem o texto de verdade", real ? /IMPEDIMENTO/.test(camada) && /Mandatário/.test(camada) : /Texto visivel de teoria/.test(camada) && /Camada de OCR/.test(camada));
// Arrastar sobre a margem esquerda (onde o texto escondido ficava) não seleciona nada.
const caixaPag = await p.evaluate(() => { const r = document.querySelector(".leitor-pdf-pag").getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
const yMeio = caixaPag.y + Math.min(caixaPag.h * 0.55, 420);
await p.mouse.move(caixaPag.x + 4, yMeio); await p.mouse.down(); await p.mouse.move(caixaPag.x + 30, yMeio + 120, { steps: 10 }); await p.mouse.up(); await p.waitForTimeout(400);
const selMargem = await p.evaluate(() => String(window.getSelection()));
ok("leitor: arrastar na margem vazia não pega texto escondido", !LOREM.test(selMargem), JSON.stringify(selMargem.slice(0, 60)));
await p.screenshot({ path: path.join(OUT, "69-leitor-margem-depois.png") });
// Seleção de verdade continua funcionando.
const alvo = await p.evaluate(() => { const c = document.querySelector(".leitor-pdf").getBoundingClientRect(); const s = [...document.querySelectorAll(".leitor-pdf-pag .textLayer span")].find((x) => { const r = x.getBoundingClientRect(); return x.textContent.trim().length > 25 && r.top > c.top + 150 && r.bottom < c.bottom - 10 && r.left > c.left + 10; }); const r = s.getBoundingClientRect(); return { x: r.left + 4, y: r.top + r.height / 2, x2: r.left + Math.min(r.width * 0.6, 200) }; });
await p.mouse.move(alvo.x, alvo.y); await p.mouse.down(); await p.mouse.move(alvo.x2, alvo.y, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(500);
const selReal = await p.evaluate(() => String(window.getSelection()));
ok("leitor: selecionar texto de verdade funciona", selReal.trim().length > 5 && !LOREM.test(selReal), JSON.stringify(selReal.slice(0, 50)));
await p.screenshot({ path: path.join(OUT, "69-leitor-selecao-depois.png") });
// O material antigo é corrigido sozinho, com aviso.
await p.waitForFunction(() => [...document.querySelectorAll(".toast")].some((t) => /texto escondido/.test(t.textContent)), null, { timeout: 30000 }).catch(() => {});
const aviso = await p.evaluate(() => [...document.querySelectorAll(".toast")].map((t) => t.textContent).join(" | "));
ok("leitor: avisa que o texto do material foi corrigido", /texto escondido/.test(aviso), aviso.slice(0, 120));
const docLeitor = await p.evaluate((id) => { const d = window.app.store.get().documentos.find((x) => x.id === id); return { texto: d.texto, n: d.paginas.length }; }, ids.leitor);
ok("leitor: o texto guardado ficou sem o escondido", !LOREM.test(docLeitor.texto) && docLeitor.n === paginasVelhas.length, `${docLeitor.texto.length} caracteres`);
await p.keyboard.press("Escape"); await p.waitForTimeout(500);
await p.evaluate(() => document.querySelectorAll(".leitor-ov").forEach((x) => x.remove()));

// ---------- 2. Questões do material, pela tela ----------
if (real) {
  await p.evaluate(async (id) => { const m = await import("/src/screens/seletor-escopo.js"); m.abrirSeletorEscopo(window.app, { tipo: "questoes", titulo: "Questões do material", docId: id }); }, ids.gerar);
  await p.waitForSelector('[data-se="gerar"]'); await p.waitForTimeout(600);
  await p.screenshot({ path: path.join(OUT, "69-questoes-modal-depois.png") });
  await p.click('[data-se="gerar"]');
  // O aviso de sempre quando a fonte tinha questões de prova: segue com o restante.
  const seguir = p.getByRole("button", { name: /Gerar com o restante/ });
  await seguir.waitFor({ timeout: 60000 }).then(async () => { await p.screenshot({ path: path.join(OUT, "69-questoes-aviso-retirei.png") }); await seguir.click(); }).catch(() => {});
  await p.waitForFunction(() => document.querySelector(".nota-recusa") || document.querySelector(".fc-decisao") || /criad|gerad/i.test([...document.querySelectorAll(".toast")].map((t) => t.textContent).join(" ")) || !document.querySelector('[data-se="gerar"]'), null, { timeout: 90000 }).catch(() => {});
  await p.waitForTimeout(1500);
  const recusa = await p.evaluate(() => (document.querySelector(".nota-recusa") || {}).textContent || "");
  await p.screenshot({ path: path.join(OUT, "69-questoes-depois-gerar.png") });
  ok("gerar: não recusa por falta de teoria", !/não sobrou teoria/.test(recusa), recusa.slice(0, 120));
  ok("gerar: pediu à IA", pedidos.length >= 1, `${pedidos.length} pedido(s)`);
  const enviado = pedidos.map((x) => x.conteudo).join("\n");
  ok("gerar: a IA não recebeu o texto escondido", !LOREM.test(enviado));
  // A marca-d'água da apostila («Licensed to <nome> - <e-mail>») sai como na importação normal.
  ok("gerar: a IA não recebeu e-mail nem marca-d'água", !/@[\w-]+\.[a-z]{2,}|Licensed to/i.test(enviado));
  ok("gerar: a IA recebeu teoria da apostila", /impedimento|suspeição/i.test(enviado), `${enviado.length} caracteres`);
  // As questões de prova da apostila (enunciado, alternativas, gabarito) não vão.
  ok("gerar: as questões de prova da apostila não vão", !/Mariana estava voltando|Manuel propôs ação|Incumbe ao escrivão\s*\n?\s*A\)|Gabarito\s*["“]?[A-E]["”]?/i.test(enviado));
  const docG = await p.evaluate((id) => window.app.store.get().documentos.find((x) => x.id === id).texto, ids.gerar);
  ok("gerar: o material antigo foi corrigido antes de gerar", !LOREM.test(docG));
  // Uma decisão de gravação pode ter aparecido: fecha.
  const dec = p.locator('.fc-decisao [data-v="criar"]'); if (await dec.count()) { await dec.click(); await p.waitForTimeout(400); }
}

// ---------- 3. Busca do visualizador próprio (tablet/celular, sem leitor de PDF nativo) ----------
for (let k = 0; k < 4 && await p.locator(".modal-overlay").count(); k++) { await p.keyboard.press("Escape"); await p.waitForTimeout(400); }
await p.evaluate(() => Object.defineProperty(navigator, "pdfViewerEnabled", { value: false, configurable: true }));
await p.evaluate(() => { try { Object.defineProperty(navigator, "mimeTypes", { value: {}, configurable: true }); } catch (_) {} });
await p.evaluate(async () => { const m = await import("/src/pdfviewer.js"); const d = window.app.store.get().documentos.find((x) => /\(leitor\)/.test(x.titulo)); const { pdfData } = await window.app.store.binarioDoc(d.id); m.abrirVisualizadorPdf(pdfData, "Busca"); });
await p.waitForSelector('.pdf-overlay [data-p="buscar"]', { timeout: 15000 }); await p.waitForTimeout(1500);
await p.click('.pdf-overlay [data-p="buscar"]'); await p.waitForSelector("#pdf-q", { state: "visible" });
const buscarNoPdf = async (termo) => {
  await p.fill("#pdf-q", termo); await p.press("#pdf-q", "Enter");
  await p.waitForFunction(() => /nada encontrado|ocorrência|de \d+$/.test(document.querySelector("#pdf-status").textContent) && !/procurando/.test(document.querySelector("#pdf-status").textContent), null, { timeout: 60000 }).catch(() => {});
  return p.evaluate(() => document.querySelector("#pdf-status").textContent);
};
const escondida = real ? "voluptat" : "LOREMGRUPO";
const visivel = real ? "impedimento" : "Texto visivel";
const stEsc = await buscarNoPdf(escondida);
ok("busca do visualizador: não acha o texto escondido", /nada encontrado/.test(stEsc), stEsc);
const stVis = await buscarNoPdf(visivel);
ok("busca do visualizador: acha o texto de verdade", /ocorrência|de \d+/.test(stVis), stVis);
await p.screenshot({ path: path.join(OUT, "69-busca-visualizador.png") });
await p.keyboard.press("Escape"); await p.waitForTimeout(300);
await p.evaluate(() => document.querySelectorAll(".pdf-overlay").forEach((x) => x.remove()));

// ---------- 3. Reparo seguro ----------
const seg = await p.evaluate(async ({ colado, figura }) => {
  const st = window.app.store;
  const rc = await st.repararTextoInvisivel(colado, { forcar: true });
  const rf = await st.repararTextoInvisivel(figura);
  const doc = (id) => st.get().documentos.find((x) => x.id === id);
  return { rc, rf, colado: doc(colado).texto, figura: doc(figura).texto, n: doc(figura).paginas.length };
}, ids);
ok("reparo: texto colado depois não é trocado pelo do PDF velho", !seg.rc.reparado && seg.colado === "Texto colado pelo aluno sobre impedimento do juiz.", seg.colado.slice(0, 80));
ok("reparo: descrição de figura da IA fica", seg.rf.reparado && seg.figura.includes("[Figura descrita pela IA] DESCRICAO-DE-TESTE") && !LOREM.test(seg.figura) && seg.n === paginasVelhas.length);

ok("sem erro de página", erros.length === 0, erros.join(" | "));
await ctx.close();
const f = res.filter((l) => l.startsWith("FALHA")).length; console.log(`\n${res.length - f} OK, ${f} FALHA`); process.exit(f ? 1 : 0);

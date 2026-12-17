// Leitura de arquivos para «Várias fontes» (v0.24l): o app não diz que leu o que não leu.
// Uso: node dev/teste-leitura-fontes.mjs
// PDF e imagem usam o navegador; aqui eles são substituídos (opts.dep) por versões de teste, e a IA
// por uma função que registra cada pedido. Cobre: PDF misto, sem IA, cota no meio e retomada,
// interrupção e retomada sem repetir, figuras SEM apagar o texto do PDF, imagem sem IA, imagens
// pequenas (heurística) com inclusão manual e limite do zip numa imagem embutida.
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
import fs from "node:fs";
import { DOMParser } from "@xmldom/xmldom";
globalThis.DOMParser = globalThis.DOMParser || class extends DOMParser { constructor() { super({ onError: () => {} }); } };
const aqui = dirname(fileURLToPath(import.meta.url));
const { lerArquivoFonte, faixas } = await import(pathToFileURL(resolve(aqui, "..", "src/leitura-fontes.js")).href);
const { fatiarSecoes } = await import(pathToFileURL(resolve(aqui, "..", "src/fontes-multi.js")).href);
const erros = []; const ok = (c, m) => { if (!c) erros.push(m); };
const IA = { iaProvider: "gemini", iaKey: "chave-de-teste" };
const SEM_IA = { iaProvider: "", iaKey: "" };
const falha = async (fn) => { try { await fn(); return null; } catch (e) { return e; } };

// PDF de mentira: p.1 texto; p.2 texto + figura; p.3–6 escaneadas
const PAGINAS = [
  { n: 1, texto: "Texto nativo da página 1 sobre prescrição.", vazia: false, temImagem: false },
  { n: 2, texto: "Texto nativo da página 2, que NÃO pode sumir.", vazia: false, temImagem: true },
  ...[3, 4, 5, 6].map((n) => ({ n, texto: "", vazia: true, temImagem: false })),
];
function depPdf(paginas = PAGINAS) {
  return {
    esperas: [0, 0, 0],
    extrairPdfPaginas: async () => ({ paginas, numPaginas: paginas.length }),
    rasterizarPaginasStream: async (_f, lista, cb) => { for (let i = 0; i < lista.length; i++) { if ((await cb({ n: lista[i], dataUrl: `data:image/jpeg;base64,P${lista[i]}` }, i, lista.length)) === false) break; } },
    paraDataUrl: async () => "data:image/jpeg;base64,IMG",
    lerDataUrlArquivo: async () => "data:image/jpeg;base64,IMG",
  };
}
function ia(regra = () => "ok") {
  const pedidos = [];
  const fn = async (_cfg, x) => { pedidos.push(x); return regra(x, pedidos.length); };
  return { fn, pedidos };
}
const pdf = new File([Buffer.from("%PDF-1.4 teste")], "apostila.pdf", { type: "application/pdf" });
const pag = (x) => +/P(\d+)$/.exec(x.dataUrl)[1];

// 1) misto com IA: tudo lido, cada página uma vez
{
  const t = ia((x) => `Página ${pag(x)} lida pela IA.`);
  const r = await lerArquivoFonte(pdf, IA, { transcrever: t.fn, dep: depPdf() });
  ok(r.avisos[0] === "Lidas todas as 6 páginas (2 pelo texto do PDF, 4 pela IA).", `misto com IA (${r.avisos[0]})`);
  ok(t.pedidos.map(pag).join(",") === "3,4,5,6", `só as escaneadas vão à IA (${t.pedidos.map(pag)})`);
  ok(r.pendentes.figuras.join() === "2" && r.avisos.some((a) => /Páginas com figura: p\. 2/.test(a)), "página com figura: avisada e pendente");
  const tr = fatiarSecoes(r.secoes).map((x) => x.rotulo);
  ok(tr.join(" | ") === "apostila.pdf, p. 1 | apostila.pdf, p. 2 | apostila.pdf, p. 3 (lida pela IA) | apostila.pdf, p. 4 (lida pela IA) | apostila.pdf, p. 5 (lida pela IA) | apostila.pdf, p. 6 (lida pela IA)", `origem por página (${tr.join(" | ")})`);

  // 1b) «Ler as figuras»: texto nativo PRESERVADO; leitura da figura à parte
  const tf = ia(() => "QUADRO: 3 anos reparação civil");
  const r2 = await lerArquivoFonte(pdf, IA, { transcrever: tf.fn, dep: depPdf(), anterior: r, pedido: "figuras" });
  ok(tf.pedidos.length === 1 && tf.pedidos[0].tipo === "figuras", "figuras: 1 pedido, com a instrução própria de figuras");
  const p2 = r2.secoes[0].itens.filter((i) => i.ref === 2);
  ok(p2.length === 2 && p2[0].texto === "Texto nativo da página 2, que NÃO pode sumir." && !p2[0].ia && p2[1].figura && /QUADRO/.test(p2[1].texto), `texto nativo preservado e figura à parte (${JSON.stringify(p2)})`);
  ok(fatiarSecoes(r2.secoes).some((x) => x.rotulo === "apostila.pdf, p. 2 · figuras (texto lido pela IA)"), "rótulo próprio para o texto das figuras");
  ok(r2.avisos.some((a) => /Texto dentro das figuras lido pela IA: p\. 2 \(guardado à parte; o texto do PDF ficou como estava\)/.test(a)) && !r2.pendentes.figuras.length, "aviso das figuras lidas e nada pendente");
  // 1c) figura sem texto: nada é acrescentado, e isso é dito
  const r3 = await lerArquivoFonte(pdf, IA, { transcrever: ia(() => "SEM TEXTO EM FIGURAS").fn, dep: depPdf(), anterior: r, pedido: "figuras" });
  ok(r3.secoes[0].itens.filter((i) => i.ref === 2).length === 1 && r3.avisos.some((a) => /Figuras sem texto .*p\. 2/.test(a)), "figura sem texto: só avisa");
}
// 2) sem IA: cobertura real, escaneadas ditas como não lidas
{
  const r = await lerArquivoFonte(pdf, SEM_IA, { dep: depPdf() });
  ok(r.avisos[0] === "Lidas 2 de 6 páginas (2 pelo texto do PDF)." && r.avisos.some((a) => /^NÃO lidas: p. 3 a 6 \(são escaneadas/.test(a)), `sem IA (${r.avisos.join(" ¶ ")})`);
  const so = await falha(() => lerArquivoFonte(pdf, SEM_IA, { dep: depPdf(PAGINAS.slice(2)) }));
  ok(so && so.code === "PDF_SEM_IA", "PDF só escaneado sem IA: recusado com o motivo");
}
// 3) cota no meio: para depois de 2 falhas seguidas; retoma SÓ o que faltou
{
  const t = ia((x) => { if (pag(x) >= 5) { const e = new Error("Resource exhausted"); e.status = 429; throw e; } return "ok"; });
  const r = await lerArquivoFonte(pdf, IA, { transcrever: t.fn, dep: depPdf() });
  ok(r.avisos[0] === "Lidas 4 de 6 páginas (2 pelo texto do PDF, 2 pela IA)." && r.avisos.some((a) => /^NÃO lidas: p\. 5 e 6 \(a cota da IA acabou no meio/.test(a)) && r.pendentes.paginas.join() === "5,6", `cota (${r.avisos.join(" ¶ ")})`);
  ok(t.pedidos.length === 2 + 3 * 2, `3 tentativas por página que falha (${t.pedidos.length} pedidos)`);
  const t2 = ia(() => "ok");
  const r2 = await lerArquivoFonte(pdf, IA, { transcrever: t2.fn, dep: depPdf(), anterior: r, pedido: "paginas" });
  ok(t2.pedidos.map(pag).join(",") === "5,6" && r2.avisos[0] === "Lidas todas as 6 páginas (2 pelo texto do PDF, 4 pela IA).", `retomada só do que faltou (${t2.pedidos.map(pag)})`);
}
// 4) interromper e retomar sem repetir páginas já lidas
{
  let n = 0;
  const t = ia(() => { n++; return "ok"; });
  const r = await lerArquivoFonte(pdf, IA, { transcrever: t.fn, dep: depPdf(), parar: () => n >= 2 });
  ok(r.avisos[0] === "Lidas 4 de 6 páginas (2 pelo texto do PDF, 2 pela IA)." && r.avisos.some((a) => /NÃO lidas: p\. 5 e 6 \(a leitura foi interrompida\)/.test(a)), `interrompida (${r.avisos.join(" ¶ ")})`);
  const t2 = ia(() => "ok");
  await lerArquivoFonte(pdf, IA, { transcrever: t2.fn, dep: depPdf(), anterior: r, pedido: "paginas" });
  ok(t2.pedidos.map(pag).join(",") === "5,6", "retomada não repete as já lidas");
}
// 5) imagem solta sem IA: recusada (não vira texto)
{
  const img = new File([Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])], "foto.png", { type: "image/png" });
  const e = await falha(() => lerArquivoFonte(img, SEM_IA));
  ok(e && e.code === "IMG_SEM_IA", "imagem sem IA: recusada com o motivo");
  const r = await lerArquivoFonte(img, IA, { transcrever: ia(() => "Anotação lida").fn, dep: depPdf() });
  ok(r.secoes[0].rotulo === "foto.png (texto lido pela IA)", "imagem com IA: marcada como lida pela IA");
}
// 6) imagens embutidas: pequena pulada (heurística dita) e incluída a pedido
{
  const buf = fs.readFileSync(resolve(aqui, "fixtures-office", "aula-prescricao.pptx"));
  const f = new File([buf], "aula.pptx");
  const t = ia(() => "texto da imagem");
  const r = await lerArquivoFonte(f, IA, { transcrever: t.fn, dep: depPdf() });
  ok(t.pedidos.length === 0 && r.avisos.some((a) => /1 imagem pequena pulada \(slides 3 e 4\): menos de 5 KB, em geral ícones\. É uma estimativa pelo tamanho do arquivo; use Ler também as pequenas se/.test(a)) && r.pendentes.pequenas.length === 1, `pequena pulada e dita (${r.avisos.join(" ¶ ")})`);
  const r2 = await lerArquivoFonte(f, IA, { transcrever: t.fn, dep: depPdf(), anterior: r, pedido: "pequenas" });
  ok(t.pedidos.length === 1 && r2.secoes.some((s) => /aula\.pptx · slides? 3.* · imagem 1 \(texto lido pela IA\)/.test(s.rotulo)) && !r2.pendentes.pequenas.length, `incluída a pedido (${r2.secoes.map((s) => s.rotulo).join(" | ")})`);
  // logotipo repetido em 3 slides não gasta cota
  const g = new File([fs.readFileSync(resolve(aqui, "fixtures-office", "aula-imagens.pptx"))], "logo.pptx");
  const tg = ia(() => "quadro");
  const rg = await lerArquivoFonte(g, IA, { transcrever: tg.fn, dep: depPdf() });
  ok(tg.pedidos.length === 1 && rg.avisos.some((a) => /repetida em 3 lugares/.test(a)), "logotipo repetido: não lido, dito");
}
ok(faixas([3, 4]) === "3 e 4" && faixas([3, 4, 5, 9]) === "3 a 5 e 9" && faixas([1, 3, 5]) === "1, 3 e 5", "faixas de páginas");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("teste-leitura-fontes: ok");

// Extração de texto de PDF via pdf.js (usado na Base documental e na extração de missões).
// Importação preferencial pela IA (Gemini lê o PDF/imagem direto, com OCR), com fallback local.
import { ehDocx, docxParaTexto } from "./docx.js";
import { extrairTextoArquivo, iaDisponivel } from "./ia-provider.js";
import { icone } from "./icones.js";
import { limparRuidoDePaginas, reordenarRotulosDeEdital } from "./estrutura.js";
import { semInvisiveis } from "./pdf-invisivel.js";

// File → base64 PURO (sem o prefixo "data:...;base64,").
export function arquivoParaBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result || "");
      const i = s.indexOf("base64,");
      resolve(i >= 0 ? s.slice(i + 7) : s);
    };
    r.onerror = () => reject(r.error || new Error("Falha ao ler o arquivo."));
    r.readAsDataURL(file);
  });
}

let _pdfjs = null;
async function getPdfjs() {
  if (_pdfjs) return _pdfjs;
  const pdfjs = await import("pdfjs-dist");
  const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  _pdfjs = pdfjs;
  return pdfjs;
}

// Aceita File, ArrayBuffer/Uint8Array ou data URL ("data:application/pdf;base64,...")
// e devolve os bytes para o pdf.js. Permite reprocessar um PDF JÁ salvo (doc.pdfData).
async function bytesDe(source) {
  if (typeof source === "string") {
    const i = source.indexOf("base64,");
    const b64 = i >= 0 ? source.slice(i + 7) : source;
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let j = 0; j < bin.length; j++) arr[j] = bin.charCodeAt(j);
    return arr;
  }
  if (source instanceof Uint8Array) return source;
  if (source instanceof ArrayBuffer) return new Uint8Array(source);
  if (source && typeof source.arrayBuffer === "function") return new Uint8Array(await source.arrayBuffer());
  throw new Error("Fonte de PDF não suportada.");
}

// Fecha o documento e o worker que o pdf.js abriu para ele. Sem isto, cada PDF lido deixava
// para trás o worker e o cache de páginas: numa biblioteca de cursinho (centenas de apostilas,
// dezenas de milhares de páginas) a aba ia acumulando até o Safari/iOS matá-la no meio do
// import. Silencioso de propósito: falhar ao fechar não pode derrubar quem já leu o conteúdo.
async function fecharPdf(pdf) {
  try { await pdf?.destroy(); } catch (_) {}
}

async function abrirPdf(source) {
  const pdfjs = await getPdfjs();
  const data = await bytesDe(source);
  try {
    // SEM onPassword: PDF protegido por senha rejeita com PasswordException — não burlamos.
    return await pdfjs.getDocument({ data }).promise;
  } catch (e) {
    if (e && (e.name === "PasswordException" || /password|encrypt/i.test(e.message || ""))) {
      const err = new Error(
        "Este PDF é protegido por senha/DRM. O app não burla proteções: use um arquivo sem proteção ou cole o texto."
      );
      err.code = "PDF_PROTEGIDO";
      throw err;
    }
    throw e;
  }
}

// Limiar de "página sem texto": abaixo disto, tratamos como escaneada/imagem
// (candidata a OCR/Visão). Acima, o texto extraível já basta.
const LIMIAR_VAZIA = 80;

// Texto local suficiente para dispensar a IA na leitura de um PDF. Abaixo disto o PDF é
// provavelmente escaneado (só imagem), e aí a IA é o único caminho.
const LIMIAR_TEXTO_LOCAL = 200;

// Fração mínima da área da página que uma imagem precisa ocupar para ser tratada
// como FIGURA/TABELA relevante. Logos e banners de cabeçalho (que se repetem em
// TODA página) são pequenos e ficam abaixo disto — assim não geram falso "tem imagem".
const LIMIAR_IMG_FRAC = 0.1;
// Imagem que cobre ~a página inteira PODE ser fundo/marca d'água — mas também pode ser um
// gráfico exportado com a moldura da página, que é conteúdo puro. O que separa os dois não é o
// tamanho, é a REPETIÇÃO: marca d'água aparece em (quase) toda página; figura, não. Descartar
// pelo tamanho custou caro — no "Estudo Estratégico" matava os 13 gráficos de incidência
// (100% deles), enquanto nas apostilas reais poupava 1 página em 175. Ver `decidirFiguras`.
const LIMIAR_FUNDO = 0.82;
const FRACAO_PAGINAS_FUNDO = 0.6; // acima disto, imagem de página cheia é fundo do documento

// Extração simples: PDF → texto corrido, JÁ SEM o ruído de cabeçalho/rodapé e com os rótulos
// girados no lugar. A limpeza tem de acontecer aqui, e não só em Materiais: quem importava o
// edital em PDF recebia "TRIBUNAL DE JUSTIÇA DE SÃO PAULO" repetido em toda página, e o
// separador de edital lia essa linha como DISCIPLINA.
// Exportação de caderno de questões (Qconcursos, TEC): o filtro de linhas repetidas entre páginas,
// feito para cabeçalho/rodapé de apostila, apagava as ALTERNATIVAS — elas se repetem de uma
// questão para outra («A As duas afirmativas são verdadeiras.»). Nesses PDFs vai o texto bruto.
export const ehExportQuestoes = (t) => /qconcursos\.com|tecconcursos\.com\.br/i.test(String(t || "").slice(0, 6000));
export async function extrairPdf(file) {
  const { paginas } = await extrairPdfPaginas(file);
  const bruto = paginas.map((p) => p.texto).join("\n\n").trim();
  if (ehExportQuestoes(bruto)) return bruto;
  return reordenarRotulosDeEdital(limparRuidoDePaginas(paginas)).map((p) => p.texto).join("\n\n").trim();
}

// Extração PÁGINA A PÁGINA + detecção de páginas-lacuna.
// Devolve { paginas: [{ n, texto, vazia, temImagem, ocr:false }], numPaginas }.
//  - vazia    = pouco/nenhum texto selecionável (provável escaneado) → pendente de OCR.
//  - temImagem= a página contém imagem embutida (pode ser tabela/organograma) →
//               permite sugerir Visão manual mesmo quando há algum texto.
// Reconstrói o texto de uma página PRESERVANDO as quebras de linha (o pdf.js entrega itens
// soltos; agrupo por posição Y → linhas; ordeno por X dentro da linha). Essencial para detectar
// Índice/Sumário e títulos. Usa item.hasEOL quando existe; senão, diferença de Y.
// Reconstrói LINHAS de uma sequência de itens JÁ em ordem de leitura (fecha a linha ao mudar a
// altura y). Base comum; a ordem/coluna é resolvida por quem chama.
function reconstruirLinear(items) {
  const brutas = []; // {texto, fontSize, bold}
  let curY = null, partes = [];
  const tamItem = (p) => p.height || Math.hypot(p.transform?.[2] || 0, p.transform?.[3] || 0) || 0;
  const fechar = () => {
    if (partes.length) {
      // Junta os runs da linha inserindo ESPAÇO quando há um vão horizontal entre eles e nenhum dos
      // lados já tem espaço — conserta palavras coladas ("noSistemaÚnicodeSaúde") comuns quando o
      // pdf.js emite runs adjacentes sem o espaço (típico de layout em 2 colunas). Limiar relativo ao
      // corpo da fonte (0.2·tamanho) → ignora kerning, só separa palavras de fato.
      let t = "";
      for (let i = 0; i < partes.length; i++) {
        const p = partes[i];
        if (i > 0) {
          const prev = partes[i - 1];
          const gap = (p.transform?.[4] || 0) - ((prev.transform?.[4] || 0) + (prev.width || 0));
          const size = tamItem(p) || tamItem(prev) || 0;
          const jaTemEsp = /\s$/.test(prev.str || "") || /^\s/.test(p.str || "");
          if (!jaTemEsp && size > 0 && gap > 0.2 * size) t += " ";
        }
        t += p.str;
      }
      t = t.replace(/[ \t]+$/g, "");
      const fontSize = Math.round(Math.max(0, ...partes.map(tamItem)) * 10) / 10;
      const bold = partes.some((p) => /bold|black|heavy|semibold|extrabold/i.test(p.fontName || ""));
      brutas.push({ texto: t, fontSize, bold });
    }
    partes = []; curY = null;
  };
  for (const it of items || []) {
    const y = it.transform ? it.transform[5] : null;
    if (partes.length && curY != null && y != null && Math.abs(y - curY) > 3) fechar();
    if (!partes.length) curY = y;
    partes.push(it);
    if (it.hasEOL) fechar();
  }
  fechar();
  const linhas = brutas
    .map((l) => ({ ...l, texto: (l.texto || "").replace(/\s+/g, " ").trim() }))
    .filter((l, idx, arr) => l.texto !== "" || (idx > 0 && arr[idx - 1].texto !== "")); // colapsa vazias
  return linhas.filter((l) => l.texto !== "");
}
// F1 (colunas): detecta layout de 2 colunas exigindo uma CALHA VAZIA (faixa vertical central sem
// nenhum texto) — o único sinal que separa 2 colunas reais de 1 coluna com x espalhado. Validado:
// 0% de falso-positivo em 3 apostilas de 1 coluna, 100% na de 2 colunas. Senão null → linear (seguro).
function detectarDuasColunas(items) {
  const info = (items || [])
    .filter((it) => it && it.transform && (it.str || "").trim())
    .map((it) => ({ it, x0: it.transform[4], x1: it.transform[4] + (it.width || 0), y: it.transform[5] }))
    .filter((o) => o.x1 > o.x0);
  if (info.length < 30) return null;
  const L = Math.min(...info.map((o) => o.x0));
  const R = Math.max(...info.map((o) => o.x1));
  const W = R - L;
  if (W <= 50) return null;
  const N = 200;
  const cov = new Array(N).fill(false); // cobertura horizontal do texto em N faixas
  for (const o of info) {
    const i0 = Math.max(0, Math.floor(((o.x0 - L) / W) * N));
    const i1 = Math.min(N - 1, Math.floor(((o.x1 - L) / W) * N));
    for (let i = i0; i <= i1; i++) cov[i] = true;
  }
  let best = 0, cur = 0, bestEnd = -1; // maior faixa VAZIA contígua na região central [0.28,0.72]
  const lo = Math.floor(0.28 * N), hi = Math.floor(0.72 * N);
  for (let i = lo; i < hi; i++) {
    if (!cov[i]) { cur++; if (cur > best) { best = cur; bestEnd = i; } } else cur = 0;
  }
  if (best / N < 0.03) return null; // sem calha vazia clara → 1 coluna
  const gutter = L + ((bestEnd - best / 2) / N) * W; // centro da calha = ponto de corte
  const centro = (o) => (o.x0 + o.x1) / 2;
  const esq = info.filter((o) => centro(o) < gutter);
  const dir = info.filter((o) => centro(o) >= gutter);
  const min = info.length * 0.22;
  if (esq.length < min || dir.length < min) return null;
  return [esq, dir];
}
// Devolve { texto, linhas:[{texto,fontSize,bold}] }. Se o PDF é 2 colunas, lê COLUNA A COLUNA
// (esquerda inteira, depois direita) — senão embaralharia o texto. `linhas` (com a fonte) serve à
// detecção de títulos por tamanho; é transitório (não salvo).
function reconstruirLinhas(items) {
  const cols = detectarDuasColunas(items);
  let linhas;
  if (cols) {
    linhas = [];
    for (const grupo of cols) {
      const ordenados = grupo.slice().sort((a, b) => b.y - a.y || a.x0 - b.x0).map((o) => o.it); // topo→base
      linhas.push(...reconstruirLinear(ordenados));
    }
  } else {
    linhas = reconstruirLinear(items);
  }
  const texto = linhas.map((l) => l.texto).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return { texto, linhas };
}

// Itens de texto de cada página com posição e tamanho da letra (sem figuras nem lista de operadores: rápido
// até em 434 páginas). Usado para ler a LEI de um PDF oficial (legis-fontes.js), onde o tamanho separa o texto
// das notas de rodapé e o recuo mostra onde começa cada parágrafo.
export async function itensDoPdf(source, { onProgresso } = {}) {
  const pdf = await abrirPdf(source);
  try {
    const paginas = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const { items } = await (await pdf.getPage(i)).getTextContent();
      paginas.push(items.filter((x) => typeof x.str === "string").map((x) => ({ s: x.str, x: x.transform[4], y: x.transform[5], t: Math.abs(x.transform[3]), l: x.width || 0 })));
      if (onProgresso && (i % 20 === 0 || i === pdf.numPages)) { onProgresso(i, pdf.numPages); await new Promise((r) => setTimeout(r, 0)); }
    }
    return paginas;
  } finally { await fecharPdf(pdf); }
}

// `ate` limita a leitura às N primeiras páginas. Serve para quem só precisa do SUMÁRIO: numa
// apostila de 1.289 páginas, ler 15 é instantâneo e ler tudo leva minutos.
// `onProgresso(feita, total)` avisa a cada página — sem isso, a leitura das 1.289 páginas do
// Processual Civil são ~5 minutos de tela parada, sem sinal de que algo está acontecendo.
export async function extrairPdfPaginas(source, { ate, onProgresso } = {}) {
  const pdfjs = await getPdfjs();
  const pdf = await abrirPdf(source);
  try {
  const ehImg = (fn) =>
    fn === pdfjs.OPS.paintImageXObject ||
    fn === pdfjs.OPS.paintInlineImageXObject ||
    fn === pdfjs.OPS.paintImageMaskXObject ||
    fn === pdfjs.OPS.paintJpegXObject;
  const paginas = [];
  const linhasPorPagina = []; // transitório: {n, linhas:[{texto,fontSize,bold}]} p/ detecção por fonte
  const invisivel = {}; // transitório: página → amostra do texto invisível que saiu (reparo de material antigo)
  const ultima = ate ? Math.min(ate, pdf.numPages) : pdf.numPages;
  for (let i = 1; i <= ultima; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    // A lista de operadores serve a duas coisas: tirar o texto desenhado invisível (apostila com
    // «lorem ipsum» escondido em toda página; ver pdf-invisivel.js) e medir as figuras, abaixo.
    let ops = null;
    try { ops = await page.getOperatorList(); } catch (_) {}
    const itens = ops ? semInvisiveis(content.items, ops, pdfjs.OPS) : content.items;
    // Amostra do que saiu (para o reparo do material antigo conferir que o texto guardado veio daqui).
    if (itens !== content.items) {
      const ficou = new Set(itens);
      const saiu = content.items.filter((x) => !ficou.has(x)).map((x) => x.str || "").join("").replace(/\s+/g, "");
      if (saiu.length >= 30) invisivel[i] = saiu.slice(Math.floor(saiu.length / 2) - 15, Math.floor(saiu.length / 2) + 15);
    }
    const { texto, linhas } = reconstruirLinhas(itens);
    linhasPorPagina.push({ n: i, linhas });
    // "tem figura" = existe alguma imagem que ocupa fração relevante da página.
    // Rastreia a matriz de transformação (apenas o determinante = área) pela lista
    // de operadores; assim distingue uma FIGURA/TABELA grande de um logo pequeno.
    // Duas medidas por página: a maior imagem que NÃO cobre a página (figura comum) e a maior
    // de todas (que pode ser gráfico de página cheia ou marca d'água). Quem é qual só se decide
    // depois de ver o documento inteiro — ver `decidirFiguras`.
    let fracFigura = 0;
    let fracCheia = 0;
    try {
      const view = page.view; // [x0,y0,x1,y1] em unidades do PDF
      const areaPagina = Math.abs((view[2] - view[0]) * (view[3] - view[1])) || 1;
      if (!ops) throw new Error("sem lista de operadores");
      let det = 1;
      const pilha = [];
      for (let k = 0; k < ops.fnArray.length; k++) {
        const fn = ops.fnArray[k];
        if (fn === pdfjs.OPS.save) pilha.push(det);
        else if (fn === pdfjs.OPS.restore) det = pilha.length ? pilha.pop() : det;
        else if (fn === pdfjs.OPS.transform) {
          const m = ops.argsArray[k]; // [a,b,c,d,e,f]
          det *= m[0] * m[3] - m[1] * m[2];
        } else if (ehImg(fn)) {
          const frac = Math.abs(det) / areaPagina;
          if (frac < LIMIAR_FUNDO) fracFigura = Math.max(fracFigura, frac);
          else fracCheia = Math.max(fracCheia, frac);
        }
      }
    } catch (_) {}
    paginas.push({ n: i, texto, vazia: texto.length < LIMIAR_VAZIA, temImagem: fracFigura >= LIMIAR_IMG_FRAC, ocr: false, fracCheia });
    // Aviso a cada 5 páginas (e na última): o suficiente para a barra andar, sem pagar um
    // re-render por página num PDF de mil e poucas.
    if (onProgresso && (i % 5 === 0 || i === ultima)) {
      try { onProgresso(i, ultima); } catch (_) {}
      await new Promise((r) => setTimeout(r, 0)); // devolve a vez à tela para ela pintar
    }
  }
  decidirFiguras(paginas);
  const outline = await lerOutline(pdf);
  const numPaginas = pdf.numPages; // lido ANTES do destroy: depois dele o documento não responde
  return { paginas, numPaginas, outline, linhasPorPagina, invisivel };
  } finally {
    // Fecha em TODOS os caminhos. Um PDF corrompido no meio de uma fila de 17 apostilas lançava
    // daqui e deixava o worker preso, e a fila seguia para o arquivo seguinte abrindo outro.
    await fecharPdf(pdf);
  }
}

// Segundo passe: resolve as imagens de PÁGINA CHEIA, que a página sozinha não consegue
// classificar. Se quase todas as páginas têm uma, é o fundo/marca d'água do documento e nenhuma
// vira figura; se são poucas, são gráficos/pranchas de conteúdo e viram figura. Campo auxiliar
// `fracCheia` sai daqui — não vale a pena guardá-lo no estado.
function decidirFiguras(paginas) {
  const cheias = paginas.filter((p) => p.fracCheia > 0);
  const ehFundo = paginas.length >= 4 && cheias.length / paginas.length >= FRACAO_PAGINAS_FUNDO;
  if (!ehFundo) for (const p of cheias) p.temImagem = true;
  for (const p of paginas) delete p.fracCheia;
}

// Lê os MARCADORES embutidos do PDF (outline/bookmarks) já resolvidos em página: [{titulo, pagina, nivel}].
// Sinal forte para a estrutura quando a apostila tem sumário navegável. Falha silenciosa = [].
async function lerOutline(pdf) {
  let raiz;
  try { raiz = await pdf.getOutline(); } catch (_) { return []; }
  if (!Array.isArray(raiz) || !raiz.length) return [];
  const out = [];
  const paginaDoDest = async (dest) => {
    try {
      let d = dest;
      if (typeof d === "string") d = await pdf.getDestination(d);
      if (Array.isArray(d) && d[0]) return (await pdf.getPageIndex(d[0])) + 1;
    } catch (_) {}
    return null;
  };
  const andar = async (itens, nivel) => {
    for (const it of itens || []) {
      out.push({ titulo: String(it.title || "").trim(), pagina: await paginaDoDest(it.dest), nivel });
      if (it.items && it.items.length) await andar(it.items, nivel + 1);
    }
  };
  await andar(raiz, 1);
  return out.filter((o) => o.titulo);
}

// Rasteriza páginas específicas para JPEG (data URL), para enviar à Visão.
// listaN: array de números de página (1-based). escala 2 ≈ boa nitidez p/ OCR.
// Escala menor no CELULAR: a 2× uma página A4 vira um canvas de ~1190×1684 (≈8 MB em RAM
// antes do JPEG). Multiplicado por dezenas de páginas de uma vez, o navegador do telefone é
// morto por falta de memória. 1.4× ainda é suficiente para a IA ler o texto.
const ESCALA_TOQUE = 1.4;
function escalaEfetiva(escala) {
  const toque = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  return toque ? Math.min(escala, ESCALA_TOQUE) : escala;
}

// O PDF desenha texto invisível? Olha só algumas páginas (as três primeiras e a do meio): serve para
// decidir se vale reler um material importado antes da v0.36.2, sem pagar a leitura inteira.
export async function temTextoInvisivel(source, amostra = 3) {
  const pdfjs = await getPdfjs();
  const pdf = await abrirPdf(source);
  try {
    const n = pdf.numPages;
    const paginas = [...new Set([...Array.from({ length: Math.min(amostra, n) }, (_, i) => i + 1), Math.ceil(n / 2)])];
    for (const k of paginas) {
      const page = await pdf.getPage(k);
      const tc = await page.getTextContent();
      const ops = await page.getOperatorList();
      if (semInvisiveis(tc.items, ops, pdfjs.OPS) !== tc.items) return true;
    }
    return false;
  } finally {
    await fecharPdf(pdf);
  }
}

// Versão em FLUXO: rasteriza UMA página por vez e entrega ao chamador, liberando o canvas
// antes da próxima. Use esta quando a lista for grande (OCR de material escaneado) — a versão
// que devolve o array inteiro mantém todas as imagens na memória ao mesmo tempo.
// `aoPagina(img, i, total)` pode devolver `false` para interromper (ex.: botão Cancelar).
export async function rasterizarPaginasStream(source, listaN, aoPagina, escala = 2) {
  const pdf = await abrirPdf(source);
  // `finally`: o laço sai por `break` (botão Cancelar) e pode sair por erro de render. Nos três
  // caminhos o documento tem de fechar, senão cancelar um OCR longo era o jeito mais fácil de
  // deixar um worker preso.
  try {
    const esc = escalaEfetiva(escala);
    const alvos = listaN.filter((n) => n >= 1 && n <= pdf.numPages);
    for (let i = 0; i < alvos.length; i++) {
      const n = alvos[i];
      const page = await pdf.getPage(n);
      const viewport = page.getViewport({ scale: esc });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext("2d");
      await page.render({ canvasContext: ctx, viewport }).promise;
      const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
      canvas.width = 0; canvas.height = 0; // libera o bitmap antes da próxima página
      try { page.cleanup(); } catch (_) {}
      const seguir = await aoPagina({ n, dataUrl }, i, alvos.length);
      if (seguir === false) break;
    }
  } finally {
    await fecharPdf(pdf);
  }
}

export async function rasterizarPaginas(source, listaN, escala = 2) {
  const out = [];
  await rasterizarPaginasStream(source, listaN, (img) => { out.push(img); }, escala);
  return out;
}

// Liga um <input type="file"> com FEEDBACK VISUAL + extração (IA quando disponível).
// Mostra, ao lado do input: "arquivo.pdf — lendo com a IA…" → "✓ carregado (N linhas)" / erro.
// opts: { getCfg(): config, contexto: string, onTexto(texto, file): void, statusEl?: Element }
export function ligarImportArquivo(input, opts = {}) {
  if (!input) return;
  const { getCfg, contexto, onTexto } = opts;
  let status = opts.statusEl;
  if (!status) {
    status = document.createElement("span");
    status.className = "import-status";
    // o <input type=file> costuma ser oculto dentro de um <label>/botão: ancora o status depois dele.
    const ancora = input.closest("label") || input;
    ancora.insertAdjacentElement("afterend", status);
  }
  input.addEventListener("change", async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const cfg = getCfg ? getCfg() : null;
    // A IA só é usada para transformar ARQUIVO→texto (PDF/imagem). .txt/.md são lidos direto.
    const ehPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name || "");
    const ehImg = (f.type || "").startsWith("image/");
    const comIA = !!(cfg && iaDisponivel(cfg) && cfg.iaProvider === "gemini" && (ehPdf || ehImg));
    status.className = "import-status lendo";
    status.innerHTML = `<span class="import-spin">${icone("refresh-cw")}</span> <span class="import-nome"></span>`;
    status.querySelector(".import-nome").textContent = `${f.name}: lendo${comIA ? " com a IA" : ""}…`;
    try {
      const texto = await lerArquivoTexto(f, cfg, contexto);
      const linhas = (texto || "").split(/\r?\n/).filter((l) => l.trim()).length;
      if (texto && texto.trim()) {
        status.className = "import-status ok";
        status.textContent = `✓ ${f.name}: carregado (${linhas} linha${linhas === 1 ? "" : "s"})`;
      } else {
        status.className = "import-status erro";
        // PDF sem texto extraível = provável escaneado (imagem). Sem a IA, o pdf.js não lê:
        // orienta a conectar o Gemini (OCR). Com a IA tentada mas vazia, é provável
        // instabilidade momentânea (ex.: 503) — sugere repetir em vez de "sem texto".
        status.textContent = comIA
          ? `${f.name}: a IA não retornou texto agora (pode ser instabilidade momentânea). Tente de novo ou cole o texto.`
          : ehPdf
          ? `${f.name}. PDF escaneado (imagem): conecte a IA (Gemini) em Configurações para extrair com OCR, ou cole o texto.`
          : `${f.name}: sem texto reconhecido. Cole manualmente.`;
      }
      if (onTexto) onTexto(texto || "", f);
    } catch (err) {
      try { console.error(err); } catch (_) {}
      status.className = "import-status erro";
      // "NotReadableError" aqui quase sempre é ARQUIVO SÓ NA NUVEM: no OneDrive/Drive o arquivo
      // pode existir como marcador (ReparsePoint) e só baixar quando alguém o abre. O navegador
      // recebe a referência e não consegue ler — e "não consegui ler" não ajudaria ninguém a
      // resolver. Aconteceu com a trilha do cursinho, guardada no OneDrive.
      const soNaNuvem = err && (err.name === "NotReadableError" || /NotReadableError/.test(String(err)));
      status.textContent =
        err && err.code === "PDF_PROTEGIDO"
          ? "PDF protegido por senha: cole o texto manualmente."
          : soNaNuvem
            ? `${f.name}: o arquivo está só na nuvem (OneDrive/Drive). Abra-o uma vez para baixar, ou marque "Manter sempre neste dispositivo", e tente de novo.`
            : `✗ ${f.name}: não consegui ler. Cole o texto manualmente.`;
    }
  });
}

// Lê um arquivo e devolve o texto. Se a IA (Gemini) estiver conectada, a extração é feita
// PELA IA (lê PDF escaneado/sem camada de texto e imagens, com OCR nativo). Sem IA — ou se a
// IA falhar/retornar vazio — usa o método local (pdf.js para PDF de texto; .txt/.md direto).
// Passe `cfg` (store.get().config) para habilitar a IA.
export async function lerArquivoTexto(file, cfg, contexto) {
  if (ehDocx(file)) return (await docxParaTexto(file)).trim(); // v0.24: Word lido no aparelho
  const ehPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name || "");
  const ehImg = (file.type || "").startsWith("image/");
  // PDF COM TEXTO: ler localmente PRIMEIRO. A ordem era a inversa — o arquivo inteiro subia para a
  // IA antes de qualquer tentativa —, e isso é o pior dos dois mundos num PDF de texto: gasta cota,
  // demora, quebra quando a rede responde 503 (foi o que aconteceu com a trilha do cursinho) e
  // ainda deixa o modelo REESCREVER o que estava escrito. A IA continua sendo o caminho do PDF
  // escaneado, que é onde ela ganha: se o texto local vier vazio ou ridículo, ela assume.
  if (ehPdf) {
    try {
      const local = await extrairPdf(file);
      if (local && local.trim().length >= LIMIAR_TEXTO_LOCAL) return local.trim();
    } catch (_) {}
  }
  if (cfg && iaDisponivel(cfg) && cfg.iaProvider === "gemini" && (ehPdf || ehImg) && file.size <= 14 * 1024 * 1024) {
    try {
      const dataB64 = await arquivoParaBase64(file);
      const mimeType = ehPdf ? "application/pdf" : file.type || "application/octet-stream";
      const texto = await extrairTextoArquivo(cfg, { dataB64, mimeType, nomeArquivo: file.name, contexto });
      if (texto && texto.trim()) return texto.trim();
      // IA leu mas não achou texto: tenta o método local (pode haver texto selecionável).
    } catch (e) {
      // IA offline ou falha: cai para o método local abaixo (que pode resolver PDFs de texto).
      if (!e || e.code !== "IA_OFFLINE") {
        try { console.warn("Extração por IA falhou; tentando método local:", e); } catch (_) {}
      }
    }
  }
  if (ehPdf) return extrairPdf(file);
  // v0.24l: imagem sem IA NÃO é texto (antes, file.text() devolvia os bytes do PNG como «texto»).
  if (ehImg) {
    const e = new Error("Imagens precisam de IA para ler o texto. Conecte o Google Gemini em Configurações (a chave é grátis).");
    e.code = "IMG_SEM_IA";
    throw e;
  }
  return file.text();
}

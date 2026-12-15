// Etapa 4 — PDF trazido para uma página do Caderno: «Anexar aos Materiais e vincular» (M4).
//
// O arquivo é lido UMA vez (arrayBuffer). Os mesmos bytes servem ao SHA-256, à cópia guardada e à
// extração das páginas, nessa ordem: a extração (pdf.js) pode transferir o buffer, por isso vem por
// último. O material é criado do jeito mínimo (título, páginas de texto, cópia do PDF quando cabe e
// o tópico da página); estrutura, figuras e transcrição ficam para a tela Materiais.
//
// Deduplicação, antes de criar:
//   (a) material com o mesmo `sha256`                → vincula o existente;
//   (b) material antigo sem `sha256`, com o PDF neste aparelho → pré-filtro pelo número de páginas
//       (só descarta quando os DOIS números são conhecidos e diferentes) e hash calculado na hora,
//       um por vez; igual → vincula e grava o `sha256` nele;
//   (c) material sem `sha256` e sem o PDF neste aparelho (esqueleto do sync) → só SUGESTÃO pelo
//       título; nunca vínculo automático.
// Acima de TETO_HASH não há deduplicação; acima do teto da cópia, só o texto é guardado.

export const TETO_HASH = 100 * 1024 * 1024;
export const MB = 1024 * 1024;

// Mesma regra da importação de Materiais (documentos.js): 12 MB no aparelho de toque, 50 MB nos demais.
export function tetoCopiaPadrao() {
  const toque = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  return (toque ? 12 : 50) * MB;
}
// Só em teste: tetos reduzidos (`window.__IMPORT_TETOS = { copia, hash }`), para não gerar arquivos de 50 MB.
export function tetosEfetivos() {
  const t = (typeof window !== "undefined" && window.__IMPORT_TETOS) || {};
  return { copia: Number(t.copia) > 0 ? Number(t.copia) : tetoCopiaPadrao(), hash: Number(t.hash) > 0 ? Number(t.hash) : TETO_HASH };
}
// Tamanho legível: «63 MB», «12,4 MB»; abaixo de 1 MB (só nos testes com teto reduzido), em KB.
export const tamanhoTexto = (bytes) => {
  const v = bytes / MB;
  if (v < 1) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${v >= 10 ? String(Math.round(v)) : v.toFixed(1).replace(".", ",")} MB`;
};

export async function sha256Hex(buf) {
  const h = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, "0")).join("");
}

function bytesDeDataUrl(dataUrl) {
  const s = String(dataUrl || "");
  const i = s.indexOf("base64,");
  const bin = atob(i >= 0 ? s.slice(i + 7) : s);
  const arr = new Uint8Array(bin.length);
  for (let j = 0; j < bin.length; j++) arr[j] = bin.charCodeAt(j);
  return arr;
}
export function dataUrlDeBytes(buf, tipo = "application/pdf") {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error || new Error("Não consegui guardar o PDF."));
    r.readAsDataURL(new Blob([buf], { type: tipo }));
  });
}

// Número de páginas conhecido do material (as páginas carregadas ou a ficha do sync); null se não há.
export function nPaginasDoc(d) {
  if (d && Array.isArray(d.paginas) && d.paginas.length) return d.paginas.length;
  const n = d && d.conteudo && Number(d.conteudo.n);
  return n > 0 ? n : null;
}

// Título comparável: sem acento, sem extensão, sem pontuação, minúsculas.
export function normTitulo(s) {
  return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\.(pdf|docx?|txt|md)$/i, "").replace(/[^a-z0-9]+/g, " ").trim();
}
// Igual ou muito parecido: iguais depois de normalizar, ou coeficiente de Dice dos pares de letras ≥ 0,9.
export function tituloParecido(a, b) {
  const x = normTitulo(a), y = normTitulo(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const pares = (s) => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const p = s.slice(i, i + 2); m.set(p, (m.get(p) || 0) + 1); } return m; };
  const px = pares(x), py = pares(y);
  let comum = 0;
  for (const [p, n] of px) comum += Math.min(n, py.get(p) || 0);
  const total = Math.max(1, x.length - 1 + y.length - 1);
  return (2 * comum) / total >= 0.9;
}

// Procura o duplicado. `podeTerPdf(d)` é só a marca do material (temPdf, que pode vir do sync
// sem o arquivo); `hashDoGuardado(d)` lê o binário DESTE aparelho e devolve o SHA-256, ou null
// quando o arquivo não está aqui. "Tem PDF local" = o binário foi lido de fato.
// Devolve { tipo: "hash" | "hash-antigo" | "sugestao" | "nenhum", doc?, calculados, descartados,
// semBinarioLocal: [ids marcados com PDF cujo binário não está neste aparelho] }.
export async function procurarDuplicado({ hash, nPaginas, titulo, docs, podeTerPdf, hashDoGuardado }) {
  const calculados = [], descartados = [], semBinarioLocal = [], comBinarioLocal = new Set();
  const lista = Array.isArray(docs) ? docs : [];
  const a = lista.find((d) => d && d.sha256 && d.sha256 === hash);
  if (a) return { tipo: "hash", doc: a, calculados, descartados, semBinarioLocal };
  for (const d of lista) {
    if (!d || d.sha256 || !podeTerPdf(d)) continue;
    const n = nPaginasDoc(d);
    if (n != null && nPaginas != null && n !== nPaginas) { descartados.push(d.id); continue; }
    calculados.push(d.id);
    let h = null;
    try { h = await hashDoGuardado(d); } catch (_) { h = null; }
    if (!h) { semBinarioLocal.push(d.id); continue; }
    comBinarioLocal.add(d.id);
    if (h === hash) return { tipo: "hash-antigo", doc: d, calculados, descartados, semBinarioLocal };
  }
  // Sugestão pelo título: só para quem não pôde ser comparado pelo arquivo aqui (sem binário
  // local, inclusive os marcados com temPdf). Quem teve o binário lido e deu outro hash não entra.
  const c = lista.find((d) => d && !d.sha256 && !comBinarioLocal.has(d.id) && tituloParecido(d.titulo, titulo));
  if (c) return { tipo: "sugestao", doc: c, calculados, descartados, semBinarioLocal };
  return { tipo: "nenhum", calculados, descartados, semBinarioLocal };
}

export const tituloDoArquivo = (nome) => String(nome || "").replace(/\.pdf$/i, "").trim() || "Documento";

// Fluxo completo. `confirmarSugestao(doc)` → Promise<boolean>. `extrair(bytes, nome)` → { paginas, numPaginas }.
// Devolve { acao: "vinculou" | "criou", doc, motivo, semCopia, semHash, tamanho, busca }.
export async function anexarPdf({ file, store, topicoId = null, tetos = tetosEfetivos(), confirmarSugestao, extrair }) {
  const buf = await file.arrayBuffer(); // a única leitura do arquivo
  const tamanho = buf.byteLength;
  const semHash = tamanho > tetos.hash;
  const semCopia = tamanho > tetos.copia;
  const titulo = tituloDoArquivo(file.name);
  const hash = semHash ? null : await sha256Hex(buf);
  const docs = () => store.get().documentos || [];
  if (hash) {
    const a = docs().find((d) => d.sha256 === hash);
    if (a) return { acao: "vinculou", doc: a, motivo: "hash", semCopia, semHash, tamanho, busca: { calculados: [], descartados: [] } };
  }
  const pdfData = semCopia ? null : await dataUrlDeBytes(buf);
  const { paginas, numPaginas } = await extrair(new Uint8Array(buf), file.name);
  const nPag = Number(numPaginas) || (Array.isArray(paginas) ? paginas.length : null) || null;
  let busca = { calculados: [], descartados: [] };
  if (hash) {
    busca = await procurarDuplicado({
      hash, nPaginas: nPag, titulo, docs: docs(),
      podeTerPdf: (d) => store.temPdfDoc(d),
      hashDoGuardado: async (d) => { const { pdfData: dd } = await store.binarioDoc(d.id); return dd ? sha256Hex(bytesDeDataUrl(dd)) : null; },
    });
    if (busca.tipo === "hash-antigo") {
      store.marcarHashDocumento(busca.doc.id, hash);
      return { acao: "vinculou", doc: busca.doc, motivo: "hash-antigo", semCopia, semHash, tamanho, busca };
    }
    if (busca.tipo === "sugestao" && confirmarSugestao && (await confirmarSugestao(busca.doc))) {
      return { acao: "vinculou", doc: busca.doc, motivo: "sugestao", semCopia, semHash, tamanho, busca };
    }
  }
  const pags = (paginas || []).map((p) => ({ n: p.n, texto: p.texto || "", vazia: !!p.vazia, temImagem: !!p.temImagem }));
  const doc = store.addDocumento({ titulo, origem: "pdf", pdfData, paginas: pags, topicoId: topicoId || null, sha256: hash, pdfNaoGuardado: semCopia ? "grande" : null });
  return { acao: "criou", doc, motivo: busca.tipo === "sugestao" ? "sugestao-recusada" : "novo", semCopia, semHash, tamanho, busca };
}

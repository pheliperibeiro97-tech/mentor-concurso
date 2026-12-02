// LEITOR DE ZIP mínimo (v0.24l), comum ao .docx, .xlsx e .pptx (todos são zip de XML).
// Sem dependência: diretório central → cabeçalho local → dados, com o DecompressionStream nativo
// ("deflate-raw"; WebView2/Chromium e Safari 16.4+). Nada sai do aparelho.
// Erros com `code`: ZIP_INVALIDO (não é zip ou está cortado), ZIP_COMPRESSAO (método não suportado),
// ZIP_EXPANSAO (descompactado passaria do limite).
//
// LIMITES DE DESCOMPRESSÃO (v0.24l): um zip pequeno pode se expandir em gigabytes («zip bomb»). O
// tamanho que o zip DECLARA não é confiável (pode mentir), então os bytes são CONTADOS durante a
// descompressão, pedaço a pedaço: passou do limite da parte interna ou do total do arquivo, a
// leitura para ali, antes de guardar o resto na memória, com uma mensagem clara.
export const LIMITES_PADRAO = { entrada: 48 * 1024 * 1024, arquivo: 128 * 1024 * 1024 };
const MB = (n) => `${Math.round(n / 1048576)} MB`;

function erro(code, msg) { const e = new Error(msg); e.code = code; return e; }

function erroExpansao(qual, limites) {
  return erro("ZIP_EXPANSAO", qual === "entrada"
    ? `O arquivo se expande demais ao abrir (uma parte interna passa de ${MB(limites.entrada)}): não foi lido, para não travar o app. Divida-o ou salve só as abas/slides de que precisa.`
    : `O arquivo se expande demais ao abrir (mais de ${MB(limites.arquivo)} no total): não foi lido, para não travar o app. Divida-o ou salve só as abas/slides de que precisa.`);
}

// Descompacta contando os bytes; `conta.total` é o acumulado do arquivo inteiro.
async function inflarRaw(bytes, limites, conta) {
  const ds = new DecompressionStream("deflate-raw");
  const leitor = new Blob([bytes]).stream().pipeThrough(ds).getReader();
  const pedacos = [];
  let n = 0;
  try {
    for (;;) {
      let r;
      try { r = await leitor.read(); } catch (_) { throw erro("ZIP_INVALIDO", "O arquivo está corrompido (dados compactados ilegíveis)."); }
      if (r.done) break;
      n += r.value.length;
      conta.total += r.value.length;
      if (n > limites.entrada) throw erroExpansao("entrada", limites);
      if (conta.total > limites.arquivo) throw erroExpansao("arquivo", limites);
      pedacos.push(r.value);
    }
  } catch (e) {
    try { await leitor.cancel(); } catch (_) { /* já fechado */ }
    throw e;
  }
  const out = new Uint8Array(n);
  let p = 0;
  for (const x of pedacos) { out.set(x, p); p += x.length; }
  return out;
}

// Abre o zip e devolve { nomes, tem(nome), tamanho(nome), lerBytes(nome), ler(nome) → texto | null }.
// `opts.limites` (testes): { entrada, arquivo } em bytes.
export function abrirZip(buf, opts = {}) {
  const limites = { ...LIMITES_PADRAO, ...(opts.limites || {}) };
  const conta = { total: 0 };
  if (!buf || buf.byteLength < 22) throw erro("ZIP_INVALIDO", "Arquivo vazio ou cortado.");
  const dv = new DataView(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw erro("ZIP_INVALIDO", "O arquivo não é um documento do Office válido (zip não reconhecido).");
  const total = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  const entradas = new Map();
  for (let k = 0; k < total; k++) {
    if (p + 46 > buf.byteLength || dv.getUint32(p, true) !== 0x02014b50) throw erro("ZIP_INVALIDO", "O arquivo está corrompido (índice interno incompleto).");
    const metodo = dv.getUint16(p + 10, true);
    const tamComp = dv.getUint32(p + 20, true);
    const tam = dv.getUint32(p + 24, true);
    const nLen = dv.getUint16(p + 28, true), xLen = dv.getUint16(p + 30, true), cLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const nome = dec.decode(new Uint8Array(buf, p + 46, nLen));
    entradas.set(nome, { metodo, tamComp, tam, local });
    p += 46 + nLen + xLen + cLen;
  }
  const cache = new Map();
  async function bytesDe(nome) {
    const e = entradas.get(nome);
    if (!e) return null;
    if (e.local + 30 > buf.byteLength || dv.getUint32(e.local, true) !== 0x04034b50) throw erro("ZIP_INVALIDO", "O arquivo está corrompido.");
    const lnLen = dv.getUint16(e.local + 26, true), lxLen = dv.getUint16(e.local + 28, true);
    const ini = e.local + 30 + lnLen + lxLen;
    if (ini + e.tamComp > buf.byteLength) throw erro("ZIP_INVALIDO", "O arquivo está cortado (download incompleto?).");
    const dados = new Uint8Array(buf, ini, e.tamComp);
    let bytes;
    if (e.metodo === 0) {
      // guardado sem compressão: o tamanho é o real; conta do mesmo jeito
      conta.total += dados.length;
      if (dados.length > limites.entrada) throw erroExpansao("entrada", limites);
      if (conta.total > limites.arquivo) throw erroExpansao("arquivo", limites);
      bytes = dados;
    } else if (e.metodo === 8) bytes = await inflarRaw(dados, limites, conta);
    else throw erro("ZIP_COMPRESSAO", "Compressão do arquivo não suportada.");
    return bytes;
  }
  return {
    nomes: [...entradas.keys()],
    tem: (nome) => entradas.has(nome),
    tamanho: (nome) => (entradas.get(nome) || {}).tam || 0,
    lerBytes: bytesDe, // imagens embutidas (v0.24l)
    async ler(nome) {
      if (cache.has(nome)) return cache.get(nome);
      const bytes = await bytesDe(nome);
      if (!bytes) return null;
      const txt = dec.decode(bytes);
      cache.set(nome, txt);
      return txt;
    },
  };
}

// Caminho de um alvo de relação (.rels) relativo à pasta da parte de origem.
export function resolverAlvo(base, alvo) {
  if (!alvo) return "";
  if (alvo.startsWith("/")) return alvo.slice(1);
  const partes = base.split("/").slice(0, -1);
  for (const s of alvo.split("/")) {
    if (s === "..") partes.pop();
    else if (s && s !== ".") partes.push(s);
  }
  return partes.join("/");
}

// Lê um .rels e devolve [{ id, tipo, alvo (caminho completo), externo }].
export async function lerRels(zip, parte) {
  const i = parte.lastIndexOf("/");
  const relsNome = `${parte.slice(0, i + 1)}_rels/${parte.slice(i + 1)}.rels`;
  const xml = await zip.ler(relsNome);
  if (!xml) return [];
  const doc = xmlDoc(xml);
  return [...doc.getElementsByTagName("Relationship")].map((r) => {
    const externo = r.getAttribute("TargetMode") === "External";
    return { id: r.getAttribute("Id"), tipo: (r.getAttribute("Type") || "").split("/").pop(), alvo: externo ? r.getAttribute("Target") : resolverAlvo(parte, r.getAttribute("Target")), externo };
  });
}

export function xmlDoc(xml) {
  let doc;
  // o navegador devolve <parsererror>; outros leitores (testes em node) lançam: os dois viram o mesmo erro
  try { doc = new DOMParser().parseFromString(xml, "application/xml"); } catch (_) { throw erro("ZIP_INVALIDO", "O arquivo está corrompido (XML interno ilegível)."); }
  if (doc.getElementsByTagName("parsererror").length) throw erro("ZIP_INVALIDO", "O arquivo está corrompido (XML interno ilegível).");
  return doc;
}

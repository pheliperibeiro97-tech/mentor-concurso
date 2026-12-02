// LEITOR DE .DOCX (v0.24) — sem dependência: o .docx é um zip; lemos o diretório central, tiramos
// `word/document.xml` com o DecompressionStream nativo ("deflate-raw", WebView2/Chromium e Safari
// 16.4+) e convertemos parágrafos, títulos, listas e TABELAS. Imagens e caixas de texto ficam de
// fora (o texto delas não é extraído). Nada sai do aparelho.

async function inflarRaw(bytes) {
  const ds = new DecompressionStream("deflate-raw");
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Lê um arquivo do zip pelo nome (diretório central → cabeçalho local → dados).
async function lerDoZip(buf, nome) {
  const dv = new DataView(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("Arquivo .docx inválido (não é um zip).");
  const total = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  for (let k = 0; k < total; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const metodo = dv.getUint16(p + 10, true);
    const tamComp = dv.getUint32(p + 20, true);
    const nLen = dv.getUint16(p + 28, true), xLen = dv.getUint16(p + 30, true), cLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const n = dec.decode(new Uint8Array(buf, p + 46, nLen));
    if (n === nome) {
      const lnLen = dv.getUint16(local + 26, true), lxLen = dv.getUint16(local + 28, true);
      const ini = local + 30 + lnLen + lxLen;
      const dados = new Uint8Array(buf, ini, tamComp);
      const bytes = metodo === 0 ? dados : metodo === 8 ? await inflarRaw(dados) : null;
      if (!bytes) throw new Error("Compressão do .docx não suportada.");
      return dec.decode(bytes);
    }
    p += 46 + nLen + xLen + cLen;
  }
  throw new Error("O .docx não tem o conteúdo principal (word/document.xml).");
}

const escH = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Converte o XML do Word em blocos: { tipo: "p"|"h1".."h3"|"li"|"tabela", texto, linhas }.
function blocosDoXml(xml) {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const corpo = doc.getElementsByTagNameNS(W, "body")[0];
  if (!corpo) return [];
  const textoDe = (el) => {
    let t = "";
    const andar = (n) => {
      for (const c of n.childNodes) {
        if (c.nodeType !== 1) continue;
        if (c.namespaceURI === W && c.localName === "t") t += c.textContent;
        else if (c.namespaceURI === W && c.localName === "tab") t += "\t";
        else if (c.namespaceURI === W && (c.localName === "br" || c.localName === "cr")) t += "\n";
        else andar(c);
      }
    };
    andar(el);
    return t;
  };
  const blocos = [];
  for (const el of corpo.childNodes) {
    if (el.nodeType !== 1 || el.namespaceURI !== W) continue;
    if (el.localName === "p") {
      const estilo = (el.getElementsByTagNameNS(W, "pStyle")[0] || { getAttributeNS: () => "" }).getAttributeNS(W, "val") || "";
      const lista = el.getElementsByTagNameNS(W, "numPr").length > 0;
      const m = /^(Heading|Ttulo|Título|Titulo)\s*([1-3])/i.exec(estilo);
      const tipo = m ? "h" + m[2] : lista ? "li" : "p";
      blocos.push({ tipo, texto: textoDe(el) });
    } else if (el.localName === "tbl") {
      const linhas = [];
      for (const tr of el.getElementsByTagNameNS(W, "tr")) linhas.push([...tr.getElementsByTagNameNS(W, "tc")].map((tc) => [...tc.getElementsByTagNameNS(W, "p")].map(textoDe).join("\n").trim()));
      blocos.push({ tipo: "tabela", linhas });
    }
  }
  return blocos;
}

export function ehDocx(file) {
  return /\.docx$/i.test((file && file.name) || "") || (file && file.type) === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
}

export async function docxParaTexto(file) {
  const blocos = blocosDoXml(await lerDoZip(await file.arrayBuffer(), "word/document.xml"));
  return blocos
    .map((b) => (b.tipo === "tabela" ? b.linhas.map((l) => l.join("\t")).join("\n") : b.tipo === "li" ? "- " + b.texto : b.texto))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function docxParaHTML(file) {
  const blocos = blocosDoXml(await lerDoZip(await file.arrayBuffer(), "word/document.xml"));
  let html = "", lista = false;
  for (const b of blocos) {
    if (b.tipo !== "li" && lista) { html += "</ul>"; lista = false; }
    if (b.tipo === "li") { if (!lista) { html += "<ul>"; lista = true; } html += `<li>${escH(b.texto)}</li>`; }
    else if (b.tipo === "tabela") html += `<table class="rt-tabela"><tbody>${b.linhas.map((l, i) => `<tr>${l.map((c) => (i === 0 ? `<th>${escH(c)}</th>` : `<td>${escH(c)}</td>`)).join("")}</tr>`).join("")}</tbody></table>`;
    else if (b.texto.trim()) html += `<${b.tipo}>${escH(b.texto).replace(/\n/g, "<br>")}</${b.tipo}>`;
  }
  if (lista) html += "</ul>";
  return html;
}

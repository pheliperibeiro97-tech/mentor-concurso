// LEITOR DE .DOCX (v0.24) — sem dependência: o .docx é um zip (lido por zip.js); tiramos
// `word/document.xml` e convertemos parágrafos, títulos, listas e TABELAS. Imagens e caixas de texto ficam de
// fora (o texto delas não é extraído). Nada sai do aparelho.

import { abrirZip } from "./zip.js";

// Lê word/document.xml (o zip comum está em zip.js) e, quando existem, os estilos e a numeração
// (Etapa 4, M7: é deles que vem o tipo de lista — marcadores ou numerada).
async function lerDoZip(buf) {
  const zip = abrirZip(buf);
  const doc = await zip.ler("word/document.xml");
  if (doc == null) throw new Error("O .docx não tem o conteúdo principal (word/document.xml).");
  const opcional = async (n) => { try { return await zip.ler(n); } catch (_) { return null; } };
  return { doc, estilos: await opcional("word/styles.xml"), numeracao: await opcional("word/numbering.xml") };
}

const escH = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const valW = (el) => (el ? el.getAttributeNS(W, "val") || el.getAttribute("w:val") || "" : "");
const filhoW = (el, nome) => { for (const c of Array.from(el ? el.childNodes : [])) if (c.nodeType === 1 && c.namespaceURI === W && c.localName === nome) return c; return null; };

// Etapa 4 (M7): tipo de lista de cada numeração. numId → abstractNum → formato do nível
// («bullet» é marcador; decimal, letras e romanos são numerada).
function formatosDaNumeracao(xml) {
  const fmt = new Map();
  if (!xml) return fmt;
  const d = new DOMParser().parseFromString(xml, "application/xml");
  const abstratos = new Map();
  for (const a of Array.from(d.getElementsByTagNameNS(W, "abstractNum"))) {
    const niveis = new Map();
    for (const l of Array.from(a.getElementsByTagNameNS(W, "lvl"))) niveis.set(l.getAttributeNS(W, "ilvl") || l.getAttribute("w:ilvl") || "0", valW(filhoW(l, "numFmt")));
    abstratos.set(a.getAttributeNS(W, "abstractNumId") || a.getAttribute("w:abstractNumId"), niveis);
  }
  for (const n of Array.from(d.getElementsByTagNameNS(W, "num"))) {
    const id = n.getAttributeNS(W, "numId") || n.getAttribute("w:numId");
    const ab = abstratos.get(valW(filhoW(n, "abstractNumId")));
    if (id && ab) fmt.set(id, ab);
  }
  return fmt;
}
// Estilo de parágrafo → numeração herdada (o «List Number» do Word guarda o numId no estilo, não
// no parágrafo).
function numeracaoDosEstilos(xml) {
  const m = new Map();
  if (!xml) return m;
  const d = new DOMParser().parseFromString(xml, "application/xml");
  for (const st of Array.from(d.getElementsByTagNameNS(W, "style"))) {
    const id = st.getAttributeNS(W, "styleId") || st.getAttribute("w:styleId");
    const ppr = filhoW(st, "pPr");
    const np = ppr && filhoW(ppr, "numPr");
    const numId = np ? valW(filhoW(np, "numId")) : "";
    if (id) m.set(id, { numId, ilvl: np ? valW(filhoW(np, "ilvl")) || "0" : "0", base: valW(filhoW(st, "basedOn")) });
  }
  return m;
}
// Sem numbering.xml (ou numId desconhecido): o nome do estilo decide.
const ESTILO_NUMERADA = /^(List ?Number|ListaNumerada|Numerada)/i;
const ESTILO_MARCADOR = /^(List ?Bullet|ListaComMarcadores|Commarcadores|Marcador)/i;

// Converte o XML do Word em blocos: { tipo: "p"|"h1".."h3"|"li"|"tabela", lista: "ul"|"ol", texto, linhas }.
function blocosDoXml({ doc: xml, estilos, numeracao }) {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const formatos = formatosDaNumeracao(numeracao);
  const doEstilo = numeracaoDosEstilos(estilos);
  const tipoLista = (estilo, numPr) => {
    let numId = numPr ? valW(filhoW(numPr, "numId")) : "";
    let ilvl = numPr ? valW(filhoW(numPr, "ilvl")) || "0" : "0";
    for (let e = estilo, i = 0; !numId && e && i < 8; i++) { const st = doEstilo.get(e); if (!st) break; if (st.numId) { numId = st.numId; ilvl = numPr ? ilvl : st.ilvl; } e = st.base; }
    if (numId === "0") return null; // numId 0 = «sem numeração» explícito
    const f = numId && formatos.get(numId);
    if (f) { const v = f.get(ilvl) || f.get("0") || ""; return v === "bullet" || v === "none" ? "ul" : "ol"; }
    if (ESTILO_NUMERADA.test(estilo)) return "ol";
    if (ESTILO_MARCADOR.test(estilo)) return "ul";
    return numId ? "ul" : null;
  };
  const corpo = doc.getElementsByTagNameNS(W, "body")[0];
  if (!corpo) return [];
  const textoDe = (el) => {
    let t = "";
    const andar = (n) => {
      for (const c of Array.from(n.childNodes)) {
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
  for (const el of Array.from(corpo.childNodes)) {
    if (el.nodeType !== 1 || el.namespaceURI !== W) continue;
    if (el.localName === "p") {
      const ppr = filhoW(el, "pPr");
      const estilo = valW(ppr && filhoW(ppr, "pStyle"));
      const m = /^(Heading|Ttulo|Título|Titulo)\s*([1-3])/i.exec(estilo);
      const lista = m ? null : tipoLista(estilo, ppr && filhoW(ppr, "numPr"));
      const tipo = m ? "h" + m[2] : lista ? "li" : "p";
      blocos.push(lista ? { tipo, lista, texto: textoDe(el) } : { tipo, texto: textoDe(el) });
    } else if (el.localName === "tbl") {
      const linhas = [];
      for (const tr of Array.from(el.getElementsByTagNameNS(W, "tr"))) linhas.push(Array.from(tr.getElementsByTagNameNS(W, "tc")).map((tc) => Array.from(tc.getElementsByTagNameNS(W, "p")).map(textoDe).join("\n").trim()));
      blocos.push({ tipo: "tabela", linhas });
    }
  }
  return blocos;
}

export function ehDocx(file) {
  return /\.docx$/i.test((file && file.name) || "") || (file && file.type) === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
}

export async function docxParaTexto(file) {
  const blocos = blocosDoXml(await lerDoZip(await file.arrayBuffer()));
  let n = 0;
  return blocos
    .map((b) => { if (b.tipo !== "li" || b.lista !== "ol") n = 0; return b.tipo === "tabela" ? b.linhas.map((l) => l.join("\t")).join("\n") : b.tipo === "li" ? (b.lista === "ol" ? `${++n}. ` : "- ") + b.texto : b.texto; })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// `file`: um File/Blob ou os bytes (ArrayBuffer) já lidos.
export async function docxParaHTML(file) {
  const buf = file instanceof ArrayBuffer ? file : await file.arrayBuffer();
  const blocos = blocosDoXml(await lerDoZip(buf));
  let html = "", lista = null;
  for (const b of blocos) {
    if (lista && (b.tipo !== "li" || b.lista !== lista)) { html += `</${lista}>`; lista = null; }
    if (b.tipo === "li") { if (!lista) { lista = b.lista; html += `<${lista}>`; } html += `<li>${escH(b.texto)}</li>`; }
    else if (b.tipo === "tabela") html += `<table class="rt-tabela"><tbody>${b.linhas.map((l, i) => `<tr>${l.map((c) => (i === 0 ? `<th>${escH(c)}</th>` : `<td>${escH(c)}</td>`)).join("")}</tr>`).join("")}</tbody></table>`;
    else if (b.texto.trim()) html += `<${b.tipo}>${escH(b.texto).replace(/\n/g, "<br>")}</${b.tipo}>`;
  }
  if (lista) html += `</${lista}>`;
  return html;
}

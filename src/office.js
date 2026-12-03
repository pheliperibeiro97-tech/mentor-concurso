// PLANILHAS E APRESENTAÇÕES como FONTES (v0.24l): .xlsx/.xlsm, .csv/.tsv e .pptx, lidos no
// aparelho (sem IA e sem rede), para «Gerar › Várias fontes».
//
// Proveniência: cada seção sabe de onde veio («Notas.xlsx · aba «Março»», «Aula.pptx · slide 4»)
// e cada linha da planilha leva o seu número, para o trecho dizer «linhas 12–40».
//
// O que NÃO é interpretado, e por isso vira AVISO para o usuário (nada some em silêncio):
// - fórmulas: usamos o resultado que o próprio Excel salvou no arquivo; o app não recalcula.
//   Fórmula sem resultado salvo fica em branco e é contada;
// - gráficos, SmartArt, objetos incorporados e comentários: não são lidos;
// - IMAGENS embutidas: listadas em `imagens` ([{ alvo, local }]) com `lerImagem(alvo)`; quem lê o
//   texto delas é a IA (leitura-fontes.js). Sem IA, o aviso diz que não foram lidas;
// - células com erro (#DIV/0!, #REF!…): copiadas como estão, e contadas;
// - limite de tamanho: o que passar do limite fica de fora, e o aviso diz até onde foi lido.
//
// Formato de saída: { secoes: [{ rotulo, itens: [{ ref, texto }], unidade }], avisos: [texto], resumo,
//   imagens, lerImagem, soImagem (slides sem texto mas com imagem) }.
import { abrirZip, lerRels, xmlDoc } from "./zip.js";

export const MAX_BYTES = 40 * 1024 * 1024; // 40 MB por arquivo
export const MAX_CARACTERES = 2000000; // texto extraído por arquivo

const NS = {
  S: "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
  R: "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  P: "http://schemas.openxmlformats.org/presentationml/2006/main",
  A: "http://schemas.openxmlformats.org/drawingml/2006/main",
};

function erro(code, msg) { const e = new Error(msg); e.code = code; return e; }
const ext = (f) => (/\.([a-z0-9]+)$/i.exec((f && f.name) || "") || [])[1]?.toLowerCase() || "";

export function ehPlanilha(f) { return ["xlsx", "xlsm"].includes(ext(f)); }
export function ehCSV(f) { return ["csv", "tsv"].includes(ext(f)) || (f && f.type) === "text/csv"; }
export function ehApresentacao(f) { return ext(f) === "pptx"; }
export function ehFormatoOffice(f) { return ehPlanilha(f) || ehCSV(f) || ehApresentacao(f); }
// Formatos antigos (binários): não são lidos; a mensagem diz como converter.
export function formatoAntigo(f) { return { xls: ".xlsx", ppt: ".pptx", doc: ".docx" }[ext(f)] || null; }

export async function lerOffice(file) {
  if (!file) throw erro("ARQ_INVALIDO", "Arquivo não informado.");
  if (file.size === 0) throw erro("ARQ_VAZIO", "O arquivo chegou vazio (0 bytes). Se ele está no OneDrive ou em outra nuvem só on-line, baixe-o antes (botão direito › «Sempre manter neste dispositivo») ou espere o download e tente de novo.");
  if (file.size > MAX_BYTES) throw erro("ARQ_GRANDE", `O arquivo tem ${(file.size / 1048576).toFixed(1).replace(".", ",")} MB; o limite é ${MAX_BYTES / 1048576} MB. Divida-o ou salve só as abas/slides de que precisa.`);
  if (ehCSV(file)) return lerCSV(file);
  const buf = await file.arrayBuffer();
  if (ehPlanilha(file)) return lerXlsx(buf, file.name);
  if (ehApresentacao(file)) return lerPptx(buf, file.name);
  throw erro("ARQ_INVALIDO", "Formato não reconhecido.");
}

// ---------------------------------------------------------------- utilidades comuns
const fmtNum = (n) => String(Number(Number(n).toPrecision(12))).replace(".", ",");
const pad = (x) => String(x).padStart(2, "0");
function letraColuna(i) { let s = ""; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
function indiceColuna(ref) { const m = /^([A-Z]+)/.exec(ref || ""); if (!m) return -1; let n = 0; for (const c of m[1]) n = n * 26 + (c.charCodeAt(0) - 64); return n - 1; }
const limpo = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim();
function plural(n, s, p) { return `${n.toLocaleString("pt-BR")} ${n === 1 ? s : p}`; }
function listaPT(xs) { return xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`; }

// Linhas de uma tabela → itens citáveis. Com cabeçalho, cada linha vira «Coluna: valor; …»
// (cada trecho se entende sozinho, mesmo cortado longe do cabeçalho); sem, «a | b | c».
function itensDaTabela(linhas) {
  const comDados = linhas.filter((l) => l.cels.some((c) => c !== ""));
  if (!comDados.length) return { itens: [], colunas: 0 };
  const largura = Math.max(...comDados.map((l) => { let k = l.cels.length; while (k > 0 && l.cels[k - 1] === "") k--; return k; }));
  const cab = comDados[0];
  const nomes = cab.cels.slice(0, largura);
  const ehCab = comDados.length > 1 && nomes.filter(Boolean).length >= Math.min(2, largura) && nomes.every((c) => c === "" || (!/^-?[\d.,%R$\s]+$/.test(c) && c.length <= 80)) && new Set(nomes.filter(Boolean)).size === nomes.filter(Boolean).length;
  const itens = [];
  if (ehCab) {
    itens.push({ ref: cab.n, texto: `Colunas: ${nomes.map((c, i) => c || `Coluna ${letraColuna(i)}`).join(" | ")}` });
    for (const l of comDados.slice(1)) {
      const pares = [];
      for (let i = 0; i < Math.max(largura, l.cels.length); i++) if (l.cels[i] !== "" && l.cels[i] != null) pares.push(`${nomes[i] || `Coluna ${letraColuna(i)}`}: ${l.cels[i]}`);
      itens.push({ ref: l.n, texto: `Linha ${l.n} · ${pares.join("; ")}` });
    }
  } else {
    for (const l of comDados) {
      let k = l.cels.length; while (k > 0 && l.cels[k - 1] === "") k--;
      itens.push({ ref: l.n, texto: `Linha ${l.n}: ${l.cels.slice(0, k).join(" | ")}` });
    }
  }
  return { itens, colunas: largura };
}

// ---------------------------------------------------------------- CSV / TSV
function decodificar(buf) {
  try { return { txt: new TextDecoder("utf-8", { fatal: true }).decode(buf), cod: "UTF-8" }; }
  catch (_) { return { txt: new TextDecoder("windows-1252").decode(buf), cod: "Windows-1252" }; }
}
function detectarSeparador(txt, nomeArq) {
  if (/\.tsv$/i.test(nomeArq)) return "\t";
  const amostra = txt.split(/\r?\n/).slice(0, 10).filter(Boolean);
  let melhor = ",", nota = -1;
  for (const sep of [";", ",", "\t", "|"]) {
    const contagens = amostra.map((l) => { let n = 0, q = false; for (const c of l) { if (c === '"') q = !q; else if (c === sep && !q) n++; } return n; });
    const min = Math.min(...contagens), max = Math.max(...contagens);
    const n = min > 0 ? min * 10 - (max - min) : 0;
    if (n > nota) { nota = n; melhor = sep; }
  }
  return melhor;
}
export function parseCSV(txt, sep) {
  const linhas = []; let cel = "", lin = [], q = false, n = 1, ini = 1, aberta = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (q) {
      if (c === '"') { if (txt[i + 1] === '"') { cel += '"'; i++; } else q = false; }
      else { if (c === "\n") n++; cel += c; }
      continue;
    }
    if (c === '"' && cel === "") { q = true; continue; }
    if (c === sep) { lin.push(cel); cel = ""; continue; }
    if (c === "\r") continue;
    if (c === "\n") { lin.push(cel); linhas.push({ n: ini, cels: lin.map(limpo) }); lin = []; cel = ""; n++; ini = n; continue; }
    cel += c;
  }
  if (q) aberta = true;
  if (cel !== "" || lin.length) { lin.push(cel); linhas.push({ n: ini, cels: lin.map(limpo) }); }
  return { linhas, aspasAbertas: aberta };
}
async function lerCSV(file) {
  const buf = await file.arrayBuffer();
  const { txt: bruto, cod } = decodificar(buf);
  const txt = bruto.replace(/^﻿/, "");
  const avisos = [];
  if (!txt.trim()) return { secoes: [], avisos: ["O arquivo não tem texto."], resumo: "vazio" };
  if (/\u0000/.test(txt.slice(0, 2000))) throw erro("ARQ_INVALIDO", "O arquivo não parece texto (CSV corrompido ou de outro formato).");
  const sep = detectarSeparador(txt, file.name);
  const { linhas, aspasAbertas } = parseCSV(txt, sep);
  if (aspasAbertas) avisos.push("Há aspas abertas sem fechamento perto do fim: o restante foi lido como uma célula só. Confira o arquivo.");
  if (cod !== "UTF-8") avisos.push(`Texto lido como ${cod} (o arquivo não estava em UTF-8). Se algum acento saiu trocado, salve como «CSV UTF-8».`);
  const { itens, corte } = cortar(itensDaTabela(linhas).itens);
  if (corte) avisos.push(`Arquivo grande: li até a linha ${corte.ate} (limite de ${MAX_CARACTERES.toLocaleString("pt-BR")} caracteres por arquivo); ${plural(corte.fora, "linha ficou", "linhas ficaram")} de fora.`);
  const nomeSep = { ";": "ponto e vírgula", ",": "vírgula", "\t": "tabulação", "|": "barra vertical" }[sep];
  return { secoes: itens.length ? [{ rotulo: file.name, itens, unidade: "linhas" }] : [], avisos, resumo: `${plural(Math.max(0, itens.length - (itens[0] && /^Colunas:/.test(itens[0].texto) ? 1 : 0)), "linha", "linhas")} · separador: ${nomeSep}` };
}

// Corta os itens no limite de caracteres do arquivo (compartilhado entre as seções).
function cortar(itens, orc = { usado: 0 }) {
  const out = [];
  for (let i = 0; i < itens.length; i++) {
    const t = itens[i].texto.length + 1;
    if (orc.usado + t > MAX_CARACTERES) return { itens: out, corte: { ate: out.length ? out[out.length - 1].ref : 0, fora: itens.length - i } };
    orc.usado += t; out.push(itens[i]);
  }
  return { itens: out, corte: null };
}

// ---------------------------------------------------------------- XLSX
const DATAS_BUILTIN = new Set([14, 15, 16, 17, 22, 27, 30, 36, 45, 46, 47, 50, 57]);
function tipoFormato(id, codigo) {
  if (id === 9 || id === 10) return "pct";
  if ([18, 19, 20, 21, 45, 46, 47].includes(id)) return "hora";
  if (id === 22) return "datahora";
  if (DATAS_BUILTIN.has(id)) return "data";
  if (!codigo) return null;
  const c = codigo.replace(/"[^"]*"/g, "").replace(/\[[^\]]*\]/g, "").replace(/\\./g, "");
  if (/%/.test(c)) return "pct";
  const d = /[dy]/i.test(c), h = /[hs]/i.test(c);
  if (d && h) return "datahora";
  if (d || /m{3,}/i.test(c)) return "data";
  if (h) return "hora";
  return null;
}
function fmtSerial(n, tipo, base1904) {
  const dias = Number(n) + (base1904 ? 1462 : 0);
  const d = new Date(Math.round((dias - 25569) * 86400000));
  if (isNaN(d)) return fmtNum(n);
  const data = `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
  const hora = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  return tipo === "hora" ? hora : tipo === "datahora" ? `${data} ${hora}` : data;
}
const filhos = (el, ns, nome) => [...el.childNodes].filter((c) => c.nodeType === 1 && c.namespaceURI === ns && c.localName === nome);
const textoT = (el) => [...el.getElementsByTagNameNS(NS.S, "t")].filter((t) => !t.parentNode || t.parentNode.localName !== "rPh").map((t) => t.textContent).join("");

async function lerXlsx(buf, nomeArq) {
  const zip = abrirZip(buf);
  const wbXml = await zip.ler("xl/workbook.xml");
  if (!wbXml) throw erro("ARQ_INVALIDO", "Não é uma planilha do Excel válida (falta xl/workbook.xml).");
  const wb = xmlDoc(wbXml);
  // .xlsm: as macros ficam num binário à parte (vbaProject.bin). Nunca é aberto nem executado;
  // só os dados XML das células são lidos. Dizer isso evita a dúvida «rodou alguma coisa?».
  const temMacros = zip.nomes.some((n) => /vbaProject\.bin$/i.test(n));
  const base1904 = [...wb.getElementsByTagNameNS(NS.S, "workbookPr")].some((w) => /^(1|true)$/.test(w.getAttribute("date1904") || ""));
  const rels = await lerRels(zip, "xl/workbook.xml");
  const relPorId = new Map(rels.map((r) => [r.id, r]));
  // textos compartilhados
  const partilhados = [];
  const ssXml = await zip.ler("xl/sharedStrings.xml");
  if (ssXml) for (const si of xmlDoc(ssXml).getElementsByTagNameNS(NS.S, "si")) partilhados.push(textoT(si));
  // estilos → tipo de formato por índice de estilo
  const formatoPorEstilo = [];
  const stXml = await zip.ler("xl/styles.xml");
  if (stXml) {
    const st = xmlDoc(stXml);
    const codigos = new Map([...st.getElementsByTagNameNS(NS.S, "numFmt")].map((f) => [+f.getAttribute("numFmtId"), f.getAttribute("formatCode") || ""]));
    const cellXfs = st.getElementsByTagNameNS(NS.S, "cellXfs")[0];
    if (cellXfs) for (const xf of filhos(cellXfs, NS.S, "xf")) { const id = +(xf.getAttribute("numFmtId") || 0); formatoPorEstilo.push(tipoFormato(id, codigos.get(id))); }
  }
  const secoes = [], avisos = [], orc = { usado: 0 }, imagensArq = [];
  const cont = { formulas: 0, semResultado: 0, erros: new Map(), abas: 0, linhas: 0 };
  const abas = [...wb.getElementsByTagNameNS(NS.S, "sheet")];
  for (const aba of abas) {
    const nome = aba.getAttribute("name") || "Sem nome";
    const rel = relPorId.get(aba.getAttributeNS(NS.R, "id"));
    const oculta = /hidden/i.test(aba.getAttribute("state") || "");
    if (!rel || rel.externo) { avisos.push(`Aba «${nome}»: não encontrada dentro do arquivo.`); continue; }
    if (/chartsheet/i.test(rel.alvo) || rel.tipo === "chartsheet") { avisos.push(`Aba «${nome}» é só um gráfico: não lida (gráficos não são interpretados).`); continue; }
    const xml = await zip.ler(rel.alvo);
    if (!xml) { avisos.push(`Aba «${nome}»: conteúdo ausente no arquivo.`); continue; }
    const doc = xmlDoc(xml);
    const linhas = [];
    for (const row of doc.getElementsByTagNameNS(NS.S, "row")) {
      const n = +(row.getAttribute("r") || linhas.length + 1);
      const cels = [];
      let pos = 0;
      for (const c of filhos(row, NS.S, "c")) {
        const ix = c.getAttribute("r") ? indiceColuna(c.getAttribute("r")) : pos;
        pos = ix + 1;
        const t = c.getAttribute("t") || "n";
        const f = filhos(c, NS.S, "f")[0];
        const vEl = filhos(c, NS.S, "v")[0];
        const v = vEl ? vEl.textContent : null;
        let txt = "";
        if (f) { cont.formulas++; if (v == null && t !== "inlineStr") cont.semResultado++; }
        if (t === "s") txt = v != null ? partilhados[+v] ?? "" : "";
        else if (t === "inlineStr") { const is = filhos(c, NS.S, "is")[0]; txt = is ? textoT(is) : ""; }
        else if (t === "b") txt = v == null ? "" : v === "1" ? "VERDADEIRO" : "FALSO";
        else if (t === "e") { txt = v || "#ERRO"; cont.erros.set(txt, (cont.erros.get(txt) || 0) + 1); }
        else if (t === "str") txt = v || "";
        else if (t === "d") txt = v ? v.slice(0, 10).split("-").reverse().join("/") : "";
        else if (v != null && v !== "") {
          const tipo = formatoPorEstilo[+(c.getAttribute("s") || 0)] || null;
          txt = tipo === "pct" ? fmtNum(Number(v) * 100) + "%" : tipo ? fmtSerial(v, tipo, base1904) : fmtNum(v);
        }
        while (cels.length < ix) cels.push("");
        cels[ix] = limpo(txt);
      }
      linhas.push({ n, cels });
    }
    // gráficos, imagens e comentários presos à aba
    const relsAba = await lerRels(zip, rel.alvo);
    let graficos = 0, comentarios = false;
    for (const r of relsAba) {
      if (r.tipo === "drawing") {
        const dx = await zip.ler(r.alvo);
        if (dx) {
          // pelo XML (o prefixo «xdr:» é opcional e muda de programa para programa)
          const dd = xmlDoc(dx);
          graficos += [...dd.getElementsByTagNameNS(NS.A, "graphicData")].filter((g) => /\/chart$/.test(g.getAttribute("uri") || "")).length;
        }
        for (const ri of await lerRels(zip, r.alvo)) if (ri.tipo === "image" && !ri.externo) imagensArq.push({ alvo: ri.alvo, local: `aba «${nome}»` });
      }
      if (r.tipo === "comments" || r.tipo === "threadedComment") comentarios = true;
    }
    const naoLidos = [];
    if (graficos) naoLidos.push(plural(graficos, "gráfico", "gráficos"));
    if (comentarios) naoLidos.push("comentários");
    if (naoLidos.length) avisos.push(`Aba «${nome}»: ${listaPT(naoLidos)} não ${naoLidos.length > 1 || graficos > 1 || comentarios ? "lidos" : "lido"}.`);
    const { itens: todos } = itensDaTabela(linhas);
    if (!todos.length) { avisos.push(`Aba «${nome}»: vazia.`); continue; }
    const { itens, corte } = cortar(todos, orc);
    if (corte) avisos.push(`Aba «${nome}»: li até a linha ${corte.ate}; ${plural(corte.fora, "linha ficou", "linhas ficaram")} de fora (limite de ${MAX_CARACTERES.toLocaleString("pt-BR")} caracteres por arquivo).`);
    if (!itens.length) continue;
    cont.abas++; cont.linhas += itens.filter((i) => /^Linha /.test(i.texto)).length;
    secoes.push({ rotulo: `${nomeArq} · aba «${nome}»${oculta ? " (oculta)" : ""}`, itens, unidade: "linhas" });
  }
  if (cont.formulas) avisos.unshift(`${plural(cont.formulas, "fórmula", "fórmulas")}: usado o resultado salvo no arquivo (o app não recalcula)${cont.semResultado ? `; ${cont.semResultado} sem resultado ${cont.semResultado === 1 ? "ficou" : "ficaram"} em branco` : ""}.`);
  if (temMacros) avisos.unshift("Este arquivo tem macros: foram ignoradas. O app só lê os dados das células e nunca executa macros.");
  if (cont.erros.size) avisos.push(`Células com erro copiadas como estão: ${[...cont.erros].map(([e, n]) => `${e} ×${n}`).join(", ")}.`);
  if (abas.length && !secoes.length && !avisos.some((a) => /: vazia\.|só um gráfico/.test(a))) avisos.push("Nenhuma aba com dados.");
  return { secoes, avisos, resumo: `${plural(cont.abas, "aba", "abas")} · ${plural(cont.linhas, "linha", "linhas")}`, imagens: imagensArq, lerImagem: (a) => zip.lerBytes(a), soImagem: [] };
}

// ---------------------------------------------------------------- PPTX
function textoParagrafo(p) {
  let t = "";
  const andar = (n) => {
    for (const c of n.childNodes) {
      if (c.nodeType !== 1) continue;
      if (c.namespaceURI === NS.A && c.localName === "t") t += c.textContent;
      else if (c.namespaceURI === NS.A && c.localName === "br") t += " ";
      else andar(c);
    }
  };
  andar(p);
  return limpo(t);
}
function paragrafos(txBody) {
  return filhos(txBody, NS.A, "p").map((p) => {
    const ppr = filhos(p, NS.A, "pPr")[0];
    const nivel = ppr ? +(ppr.getAttribute("lvl") || 0) : 0;
    const t = textoParagrafo(p);
    return t ? "  ".repeat(nivel) + t : "";
  }).filter(Boolean);
}
async function lerPptx(buf, nomeArq) {
  const zip = abrirZip(buf);
  const presXml = await zip.ler("ppt/presentation.xml");
  if (!presXml) throw erro("ARQ_INVALIDO", "Não é uma apresentação do PowerPoint válida (falta ppt/presentation.xml).");
  const pres = xmlDoc(presXml);
  const rels = await lerRels(zip, "ppt/presentation.xml");
  const relPorId = new Map(rels.map((r) => [r.id, r]));
  const ids = [...pres.getElementsByTagNameNS(NS.P, "sldId")];
  const secoes = [], avisos = [], orc = { usado: 0 };
  const falta = { graficos: [], smartart: [], objetos: [], semTexto: [], soImagem: [] };
  const imagensArq = [];
  let comNotas = 0;
  for (let k = 0; k < ids.length; k++) {
    const num = k + 1;
    const rel = relPorId.get(ids[k].getAttributeNS(NS.R, "id"));
    const xml = rel && (await zip.ler(rel.alvo));
    if (!xml) { avisos.push(`Slide ${num}: conteúdo ausente no arquivo.`); continue; }
    const doc = xmlDoc(xml);
    const oculto = (doc.documentElement.getAttribute("show") || "") === "0";
    const itens = [];
    const tabelas = [];
    let titulo = "", nImg = 0, nGraf = 0, nSmart = 0, nObj = 0;
    const andar = (el) => {
      for (const c of el.childNodes) {
        if (c.nodeType !== 1) continue;
        const ln = c.localName;
        if (c.namespaceURI === NS.P && ln === "grpSp") { andar(c); continue; }
        if (c.namespaceURI === NS.P && ln === "sp") {
          const ph = c.getElementsByTagNameNS(NS.P, "ph")[0];
          const tipo = ph ? ph.getAttribute("type") || "body" : "";
          if (["sldNum", "dt", "ftr"].includes(tipo)) continue;
          const tx = c.getElementsByTagNameNS(NS.P, "txBody")[0];
          if (!tx) continue;
          const ps = paragrafos(tx);
          if (!ps.length) continue;
          if ((tipo === "title" || tipo === "ctrTitle") && !titulo) titulo = ps.join(" ");
          else ps.forEach((t) => itens.push(t));
          continue;
        }
        if (c.namespaceURI === NS.P && ln === "pic") { nImg++; continue; }
        if (c.namespaceURI === NS.P && ln === "graphicFrame") {
          const gd = c.getElementsByTagNameNS(NS.A, "graphicData")[0];
          const uri = (gd && gd.getAttribute("uri")) || "";
          const tbl = c.getElementsByTagNameNS(NS.A, "tbl")[0];
          if (tbl) {
            const linhas = [...tbl.getElementsByTagNameNS(NS.A, "tr")].map((tr) => filhos(tr, NS.A, "tc").map((tc) => { const tb = tc.getElementsByTagNameNS(NS.A, "txBody")[0]; return tb ? paragrafos(tb).join(" ").trim() : ""; }));
            tabelas.push(linhas);
            itens.push(`Tabela ${tabelas.length}:`);
            linhas.filter((l) => l.some(Boolean)).forEach((l) => itens.push("  " + l.join(" | ")));
          } else if (/chart/i.test(uri)) nGraf++;
          else if (/diagram/i.test(uri)) nSmart++;
          else nObj++;
          continue;
        }
        if (c.namespaceURI === NS.P && (ln === "cxnSp")) continue;
        andar(c);
      }
    };
    const arvore = doc.getElementsByTagNameNS(NS.P, "spTree")[0];
    if (arvore) andar(arvore);
    // notas do apresentador
    const relsSlide = await lerRels(zip, rel.alvo);
    const relNota = relsSlide.find((r) => r.tipo === "notesSlide");
    if (relNota) {
      const nx = await zip.ler(relNota.alvo);
      if (nx) {
        const nd = xmlDoc(nx);
        const notas = [];
        for (const sp of nd.getElementsByTagNameNS(NS.P, "sp")) {
          const ph = sp.getElementsByTagNameNS(NS.P, "ph")[0];
          if (!ph || (ph.getAttribute("type") || "body") !== "body") continue;
          const tx = sp.getElementsByTagNameNS(NS.P, "txBody")[0];
          if (tx) notas.push(...paragrafos(tx));
        }
        if (notas.length) { comNotas++; itens.push(`Notas do apresentador: ${notas.map((n) => n.trim()).join(" ")}`); }
      }
    }
    const imgsSlide = relsSlide.filter((r) => r.tipo === "image" && !r.externo);
    imgsSlide.forEach((r) => imagensArq.push({ alvo: r.alvo, local: `slide ${num}` }));
    if (nGraf) falta.graficos.push(num);
    if (nSmart) falta.smartart.push(num);
    if (nObj) falta.objetos.push(num);
    if (!titulo && !itens.length) { (imgsSlide.length || nImg ? falta.soImagem : falta.semTexto).push(num); continue; }
    const todos = [...(titulo ? [{ ref: num, texto: `Título: ${titulo}` }] : []), ...itens.map((t) => ({ ref: num, texto: t }))];
    const { itens: cabem, corte } = cortar(todos, orc);
    if (corte) { avisos.push(`Arquivo grande: li até o slide ${num}; o restante ficou de fora (limite de ${MAX_CARACTERES.toLocaleString("pt-BR")} caracteres por arquivo).`); if (cabem.length) secoes.push({ rotulo: `${nomeArq} · slide ${num}${oculto ? " (oculto)" : ""}`, itens: cabem, unidade: "slide" }); break; }
    secoes.push({ rotulo: `${nomeArq} · slide ${num}${oculto ? " (oculto)" : ""}`, itens: cabem, unidade: "slide" });
  }
  const sl = (xs) => (xs.length === 1 ? `slide ${xs[0]}` : `slides ${listaPT(xs.map(String))}`);
  if (falta.graficos.length) avisos.push(`Gráficos não lidos (${sl(falta.graficos)}).`);
  if (falta.smartart.length) avisos.push(`SmartArt não lido (${sl(falta.smartart)}).`);
  if (falta.objetos.length) avisos.push(`Objetos incorporados não lidos (${sl(falta.objetos)}).`);
  if (falta.semTexto.length) avisos.push(`Sem texto: ${sl(falta.semTexto)}.`);
  return { secoes, avisos, resumo: `${plural(ids.length, "slide", "slides")}${comNotas ? ` · notas em ${comNotas}` : ""}`, imagens: imagensArq, lerImagem: (a) => zip.lerBytes(a), soImagem: falta.soImagem };
}

// ---------------------------------------------------------------- imagens do Word
// O texto do .docx sai por docx.js; aqui só a lista das imagens (para a IA ler o texto delas).
export async function imagensDocx(file) {
  const zip = abrirZip(await file.arrayBuffer());
  const rels = await lerRels(zip, "word/document.xml");
  return { imagens: rels.filter((r) => r.tipo === "image" && !r.externo).map((r) => ({ alvo: r.alvo, local: null })), lerImagem: (a) => zip.lerBytes(a) };
}

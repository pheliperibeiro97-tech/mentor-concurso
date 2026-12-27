// Busca da LETRA DA LEI na fonte oficial e leitura de cada formato (F76). Um endereço, uma saída:
// { norma, artigos }. O parser dos artigos é o de sempre (legis.js); aqui fica só o que muda por fonte:
//  - Planalto: página HTML em ISO-8859-1;
//  - Assembleia Legislativa de SP: HTML com a redação antiga riscada e notas de alteração em linha própria;
//  - Resoluções do TJSP: a página é um aplicativo; o texto vem da consulta pública dele, em JSON, com a versão
//    compilada e, abaixo, a original;
//  - Regimento Interno e Normas da CGJ: PDF, com notas de rodapé e texto quebrado em linhas.
import { buscarFonteOficial } from "./fonte-oficial.js";
import { parsearLeiHTML, parsearLeiTexto, TITULO_SOLTO, CATALOGO_LEIS } from "./legis.js";
import { enderecosDaLei } from "./leis-edital.js";

const falha = (msg, code, causa) => Object.assign(new Error(msg), { code, cause: causa });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// Baixa os bytes. Site oficial oscila: tenta 3 vezes antes de incomodar o aluno.
async function baixar(url) {
  let erro;
  for (let k = 0; k < 3; k++) {
    if (k) await espera(1200 * k);
    let r;
    try { r = await buscarFonteOficial(url); } catch (e) {
      erro = falha("Não consegui acessar o site oficial (sem internet ou o link mudou). Você pode colar o texto da lei.", "REDE", e);
      if (/não permitida/i.test(String((e && e.message) || e))) throw falha("Este site não está entre as fontes oficiais do Mentor. Cole o texto da lei na outra aba.", "FONTE", e);
      continue;
    }
    if (r.ok === false) {
      if (r.status === 403 && /não permitida/i.test(await r.text().catch(() => ""))) throw falha("Este site não está entre as fontes oficiais do Mentor. Cole o texto da lei na outra aba.", "FONTE");
      erro = falha(`O site oficial respondeu com erro (${r.status}). Confira o link ou cole o texto.`, "HTTP");
      if (r.status === 404) break;
      continue;
    }
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (bytes.length) return { bytes, tipo: (r.headers.get("content-type") || "").toLowerCase() };
    erro = falha("Recebi uma página vazia do site oficial. Confira o link.", "VAZIO");
  }
  throw erro;
}

function decodificar({ bytes, tipo }) {
  let cs = (tipo.match(/charset=([\w-]+)/) || [])[1] || (new TextDecoder("latin1").decode(bytes.slice(0, 4096)).match(/charset=["']?\s*([\w-]+)/i) || [])[1];
  cs = (cs || "windows-1252").toLowerCase();
  if (cs === "iso-8859-1") cs = "windows-1252";
  try { return new TextDecoder(cs).decode(bytes); } catch { return new TextDecoder("windows-1252").decode(bytes); }
}

// Resolução do TJSP: fica a versão «Compilada» (a página repete embaixo o texto «Original») e os títulos em
// maiúsculas sem número («DO PETICIONAMENTO») viram divisão da norma, em vez de colar no fim do artigo.
export function htmlDaResolucao(html) {
  const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
  const blocos = [...doc.body.querySelectorAll("p, div")].filter((b) => !b.querySelector("p, div"));
  const txt = (b) => b.textContent.replace(/\s+/g, " ").trim();
  if (blocos.slice(0, 8).some((b) => /^compilad[ao]$/i.test(txt(b)))) {
    const i = blocos.findIndex((b) => /^original$/i.test(txt(b)));
    if (i > 0) blocos.splice(i).forEach((b) => b.remove());
  }
  let anterior = "";
  for (const b of blocos) {
    const t = txt(b);
    if (!t) continue;
    if (/^\*/.test(t)) { b.remove(); continue; } // «*Regulamentação do disposto no § 2º: Vide Portaria…»
    if (/^(?:D[AEO]S?|DISPOSI[ÇC][ÕO]ES)\s/.test(t) && !/[a-zà-ÿ]/.test(t.replace(/\((?:as|os)\)/gi, "")) && !/[.;:]$/.test(t) && !/^(?:CAP|T[ÍI]T|SE[ÇC]|LIVRO)/.test(anterior)) b.textContent = TITULO_SOLTO + t;
    anterior = t;
  }
  return doc.body.innerHTML;
}

// PDF de norma → texto com um parágrafo por linha, como numa página. As notas (letra menor) saem; a linha
// quebrada volta a ser parágrafo pelo recuo; título de capítulo e seção fica numa linha, com o nome na outra.
export function textoDaLeiEmPdf(paginas) {
  const moda = (m) => [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const tam = new Map();
  for (const p of paginas) for (const i of p) if (i.s.trim()) { const k = Math.round(i.t * 2) / 2; tam.set(k, (tam.get(k) || 0) + i.s.length); }
  const corpo = moda(tam) || 11;
  const linhas = [];
  paginas.forEach((p) => {
    let l = null;
    for (const i of p) {
      if (i.s.trim() && i.t < corpo * 0.9 && !/^[ºo°ª]$/.test(i.s.trim())) continue; // o «º» sobrescrito fica
      if (!i.s.trim()) { if (l && Math.abs(l.y - i.y) <= 3) l.s += " "; continue; }
      if (!l || Math.abs(l.y - i.y) > 3) { l = { s: "", x: i.x, fim: i.x, y: i.y }; linhas.push(l); }
      else if (i.x - l.fim > corpo * 0.18 && !/\s$/.test(l.s)) l.s += " ";
      l.s += i.s; l.fim = i.x + i.l;
    }
  });
  const util = linhas.map((l) => ({ ...l, s: l.s.replace(/\s+/g, " ").replace(/^\s*Art\.\s*\./, "Art.").trim() })).filter((l) => l.s && !/^[-–]?\s*\d{1,4}\s*[-–]?$/.test(l.s) && !/\.{5,}/.test(l.s));
  const xs = new Map(), fs = new Map();
  for (const l of util) { const a = Math.round(l.x), b = Math.round(l.fim); xs.set(a, (xs.get(a) || 0) + 1); fs.set(b, (fs.get(b) || 0) + 1); }
  const esq = moda(xs) || 0, dir = moda(fs) || 1e9;
  const cab = /^(T[ÍI]TULO|CAP[ÍI]TULO|SE[ÇC][ÃA]O|SUBSE[ÇC][ÃA]O|LIVRO)\s+([IVXLC]+(?:\s*-\s*[A-Z])?|[ÚU]NIC[AO])\b\s*[-–:]?\s*(.*)$/i;
  const marca = /^(?:Art\.?\s*\d|Artigo\s*\d|§|Par[áa]grafo\s+[úu]nico|[IVXLC]+\s*[-–]\s|[a-z]\)\s)/;
  const centro = (l) => l.x - esq > 15 && Math.abs((l.x - esq) - (dir - l.fim)) < 14;
  const out = [];
  let noTitulo = false;
  for (const l of util) {
    const c = l.s.match(cab);
    if (c && !marca.test(l.s) && l.s.length < 160 && (centro(l) || l.s.length < 30) && !/[.;:,]$/.test(l.s)) {
      out.push(`${c[1].toUpperCase()} ${c[2].toUpperCase().replace(/\s/g, "")}`, c[3] || "");
      noTitulo = true; continue;
    }
    if (noTitulo) {
      // Título comprido ocupa a linha toda e não parece centrado: a primeira linha depois de «Seção II» é sempre dele.
      if (!marca.test(l.s) && !l.s.match(cab) && (centro(l) || !out[out.length - 1] || /^[a-zà-ÿ]/.test(l.s) || /(?:\s(?:d[aeo]s?|n[ao]s?|e|ou|a|para|por|com|em)|,)$/.test(out[out.length - 1]))) { out[out.length - 1] = `${out[out.length - 1]} ${l.s}`.trim(); continue; }
      noTitulo = false; out.push(l.s); continue;
    }
    // Título centrado sem palavra-chave («Das perícias médicas»).
    if (centro(l) && !marca.test(l.s) && !/[.;:,]$/.test(l.s) && /^[A-ZÀ-Ý]/.test(l.s) && /(?:^|[.;:)”"])$/.test((out[out.length - 1] || "").slice(-1))) { out.push(TITULO_SOLTO + l.s); continue; }
    if (!out.length || marca.test(l.s) || l.x - esq > 10) out.push(l.s);
    else out[out.length - 1] += (/[A-Za-zÀ-ÿ]-$/.test(out[out.length - 1]) ? "" : " ") + l.s;
  }
  // Provimento que aprovou a norma, tábua de abreviaturas e índice vêm antes, com «Art. 1º» próprio: a norma
  // começa no último «Art. 1º» do início do arquivo, com o título que estiver logo acima.
  const primeiros = out.map((s, i) => (/^Art\.?\s*1[ºo°.](?!\d)/.test(s) ? i : -1)).filter((i) => i >= 0 && i < out.length * 0.25);
  if (primeiros.length) {
    let i = primeiros[primeiros.length - 1];
    for (let k = i - 1; k >= Math.max(0, i - 4); k--) if (cab.test(out[k])) i = k;
    out.splice(0, i);
  }
  return out.join("\n");
}

// A página das Normas da CGJ lista os PDFs, e o endereço muda a cada atualização: vale o texto atualizado,
// não o que traz também a redação anterior, nem o antigo.
export function linkDasNormas(html) {
  const as = [...new DOMParser().parseFromString(String(html || ""), "text/html").querySelectorAll("a[href]")];
  const a = as.find((x) => /TOMO\s+I\b/i.test(x.textContent) && /atualizado/i.test(x.textContent) && !/tachad|anotad|vigorou/i.test(x.textContent));
  return a ? a.getAttribute("href") : null;
}

// Lei federal fora do catálogo: experimenta os endereços prováveis, um de cada vez, e só aceita a página que diz ser
// daquela lei (número e ano no cabeçalho). Devolve também o endereço que valeu.
export async function acharLeiFederal(nome) {
  const [, , num, ano] = nome.match(/^(Lei|LC|DL) ([\d.]+)\/(\d{4})$/) || [];
  const re = new RegExp(`N\\s*[.ºo°]*\\s*${String(num).replace(/\D/g, "").replace(/\B(?=(\d{3})+$)/g, "\\.?")}\\b[\\s\\S]{0,60}?\\b${ano}(?!\\d)`, "i");
  let erro = null;
  for (const url of enderecosDaLei(nome)) {
    try {
      const doc = new DOMParser().parseFromString(decodificar(await baixar(url)), "text/html");
      const txt = doc.body.textContent.replace(/\s+/g, " ");
      if (re.test(txt.slice(0, 4000)) && /Art(?:igo)?\.? ?1/i.test(txt)) return url;
    } catch (e) { if (e.code !== "HTTP" || !/404/.test(e.message)) { erro = e; break; } }
  }
  throw erro || falha("Não achei esta lei no site do Planalto. Cole o texto na outra aba.", "FORMATO");
}

export async function buscarLeiOficial(url, { norma, onProgresso } = {}) {
  const doCatalogo = CATALOGO_LEIS.find((c) => c.url === url);
  const nome = norma || (doCatalogo && doCatalogo.nome) || null;
  let u; try { u = new URL(url); } catch { throw falha("O link não parece um endereço válido.", "URL"); }
  const res = u.hostname === "esaj.tjsp.jus.br" && u.pathname.match(/\/legislacao\/find\/(\d+)/);
  if (res) {
    const d = await baixar(`https://esaj.tjsp.jus.br/gcn-services/api/publico/legislacao/find/${res[1]}`);
    let j; try { j = JSON.parse(new TextDecoder("utf-8").decode(d.bytes)); } catch (e) { throw falha("O site do TJSP não devolveu o texto desta norma. Tente mais tarde ou cole o texto.", "FORMATO", e); }
    if (!j.deNormaHtml) throw falha("O site do TJSP não tem o inteiro teor desta norma em texto. Cole o texto na outra aba.", "FORMATO");
    return parsearLeiHTML(htmlDaResolucao(j.deNormaHtml), { norma: nome || (j.nuNorma ? `Res. TJSP ${j.nuNorma}/${j.nuAno}` : null) });
  }
  let d = await baixar(url);
  if (u.hostname === "www.tjsp.jus.br" && /NormasJudiciais/i.test(u.pathname)) {
    const link = linkDasNormas(decodificar(d));
    if (!link) throw falha("Não achei o arquivo atual das Normas na página da Corregedoria. Tente mais tarde ou cole o texto.", "FORMATO");
    d = await baixar(new URL(link, url).toString());
  }
  if (d.tipo.includes("pdf") || new TextDecoder("latin1").decode(d.bytes.slice(0, 5)) === "%PDF-") {
    const { itensDoPdf } = await import("./pdf.js");
    const texto = textoDaLeiEmPdf(await itensDoPdf(d.bytes, { onProgresso }));
    return parsearLeiTexto(texto, new Array(texto.length).fill(false), nome);
  }
  return parsearLeiHTML(decodificar(d), { norma: nome, estadual: u.hostname === "www.al.sp.gov.br" });
}

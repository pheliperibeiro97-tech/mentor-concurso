// LEITURA DE ARQUIVOS PARA «VÁRIAS FONTES» (v0.24l).
//
// Regra: o app NÃO diz que leu o que não leu. Cada arquivo volta com a cobertura real (páginas,
// imagens) e com o que ficou de fora, e o que ficou de fora pode ser lido depois («Ler as que
// faltaram»), sem repetir o que já foi lido.
//
// - PDF: página a página. Página com texto: o texto do próprio PDF. Página escaneada (sem texto):
//   a IA lê a imagem da página, UMA por pedido (o PDF inteiro num pedido só estourava o tamanho
//   da resposta e parava no meio sem avisar). Página com texto E figura: o texto do PDF entra;
//   as figuras ficam listadas e podem ser lidas pela IA quando a pessoa pedir. A leitura da figura
//   é GUARDADA À PARTE: o texto do PDF nunca é trocado pelo da IA. A IA recebe a página inteira
//   (o app não recorta a figura) com a ordem de transcrever SÓ o que está dentro das figuras.
// - Imagem: só com IA. Sem IA, recusa com o motivo (antes, a imagem era lida como texto e virava
//   lixo binário marcado como fonte).
// - Word, Excel, PowerPoint: o texto no aparelho; as imagens embutidas, pela IA (sem IA: aviso).
//   Imagem repetida em 3 lugares ou mais (logotipo, fundo) não gasta cota; é dita no aviso.
// - Cota da IA: até 3 tentativas por página/imagem, com espera; 2 falhas seguidas por cota param
//   a leitura, e o que faltou fica pendente, dito por número de página/imagem.
//
// Saída (o «registro» do arquivo, guardado no estado da janela):
// { nome, secoes, avisos, resumo, pendentes: { paginas:[n], figuras:[n], imagens:[i], pequenas:[i] }, interno }
// Dependências do navegador (PDF, imagem) podem ser trocadas em `opts.dep` (testes em node).
// pdf.js carregado só quando um PDF é lido (ele puxa a interface; assim a lógica roda em testes).
const extrairPdfPaginas = async (...a) => (await import("./pdf.js")).extrairPdfPaginas(...a);
const rasterizarPaginasStream = async (...a) => (await import("./pdf.js")).rasterizarPaginasStream(...a);
import { ehDocx, docxParaTexto } from "./docx.js";
import { ehFormatoOffice, lerOffice, formatoAntigo, imagensDocx } from "./office.js";
import * as iaProv from "./ia-provider.js";

export const MIN_BYTES_IMAGEM = 5 * 1024; // menores: ícones e enfeites
export const REPETICAO_DECORATIVA = 3;
const TENTATIVAS = [0, 4000, 15000]; // espera antes de cada tentativa
const MAX_LADO = 2000; // px: imagem maior é reduzida antes de ir à IA

function erro(code, msg) { const e = new Error(msg); e.code = code; return e; }
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const ehCota = (e) => !!e && (e.status === 429 || e.code === "COTA" || /cota|429|RESOURCE_EXHAUSTED|quota/i.test(e.message || ""));
const ehPdf = (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name || "");
const ehImagem = (f) => (f.type || "").startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp|heic)$/i.test(f.name || "");
const ehTexto = (f) => /\.(txt|md)$/i.test(f.name || "") || /^text\/(plain|markdown)/.test(f.type || "");
export function iaLeImagens(cfg) { return !!(cfg && iaProv.iaDisponivel(cfg) && cfg.iaProvider === "gemini"); }

// Faixas compactas: [3,4,5,9] → «3–5 e 9».
export function faixas(ns) {
  const xs = [...new Set(ns)].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < xs.length; i++) {
    let j = i;
    while (j + 1 < xs.length && xs[j + 1] === xs[j] + 1) j++;
    if (j === i + 1) out.push(String(xs[i]), String(xs[j])); // dois seguidos: «3 e 4», não «3–4»
    else out.push(j > i ? `${xs[i]} a ${xs[j]}` : String(xs[i]));
    i = j;
  }
  return out.length <= 1 ? out.join("") : `${out.slice(0, -1).join(", ")} e ${out[out.length - 1]}`;
}
const plural = (n, s, p) => `${n.toLocaleString("pt-BR")} ${n === 1 ? s : p}`;

// Uma leitura pela IA, com tentativas. `parar()` interrompe entre tentativas.
async function lerComIA(fn, parar, esperas = TENTATIVAS) {
  let ultimo;
  for (const espera of esperas) {
    if (parar && parar()) throw erro("CANCELADO", "Interrompido.");
    if (espera) await esperar(espera);
    try {
      const t = await fn();
      if (t && String(t).trim()) return String(t).trim();
      ultimo = erro("VAZIO", "A IA não achou texto.");
      break; // resposta vazia não melhora tentando de novo
    } catch (e) {
      ultimo = e;
      if (e && e.code === "IA_OFFLINE") break;
    }
  }
  throw ultimo;
}

// Bytes de imagem → dataURL (reduzida se for grande; formatos que o navegador não abre, como
// EMF/WMF, falham aqui e viram aviso).
async function paraDataUrl(bytes, nome) {
  const tipo = /\.png$/i.test(nome) ? "image/png" : /\.jpe?g$/i.test(nome) ? "image/jpeg" : /\.gif$/i.test(nome) ? "image/gif" : /\.webp$/i.test(nome) ? "image/webp" : /\.bmp$/i.test(nome) ? "image/bmp" : "";
  const blob = new Blob([bytes], tipo ? { type: tipo } : {});
  const bmp = await createImageBitmap(blob); // lança em formato não suportado
  const k = Math.min(1, MAX_LADO / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); // transparência vira branco (melhor para OCR)
  g.drawImage(bmp, 0, 0, c.width, c.height);
  try { bmp.close(); } catch (_) { /* antigo */ }
  const url = c.toDataURL("image/jpeg", 0.88);
  c.width = 0; c.height = 0;
  return url;
}
const lerDataUrlArquivo = (f) => new Promise((ok, falha) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = falha; r.readAsDataURL(f); });

// ---------------------------------------------------------------- leitura de um arquivo
// opts: { progresso(txt), parar(): bool, transcrever(cfg, {dataUrl, contexto, tipo}), anterior, pedido, dep }
//   anterior + pedido («paginas» | «figuras» | «imagens» | «pequenas»): relê SÓ o que estava pendente.
//   dep: { extrairPdfPaginas, rasterizarPaginasStream, paraDataUrl, lerDataUrlArquivo, esperas } (testes).
export async function lerArquivoFonte(file, cfg, opts = {}) {
  const progresso = opts.progresso || (() => {});
  const parar = opts.parar || (() => false);
  const transcrever = opts.transcrever || ((c, x) => iaProv.transcreverImagem(c, x));
  const dep = { extrairPdfPaginas, rasterizarPaginasStream, paraDataUrl, lerDataUrlArquivo, esperas: TENTATIVAS, ...(opts.dep || {}) };
  const nome = file.name || "arquivo";
  const antigo = formatoAntigo(file);
  if (antigo) throw erro("FORMATO_ANTIGO", `Formato antigo do Office: não lido. Abra e salve como ${antigo}.`);
  if (!file.size) throw erro("ARQ_VAZIO", "O arquivo chegou vazio (0 bytes). Se ele está no OneDrive ou em outra nuvem só on-line, baixe-o antes (botão direito › «Sempre manter neste dispositivo») ou espere o download e tente de novo.");

  if (ehImagem(file)) {
    if (!iaLeImagens(cfg)) throw erro("IMG_SEM_IA", "Imagens precisam de IA para ler o texto. Conecte o Google Gemini em Configurações (a chave é grátis).");
    progresso(`Lendo ${nome} com a IA…`);
    let url = await dep.lerDataUrlArquivo(file);
    try { const bytes = new Uint8Array(await file.arrayBuffer()); url = await dep.paraDataUrl(bytes, nome); } catch (_) { /* usa o original */ }
    let texto;
    try { texto = await lerComIA(() => transcrever(cfg, { dataUrl: url, contexto: "material de estudo para concurso" }), parar, dep.esperas); }
    catch (e) { throw erro(ehCota(e) ? "COTA" : "IMG_FALHOU", ehCota(e) ? "A cota da IA acabou por agora. Tente de novo em instantes." : e.code === "VAZIO" ? "A IA não achou texto nesta imagem." : "A IA não conseguiu ler esta imagem."); }
    return montar({ nome, secoes: [{ rotulo: `${nome} (texto lido pela IA)`, itens: [{ ref: 1, texto }], unidade: "imagem" }], avisos: [], resumo: "imagem · texto lido pela IA" });
  }

  if (ehPdf(file)) return lerPdf(file, cfg, { progresso, parar, transcrever, anterior: opts.anterior, pedido: opts.pedido, dep });

  if (ehTexto(file)) {
    const texto = (await file.text()).replace(/^﻿/, "");
    if (!texto.trim()) throw erro("SEM_TEXTO", "O arquivo não tem texto.");
    return montar({ nome, secoes: [{ rotulo: nome, itens: [{ ref: 1, texto }], unidade: "texto" }], avisos: [], resumo: "texto" });
  }

  if (ehFormatoOffice(file) || ehDocx(file)) {
    let base;
    if (ehDocx(file)) {
      const texto = (await docxParaTexto(file)).trim();
      const im = await imagensDocx(file);
      base = { secoes: texto ? [{ rotulo: nome, itens: [{ ref: 1, texto }], unidade: "texto" }] : [], avisos: [], resumo: "documento do Word", imagens: im.imagens, lerImagem: im.lerImagem, soImagem: [] };
    } else base = await lerOffice(file);
    return lerImagensEmbutidas(nome, base, cfg, { progresso, parar, transcrever, anterior: opts.anterior, pedido: opts.pedido, dep });
  }
  throw erro("FORMATO", "Formato não suportado. Use PDF, Word, Excel, CSV, PowerPoint, texto ou imagem.");
}

// Reúne as seções e o texto (o «texto» alimenta contagens e compatibilidade).
function montar(r) {
  const texto = r.secoes.map((x) => `[${x.rotulo}]\n${x.itens.map((i) => i.texto).join("\n")}`).join("\n\n");
  return { pendentes: { paginas: [], figuras: [], imagens: [], pequenas: [] }, ...r, texto };
}

// ---------------------------------------------------------------- PDF
async function lerPdf(file, cfg, { progresso, parar, transcrever, anterior, pedido, dep }) {
  const nome = file.name || "arquivo.pdf";
  const ia = iaLeImagens(cfg);
  let est = anterior && anterior.interno && anterior.interno.pdf;
  if (!est) {
    progresso(`Abrindo ${nome}…`);
    const { paginas, numPaginas } = await dep.extrairPdfPaginas(file, { onProgresso: (i, n) => progresso(`Lendo o texto de ${nome}: página ${i} de ${n}…`) });
    est = { total: numPaginas, porPagina: {}, escaneadas: [], figuras: [], falhas: {}, lidasIA: [], figurasLidas: [], figurasTexto: {} };
    for (const p of paginas) {
      if (!p.vazia) est.porPagina[p.n] = { texto: p.texto, ia: false };
      else est.escaneadas.push(p.n);
      if (!p.vazia && p.temImagem) est.figuras.push(p.n);
    }
  } else est = JSON.parse(JSON.stringify(est));
  est.figurasTexto = est.figurasTexto || {};
  // o que ler pela IA agora
  let alvo = [];
  if (!pedido || pedido === "paginas") alvo = est.escaneadas.filter((n) => !est.porPagina[n]);
  if (pedido === "figuras") alvo = est.figuras.filter((n) => !est.figurasLidas.includes(n));
  let paradaPorCota = false, interrompido = false;
  if (ia && alvo.length) {
    let seguidasCota = 0;
    est.falhas = Object.fromEntries(Object.entries(est.falhas).filter(([n]) => !alvo.includes(+n)));
    await dep.rasterizarPaginasStream(file, alvo, async (img, i, total) => {
      if (parar()) { interrompido = true; return false; }
      progresso(`${nome}: a IA está lendo ${pedido === "figuras" ? "as figuras da" : "a"} página ${img.n} (${i + 1} de ${total})…`);
      try {
        if (pedido === "figuras") {
          // Só o que está DENTRO das figuras; o texto do PDF desta página fica como está.
          const t = await lerComIA(() => transcrever(cfg, { dataUrl: img.dataUrl, tipo: "figuras", contexto: "página de material de estudo para concurso" }), parar, dep.esperas);
          est.figurasLidas.push(img.n);
          if (!/^SEM TEXTO EM FIGURAS\.?$/i.test(t.trim())) est.figurasTexto[img.n] = t;
        } else {
          const t = await lerComIA(() => transcrever(cfg, { dataUrl: img.dataUrl, contexto: "página de material de estudo para concurso" }), parar, dep.esperas);
          est.porPagina[img.n] = { texto: t, ia: true }; est.lidasIA.push(img.n);
        }
        seguidasCota = 0;
      } catch (e) {
        if (e && e.code === "CANCELADO") { interrompido = true; return false; }
        est.falhas[img.n] = ehCota(e) ? "cota" : e && e.code === "VAZIO" ? "vazia" : "erro";
        if (ehCota(e) && ++seguidasCota >= 2) { paradaPorCota = true; return false; }
      }
      return true;
    });
  }
  return comporPdf(nome, est, { ia, paradaPorCota, interrompido });
}

function comporPdf(nome, est, { ia, paradaPorCota, interrompido }) {
  const ns = Object.keys(est.porPagina).map(Number).sort((a, b) => a - b);
  const itens = [];
  for (const n of ns) {
    itens.push({ ref: n, texto: est.porPagina[n].texto, ia: est.porPagina[n].ia });
    const ft = (est.figurasTexto || {})[n];
    if (ft) itens.push({ ref: n, texto: ft, ia: true, figura: true }); // à parte, nunca no lugar
  }
  const naoLidas = est.escaneadas.filter((n) => !est.porPagina[n]);
  const vaziasIA = naoLidas.filter((n) => est.falhas[n] === "vazia");
  const pendentes = naoLidas.filter((n) => est.falhas[n] !== "vazia");
  const figurasPend = est.figuras.filter((n) => !est.figurasLidas.includes(n));
  const nIA = ns.filter((n) => est.porPagina[n].ia).length;
  const avisos = [];
  const total = est.total;
  const lidas = ns.length + vaziasIA.length; // página que a IA viu e estava em branco conta como lida
  const como = [ns.length - nIA ? `${ns.length - nIA} pelo texto do PDF` : "", nIA ? `${nIA} pela IA` : "", vaziasIA.length ? `${vaziasIA.length} em branco` : ""].filter(Boolean).join(", ");
  const quantas = total === 1 ? (lidas ? "Lida a única página" : "A única página não foi lida") : lidas === total ? `Lidas todas as ${total} páginas` : `Lidas ${lidas} de ${total} páginas`;
  avisos.push(`${quantas}${como ? ` (${como})` : ""}.`);
  if (vaziasIA.length) avisos.push(`Em branco (a IA não achou texto): p. ${faixas(vaziasIA)}.`);
  if (pendentes.length) {
    const motivo = !ia ? "são escaneadas e só a IA lê imagem; conecte o Google Gemini em Configurações"
      : paradaPorCota ? "a cota da IA acabou no meio; use «Ler as que faltaram» daqui a pouco"
      : interrompido ? "a leitura foi interrompida"
      : "a IA não conseguiu ler; tente «Ler as que faltaram»";
    avisos.push(`NÃO lidas: p. ${faixas(pendentes)} (${motivo}).`);
  }
  if (figurasPend.length) avisos.push(`Páginas com figura: p. ${faixas(figurasPend)}. O texto delas entrou; o que estiver escrito DENTRO das figuras não foi lido${ia ? " (use «Ler as figuras»: a IA recebe a página inteira e transcreve só o que está nas figuras)" : ""}.`);
  const figLidas = est.figurasLidas.filter((n) => est.figurasTexto[n]);
  if (figLidas.length) avisos.push(`Texto dentro das figuras lido pela IA: p. ${faixas(figLidas)} (guardado à parte; o texto do PDF ficou como estava).`);
  const figSem = est.figurasLidas.filter((n) => !est.figurasTexto[n]);
  if (figSem.length) avisos.push(`Figuras sem texto (a IA olhou e não achou): p. ${faixas(figSem)}.`);
  if (!ns.length && !vaziasIA.length) {
    if (!ia) throw erro("PDF_SEM_IA", "PDF escaneado (só imagem): sem IA não há como ler o texto. Conecte o Google Gemini em Configurações (a chave é grátis).");
    if (paradaPorCota) throw erro("COTA", "A cota da IA acabou antes de ler a primeira página. Tente de novo em instantes.");
    if (interrompido) throw erro("CANCELADO", "Leitura interrompida antes da primeira página.");
    throw erro("SEM_TEXTO", "Nenhuma página com texto.");
  }
  return montar({
    nome,
    secoes: itens.length ? [{ rotulo: nome, itens, unidade: "paginas" }] : [],
    avisos,
    resumo: `${lidas === total ? total : `${lidas} de ${total}`} ${total === 1 ? "página" : "páginas"}${nIA ? ` · ${nIA} pela IA` : ""}`,
    pendentes: { paginas: ia ? pendentes : [], figuras: ia ? figurasPend : [], imagens: [], pequenas: [] },
    interno: { pdf: est },
  });
}

// ---------------------------------------------------------------- imagens dentro de Word/Excel/PowerPoint
async function lerImagensEmbutidas(nome, base, cfg, { progresso, parar, transcrever, anterior, pedido, dep }) {
  const ia = iaLeImagens(cfg);
  // agrupa a mesma imagem usada em vários lugares
  const porAlvo = new Map();
  for (const im of base.imagens || []) {
    if (!porAlvo.has(im.alvo)) porAlvo.set(im.alvo, { alvo: im.alvo, locais: [] });
    if (im.local && !porAlvo.get(im.alvo).locais.includes(im.local)) porAlvo.get(im.alvo).locais.push(im.local);
  }
  const todas = [...porAlvo.values()].map((x, i) => ({ ...x, i: i + 1 }));
  const decorativas = todas.filter((x) => x.locais.length >= REPETICAO_DECORATIVA);
  const est = anterior && anterior.interno && anterior.interno.imagens ? JSON.parse(JSON.stringify(anterior.interno.imagens)) : { lidas: {}, falhas: {}, pequenas: [], formato: [], expansao: null };
  // «pequenas»: a pessoa pediu para incluir as que a regra dos 5 KB tinha pulado.
  const incluirPequenas = pedido === "pequenas";
  if (incluirPequenas) est.pequenas = [];
  const candidatas = todas.filter((x) => x.locais.length < REPETICAO_DECORATIVA && !est.lidas[x.alvo] && !est.pequenas.includes(x.alvo) && !est.formato.includes(x.alvo));
  let paradaPorCota = false, interrompido = false, seguidasCota = 0;
  if (ia && candidatas.length) {
    for (let k = 0; k < candidatas.length; k++) {
      const x = candidatas[k];
      if (parar()) { interrompido = true; break; }
      progresso(`${nome}: a IA está lendo a imagem ${k + 1} de ${candidatas.length}…`);
      let url;
      try {
        const bytes = await base.lerImagem(x.alvo);
        if (!bytes || (!incluirPequenas && bytes.length < MIN_BYTES_IMAGEM)) { est.pequenas.push(x.alvo); continue; }
        url = await dep.paraDataUrl(bytes, x.alvo);
      } catch (e) {
        if (e && e.code === "ZIP_EXPANSAO") { est.expansao = e.message; break; } // limite do arquivo: para aqui
        est.formato.push(x.alvo); continue;
      }
      try {
        est.lidas[x.alvo] = await lerComIA(() => transcrever(cfg, { dataUrl: url, contexto: "imagem de material de estudo (slide, planilha ou documento)" }), parar, dep.esperas);
        delete est.falhas[x.alvo]; seguidasCota = 0;
      } catch (e) {
        if (e && e.code === "CANCELADO") { interrompido = true; break; }
        est.falhas[x.alvo] = ehCota(e) ? "cota" : e && e.code === "VAZIO" ? "vazia" : "erro";
        if (ehCota(e) && ++seguidasCota >= 2) { paradaPorCota = true; break; }
      }
    }
  }
  const secoes = [...base.secoes];
  const ondeDe = (x) => (x.locais.length ? x.locais.join(", ") : `imagem ${x.i}`);
  for (const x of todas) {
    const t = est.lidas[x.alvo];
    if (!t) continue;
    secoes.push({ rotulo: `${nome} · ${x.locais.length ? `${ondeDe(x)} · imagem ${x.i}` : `imagem ${x.i}`} (texto lido pela IA)`, itens: [{ ref: x.i, texto: t }], unidade: "imagem" });
  }
  const avisos = [...base.avisos];
  const relevantes = todas.filter((x) => x.locais.length < REPETICAO_DECORATIVA);
  const nLidas = relevantes.filter((x) => est.lidas[x.alvo]).length;
  const vazias = relevantes.filter((x) => est.falhas[x.alvo] === "vazia");
  const pend = relevantes.filter((x) => !est.lidas[x.alvo] && !est.pequenas.includes(x.alvo) && !est.formato.includes(x.alvo) && est.falhas[x.alvo] !== "vazia");
  const lista = (xs) => {
    const ls = [...new Set(xs.flatMap((x) => (x.locais.length ? x.locais : [`imagem ${x.i}`])))];
    const sl = ls.map((l) => /^slide (\d+)$/.exec(l));
    if (ls.length > 1 && sl.every(Boolean)) return `slides ${faixas(sl.map((m) => +m[1]))}`;
    return ls.join(", ");
  };
  if (relevantes.length) {
    if (!ia) avisos.push(`${plural(relevantes.length, "imagem não lida", "imagens não lidas")} (${lista(relevantes)}): só a IA lê o texto de imagens; conecte o Google Gemini em Configurações.`);
    else {
      if (nLidas) avisos.push(`${plural(nLidas, "imagem lida", "imagens lidas")} pela IA (${nLidas === 1 ? "marcada" : "marcadas"} como «texto lido pela IA»).`);
      if (pend.length) avisos.push(`NÃO lidas: ${plural(pend.length, "imagem", "imagens")} (${lista(pend)})${paradaPorCota ? ": a cota da IA acabou no meio; use «Ler as que faltaram» daqui a pouco" : interrompido ? ": leitura interrompida" : ": a IA não conseguiu ler"}.`);
      if (vazias.length) avisos.push(`Sem texto (a IA olhou e não achou): ${lista(vazias)}.`);
    }
  }
  const pequenasRel = todas.filter((x) => est.pequenas.includes(x.alvo));
  if (pequenasRel.length) avisos.push(`${plural(pequenasRel.length, "imagem pequena pulada", "imagens pequenas puladas")} (${lista(pequenasRel)}): menos de 5 KB, em geral ícones. É uma estimativa pelo tamanho do arquivo${ia ? "; use «Ler também as pequenas» se alguma tiver texto" : ""}.`);
  if (est.expansao) avisos.push(`Imagens não lidas: ${est.expansao}`);
  if (est.formato.length) avisos.push(`${plural(est.formato.length, "imagem em formato que o app não abre", "imagens em formato que o app não abre")} (EMF/WMF, por exemplo): não lida${est.formato.length > 1 ? "s" : ""}.`);
  if (decorativas.length) avisos.push(`${plural(decorativas.length, "imagem repetida", "imagens repetidas")} em ${REPETICAO_DECORATIVA} lugares ou mais (logotipo, fundo): não lida${decorativas.length > 1 ? "s" : ""}, para não gastar cota.`);
  const soImg = (base.soImagem || []).filter((n) => !todas.some((x) => est.lidas[x.alvo] && x.locais.includes(`slide ${n}`)));
  if (soImg.length) avisos.push(`Só imagem, sem texto: slide${soImg.length > 1 ? "s" : ""} ${faixas(soImg)}.`);
  if (!secoes.length) {
    if (relevantes.length && !ia) throw erro("SEM_TEXTO_IA", `Sem texto fora das imagens; elas precisam de IA. ${avisos.join(" ")}`);
    throw erro("SEM_TEXTO", `Nada para ler. ${avisos.join(" ")}`.trim());
  }
  return montar({
    nome, secoes, avisos,
    resumo: `${base.resumo}${relevantes.length ? ` · ${nLidas} de ${plural(relevantes.length, "imagem", "imagens")} pela IA` : ""}`,
    pendentes: { paginas: [], figuras: [], imagens: ia ? pend.map((x) => x.i) : [], pequenas: ia ? pequenasRel.map((x) => x.i) : [] },
    interno: { imagens: est },
  });
}

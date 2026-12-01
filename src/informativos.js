// NOVIDADES DAS FONTES OFICIAIS — Informativos do STF e do STJ (Onda 7, 30/11/2026).
//
// O app descobre o último Informativo de cada tribunal e importa a edição com um toque:
//   - STJ: feed Atom oficial (processo.stj.jus.br/jurisprudencia/externo/InformativoFeed) e a
//     página da edição (?acao=pesquisarumaedicao&livre=0911.cod.), ISO-8859-1;
//   - STF: páginas numeradas (stf.jus.br/arquivo/informativo/documento/informativoNNNN.htm),
//     windows-1252; o número seguinte responde 404 até sair.
// Os julgados são montados DIRETO DO HTML (sem IA, sem cota e sem cortar edição longa) e caem na
// revisão do importador de Jurisprudência que já existe (abrirAdicionarIndicacao).
//
// Acesso: no desktop, o plugin HTTP do Tauri (domínios liberados na capability); na web, a
// função /v1/fontes do próprio site (CORS). O estado da consulta fica no aparelho (localStorage).
import { esc } from "./util.js";

export const FEED_STJ = "https://processo.stj.jus.br/jurisprudencia/externo/InformativoFeed";
export const urlSTF = (n) => `https://www.stf.jus.br/arquivo/informativo/documento/informativo${n}.htm`;
export const urlSTJ = (n) => `https://processo.stj.jus.br/jurisprudencia/externo/informativo/?acao=pesquisarumaedicao&livre=${String(n).padStart(4, "0")}.cod.`;
const BASE_STF = 1238; // último conferido em 30/11/2026; a busca anda para a frente a partir dele
const CHAVE = "mentor_informativos_oficiais_v1";
const INTERVALO_MS = 12 * 60 * 60 * 1000;

// ---------------------------------------------------------------- rede
async function obter(url) {
  const temTauri = typeof window !== "undefined" && (window.__TAURI_INTERNALS__ || window.__TAURI__);
  if (temTauri) {
    let f;
    try { f = (await import("@tauri-apps/plugin-http")).fetch; } catch { f = window.__TAURI__?.http?.fetch; }
    if (f) return f(url, { method: "GET", headers: { "User-Agent": "Mozilla/5.0" } });
  }
  return fetch("/v1/fontes?u=" + encodeURIComponent(url));
}

// Baixa e decodifica pelo charset (cabeçalho ou <meta>); ISO-8859-1 vira windows-1252.
export async function baixarTexto(url) {
  const res = await obter(url);
  if (!res || res.ok === false) return { status: res ? res.status : 0, texto: "" };
  const buf = new Uint8Array(await res.arrayBuffer());
  let cs = ((res.headers?.get && res.headers.get("content-type")) || "").match(/charset=([\w-]+)/i)?.[1];
  if (!cs) cs = new TextDecoder("latin1").decode(buf.slice(0, 4096)).match(/(?:charset|encoding)=["']?\s*([\w-]+)/i)?.[1];
  cs = (cs || "utf-8").toLowerCase();
  if (cs === "iso-8859-1" || cs === "latin1") cs = "windows-1252";
  let texto;
  try { texto = new TextDecoder(cs).decode(buf); } catch { texto = new TextDecoder("utf-8").decode(buf); }
  return { status: res.status || 200, texto };
}

// ---------------------------------------------------------------- utilidades de texto
const limpa = (s) => String(s || "").replace(/[\s ]+/g, " ").trim();
const MESES = "janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro";
const dataExtenso = (s) => (String(s || "").match(new RegExp(`\\d{1,2}\\s+de\\s+(?:${MESES})\\s+de\\s+\\d{4}`, "i")) || [null])[0];
// "DIREITO DO CONSUMIDOR" → "Direito do Consumidor"
function tituloPt(s) {
  const minus = new Set(["de", "do", "da", "dos", "das", "e", "em", "a", "o"]);
  return limpa(s).toLowerCase().split(" ").map((w, i) => (/^[ivxl]+$/.test(w) && w.length > 1 ? w.toUpperCase() : i && minus.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
}
// Texto de um nó preservando parágrafos.
function textoNo(el) {
  if (!el) return "";
  const ps = el.querySelectorAll("p");
  if (ps.length) return [...ps].map((p) => limpa(p.textContent)).filter(Boolean).join("\n");
  return limpa(el.textContent);
}
// Lixo do HTML do STJ: o atributo quebrado do selo ODS vaza como texto.
const semODS = (s) => String(s || "").replace(/Objetivo\s+\d+\.[\s\S]*?target="new">/g, "").replace(/"\s*target="new">/g, "").trim();
const RE_PROC = /\b((?:EAREsp|AREsp|EREsp|REsp|AgRg|AgInt|EDcl|RHC|RMS|ADPF|ADC|ADO|ADI|IAC|IRDR|Rcl|SLS|HC|MS|MI|CC|Pet|AR|SS|QO|RE|ARE|AP|Inq|ACO|AO)\s*\d[\d.]*(?:[\/\-][A-Z]{2})?)/;
const RE_ORGAO = /\b(Corte Especial|Primeira Se[çc][ãa]o|Segunda Se[çc][ãa]o|Terceira Se[çc][ãa]o|Primeira Turma|Segunda Turma|Terceira Turma|Quarta Turma|Quinta Turma|Sexta Turma|Plen[áa]rio)\b/i;

// ---------------------------------------------------------------- STJ
export function parseFeedSTJ(xml) {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  return [...doc.getElementsByTagName("entry")].map((e) => {
    const titulo = limpa(e.getElementsByTagName("title")[0]?.textContent);
    const m = titulo.match(/n\.?\s*(\d+)\s*-\s*([^-]+?)(?:\s*-\s*(.+))?$/i);
    if (!m) return null;
    return { n: +m[1], data: limpa(m[2]), extraordinaria: !!m[3], url: urlSTJ(m[1]) };
  }).filter((x) => x && x.n && !x.extraordinaria).sort((a, b) => b.n - a.n);
}

export function parseInformativoSTJ(html, { n, data } = {}) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll('script, style, .clsBarraCompartilhamento, .clsCheckSelecionaNota, [style*="display: none"], [style*="display:none"]').forEach((e) => e.remove());
  const tit = limpa(doc.querySelector(".clsInformativoTitulo")?.textContent);
  const nInf = String(n || (tit.match(/n[º°.]?\s*(\d+)/i) || [])[1] || "") || null;
  const dataDiv = data || dataExtenso(tit);
  const itens = [];
  let secao = "";
  doc.querySelectorAll(".clsInformativoOrgaojulgador, .clsInformativoTextoBloco").forEach((bloco) => {
    if (bloco.classList.contains("clsInformativoOrgaojulgador")) { secao = limpa(bloco.textContent); return; }
    const campos = {};
    let atual = null;
    bloco.querySelectorAll(".divCell").forEach((c) => {
      if (c.parentElement && c.parentElement.closest(".divCell")) return; // célula aninhada: já contada
      if (c.classList.contains("clsInformativoLabel")) { const l = limpa(c.textContent); if (l) { atual = l.toLowerCase(); campos[atual] = campos[atual] || ""; } return; }
      if (!atual) return;
      const t = textoNo(c);
      if (t) campos[atual] += (campos[atual] ? (atual === "processo" ? " " : "\n") : "") + t;
    });
    const procTxt = limpa(campos["processo"]);
    if (!procTxt) return;
    const temaTxt = semODS(campos["tema"]);
    const destaque = semODS(campos["destaque"]);
    const tese = destaque || temaTxt;
    if (!tese || tese.length < 15) return;
    const processo = (procTxt.match(RE_PROC) || [])[1]?.replace(/[.,]$/, "") || null;
    const orgao = (procTxt.match(RE_ORGAO) || [])[1] || null;
    const tema = (procTxt.match(/Tema\s+(?:repetitivo\s+|de\s+relev[âa]ncia\s+)?(\d[\d.]*)/i) || [])[1]?.replace(/\./g, "") || null;
    const repetitivo = /Tema\s+repetitivo/i.test(procTxt);
    itens.push({
      referencia: repetitivo && tema ? `Tema ${tema} STJ` : processo ? `${processo} STJ` : "Julgado STJ",
      texto: tese,
      observacao: destaque ? "" : "Sem destaque oficial; resumo do tema.",
      tribunal: "STJ",
      orgao,
      ramo: campos["ramo do direito"] ? tituloPt(campos["ramo do direito"]) : null,
      assunto: (temaTxt.split(/\.\s/)[0] || "").slice(0, 90) || null,
      processo,
      tema: repetitivo ? tema : null,
      dataJulgamento: (procTxt.match(/julgad[oa]\s+em\s+(\d{1,2}\/\d{1,2}\/\d{4})/i) || [])[1] || null,
      categoria: repetitivo && tema ? "Tema repetitivo" : "Jurisprudência",
      status: "vigente",
      nInformativo: nInf,
      dataDivulgacao: dataDiv,
      _secao: secao,
    });
  });
  return itens;
}

// ---------------------------------------------------------------- STF
export function parseInformativoSTF(html, { n } = {}) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script, style").forEach((e) => e.remove());
  const titulo = limpa(doc.querySelector("title")?.textContent);
  const nInf = String(n || (titulo.match(/N[º°o]\s*(\d+)/i) || [])[1] || "") || null;
  const dataDiv = dataExtenso(titulo) || dataExtenso(doc.body?.textContent?.slice(0, 3000));
  const ps = [...doc.querySelectorAll("p")].map((p) => limpa(p.textContent)).filter(Boolean);
  // A linha do processo COMEÇA pela classe («ADI 6.329/MT, relator…»); rodapé «(1) Precedentes citados: RE…» não.
  const ehLinhaProcesso = (s) => /^[A-Z][A-Za-z]{1,5}(?:\s+(?:AgR|ED|MC|QO|Ref|TPI|EDv))*\s+\d/.test(s) && RE_PROC.test(s.slice(0, 40)) && /\brelatora?\b/i.test(s) && s.length < 400;
  const itens = [];
  let secao = "Plenário";
  for (let k = 0; k < ps.length; k++) {
    if (/^(\d\s+)?(Plen[áa]rio|Primeira Turma|Segunda Turma|Repercuss[ãa]o Geral)$/i.test(ps[k])) { secao = ps[k].replace(/^\d\s+/, ""); continue; }
    if (!/^Resumo\s*:?$/i.test(ps[k]) && !/^Resumo\s*:/i.test(ps[k])) continue;
    // Para trás: [ramo] [título – PROC] [ODS: n] Resumo:
    let j = k - 1;
    // Repercussão geral: «Tese fixada:» + tese vêm ANTES do «Resumo:».
    let teseFixada = "";
    for (let t = k - 1; t >= Math.max(0, k - 5); t--) {
      if (/^Tese\s+fixada/i.test(ps[t])) {
        teseFixada = limpa([ps[t].replace(/^Tese\s+fixada\s*:?\s*/i, ""), ...ps.slice(t + 1, k)].join(" ")).replace(/^[“"]|[”"]$/g, "");
        j = t - 1;
        break;
      }
    }
    while (j >= 0 && /^ODS\b/i.test(ps[j])) j--;
    const tituloJ = ps[j] || "";
    let ramoLinha = "";
    // Vários ramos em sequência: o primeiro é o principal.
    for (let r = j - 1; r >= Math.max(0, j - 4) && /^DIREITO\b/.test(ps[r]); r--) ramoLinha = ps[r];
    // Para a frente: o resumo vai até a linha do processo (ou o próximo julgado).
    const corpo = [];
    const resto = ps[k].replace(/^Resumo\s*:\s*/i, "");
    if (resto) corpo.push(resto);
    let procLinha = "";
    for (let f = k + 1; f < ps.length && f < k + 80; f++) {
      if (/^Resumo\s*:?/i.test(ps[f]) || /^Sum[áa]rio$/i.test(ps[f])) break;
      if (ehLinhaProcesso(ps[f])) { procLinha = ps[f]; break; }
      corpo.push(ps[f]);
    }
    // Tese = primeiro parágrafo completo do resumo (pode vir partido em <p> curtos), ou a tese fixada.
    let tese = teseFixada;
    const iTese = corpo.findIndex((c) => /^Tese\s+fixada/i.test(c));
    if (!tese && iTese >= 0) tese =corpo[iTese].replace(/^Tese\s+fixada\s*:?\s*/i, "") || corpo[iTese + 1] || "";
    if (!tese) { for (const c of corpo) { tese = tese ? `${tese} ${c}` : c; if (tese.length >= 40 && /[.:]$/.test(tese)) break; } }
    tese = limpa(tese);
    if (tese.length < 15) continue;
    const fonteProc = procLinha || tituloJ;
    const processo = (fonteProc.match(RE_PROC) || (tituloJ.match(RE_PROC) || []))[1]?.replace(/[.,]$/, "") || null;
    // Tema: título, linha do processo e o resumo SEM as notas de rodapé («(1) Precedente citado: RE … (Tema 796 RG)»).
    // Só RE/ARE julgam tema de repercussão geral; numa ADI, «Tema N» é paradigma citado.
    const tema = !/^A?RE\b/.test(processo || "") ? null : ((procLinha + " " + tituloJ + " " + corpo.filter((c) => /^Com base ne/i.test(c)).join(" ")).match(/Tema\s+(?:n[º°.]?\s*)?(\d[\d.]*)\s*(?:da\s+)?(?:RG|repercuss)/i) || [])[1]?.replace(/\./g, "") || null;
    const mData = procLinha.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
    const orgao = (procLinha.match(RE_ORGAO) || [])[1] || (/turma/i.test(secao) ? secao : "Plenário");
    const ramo = ramoLinha ? tituloPt(ramoLinha.split(/\s+[–-]\s+/)[0]) : null;
    itens.push({
      referencia: tema ? `Tema ${tema} STF` : processo ? `${processo} STF` : "Julgado STF",
      texto: tese,
      observacao: "",
      tribunal: "STF",
      orgao,
      ramo,
      assunto: limpa(tituloJ.replace(/\s+[–-]\s+[^–-]*$/, "")).slice(0, 90) || null,
      processo,
      tema,
      dataJulgamento: mData ? `${mData[1].padStart(2, "0")}/${mData[2].padStart(2, "0")}/${mData[3]}` : null,
      categoria: tema ? "Repercussão Geral" : /^(ADI|ADC|ADO|ADPF)\b/.test(processo || "") ? "Controle concentrado (ADI/ADC/ADPF)" : "Jurisprudência",
      status: "vigente",
      nInformativo: nInf,
      dataDivulgacao: dataDiv,
    });
  }
  return itens;
}

// Texto corrido da página (para o caminho com IA, quando o formato mudar e o parser não achar nada).
export function textoDaPagina(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script, style, nav, header, footer").forEach((e) => e.remove());
  const raiz = doc.querySelector(".clsInformativoBlocoItem")?.parentElement || doc.body;
  return [...raiz.querySelectorAll("p, h1, h2, h3, h4, li, .clsInformativoLabel")].map((e) => limpa(e.textContent)).filter(Boolean).join("\n");
}

// ---------------------------------------------------------------- estado e verificação
export function lerEstado() {
  try { return JSON.parse(localStorage.getItem(CHAVE) || "{}") || {}; } catch { return {}; }
}
function gravarEstado(e) { try { localStorage.setItem(CHAVE, JSON.stringify(e)); } catch { /* cheio: ignora */ } }

async function ultimoSTJ() {
  const { status, texto } = await baixarTexto(FEED_STJ);
  if (status !== 200 || !texto) throw new Error(`STJ respondeu ${status}`);
  const ed = parseFeedSTJ(texto);
  if (!ed.length) throw new Error("feed do STJ sem edições");
  return { n: ed[0].n, data: ed[0].data, url: ed[0].url };
}

async function ultimoSTF(conhecido) {
  let n = Math.max(conhecido?.n || 0, BASE_STF);
  let atual = conhecido && conhecido.n === n ? conhecido : null;
  for (let tentativas = 0; tentativas < 8; tentativas++) {
    const { status, texto } = await baixarTexto(urlSTF(n + 1));
    if (status !== 200 || !/Informativo|INFORMATIVO/.test(texto)) break;
    n += 1;
    const t = (texto.match(/<title>([^<]*)<\/title>/i) || [])[1] || "";
    atual = { n, data: dataExtenso(t), url: urlSTF(n) };
  }
  if (!atual) {
    const { status, texto } = await baixarTexto(urlSTF(n));
    if (status !== 200) throw new Error(`STF respondeu ${status}`);
    atual = { n, data: dataExtenso((texto.match(/<title>([^<]*)<\/title>/i) || [])[1] || ""), url: urlSTF(n) };
  }
  return atual;
}

// ---------------------------------------------------------------- Jurisprudência em Teses (STJ)
// Edições temáticas (ex.: «EDIÇÃO N. 285: DIREITO À EDUCAÇÃO III»), cada uma com teses numeradas e os
// julgados que as sustentam. Lista recente em /SCON/jt/jt.jsp; edição em doc.jsp?livre='N' INPATH(TIT).
export const LISTA_JT = "https://processo.stj.jus.br/SCON/jt/jt.jsp";
export const urlJT = (n) => `https://processo.stj.jus.br/SCON/jt/doc.jsp?livre=%27${n}%27%20INPATH(TIT)`;

export function parseListaJT(html) {
  const ed = {};
  for (const m of String(html).matchAll(/EDI[ÇC][ÃA]O\s+N\.\s*(\d+)\s*:\s*([^<\n]+)/gi)) ed[+m[1]] = ed[+m[1]] || limpa(m[2]);
  return Object.keys(ed).map(Number).sort((a, b) => b - a).map((n) => ({ n, titulo: ed[n], url: urlJT(n) }));
}

export function parseJT(html, { n } = {}) {
  const bruto = String(html);
  // Cabeçalho (o site deixa parte dele dentro de comentário HTML: lido do texto bruto).
  const mTit = bruto.match(/EDI[ÇC][ÃA]O\s+N\.\s*(\d+)\s*:\s*([^<\n]+)/i);
  const nEd = String(n || (mTit && mTit[1]) || "") || null;
  const titulo = mTit ? limpa(mTit[2]) : null;
  const materia = (bruto.match(/clsMateriaJT">\s*([^<]+)</) || [])[1];
  const data = (bruto.match(/disponibilizada em:\s*(?:<[^>]+>\s*)*(\d{2}\/\d{2}\/\d{4})/i) || [])[1] || null;
  const doc = new DOMParser().parseFromString(bruto, "text/html");
  doc.querySelectorAll("script, style").forEach((e) => e.remove());
  const itens = [];
  doc.querySelectorAll(".clsTemasJT.redacaoAtual").forEach((bloco) => {
    const bruta = limpa(bloco.querySelector(".clsSubmitPesquisaTema")?.textContent);
    const m = bruta.match(/^(\d+)\)\s*([\s\S]+)$/);
    if (!m || m[2].length < 15) return;
    const precedentes = [...limpa(bloco.textContent).matchAll(/((?:(?:AgInt|AgRg|EDcl|EREsp)\s+(?:n[oa]s?\s+)?)*(?:REsp|AREsp|RHC|HC|CC|RMS|MS|EREsp|Pet|Rcl|AgInt|AgRg|EDcl)\s+\d[\d.]*\/[A-Z]{2})\s*,\s*Rel\./g)].map((x) => limpa(x[1]));
    itens.push({
      referencia: `Jurisprudência em Teses ${nEd}, tese ${m[1]} STJ`,
      texto: limpa(m[2]),
      observacao: precedentes.length ? `Precedentes: ${[...new Set(precedentes)].slice(0, 3).join("; ")}` : "",
      tribunal: "STJ",
      orgao: null,
      ramo: materia ? tituloPt(materia) : null,
      assunto: titulo ? tituloPt(titulo).slice(0, 90) : null,
      processo: null,
      tema: null,
      dataJulgamento: null,
      categoria: "Jurisprudência em Teses",
      // O próprio STJ marca a tese que caiu («12) Tese superada pelo Tema … do STF»).
      status: /\b(tese\s+)?(superad[ao]|cancelad[ao])\b/i.test(m[2].slice(0, 80)) ? "superado" : "vigente",
      nInformativo: nEd,
      dataDivulgacao: data,
    });
  });
  return itens;
}

async function ultimoJT() {
  const { status, texto } = await baixarTexto(LISTA_JT);
  if (status !== 200 || !texto) throw new Error(`STJ (Teses) respondeu ${status}`);
  const ed = parseListaJT(texto);
  if (!ed.length) throw new Error("lista da Jurisprudência em Teses sem edições");
  return { n: ed[0].n, data: null, titulo: ed[0].titulo, url: ed[0].url };
}

// Fontes: STF e STJ (Informativos) e JT (Jurisprudência em Teses do STJ).
export const FONTES = ["STF", "STJ", "JT"];
export const rotuloFonte = (f) => (f === "JT" ? "Teses STJ" : f);
const nomeEdicao = (f, n) => (f === "JT" ? `a Jurisprudência em Teses ${n}` : `o Informativo ${n} do ${f}`);

// Consulta as fontes (no máximo a cada 12 h, salvo `forcar`). Falha de uma não derruba as outras.
export async function verificarNovidades({ forcar = false } = {}) {
  const e = lerEstado();
  if (!forcar && e.verificadoEm && Date.now() - e.verificadoEm < INTERVALO_MS) return e;
  const res = await Promise.allSettled([ultimoSTF(e.STF), ultimoSTJ(), ultimoJT()]);
  const novo = { ...e, verificadoEm: Date.now(), erros: {} };
  FONTES.forEach((f, i) => { if (res[i].status === "fulfilled") novo[f] = res[i].value; else novo.erros[f] = String(res[i].reason?.message || res[i].reason); });
  gravarEstado(novo);
  return novo;
}

export function marcarAvisado(trib, n) {
  const e = lerEstado();
  e.avisados = { ...(e.avisados || {}), [trib]: n };
  gravarEstado(e);
}

// Maior nº já importado, por fonte (JT = edições da Jurisprudência em Teses).
export function ultimoImportado(st, fonte) {
  let max = 0;
  for (const i of st.indicacoes || []) {
    if (i.tipo !== "juris" || !i.nInformativo) continue;
    const ehTeses = /teses/i.test(i.categoria || "");
    if (fonte === "JT" ? !ehTeses : (ehTeses || /enunciado/i.test(i.categoria || "") || String(i.tribunal || "").toUpperCase() !== fonte)) continue;
    const n = parseInt((String(i.nInformativo).match(/\d+/) || ["0"])[0], 10);
    if (n > max) max = n;
  }
  return max;
}

// Edições oficiais mais novas que o importado (para o selo e o aviso).
export function novidadesPendentes(st) {
  const e = lerEstado();
  return FONTES.filter((t) => e[t] && e[t].n > ultimoImportado(st, t)).map((t) => ({ trib: t, ...e[t] }));
}

// Baixa uma edição e devolve { itens, texto } (itens vazios → o chamador cai no caminho com IA).
export async function baixarInformativo(trib, n) {
  const url = trib === "STF" ? urlSTF(n) : trib === "JT" ? urlJT(n) : urlSTJ(n);
  const { status, texto } = await baixarTexto(url);
  if (status !== 200 || !texto) throw new Error(`O site do ${trib === "JT" ? "STJ" : trib} respondeu ${status || "sem conexão"}.`);
  const itens = trib === "STF" ? parseInformativoSTF(texto, { n }) : trib === "JT" ? parseJT(texto, { n }) : parseInformativoSTJ(texto, { n });
  return { itens, texto: itens.length ? "" : textoDaPagina(texto), url };
}

// Fluxo completo de interface: baixa, monta os itens e abre a revisão do importador.
export async function importarInformativoUI(app, trib, n) {
  const { toast, toastCarregando } = await import("./ui.js");
  const alvo = n || lerEstado()[trib]?.n;
  if (!alvo) return toast(`Ainda não sei qual é a última edição (${rotuloFonte(trib)}). Toque em «Verificar».`, "erro");
  const fecharCarregando = toastCarregando(`Baixando ${nomeEdicao(trib, alvo)}…`);
  let r;
  try { r = await baixarInformativo(trib, alvo); }
  catch (err) { fecharCarregando(); return toast(err.message || "Não consegui baixar a edição.", "erro"); }
  fecharCarregando();
  const { abrirAdicionarIndicacao } = await import("./screens/leiseca/importar.js");
  if (r.itens.length) {
    abrirAdicionarIndicacao(app, "juris", "meta", { itens: r.itens, tribunal: trib === "JT" ? "STJ" : trib });
    toast(`${r.itens.length} ${trib === "JT" ? "teses" : "julgados"} d${nomeEdicao(trib, alvo)}. Revise e adicione.`);
  } else {
    abrirAdicionarIndicacao(app, "juris", "meta", { textoInicial: `${trib === "JT" ? "Jurisprudência em Teses" : "Informativo"} nº ${alvo} — ${trib === "JT" ? "STJ" : trib}\n\n${r.texto}` });
    toast("Não reconheci o formato desta edição; o texto veio para você conferir e processar.", "erro");
  }
}

// Linha do selo: «Saiu o nº N · Importar» para o que é novo.
export function chipNovidadeHTML(trib, info) {
  const dica = trib === "JT" ? `Baixar a Jurisprudência em Teses ${info.n}${info.titulo ? ` (${info.titulo})` : ""} e revisar as teses antes de adicionar.` : `Baixar o Informativo ${info.n} do ${trib} e revisar os julgados antes de adicionar.`;
  return `<button class="ui-novo" data-action="importar-informativo" data-trib="${esc(trib)}" data-n="${esc(info.n)}" data-tip="${esc(dica)}">Saiu o nº ${esc(info.n)} · Importar</button>`;
}

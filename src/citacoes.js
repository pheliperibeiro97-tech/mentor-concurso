// EXTRAÇÃO DE CITAÇÕES JURÍDICAS de um material (v0.24). Módulo PURO (sem DOM, sem store): recebe
// o texto (página a página, quando o material guarda a paginação) e devolve CANDIDATOS para o
// usuário revisar. Nada aqui grava coisa alguma.
//
// Estados de cada candidato (sem «confiança %»: um número não calibrado só enganaria):
//   explicita      a citação está escrita no texto com dispositivo e norma (art. 186 do CC;
//                  Súmula 331 do TST; REsp 1.234.567/SP) — achada por regra, sem IA;
//   incompleta     está escrita, mas falta parte para identificar (art. 5º sem a lei; Súmula 7
//                  sem o tribunal; Lei 8.112/1990 sem o artigo);
//   inferida       a IA apontou e o trecho que ela devolveu FOI localizado no texto, mas a regra
//                  não reconhece a forma (citação indireta, por extenso…);
//   nao-localizada a IA apontou e o trecho não existe no texto: pode ser invenção. Nunca entra
//                  marcada.
// `incluirPorPadrao` só é true para «explicita»; o resto começa desmarcado.

const SIGLAS = [
  [/^(cf|crfb|constitui[çc][aã]o(\s+federal)?(\s+de\s+1988)?|carta\s+magna)$/i, "CF"],
  [/^(adct|ato\s+das\s+disposi[çc][oõ]es\s+constitucionais\s+transit[oó]rias)$/i, "ADCT"],
  [/^(cc|c[oó]digo\s+civil)$/i, "CC"],
  [/^(cpc|c[oó]digo\s+de\s+processo\s+civil)$/i, "CPC"],
  [/^(cp|c[oó]digo\s+penal)$/i, "CP"],
  [/^(cpp|c[oó]digo\s+de\s+processo\s+penal)$/i, "CPP"],
  [/^(cdc|c[oó]digo\s+de\s+defesa\s+do\s+consumidor)$/i, "CDC"],
  [/^(ctn|c[oó]digo\s+tribut[aá]rio\s+nacional)$/i, "CTN"],
  [/^(clt|consolida[çc][aã]o\s+das\s+leis\s+do\s+trabalho)$/i, "CLT"],
  [/^(eca|estatuto\s+da\s+crian[çc]a\s+e\s+do\s+adolescente)$/i, "ECA"],
  [/^(lindb|lei\s+de\s+introdu[çc][aã]o\s+[aàs]+\s+normas\s+do\s+direito\s+brasileiro)$/i, "LINDB"],
];
const NORMA_RX = String.raw`(?:CF|CRFB|ADCT|CC|CPC|CPP|CP|CDC|CTN|CLT|ECA|LINDB|Constitui[çc][ãa]o(?:\s+Federal)?(?:\s+de\s+1988)?|Carta\s+Magna|C[óo]digo\s+(?:Civil|Penal|de\s+Processo\s+Civil|de\s+Processo\s+Penal|de\s+Defesa\s+do\s+Consumidor|Tribut[áa]rio\s+Nacional)|Consolida[çc][ãa]o\s+das\s+Leis\s+do\s+Trabalho|Estatuto\s+da\s+Crian[çc]a\s+e\s+do\s+Adolescente|Lei\s+(?:Complementar\s+)?(?:n[º°o.]*\s*)?\d{1,2}\.?\d{3}(?:\/\d{2,4})?)`;

export function siglaNorma(txt) {
  const t = String(txt || "").replace(/\s+/g, " ").trim();
  for (const [rx, s] of SIGLAS) if (rx.test(t)) return s;
  const m = t.match(/^Lei\s+(Complementar\s+)?(?:n[º°o.]*\s*)?(\d{1,2})\.?(\d{3})(?:\/(\d{2,4}))?$/i);
  if (m) {
    let ano = m[4] || "";
    if (ano.length === 2) ano = (Number(ano) > 30 ? "19" : "20") + ano;
    return `${m[1] ? "LC" : "Lei"} ${m[2]}.${m[3]}${ano ? "/" + ano : ""}`;
  }
  return t;
}

// Ordinal só até o 9 (art. 1º … 9º; art. 10 em diante sem o «º»), como na redação oficial.
const ordArt = (n) => { const x = String(n).replace(/[º°o]$/i, ""); return /^\d+$/.test(x) && Number(x) < 10 ? `${x}º` : x.toUpperCase(); };
const normEsp = (s) => String(s || "").replace(/\s+/g, " ").trim();

// Chave de duplicidade: mesma norma + mesmo dispositivo; julgado pelo tribunal + identificador.
export function chaveCitacao(c) {
  const N = (s) => String(s || "").toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Z0-9]/g, "");
  if (c.tipo === "lei") return "LEI|" + N(c.norma) + "|" + N(c.dispositivo);
  return "JUR|" + N(c.tribunal) + "|" + N(c.identificador);
}

// Trecho de origem: a frase em volta (até ~220 caracteres), sem cortar palavra.
function trechoEm(texto, ini, fim) {
  let a = Math.max(0, ini - 110), b = Math.min(texto.length, fim + 110);
  const pa = texto.lastIndexOf(". ", ini); if (pa >= 0 && pa > ini - 160) a = pa + 2;
  const pb = texto.indexOf(". ", fim); if (pb >= 0 && pb < fim + 160) b = pb + 1;
  while (a > 0 && /\S/.test(texto[a - 1])) a--;
  while (b < texto.length && /\S/.test(texto[b])) b++;
  return (a > 0 ? "…" : "") + normEsp(texto.slice(a, b)) + (b < texto.length ? "…" : "");
}

// ---------------------------------------------------------------- regras (sem IA)
const RX_ART = new RegExp(
  String.raw`\b(arts?\.|artigos?)\s*((?:\d{1,3}\.\d{3}(?!\d)|\d+)[º°o]?(?:-[A-Z])?)` + // art. 186 / arts. 186
    String.raw`((?:\s*(?:,|e|a|ao|até)\s*(?:\d{1,3}\.\d{3}(?!\d)|\d+)[º°o]?(?:-[A-Z])?)*)` + // , 187 e 188 / a 302
    String.raw`((?:\s*,?\s*(?:§\s*\d+[º°o]?|§§\s*[\d,º°\se]+|par[áa]grafo\s+[úu]nico|caput|inc(?:iso)?s?\.?\s*[IVXLCDM]+|al[íi]nea\s*["“]?[a-z]["”]?))*)` + // § 2º, inciso IV
    String.raw`(?:\s*,?\s*(?:d[aoe]s?|desta|dessa|na|no)?\s*(` + NORMA_RX + String.raw`))?`,
  "gi"
);
const RX_LEI_SOLTA = new RegExp(String.raw`\b(Lei\s+(?:Complementar\s+)?(?:n[º°o.]*\s*)?\d{1,2}\.?\d{3}(?:\/\d{2,4})?)`, "gi");
const RX_SV = /\bS[úu]mula\s+Vinculante\s*(?:n[º°o.]*\s*)?(\d{1,3})/gi;
const RX_SUM = /\bS[úu]mula\s*(?:n[º°o.]*\s*)?(\d{1,4})(?!\d)(?:\s*,?\s*d[oa]\s+(STF|STJ|TST|TSE|STM|TCU|TNU))?/gi;
const RX_TEMA = /\bTema\s*(?:n[º°o.]*\s*)?(\d{1,2}\.?\d{0,3})(?:\s*(?:da\s+Repercuss[ãa]o\s+Geral|dos?\s+(?:Recursos?\s+)?Repetitivos?))?(?:\s*,?\s*d[oa]\s+(STF|STJ))?/gi;
const RX_PROC = /\b(REsp|AREsp|EREsp|AgInt\s+no\s+REsp|AgRg\s+no\s+REsp|RE|ARE|HC|RHC|MS|RMS|ADI|ADC|ADO|ADPF|Rcl|CC)\s*(?:n[º°o.]*\s*)?(\d{1,3}(?:\.\d{3})+|\d{1,7})(?:\s*\/\s*([A-Z]{2}))?(?!\d)/g;
const RX_INFO = /\bInformativo\s*(?:n[º°o.]*\s*)?(\d{2,4})(?:\s*,?\s*d[oa]\s+(STF|STJ))?/gi;
const TRIB_PROC = { REsp: "STJ", AREsp: "STJ", EREsp: "STJ", HC: "", RHC: "", MS: "", RMS: "STJ", RE: "STF", ARE: "STF", ADI: "STF", ADC: "STF", ADO: "STF", ADPF: "STF", Rcl: "", CC: "" };

function expandirArtigos(primeiro, resto) {
  const r = String(resto || "");
  if (/\b(a|ao|até)\b/.test(r)) {
    const fim = (r.match(/(?:\d{1,3}\.\d{3}(?!\d)|\d+)[º°o]?(?:-[A-Z])?/g) || []).pop();
    return [{ dispositivo: `arts. ${ordArt(primeiro)} a ${ordArt(fim)}`, faixa: true }];
  }
  const outros = r.match(/(?:\d{1,3}\.\d{3}(?!\d)|\d+)[º°o]?(?:-[A-Z])?/g) || [];
  return [primeiro, ...outros].map((n) => ({ dispositivo: `art. ${ordArt(n)}` }));
}
function complemento(s) {
  return normEsp(String(s || "").replace(/^\s*,\s*/, "").replace(/\binc(?:iso)?s?\.?\s*/i, "inciso ").replace(/par[áa]grafo\s+[úu]nico/i, "parágrafo único").replace(/al[íi]nea\s*["“]?([a-z])["”]?/i, "alínea $1").replace(/\s*,\s*/g, ", "));
}

// `paginas`: [{ local, texto }] — `local` é o rótulo de localização pronto («p. 12») ou "" quando
// o material não guarda paginação. Devolve candidatos com ocorrências agrupadas por chave.
export function extrairCitacoes(paginas) {
  const mapa = new Map();
  let seq = 0;
  const add = (c, texto, ini, fim, local) => {
    c.chave = chaveCitacao(c);
    // Sem o dado que distingue (julgado sem tribunal; artigo sem a lei), duas ocorrências iguais
    // podem ser de cortes ou leis diferentes: NÃO se fundem. Cada uma fica como item próprio.
    if ((c.tipo === "juris" && !c.tribunal) || (c.tipo === "lei" && !c.norma)) c.chave += "#" + ++seq;
    const oc = { local: local || "", trecho: trechoEm(texto, ini, fim), literal: normEsp(texto.slice(ini, fim)) };
    if (mapa.has(c.chave)) {
      const e = mapa.get(c.chave);
      if (e.ocorrencias.length < 8 && !e.ocorrencias.some((o) => o.trecho === oc.trecho)) e.ocorrencias.push(oc);
      e.vezes++;
      return;
    }
    mapa.set(c.chave, { ...c, ocorrencias: [oc], vezes: 1, origem: "regra" });
  };
  for (const pg of paginas || []) {
    const texto = String(pg.texto || "");
    if (!texto.trim()) continue;
    const ocupado = []; // trechos já usados (lei solta dentro de «art. X da Lei Y» não duplica)
    for (const m of texto.matchAll(RX_ART)) {
      const ini = m.index, fim = ini + m[0].length;
      ocupado.push([ini, fim]);
      const norma = m[5] ? siglaNorma(m[5]) : "";
      const comp = complemento(m[4]);
      for (const a of expandirArtigos(m[2], m[3])) {
        const dispositivo = a.dispositivo + (comp && !a.faixa ? `, ${comp}` : "");
        add({ tipo: "lei", norma, dispositivo, referencia: norma ? `${dispositivo}, ${norma}` : dispositivo, estado: norma ? "explicita" : "incompleta", falta: norma ? "" : "Falta a lei (o texto não diz de qual norma é este artigo)." }, texto, ini, fim, pg.local);
      }
    }
    for (const m of texto.matchAll(RX_LEI_SOLTA)) {
      const ini = m.index, fim = ini + m[0].length;
      if (ocupado.some(([a, b]) => ini >= a && fim <= b)) continue;
      const norma = siglaNorma(m[1]);
      add({ tipo: "lei", norma, dispositivo: "", referencia: norma, estado: "incompleta", falta: "Cita a lei inteira, sem artigo." }, texto, ini, fim, pg.local);
    }
    for (const m of texto.matchAll(RX_SV)) add({ tipo: "juris", tribunal: "STF", identificador: `SV ${m[1]}`, categoria: "Súmula Vinculante", referencia: `Súmula Vinculante ${m[1]}`, estado: "explicita", falta: "" }, texto, m.index, m.index + m[0].length, pg.local);
    for (const m of texto.matchAll(RX_SUM)) {
      if (/vinculante/i.test(texto.slice(m.index, m.index + 30))) continue;
      const trib = (m[2] || "").toUpperCase();
      add({ tipo: "juris", tribunal: trib, identificador: `SUM ${m[1]}`, categoria: "Súmula", referencia: `Súmula ${m[1]}${trib ? ` do ${trib}` : ""}`, estado: trib ? "explicita" : "incompleta", falta: trib ? "" : "Falta o tribunal da súmula." }, texto, m.index, m.index + m[0].length, pg.local);
    }
    for (const m of texto.matchAll(RX_TEMA)) {
      const trib = (m[2] || "").toUpperCase();
      const num = m[1].replace(/\./g, "");
      add({ tipo: "juris", tribunal: trib, identificador: `TEMA ${num}`, categoria: "Tema repetitivo", referencia: `Tema ${num}${trib ? ` do ${trib}` : ""}`, estado: trib ? "explicita" : "incompleta", falta: trib ? "" : "Falta o tribunal do tema." }, texto, m.index, m.index + m[0].length, pg.local);
    }
    for (const m of texto.matchAll(RX_PROC)) {
      const cls = m[1].replace(/\s+/g, " ");
      // Tribunal: escrito logo depois («…/SP, do STJ», «(STF)») ou deduzido da CLASSE quando ela só
      // existe num tribunal (REsp → STJ; RE, ADI → STF). HC, RHC, MS, RMS, CC e Rcl existem em
      // vários: sem o tribunal escrito, a referência é INCOMPLETA (não dá para distinguir).
      const depois = texto.slice(m.index + m[0].length, m.index + m[0].length + 24);
      const mt = depois.match(/^\s*[,(]?\s*(?:d[oa]\s+)?(STF|STJ|TST|TSE|STM|TRF\d|TJ[A-Z]{2})\b/);
      const trib = mt ? mt[1] : TRIB_PROC[cls.split(" ").pop()] || "";
      const fimM = m.index + m[0].length + (mt ? mt[0].length : 0);
      const id = `${cls} ${m[2]}${m[3] ? "/" + m[3] : ""}`;
      add({ tipo: "juris", tribunal: trib, identificador: id, categoria: "Precedente", referencia: `${id}${trib ? ` (${trib})` : ""}`, processo: id, estado: trib ? "explicita" : "incompleta", falta: trib ? "" : `Falta o tribunal: ${cls} existe em vários tribunais e o texto não diz qual.` }, texto, m.index, fimM, pg.local);
    }
    for (const m of texto.matchAll(RX_INFO)) {
      const trib = (m[2] || "").toUpperCase();
      add({ tipo: "juris", tribunal: trib, identificador: `INF ${m[1]}`, categoria: "Informativo", referencia: `Informativo ${m[1]}${trib ? ` do ${trib}` : ""}`, estado: trib ? "explicita" : "incompleta", falta: trib ? "" : "Falta o tribunal do informativo." }, texto, m.index, m.index + m[0].length, pg.local);
    }
  }
  return [...mapa.values()];
}

// ---------------------------------------------------------------- resposta da IA → candidatos
// A IA devolve [{ tipo, referencia, trecho }]. Cada item é conferido contra o TEXTO: o trecho tem
// de existir nele (comparação sem acento/caixa/espaços). Achado → «inferida»; não achado →
// «nao-localizada». Se a regra já tinha a mesma chave, só soma a confirmação (fica «explicita»).
const semAc = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
export function conferirSugestoesIA(sugestoes, paginas, existentes) {
  const porChave = new Map(existentes.map((c) => [c.chave, c]));
  const novos = [];
  for (const s of Array.isArray(sugestoes) ? sugestoes : []) {
    const tipo = s && s.tipo === "juris" ? "juris" : "lei";
    const ref = normEsp(s && s.referencia);
    if (!ref) continue;
    const trecho = normEsp(s && s.trecho);
    const alvo = semAc(trecho).slice(0, 80);
    let onde = null;
    if (alvo.length >= 12) for (const pg of paginas) { const i = semAc(pg.texto).indexOf(alvo); if (i >= 0) { onde = pg; break; } }
    // Lê a referência com as mesmas regras, para normalizar (e casar com o que a regra já achou).
    const [lida] = extrairCitacoes([{ local: "", texto: ref }]);
    const c = lida ? { ...lida, ocorrencias: [], vezes: 0 } : { tipo, norma: "", dispositivo: ref, tribunal: "", identificador: ref, referencia: ref, falta: "", ocorrencias: [], vezes: 0 };
    c.chave = chaveCitacao(c);
    if (porChave.has(c.chave)) { porChave.get(c.chave).confirmadaIA = true; continue; }
    c.origem = "ia";
    c.estado = onde ? "inferida" : "nao-localizada";
    c.falta = onde ? "Achada pela IA (o texto não traz a citação no formato padrão). Confira." : "A IA apontou, mas o trecho não foi encontrado no material: pode não existir.";
    c.ocorrencias = trecho ? [{ local: onde ? onde.local : "", trecho: (onde ? "" : "Trecho devolvido pela IA: ") + trecho.slice(0, 240), literal: trecho }] : [];
    c.vezes = onde ? 1 : 0;
    porChave.set(c.chave, c);
    novos.push(c);
  }
  return novos;
}

export const incluirPorPadrao = (c) => c.estado === "explicita";

// Duplicidade com o que JÁ existe no app (indicações são da conta, valem para todos os concursos).
// Devolve { ind, como } ou null. `como`:
//   "citada"   já é referência citada (de outro material): ao confirmar, só se SOMA a origem;
//   "importada" o texto da norma/julgado já está no app: ele NÃO é alterado; a citação fica como
//              registro próprio, ligado a ele (para não perder a proveniência);
//   "meta"     já é meta de leitura: idem, registro próprio ligado.
// Itens sem o dado que distingue (sem lei / sem tribunal) nunca casam com nada.
// Tipo visível de uma indicação: a citada guarda o seu em `citada.tipo` (o `tipo` dela é «citacao»,
// para versões antigas não a listarem); registros do contrato anterior (tipo lei/juris) continuam valendo.
export function tipoIndicacao(i) {
  if (!i) return "lei";
  if (i.citada) return i.citada.tipo || (i.tipo === "juris" ? "juris" : "lei");
  return i.tipo || "lei";
}
export function acharExistente(c, indicacoes) {
  if (String(c.chave || "").includes("#")) return null;
  // Prioridade: a referência CITADA igual (soma a origem nela) > texto importado > meta. Sem isso,
  // com texto importado E citada já existentes, criava-se uma segunda citada.
  let achado = null;
  for (const i of indicacoes || []) {
    if (tipoIndicacao(i) !== c.tipo) continue;
    const [lida] = extrairCitacoes([{ local: "", texto: i.referencia || "" }]);
    if (!lida || lida.chave !== c.chave) continue;
    const como = i.citada ? "citada" : i.metaLeitura ? "meta" : "importada";
    if (como === "citada") return { ind: i, como };
    if (!achado || (achado.como === "meta" && como === "importada")) achado = { ind: i, como };
  }
  return achado;
}
// Junta citadas com a MESMA referência (mesmo tipo visível e mesma chave; nunca as «#», que não
// se fundem). Fica a mais antiga (criadoEm, depois id), com a união das origens em ordem fixa
// (em, docId, local); o estado mais firme vence (explícita > inferida > incompleta > não localizada).
// Determinística: aparelhos diferentes com o mesmo conjunto chegam ao mesmo resultado. Edita a
// guardada NO LUGAR e devolve os ids a remover.
const FIRMEZA = { explicita: 4, inferida: 3, incompleta: 2, "nao-localizada": 1 };
export function consolidarCitadasEm(indicacoes) {
  const grupos = new Map();
  for (const i of indicacoes || []) {
    if (!i || !i.citada) continue;
    const [lida] = extrairCitacoes([{ local: "", texto: i.referencia || "" }]);
    const k = lida && !String(lida.chave || "").includes("#") ? tipoIndicacao(i) + "|" + lida.chave : null;
    if (!k) continue;
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(i);
  }
  const removidas = [];
  for (const g of grupos.values()) {
    if (g.length < 2) continue;
    g.sort((a, b) => String(a.criadoEm || "").localeCompare(String(b.criadoEm || "")) || String(a.id).localeCompare(String(b.id)));
    const [fica, ...resto] = g;
    const todas = g.flatMap((x) => x.citada.origens || []).slice().sort((a, b) => String(a.em || "").localeCompare(String(b.em || "")) || String(a.docId || "").localeCompare(String(b.docId || "")) || String(a.local || "").localeCompare(String(b.local || "")));
    const vistas = new Set(); const origens = [];
    for (const o of todas) { const k = (o.docId || "-") + "|" + (o.local || ""); if (vistas.has(k)) continue; vistas.add(k); origens.push(o.id ? o : { id: k, ...o }); }
    const estado = g.map((x) => x.citada.estado).sort((a, b) => (FIRMEZA[b] || 0) - (FIRMEZA[a] || 0))[0] || fica.citada.estado;
    const ligadaA = fica.citada.ligadaA || (resto.find((x) => x.citada.ligadaA) || { citada: {} }).citada.ligadaA || null;
    fica.citada = { ...fica.citada, estado, ligadaA, origens };
    for (const x of resto) removidas.push(x.id);
  }
  return { removidas };
}
export const ROTULO_EXISTENTE = {
  citada: "já citada em outro material: confirmar soma esta origem",
  importada: "o texto já está no app: ele não muda; a citação fica ligada a ele",
  meta: "já é meta de leitura: ela não muda; a citação fica ligada a ela",
};

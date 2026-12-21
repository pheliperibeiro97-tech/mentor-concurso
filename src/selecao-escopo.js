// SELEÇÃO DE ESCOPO E CAPÍTULOS POR RELEVÂNCIA (P45) — módulo puro.
//
// Decide o que vai para a IA na geração de questões (MC e C/E) com fonte:
// - Até LIMITE_ESCOPO_INTEIRO_QUESTOES (60.000 chars): envia toda a teoria aproveitável em 1 bloco.
// - Acima disso, com capítulos/seções reconhecíveis: escolhe capítulos inteiros por
//   relevância local (foco/tópico, título, matéria cobrável, menos usados), reordena na ordem do
//   documento, preserva caminho de títulos sanitizado por D5 e marca cortes entre não contíguos.
// - Acima disso, sem títulos reconhecíveis: fallback para trechos espalhados (amostra).
//
// Limitação explícita: tanto a remoção de questões de prova reconhecidas (separarQuestoes /
// tirarConhecidas) quanto a sanitização D5 de rótulos são FILTROS HEURÍSTICOS — podem não
// reconhecer todas as questões reais ou identificadores em formatos atípicos.
import { MARCA, separarQuestoes, tirarConhecidas, semMarcas, temTeoria } from "./questoes-reais.js";
import { semSumario, dividir, escolherPartes, escolhaPorTopico, usosPorParte, pareceQuestao } from "./partes-material.js";
import { termosDoFoco, pontuar } from "./relevancia.js";
import { semBanca } from "./questoes-conferencia.js";
import { temJurisprudencia } from "./modalidades-banca.js";

// Quanto do material vai inteiro num lote de questões (≈ 17 mil tokens de fonte). Onda 4 (5.1, princípio 2): eram
// 24.000 «para caber na cota gratuita», mas o limite real do plano grátis é de ritmo, não de tamanho; a revisão da IA
// leva só o trecho de cada item. Acima disto, capítulos inteiros por relevância, como antes.
export const LIMITE_ESCOPO_INTEIRO_QUESTOES = 60000;

export const MARCADOR_OMISSAO_SECAO = "[... trecho omitido entre seções ...]";
export const MARCADOR_OMISSAO_TRECHO = "[... trecho omitido ...]";

// ---------- sanitização D5 de rótulos enviados à IA (sem alterar títulos salvos na interface) ----------
const RE_ORGAO_ANO = /\b(?:TJ[A-Z]{2}|TRF\s*\d?|TRT\s*\d{0,2}|TRE[A-Z]{0,2}|MP[A-Z]{0,2}|DPE[A-Z]{0,2}|PG[EM][A-Z]{0,2}|TCE[A-Z]{0,2}|TCU|OAB|ENAM|PF|PRF|PC[A-Z]{2}|PM[A-Z]{2}|SEFAZ|INSS|AGU|BACEN|RFB)\s*(?:[-–/]\s*)?(?:19|20)\d{2}\b/gi;
const RE_ORGAO_ROTULO = /\b(?:TJ[A-Z]{2}|TRF\s*\d?|TRT\s*\d{0,2}|TRE[A-Z]{0,2}|MP[A-Z]{0,2}|DPE[A-Z]{0,2}|PG[EM][A-Z]{0,2}|TCE[A-Z]{0,2}|TCU|OAB|ENAM|SEFAZ|INSS|AGU|BACEN|RFB)\b/gi;
const RE_PROVA_ANO = /\b(?:prova|concurso|simulado|caderno\s+de\s+provas?|exame)\s+(?:d[aoe]\s+)?(?:19|20)\d{2}\b/gi;
const RE_ORGAO_ISOLADO_PROVA = /\b(?:prova|concurso|simulado)\s+(?:d[aoe]\s+)?(?:TJ[A-Z]{2}|TRF\s*\d?|TRT\s*\d{0,2}|TRE[A-Z]{0,2}|MP[A-Z]{0,2}|DPE[A-Z]{0,2}|PG[EM][A-Z]{0,2}|TCE[A-Z]{0,2}|TCU|OAB|ENAM)\b/gi;
// Ano solto entre parênteses ou após separador que NÃO faz parte de diploma legal (Lei 8.078/1990, Decreto 10.000/2019, etc.)
const RE_ANO_PAREN = /\(\s*(?:19|20)\d{2}\s*\)/g;
const RE_ANO_SOLTO = /(?<![/\d.])(?<!\b(?:lei|decreto|lc|ec|mp|portaria|resolu[çc][ãa]o|instru[çc][ãa]o|emenda|medida|c[óo]digo|cf|cpc|cpp|cc|cp|cdc|clt|ctn|eca|lindb|s[úu]mula|tema|enunciado)\s+(?:n[.º°]?\s*)?(?:[\d.]+\s*[-/]?\s*)?)\b(?:19|20)\d{2}\b(?!\s*\/)/gi;

export function sanitizarRotuloD5(rotulo, nomesExtras = [], fallback = "Material de apoio") {
  let s = String(rotulo || "").trim();
  if (!s) return fallback;
  s = semBanca(s, nomesExtras);
  s = s.replace(RE_ORGAO_ANO, " ");
  s = s.replace(RE_PROVA_ANO, " ");
  s = s.replace(RE_ORGAO_ISOLADO_PROVA, " ");
  s = s.replace(RE_ORGAO_ROTULO, " ");
  s = s.replace(RE_ANO_PAREN, " ");
  s = s.replace(RE_ANO_SOLTO, (m, offset, full) => {
    const antes = full.slice(Math.max(0, offset - 28), offset);
    if (/(?:lei|decreto|lc|ec|mp|portaria|resolu[çc][ãa]o|c[óo]digo|cf|cpc|cpp|cc|cp|cdc|clt|ctn|eca|s[úu]mula|tema|art\.?)\b[^,;]*$/i.test(antes)) {
      return m;
    }
    return " ";
  });
  s = s
    .replace(/\(\s*[-–—·,:/|]*\s*\)/g, " ")
    .replace(/\s*[-–—·:|/]\s*[-–—·:|/]+\s*/g, " — ")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s\-–—·,;:./|]+|[\s\-–—·,;:./|]+$/g, "")
    .trim();
  return s.length >= 2 ? s : fallback;
}

// Sanitiza linhas curtas de cabeçalho/metadado identificador de banca/órgão/ano no corpo do texto
// extraído (ex.: "Apostila FGV 2024 - TJSP"), preservando referências legais e prosa jurídica.
// Filtro heurístico (D5): atua só em linhas curtas com sinal explícito de banca/órgão+ano/prova.
const RE_LINHA_TEM_D5 = /\b(?:cebraspe|cespe|fgv|fcc|vunesp|cesgranrio|ibfc|idecan|quadrix|iades|consulplan|fundatec|ibade|aocp|funrio|fepese|nucepe|objetiva concursos)\b|\b(?:TJ[A-Z]{2}|TRF\s*\d?|TRT\s*\d{0,2}|TRE[A-Z]{0,2}|MP[A-Z]{0,2}|DPE[A-Z]{0,2}|PG[EM][A-Z]{0,2}|TCE[A-Z]{0,2}|TCU|OAB|ENAM|PF|PRF|PC[A-Z]{2}|PM[A-Z]{2}|SEFAZ|INSS|AGU|BACEN|RFB)\s*(?:[-–/]\s*)?(?:19|20)\d{2}\b|\b(?:prova|concurso|simulado|caderno\s+de\s+provas?)\s+(?:d[aoe]\s+)?(?:19|20)\d{2}\b/i;

export function sanitizarCabecalhosD5NoTexto(texto, nomesExtras = []) {
  const linhas = String(texto || "").split(/\r?\n/);
  const extrasRe = (nomesExtras || [])
    .map((x) => String(x || "").trim())
    .filter((x) => x.length >= 3 && !/^(a definir|pr[óo]pria|outr[ao]s?|nenhuma|n[ãa]o\b.*)$/i.test(x))
    .map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const reExtra = extrasRe.length ? new RegExp(`(?<![\\p{L}\\d])(?:${extrasRe.join("|")})(?![\\p{L}\\d])`, "iu") : null;
  const out = [];
  for (const linha of linhas) {
    const t = linha.trim();
    const ehCabecalhoCurto = t.length > 0 && t.length <= 120 && !/[.;!?]\s+\p{Lu}/u.test(t);
    if (ehCabecalhoCurto && (RE_LINHA_TEM_D5.test(t) || (reExtra && reExtra.test(t)))) {
      const limpa = sanitizarRotuloD5(t, nomesExtras, "");
      if (limpa) out.push(limpa);
      continue;
    }
    out.push(linha);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

// ---------- limpeza por fonte ANTES da extração de seções, seleção e consolidação ----------
// Filtro heurístico: remove questões de prova reconhecíveis, questões reais conhecidas do acervo,
// sumário embutido e cabeçalhos identificadores de banca/órgão/ano (D5). Pode não reconhecer
// todas as questões reais ou identificadores em formatos atípicos.
export function limparFonteParaSelecao(texto, questoesConhecidas = [], { nomesBanca = [] } = {}) {
  const original = String(texto || "");
  if (!original.trim()) {
    return { texto: "", retirouQuestoes: false, retirouSumario: false, temTeoria: false };
  }
  // Remove sumário primeiro para evitar que entradas numeradas do índice confundam o detector de questões.
  const semInd = semSumario(original);
  const retirouSumario = semInd.length < original.length && temTeoria(semInd);
  const base = retirouSumario ? semInd : original;
  const sep = separarQuestoes(base);
  const limpo = tirarConhecidas([{ texto: sep.texto }], questoesConhecidas || [])[0].texto;
  const retirouQuestoes = Boolean(sep.retirou || limpo.includes(MARCA));
  const semM = limpo.includes(MARCA) ? semMarcas(limpo) : limpo;
  const t = sanitizarCabecalhosD5NoTexto(semM, nomesBanca);
  if (retirouQuestoes && !temTeoria(t)) {
    return { texto: "", retirouQuestoes: true, retirouSumario, temTeoria: false };
  }
  return {
    texto: t.trim(),
    retirouQuestoes,
    retirouSumario,
    temTeoria: temTeoria(t),
  };
}

// ---------- extração determinística de capítulos/seções ----------
const RE_CAP_EXPLICITO = /^(?:cap[íi]tulo|t[íi]tulo|unidade|m[óo]dulo|aula|parte)\s+[\dIVXLCDM]+(?:[.)]|\s*[-–—:])?\s*.*$/i;
const RE_SECAO_EXPLICITA = /^(?:se[çc][ãa]o|subse[çc][ãa]o|t[óo]pico|item)\s+[\dIVXLCDM]+(?:[.)]|\s*[-–—:])?\s*.*$/i;
const RE_MD_TITULO = /^(#{1,3})\s+(.+)$/;
const RE_NUM_NIVEL1 = /^(\d{1,2})\.\s+(\p{Lu}[^;!?]{2,110})$/u;
const RE_NUM_SUB = /^(\d{1,2}(?:\.\d{1,2})+)\.?\s+(\p{Lu}[^;!?]{2,110})$/u;
const RE_ARTIGO_OU_INCISO = /^(?:art(?:igo)?\.?\s*\d|§\s*\d|par[áa]grafo\s+[úu]nico|[IVXLCDM]+\s*[-–—]\s+[a-z])/i;

function classificarLinhaTitulo(linha) {
  const l = String(linha || "").trim();
  if (!l || l.length < 4 || l.length > 120) return null;
  if (/[;,]$/.test(l) || RE_ARTIGO_OU_INCISO.test(l)) return null;
  const md = l.match(RE_MD_TITULO);
  if (md) return { nivel: md[1].length, titulo: md[2].trim() };
  if (RE_CAP_EXPLICITO.test(l)) return { nivel: 1, titulo: l };
  if (RE_SECAO_EXPLICITA.test(l)) return { nivel: 2, titulo: l };
  const sub = l.match(RE_NUM_SUB);
  if (sub) return { nivel: Math.min(3, sub[1].split(".").length), titulo: l };
  const n1 = l.match(RE_NUM_NIVEL1);
  if (n1 && !/\.$/.test(l)) return { nivel: 1, titulo: l };
  return null;
}

export function extrairSecoesDoTexto(texto, blocosEstrutura = null) {
  if (Array.isArray(blocosEstrutura) && blocosEstrutura.length >= 2) {
    const validos = blocosEstrutura
      .map((b, i) => ({
        idx: i,
        titulo: String((b && b.titulo) || `Seção ${i + 1}`).trim(),
        caminho: String((b && (b.caminho || b.titulo)) || `Seção ${i + 1}`).trim(),
        nivel: (b && b.nivel) || 1,
        texto: String((b && b.texto) || "").trim(),
      }))
      .filter((b) => b.texto.length >= 60);
    if (validos.length >= 2) return validos;
  }

  const linhas = String(texto || "").split(/\r?\n/);
  const cabecalhos = [];
  for (let i = 0; i < linhas.length; i++) {
    const info = classificarLinhaTitulo(linhas[i]);
    if (info) cabecalhos.push({ linha: i, ...info });
  }
  if (cabecalhos.length < 2) return [];

  const secoes = [];
  const pilha = []; // [{ nivel, titulo }]
  const pushSecao = (titulo, caminho, nivel, corpoLinhas) => {
    const body = corpoLinhas.join("\n").trim();
    if (!body) return;
    secoes.push({ idx: secoes.length, titulo, caminho, nivel, texto: body });
  };

  if (cabecalhos[0].linha > 0) {
    const pre = linhas.slice(0, cabecalhos[0].linha).join("\n").trim();
    if (pre.length >= 160) {
      secoes.push({ idx: 0, titulo: "Introdução", caminho: "Introdução", nivel: 1, texto: pre });
    }
  }

  for (let c = 0; c < cabecalhos.length; c++) {
    const atual = cabecalhos[c];
    const fim = c + 1 < cabecalhos.length ? cabecalhos[c + 1].linha : linhas.length;
    while (pilha.length && pilha[pilha.length - 1].nivel >= atual.nivel) pilha.pop();
    pilha.push({ nivel: atual.nivel, titulo: atual.titulo });
    const caminho = pilha.map((x) => x.titulo).join(" > ");
    pushSecao(atual.titulo, caminho, atual.nivel, linhas.slice(atual.linha, fim));
  }

  return secoes.length >= 2 ? secoes : [];
}

// ---------- pontuação local de relevância (sem IA, respeitando D5) ----------
const RE_MATERIA_COBRAVEL = /\b(?:prazo|dias?|mes(?:es)?|anos?|salvo|exceto|exce[çc][ãa]o|ressalvad[ao]|vedad[ao]|proibid[ao]|requisito|obrigat[óo]ri[ao]|facultativ[ao]|solidari\w+|subsidiari\w+|nulidade|anul\w+|prescri\w+|decad[êe]nc\w+|s[úu]mula|tema\s+\d+|art\.?\s*\d+|par[áa]grafo|inciso|hip[óo]tese|compet[êe]ncia)\b/gi;

function densidadeCobravel(texto) {
  const t = String(texto || "");
  if (!t.length) return 0;
  const hits = (t.match(RE_MATERIA_COBRAVEL) || []).length;
  // Normaliza por 1.000 caracteres e limita para não dominar sobre relevância do tópico
  return Math.min(8, (hits / Math.max(1, t.length / 1000)) * 0.8);
}

export function pontuarSecao(secao, { termos = [], usos = 0, somenteJuris = false } = {}) {
  const tit = String((secao && secao.caminho) || (secao && secao.titulo) || "");
  const txt = String((secao && secao.texto) || "");
  if (!temTeoria(txt)) return -1000;
  let score = 0;
  if (termos.length) {
    score += pontuar(tit, termos) * 3.0;
    score += pontuar(txt, termos) * 1.0;
  }
  score += densidadeCobravel(txt);
  if (somenteJuris && temJurisprudencia(txt)) score += 25;
  score -= usos * 4;
  if (pareceQuestao(txt)) score -= 3;
  return score;
}

function formatarBlocoSecao(secao, nomesBanca) {
  const rot = sanitizarRotuloD5(secao.caminho || secao.titulo, nomesBanca, `Seção ${secao.idx + 1}`);
  // Remove a linha de cabeçalho duplicada no topo do corpo (evita repetir o título e vazar banca/ano nele)
  const linhas = String(secao.texto || "").trim().split(/\r?\n/);
  const titNorm = String(secao.titulo || "").trim();
  const corpo = (linhas.length > 1 && linhas[0].trim() === titNorm ? linhas.slice(1).join("\n") : linhas.join("\n")).trim();
  return `[Seção: ${rot}]\n${corpo}`;
}

// Quebra um único capítulo maior que `limite` em subtítulos inteiros (preservando a abertura)
// ou, se não houver subtítulos, recorre ao corte limpo de `dividir` sem partir frases/artigos.
function reduzirCapituloGrande(secao, limite, { termos = [], nomesBanca = [], somenteJuris = false } = {}) {
  const rotCap = sanitizarRotuloD5(secao.caminho || secao.titulo, nomesBanca, "Capítulo");
  const cab = `[Seção: ${rotCap}]\n`;
  const orcamento = Math.max(1000, limite - cab.length - 40);
  const subs = extrairSecoesDoTexto(secao.texto);
  if (subs.length >= 2) {
    const abertura = subs[0].texto.length <= orcamento * 0.35 ? subs[0] : null;
    const candidatos = abertura ? subs.slice(1) : subs;
    const ordenados = candidatos
      .map((s) => ({ s, score: pontuarSecao(s, { termos, somenteJuris }) }))
      .sort((a, b) => (b.score - a.score) || (a.s.idx - b.s.idx));
    const escolhidos = abertura ? [abertura] : [];
    let usado = abertura ? abertura.texto.length : 0;
    for (const item of ordenados) {
      const custo = item.s.texto.length + MARCADOR_OMISSAO_SECAO.length + 4;
      if (usado + custo <= orcamento) {
        escolhidos.push(item.s);
        usado += custo;
      }
    }
    if (escolhidos.length) {
      escolhidos.sort((a, b) => a.idx - b.idx);
      const partesTxt = [];
      for (let i = 0; i < escolhidos.length; i++) {
        if (i > 0 && escolhidos[i].idx > escolhidos[i - 1].idx + 1) partesTxt.push(MARCADOR_OMISSAO_SECAO);
        partesTxt.push(escolhidos[i].texto.trim());
      }
      return cab + partesTxt.join("\n\n");
    }
  }
  const pedacos = dividir(secao.texto, orcamento);
  return cab + (pedacos[0] || secao.texto.slice(0, orcamento)).trim();
}

// Casos A (com tópico) e B: escolhe seções inteiras pela pontuação até o limite e as devolve na ordem do
// documento, com o marcador de omissão entre as não contíguas.
function escolherSecoes(secoes, { termos, doTopico, limite, usados, somenteJuris, nomesBanca, retirouQuestoes, retirouSumario }) {
  const textosSec = secoes.map((s) => s.texto);
  const usos = usosPorParte(textosSec, usados);
  const pontuadas = secoes.map((s, i) => ({
    secao: s,
    score: pontuarSecao(s, { termos, usos: usos[i] || 0, somenteJuris }),
  }));
  const porTopico = secoes.some(doTopico);
  pontuadas.sort((a, b) => (b.score - a.score) || (a.secao.idx - b.secao.idx));
  // D-64a: com tópico reconhecido, só as seções que falam dele (como o Caso C já fazia em escolherPartes).
  const candidatas = porTopico ? pontuadas.filter((x) => doTopico(x.secao)) : pontuadas;

  const escolhidas = [];
  let usado = 0;
  const sepLen = MARCADOR_OMISSAO_SECAO.length + 4;
  for (const item of candidatas) {
    const blocoFmt = formatarBlocoSecao(item.secao, nomesBanca);
    const extra = escolhidas.length ? sepLen : 0;
    if (usado + extra + blocoFmt.length <= limite) {
      escolhidas.push({ secao: item.secao, blocoFmt });
      usado += extra + blocoFmt.length;
    }
  }

  // Se nenhuma seção coube inteira (ex.: primeira seção relevante já > limite), reduz a melhor seção preservando subtítulos/abertura
  if (!escolhidas.length) {
    const melhor = candidatas[0].secao;
    const reduzido = reduzirCapituloGrande(melhor, limite, { termos, nomesBanca, somenteJuris });
    return {
      texto: reduzido,
      partes: [reduzido],
      modoCobertura: "capitulos",
      totalSecoes: secoes.length,
      secoesUsadas: 1,
      nomesSecoes: [melhor.titulo],
      porTopico,
      cortouCapitulo: true,
      retirouQuestoes: Boolean(retirouQuestoes),
      retirouSumario: Boolean(retirouSumario),
    };
  }

  // Reordena na ordem original do documento e insere marcador de omissão entre não contíguas
  escolhidas.sort((a, b) => a.secao.idx - b.secao.idx);
  const pedacos = [];
  for (let i = 0; i < escolhidas.length; i++) {
    if (i > 0 && escolhidas[i].secao.idx > escolhidas[i - 1].secao.idx + 1) {
      pedacos.push(MARCADOR_OMISSAO_SECAO);
    }
    pedacos.push(escolhidas[i].blocoFmt);
  }
  const consolidado = pedacos.join("\n\n");
  return {
    texto: consolidado,
    partes: [consolidado],
    modoCobertura: "capitulos",
    totalSecoes: secoes.length,
    secoesUsadas: escolhidas.length,
    nomesSecoes: escolhidas.map((x) => x.secao.titulo),
    porTopico,
    retirouQuestoes: Boolean(retirouQuestoes),
    retirouSumario: Boolean(retirouSumario),
  };
}

// ---------- seleção principal de escopo para questões (MC e C/E) ----------
export function selecionarEscopoQuestoes(textoLimpo, {
  limite = LIMITE_ESCOPO_INTEIRO_QUESTOES,
  topico = "",
  usados = [],
  somenteJuris = false,
  blocos = null,
  nomesBanca = [],
  retirouQuestoes = false,
  retirouSumario = false,
} = {}) {
  const texto = String(textoLimpo || "").trim();
  if (!texto) {
    return {
      texto: "",
      partes: [],
      modoCobertura: "inteiro",
      totalSecoes: 0,
      secoesUsadas: 0,
      nomesSecoes: [],
      porTopico: false,
      retirouQuestoes: Boolean(retirouQuestoes),
      retirouSumario: Boolean(retirouSumario),
    };
  }

  const termos = termosDoFoco(topico || "");
  // Frente 64 (D-64a/D-64b): com tópico, a seção «é do tópico» se tem algum termo dele no caminho ou no
  // texto (heurística por termos, a mesma de `porTopico`). Só essas vão à IA; as demais ficam de fora.
  const doTopico = (s) => termos.length > 0 && pontuar(`${s.caminho} ${s.texto}`, termos) > 0;

  // Caso A: escopo cabe inteiro dentro do limite operacional (1 bloco -> 1 geradora + 1 revisora = 2 chamadas).
  // D-64b: com tópico, material de 2+ seções em que só ALGUMAS falam dele leva só essas (como no Caso B).
  if (texto.length <= limite) {
    if (termos.length) {
      const secA = extrairSecoesDoTexto(texto, blocos);
      const n = secA.filter(doTopico).length;
      if (secA.length >= 2 && n > 0 && n < secA.length) return escolherSecoes(secA, { termos, doTopico, limite, usados, somenteJuris, nomesBanca, retirouQuestoes, retirouSumario });
    }
    return {
      texto,
      partes: [texto],
      modoCobertura: "inteiro",
      totalSecoes: 1,
      secoesUsadas: 1,
      nomesSecoes: [],
      porTopico: false,
      retirouQuestoes: Boolean(retirouQuestoes),
      retirouSumario: Boolean(retirouSumario),
    };
  }

  const secoes = extrairSecoesDoTexto(texto, blocos);

  // Caso B: escopo > limite com capítulos/seções reconhecíveis
  if (secoes.length >= 2) return escolherSecoes(secoes, { termos, doTopico, limite, usados, somenteJuris, nomesBanca, retirouQuestoes, retirouSumario });

  // Caso C: escopo > limite sem títulos reconhecíveis -> fallback para amostra espalhada (#174)
  const tamFat = 6000;
  const fatias = dividir(texto, tamFat);
  const maxTrechos = Math.max(1, Math.min(fatias.length, Math.floor((limite - 200) / (tamFat + MARCADOR_OMISSAO_TRECHO.length + 4))));
  const poolIdx = somenteJuris
    ? (() => {
        const comJ = fatias.map((p, i) => (temJurisprudencia(p) ? i : -1)).filter((i) => i >= 0);
        return comJ.length ? comJ : fatias.map((_, i) => i);
      })()
    : fatias.map((_, i) => i);
  const subFatias = poolIdx.map((i) => fatias[i]);
  const escSub = escolherPartes(subFatias, Math.min(maxTrechos, subFatias.length), usados, termos);
  const escolhidosIdx = escSub.map((j) => poolIdx[j]).sort((a, b) => a - b);

  const pedacos = [];
  for (let i = 0; i < escolhidosIdx.length; i++) {
    if (i > 0 && escolhidosIdx[i] > escolhidosIdx[i - 1] + 1) pedacos.push(MARCADOR_OMISSAO_TRECHO);
    pedacos.push(fatias[escolhidosIdx[i]].trim());
  }
  const consolidado = pedacos.join("\n\n").slice(0, limite);
  return {
    texto: consolidado,
    partes: [consolidado],
    modoCobertura: "amostra",
    totalSecoes: fatias.length,
    secoesUsadas: escolhidosIdx.length,
    nomesSecoes: [],
    porTopico: escolhaPorTopico(fatias, termos),
    retirouQuestoes: Boolean(retirouQuestoes),
    retirouSumario: Boolean(retirouSumario),
  };
}

// Consolida múltiplos blocos/capítulos escolhidos do MESMO documento (modo `material-multi`) em
// um único payload estritamente <= limite (24.000 chars), aplicando limpeza D5/questões por bloco.
// Calcula o orçamento descontando todos os cabeçalhos e separadores; quando há muitos blocos para
// caber com corpo mínimo útil (400 chars), inclui o máximo que cabe e reporta explicitamente em
// `nomesSecoesFora` os capítulos que ficaram fora, sem nunca omitir silenciosamente ou reportar
// como usado um capítulo cortado pelo limite.
const MIN_CORPO_BLOCO_CONSOLIDADO = 400;

export function consolidarBlocosDocParaQuestoes(blocosComTexto = [], {
  limite = LIMITE_ESCOPO_INTEIRO_QUESTOES,
  nomesBanca = [],
  questoesConhecidas = [],
  totalBlocosDoc = 0,
} = {}) {
  let retirouQuestoes = false;
  let retirouSumario = false;
  const limpos = [];
  for (let i = 0; i < (blocosComTexto || []).length; i++) {
    const b = blocosComTexto[i];
    const l = limparFonteParaSelecao(b && b.texto, questoesConhecidas, { nomesBanca });
    if (l.retirouQuestoes) retirouQuestoes = true;
    if (l.retirouSumario) retirouSumario = true;
    if (!l.texto) continue;
    const tituloOrig = String((b && b.titulo) || `Capítulo ${i + 1}`).trim();
    const rotLimpo = sanitizarRotuloD5(tituloOrig, nomesBanca, `Seção ${i + 1}`);
    const cab = `[Seção: ${rotLimpo}]\n`;
    limpos.push({ idx: i, tituloOrig, rotLimpo, cab, texto: l.texto });
  }
  if (!limpos.length) {
    return {
      texto: "",
      cobertura: {
        modoCobertura: "capitulos",
        totalSecoes: totalBlocosDoc || (blocosComTexto || []).length,
        secoesUsadas: 0,
        nomesSecoes: [],
        secoesFora: 0,
        nomesSecoesFora: [],
        retirouQuestoes,
        retirouSumario,
      },
      retirouQuestoes,
      retirouSumario,
    };
  }
  const separador = `\n\n${MARCADOR_OMISSAO_SECAO}\n\n`;
  const sepLen = separador.length;
  const blocosFmt = limpos.map((x) => `${x.cab}${x.texto}`);
  const somaTotal = blocosFmt.reduce((a, s) => a + s.length, 0) + Math.max(0, limpos.length - 1) * sepLen;
  let cortouCapitulo = false;
  let incluidos = limpos;
  let fora = [];
  let pedacos;

  if (somaTotal <= limite) {
    pedacos = blocosFmt;
  } else {
    // 1. Seleciona o maior conjunto de blocos que cabe garantindo corpo mínimo útil + cabeçalho + separadores
    incluidos = [];
    fora = [];
    let somaMin = 0;
    for (const x of limpos) {
      const minCorpo = Math.min(x.texto.length, MIN_CORPO_BLOCO_CONSOLIDADO);
      const custoMin = (incluidos.length ? sepLen : 0) + x.cab.length + minCorpo;
      if (somaMin + custoMin <= limite) {
        incluidos.push(x);
        somaMin += custoMin;
      } else {
        fora.push(x);
      }
    }
    // Caso extremo: se nem 1 bloco couber com MIN_CORPO_BLOCO_CONSOLIDADO, inclui apenas o 1º truncado ao limite
    if (!incluidos.length) {
      incluidos = [limpos[0]];
      fora = limpos.slice(1);
    }

    // 2. Distribui o orçamento líquido de corpo entre os blocos incluídos (water-filling: blocos curtos cedem sobra)
    const totalSeps = Math.max(0, incluidos.length - 1) * sepLen;
    const totalCabs = incluidos.reduce((a, x) => a + x.cab.length, 0);
    const orcamentoCorpo = Math.max(0, limite - totalSeps - totalCabs);
    const ordemPorTam = incluidos.map((x, idx) => ({ idx, tam: x.texto.length })).sort((a, b) => a.tam - b.tam);
    const cotasCorpo = new Array(incluidos.length).fill(0);
    let restante = orcamentoCorpo;
    for (let k = 0; k < ordemPorTam.length; k++) {
      const faltam = ordemPorTam.length - k;
      const cota = Math.floor(restante / faltam);
      const item = ordemPorTam[k];
      const aloc = Math.min(item.tam, cota);
      cotasCorpo[item.idx] = aloc;
      restante -= aloc;
    }

    pedacos = incluidos.map((x, idx) => {
      const disp = cotasCorpo[idx];
      if (disp <= 0) {
        cortouCapitulo = true;
        return x.cab.slice(0, Math.max(0, limite));
      }
      let corpo = x.texto;
      if (corpo.length > disp) {
        cortouCapitulo = true;
        const d0 = dividir(corpo, disp)[0] || "";
        corpo = (d0 && d0.length <= disp ? d0 : corpo.slice(0, disp)).trim();
        if (corpo.length > disp) corpo = corpo.slice(0, disp).trim();
      }
      return x.cab + corpo;
    });
  }

  let texto = pedacos.join(separador);
  if (texto.length > limite) texto = texto.slice(0, limite).trim();
  return {
    texto,
    cobertura: {
      modoCobertura: "capitulos",
      totalSecoes: Math.max(totalBlocosDoc || 0, limpos.length),
      secoesUsadas: incluidos.length,
      nomesSecoes: incluidos.map((x) => x.tituloOrig),
      secoesFora: fora.length,
      nomesSecoesFora: fora.map((x) => x.tituloOrig),
      cortouCapitulo,
      retirouQuestoes,
      retirouSumario,
    },
    retirouQuestoes,
    retirouSumario,
  };
}

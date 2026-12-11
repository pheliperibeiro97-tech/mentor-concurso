// MODALIDADES E ESTILO GENÉRICO DE GERAÇÃO (Etapa 4 — auditoria §7, §9 e §12).
//
// Regras centrais:
// - O APP atribui a modalidade de cada questão antes da chamada (plano posicional) e nunca confia
//   em modalidade autodeclarada pela IA.
// - Verificação por código existe apenas para `interpretativa` (trecho delimitado e contíguo da fonte
//   no enunciado) e `jurisprudencial` (referência jurisprudencial no trecho literal da fonte e
//   compatibilidade com a fonte). `lei_seca`, `caso`, `comparativa` e `conceitual` são orientações
//   de geração: não há descarte por heurística vaga nem afirmação de que foram verificadas.
// - `temJurisprudencia` é uma HEURÍSTICA TEXTUAL (detecta menções a tribunais, súmulas, temas ou
//   informativos; não comprova existência real, vigência nem correção jurídica).
// - Regra D5 intacta: estilos usam rótulos e instruções puramente genéricos; nenhum nome de banca
//   é enviado à IA nem gravado nas questões geradas.
// - O limiar de 50 questões do acervo para calibração automática é hipótese futura não validada
//   e NÃO é aplicado nesta etapa.
import { normalizarDificuldade } from "./niveis.js";
import { normalizar, radicais } from "./flashcards-fonte.js";

// ---------- modalidades ----------
export const MODALIDADES = [
  { v: "mista", rot: "Mista", desc: "Combina modalidades definidas pelo app conforme o nível.", verificacao: "orientacao" },
  { v: "lei_seca", rot: "Lei seca", desc: "Regra, prazo, requisito ou exceção previstos no texto.", verificacao: "orientacao" },
  { v: "caso", rot: "Caso prático", desc: "Situação concreta com fatos indispensáveis à resposta.", verificacao: "orientacao" },
  { v: "comparativa", rot: "Comparativa", desc: "Confronto entre duas regras, institutos ou exceções.", verificacao: "orientacao" },
  { v: "conceitual", rot: "Conceitual", desc: "Conceito, natureza jurídica, classificação ou requisitos.", verificacao: "orientacao" },
  { v: "interpretativa", rot: "Interpretativa", desc: "Apresenta um trecho literal da fonte no enunciado para interpretar.", verificacao: "estrutural" },
  { v: "jurisprudencial", rot: "Jurisprudencial", desc: "Entendimento de tribunal ou súmula presente na fonte.", verificacao: "estrutural" },
];

export const MODALIDADES_ESPECIFICAS = MODALIDADES.filter((m) => m.v !== "mista").map((m) => m.v);
export const MODALIDADES_VALIDAS = new Set(MODALIDADES.map((m) => m.v));
export const MODALIDADES_VERIFICAVEIS = new Set(MODALIDADES.filter((m) => m.verificacao === "estrutural").map((m) => m.v));

export function rotuloModalidade(v) {
  const m = MODALIDADES.find((x) => x.v === v);
  return m ? m.rot : "Mista";
}

export function normalizarModalidades(entrada) {
  const lista = Array.isArray(entrada) ? entrada : (typeof entrada === "string" && entrada ? [entrada] : []);
  const limpos = [...new Set(lista.map((x) => String(x || "").trim().toLowerCase()).filter((x) => MODALIDADES_VALIDAS.has(x)))];
  if (!limpos.length || limpos.includes("mista")) return ["mista"];
  return limpos;
}

// ---------- heurística textual de jurisprudência ----------
// ATENÇÃO: identifica apenas MENÇÕES textuais a tribunais, súmulas, temas repetitivos/RG ou
// informativos. Não valida existência real, vigência nem correção jurídica da jurisprudência.
const RE_TRIBUNAL = /\b(stf|stj|tst|tse|stm|tnu|trf[\s-]?\d|trt[\s-]?\d{1,2}|tj[a-z]{2})\b|\b(supremo tribunal federal|superior tribunal de justica|tribunal superior do trabalho|turma nacional de uniformizacao)\b/i;
const RE_SUMULA = /\b(sumulas?\s*(?:vinculantes?\s*)?(?:n[o°.]*\s*)?\d+|sv\s*n?[o°.]*\s*\d+)\b/i;
const RE_TEMA = /\b(tema\s*(?:repetitivo\s*|de\s+repercussao\s+geral\s*)?(?:n[o°.]*\s*)?\d+|repercussao\s+geral|recursos?\s+repetitivos?|irdr|iac)\b/i;
const RE_INFORMATIVO = /\b(informativos?\s*(?:n[o°.]*\s*)?\d+|jurisprudencia\s+(?:dominante|consolidada|pacifica|pacificada|iterativa|firme)|entendimento\s+(?:firmado|consolidado|pacificado)\s+pel[oa])\b/i;

const semAcento = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export function temJurisprudencia(texto) {
  const n = semAcento(texto);
  if (!n.trim()) return false;
  return RE_TRIBUNAL.test(n) || RE_SUMULA.test(n) || RE_TEMA.test(n) || RE_INFORMATIVO.test(n);
}

// Extrai marcadores jurisprudenciais específicos (siglas de tribunais e números de súmula/SV/tema/informativo)
// para conferir se o que a questão menciona consta com o MESMO tipo e identificador na fonte.
export function referenciasJurisprudenciais(texto) {
  const n = semAcento(texto).toLowerCase();
  const refs = new Set();
  for (const m of n.matchAll(/\b(stf|stj|tst|tse|stm|tnu)\b/g)) refs.add("tribunal:" + m[1]);
  if (/\bsupremo tribunal federal\b/.test(n)) refs.add("tribunal:stf");
  if (/\bsuperior tribunal de justica\b/.test(n)) refs.add("tribunal:stj");
  if (/\btribunal superior do trabalho\b/.test(n)) refs.add("tribunal:tst");
  if (/\bturma nacional de uniformizacao\b/.test(n)) refs.add("tribunal:tnu");
  for (const m of n.matchAll(/\btrf[\s-]?(\d)\b/g)) refs.add("tribunal:trf" + m[1]);
  for (const m of n.matchAll(/\btrt[\s-]?(\d{1,2})\b/g)) refs.add("tribunal:trt" + m[1]);
  for (const m of n.matchAll(/\btj([a-z]{2})\b/g)) refs.add("tribunal:tj" + m[1]);
  for (const m of n.matchAll(/\b(?:sumulas?\s+vinculantes?\s*(?:n[o°.]*\s*)?|sv\s*n?[o°.]*\s*)(\d+)\b/g)) refs.add("sv:" + m[1]);
  for (const m of n.matchAll(/\bsumulas?\s+(?!vinculantes?\b)(?:n[o°.]*\s*)?(\d+)\b/g)) refs.add("sumula:" + m[1]);
  for (const m of n.matchAll(/\btema\s*(?:repetitivo\s*|de\s+repercussao\s+geral\s*)?(?:n[o°.]*\s*)?(\d+)\b/g)) refs.add("tema:" + m[1]);
  for (const m of n.matchAll(/\binformativos?\s*(?:n[o°.]*\s*)?(\d+)\b/g)) refs.add("info:" + m[1]);
  return refs;
}

export function jurisprudenciaForaDaFonte(texto, fonte) {
  const daQuestao = referenciasJurisprudenciais(texto);
  if (!daQuestao.size) return [];
  const daFonte = referenciasJurisprudenciais(fonte);
  const fora = [];
  const rotTipo = { sumula: "súmula", sv: "súmula vinculante", tema: "tema", info: "informativo" };
  for (const r of daQuestao) {
    if (daFonte.has(r)) continue;
    const [tipo, val] = r.split(":");
    // Se a fonte traz Súmula Vinculante N, aceita referência a "Súmula N" (mesmo tipo súmula),
    // mas NUNCA aceita número solto vindo de artigo, prazo ou outro tipo.
    if (tipo === "sumula" && daFonte.has("sv:" + val)) continue;
    fora.push(tipo === "tribunal" ? val.toUpperCase() : `${rotTipo[tipo] || tipo} ${val}`);
  }
  return fora;
}

// Resolve a disponibilidade de modalidades para a fonte atual SEM trocar silenciosamente
// uma seleção exclusiva de `jurisprudencial` por `mista`.
export function resolverModalidadesParaFonte(modalidades, { comFonte = true, temJuris = false } = {}) {
  const norm = normalizarModalidades(modalidades);
  if (!norm.includes("jurisprudencial")) return { modalidades: norm, removidas: [], bloqueada: false };
  if (comFonte && temJuris) return { modalidades: norm, removidas: [], bloqueada: false };
  const restantes = norm.filter((m) => m !== "jurisprudencial");
  if (!restantes.length) return { modalidades: [], removidas: ["jurisprudencial"], bloqueada: true };
  return { modalidades: restantes, removidas: ["jurisprudencial"], bloqueada: false };
}

// ---------- perfis de estilo genéricos locais (Preferência B — D5 intacta) ----------
// Perfis apoiados nos dados medidos na auditoria §9; nenhum nome de banca é enviado à IA.
export const ESTILOS_GERACAO = [
  {
    v: "geral",
    rot: "Geral (4 opções)",
    rotCurto: "Geral",
    nAlternativas: 4,
    enunciado: "equilibrado",
    alternativas: "medias",
    comandos: ["incorreta"],
    desc: "4 alternativas e enunciado equilibrado (padrão).",
  },
  {
    v: "narrativo_5",
    rot: "Narrativo (5 opções)",
    rotCurto: "Narrativo (5 opções)",
    nAlternativas: 5,
    enunciado: "narrativo",
    alternativas: "medias",
    comandos: ["assertivas"],
    desc: "5 alternativas, enunciado situacional mais desenvolvido e variação com assertivas I, II e III.",
  },
  {
    v: "direto_4",
    rot: "Direto (4 opções)",
    rotCurto: "Direto (4 opções)",
    nAlternativas: 4,
    enunciado: "direto",
    alternativas: "medias",
    comandos: ["incorreta"],
    desc: "4 alternativas, enunciado direto e objetivo.",
  },
  {
    v: "conciso_5",
    rot: "Conciso (5 opções)",
    rotCurto: "Conciso (5 opções)",
    nAlternativas: 5,
    enunciado: "objetivo",
    alternativas: "curtas",
    comandos: [],
    desc: "5 alternativas curtas e objetivas (no C/E, afirmação concisa).",
  },
  {
    v: "analitico_5",
    rot: "Analítico (5 opções)",
    rotCurto: "Analítico (5 opções)",
    nAlternativas: 5,
    enunciado: "conciso",
    alternativas: "longas",
    comandos: ["assertivas"],
    desc: "5 alternativas detalhadas, enunciado conciso e foco em precisão textual.",
  },
];

const MAPA_ESTILOS = new Map(ESTILOS_GERACAO.map((e) => [e.v, e]));

export function normalizarEstilo(v) {
  const k = String(v || "").trim().toLowerCase();
  return MAPA_ESTILOS.has(k) ? k : "geral";
}

export function perfilEstilo(v) {
  return MAPA_ESTILOS.get(normalizarEstilo(v)) || ESTILOS_GERACAO[0];
}

// Mapeamento estritamente local para sugerir um estilo genérico a partir da banca do concurso ativo.
// Nunca envia nem grava o nome da banca na geração.
export function sugerirEstiloPorBanca(nomeBanca) {
  const n = semAcento(nomeBanca).trim();
  if (!n) return null;
  if (/\bfgv\b|fundacao\s+getulio\s+vargas/i.test(n)) return "narrativo_5";
  if (/\bvunesp\b/i.test(n)) return "direto_4";
  if (/\bcebraspe\b|\bcespe\b/i.test(n)) return "conciso_5";
  if (/\bfcc\b|fundacao\s+carlos\s+chagas/i.test(n)) return "analitico_5";
  return null;
}

export function instrucoesEstiloPrompt(estilo, formato = "mc") {
  const p = perfilEstilo(estilo);
  if (formato === "ce") {
    if (p.v === "conciso_5") return " ESTILO: afirmações curtas, diretas e objetivas, sem rodeios narrativos desnecessários.";
    if (p.v === "narrativo_5") return " ESTILO: quando o item trouxer situação concreta, apresente um contexto situacional bem definido em uma única afirmação clara.";
    if (p.v === "direto_4") return " ESTILO: afirmações diretas, claras e objetivas sobre o conteúdo.";
    if (p.v === "analitico_5") return " ESTILO: afirmações concisas e precisas nos termos técnicos do conteúdo.";
    return "";
  }
  if (p.v === "narrativo_5") {
    return " ESTILO: cada questão tem 5 alternativas; prefira enunciados narrativos bem contextualizados quando a modalidade admitir situação concreta, com alternativas de extensão média e equilibrada.";
  }
  if (p.v === "direto_4") {
    return " ESTILO: cada questão tem 4 alternativas; enunciado direto e objetivo, indo ao ponto sem texto supérfluo, com alternativas de extensão média e equilibrada.";
  }
  if (p.v === "conciso_5") {
    return " ESTILO: cada questão tem 5 alternativas; enunciado objetivo e alternativas curtas, diretas e paralelas em extensão.";
  }
  if (p.v === "analitico_5") {
    return " ESTILO: cada questão tem 5 alternativas; enunciado conciso e alternativas mais elaboradas, com precisão textual e extensão equivalente entre si.";
  }
  return "";
}

// ---------- planejamento posicional de modalidades (puro, atribuído pelo app) ----------
// `interpretativa` entra na sequência padrão Mista para múltipla escolha com material;
// é filtrada automaticamente fora de Mista quando `comFonte === false` ou `formato === "ce"`.
const SEQUENCIA_MISTA = {
  facil: ["lei_seca", "conceitual", "interpretativa", "lei_seca", "conceitual"],
  medio: ["caso", "lei_seca", "comparativa", "conceitual", "interpretativa"],
  dificil: ["caso", "comparativa", "interpretativa", "caso", "conceitual"],
  muito_dificil: ["caso", "comparativa", "caso", "interpretativa", "comparativa"],
};

const DESCRICAO_MODALIDADE_MC = {
  lei_seca: "Lei seca: cobre regra, prazo, requisito ou exceção presentes no conteúdo, com distratores plausíveis (sem valores ou prazos absurdos)",
  caso: "Caso prático: situação concreta com pessoas ou fatos indispensáveis para chegar à resposta, sem nomear a regra no enunciado",
  comparativa: "Comparativa: confronte duas regras, institutos ou exceções presentes no conteúdo",
  conceitual: "Conceitual: cobre conceito, natureza jurídica, classificação ou requisitos do instituto (não prazo isolado)",
  interpretativa: "Interpretativa: transcreva LITERALMENTE no próprio enunciado, entre aspas, um trecho contíguo do conteúdo (com pelo menos 8 palavras) e formule uma pergunta de interpretação sobre esse trecho",
  jurisprudencial: "Jurisprudencial: cobre entendimento de tribunal, súmula ou tema presente no conteúdo, usando no campo \"trecho\" a frase literal da fonte que traz esse entendimento",
};

const DESCRICAO_MODALIDADE_CE = {
  lei_seca: "Lei seca: afirmação objetiva sobre regra, prazo, requisito ou exceção previstos no conteúdo",
  caso: "Caso prático: afirmação apresentando uma situação concreta curta com fatos necessários para julgar se a consequência está certa ou errada",
  comparativa: "Comparativa: afirmação confrontando duas regras, institutos ou exceções do conteúdo",
  conceitual: "Conceitual: afirmação sobre conceito, natureza jurídica, classificação ou requisitos do instituto",
  interpretativa: "Interpretativa: afirmação que transcreve LITERALMENTE, entre aspas, um trecho contíguo do conteúdo (com pelo menos 8 palavras) e afirma uma conclusão interpretativa sobre ele",
  jurisprudencial: "Jurisprudencial: afirmação sobre entendimento de tribunal, súmula ou tema presente no conteúdo, com \"trecho\" literal da fonte que traz esse entendimento",
};

const INSTRUCAO_COMANDO = {
  incorreta: " | variação de comando: peça para assinalar a alternativa INCORRETA (escreva INCORRETA no enunciado; a única opção com certa=true é a afirmação falsa, e as demais são verdadeiras)",
  assertivas: " | variação de comando: apresente no enunciado assertivas numeradas I, II e III e faça as alternativas indicarem quais estão corretas (mantendo exatamente o número pedido de alternativas e uma única correta)",
};

export function planejarModalidades(n, modalidades, {
  dificuldade = "medio", temJuris = false, comFonte = true, formato = "mc", estilo = "geral",
  inicio = 0, faltantes = null,
} = {}) {
  const qtd = Math.max(1, Math.floor(Number(n) || 1));
  const d = normalizarDificuldade(dificuldade);
  const norm = normalizarModalidades(modalidades);
  const ce = formato === "ce";
  const est = perfilEstilo(estilo);

  let pool;
  if (norm.includes("mista")) {
    const base = [...(SEQUENCIA_MISTA[d] || SEQUENCIA_MISTA.medio)];
    // Em geração sem fonte ou C/E, `mista` não sorteia `interpretativa` automaticamente (sem texto de apoio
    // ou sem citação literal longa na afirmação); se escolhida explicitamente com fonte, vale normalmente.
    const filtrada = (!comFonte || ce) ? base.filter((m) => m !== "interpretativa") : base;
    if (temJuris && comFonte) filtrada.splice(Math.min(2, filtrada.length), 0, "jurisprudencial");
    pool = filtrada.length ? filtrada : ["caso", "lei_seca", "comparativa", "conceitual"];
  } else {
    pool = temJuris ? norm : norm.filter((m) => m !== "jurisprudencial");
    if (!pool.length) pool = ["caso", "lei_seca", "comparativa", "conceitual"];
  }

  const baseSeq = Array.isArray(faltantes) && faltantes.length
    ? faltantes.filter((m) => MODALIDADES_ESPECIFICAS.includes(m))
    : [];

  const plano = [];
  for (let i = 0; i < qtd; i++) {
    const mod = i < baseSeq.length
      ? baseSeq[i]
      : pool[(inicio + (i - baseSeq.length)) % pool.length];
    let comando = null;
    if (!ce && mod !== "interpretativa" && mod !== "jurisprudencial") {
      if ((d === "facil" || d === "medio") && est.comandos.includes("incorreta") && (inicio + i) % 4 === 2) {
        comando = "incorreta";
      } else if ((d === "medio" || d === "dificil" || d === "muito_dificil") && est.comandos.includes("assertivas") && (inicio + i) % 3 === 1) {
        comando = "assertivas";
      }
    }
    plano.push({ modalidade: mod, comando });
  }
  return plano;
}

export function instrucoesPlanoModalidades(plano, formato = "mc") {
  if (!Array.isArray(plano) || !plano.length) return "";
  const mapa = formato === "ce" ? DESCRICAO_MODALIDADE_CE : DESCRICAO_MODALIDADE_MC;
  const linha = (item) => `${mapa[item.modalidade] || mapa.caso}${item.comando ? (INSTRUCAO_COMANDO[item.comando] || "") : ""}`;
  if (plano.length === 1) return `\n\nModalidade da questão: ${linha(plano[0])}.`;
  return `\n\nSiga EXATAMENTE esta modalidade para cada item, na ordem:\n${plano.map((item, i) => `${i + 1}) ${linha(item)}`).join("\n")}`;
}

// Calcula quais modalidades faltaram em relação ao alvo planejado (para a reposição).
export function modalidadesFaltantes(aceitos, planoAlvo) {
  const preciso = new Map();
  for (const p of planoAlvo || []) {
    const m = typeof p === "string" ? p : p && p.modalidade;
    if (!m) continue;
    preciso.set(m, (preciso.get(m) || 0) + 1);
  }
  for (const q of aceitos || []) {
    const m = (q && q.modalidadePedido) || (q && q.geracao && q.geracao.modalidadePedido);
    if (m && (preciso.get(m) || 0) > 0) preciso.set(m, preciso.get(m) - 1);
  }
  const out = [];
  for (const [m, qtd] of preciso.entries()) {
    for (let i = 0; i < qtd; i++) out.push(m);
  }
  return out;
}

// ---------- conferência estrutural de `interpretativa` ----------
// Normaliza acentos, aspas tipográficas, pontuação e espaços.
export function normalizarParaInterpretacao(texto) {
  return semAcento(texto)
    .toLowerCase()
    .replace(/[“”«»‘’]/g, '"')
    .replace(/[^a-z0-9"\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const GENERICOS_JURIDICOS = new Set([
  "acord", "term", "form", "dispo", "prev", "seguint", "corret", "afirm",
  "assin", "altern", "quest", "trech", "text", "codig", "artig", "incis",
  "paragraf", "lei", "norm", "regr", "cas", "pod", "dev", "ser", "est",
  "sobre", "com", "par", "pel", "que", "nao", "uma", "dos", "das",
]);

function extrairCitacoesDelimitadas(enunciado) {
  const t = String(enunciado || "");
  const achados = [];
  // 1) Entre aspas retas, curvas ou guillemets
  const reAspas = /(?:"([^"\n]{15,})"|“([^”\n]{15,})”|«([^»\n]{15,})»)/g;
  for (const m of t.matchAll(reAspas)) {
    const c = (m[1] || m[2] || m[3] || "").trim();
    if (c) achados.push({ citacao: c, bruto: m[0] });
  }
  // 2) Bloco citado após dois-pontos + quebra de linha (ex.: "Leia o trecho:\n...")
  const mBloco = t.match(/:\s*\n+\s*([^\n]{25,})(?:\n|$)/);
  if (mBloco && mBloco[1]) {
    const c = mBloco[1].trim().replace(/^["“«]|["”»]$/g, "").trim();
    if (c) achados.push({ citacao: c, bruto: mBloco[1] });
  }
  return achados;
}

// Regra verificável para `interpretativa`:
// 1. Exige trecho explicitamente delimitado no enunciado/afirmação (aspas ou bloco citado);
// 2. Exige >= 8 palavras (ou >= 45 caracteres normalizados) no trecho citado;
// 3. Exige que o trecho citado seja contíguo e presente na fonte (`trechoLiteralFn`);
// 4. Exige >= 3 radicais informativos (evita coincidência com frase genérica);
// 5. Em MC, exige comando interpretativo fora da citação (>= 3 palavras fora dela).
export function temTrechoInterpretavel(enunciado, fonte, { ce = false, trechoLiteralFn } = {}) {
  if (!enunciado || !fonte || typeof trechoLiteralFn !== "function") return false;
  const citacoes = extrairCitacoesDelimitadas(enunciado);
  if (!citacoes.length) return false;
  for (const { citacao, bruto } of citacoes) {
    const norm = normalizar(citacao);
    const palavras = norm.split(" ").filter(Boolean);
    if (palavras.length < 8 && norm.length < 45) continue;
    const informativos = [...new Set(radicais(citacao))].filter((r) => !GENERICOS_JURIDICOS.has(r));
    if (informativos.length < 3) continue;
    if (!trechoLiteralFn(citacao, fonte)) continue;
    if (!ce) {
      const fora = normalizar(String(enunciado).replace(bruto, " ")).split(" ").filter(Boolean);
      if (fora.length < 3) continue;
    }
    return true;
  }
  return false;
}

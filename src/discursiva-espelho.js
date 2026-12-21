// DISCURSIVAS COM ESPELHO (Etapa 7) — módulo puro de contrato, conferência estrutural heurística
// e sanitização D5 para geração e correção de discursivas.
//
// Limitação explícita: tanto a limpeza D5 quanto a detecção de vazamento e a ancoragem de trechos
// são HEURÍSTICAS estruturais/lexicais — reduzem defeitos objetivos, mas NÃO constituem validação
// jurídica automática do mérito ou da correção da resposta esperada.
import { normalizarDificuldade } from "./niveis.js";
import { trechoLiteral, normasForaDaFonte, semBanca } from "./questoes-conferencia.js";

export const PADRAO_DISCURSIVA = Object.freeze({
  nivel: "medio",
  formato: "dissertativa",
  limiteLinhas: 30,
});

export const FORMATOS_DISCURSIVA = Object.freeze([
  { v: "dissertativa", rot: "Dissertativa" },
  { v: "caso", rot: "Caso prático" },
]);

export const LIMITES_LINHAS_DISCURSIVA = Object.freeze([
  { v: 15, rot: "15 linhas (estim.)" },
  { v: 20, rot: "20 linhas (estim.)" },
  { v: 30, rot: "30 linhas (estim.)" },
  { v: 0, rot: "Livre" },
]);

export const MIN_ITENS_ESPELHO = Object.freeze({
  facil: 1,
  medio: 2,
  dificil: 2,
  muito_dificil: 3,
});

export const PALAVRAS_POR_LINHA = 11;

export function estimarLinhas(palavras) {
  const p = Number(palavras) || 0;
  return p > 0 ? Math.max(1, Math.round(p / PALAVRAS_POR_LINHA)) : 0;
}

export function normalizarFormatoDiscursiva(v) {
  const s = String(v || "").trim().toLowerCase();
  return s === "caso" || s === "caso_pratico" || s === "pratico" ? "caso" : "dissertativa";
}

export function normalizarLimiteLinhas(v) {
  const n = Number(v);
  if (n === 0) return 0;
  if (n === 15 || n === 20 || n === 30) return n;
  return PADRAO_DISCURSIVA.limiteLinhas;
}

export function rotuloFormatoDiscursiva(v) {
  const f = normalizarFormatoDiscursiva(v);
  return FORMATOS_DISCURSIVA.find((x) => x.v === f)?.rot || "Dissertativa";
}

// Schema JSON usado na geração conjunta de enunciado + espelho prévio (sem campo peso —
// a métrica única preservada é itensEnfrentadosPct não ponderado).
const TXT = { type: "STRING" };
export const ESQUEMA_DISCURSIVA = {
  type: "OBJECT",
  required: ["enunciado", "espelho"],
  propertyOrdering: ["enunciado", "espelho"],
  properties: {
    enunciado: TXT,
    espelho: {
      type: "OBJECT",
      required: ["itens", "criteriosGerais", "observacoes"],
      propertyOrdering: ["itens", "criteriosGerais", "observacoes"],
      properties: {
        itens: {
          type: "ARRAY",
          minItems: 1,
          items: {
            type: "OBJECT",
            required: ["titulo", "esperado", "trecho"],
            propertyOrdering: ["titulo", "esperado", "trecho"],
            properties: {
              titulo: TXT,
              esperado: TXT,
              trecho: TXT,
            },
          },
        },
        criteriosGerais: { type: "ARRAY", items: TXT },
        observacoes: TXT,
      },
    },
  },
};

// Schema JSON da correção estruturada de discursiva contra o espelho prévio (garante JSON válido
// no Gemini, evitando quedas desnecessárias ao fallback por typo de chave).
export const ESQUEMA_CORRECAO_DISCURSIVA = {
  type: "OBJECT",
  required: ["itens", "mesoestrutura", "microestrutura", "nota", "veredito", "memoriaCalculo", "pontosFortes", "comoMelhorar"],
  propertyOrdering: ["itens", "mesoestrutura", "microestrutura", "nota", "veredito", "memoriaCalculo", "pontosFortes", "comoMelhorar"],
  properties: {
    itens: {
      type: "ARRAY",
      minItems: 1,
      items: {
        type: "OBJECT",
        required: ["titulo", "situacao", "observacao"],
        propertyOrdering: ["titulo", "situacao", "observacao"],
        properties: {
          titulo: TXT,
          situacao: { type: "STRING", enum: ["ENFRENTADO", "PARCIAL", "AUSENTE", "EQUIVOCADO"] },
          observacao: TXT,
        },
      },
    },
    mesoestrutura: TXT,
    microestrutura: TXT,
    nota: { type: "NUMBER" },
    veredito: { type: "STRING", enum: ["Insuficiente", "Regular", "Bom", "Excelente"] },
    memoriaCalculo: TXT,
    pontosFortes: { type: "ARRAY", items: TXT },
    comoMelhorar: { type: "ARRAY", items: TXT },
  },
};

// Normalização lexical para comparações de vazamento (sem acentos, minúscula, espaços simples).
const semAcento = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const norm = (s) => semAcento(s).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();

// SANITIZAÇÃO D5 (heurística): remove identificadores residuais de banca, órgão, concurso e ano de
// prova antes do envio à IA, preservando datas legais (Lei 8.078/1990, CF/1988) e siglas de
// tribunais em jurisprudência (STF, STJ, TST, Súmula 479 do STJ).
const BANCAS_RE = "(?:CESPE|CEBRASPE|FGV|VUNESP|FCC|CESGRANRIO|IBFC|IDECAN|QUADRIX|IADES|CONSULPLAN|CONSULPAM|FUNDATEC|IBADE|AOCP|FUNRIO|FEPESE|NUCEPE|FUNDEP|FUMARC|ESAF|FAURGS|UFPR)";
const RE_PAR_PROVA = new RegExp(
  `[(\\[]\\s*(?:(?:19|20)\\d{2}\\s*[-/–|•]\\s*)?(?:banca\\s*:?\\s*)?${BANCAS_RE}\\b[^)\\]]{0,90}[)\\]]`,
  "gi"
);
const RE_PAR_CONCURSO = /[(\[]\s*(?:concurso|prova|exame)\b[^)\]]{0,90}(?:19|20)\d{2}[^)\]]{0,40}[)\]]/gi;
const RE_LINHA_BANCA = new RegExp(
  `^\\s*(?:banca|examinadora|organizadora|concurso|prova|certame)\\s*:\\s*.*$`,
  "gmi"
);
const RE_BANCA_INLINE = new RegExp(
  `\\b(?:banca\\s+${BANCAS_RE}|padr[aã]o\\s+${BANCAS_RE}(?:\\s*/\\s*${BANCAS_RE})*|estilo\\s+${BANCAS_RE}|${BANCAS_RE}\\s*[-/–|]\\s*(?:(?:19|20)\\d{2}|TJ[A-Z]{2}|TRF\\d?|TRT\\d?|MP[A-Z]{2}|DP[A-Z]{2}|PG[A-Z]{2}|OAB|PC[A-Z]{2}|PF|PRF)(?:\\s*[-/–|]\\s*(?:(?:19|20)\\d{2}|[A-Za-zÀ-ÿ0-9 ]{2,40}))?)\\b`,
  "gi"
);
const RE_CONCURSO_ANO = /\b(?:concurso|prova|certame)\s+(?:do|da|de|para)?\s*(?:TJ[A-Z]{2}|TRF\d?|TRT\d?|TRE[- ]?[A-Z]{2}|MP[A-Z]{2}|DP[A-Z]{2}|PG[A-Z]{2}|PC[A-Z]{2}|OAB|Magistratura|Promotor|Defensor|Delegado|Analista|T[eé]cnico)[^\n.;]{0,40}\b(?:19|20)\d{2}\b/gi;

export function sanitizarTextoD5(texto, nomesExtras = []) {
  let s = String(texto || "");
  if (!s.trim()) return "";
  s = s.replace(RE_LINHA_BANCA, "");
  s = s.replace(RE_PAR_PROVA, "");
  s = s.replace(RE_PAR_CONCURSO, "");
  s = s.replace(RE_BANCA_INLINE, "");
  s = s.replace(RE_CONCURSO_ANO, "");
  if (Array.isArray(nomesExtras) && nomesExtras.length) {
    s = semBanca(s, nomesExtras);
  } else {
    s = semBanca(s, []);
  }
  return s
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\(\s*[-–/|,]*\s*\)/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Detecta se há trecho literal contíguo (>= 8 palavras e >= 50 chars normalizados) de `alvo` dentro de `enunNorm`.
// Limiar calibrado com amostra real dissertativa: 5 palavras/30 chars gerava falso positivo quando o
// enunciado dissertativo nomeava o próprio instituto jurídico repetido na abertura do espelho.
function contemTrechoContiguo(enunNorm, alvoBruto) {
  const alvo = norm(alvoBruto);
  if (alvo.length < 50) return false;
  const pals = alvo.split(" ").filter(Boolean);
  if (pals.length < 8) return false;
  if (enunNorm.includes(alvo)) return true;
  // Janela deslizante de 8 palavras contíguas (mínimo 50 chars) para pegar vazamento parcial de frase
  for (let i = 0; i <= pals.length - 8; i++) {
    const seg = pals.slice(i, i + 8).join(" ");
    if (seg.length >= 50 && enunNorm.includes(seg)) return true;
  }
  return false;
}

// Rótulos explícitos de resposta/espelho que jamais podem aparecer no enunciado.
const RE_ROTULO_GABARITO = /\b(resposta esperada|espelho( de corre[cç][aã]o| oficial)?|gabarito( comentado| oficial)?|padr[aã]o de resposta|solu[cç][aã]o esperada)\s*:/i;

// Padrões heurísticos de solução/conclusão explicitamente antecipada no enunciado.
const RE_SOLUCAO_ANTECIPADA = [
  /\b(?:j[aá]|desde logo|de plano)\s+(?:reconhec(?:eu|endo)|afast(?:ou|ando)|declar(?:ou|ando)|conclui(?:u|-se)|julg(?:ou|ando))\s+(?:a\s+)?(?:prescri[cç][aã]o|decad[eê]ncia|proced[eê]ncia|improced[eê]ncia|nulidade|responsabilidade\s+(?:objetiva|subjetiva|solid[aá]ria)|ilegitimidade|incompet[eê]ncia)\b/i,
  /\b(?:conclui-se|resta(?:ndo)?\s+(?:claro|evidente|configurad[ao])|portanto,?\s+(?:o\s+pedido|a\s+pretens[aã]o|o\s+direito|a\s+a[cç][aã]o))\s+(?:que\s+)?(?:[eé]|est[aá]|foi|caducou|prescreveu|procede|improcede)\b/i,
  /\bsabendo\s+que\s+(?:a\s+resposta\s+[eé]|a\s+solu[cç][aã]o\s+[eé]|o\s+juiz\s+deve\s+(?:julgar\s+(?:procedente|improcedente)|reconhecer\s+a\s+(?:prescri[cç][aã]o|decad[eê]ncia)))\b/i,
];

// Verifica heuristicamente se o enunciado vaza o espelho (itens[].esperado, criteriosGerais ou
// observacoes), traz rótulo de gabarito ou antecipa explicitamente a solução.
export function enunciadoVazaEspelho(enunciado, espelho) {
  const enunBruto = String(enunciado || "").trim();
  if (!enunBruto) return "";
  if (RE_ROTULO_GABARITO.test(enunBruto)) {
    return "o enunciado contém rótulo explícito de gabarito ou espelho";
  }
  for (const re of RE_SOLUCAO_ANTECIPADA) {
    if (re.test(enunBruto)) {
      return "o enunciado antecipa explicitamente a solução jurídica do caso";
    }
  }
  if (!espelho || typeof espelho !== "object") return "";
  const enunNorm = norm(enunBruto);
  const itens = Array.isArray(espelho.itens) ? espelho.itens : [];
  for (const it of itens) {
    if (it && contemTrechoContiguo(enunNorm, it.esperado)) {
      return "o enunciado vaza literalmente a resposta esperada de um item do espelho";
    }
  }
  const crits = Array.isArray(espelho.criteriosGerais) ? espelho.criteriosGerais : [];
  for (const c of crits) {
    if (contemTrechoContiguo(enunNorm, c)) {
      return "o enunciado vaza literalmente um critério geral do espelho";
    }
  }
  if (espelho.observacoes && contemTrechoContiguo(enunNorm, espelho.observacoes)) {
    return "o enunciado vaza literalmente as observações do espelho";
  }
  return "";
}

// Conferência estrutural heurística de enunciado + espelho prévio.
export function conferirDiscursiva(bruto, { fonte = "", nivel = "medio" } = {}) {
  const niv = normalizarDificuldade(nivel);
  const minItens = MIN_ITENS_ESPELHO[niv] || 2;
  const comFonte = Boolean(String(fonte || "").trim());

  const fail = (motivo) => ({
    ok: false,
    motivo,
    enunciado: "",
    espelho: null,
    checagem: {
      estrutura: "reprovado",
      vazamento: "heurística",
      citacaoNaFonte: comFonte ? "não verificado" : "sem fonte",
      merito: "não verificado",
      nota: "Conferência estrutural heurística; não substitui validação jurídica do mérito.",
    },
  });

  if (!bruto || typeof bruto !== "object") return fail("resposta da IA fora do formato JSON esperado");
  const enunciado = String(bruto.enunciado || "").trim().replace(/^["“]|["”]$/g, "");
  if (enunciado.length < 20) return fail("enunciado vazio ou curto demais");

  const espBruto = bruto.espelho;
  if (!espBruto || typeof espBruto !== "object" || !Array.isArray(espBruto.itens)) {
    return fail("espelho ausente ou sem lista de itens");
  }

  const itens = espBruto.itens
    .map((it) => ({
      titulo: String((it && it.titulo) || "").trim(),
      esperado: String((it && it.esperado) || "").trim(),
      trecho: String((it && it.trecho) || "").trim(),
    }))
    .filter((it) => it.titulo && it.esperado);

  if (itens.length < minItens) {
    return fail(`espelho com poucos itens (${itens.length}; mínimo ${minItens} para o nível ${niv})`);
  }

  const espelho = {
    itens,
    criteriosGerais: Array.isArray(espBruto.criteriosGerais)
      ? espBruto.criteriosGerais.map((x) => String(x || "").trim()).filter(Boolean)
      : [],
    observacoes: String(espBruto.observacoes || "").trim(),
  };

  const vaz = enunciadoVazaEspelho(enunciado, espelho);
  if (vaz) return fail(vaz);

  // Onda 4 (A7, princípio 3): o material é BASE, não teto. Item sem trecho literal ou com norma que o material não
  // traz não derruba mais a discursiva: fica marcado «além do material» (e o trecho que não confere sai, para não
  // mostrar citação falsa). A correção jurídica é conferida pela segunda leitura da IA (ia-provider).
  let alem = 0;
  if (comFonte) {
    for (const it of itens) {
      const literal = it.trecho && trechoLiteral(it.trecho, fonte);
      if (!literal) it.trecho = "";
      const fora = normasForaDaFonte(it.esperado, fonte);
      if (!literal || (fora && fora.length)) { it.alemDoMaterial = true; alem++; }
    }
  }

  return {
    ok: true,
    motivo: "",
    enunciado,
    espelho,
    checagem: {
      estrutura: "verificado",
      vazamento: "verificado (heurística)",
      citacaoNaFonte: comFonte ? (alem ? `${alem} ${alem === 1 ? "item vai" : "itens vão"} além do material` : "verificado") : "sem fonte",
      merito: "não verificado",
      nota: "Conferência estrutural heurística; não confirma mérito nem correção jurídica.",
    },
  };
}

// Fluxo único de detecção de divergência quando o usuário edita o enunciado gerado.
export function enunciadoDiverge(atual, original) {
  const a = String(atual || "").replace(/\s+/g, " ").trim();
  const o = String(original || "").replace(/\s+/g, " ").trim();
  if (!o) return false;
  return a !== o;
}

// Frente 67 (D-66f b; D-67a/b/c): o espelho da BANCA, colado pelo candidato, vira o critério da correção.
// Passa pela mesma limpeza da D5 (nome de banca, prova e ano não entram no prompt) e é cortado em 6.000
// caracteres. Vazio depois da limpeza (só espaços ou só o nome da banca) = sem espelho da banca.
// Frente 67 (P-67c): a IA repete, dentro dos campos do JSON da correção (mesoestrutura, microestrutura,
// memoriaCalculo), os títulos de seção do pedido em markdown («**2. Mesoestrutura (arquitetura textual)**») e às
// vezes escreve «\\n» literal no lugar da quebra. Só na EXIBIÇÃO (cartão e impressão): tira o título repetido
// (numerado, com ou sem ** e «:»), os ** e troca o \\n literal por quebra; linhas vazias somem. O texto salvo não muda.
const SECOES_IA = "(?:Macroestrutura|Mesoestrutura|Microestrutura|Nota e mem[óo]ria de c[áa]lculo)(?:[ \\t]*\\([^)\\n]*\\))?";
// Em negrito, em qualquer ponto («…**3. Microestrutura (rigor gramatical)**…»); sem negrito, só no início da linha
// e seguido de «:» ou do fim da linha (no meio de uma frase, «art. 2. Mesoestrutura…» fica).
const TITULO_NEGRITO_IA = new RegExp(`\\*\\*[ \\t]*[1-4][ \\t]*[.)][ \\t]*${SECOES_IA}[ \\t]*\\*\\*[ \\t]*:?[ \\t]*`, "gi");
const TITULO_LINHA_IA = new RegExp(`^[ \\t]*[1-4][ \\t]*[.)][ \\t]*${SECOES_IA}[ \\t]*(?::[ \\t]*|$)`, "gim");
export function limparCampoIA(s) {
  return String(s == null ? "" : s)
    .replace(/\\r\\n|\\n|\\r/g, "\n")
    .replace(TITULO_NEGRITO_IA, "")
    .replace(TITULO_LINHA_IA, "")
    .replace(/\*\*/g, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .join("\n");
}

export const MAX_ESPELHO_BANCA = 24000; // Onda 4 (5.14): eram 6.000; espelho longo de banca perdia itens
export function espelhoBancaParaPrompt(texto) {
  const limpo = sanitizarTextoD5(String(texto || "")).trim();
  if (!limpo) return "";
  const corpo = limpo.length > MAX_ESPELHO_BANCA ? limpo.slice(0, MAX_ESPELHO_BANCA) + "\n[...]" : limpo;
  return "ESPELHO DA BANCA (fornecido pelo candidato; é o critério desta correção):\n" + corpo;
}

// Serializa o espelho prévio para enviar ao corretor da IA na etapa de correção.
export function espelhoPrevioParaPrompt(espelho) {
  if (!espelho || !Array.isArray(espelho.itens) || !espelho.itens.length) return "";
  const linhas = ["ESPELHO PRÉVIO (critérios obrigatórios definidos antes da resposta):"];
  espelho.itens.forEach((it, idx) => {
    linhas.push(`${idx + 1}. ${it.titulo}: ${it.esperado}${it.trecho ? ` [Trecho de apoio: "${it.trecho}"]` : ""}`);
  });
  if (Array.isArray(espelho.criteriosGerais) && espelho.criteriosGerais.length) {
    linhas.push("Critérios gerais: " + espelho.criteriosGerais.join("; "));
  }
  if (espelho.observacoes) {
    linhas.push("Observações do espelho: " + espelho.observacoes);
  }
  return linhas.join("\n");
}

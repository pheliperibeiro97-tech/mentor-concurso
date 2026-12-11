// REVISÃO CRUZADA HEURÍSTICA POR LOTE (Resolução às Cegas) — módulo puro.
//
// Uma segunda chamada recebe apenas as questões sem gabarito/justificativa/nível e as partes
// exatas da fonte que as originaram (já sanitizadas por D5).
//
// Limitação explícita: tanto a concordância quanto a divergência entre duas respostas de IA
// (mesmo com citação literal da fonte) são SINAIS HEURÍSTICOS de risco — NÃO comprovam erro
// nem validam juridicamente o gabarito ou o mérito da questão.
import { trechoLiteral } from "./questoes-conferencia.js";

export const TETO_PAYLOAD_REVISAO_CEGA = 36000;
// Reserva determinística para instruções de segurança/anti-injeção acrescentadas pelo provedor em chamar().
export const OVERHEAD_PROVEDOR_REVISAO = 1200;

const PROBLEMAS_VALIDOS = new Set(["nenhum", "dupla_correta", "ambigua", "sem_apoio", "repetida"]);

export function systemRevisaoCega(formato = "mc") {
  const ehCE = formato === "ce";
  return (
    "Você é um revisor independente de questões de concurso público brasileiro. " +
    "Você NÃO recebeu o gabarito oficial: resolva cada questão às cegas baseando-se SOMENTE na [PARTE k] indicada em parteId. " +
    "Regras rígidas: (1) NÃO cite nome de banca, órgão ou concurso; " +
    (ehCE
      ? "(2) para cada item, informe gabaritoCE ('certo' ou 'errado') segundo a parte indicada; "
      : "(2) para cada questão, informe em 'resposta' o índice numérico (0..N-1) da única alternativa correta segundo a parte indicada; ") +
    "(3) copie em 'trechoProva' a frase LITERAL da parte indicada que fundamenta sua escolha; " +
    "(4) se identificar problema objetivo — inclusive alternativa correta ou afirmação que use absolutos indevidos " +
    "('sempre', 'nunca', 'em qualquer hipótese', 'em todos os casos') extrapolando condições, limites ou exceções da parte indicada — " +
    "marque 'problema' como 'dupla_correta', 'ambigua', 'sem_apoio' ou 'repetida' (caso contrário, 'nenhum') e explique brevemente em 'motivo'; " +
    "(5) avalie TODOS os índices recebidos exatamente uma vez e responda somente em JSON válido."
  );
}

const TXT = { type: "STRING" };
export function esquemaRevisaoCega(formato = "mc") {
  const ehCE = formato === "ce";
  const props = ehCE
    ? {
        idx: { type: "INTEGER" },
        gabaritoCE: { type: "STRING", enum: ["certo", "errado"] },
        trechoProva: TXT,
        problema: { type: "STRING", enum: ["nenhum", "dupla_correta", "ambigua", "sem_apoio", "repetida"] },
        motivo: TXT,
      }
    : {
        idx: { type: "INTEGER" },
        resposta: { type: "INTEGER" },
        trechoProva: TXT,
        problema: { type: "STRING", enum: ["nenhum", "dupla_correta", "ambigua", "sem_apoio", "repetida"] },
        motivo: TXT,
      };
  const required = ehCE
    ? ["idx", "gabaritoCE", "trechoProva", "problema", "motivo"]
    : ["idx", "resposta", "trechoProva", "problema", "motivo"];
  return {
    type: "OBJECT",
    required: ["pareceres"],
    propertyOrdering: ["pareceres"],
    properties: {
      pareceres: {
        type: "ARRAY",
        items: { type: "OBJECT", required, propertyOrdering: required, properties: props },
      },
    },
  };
}

function gabaritoCE(q) {
  if (typeof q.certo === "boolean") return q.certo ? "certo" : "errado";
  return q.gabarito === 0 ? "certo" : "errado";
}

function modalidadeDe(q) {
  return (q && q.geracao && q.geracao.modalidadePedido) || null;
}

// Monta o payload da revisão cruzada respeitando orçamento determinístico TOTAL
// (system + esquema + cabeçalho + partes inteiras + questões inteiras).
// Nunca trunca fonte nem questão silenciosamente: itens que não cabem viram `nao_revisada`.
export function montarPayloadRevisaoCega(titulares = [], extras = [], partes = [], {
  formato = "mc",
  tetoChars = TETO_PAYLOAD_REVISAO_CEGA,
} = {}) {
  const ehCE = formato === "ce";
  const system = systemRevisaoCega(formato);
  const esquema = esquemaRevisaoCega(formato);
  const esquemaStr = JSON.stringify(esquema);
  const cabecalho = "FONTES (cada questão deve ser avaliada SOMENTE pela sua [PARTE k]):\n\n";
  const separador = "\n\nQUESTÕES PARA RESOLUÇÃO ÀS CEGAS (JSON):\n";

  const overheadBase = system.length + esquemaStr.length + cabecalho.length + separador.length + OVERHEAD_PROVEDOR_REVISAO + 16;
  let usado = overheadBase;

  const textosPartes = (partes || []).map((p) => (typeof p === "string" ? p : String((p && p.texto) || "")));
  const partesIncluidas = new Map(); // parteIdx -> textoFormatado
  const enviadas = [];
  const omitidas = []; // { origem, pos, q, motivo }
  const questoesPayload = [];

  const fila = [
    ...titulares.map((q, pos) => ({ origem: "titular", pos, q })),
    ...extras.map((q, pos) => ({ origem: "extra", pos, q })),
  ];

  for (const item of fila) {
    const { q } = item;
    let pIdx = Number.isInteger(q && q._parteIdx) ? q._parteIdx : (textosPartes.length === 1 ? 0 : -1);
    const fonteTexto = pIdx >= 0 && pIdx < textosPartes.length ? textosPartes[pIdx] : "";
    if (!fonteTexto.trim()) {
      omitidas.push({ ...item, motivo: "vínculo com a parte da fonte indisponível" });
      continue;
    }

    const blocoParte = `[PARTE ${pIdx}]\n${fonteTexto}\n[/PARTE ${pIdx}]\n\n`;
    const custoParte = partesIncluidas.has(pIdx) ? 0 : blocoParte.length;

    const idx = enviadas.length;
    const objQ = ehCE
      ? { idx, parteId: pIdx, afirmacao: String(q.afirmacao || q.enunciado || "") }
      : { idx, parteId: pIdx, enunciado: String(q.enunciado || ""), alternativas: Array.isArray(q.alternativas) ? q.alternativas.map((a) => String(a || "")) : [] };
    const qStr = JSON.stringify(objQ);
    const custoQuestao = qStr.length + 2;

    if (usado + custoParte + custoQuestao > tetoChars) {
      omitidas.push({ ...item, motivo: "payload acima do limite determinístico de 1 pedido" });
      continue;
    }

    if (!partesIncluidas.has(pIdx)) {
      partesIncluidas.set(pIdx, blocoParte);
      usado += custoParte;
    }
    usado += custoQuestao;
    questoesPayload.push(objQ);
    enviadas.push({ ...item, idx, parteIdx: pIdx, fonteTexto });
  }

  const user = enviadas.length
    ? cabecalho + [...partesIncluidas.values()].join("") + separador + JSON.stringify(questoesPayload)
    : "";

  return {
    system,
    user,
    esquema,
    enviadas,
    omitidas,
    partesIncluidas: [...partesIncluidas.keys()],
    totalChars: enviadas.length ? system.length + esquemaStr.length + user.length + OVERHEAD_PROVEDOR_REVISAO : 0,
  };
}

// Classifica cada questão enviada comparando o parecer independente com o gabarito original e a parte exata.
// Índices omitidos, duplicados, fora do lote ou inválidos viram SEMPRE `nao_revisada` (nunca `concordou`).
export function classificarRevisaoCega(enviadas = [], pareceresBrutos = null, formato = "mc") {
  const ehCE = formato === "ce";
  const mapa = new Map(); // idx -> resultado

  if (!Array.isArray(pareceresBrutos) || !pareceresBrutos.length) {
    for (const it of enviadas) {
      mapa.set(it.idx, { status: "nao_revisada", motivo: "revisora não retornou pareceres válidos" });
    }
    return mapa;
  }

  // Conta ocorrências por índice válido (número inteiro estrito; evita Number(null) === 0)
  const contagem = new Map();
  const porIdx = new Map();
  for (const p of pareceresBrutos) {
    if (!p || typeof p !== "object") continue;
    if (typeof p.idx !== "number" || !Number.isInteger(p.idx)) continue;
    const idx = p.idx;
    if (idx < 0 || idx >= enviadas.length) continue;
    contagem.set(idx, (contagem.get(idx) || 0) + 1);
    porIdx.set(idx, p);
  }

  for (const it of enviadas) {
    const n = contagem.get(it.idx) || 0;
    if (n === 0) {
      mapa.set(it.idx, { status: "nao_revisada", motivo: "índice omitido pela revisora" });
      continue;
    }
    if (n > 1) {
      mapa.set(it.idx, { status: "nao_revisada", motivo: "índice duplicado no parecer da revisora" });
      continue;
    }
    const p = porIdx.get(it.idx);
    const probBruto = typeof p.problema === "string" ? p.problema.trim() : "";
    if (!PROBLEMAS_VALIDOS.has(probBruto)) {
      mapa.set(it.idx, { status: "nao_revisada", motivo: "campo problema ausente ou inválido no parecer da revisora" });
      continue;
    }
    if (typeof p.motivo !== "string") {
      mapa.set(it.idx, { status: "nao_revisada", motivo: "campo motivo ausente ou inválido no parecer da revisora" });
      continue;
    }
    if (typeof p.trechoProva !== "string") {
      mapa.set(it.idx, { status: "nao_revisada", motivo: "campo trechoProva ausente ou inválido no parecer da revisora" });
      continue;
    }
    const problema = probBruto;
    const motivo = p.motivo.trim();
    const trechoProva = p.trechoProva.trim();

    let divergiu = false;
    if (ehCE) {
      const respCE = typeof p.gabaritoCE === "string" ? p.gabaritoCE.trim().toLowerCase() : "";
      if (respCE !== "certo" && respCE !== "errado") {
        mapa.set(it.idx, { status: "nao_revisada", motivo: "resposta C/E inválida da revisora" });
        continue;
      }
      divergiu = respCE !== gabaritoCE(it.q);
    } else {
      const nAlt = Array.isArray(it.q.alternativas) ? it.q.alternativas.length : 0;
      if (typeof p.resposta !== "number" || !Number.isInteger(p.resposta) || p.resposta < 0 || p.resposta >= nAlt) {
        mapa.set(it.idx, { status: "nao_revisada", motivo: "índice de alternativa inválido da revisora" });
        continue;
      }
      divergiu = p.resposta !== it.q.gabarito;
    }

    const trechoNaFonte = Boolean(trechoProva && trechoLiteral(trechoProva, it.fonteTexto));

    if (divergiu) {
      if (trechoNaFonte) {
        mapa.set(it.idx, {
          status: "sinal_divergencia",
          sinal: "divergencia",
          problema,
          motivo: motivo || "A revisão cruzada heurística apontou outra resposta citando trecho da fonte.",
        });
      } else {
        mapa.set(it.idx, {
          status: "sinal_atencao",
          sinal: "divergencia_sem_trecho",
          problema,
          motivo: motivo || "A revisão cruzada heurística divergiu sem localizar trecho literal na parte da fonte.",
        });
      }
      continue;
    }

    if (problema !== "nenhum") {
      mapa.set(it.idx, {
        status: "sinal_atencao",
        sinal: problema,
        problema,
        motivo: motivo || `Ponto apontado pela revisão cruzada heurística (${problema}).`,
      });
      continue;
    }

    if (!trechoNaFonte) {
      mapa.set(it.idx, { status: "nao_revisada", motivo: "parecer sem trecho literal verificável na parte da fonte" });
      continue;
    }

    mapa.set(it.idx, { status: "concordou" });
  }

  return mapa;
}

function anotarQuestao(q, revObj, revisada) {
  const ger = q && q.geracao ? { ...q.geracao } : {};
  const chec = ger.checagem ? { ...ger.checagem } : {};
  chec.revisaoCruzada = revisada ? "heurística" : "não executada";
  // Honestidade: concordância ou divergência entre IAs nunca altera mérito/sustentação para verificado.
  if (chec.merito !== "não verificado") chec.merito = "não verificado";
  if (chec.citacaoSustentaGabarito !== "não verificado") chec.citacaoSustentaGabarito = "não verificado";
  ger.checagem = chec;
  ger.revisaoCega = revObj;
  return { ...q, geracao: ger };
}

export function limparTransitoriosRevisao(q) {
  if (!q || typeof q !== "object") return q;
  if (!("_parteIdx" in q)) return q;
  const copia = { ...q };
  delete copia._parteIdx;
  return copia;
}

// Aplica a política conservadora de revisão cruzada:
// - Titular com `sinal_divergencia` só é substituída por extra que:
//   (a) foi revisada como `concordou`;
//   (b) preserva a mesma `modalidadePedido` (quando houver);
//   (c) em C/E, preserva também o mesmo gabarito (`certo`/`errado`).
// - Sem extra compatível, mantém a titular marcada como `sinalizada` (não descarta por heurística isolada).
export function aplicarRevisaoCega(titulares = [], extras = [], {
  enviadas = [],
  omitidas = [],
  classificacoes = new Map(),
  formato = "mc",
  executada = true,
  motivoFalha = "",
} = {}) {
  const ehCE = formato === "ce";
  const statusTitular = new Array(titulares.length).fill(null);
  const statusExtra = new Array(extras.length).fill(null);

  for (const it of enviadas) {
    const res = classificacoes.get(it.idx) || { status: "nao_revisada", motivo: motivoFalha || "sem parecer" };
    if (it.origem === "titular") statusTitular[it.pos] = res;
    else statusExtra[it.pos] = res;
  }
  for (const om of omitidas) {
    const res = { status: "nao_revisada", motivo: om.motivo || motivoFalha || "não incluída no pedido" };
    if (om.origem === "titular") statusTitular[om.pos] = res;
    else statusExtra[om.pos] = res;
  }
  for (let i = 0; i < titulares.length; i++) {
    if (!statusTitular[i]) statusTitular[i] = { status: "nao_revisada", motivo: motivoFalha || "revisão não executada" };
  }
  for (let i = 0; i < extras.length; i++) {
    if (!statusExtra[i]) statusExtra[i] = { status: "nao_revisada", motivo: motivoFalha || "revisão não executada" };
  }

  const extrasUsadas = new Set();
  const titularesFinais = [];
  const descartados = [];
  let titRevisadas = 0;
  let titSinalizadas = 0;
  let titNaoRevisadas = 0;

  for (let i = 0; i < titulares.length; i++) {
    const q = titulares[i];
    const st = statusTitular[i];

    if (st.status === "sinal_divergencia") {
      const modAlvo = modalidadeDe(q);
      const gabAlvoCE = ehCE ? gabaritoCE(q) : null;
      const idxSub = extras.findIndex((ex, j) => {
        if (extrasUsadas.has(j)) return false;
        if (!statusExtra[j] || statusExtra[j].status !== "concordou") return false;
        if (modAlvo && modalidadeDe(ex) !== modAlvo) return false;
        if (ehCE && gabaritoCE(ex) !== gabAlvoCE) return false;
        return true;
      });
      if (idxSub >= 0) {
        extrasUsadas.add(idxSub);
        titRevisadas++;
        descartados.push({
          tipo: "revisao_cega",
          motivo: "substituída após sinal heurístico de divergência na revisão cruzada",
        });
        titularesFinais.push(limparTransitoriosRevisao(anotarQuestao(extras[idxSub], { status: "concordou", substituiuTitular: true }, true)));
        continue;
      }
      // Sem extra compatível: mantém a titular sinalizada para conferência humana (não descarta por heurística isolada)
      titRevisadas++;
      titSinalizadas++;
      titularesFinais.push(limparTransitoriosRevisao(anotarQuestao(q, {
        status: "sinalizada",
        sinal: "divergencia",
        motivo: st.motivo,
      }, true)));
      continue;
    }

    if (st.status === "sinal_atencao") {
      titRevisadas++;
      titSinalizadas++;
      titularesFinais.push(limparTransitoriosRevisao(anotarQuestao(q, {
        status: "sinalizada",
        sinal: st.sinal || "atencao",
        motivo: st.motivo,
      }, true)));
      continue;
    }

    if (st.status === "concordou") {
      titRevisadas++;
      titularesFinais.push(limparTransitoriosRevisao(anotarQuestao(q, { status: "concordou" }, true)));
      continue;
    }

    titNaoRevisadas++;
    titularesFinais.push(limparTransitoriosRevisao(anotarQuestao(q, {
      status: "nao_revisada",
      motivo: st.motivo || motivoFalha || "revisão cruzada não executada",
    }, false)));
  }

  const extrasFinais = [];
  let extRevisadas = 0;
  let extSinalizadas = 0;
  let extNaoRevisadas = 0;
  for (let j = 0; j < extras.length; j++) {
    if (extrasUsadas.has(j)) continue;
    const st = statusExtra[j];
    const ex = extras[j];
    if (st.status === "sinal_divergencia" || st.status === "sinal_atencao") {
      extRevisadas++;
      extSinalizadas++;
      extrasFinais.push(limparTransitoriosRevisao(anotarQuestao(ex, {
        status: "sinalizada",
        sinal: st.sinal || "atencao",
        motivo: st.motivo,
      }, true)));
    } else if (st.status === "concordou") {
      extRevisadas++;
      extrasFinais.push(limparTransitoriosRevisao(anotarQuestao(ex, { status: "concordou" }, true)));
    } else {
      extNaoRevisadas++;
      extrasFinais.push(limparTransitoriosRevisao(anotarQuestao(ex, {
        status: "nao_revisada",
        motivo: st.motivo || motivoFalha || "revisão cruzada não executada",
      }, false)));
    }
  }

  // Contagens agregam todos os candidatos finais (titulares + extras remanescentes), com recorte explícito.
  // `chamadaExecutada`/`executada` distingue se a chamada revisora ocorreu de quantos pareceres válidos foram aproveitados.
  const chamadaExecutada = Boolean(executada);
  const revisadas = titRevisadas + extRevisadas;
  const sinalizadas = titSinalizadas + extSinalizadas;
  const naoRevisadas = titNaoRevisadas + extNaoRevisadas;
  const motivoResumo = motivoFalha
    || (chamadaExecutada && revisadas === 0 ? "chamada revisora executada sem pareceres válidos aproveitáveis" : "")
    || (chamadaExecutada && naoRevisadas > 0 && revisadas > 0 ? "parte das questões ficou fora do limite de 1 pedido ou sem parecer válido" : "");

  const resumo = {
    chamadaExecutada,
    executada: chamadaExecutada,
    pareceresValidos: revisadas,
    escopoContagem: "todos_candidatos",
    parcial: Boolean(chamadaExecutada && revisadas > 0 && naoRevisadas > 0),
    revisadas,
    substituidas: descartados.length,
    sinalizadas,
    naoRevisadas,
    titulares: { revisadas: titRevisadas, sinalizadas: titSinalizadas, naoRevisadas: titNaoRevisadas },
    extras: { revisadas: extRevisadas, sinalizadas: extSinalizadas, naoRevisadas: extNaoRevisadas },
    motivo: motivoResumo,
  };

  return {
    titulares: titularesFinais,
    extras: extrasFinais,
    descartados,
    resumo,
  };
}

// Helpers puros da Etapa 5 (revisão e inclusão de questões geradas no simulado).
// Separados de store.js e screens/simulado.js para serem 100% testáveis em Node puro (sem DOM/SVGs).

// Valida, deduplica e normaliza as questões aprovadas na revisão antes da persistência.
// - Valida enunciado, formato (MC >= 2 alternativas e gabarito no intervalo; C/E Certo/Errado)
// - Deduplica por ID (na seleção recebida e contra idsExistentes)
// - Deriva disciplinaId do novo topicoId em `topicos`
// - Atualiza loteMeta.questoes para a contagem efetivamente aprovada mantendo loteMeta.pedidas
export function prepararQuestoesRevisadas(itens, {
  formato = "mc", topicos = [], idsExistentes = new Set(), loteMeta = null,
  geracaoId = null, geracaoRotulo = null, novoId = () => "ques_" + Math.random().toString(36).slice(2, 10),
  agora = () => new Date().toISOString(),
} = {}) {
  const ce = formato === "ce";
  const existentes = idsExistentes instanceof Set ? idsExistentes : new Set(idsExistentes || []);
  const vistos = new Set();
  const validas = [];
  for (const bruto of Array.isArray(itens) ? itens : []) {
    if (!bruto || typeof bruto !== "object") continue;
    const enunciado = String(bruto.enunciado || bruto.afirmacao || "").trim();
    if (!enunciado) continue;
    let alts, gab;
    if (ce) {
      alts = ["Certo", "Errado"];
      if (typeof bruto.certo === "boolean") gab = bruto.certo ? 0 : 1;
      else if (bruto.gabarito === 0 || bruto.gabarito === 1) gab = bruto.gabarito;
      else continue;
    } else {
      const brutas = Array.isArray(bruto.alternativas) ? bruto.alternativas : [];
      const gabOrig = bruto.gabarito;
      if (!Number.isInteger(gabOrig) || gabOrig < 0 || gabOrig >= brutas.length) continue;
      alts = [];
      gab = -1;
      for (let i = 0; i < brutas.length; i++) {
        const txt = String(brutas[i] || "").trim();
        if (!txt) continue;
        if (i === gabOrig) gab = alts.length;
        alts.push(txt);
      }
      if (alts.length < 2 || gab < 0) continue;
    }
    const id = bruto.id || novoId();
    if (existentes.has(id) || vistos.has(id)) continue;
    vistos.add(id);
    const topicoId = bruto.topicoId || null;
    const topObj = topicoId ? (topicos || []).find((x) => x.id === topicoId) : null;
    const disciplinaId = topObj ? (topObj.disciplinaId || null) : null;
    const q = {
      ...bruto,
      id,
      topicoId,
      disciplinaId,
      enunciado,
      alternativas: alts,
      gabarito: gab,
      formato: ce ? "ce" : "mc",
      justificativa: String(bruto.justificativa || "").trim() || null,
      criadoEm: agora(),
      geracaoId: geracaoId || bruto.geracaoId || null,
      geracaoRotulo: geracaoRotulo || bruto.geracaoRotulo || null,
    };
    delete q._extra;
    delete q._extraLote;
    delete q.certo;
    delete q.afirmacao;
    validas.push(q);
  }
  const loteFinal = loteMeta ? { ...loteMeta, questoes: validas.length } : null;
  for (const q of validas) {
    if (q.geracao) {
      q.geracao = { ...q.geracao, ...(loteFinal ? { lote: loteFinal } : {}) };
    } else if (loteFinal) {
      q.geracao = { lote: loteFinal };
    }
  }
  return { validas, loteFinal };
}

// Ajusta primeiro filtros incompatíveis, recalcula a composição disponível após os filtros
// e soma as novas questões por disciplina nas cotas, limitando cada cota ao disponível real.
export function aplicarInclusaoNoSimulado(cfg, gravadas, st, formato = "mc", { composicaoFn, discKeyFn } = {}) {
  const lista = Array.isArray(gravadas) ? gravadas : [];
  if (!lista.length || !cfg) return { avisos: [], adicionadas: 0 };
  const avisos = [];
  if (cfg.prova) {
    cfg.prova = "";
    cfg.provaCheia = false;
    avisos.push("filtro de prova anterior removido");
  }
  if (cfg.status === "errei") {
    cfg.status = "fracos";
    avisos.push("filtro ajustado para pontos fracos");
  } else if (cfg.status === "acertei") {
    cfg.status = "todas";
    avisos.push("filtro ajustado para todas as questões");
  }
  if (cfg.material && !lista.every((q) => q.fonte && q.fonte.tipo === "documento" && q.fonte.id === cfg.material)) {
    cfg.material = "";
    avisos.push("filtro de material ajustado");
  }
  if (cfg.topico && !lista.every((q) => q.topicoId === cfg.topico)) {
    cfg.topico = "";
    avisos.push("filtro de tópico ajustado");
  }
  const discDe = typeof discKeyFn === "function"
    ? discKeyFn
    : (s, q) => {
        const t = q.topicoId ? (s.topicos || []).find((x) => x.id === q.topicoId) : null;
        return t && t.disciplinaId ? t.disciplinaId : "sem";
      };
  const compApos = typeof composicaoFn === "function"
    ? composicaoFn(st, formato, cfg)
    : composicaoPadrao(st, formato, cfg, discDe);
  const dispPorDisc = new Map(compApos.map((c) => [c.key, c.disp]));
  const porDisc = new Map();
  for (const q of lista) {
    const k = discDe(st, q);
    porDisc.set(k, (porDisc.get(k) || 0) + 1);
  }
  if (!cfg.cotas) cfg.cotas = {};
  let adicionadas = 0;
  for (const [k, qtd] of porDisc.entries()) {
    const max = dispPorDisc.get(k) || 0;
    if (max <= 0) continue;
    const atual = Math.max(0, cfg.cotas[k] || 0);
    const novo = Math.min(max, atual + qtd);
    cfg.cotas[k] = novo;
    adicionadas += Math.max(0, novo - atual);
  }
  return { avisos, adicionadas };
}

function composicaoPadrao(st, formato, cfg, discDe) {
  const ehDoFormato = (q) => !q.anulada && (formato === "ce" ? q.formato === "ce" : q.formato !== "ce");
  const mapa = new Map();
  for (const q of st.questoes || []) {
    if (!ehDoFormato(q)) continue;
    if (cfg.material && !(q.fonte && q.fonte.tipo === "documento" && q.fonte.id === cfg.material)) continue;
    if (cfg.topico && q.topicoId !== cfg.topico) continue;
    if (cfg.prova && q.provaId !== cfg.prova) continue;
    const k = discDe(st, q);
    mapa.set(k, (mapa.get(k) || 0) + 1);
  }
  return [...mapa.entries()].map(([key, disp]) => ({ key, disp }));
}

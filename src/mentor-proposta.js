// PROPOSTA DA SEMANA DO MENTOR (tela nova, v2 dos wireframes, 09/12/2026).
// Funções puras sobre o plano que a IA devolveu (config.mentorPlano): a lista de itens com os
// ajustes do aluno (tirar, mudar o dia, trocar), o dia de cada tarefa, a composição, as três
// prioridades, os destinos da confirmação (com a regra do baralho dos flashcards) e o resumo
// curto que vai ao chat enquanto a etiqueta «Conversando sobre» está ativa.
// Também a TENDÊNCIA por disciplina (duas quinzenas) e o acerto de 30 dias, com os critérios
// de amostra do app. Nada aqui grava: quem grava é autonomia.aplicarItensDoPlano.

export const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"];
const DIA_CURTO = { dom: "Dom", seg: "Seg", ter: "Ter", qua: "Qua", qui: "Qui", sex: "Sex", sab: "Sáb" };
const DIA_LONGO = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

// Ordem dos grupos na tela «Ajustar» e das linhas da confirmação.
export const GRUPOS = [
  { tipo: "missoes", grupo: "Tarefas no Planejamento", destino: "Planejamento", ico: "calendar", um: "tarefa", varios: "tarefas" },
  { tipo: "flashcards", grupo: "Flashcards, escritos pela IA", destino: "Flashcards", ico: "layers", um: "flashcard", varios: "flashcards" },
  { tipo: "questoes", grupo: "Questões, escritas pela IA", destino: "Banco de questões", ico: "pencil-line", um: "questão", varios: "questões" },
  { tipo: "resumos", grupo: "Resumos", destino: "Resumos", ico: "file-text", um: "resumo", varios: "resumos" },
  { tipo: "erros", grupo: "Anotações no Caderno de erros", destino: "Caderno de erros", ico: "flag", um: "anotação", varios: "anotações" },
  { tipo: "indicacoes", grupo: "Leituras de lei e jurisprudência", destino: "Lei seca e jurisprudência", ico: "scale", um: "leitura", varios: "leituras" },
  { tipo: "metas", grupo: "Metas de tempo", destino: "Metas", ico: "target", um: "meta", varios: "metas" },
];
const GRUPO = Object.fromEntries(GRUPOS.map((g) => [g.tipo, g]));
export const qtd = (n, tipo) => `${n} ${n === 1 ? GRUPO[tipo].um : GRUPO[tipo].varios}`;

// ---------- datas ----------
const isoDe = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dataDe = (iso) => { const [a, m, d] = String(iso).slice(0, 10).split("-").map(Number); return new Date(a, m - 1, d, 12); };
export const somarDias = (iso, n) => { const d = dataDe(iso); d.setDate(d.getDate() + n); return isoDe(d); };
export const diasEntre = (a, b) => Math.round((dataDe(b) - dataDe(a)) / 86400000);
export const ddmm = (iso) => `${String(iso).slice(8, 10)}/${String(iso).slice(5, 7)}`;
export const diaCurto = (iso) => DIA_CURTO[DIAS[dataDe(iso).getDay()]];
export const diaLongo = (iso) => DIA_LONGO[dataDe(iso).getDay()];

// Dia que a IA pôs na tarefa («qua») → a próxima data com esse dia, a partir de hoje.
// A IA recebe a data de hoje e propõe dias daqui para a frente; se a proposta for aberta depois
// do dia marcado, a tarefa vai para a próxima ocorrência (e o aluno pode mudar em «Mudar o dia»).
export function dataDoDia(dia, hojeISO) {
  const k = DIAS.indexOf(String(dia || "").toLowerCase().slice(0, 3).replace("á", "a"));
  if (k < 0) return null;
  const hoje = dataDe(hojeISO).getDay();
  return somarDias(hojeISO, (k - hoje + 7) % 7);
}
// As sete próximas datas (para «Mudar o dia»).
export const proximosDias = (hojeISO) => Array.from({ length: 7 }, (_, i) => somarDias(hojeISO, i));

// ---------- ajustes ----------
// plano.ajustes = { fora: { "missoes:1": true }, dias: { "missoes:0": "2026-12-10" | "" }, baralho: discId }
export const ajustesDe = (plano) => {
  const a = (plano && plano.ajustes) || {};
  return { fora: a.fora || {}, dias: a.dias || {}, baralho: a.baralho || null };
};
export function comAjuste(plano, mudar) {
  const a = ajustesDe(plano);
  const novo = { fora: { ...a.fora }, dias: { ...a.dias }, baralho: a.baralho };
  mudar(novo);
  return { ...plano, ajustes: novo };
}

// Dia efetivo da tarefa i: o que o aluno escolheu, senão o que a IA propôs; null = sem dia.
export function diaDaTarefa(plano, i, hojeISO) {
  const a = ajustesDe(plano);
  const k = `missoes:${i}`;
  if (Object.prototype.hasOwnProperty.call(a.dias, k)) return a.dias[k] || null;
  const m = ((plano.acoes || {}).missoes || [])[i];
  return m ? dataDoDia(m.dia, hojeISO) : null;
}

const corta = (t, n) => { const s = String(t || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s; };
const fmtMin = (min) => { const h = Math.floor(min / 60), m = min % 60; return h ? `${h}h${m ? String(m).padStart(2, "0") : ""}` : `${m} min`; };

// ---------- itens ----------
// Lista plana dos itens da proposta, na ordem dos grupos, com o que a tela precisa mostrar.
export function itensDaProposta(plano, hojeISO) {
  const a = (plano && plano.acoes) || {};
  const aj = ajustesDe(plano);
  const out = [];
  const push = (tipo, i, titulo, motivo, extra = {}) => out.push({ k: `${tipo}:${i}`, tipo, i, titulo, motivo, fora: !!aj.fora[`${tipo}:${i}`], ...extra });
  (a.missoes || []).forEach((m, i) => {
    const dia = diaDaTarefa(plano, i, hojeISO);
    const quando = dia ? `${diaCurto(dia)} ${ddmm(dia)}` : "Sem dia";
    const min = parseInt(m.minutos, 10) || null;
    push("missoes", i, m.titulo, m.porque || [m.categoria, m.topico].filter(Boolean).join(" · "), { dia, quando, min, topico: m.topico || "" });
  });
  (a.flashcards || []).forEach((c, i) => push("flashcards", i, c.frente, `Resposta oculta: você a vê ao revisar${c.topico ? ` · ${c.topico}` : ""}`, { topico: c.topico || "" }));
  (a.questoes || []).forEach((q, i) => push("questoes", i, q.enunciado, `Gabarito oculto: você responde na prática${q.topico ? ` · ${q.topico}` : ""}`, { topico: q.topico || "" }));
  (a.resumos || []).forEach((r, i) => push("resumos", i, r.titulo, corta(r.conteudo, 140), { topico: r.topico || "" }));
  (a.erros || []).forEach((e, i) => push("erros", i, e.descricao, e.correto ? `Correto: ${corta(e.correto, 120)}` : (e.motivo || ""), { topico: e.topico || "" }));
  (a.indicacoes || []).forEach((x, i) => push("indicacoes", i, `${x.tipo === "juris" ? "Jurisprudência" : "Lei seca"}: ${x.referencia}`, `Indicação da IA, não conferida${x.topico ? ` · ${x.topico}` : ""}`, { topico: x.topico || "" }));
  if (a.metas) push("metas", 0, `Meta diária de ${fmtMin(a.metas.diariaMin)} e semanal de ${fmtMin(a.metas.semanalMin)}`, a.metas.justificativa || "Troca as metas atuais");
  return out;
}
export const itensQueEntram = (plano, hojeISO) => itensDaProposta(plano, hojeISO).filter((x) => !x.fora);

// «5 tarefas · 4 flashcards · 2 questões · 1 resumo»
export function composicao(itens) {
  const n = {};
  for (const x of itens) n[x.tipo] = (n[x.tipo] || 0) + 1;
  return GRUPOS.filter((g) => n[g.tipo]).map((g) => qtd(n[g.tipo], g.tipo)).join(" · ");
}

// Até três prioridades: as que a IA deu; sem elas, as três primeiras tarefas que entram, com o porquê.
export function prioridades(plano) {
  const p = Array.isArray(plano && plano.prioridades) ? plano.prioridades.filter((x) => x && x.titulo) : [];
  if (p.length) return p.slice(0, 3).map((x) => ({ titulo: String(x.titulo), motivo: String(x.motivo || "") }));
  const fora = ajustesDe(plano).fora;
  const m = ((plano && plano.acoes && plano.acoes.missoes) || []).filter((_, i) => !fora[`missoes:${i}`]).slice(0, 3);
  if (m.length) return m.map((x) => ({ titulo: x.titulo, motivo: x.porque || [x.categoria, x.topico].filter(Boolean).join(" · ") }));
  return ((plano && plano.atencao) || []).slice(0, 3).map((t) => ({ titulo: String(t), motivo: "" }));
}

// ---------- baralho dos flashcards ----------
// Regra aprovada em 08/12: com uma disciplina na origem, o destino é o baralho dela e a
// confirmação diz isso; com várias ou nenhuma, o aluno escolhe o baralho antes de aplicar.
// `discDoTopico(nome)` → { id, nome } | null. `disciplinas` = todas, para a escolha.
export function destinoFlashcards(plano, hojeISO, discDoTopico, disciplinas = []) {
  const cards = itensQueEntram(plano, hojeISO).filter((x) => x.tipo === "flashcards");
  if (!cards.length) return null;
  const porDisc = new Map();
  let semTopico = 0;
  const topicos = new Set();
  for (const c of cards) {
    const d = c.topico ? discDoTopico(c.topico) : null;
    if (!d) { semTopico++; continue; }
    topicos.add(c.topico);
    if (!porDisc.has(d.id)) porDisc.set(d.id, { ...d, n: 0 });
    porDisc.get(d.id).n++;
  }
  const envolvidas = [...porDisc.values()];
  const escolhido = ajustesDe(plano).baralho;
  const base = { n: cards.length, envolvidas, semTopico };
  if (envolvidas.length === 1 && !semTopico) {
    const ts = [...topicos];
    return { ...base, modo: "auto", disc: envolvidas[0], origem: ts.length === 1 ? `do tópico «${ts[0]}»` : `dos tópicos ${ts.map((t) => `«${t}»`).join(" e ")}` };
  }
  const opcoes = envolvidas.length ? envolvidas.map(({ id, nome }) => ({ id, nome })) : disciplinas.slice(0, 3).map(({ id, nome }) => ({ id, nome }));
  const motivo = envolvidas.length > 1
    ? `saem de tópicos de ${envolvidas.length} disciplinas (${envolvidas.map((d) => d.nome).join(" e ")})`
    : envolvidas.length === 1
      ? `${semTopico === 1 ? "um não tem tópico" : `${semTopico} não têm tópico`} e os outros são de ${envolvidas[0].nome}`
      : cards.length === 1 ? "não tem tópico, então não há disciplina de origem" : "não têm tópico, então não há disciplina de origem";
  const disc = escolhido ? (disciplinas.find((d) => d.id === escolhido) || envolvidas.find((d) => d.id === escolhido) || null) : null;
  // Os de outra disciplina entram no baralho escolhido sem o tópico (o tópico é de outra disciplina).
  const semTopicoAoEntrar = disc ? envolvidas.filter((d) => d.id !== disc.id).reduce((s, d) => s + d.n, 0) : 0;
  return { ...base, modo: disc ? "escolhido" : "escolher", disc, opcoes, motivo, semTopicoAoEntrar };
}

// ---------- confirmação ----------
// Uma linha por destino. Planejamento diz os dias e o tempo total; flashcards, o baralho.
export function destinos(plano, hojeISO, discDoTopico, disciplinas = []) {
  const itens = itensQueEntram(plano, hojeISO);
  const linhas = [];
  for (const g of GRUPOS) {
    const doTipo = itens.filter((x) => x.tipo === g.tipo);
    if (!doTipo.length) continue;
    if (g.tipo === "missoes") {
      const datas = doTipo.map((x) => x.dia).filter(Boolean).sort();
      const sem = doTipo.length - datas.length;
      const min = doTipo.reduce((s, x) => s + (x.min || 0), 0);
      const dias = datas.length ? (datas[0] === datas[datas.length - 1] ? `${diaCurto(datas[0]).toLowerCase()} ${ddmm(datas[0])}` : `${diaCurto(datas[0]).toLowerCase()} ${ddmm(datas[0])} a ${diaCurto(datas[datas.length - 1]).toLowerCase()} ${ddmm(datas[datas.length - 1])}`) : "";
      linhas.push({ tipo: g.tipo, ico: g.ico, titulo: g.destino, qtd: qtd(doTipo.length, g.tipo), detalhe: [dias, sem ? `${sem} sem dia` : "", min ? `${fmtMin(min)} no total` : ""].filter(Boolean).join(" · ") });
    } else if (g.tipo === "flashcards") {
      const d = destinoFlashcards(plano, hojeISO, discDoTopico, disciplinas);
      linhas.push({ tipo: g.tipo, ico: g.ico, titulo: g.destino, qtd: String(doTipo.length), baralho: d });
    } else if (g.tipo === "metas") {
      linhas.push({ tipo: g.tipo, ico: g.ico, titulo: g.destino, qtd: "", detalhe: doTipo[0].titulo });
    } else {
      linhas.push({ tipo: g.tipo, ico: g.ico, titulo: g.destino, qtd: String(doTipo.length), detalhe: { indicacoes: "metas de leitura, indicadas pela IA e não conferidas", erros: "anotações escritas pela IA, com o selo de origem", questoes: "escritas pela IA na análise, com o selo de origem" }[g.tipo] || "escritos pela IA na análise, com o selo de origem" });
    }
  }
  const fc = linhas.find((l) => l.tipo === "flashcards");
  const falta = !!(fc && fc.baralho && fc.baralho.modo === "escolher");
  return { linhas, n: itens.length, falta };
}

// ---------- chat ----------
// Resumo da proposta (cerca de 600 caracteres) que vai junto com cada mensagem enquanto a
// etiqueta «Conversando sobre: a proposta desta semana» está ativa. Só títulos e motivos curtos.
export const LIMITE_RESUMO_CHAT = 600;
export function resumoParaChat(plano, hojeISO) {
  if (!plano) return "";
  const itens = itensQueEntram(plano, hojeISO);
  const pri = prioridades(plano).map((p, i) => `${i + 1}) ${corta(p.titulo, 60)}${p.motivo ? ` (${corta(p.motivo, 50)})` : ""}`).join("; ");
  const tarefas = itens.filter((x) => x.tipo === "missoes").map((x) => `${x.quando}: ${corta(x.titulo, 48)}${x.min ? ` ${x.min}min` : ""}`).join("; ");
  const partes = [
    `Proposta da semana com ${itens.length} itens (${composicao(itens)}).`,
    pri ? `Prioridades: ${pri}.` : "",
    tarefas ? `Tarefas: ${tarefas}.` : "",
  ].filter(Boolean).join(" ");
  return corta(partes, LIMITE_RESUMO_CHAT);
}

// ---------- tendência e acerto ----------
// registros: [{ data:"yyyy-mm-dd", discId, discNome, acertos, total }] (tentativas do app e
// questões feitas fora, das sessões). Critérios do app: acerto só com 30 questões ou mais;
// tendência só com 10 ou mais em cada quinzena e diferença de 10 pontos ou mais.
export const MIN_ACERTO = 30, MIN_TENDENCIA = 10, DIF_TENDENCIA = 10;
export function acertoRecente(registros, hojeISO, dias = 30) {
  const ini = somarDias(hojeISO, -(dias - 1));
  let a = 0, t = 0;
  for (const r of registros) if (r.data >= ini && r.data <= hojeISO) { a += r.acertos; t += r.total; }
  return t >= MIN_ACERTO ? { pct: Math.round((a / t) * 100), n: t, medido: true } : { pct: null, n: t, medido: false, faltam: MIN_ACERTO - t };
}
export function tendencia(registros, hojeISO) {
  const atual = { ini: somarDias(hojeISO, -13), fim: hojeISO };
  const ant = { ini: somarDias(hojeISO, -27), fim: somarDias(hojeISO, -14) };
  const por = new Map();
  let nAtual = 0, nAnt = 0;
  for (const r of registros) {
    const q = r.data >= atual.ini && r.data <= atual.fim ? "a" : r.data >= ant.ini && r.data <= ant.fim ? "b" : null;
    if (!q) continue;
    if (q === "a") nAtual += r.total; else nAnt += r.total;
    const k = r.discId || "_";
    if (!por.has(k)) por.set(k, { discId: r.discId, nome: r.discNome || "Sem disciplina", a: { ac: 0, n: 0 }, b: { ac: 0, n: 0 } });
    por.get(k)[q].ac += r.acertos; por.get(k)[q].n += r.total;
  }
  const cands = [];
  for (const d of por.values()) {
    if (!d.discId || d.a.n < MIN_TENDENCIA || d.b.n < MIN_TENDENCIA) continue;
    const pa = Math.round((d.a.ac / d.a.n) * 100), pb = Math.round((d.b.ac / d.b.n) * 100);
    if (Math.abs(pa - pb) >= DIF_TENDENCIA) cands.push({ nome: d.nome, de: pb, para: pa, nAtual: d.a.n, nAnt: d.b.n, dif: pa - pb });
  }
  // A maior queda primeiro (é o que pede ação); sem queda, a maior alta.
  cands.sort((x, y) => (x.dif < 0) !== (y.dif < 0) ? (x.dif < 0 ? -1 : 1) : Math.abs(y.dif) - Math.abs(x.dif));
  const periodos = { atual: `${ddmm(atual.ini)} a ${ddmm(atual.fim)}`, anterior: `${ddmm(ant.ini)} a ${ddmm(ant.fim)}` };
  if (cands.length) return { tipo: cands[0].dif < 0 ? "queda" : "alta", ...cands[0], outras: cands.length - 1, periodos, nAtualTotal: nAtual, nAntTotal: nAnt };
  const comAmostra = [...por.values()].some((d) => d.discId && d.a.n >= MIN_TENDENCIA && d.b.n >= MIN_TENDENCIA);
  return { tipo: comAmostra ? "estavel" : "sem-amostra", nAtualTotal: nAtual, nAntTotal: nAnt, periodos };
}

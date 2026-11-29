// MEMÓRIA DO ALUNO com natureza explícita (Onda 5, 29/11/2026).
//
// O Mentor passa a guardar o que sabe de você, e cada item diz DE ONDE veio:
//   - "declarado":  você disse ("estudo 3 h por dia", "trabalho de manhã");
//   - "observado":  os seus dados mostram (média real de estudo, horário em que você mais estuda,
//                   disciplinas com acerto baixo). Recalculado sozinho; você não edita, só apaga;
//   - "inferencia": o Mentor DEDUZ ("você rende mais à noite"). Nunca vira fato sem a sua
//                   confirmação; até lá, vai para a IA como hipótese;
//   - "temporario": vale até uma data ("viajo esta semana"). Depois disso, deixa de ser usado.
// O que vence, ou é contradito pelos dados, passa a "desatualizado": continua visível, mas
// não vai mais para a IA.
//
// Módulo puro (testável fora do navegador): quem chama passa os dados e grava o resultado.

export const NATUREZAS = {
  declarado: { nome: "Você disse", icone: "message-square" },
  observado: { nome: "Seus dados mostram", icone: "bar-chart-3" },
  inferencia: { nome: "O Mentor acha (confirme)", icone: "sparkles" },
  temporario: { nome: "Por um tempo", icone: "calendar-days" },
};
// Onde cada item é usado (a tela mostra; o snapshot do Mentor é o que alimenta os três).
export const USOS = ["análise do progresso", "chat do Mentor", "plano da semana"];

const hojeDe = (agora) => (agora || new Date()).toISOString().slice(0, 10);
const FAIXAS = ["de madrugada", "de manhã", "à tarde", "à noite"];
const fmtMin = (m) => { const h = Math.floor(m / 60), r = Math.round(m % 60); return h ? `${h} h${r ? ` ${r} min` : ""}` : `${r} min`; };

export function novoItem({ texto, natureza = "declarado", validoAte = null, minutosPorDia = null, chave = null }, agora = new Date()) {
  if (!NATUREZAS[natureza]) throw new Error("natureza desconhecida: " + natureza);
  const t = String(texto || "").trim().slice(0, 300);
  if (!t) throw new Error("Escreva o que o Mentor deve saber.");
  if (natureza === "temporario" && !validoAte) throw new Error("Diga até quando isso vale.");
  const em = agora.toISOString();
  return {
    id: "mem_" + agora.getTime().toString(36) + Math.random().toString(36).slice(2, 6),
    texto: t,
    natureza,
    status: "vigente", // vigente | desatualizado | rejeitada (inferência recusada: não volta a ser sugerida)
    confirmado: natureza !== "inferencia",
    validoAte: natureza === "temporario" ? String(validoAte).slice(0, 10) : null,
    minutosPorDia: Number.isFinite(Number(minutosPorDia)) && Number(minutosPorDia) > 0 ? Math.round(Number(minutosPorDia)) : null,
    chave, // itens gerados (observado/inferência) têm chave estável, para atualizar em vez de duplicar
    motivo: null, // por que ficou desatualizado
    criadoEm: em,
    atualizadoEm: em,
  };
}

// "Estudo 3 h por dia", "2h30 por dia", "90 min por dia" → minutos. Serve para o declarado
// poder ser comparado com o observado.
export function minutosDeclarados(texto) {
  const t = String(texto || "").toLowerCase().replace(",", ".");
  if (!/(por dia|\/dia|diari|todo dia|cada dia)/.test(t)) return null;
  const hm = t.match(/(\d+(?:\.\d+)?)\s*h(?:oras?)?\s*(?:e\s*)?(\d{1,2})?\s*(?:min)?/);
  if (hm) return Math.round(parseFloat(hm[1]) * 60 + (hm[2] ? parseInt(hm[2], 10) : 0));
  const m = t.match(/(\d{2,3})\s*min/);
  return m ? parseInt(m[1], 10) : null;
}

// O que os DADOS mostram. `dados`: { sessoes:[{data, tempoSeg}], faixas:[seg por faixa 0..3],
// disciplinas:[{nome, percentAcerto, questoes}] }. Só afirma com amostra mínima.
export function observadosDe(dados, agora = new Date()) {
  const out = [];
  const desde = agora.getTime() - 28 * 86400000;
  const porDia = new Map();
  for (const s of dados.sessoes || []) {
    const t = Date.parse(s.data);
    if (!(t >= desde) || !(s.tempoSeg > 0)) continue;
    const d = String(s.data).slice(0, 10);
    porDia.set(d, (porDia.get(d) || 0) + s.tempoSeg);
  }
  if (porDia.size >= 5) {
    const media = [...porDia.values()].reduce((a, b) => a + b, 0) / porDia.size / 60;
    out.push({ chave: "obs:ritmo", texto: `Nas últimas 4 semanas, você estudou em ${porDia.size} dias, em média ${fmtMin(media)} em cada dia de estudo.`, valor: Math.round(media), amostra: porDia.size });
  }
  const fx = dados.faixas || [];
  const total = fx.reduce((a, b) => a + (b || 0), 0);
  // Horário: só com sessões de HORA REAL (as lançadas só com a data não têm hora) e amostra mínima.
  if (total >= 5 * 3600 && (dados.sessoesComHora === undefined || dados.sessoesComHora >= 8)) {
    const i = fx.reduce((mi, v, k, a) => (v > a[mi] ? k : mi), 0);
    out.push({ chave: "obs:horario", texto: `Você estuda mais ${FAIXAS[i]} (${Math.round((fx[i] / total) * 100)}% do tempo registrado).`, valor: i, amostra: Math.round(total / 3600) });
  }
  const fracas = (dados.disciplinas || []).filter((d) => d.percentAcerto !== null && d.percentAcerto !== undefined && (d.questoes || 0) >= 10 && d.percentAcerto < 60);
  if (fracas.length) {
    out.push({ chave: "obs:fracas", texto: `Acerto abaixo de 60% (com 10 ou mais questões): ${fracas.slice(0, 4).map((d) => `${d.nome} (${d.percentAcerto}%)`).join(", ")}.`, valor: fracas.map((d) => d.nome), amostra: fracas.reduce((a, d) => a + d.questoes, 0) });
  }
  return out;
}

// Hipóteses que o Mentor pode PROPOR a partir dos observados. Ficam pendentes de confirmação.
export function inferenciasDe(observados) {
  const out = [];
  const hor = observados.find((o) => o.chave === "obs:horario");
  if (hor) out.push({ chave: "inf:horario", texto: `Seu melhor horário para estudar parece ser ${FAIXAS[hor.valor]}: o Mentor pode puxar o que exige mais concentração para esse período.` });
  const rit = observados.find((o) => o.chave === "obs:ritmo");
  if (rit && rit.amostra >= 10) out.push({ chave: "inf:ritmo", texto: `Um ritmo realista para você hoje é de cerca de ${fmtMin(rit.valor)} por dia de estudo: o Mentor pode montar a semana com base nisso.` });
  return out;
}

// Junta o que existe com o que os dados mostram agora. Devolve { lista, mudou }.
export function atualizarMemoria(lista, { observados = [], inferencias = [] } = {}, agora = new Date()) {
  const hoje = hojeDe(agora);
  const em = agora.toISOString();
  let mudou = false;
  const out = (lista || []).map((it) => ({ ...it }));
  const porChave = new Map(out.filter((i) => i.chave).map((i) => [i.chave, i]));
  for (const o of observados) {
    const ex = porChave.get(o.chave);
    if (!ex) { out.push({ ...novoItem({ texto: o.texto, natureza: "observado", chave: o.chave }, agora), valor: o.valor, amostra: o.amostra }); mudou = true; }
    else if (ex.status !== "rejeitada" && (ex.texto !== o.texto || ex.status !== "vigente")) { Object.assign(ex, { texto: o.texto, valor: o.valor, amostra: o.amostra, status: "vigente", motivo: null, atualizadoEm: em }); mudou = true; }
  }
  // Observado que os dados não sustentam mais (ex.: a disciplina melhorou): desatualizado.
  const chavesObs = new Set(observados.map((o) => o.chave));
  for (const it of out) {
    if (it.natureza === "observado" && it.chave && it.status === "vigente" && !chavesObs.has(it.chave)) {
      Object.assign(it, { status: "desatualizado", motivo: "os dados recentes não mostram mais isso", atualizadoEm: em }); mudou = true;
    }
  }
  for (const i of inferencias) {
    if (porChave.has(i.chave)) continue; // já proposta (pendente, confirmada ou rejeitada): não repete
    out.push(novoItem({ texto: i.texto, natureza: "inferencia", chave: i.chave }, agora)); mudou = true;
  }
  const ritmo = observados.find((o) => o.chave === "obs:ritmo");
  for (const it of out) {
    if (it.status !== "vigente") continue;
    if (it.natureza === "temporario" && it.validoAte && it.validoAte < hoje) {
      Object.assign(it, { status: "desatualizado", motivo: `venceu em ${it.validoAte.split("-").reverse().join("/")}`, atualizadoEm: em }); mudou = true;
    }
    // Declarado contradito: você disse X minutos por dia, mas 10+ dias de estudo mostram outra
    // coisa (diferença acima de 50%). Não apaga: marca e diz por quê, para você corrigir.
    if (it.natureza === "declarado" && it.minutosPorDia && ritmo && ritmo.amostra >= 10) {
      const dif = Math.abs(ritmo.valor - it.minutosPorDia) / it.minutosPorDia;
      if (dif > 0.5) { Object.assign(it, { status: "desatualizado", motivo: `os seus dados mostram ${fmtMin(ritmo.valor)} por dia de estudo, não ${fmtMin(it.minutosPorDia)}`, atualizadoEm: em }); mudou = true; }
    }
  }
  return { lista: out, mudou };
}

// O que vai para a IA, com a natureza dita em cada linha. Desatualizado e rejeitado não vão.
export function memoriaParaIA(lista, agora = new Date()) {
  const hoje = hojeDe(agora);
  const linhas = [];
  for (const it of lista || []) {
    if (it.status !== "vigente") continue;
    if (it.natureza === "temporario" && it.validoAte && it.validoAte < hoje) continue;
    const rot = it.natureza === "declarado" ? "o aluno disse"
      : it.natureza === "observado" ? "os dados mostram"
      : it.natureza === "inferencia" ? (it.confirmado ? "inferência confirmada pelo aluno" : "HIPÓTESE NÃO CONFIRMADA (não trate como fato)")
      : `temporário, vale até ${it.validoAte}`;
    linhas.push(`[${rot}] ${it.texto}`);
  }
  return linhas;
}

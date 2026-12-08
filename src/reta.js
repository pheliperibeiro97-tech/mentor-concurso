// RETA FINAL (v0.30d): regras puras, sem estado, para o store e as telas usarem a MESMA conta.
//   - quando a reta começa (30/45/60/90 dias antes da prova; um valor só para o app inteiro);
//   - semana da prova (últimos 7 dias): sem estudo novo;
//   - ordem das revisões vencidas na reta (relevância do tópico, depois o maior atraso);
//   - checklist da semana da prova, preso à data da prova;
//   - o dia do simulado da semana.
// Sem imports de propósito: o store importa este módulo, e ele não pode depender do store.

export const RETA_OPCOES = [30, 45, 60, 90];
export const RETA_PADRAO = 30;
export const SEMANA_FINAL_DIAS = 7; // últimos 7 dias: só revisão e erros
// Regra do simulado na reta (decidida em 08/12/2026): NENHUM simulado nos últimos 7 dias antes
// da prova (a semana da prova, D−7…D−1, é só revisão). O último dia possível é D−8.
export const SIMULADO_ULTIMO_DIA = 8; // dias antes da prova: D−8 vale; D−7 já não
export const SIMULADO_MIN_QUESTOES = 10; // menos que isso não é simulado: o plano não propõe

// Quantos dias antes da prova a reta começa, a partir do config (valor fora da lista = padrão).
export function retaDiasDe(cfg) {
  const v = Number(cfg && cfg.retaDias);
  return RETA_OPCOES.includes(v) ? v : RETA_PADRAO;
}

// Fase da reta para `diasProva` (null = sem data). «semanaFinal» vale do 7º dia até a véspera;
// no dia da prova (0) também é semana final, mas a tela só deseja boa prova.
export function faseReta(diasProva, retaDias = RETA_PADRAO) {
  const ok = typeof diasProva === "number" && diasProva >= 0;
  const ativo = ok && diasProva <= retaDias;
  return { ativo, dias: ativo ? diasProva : null, inicio: retaDias, semanaFinal: ativo && diasProva <= SEMANA_FINAL_DIAS };
}

// Nível nomeado da relevância de um tópico, com a MESMA fronteira do Edital (edital.js,
// relNamedValor): Baixa ≤ 20 < Média < 50 ≤ Alta ≤ 80 < Altíssima; «mais cai» sem % = Alta;
// «Não cai» só com a marca explícita `naoCai`; sem nada, «Sem classificação».
export function nivelRelevancia(t) {
  if (!t) return "sem";
  const p = t.peso || 0;
  if (p <= 0) return t.maisCai ? "alta" : t.naoCai === true ? "nd" : "sem";
  if (p <= 20) return "baixa";
  if (p < 50) return "media";
  if (p <= 80) return "alta";
  return "altissima";
}

// Grupos das revisões vencidas na reta, nesta ordem. «Sem tópico» é o grupo de reserva: lote de
// flashcards (agrupado por disciplina, não por tópico) e revisões sem tópico. Não recebe
// relevância inventada; fica no fim, também do maior atraso para o menor.
export const GRUPOS_REVISAO = [
  { v: "altissima", nome: "Altíssima" },
  { v: "alta", nome: "Alta" },
  { v: "media", nome: "Média" },
  { v: "baixa", nome: "Baixa" },
  { v: "sem", nome: "Sem classificação" },
  { v: "nd", nome: "Não cai" },
  { v: "semTopico", nome: "Sem tópico" },
];

// Ordena revisões (itens de revisoesConsolidadas) pela relevância do tópico e, no mesmo grupo,
// pelo maior atraso. Nenhum item some: o que não tem tópico vai para «Sem tópico». Devolve
// [{ grupo, nome, itens }] só com os grupos que têm item.
export function agruparRevisoesReta(itens, topicoPorId) {
  const porGrupo = new Map(GRUPOS_REVISAO.map((g) => [g.v, []]));
  for (const it of itens || []) {
    const t = it.topicoId && !it.lote ? topicoPorId(it.topicoId) : null;
    porGrupo.get(t ? nivelRelevancia(t) : "semTopico").push(it);
  }
  return GRUPOS_REVISAO.map((g) => ({
    grupo: g.v,
    nome: g.nome,
    itens: porGrupo.get(g.v).sort((a, b) => (b.diasAtraso || 0) - (a.diasAtraso || 0) || String(a.proxima || "").localeCompare(String(b.proxima || ""))),
  })).filter((g) => g.itens.length);
}

// Checklist da semana da prova (marcado pelo usuário). Ids estáveis: as marcações guardadas
// continuam valendo se o texto mudar.
export const CHECKLIST_PROVA = [
  { id: "local", txt: "Local da prova e trajeto conferidos" },
  { id: "documento", txt: "Documento oficial com foto separado" },
  { id: "horario", txt: "Horário de abertura e de fechamento dos portões anotado" },
  { id: "caneta", txt: "Caneta permitida pelo edital (e uma reserva)" },
  { id: "regras", txt: "Regras do edital revistas: o que pode levar, tempo de prova, saída da sala" },
  { id: "vespera", txt: "Véspera leve: revisão curta, sem conteúdo novo, e uma boa noite de sono" },
];

// Marcações válidas para a data da prova atual: as guardadas para OUTRA data não valem (a prova
// mudou de data, o checklist recomeça). Devolve um Set de ids.
export function marcacoesChecklist(guardado, dataProva) {
  if (!guardado || !dataProva || guardado.data !== dataProva) return new Set();
  return new Set((guardado.marcados || []).filter((id) => CHECKLIST_PROVA.some((c) => c.id === id)));
}

// Dia do simulado: entre os dias de estudo que sobram na semana, o que tem MAIS tempo livre
// (capacidade do dia menos o que já está agendado). Empate: o mais cedo. Só dias que caibam o
// simulado inteiro e que fiquem até D−SIMULADO_ULTIMO_DIA (D−8: fora da semana da prova).
// `livrePorDia`: Map dia → minutos livres. Devolve o dia ou null.
export function escolherDiaSimulado(dias, livrePorDia, minutos, dataProva, addDays) {
  const limite = dataProva ? addDays(dataProva, -SIMULADO_ULTIMO_DIA) : null;
  let melhor = null;
  for (const d of dias) {
    if (limite && d > limite) continue;
    const livre = livrePorDia.get(d) || 0;
    if (livre < minutos) continue;
    if (!melhor || livre > livrePorDia.get(melhor)) melhor = d;
  }
  return melhor;
}

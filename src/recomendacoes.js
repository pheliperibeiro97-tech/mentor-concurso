// RECOMENDAÇÕES DO MENTOR com histórico e eficácia (Onda 5, 29/11/2026).
//
// O plano do Mentor propunha tarefas e as não marcadas sumiam sem registro: não havia como
// saber se seguir o Mentor ajudava. Agora cada tarefa proposta vira uma RECOMENDAÇÃO com:
//   - contexto: o acerto e o número de questões do tópico NAQUELE momento;
//   - justificativa: o porquê que a IA deu (ou o começo da análise);
//   - decisão: seguida (aplicada) ou recusada;
//   - resultado observado: o acerto no tópico DEPOIS, comparado com tópicos de dificuldade
//     parecida no mesmo período.
// A eficácia é dita como INDÍCIO, nunca como prova: informa a amostra e não conclui nada com
// menos de 10 questões depois da recomendação.
//
// Módulo puro: quem chama passa as tentativas e grava o resultado.

export const MIN_QUESTOES_DEPOIS = 10;
const LIMIAR_PP = 10; // pontos percentuais para falar em "indício"

const acertoDe = (ts) => (ts.length ? Math.round((ts.filter((t) => t.acertou).length / ts.length) * 100) : null);

export function novaRecomendacao({ titulo, topicoId, topicoNome, justificativa, contexto, decisao }, agora = new Date()) {
  return {
    id: "rec_" + agora.getTime().toString(36) + Math.random().toString(36).slice(2, 6),
    em: agora.toISOString(),
    titulo: String(titulo || "").slice(0, 200),
    topicoId: topicoId || null,
    topicoNome: topicoNome || null,
    justificativa: String(justificativa || "").slice(0, 300) || null,
    contexto: contexto || null, // { acerto, questoes } do tópico no momento
    decisao: decisao === "seguida" ? "seguida" : "recusada",
  };
}

// Estatística de um tópico antes/depois de uma data.
function antesDepois(tentativas, topicoId, desde) {
  const doTop = tentativas.filter((t) => t.topicoId === topicoId && t.data);
  const antes = doTop.filter((t) => t.data < desde);
  const depois = doTop.filter((t) => t.data >= desde);
  return { antes: { acerto: acertoDe(antes), n: antes.length }, depois: { acerto: acertoDe(depois), n: depois.length } };
}

// Eficácia de UMA recomendação. `excluir`: tópicos que também foram recomendados (não servem de
// comparação). Devolve { estado, texto, numeros }.
export function eficacia(rec, tentativas, { excluir = new Set() } = {}) {
  if (!rec.topicoId) return { estado: "sem-topico", texto: "Sem tópico ligado: não dá para medir pelas questões." };
  const alvo = antesDepois(tentativas || [], rec.topicoId, rec.em);
  if (alvo.depois.n < MIN_QUESTOES_DEPOIS) {
    return { estado: "amostra-pequena", texto: `${alvo.depois.n} ${alvo.depois.n === 1 ? "questão" : "questões"} neste tópico depois da recomendação. Com menos de ${MIN_QUESTOES_DEPOIS}, ainda não dá para dizer nada.`, numeros: alvo };
  }
  // Comparação: tópicos com acerto ANTES parecido (±10 pp, 5+ questões), fora os recomendados.
  const base = alvo.antes.acerto;
  const porTopico = new Map();
  for (const t of tentativas || []) {
    if (!t.topicoId || t.topicoId === rec.topicoId || excluir.has(t.topicoId) || !t.data) continue;
    if (!porTopico.has(t.topicoId)) porTopico.set(t.topicoId, []);
    porTopico.get(t.topicoId).push(t);
  }
  let antesC = [], depoisC = [], nTopicos = 0;
  for (const [, ts] of porTopico) {
    const a = ts.filter((t) => t.data < rec.em), d = ts.filter((t) => t.data >= rec.em);
    if (a.length < 5 || !d.length) continue;
    if (base !== null && Math.abs(acertoDe(a) - base) > LIMIAR_PP) continue;
    antesC = antesC.concat(a); depoisC = depoisC.concat(d); nTopicos++;
  }
  const comp = nTopicos ? { topicos: nTopicos, antes: acertoDe(antesC), depois: acertoDe(depoisC), n: depoisC.length } : null;
  const ganho = base === null ? null : alvo.depois.acerto - base;
  const ganhoComp = comp && comp.antes !== null && comp.depois !== null ? comp.depois - comp.antes : null;
  const liquido = ganho === null ? null : ganho - (ganhoComp || 0);
  const estado = liquido === null ? "sem-base" : liquido > LIMIAR_PP ? "indicio-melhora" : liquido < -LIMIAR_PP ? "indicio-piora" : "sem-diferenca";
  const partes = [
    base === null ? `Antes não havia questões neste tópico; depois: ${alvo.depois.acerto}% em ${alvo.depois.n}.` : `Neste tópico: ${base}% em ${alvo.antes.n} questões antes, ${alvo.depois.acerto}% em ${alvo.depois.n} depois.`,
    comp ? `Tópicos de dificuldade parecida, no mesmo período: ${comp.antes}% → ${comp.depois}% (${comp.topicos} ${comp.topicos === 1 ? "tópico" : "tópicos"}, ${comp.n} questões).` : "Não há tópicos de dificuldade parecida para comparar.",
    estado === "indicio-melhora" ? "Indício de que ajudou (não é prova: outras coisas mudaram no período)."
      : estado === "indicio-piora" ? "Indício de piora (não é prova: pode ser a dificuldade das questões que caíram)."
      : estado === "sem-diferenca" ? "Sem diferença clara em relação aos tópicos parecidos."
      : "Sem base anterior: não dá para comparar.",
  ];
  return { estado, texto: partes.join(" "), numeros: { ...alvo, comparacao: comp, liquido } };
}

// Frente 73, E11 (M10): PROJEÇÃO ATÉ A PROVA. Puro e local: sem IA, sem store.
//
// Dado novo (decisão do usuário, 22/12/2026): `topico.concluidoEm` (ISO), gravado por `definirConcluido`
// em todo caminho que conclui um tópico (o ✓, o registro de sessão, a aula concluída, o chat). Reabrir
// grava `null` (explícito: na mesclagem campo a campo, «reaberto» é uma mudança clara). Os tópicos
// concluídos antes da E11 não têm data: não entram no ritmo, e até haver MIN_HISTORICO_DIAS de histórico a
// projeção só diz quantos tópicos por semana faltam para chegar a 100% até a prova.
//
// Uma conta só: o anel do Edital e o painel da disciplina chamam a mesma função (o Planejamento e a Reta
// final não têm projeção de edital; a da Lei Seca é de leitura de artigos, outra medida).

export const JANELA_RITMO_DIAS = 28; // o ritmo é o das últimas quatro semanas
export const MIN_HISTORICO_DIAS = 14; // com menos de duas semanas de datas, não há ritmo confiável
const DIA = 86400000;

// Conclui ou reabre. Não mexe na data de quem já estava no estado pedido. Devolve se mudou.
export function definirConcluido(t, valor, agora = new Date().toISOString()) {
  const v = !!valor;
  if (!t || !!t.concluido === v) return false;
  t.concluido = v;
  t.concluidoEm = v ? agora : null;
  return true;
}

const meioDia = (iso) => Date.parse(String(iso).slice(0, 10) + "T12:00:00");
const isoDia = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

// `topicos`: os que contam para a cobertura (sem os «Não cai»: quem chama filtra pela mesma regra do anel).
// `hoje` e `dataProva`: «AAAA-MM-DD». Devolve os números; o texto vem de `textoProjecao`.
export function projecaoEdital({ topicos = [], hoje, dataProva = null } = {}) {
  const total = topicos.length;
  const feitos = topicos.filter((t) => t.concluido).length;
  const faltam = total - feitos;
  const hojeMs = meioDia(hoje);
  const datas = topicos.filter((t) => t.concluido && t.concluidoEm).map((t) => Date.parse(t.concluidoEm)).filter((x) => Number.isFinite(x) && x <= hojeMs + DIA);
  const primeiro = datas.length ? Math.min(...datas) : null;
  const historicoDias = primeiro == null ? 0 : (hojeMs - primeiro) / DIA;
  let ritmoSemana = null;
  if (historicoDias >= MIN_HISTORICO_DIAS) {
    const janela = Math.min(JANELA_RITMO_DIAS, historicoDias);
    ritmoSemana = datas.filter((d) => hojeMs - d <= janela * DIA).length / (janela / 7);
  }
  const diasProva = dataProva ? Math.round((meioDia(dataProva) - hojeMs) / DIA) : null;
  const semanas = diasProva != null && diasProva > 0 ? diasProva / 7 : null;
  const necessarioSemana = semanas && faltam > 0 ? Math.ceil(faltam / semanas) : null;
  const pctProjetado = ritmoSemana != null && semanas && total ? Math.min(100, Math.round(((feitos + ritmoSemana * semanas) / total) * 100)) : null;
  const fimNoRitmo = ritmoSemana && faltam > 0 ? isoDia(hojeMs + Math.ceil((faltam / ritmoSemana) * 7) * DIA) : null;
  return { total, feitos, faltam, ritmoSemana, historicoDias: Math.floor(historicoDias), dataProva: dataProva || null, diasProva, necessarioSemana, pctProjetado, fimNoRitmo };
}

const fmt = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
const porSemana = (n) => (n < 1 ? "menos de 1 tópico por semana" : `${Math.round(n)} ${Math.round(n) === 1 ? "tópico" : "tópicos"} por semana`);
// «é 1 tópico» / «são 9 tópicos» / «é menos de 1 tópico».
const ePorSemana = (n) => `${n < 1.5 ? "é" : "são"} ${porSemana(n)}`;

// A frase da projeção (balão do anel e do painel). Vazia quando não há o que projetar: tudo concluído,
// prova já passou, ou sem data da prova e sem ritmo.
export function textoProjecao(p) {
  if (!p || !p.total || p.faltam <= 0) return "";
  if (p.diasProva != null && p.diasProva <= 0) return "";
  const prova = p.dataProva && p.diasProva > 0;
  if (p.ritmoSemana != null && p.ritmoSemana > 0) {
    const ritmo = `No ritmo atual (${porSemana(p.ritmoSemana)})`;
    if (!prova) return `${ritmo}, você conclui o edital em ${fmt(p.fimNoRitmo)}.`;
    if (p.fimNoRitmo && p.fimNoRitmo <= p.dataProva) return `${ritmo}, você conclui o edital em ${fmt(p.fimNoRitmo)}, antes da prova.`;
    return `${ritmo}, você conclui ${p.pctProjetado}% do edital até a prova (${fmt(p.dataProva)}). Para 100%, ${ePorSemana(p.necessarioSemana)}.`;
  }
  if (!prova) return "";
  if (p.ritmoSemana === 0) return `Nenhum tópico concluído nas últimas semanas. Para concluir o edital até a prova (${fmt(p.dataProva)}), ${ePorSemana(p.necessarioSemana)}.`;
  return `Para concluir o edital até a prova (${fmt(p.dataProva)}), ${ePorSemana(p.necessarioSemana)}.`;
}

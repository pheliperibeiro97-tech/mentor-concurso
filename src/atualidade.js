// ATUALIDADE DOS ENTENDIMENTOS (Onda 7, 29/11/2026).
//
// O app mostrava "● vigente" para toda jurisprudência não marcada como superada, mesmo de anos
// atrás. Regra do plano: cada entendimento tem a data da última VERIFICAÇÃO; acima de 12 meses
// sem verificar, ele aparece como "não confirmado", e o app NUNCA apresenta tese antiga como
// vigente sem esse aviso. "Confirmei hoje que vale" renova a data.
// A base, quando nunca foi verificado à mão, é a data mais recente que o item traz (divulgação,
// julgamento ou cadastro). Módulo puro.

const MESES_LIMITE = 12;

// "12/03/2024", "2024-03-12", "2024-03-12T…" → Date (meio-dia, sem fuso). Inválido: null.
export function lerData(txt) {
  const t = String(txt || "").trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12));
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return new Date(Date.UTC(+m[3], +m[2] - 1, +m[1], 12));
  return null;
}
const fmt = (d) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`; // dia local, não UTC

// Situação de um entendimento (item de jurisprudência). Devolve:
// { estado: "superado" | "nao-confirmado" | "vigente", base: Date|null, verificado: boolean, texto }
export function situacaoEntendimento(i, agora = new Date()) {
  if (i.status === "superado" || i.revogado) return { estado: "superado", base: null, verificado: false, texto: "superado" };
  const verificado = !!i.verificadoEm;
  const datas = (verificado ? [i.verificadoEm] : [i.dataDivulgacao, i.dataJulgamento, i.criadoEm]).map(lerData).filter(Boolean);
  const base = datas.length ? new Date(Math.max(...datas.map((d) => d.getTime()))) : null;
  if (!base) return { estado: "nao-confirmado", base: null, verificado, texto: "não confirmado: sem data de verificação" };
  const limite = new Date(agora);
  limite.setUTCMonth(limite.getUTCMonth() - MESES_LIMITE);
  if (base < limite) return { estado: "nao-confirmado", base, verificado, texto: `não confirmado: ${verificado ? "última verificação" : "informação de"} ${fmt(base)}, há mais de ${MESES_LIMITE} meses` };
  return { estado: "vigente", base, verificado, texto: verificado ? `verificado em ${fmt(base)}` : `informação de ${fmt(base)}` };
}

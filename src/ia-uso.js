// MEDIDOR e TETO de uso da IA em nuvem (Onda 2 da reconstrução, 29/11/2026).
//
// Por que existe: com o Gemini pago, cada chamada custa. O alerta de orçamento do Google só
// AVISA depois; não impede. Aqui o app conta o que gasta (tokens reais que a API devolve em
// `usageMetadata`) e, se o usuário definir um teto, RECUSA a chamada seguinte ao atingi-lo.
//
// O custo é ESTIMATIVA: a fatura é do Google. Preços conferidos LITERALMENTE na página oficial
// (aistudio.google.com/docs/pricing, relida em 29/11/2026): gemini-3.5-flash-lite US$ 0,30 de
// entrada e 2,50 de saída por milhão; gemini-3.6-flash US$ 0,75/3,75 até 31/12/2026 e
// 1,50/7,50 a partir de 01/01/2027 — usamos o de 2027 (o maior). Os demais são deliberadamente
// ALTOS: errar para mais trava antes; errar para menos deixaria passar do teto.
//
// O uso é contado POR APARELHO (localStorage): cada aparelho vê e limita o próprio gasto. A
// chave é a mesma, então a soma real pode ser maior — o painel diz isso.

export const PRECOS_USD_POR_MILHAO = {
  "flash-lite": { entrada: 0.3, saida: 2.5, conferido: true },
  flash: { entrada: 1.5, saida: 7.5, conferido: true },
  pro: { entrada: 4.0, saida: 20.0, conferido: false },
  embedding: { entrada: 0.15, saida: 0, conferido: false },
  outro: { entrada: 4.0, saida: 20.0, conferido: false },
};

export function familiaDoModelo(modelo) {
  const m = String(modelo || "").toLowerCase();
  if (m.includes("embedding")) return "embedding";
  if (m.includes("flash-lite")) return "flash-lite";
  if (m.includes("flash")) return "flash";
  if (m.includes("pro")) return "pro";
  return "outro";
}
export function custoUSD(modelo, entrada, saida) {
  const p = PRECOS_USD_POR_MILHAO[familiaDoModelo(modelo)];
  return ((entrada || 0) * p.entrada + (saida || 0) * p.saida) / 1e6;
}
// Sem `usageMetadata` (embedding): ~4 caracteres por token em português.
export const estimarTokens = (texto) => Math.ceil(String(texto || "").length / 4);

const CHAVE = "mentor-ia-uso";
const diaLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const vazio = (k) => ({ k, chamadas: 0, entrada: 0, saida: 0, usd: 0 });

export function criarMedidor({ armazem, agora = () => new Date() } = {}) {
  // O armazenamento é resolvido a CADA uso, não na carga do módulo: quem carrega o módulo antes
  // de o localStorage existir (testes, ambientes sem DOM) não fica com um medidor sem memória.
  const arm = () => (armazem !== undefined ? armazem : typeof localStorage !== "undefined" ? localStorage : null);
  const ler = () => {
    try { const a = arm(); return JSON.parse((a && a.getItem(CHAVE)) || "{}") || {}; } catch (_) { return {}; }
  };
  const gravar = (o) => { try { const a = arm(); a && a.setItem(CHAVE, JSON.stringify(o)); } catch (_) {} };
  // Devolve o registro com o dia e o mês CORRENTES (zera o que virou).
  const atual = () => {
    const d = agora();
    const dia = diaLocal(d), mes = dia.slice(0, 7);
    const o = ler();
    if (!o.dia || o.dia.k !== dia) o.dia = vazio(dia);
    if (!o.mes || o.mes.k !== mes) o.mes = vazio(mes);
    o.porTipo = o.porTipo && o.porTipo.k === mes ? o.porTipo : { k: mes };
    return o;
  };
  return {
    registrar({ modelo, entrada = 0, saida = 0, tipo = "geracao" }) {
      const o = atual();
      const usd = custoUSD(modelo, entrada, saida);
      for (const r of [o.dia, o.mes]) { r.chamadas++; r.entrada += entrada; r.saida += saida; r.usd += usd; }
      o.porTipo[tipo] = (o.porTipo[tipo] || 0) + usd;
      gravar(o);
      return usd;
    },
    resumo() {
      const o = atual();
      return { dia: o.dia, mes: o.mes, porTipo: o.porTipo };
    },
    // teto: { diaUSD, mesUSD } (0/vazio = sem teto); liberadoAte: "AAAA-MM-DD" (o usuário
    // liberou o resto daquele dia). Devolve { ok, motivo, fracao } — fracao = o maior uso/teto.
    verificar({ diaUSD = 0, mesUSD = 0 } = {}, liberadoAte = "") {
      const o = atual();
      const fr = [diaUSD > 0 ? o.dia.usd / diaUSD : 0, mesUSD > 0 ? o.mes.usd / mesUSD : 0];
      const fracao = Math.max(...fr);
      if (liberadoAte && liberadoAte >= o.dia.k) return { ok: true, fracao, liberado: true };
      if (diaUSD > 0 && o.dia.usd >= diaUSD) return { ok: false, motivo: "dia", fracao };
      if (mesUSD > 0 && o.mes.usd >= mesUSD) return { ok: false, motivo: "mes", fracao };
      return { ok: true, fracao };
    },
    hoje: () => diaLocal(agora()),
  };
}

export const medidor = criarMedidor();

// Teto em vigor. PADRÃO de US$ 5/mês (decisão do usuário em 29/11/2026), com o aviso aos 80%
// (US$ 4). Só vale o padrão enquanto o usuário nunca mexeu no campo: 0 salvo = "sem teto".
export const TETO_MES_PADRAO_USD = 5;
export function tetoDaConfig(cfg = {}) {
  const definido = (v) => v !== undefined && v !== null && v !== "";
  return {
    diaUSD: Number(cfg.iaTetoDiaUSD) || 0,
    mesUSD: definido(cfg.iaTetoMesUSD) ? Number(cfg.iaTetoMesUSD) || 0 : TETO_MES_PADRAO_USD,
  };
}

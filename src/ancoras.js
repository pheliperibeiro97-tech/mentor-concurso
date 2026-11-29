// ÂNCORAS DE ANOTAÇÃO sobre o texto extraído do material (Onda 6, 29/11/2026).
//
// O grifo em material saiu em 08/2026 porque ancorava por POSIÇÃO no texto inteiro do material
// (`doc.texto`, que é recalculado): reextrair uma página deslocava tudo, e o grifo caía em outro
// trecho sem aviso. Aqui a âncora é a PÁGINA + a CITAÇÃO exata + um pouco de contexto antes e
// depois + a posição como dica. Se a página mudar (Visão, nova versão do arquivo), o trecho é
// reencontrado pela citação e pelo contexto; se não for achado com segurança, a anotação fica
// "a revalidar" — nunca é presa em silêncio a outro trecho.
//
// Módulo puro.

const CONTEXTO = 32;

export function criarAncora(textoPagina, inicio, fim) {
  const t = String(textoPagina || "");
  const a = Math.max(0, Math.min(inicio, fim)), b = Math.min(t.length, Math.max(inicio, fim));
  const citacao = t.slice(a, b);
  if (!citacao.trim()) return null;
  return { citacao: citacao.slice(0, 1000), prefixo: t.slice(Math.max(0, a - CONTEXTO), a), sufixo: t.slice(b, b + CONTEXTO), inicio: a };
}

// Pontua o quanto o contexto em volta de `pos` bate com o da âncora (0 a 2).
function pontuar(t, pos, anc) {
  let p = 0;
  if (anc.prefixo && t.slice(Math.max(0, pos - anc.prefixo.length), pos) === anc.prefixo) p++;
  const fim = pos + anc.citacao.length;
  if (anc.sufixo && t.slice(fim, fim + anc.sufixo.length) === anc.sufixo) p++;
  if (!anc.prefixo) p += 0.5;
  if (!anc.sufixo) p += 0.5;
  return p;
}

// Onde a âncora está hoje na página. Devolve { inicio, fim, estado: "ok" | "movida" } ou
// { estado: "revalidar" }.
export function localizar(textoPagina, anc) {
  const t = String(textoPagina || "");
  if (!anc || !anc.citacao) return { estado: "revalidar" };
  // 1. No mesmo lugar, igual: ok.
  if (t.slice(anc.inicio, anc.inicio + anc.citacao.length) === anc.citacao) {
    return { inicio: anc.inicio, fim: anc.inicio + anc.citacao.length, estado: "ok" };
  }
  // 2. Em outro lugar: todas as ocorrências da citação, escolhendo pelo contexto.
  const ocorr = [];
  for (let i = t.indexOf(anc.citacao); i !== -1; i = t.indexOf(anc.citacao, i + 1)) ocorr.push(i);
  if (!ocorr.length) return { estado: "revalidar" };
  const pont = ocorr.map((pos) => ({ pos, p: pontuar(t, pos, anc) })).sort((x, y) => y.p - x.p || Math.abs(x.pos - anc.inicio) - Math.abs(y.pos - anc.inicio));
  // Uma ocorrência só, ou a melhor com contexto que bate e sem empate: segura.
  const seguro = ocorr.length === 1 || (pont[0].p >= 1 && pont[0].p > pont[1].p);
  if (!seguro) return { estado: "revalidar" };
  return { inicio: pont[0].pos, fim: pont[0].pos + anc.citacao.length, estado: "movida" };
}

// Recalcula todas as âncoras de uma página. Devolve [{ id, inicio, fim, estado }] (as que
// mudaram de lugar trazem o novo início, para quem chama gravar).
export function reancorar(textoPagina, anotacoes) {
  return (anotacoes || []).map((a) => ({ id: a.id, ...localizar(textoPagina, a) }));
}

// Trechos para pintar a página: divide o texto em pedaços com as anotações localizadas,
// sem sobreposição (a mais antiga vence; a outra é desenhada só no que sobra).
export function segmentos(textoPagina, localizadas) {
  const t = String(textoPagina || "");
  const marcas = (localizadas || []).filter((l) => l.estado !== "revalidar" && l.fim > l.inicio).sort((a, b) => a.inicio - b.inicio);
  const out = [];
  let pos = 0;
  for (const m of marcas) {
    const ini = Math.max(m.inicio, pos);
    if (ini >= m.fim) continue;
    if (ini > pos) out.push({ texto: t.slice(pos, ini) });
    out.push({ texto: t.slice(ini, m.fim), id: m.id });
    pos = m.fim;
  }
  if (pos < t.length) out.push({ texto: t.slice(pos) });
  return out;
}

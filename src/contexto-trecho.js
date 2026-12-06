// CONTEXTO DE UM TRECHO para «Perguntar à IA» no leitor (v0.26f).
//
// Antes a IA recebia só o trecho selecionado («A prescrição extingue a pretensão (»), o título e
// a página: um pedaço de frase, a alternativa de uma questão sem o enunciado, um inciso sem o
// caput. Agora vai junto a página onde ele está, com o trecho marcado entre ⟦ ⟧, e o pé da página
// anterior e o começo da seguinte (a questão que começa numa página e termina na outra).
//
// Puro (sem DOM nem store): testado em dev/teste-contexto-trecho.mjs.

export const MARCA_INI = "⟦";
export const MARCA_FIM = "⟧";

const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Onde o trecho está no texto da página: pelos offsets (grifo ancorado no texto) ou, sem eles
// (grifo «só no PDF», seleção sobre o PDF), procurando as palavras com espaços flexíveis.
export function localizarTrecho(texto, trecho, inicio, fim) {
  const t = String(texto || "");
  if (Number.isInteger(inicio) && Number.isInteger(fim) && fim > inicio && fim <= t.length) return [inicio, fim];
  const palavras = String(trecho || "").trim().split(/\s+/).filter(Boolean);
  if (!palavras.length) return null;
  try {
    const m = new RegExp(palavras.map(escRe).join("\\s+")).exec(t);
    if (m) return [m.index, m.index + m[0].length];
  } catch (_) { /* trecho enorme: fica sem posição */ }
  return null;
}

// Recorta a página em volta do trecho (até `max` caracteres), cortando em fim de palavra.
function janela(texto, a, b, max) {
  if (texto.length <= max) return { ini: 0, fim: texto.length };
  const sobra = Math.max(0, max - (b - a));
  let ini = Math.max(0, a - Math.floor(sobra / 2));
  let fim = Math.min(texto.length, ini + Math.max(max, b - a));
  ini = Math.max(0, fim - Math.max(max, b - a));
  if (ini > 0) { const k = texto.indexOf(" ", ini); if (k > 0 && k < a) ini = k + 1; }
  if (fim < texto.length) { const k = texto.lastIndexOf(" ", fim); if (k > b) fim = k; }
  return { ini, fim };
}

// paginas: [{ n, texto }]; idx: a página atual. Devolve as «fontes» no formato do responderChat
// ({ origem, trecho }) e se o trecho foi achado na página.
export function contextoDoTrecho({ paginas, idx, trecho, inicio, fim, titulo = "", max = 3500, vizinha = 600 }) {
  const p = paginas[idx];
  if (!p) return { fontes: [], achado: false };
  const texto = String(p.texto || "");
  const pos = localizarTrecho(texto, trecho, inicio, fim);
  let corpo;
  if (pos) {
    const [a, b] = pos;
    const w = janela(texto, a, b, max);
    corpo = (w.ini > 0 ? "…" : "") + texto.slice(w.ini, a) + MARCA_INI + texto.slice(a, b) + MARCA_FIM + texto.slice(b, w.fim) + (w.fim < texto.length ? "…" : "");
  } else {
    corpo = texto.length > max ? texto.slice(0, max) + "…" : texto;
  }
  const fontes = [];
  const ant = paginas[idx - 1], seg = paginas[idx + 1];
  if (ant && ant.texto && vizinha > 0) fontes.push({ origem: `${titulo}, fim da pág. ${ant.n}`, trecho: "…" + String(ant.texto).slice(-vizinha) });
  fontes.push({ origem: `${titulo}, pág. ${p.n}${pos ? " (o trecho perguntado está entre ⟦ ⟧)" : ""}`, trecho: corpo });
  if (seg && seg.texto && vizinha > 0) fontes.push({ origem: `${titulo}, começo da pág. ${seg.n}`, trecho: String(seg.texto).slice(0, vizinha) + "…" });
  return { fontes, achado: !!pos };
}

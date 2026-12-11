// RELEVÂNCIA PELO FOCO: termos de um foco ou tópico e a pontuação de um trecho por eles. Puro.
// Usado por fontes-multi (várias fontes), partes-material (partes do material) e chat-acoes.
const VAZIAS = new Set("a o e é de da do das dos em no na nos nas um uma uns umas por para com sem que se ao aos à às ou como mais menos sobre entre seu sua seus suas pelo pela pelos pelas art lei".split(" "));
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
export function termosDoFoco(foco) {
  return [...new Set(norm(foco).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !VAZIAS.has(w)))];
}
// Pontuação de um trecho: ocorrências de cada termo (raiz de 5 letras, para pegar plurais e
// flexões: «prescricao» casa «prescricional»), com bônus quando vários termos aparecem juntos.
export function pontuar(texto, termos) {
  if (!termos.length) return 0;
  const t = norm(texto);
  let soma = 0, distintos = 0;
  for (const w of termos) {
    const raiz = w.length > 6 ? w.slice(0, Math.max(5, w.length - 3)) : w;
    const n = t.split(raiz).length - 1;
    if (n) { distintos++; soma += Math.min(n, 8); }
  }
  return soma * (1 + distintos / termos.length);
}


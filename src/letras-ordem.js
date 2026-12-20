// Letras citadas num texto (justificativa) trazidas para a ordem em que as alternativas são EXIBIDAS.
// O simulado embaralha as alternativas por prova (`ordem[pos] = índice original`); uma justificativa que diz
// «a alternativa B» fala da B original, que na tela pode ser a D. Troca só as formas inequívocas:
// «alternativa(s) B», «letra(s) B», «opção B» (com ou sem parênteses) e «B)» no começo de frase ou após
// vírgula/ponto e vírgula. Nos plurais («alternativas A e C») troca a lista inteira.
// Módulo puro (sem imports): roda no Node para os testes.
const LETRAS = "ABCDEF";

export function letrasNaOrdem(texto, ordem) {
  const t = String(texto || "");
  if (!Array.isArray(ordem) || !ordem.length || ordem.every((o, i) => o === i)) return t;
  const nova = (L) => {
    const pos = ordem.indexOf(LETRAS.indexOf(L));
    return pos < 0 ? L : LETRAS[pos];
  };
  // Só letras MAIÚSCULAS: «a», «e» e «ou» são palavras (ex.: «alternativas A e C»).
  const LISTA = "\\(?[A-F]\\)?(?:\\s*(?:,|e|ou)\\s*\\(?[A-F]\\)?)*";
  const re = new RegExp(`\\b([Aa]lternativas?|[Ll]etras?|[Oo]p[çc](?:ão|ões)|[Aa]ssertivas?)(\\s+)(${LISTA})(?![A-Za-zÀ-ÿ])`, "g");
  let out = t.replace(re, (_m, palavra, esp, lista) => palavra + esp + lista.replace(/(?<![A-Za-zÀ-ÿ])[A-F](?![A-Za-zÀ-ÿ])/g, nova));
  out = out.replace(/(^|[.;,:]\s+|\n\s*)([A-F])\)/g, (_m, antes, L) => antes + nova(L) + ")");
  return out;
}

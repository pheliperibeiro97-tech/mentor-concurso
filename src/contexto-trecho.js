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

// QUESTÃO DO TRECHO (v0.26g). Num caderno de questões, a página tem várias questões; mandar a
// página inteira fazia a IA citar a questão vizinha ao explicar o trecho. Quando a página tem
// marcas de início de questão («Ano: 2018 Banca: …» do Qconcursos, «Questão 12»), o contexto
// fica só no bloco da questão onde o trecho está. Sem marcas (apostila, lei), vale a página.
const INICIO_QUESTAO = /^[ \t]*(?:Ano:\s*\d{4}\b[^\n]*\bBanca:|Quest[ãa]o\s+\d+\b|QUEST[ÃA]O\s+\d+\b)/gm;
export function blocoDaQuestao(texto, a, b) {
  const t = String(texto || "");
  const marcas = [];
  for (const m of t.matchAll(INICIO_QUESTAO)) marcas.push(m.index + (m[0].length - m[0].trimStart().length));
  if (!marcas.length) return null;
  if (marcas.some((x) => x > a && x < b)) return null; // seleção atravessa duas questões
  const antes = marcas.filter((x) => x <= a);
  const depois = marcas.filter((x) => x >= b);
  const ini = antes.length ? antes[antes.length - 1] : 0;
  const fim = depois.length ? depois[0] : t.length;
  if (ini === 0 && fim === t.length) return null; // o bloco é a página inteira: nada a delimitar
  return { ini, fim, primeiro: !antes.length, ultimo: !depois.length };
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
// ({ origem, trecho, rotulo }), se o trecho foi achado na página («achado»: sem ele, a página vai
// sem marcas e o pedido não pode falar delas) e se o contexto foi delimitado à questão.
export function contextoDoTrecho({ paginas, idx, trecho, inicio, fim, titulo = "", max = 3500, vizinha = 600 }) {
  const p = paginas[idx];
  if (!p) return { fontes: [], achado: false };
  const texto = String(p.texto || "");
  const pos = localizarTrecho(texto, trecho, inicio, fim);
  let corpo, bloco = null;
  if (pos) {
    const [a, b] = pos;
    bloco = blocoDaQuestao(texto, a, b);
    const base = bloco ? texto.slice(bloco.ini, bloco.fim).replace(/\s+$/, "") : texto;
    const a2 = a - (bloco ? bloco.ini : 0), b2 = b - (bloco ? bloco.ini : 0);
    const w = janela(base, a2, b2, max);
    corpo = (w.ini > 0 ? "…" : "") + base.slice(w.ini, a2) + MARCA_INI + base.slice(a2, b2) + MARCA_FIM + base.slice(b2, w.fim) + (w.fim < base.length ? "…" : "");
  } else {
    corpo = texto.length > max ? texto.slice(0, max) + "…" : texto;
  }
  // Vizinhas: com a questão delimitada, só quando ela continua da página anterior (bloco no
  // começo) ou na seguinte (bloco no fim); achado sem delimitar, as duas. Trecho NÃO localizado:
  // nenhuma — sem saber onde ele está, nada indica que as vizinhas sejam da mesma questão, e a
  // IA as usava como se fossem (v0.26h).
  const comAnt = !!pos && (!bloco || bloco.primeiro), comSeg = !!pos && (!bloco || bloco.ultimo);
  const fontes = [];
  const ant = paginas[idx - 1], seg = paginas[idx + 1];
  if (comAnt && ant && ant.texto && vizinha > 0) fontes.push({ origem: `${titulo}, fim da pág. ${ant.n}`, rotulo: `fim da pág. ${ant.n}`, trecho: "…" + String(ant.texto).slice(-vizinha) });
  fontes.push({
    origem: `${titulo}, pág. ${p.n}${bloco ? ", só a questão do trecho" : ""}${pos ? " (o trecho perguntado está entre ⟦ ⟧)" : " (o trecho não foi localizado neste texto)"}`,
    rotulo: bloco ? `a questão do trecho (pág. ${p.n})` : pos ? `a pág. ${p.n}` : `a pág. ${p.n}, como contexto geral`,
    trecho: corpo,
  });
  if (comSeg && seg && seg.texto && vizinha > 0) fontes.push({ origem: `${titulo}, começo da pág. ${seg.n}`, rotulo: `começo da pág. ${seg.n}`, trecho: String(seg.texto).slice(0, vizinha) + "…" });
  return { fontes, achado: !!pos, delimitado: !!bloco };
}

// A instrução que acompanha o contexto no pedido à IA. Só fala das marcas ⟦ ⟧ quando elas
// existem: um grifo «só no PDF» (tabela, figura) não é achado no texto extraído, e a página vai
// sem marca — dizer à IA que o trecho está «entre ⟦ ⟧» a faria procurar o que não está lá.
export function instrucaoDeContexto({ achado, delimitado, tema = "" } = {}) {
  const onde = delimitado ? "na questão do material reproduzida abaixo" : "na página do material reproduzida nos trechos abaixo";
  const usar = delimitado
    ? "Use a questão para entender a que o trecho se refere (o enunciado, as afirmativas, as alternativas)."
    : "Use a página (e as bordas das vizinhas) para entender a que ele se refere: a questão, o enunciado, o artigo ou a frase de que faz parte.";
  const base = achado
    ? ` O trecho foi selecionado ${onde}, onde aparece entre ${MARCA_INI} ${MARCA_FIM}. ${usar}`
    : " O trecho foi selecionado sobre o PDF e NÃO foi localizado no texto extraído da página (pode estar numa tabela, figura ou parte que a extração leu diferente). A página vai abaixo apenas como contexto geral, sem marcação do trecho; não suponha onde ele está nela.";
  return `${base} Responda sobre o trecho; o resto é contexto.${tema ? ` Tema: ${tema}.` : ""}`;
}

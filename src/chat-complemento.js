// Frente 62: «Complemento da IA» no chat. A resposta tem duas camadas: a principal (o que os trechos do
// material sustentam, com [n]) e os complementos, escritos pela IA além dos trechos. O modelo marca cada
// complemento com uma linha que começa com [complemento] (como o [esclarecimento] já existente); o texto é
// GRAVADO com o marcador, então a separação sobrevive ao recarregar e à sincronização. Aqui: o desenho
// (o marcador vira o bloco «Complemento da IA · confira», o mesmo dos resumos), o marcador incompleto no
// fim de um pedaço do stream e a decisão do rodapé de origem. Puro: testável no Node.
import { md } from "./md.js";

export const MARCA_COMPLEMENTO_CHAT = "[complemento]";
const RE_MARCA = /^\s*\[complemento\]\s*/i;

// Linhas → blocos. Uma linha que COMEÇA com o marcador abre um complemento, que segue até a próxima
// linha em branco; o resto é camada principal. Marcador no meio de uma linha não conta.
export function blocosDaResposta(texto) {
  const blocos = [];
  let atual = null;
  for (const ln of String(texto || "").split("\n")) {
    if (RE_MARCA.test(ln)) { atual = { complemento: true, linhas: [ln.replace(RE_MARCA, "")] }; blocos.push(atual); continue; }
    if (!ln.trim()) { if (atual && atual.complemento) atual = null; else if (atual) atual.linhas.push(ln); continue; }
    if (!atual) { atual = { complemento: false, linhas: [] }; blocos.push(atual); }
    atual.linhas.push(ln);
  }
  return blocos.map((b) => ({ complemento: b.complemento, texto: b.linhas.join("\n").trim() })).filter((b) => b.texto);
}

// HTML do balão: a camada principal como antes (<p> com md()), cada complemento num blockquote.rt-complemento.
// Sem complemento, o resultado é igual ao de antes: <p>${md(texto)}</p>.
export function mdChat(texto) {
  return blocosDaResposta(texto)
    .map((b) => (b.complemento ? `<blockquote class="rt-complemento"><p>${md(b.texto)}</p></blockquote>` : `<p>${md(b.texto)}</p>`))
    .join("");
}

// Stream: a última linha pode ser o começo do marcador ainda incompleto («[comple»); some até completar.
export function semMarcaIncompleta(texto) {
  const s = String(texto || "");
  const i = s.lastIndexOf("\n");
  const cauda = (i < 0 ? s : s.slice(i + 1)).trimStart().toLowerCase();
  if (cauda && cauda.startsWith("[") && cauda.length < MARCA_COMPLEMENTO_CHAT.length && MARCA_COMPLEMENTO_CHAT.startsWith(cauda)) return i < 0 ? "" : s.slice(0, i);
  return s;
}

// Rodapé: com complemento e sem nenhuma citação [n] válida na camada principal, a resposta é de
// conhecimento geral, ainda que a busca tenha achado trechos (eles continuam disponíveis para conferir).
export function respostaSoDeConhecimentoGeral(texto, nTrechos) {
  const blocos = blocosDaResposta(texto);
  if (!blocos.some((b) => b.complemento)) return false;
  const principal = blocos.filter((b) => !b.complemento).map((b) => b.texto).join("\n");
  const citaValida = numerosCitados(principal).some((n) => n >= 1 && n <= nTrechos);
  return !citaValida;
}

// Frente 63 (C13): citações [n] e também em lista — «[1, 2]», «[1,2]», «[1; 3]» — como a IA real escreveu.
// Só colchetes com números separados por vírgula, ponto e vírgula ou espaço; «[art. 1]» e texto livre não contam.
export const RE_CITACAO = /\[\s*(\d+(?:\s*[,;]?\s*\d+)*)\s*\]/g;
export function numerosCitados(texto) {
  return [...String(texto || "").matchAll(RE_CITACAO)].flatMap((m) => m[1].split(/[\s,;]+/).filter(Boolean).map(Number));
}

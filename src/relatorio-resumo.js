// «COMO ESTE RESUMO FOI FEITO» FORA DO CONTEÚDO (v0.24j). Puro.
//
// Até a v0.24i o relatório de cobertura (e a lista «Citados no material e não mencionados») era
// escrito DENTRO do texto da página: saía na impressão, no PDF, na prévia da lista, e lia-se como
// parte do resumo. Agora ele é dado da página (`origem.relatorio = { titulo, linhas }`) e
// o Caderno o mostra num expansível discreto, fechado, fora da impressão. A lista final dos
// citados e não mencionados continua no texto (sai na impressão).
// `separarRelatorioLegado` tira o relatório de páginas antigas, para a migração.

const TITULOS = /^(Como este resumo foi feito|Como esta página foi montada)$/;

export function separarRelatorioLegado(html) {
  if (typeof document === "undefined") return separarSemDOM(html);
  const tpl = document.createElement("template");
  tpl.innerHTML = String(html || "");
  const raiz = tpl.content;
  let relatorio = null;
  // quadro do topo (blockquote.rt-callout com o título conhecido)
  const primeiro = [...raiz.children][0];
  if (primeiro && primeiro.matches("blockquote.rt-callout")) {
    const t = primeiro.querySelector("p > b");
    if (t && TITULOS.test(t.textContent.trim())) {
      relatorio = { titulo: t.textContent.trim(), linhas: [...primeiro.querySelectorAll("li")].map((li) => li.innerHTML) };
      primeiro.remove();
    }
  }
  // formato antigo da cobertura: <p><i>Cobertura: …</i></p> no topo
  const p0 = [...raiz.children][0];
  if (!relatorio && p0 && p0.matches("p") && /^Cobertura:/.test((p0.textContent || "").trim()) && p0.querySelector("i")) {
    relatorio = { titulo: "Como este resumo foi feito", linhas: [p0.querySelector("i").innerHTML] };
    p0.remove();
  }
  // A lista final «Citados no material e não mencionados» FICA no texto: é parte do resumo e sai
  // na impressão (decisão do usuário, 02/12/2026).
  if (!relatorio) return { html, relatorio: null };
  const div = document.createElement("div"); div.appendChild(raiz.cloneNode(true));
  return { html: div.innerHTML.trim(), relatorio };
}

// Sem DOM (testes em node): o mesmo, por expressões regulares sobre o formato que o app gerava.
function separarSemDOM(html) {
  let s = String(html || ""); let relatorio = null;
  const topo = s.match(/^\s*<blockquote class="rt-callout"><p><b>(Como este resumo foi feito|Como esta página foi montada)<\/b><\/p><ul>([\s\S]*?)<\/ul><\/blockquote>/);
  if (topo) { relatorio = { titulo: topo[1], linhas: [...topo[2].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((x) => x[1]) }; s = s.slice(topo[0].length); }
  return relatorio ? { html: s.trim(), relatorio } : { html, relatorio: null };
}

// Frente 74, E3 (D-74a, D-74b, D-74d): «Levar ao Caderno» os grifos e as notas de um material.
//
// O que vai para a página é UM bloco, marcado pela classe `rt-grifos`, com o atalho do material no
// título (é ele que diz de qual material é o bloco):
//
//   <div class="rt-grifos">
//     <h3>Grifos e notas de <span class="rt-doc-link" data-doc-id="doc_…">Título</span></h3>
//     <p class="rt-grifos-meta"><small>Levado do material em …</small></p>
//     <h4>Página 3 <span class="rt-doc-link" data-doc-id="doc_…" data-doc-pag="3">abrir na pág. 3</span></h4>
//     <blockquote class="rt-callout rt-callout-amarelo"><p><b>Importante</b></p><p>“trecho”</p>…</blockquote>
//     <p><b>Nota da página:</b> …</p>
//   </div>
//
// Levar de novo à MESMA página troca só esse bloco (D-74b: atualizável); o que o aluno escreveu fora
// dele continua. Tudo em texto (sem DOM), para rodar também nos testes do Node. Dentro do bloco não
// há <div>, então o fim dele é o </div> que fecha o primeiro <div> aberto (conta-se a profundidade
// por segurança, caso o editor ponha um).

export const CORES_GRIFO = { amarelo: "Importante", verde: "Entendi / revisar", vermelho: "Cai em prova" };
// Caixa de destaque do editor para cada cor (o verde é a caixa padrão, sem classe de cor).
const CLASSE_CAIXA = { amarelo: "rt-callout rt-callout-amarelo", verde: "rt-callout", vermelho: "rt-callout rt-callout-vermelho" };

const escH = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const paragrafos = (txt) => String(txt || "").replace(/\r/g, "").trim().split(/\n{2,}/).map((p) => escH(p).replace(/\n/g, "<br>"));

// `grifos`: [{ pagina, cor, citacao, nota, inicio, soPdf }]; `notas`: [{ pagina, texto }].
// `filtro`: { cor: "todas" | cor, comNotas }. `quando`: texto da data/hora já formatado.
export function montarBlocoGrifos({ docId, titulo, grifos = [], notas = [], filtro = { cor: "todas", comNotas: true }, quando = "" }) {
  const cor = filtro.cor || "todas";
  const comNotas = filtro.comNotas !== false;
  const gs = grifos.filter((a) => cor === "todas" || a.cor === cor);
  const porPagina = new Map();
  const da = (n) => { const k = Number(n) || 0; if (!porPagina.has(k)) porPagina.set(k, { grifos: [], notas: [] }); return porPagina.get(k); };
  for (const a of gs) da(a.pagina).grifos.push(a);
  // Com uma cor escolhida, a nota de página só vai junto dos grifos daquela cor (como na janela).
  if (comNotas) for (const n of notas) if (String(n.texto || "").trim() && (cor === "todas" || porPagina.has(Number(n.pagina) || 0))) da(n.pagina).notas.push(n);
  const paginas = [...porPagina.entries()].sort((a, b) => (a[0] || 1e9) - (b[0] || 1e9));
  const ordem = (a, b) => (a.soPdf ? 1e9 : a.inicio || 0) - (b.soPdf ? 1e9 : b.inicio || 0);
  const chip = (pag) => `<span class="rt-doc-link" data-doc-id="${escH(docId)}"${pag ? ` data-doc-pag="${Number(pag)}"` : ""}>${pag ? `abrir na pág. ${Number(pag)}` : escH(titulo || "Material")}</span>`;
  const oQue = cor === "todas" ? "todos os grifos" : `só os grifos “${CORES_GRIFO[cor] || cor}”`;
  const meta = `Levado do material${quando ? ` em ${escH(quando)}` : ""} · ${oQue}${comNotas ? ", com comentários e notas" : ", sem comentários e notas"}. “Levar ao Caderno” de novo refaz só este bloco; o resto da página fica como está.`;
  const corpo = paginas.map(([n, g]) => {
    g.grifos.sort(ordem);
    const itens = g.grifos.map((a) => `<blockquote class="${CLASSE_CAIXA[a.cor] || "rt-callout"}"><p><b>${escH(CORES_GRIFO[a.cor] || a.cor)}</b>${a.soPdf ? " <small>(grifado no PDF)</small>" : ""}</p><p>“${escH(String(a.citacao || "").trim())}”</p>${comNotas && String(a.nota || "").trim() ? paragrafos(a.nota).map((p, i) => `<p>${i ? "" : "<i>Comentário:</i> "}${p}</p>`).join("") : ""}</blockquote>`).join("");
    const nts = g.notas.map((x) => paragrafos(x.texto).map((p, i) => `<p>${i ? "" : "<b>Nota da página:</b> "}${p}</p>`).join("")).join("");
    return `<h4>${n ? `Página ${n} ${chip(n)}` : "Notas sem página"}</h4>${itens}${nts}`;
  }).join("");
  return `<div class="rt-grifos"><h3>Grifos e notas de ${chip(0)}</h3><p class="rt-grifos-meta"><small>${meta}</small></p>${corpo || "<p><i>Nada com este filtro.</i></p>"}</div>`;
}

// Quantos itens o bloco leva (para a mensagem «N grifos e M notas levados»).
export function contarBloco({ grifos = [], notas = [], filtro = { cor: "todas", comNotas: true } }) {
  const cor = filtro.cor || "todas";
  const gs = grifos.filter((a) => cor === "todas" || a.cor === cor);
  const pags = new Set(gs.map((a) => Number(a.pagina) || 0));
  const ns = filtro.comNotas === false ? [] : notas.filter((n) => String(n.texto || "").trim() && (cor === "todas" || pags.has(Number(n.pagina) || 0)));
  return { grifos: gs.length, notas: ns.length };
}

// Posição [ini, fim) do bloco deste material em `html`, ou null. O bloco é o `<div class="rt-grifos…">`
// cujo PRIMEIRO atalho (o do título) aponta para `docId`.
export function acharBloco(html, docId) {
  const s = String(html || "");
  const re = /<div\b[^>]*class="[^"]*\brt-grifos\b[^"]*"[^>]*>/gi;
  let m;
  while ((m = re.exec(s))) {
    const ini = m.index;
    const fim = fimDoDiv(s, ini);
    if (fim < 0) return null;
    const dentro = s.slice(ini, fim);
    const id = (dentro.match(/<span\b[^>]*class="[^"]*\brt-doc-link\b[^"]*"[^>]*data-doc-id="([^"]+)"/i) || dentro.match(/data-doc-id="([^"]+)"/i) || [])[1];
    if (id === docId) return [ini, fim];
    re.lastIndex = fim;
  }
  return null;
}
function fimDoDiv(s, ini) {
  const re = /<\/?div\b[^>]*>/gi;
  re.lastIndex = ini;
  let prof = 0, m;
  while ((m = re.exec(s))) {
    if (m[0][1] === "/") { prof--; if (prof === 0) return m.index + m[0].length; }
    else prof++;
  }
  return -1;
}

// Põe o bloco na página: troca o deste material, se já existe; senão, acrescenta no fim.
export function porBlocoNaPagina(html, docId, bloco) {
  const s = String(html || "");
  const pos = acharBloco(s, docId);
  if (pos) return { html: s.slice(0, pos[0]) + bloco + s.slice(pos[1]), trocou: true };
  const base = s.replace(/(<p>(<br\s*\/?>|\s|&nbsp;)*<\/p>\s*)+$/i, ""); // sem parágrafos vazios no fim
  return { html: base + bloco + "<p><br></p>", trocou: false };
}

// Materiais com bloco de grifos nesta página (na ordem, sem repetir).
export function materiaisComBloco(html) {
  const s = String(html || "");
  const out = [];
  const re = /<div\b[^>]*class="[^"]*\brt-grifos\b[^"]*"[^>]*>/gi;
  let m;
  while ((m = re.exec(s))) {
    const id = (s.slice(m.index, m.index + 600).match(/data-doc-id="([^"]+)"/i) || [])[1];
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

// Texto simples de uma nota antiga (página do Caderno) para virar nota do material.
export function textoDeHTML(html) {
  return String(html || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

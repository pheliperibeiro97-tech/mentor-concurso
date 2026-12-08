// Impressão do Acompanhamento (v0.31). Regras decididas com o usuário:
// - seções sem sobreposição: cada parte da tela pertence a UMA seção (data-print único, nunca
//   aninhado), então nada sai duas vezes;
// - gráficos vão como imagem (SVG com as cores já resolvidas), para não sair em branco nem
//   depender de animação;
// - nenhum controle no papel: botões de ação, filtros, setas, «i», «Ampliar», «Ver mês»;
// - indicadores em linha (CSS .pa-acomp em styles.css);
// - «O que fazer agora» e as anotações (dentro do histórico) também podem ser impressos.
import { esc } from "../util.js";

// `tem(ctx)`: a seção só é oferecida quando existe na tela.
export const SECOES_IMPRESSAO = [
  { key: "agora", label: "O que fazer agora", tem: () => true },
  { key: "risco", label: "Desempenho por grupo de matérias", tem: ({ store }) => store.desempenhoPorGrupo().configurado },
  { key: "kpis", label: "Indicadores", desc: "cobertura, aproveitamento, semana e prova", tem: () => true },
  { key: "metas", label: "Metas e revisões", tem: () => true },
  { key: "semana", label: "Resumo da semana", tem: () => true },
  { key: "constancia", label: "Constância", tem: () => true },
  { key: "evolucao", label: "Evolução", desc: "os quatro gráficos", tem: () => true },
  { key: "disciplinas", label: "Por disciplina", desc: "cartões e onde você mais erra", tem: () => true },
  { key: "banca", label: "Banca e volume", tem: () => true },
  { key: "flashcards", label: "Flashcards", tem: ({ fcRel }) => !!(fcRel && fcRel.total) },
  { key: "comport", label: "Comportamento", tem: ({ temHorario }) => !!temHorario },
  { key: "sessoes", label: "Histórico de sessões", desc: "com as anotações, no filtro atual", tem: ({ todasSessoes }) => todasSessoes.length > 0 },
];

// Propriedades que o SVG precisa levar coladas para sair igual fora da página.
const PROPS_SVG = ["fill", "fill-opacity", "stroke", "stroke-width", "stroke-dasharray", "stroke-dashoffset", "stroke-opacity", "stroke-linecap", "opacity", "font-size", "font-family", "font-weight", "letter-spacing"];

// SVG do gráfico → <img> com as cores resolvidas (lidas do original, já desenhado na tela).
function svgComoImagem(orig) {
  const copia = orig.cloneNode(true);
  const a = [orig, ...orig.querySelectorAll("*")];
  const b = [copia, ...copia.querySelectorAll("*")];
  a.forEach((el, i) => {
    const cs = getComputedStyle(el);
    const estilo = PROPS_SVG.map((p) => `${p}:${cs.getPropertyValue(p)}`).join(";");
    b[i].setAttribute("style", estilo);
    b[i].removeAttribute("class");
  });
  // A raiz não leva a animação de entrada: com o bloco fechado ela fica parada no 1º quadro
  // (o anel tem opacity 0 e rotação), e a imagem sairia em branco.
  copia.style.opacity = "1";
  copia.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const vb = (orig.getAttribute("viewBox") || "0 0 520 200").split(/\s+/).map(Number);
  copia.setAttribute("width", vb[2]);
  copia.setAttribute("height", vb[3]);
  const img = document.createElement("img");
  img.className = "print-graf";
  img.alt = orig.getAttribute("aria-label") || "gráfico";
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(copia));
  img.style.width = `${Math.min(vb[2], Math.max(140, Math.round(orig.getBoundingClientRect().width || vb[2])))}px`;
  return img;
}

// Uma parte da tela, pronta para o papel.
function paraPapel(el, { semTitulo = false } = {}) {
  // Bloco expansível: só o conteúdo (o título vira o da seção). Fechado ou aberto, sai inteiro.
  const corpoOrig = el.tagName === "DETAILS" ? el.querySelector(".acp-bloco-corpo") : el;
  const graficos = [...corpoOrig.querySelectorAll("svg.grafico-svg, svg.donut-svg")];
  const c = corpoOrig.cloneNode(true);
  // Gráficos como imagem (mesma ordem no original e na cópia).
  [...c.querySelectorAll("svg.grafico-svg, svg.donut-svg")].forEach((svg, i) => graficos[i] && svg.replaceWith(svgComoImagem(graficos[i])));
  // Nada de controle no papel.
  c.querySelectorAll(".no-print, .info-dica, .kpi-info, .sort-ar, .cad-como-feito, .sess-filtros-painel, .sess-chip-x, .sess-limpar, .sess-acoes, .th-acoes, .grafico-tit-acoes, .cal-head, .cal-filtros, .agora-ir, .fraco-ir").forEach((x) => x.remove());
  c.querySelectorAll(".sess-det-row, .sess-edit-row").forEach((x) => x.remove());
  // O título do cartão repetiria o da seção.
  if (semTitulo) c.querySelectorAll(":scope > .acp-card-cab > h3, :scope > .agora-cab > h2").forEach((x) => x.remove());
  // Cartões clicáveis viram blocos simples (no papel não há o que clicar).
  c.querySelectorAll("button").forEach((btn) => {
    if (!btn.querySelector("*") && !btn.textContent.trim()) return btn.remove();
    const d = document.createElement("div");
    d.className = btn.className;
    d.innerHTML = btn.innerHTML;
    btn.replaceWith(d);
  });
  c.querySelectorAll("[data-action], [data-tip], [tabindex], [aria-expanded], [data-count]").forEach((x) => {
    ["data-action", "data-tip", "data-tip-pos", "tabindex", "aria-expanded", "data-count", "data-suf"].forEach((a) => x.removeAttribute(a));
  });
  c.classList?.remove("stagger");
  c.querySelectorAll(".stagger").forEach((x) => x.classList.remove("stagger"));
  c.querySelectorAll("details").forEach((d) => d.setAttribute("open", ""));
  return el.tagName === "DETAILS" ? `<div class="print-corpo">${c.innerHTML}</div>` : c.outerHTML;
}

export function htmlImpressao(root, keys) {
  return keys
    .map((k) => {
      const sec = SECOES_IMPRESSAO.find((s) => s.key === k);
      const els = [...root.querySelectorAll(`[data-print="${k}"]`)];
      if (!sec || !els.length) return "";
      let titulo = sec.label;
      if (k === "semana") {
        const datas = root.querySelector(".acp-semana-datas");
        if (datas) titulo += ` (${datas.textContent.trim()})`;
      }
      if (k === "sessoes") {
        const rec = root.querySelector(".sess-recorte");
        if (rec) titulo += ` · ${rec.textContent.trim()}`;
      }
      return `<section class="print-sec print-${k}"><h2>${esc(titulo)}</h2>${els.map((el) => paraPapel(el, { semTitulo: ["agora", "semana", "constancia"].includes(k) })).join("")}</section>`;
    })
    .join("");
}

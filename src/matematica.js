// Etapa 3 — Matemática 2D (KaTeX local, sem CDN).
//
// Formato GUARDADO (HTML leve; é o que vai para o banco, o sync, a busca e a IA):
//   <span class="rt-math" data-tex="…">fallback</span>        fórmula em linha
//   <div class="rt-math-block" data-tex="…">fallback</div>    fórmula em destaque
// O fallback é o HTML linear de sempre (latexParaHTML: <sup>, <sub>, √, (a + b)/c), recalculado
// SEMPRE a partir de data-tex. Quem não desenha (versão antiga, busca, prévia, cópia em texto) lê
// exatamente o que lia antes. O DOM do KaTeX (.katex, <svg>, <math>) nunca é gravado.
//
// DESENHO: um observador único no #app acha os nós ainda não desenhados e chama o KaTeX, carregado
// sob demanda (import dinâmico; numa tela sem fórmula ele não é executado nem pedido). Ao desenhar,
// o fallback SAI do DOM vivo: a árvore de acessibilidade fica só com o MathML do KaTeX
// (.katex-html já vem com aria-hidden). Se o KaTeX não carregar, o fallback fica — legível.
import { latexParaHTML, MAX_TEX, texValido, noMatHTML } from "./colar-matematica.js";
// Limite ANTES de qualquer interpretação (texValido): o KaTeX nunca recebe mais de MAX_TEX caracteres.
export { MAX_TEX, texValido, noMatHTML };
export const SELETOR_MAT = ".rt-math[data-tex], .rt-math-block[data-tex]";

export const fallbackDe = (tex) => latexParaHTML(String(tex || ""));

// Opções fixas do KaTeX (plano §3.2): sem \href/\url/\includegraphics/\html* (trust: false),
// expansão de macros limitada e nunca lançar erro.
export const OPCOES_KATEX = { throwOnError: false, trust: false, maxExpand: 1000, maxSize: 10, strict: "ignore", output: "htmlAndMathml" };

let katexP = null;
// Teste: `window.__MAT_FALHAR_CARGA = true` simula o KaTeX indisponível (rede ou chunk quebrado).
export function carregarKatex() {
  if (typeof window !== "undefined" && window.__MAT_FALHAR_CARGA) return Promise.reject(new Error("KaTeX indisponível (teste)"));
  if (!katexP) {
    katexP = Promise.all([import("katex"), import("katex/dist/katex.min.css")])
      .then(([m]) => m.default || m)
      .catch((e) => { katexP = null; throw e; }); // tenta de novo numa próxima vez
  }
  return katexP;
}

// Cache do HTML desenhado: redesenhar a mesma fórmula (trocar o tema, reabrir a página) não chama
// o KaTeX de novo. `__matRenders` (só em teste) conta as chamadas reais.
const cache = new Map();
function desenharHTML(katex, tex, bloco) {
  const k = (bloco ? "B" : "I") + tex;
  if (cache.has(k)) return cache.get(k);
  if (typeof window !== "undefined" && window.__MAT_TESTE) window.__matRenders = (window.__matRenders || 0) + 1;
  let html;
  try { html = katex.renderToString(tex, { ...OPCOES_KATEX, displayMode: bloco }); } catch (_) { html = null; }
  const r = !html || /class="katex-error"/.test(html) ? null : html;
  if (cache.size > 600) cache.delete(cache.keys().next().value);
  cache.set(k, r);
  return r;
}
// Hash curto (FNV-1a) do data-tex: o nó só é redesenhado quando o LaTeX muda.
function hashTex(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); }

// Desenha os nós de `raiz` (ou ela mesma). Devolve uma promessa que resolve quando terminou —
// a impressão espera por ela antes de chamar window.print().
export async function hidratarMat(raiz) {
  if (!raiz) return;
  const nos = [];
  if (raiz.matches && raiz.matches(SELETOR_MAT)) nos.push(raiz);
  if (raiz.querySelectorAll) nos.push(...raiz.querySelectorAll(SELETOR_MAT));
  const pendentes = nos.filter((n) => n.dataset.hidratado !== hashTex(n.getAttribute("data-tex") || "") && !(n.parentElement && n.parentElement.closest(".katex")));
  if (!pendentes.length) return;
  let katex = null;
  if (pendentes.some((n) => texValido(n.getAttribute("data-tex")))) {
    try { katex = await carregarKatex(); } catch (_) { katex = null; }
  }
  pausar(() => {
    // Duas passadas: no editor, mudar contenteditable força o layout; intercalado com o innerHTML
    // do desenho, isso refazia o layout do editor inteiro a cada fórmula (≈30 ms cada). Primeiro
    // os atributos de todas, depois os desenhos: um layout só.
    for (const n of pendentes) {
      if (!n.isConnected) continue;
      const noEditor = !!(n.parentElement && n.parentElement.closest('[contenteditable="true"]'));
      if (noEditor) { n.setAttribute("contenteditable", "false"); n.setAttribute("title", "Clique para editar a fórmula"); }
    }
    if (!katex) return; // KaTeX indisponível: fica o fallback gravado, e tenta de novo depois
    for (const n of pendentes) {
      if (!n.isConnected) continue;
      const tex = n.getAttribute("data-tex") || "";
      const bloco = n.classList.contains("rt-math-block");
      const html = texValido(tex) ? desenharHTML(katex, tex, bloco) : null;
      n.dataset.hidratado = hashTex(tex);
      if (html) {
        n.classList.remove("rt-math-erro");
        n.removeAttribute("aria-describedby");
        n.innerHTML = html;
      } else {
        // LaTeX com erro ou longo demais: o fallback linear fica, com a dica ligada a ele.
        if (texValido(tex)) n.innerHTML = fallbackDe(tex); // longa demais: fica o conteúdo que já estava
        n.classList.add("rt-math-erro");
        let dica = document.getElementById("rt-math-dica-erro");
        if (!dica) {
          dica = document.createElement("span");
          dica.id = "rt-math-dica-erro";
          dica.hidden = true;
          dica.textContent = "Fórmula com erro: confira o LaTeX.";
          document.body.appendChild(dica);
        }
        n.setAttribute("aria-describedby", dica.id);
        n.setAttribute("title", tex.length > MAX_TEX ? `Fórmula longa demais (máximo de ${MAX_TEX} caracteres).` : "Fórmula com erro: confira o LaTeX.");
      }
    }
  });
}

// ---------------------------------------------------------------- observador único (D-3a)
let obs = null, alvoObs = null, pend = new Set(), agendado = false;
// Mutações feitas aqui (desenho) não podem realimentar o observador.
function pausar(fn) {
  if (obs) obs.disconnect();
  try { fn(); } finally { if (obs && alvoObs) obs.observe(alvoObs, OPC_OBS); }
}
const OPC_OBS = { childList: true, subtree: true, attributes: true, attributeFilter: ["data-tex"] };
function agendar(n) {
  pend.add(n);
  if (agendado) return;
  agendado = true;
  queueMicrotask(() => {
    agendado = false;
    const lote = [...pend].filter((x) => x.isConnected);
    pend = new Set();
    for (const x of lote) hidratarMat(x);
  });
}
export function iniciarMatematica(raiz) {
  if (!raiz || typeof MutationObserver === "undefined") return;
  if (obs) obs.disconnect();
  alvoObs = raiz;
  obs = new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === "attributes") { if (m.target.matches && m.target.matches(SELETOR_MAT)) agendar(m.target); continue; }
      for (const a of m.addedNodes) {
        if (a.nodeType !== 1) continue;
        // Dentro de um desenho do KaTeX (ou de um nó de fórmula já desenhado): não é nosso.
        if (a.closest && a.closest(".katex")) continue;
        if ((a.matches && a.matches(SELETOR_MAT)) || (a.querySelector && a.querySelector(SELETOR_MAT))) agendar(a);
      }
    }
  });
  obs.observe(raiz, OPC_OBS);
  hidratarMat(raiz);
}

// ---------------------------------------------------------------- salvar e copiar
// Volta cada fórmula ao HTML leve (fallback recalculado; sem DOM do KaTeX nem atributos de edição).
export function matParaLeve(raiz) {
  raiz.querySelectorAll(".rt-math, .rt-math-block").forEach((n) => {
    const tex = n.getAttribute("data-tex");
    for (const a of ["contenteditable", "title", "aria-describedby", "data-hidratado", "tabindex"]) n.removeAttribute(a);
    n.classList.remove("rt-math-erro");
    if (tex == null) return;
    if (texValido(tex)) n.innerHTML = fallbackDe(tex);
  });
}

// Aviso único de compatibilidade (D-3f; Etapa 4, M6): na 1ª fórmula desenhada OU no 1º material
// vinculado inserido com a sync ligada. Um texto só, para os dois tipos de dado. Quem já tinha visto
// o aviso antigo (só de fórmulas, chave v1) vê o novo uma vez, no 1º chip.
const CHAVE_AVISO = "mentor_mat_aviso_sync_v1";
const CHAVE_AVISO_2 = "mentor_compat_aviso_sync_v2";
export const TEXTO_AVISO_COMPAT = "Fórmulas desenhadas, imagens e materiais vinculados: atualize todos os seus aparelhos para esta versão antes de sincronizar. Uma versão anterior que editar a página transforma fórmulas e vínculos em texto comum e tira as imagens.";
export function syncLigado(config) {
  if (typeof window !== "undefined" && window.__MAT_TESTE_SYNC != null) return !!window.__MAT_TESTE_SYNC;
  return !!(config && config.syncNuvem && config.syncNuvem.conectado);
}
let avisoAberto = false;
export function avisarCompatibilidade(config, tipo = "formula") {
  if (!syncLigado(config) || avisoAberto) return;
  try {
    if (localStorage.getItem(CHAVE_AVISO_2)) return;
    if (tipo === "formula" && localStorage.getItem(CHAVE_AVISO)) return;
  } catch (_) { return; }
  avisoAberto = true;
  import("./ui.js").then(({ toast }) => toast(TEXTO_AVISO_COMPAT, "ok", {
    duracao: 15000, grupo: "editor", acaoLabel: "Entendi",
    onAcao: () => { try { localStorage.setItem(CHAVE_AVISO, "1"); localStorage.setItem(CHAVE_AVISO_2, "1"); } catch (_) { /* sem armazenamento */ } },
  })).finally(() => { setTimeout(() => { avisoAberto = false; }, 500); });
}

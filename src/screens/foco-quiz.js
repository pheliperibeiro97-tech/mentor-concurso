// ===================== MODO FOCO — shell compartilhado =====================
// Chrome do quiz imersivo em tela cheia, reutilizado por Flashcards, Questões (MC),
// Certo/Errado e Simulado. Cada tela injeta apenas o MIOLO (`centro`) e a legenda
// (`rodape`); o shell cuida do overlay (aurora), da barra superior (navegação ← →,
// placar da sessão, cronômetro no chip com menu Progressivo/Regressivo/livre) e do
// palco animado. As telas consumidoras precisam ligar os handlers de navegação
// (`foco-anterior`/`foco-proximo`/`sair-foco`) e chamar `bindFocoCrono(map)`.
import { esconderTooltip } from "../tooltip.js";
import { icone } from "../icones.js";
import { fmtMMSS } from "../util.js";
import { cicloTab, ajustarAvisosFoco } from "../ui.js";
import * as crono from "../cronometro.js";

// ---- Fase 8 (a11y): focus-trap central do Modo Foco ----
// O shell é só HTML (os consumidores montam/desmontam o overlay como quiserem), então o
// trap não tem ciclo de vida próprio: UM listener no document (ligado 1x, no primeiro
// focoShellHTML) detecta o overlay .fc-foco no momento do Tab e prende o ciclo dentro
// dele. Com um modal aberto por cima (.mm-overlay/.modal-overlay), este trap se cala —
// o modal tem o próprio trap (prenderFoco de ui.js). Sem overlay, é no-op.
let trapModoFocoLigado = false;
function ligarTrapModoFoco() {
  if (trapModoFocoLigado) return;
  trapModoFocoLigado = true;
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const ov = document.querySelector(".fc-foco");
    if (!ov) return;
    if (document.querySelector(".mm-overlay, .modal-overlay")) return;
    cicloTab(ov, e);
  }, true);
}

// ---- Cronômetro no chip (sem re-render: atualiza só o próprio chip) ----

// Atualiza o chip do cronômetro no lugar: destaque .on + tempo (displaySeg já respeita
// o modo — progressivo conta p/ cima, regressivo mostra o restante).
export function atualizarChipCrono(chip) {
  if (!chip) return;
  const snap = crono.snapshot();
  const ativo = snap.running || snap.elapsed > 0; // rodando ou pausado com tempo (≠ ocioso)
  chip.classList.toggle("on", snap.running);
  const t = chip.querySelector(".fq-crono-t");
  if (t) t.textContent = ativo ? fmtMMSS(crono.displaySeg()) : "Cronômetro";
}

// Inicia o cronômetro regressivo com `min` minutos e fecha o menu.
function iniciarRegressivo(min, btn) {
  crono.setModo("regressivo");
  crono.setTarget(min * 60);
  crono.iniciar();
  fecharMenuCrono(btn);
}

// Fecha o menu de modo do cronômetro e sincroniza o chip.
function fecharMenuCrono(btn) {
  const wrap = btn.closest(".fq-crono-wrap");
  const menu = wrap?.querySelector(".fq-crono-menu");
  if (menu) menu.hidden = true;
  atualizarChipCrono(wrap?.querySelector(".fq-crono"));
}

// Adiciona ao mapa de bindActions os handlers do cronômetro do foco. Retorna o mapa.
export function bindFocoCrono(map) {
  map["toggle-foco-crono"] = (el) => {
    // SEM re-renderizar a tela (senão o card refaz a animação e "parece que recarregou").
    // Ocioso (nada rodando, 00:00): abre o menu para escolher Progressivo × Regressivo.
    // Rodando: pausa. Pausado (tem tempo): retoma. Só atualiza o próprio chip, no lugar.
    const snap = crono.snapshot();
    if (snap.running) {
      crono.pausar();
      atualizarChipCrono(el);
      return;
    }
    if (snap.elapsed > 0) {
      crono.iniciar(); // pausado com tempo acumulado → retoma no mesmo modo
      atualizarChipCrono(el);
      return;
    }
    const menu = el.parentElement?.querySelector(".fq-crono-menu");
    if (menu) menu.hidden = !menu.hidden;
  };
  map["crono-prog"] = (el) => {
    crono.setModo("progressivo");
    crono.zerar();
    crono.iniciar();
    fecharMenuCrono(el);
  };
  map["crono-reg"] = (el) => iniciarRegressivo(Number(el.dataset.min) || 25, el);
  map["crono-reg-livre"] = (el) => {
    const inp = el.closest(".fq-cm-reg")?.querySelector(".fq-cm-input");
    const min = Math.round(Number(inp?.value));
    if (!min || min < 1) {
      inp?.focus();
      return; // sem valor válido: não inicia, deixa o menu aberto para digitar
    }
    iniciarRegressivo(Math.min(min, 600), el);
  };
  return map;
}

// Assina o tique do cronômetro para manter o chip vivo (por segundo) sem re-render.
// Retorna a função de cancelamento (para o cleanup do render).
export function ligarTickCrono(root) {
  return crono.onTick(() => {
    const t = root.querySelector(".fq-crono-t");
    if (t && crono.snapshot().running) t.textContent = fmtMMSS(crono.displaySeg());
  });
}

// ---- Teclado: parte "chrome" (comum a todas as telas de foco) ----
// Trata: Enter no campo livre do cronômetro, guarda de input/modal, Esc (sair) e ← →
// (navegar). Retorna "stop" se consumiu o evento (o chamador deve dar return), "input"
// se o foco está num campo (o chamador deve dar return sem tratar atalhos), ou null.
export function focoChromeKey(e, { root, bloquearNav = false } = {}) {
  const a = e.target;
  if (a && a.classList?.contains("fq-cm-input") && e.key === "Enter") {
    e.preventDefault();
    a.closest(".fq-cm-reg")?.querySelector('[data-action="crono-reg-livre"]')?.click();
    return "stop";
  }
  if (a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.tagName === "SELECT" || a.isContentEditable)) return "input";
  if (e.metaKey || e.ctrlKey || e.altKey) return "input"; // deixa atalhos do sistema passarem
  if (document.querySelector(".mm-overlay, .modal-overlay")) return "input";
  if (e.key === "Escape" && document.querySelector(".fq-exib-pop:not([hidden])")) { e.preventDefault(); fecharExib(); return "stop"; }
  if (e.key === "Escape") {
    e.preventDefault();
    root.querySelector('[data-action="sair-foco"]')?.click();
    return "stop";
  }
  if (!bloquearNav && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
    e.preventDefault();
    root.querySelector(`[data-action="${e.key === "ArrowLeft" ? "foco-anterior" : "foco-proximo"}"]:not([disabled])`)?.click();
    return "stop";
  }
  return null;
}

// ---- Teclado: Enter/Espaço num controle do conteúdo (D5, estabilidade de 20/12/2026) ----
// Os atalhos «Enter/Espaço = próxima» (ou revelar, ou voltar à pergunta) não podem roubar a tecla de quem
// navega pelo teclado: com um botão, link ou «summary» focado DENTRO de `area` (o palco do foco: «Comentar
// com IA», «Ver explicação detalhada», chips, «Abrir artigo»), a tecla é do próprio elemento. Na barra do
// foco, sem nada focado ou com o foco vindo do mouse, o atalho continua valendo. Retorna true quando o chamador deve deixar a tecla passar.
export function teclaDoControle(e, area) {
  if (e.key !== "Enter" && e.key !== " ") return false;
  const a = e.target;
  if (!a || !area || a === document.body || !area.contains(a)) return false;
  // Só o foco de TECLADO (:focus-visible): o botão clicado com o mouse continua focado e não pode tomar o
  // Espaço de quem usa o atalho logo depois (ex.: «Mostrar resposta» do flashcard, que gira e some).
  if (!a.matches?.("button, summary, a[href], [role='button']")) return false;
  try { return a.matches(":focus-visible"); } catch (_) { return true; }
}

// ---- Gesto de DESLIZAR (celular): ← → sem teclado ----
// No computador o caminho principal de navegação são as teclas ← →; no celular elas não
// existem e sobravam apenas as duas setas de 44px no topo. Um listener único no document
// (ligado 1x, como o focus-trap) detecta o arrasto horizontal sobre o palco e aciona os
// MESMOS `data-action` do shell — então vale de uma vez para Flashcards, Questões, C/E,
// Simulado, Revisões e a leitura em foco.
// Guardas: só com 1 dedo (pinça é zoom), só se o movimento for claramente horizontal (senão
// atrapalha a rolagem do card), nunca a partir de um campo/alternativa/botão, e nunca quando
// há texto selecionado (no leitor da Lei Seca o arrasto das alças é seleção, não navegação).
let trapDeslizarLigado = false;
function ligarDeslizarFoco() {
  if (trapDeslizarLigado || typeof document === "undefined") return;
  trapDeslizarLigado = true;
  let x0 = 0, y0 = 0, valido = false;
  document.addEventListener("touchstart", (e) => {
    valido = false;
    if (e.touches.length !== 1) return;
    const ov = document.querySelector(".fc-foco");
    if (!ov || document.querySelector(".mm-overlay, .modal-overlay")) return;
    const t = e.touches[0];
    const alvo = document.elementFromPoint(t.clientX, t.clientY);
    if (!alvo || !ov.contains(alvo)) return;
    if (alvo.closest("input, textarea, select, button, a, [data-action], .fq-simmapa, .ler-art-corpo, .lf-corpo, .pr-conversa, .pos-resp, .fq-exib-pop")) return;
    x0 = t.clientX; y0 = t.clientY; valido = true;
  }, { passive: true });
  document.addEventListener("touchend", (e) => {
    if (!valido) return;
    valido = false;
    const t = e.changedTouches && e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - x0, dy = t.clientY - y0;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.8) return; // curto ou vertical
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && String(sel).trim()) return; // seleção de texto, não navegação
    const ov = document.querySelector(".fc-foco");
    if (!ov) return;
    // Deslizar para a ESQUERDA avança (como virar a página de um livro).
    const acao = dx < 0 ? "foco-proximo" : "foco-anterior";
    ov.querySelector(`[data-action="${acao}"]:not([disabled])`)?.click();
  }, { passive: true });
}

// ---- Tamanho da letra (v0.27) ----
// «A−» e «A+» na barra do foco (e as teclas − e +): o enunciado, as alternativas, a frente e o
// verso dos cartões crescem juntos, e o cartão alarga junto (a linha mantém o tamanho de
// leitura). Vale para Questões, Certo/Errado, Simulado, Flashcards e Revisões; a leitura em foco
// da Lei Seca tem o próprio «Aa». Fica lembrado neste aparelho. A escala é uma variável no
// <html> (--fq-escala): o overlay é recriado à vontade pelas telas e continua do mesmo tamanho.
const CHAVE_ESCALA = "mentor_foco_escala_v1";
export const ESCALAS_FOCO = [0.85, 0.92, 1, 1.1, 1.2, 1.32, 1.45, 1.6];
let escalaFoco = 1;
let fonteLigada = false;
function pintarEscala() {
  document.documentElement.style.setProperty("--fq-escala", String(escalaFoco));
  const i = ESCALAS_FOCO.indexOf(escalaFoco);
  document.querySelectorAll(".fq-fonte").forEach((g) => {
    const pct = g.querySelector(".fq-fonte-pct");
    if (pct) pct.textContent = Math.round(escalaFoco * 100) + "%";
    const menos = g.querySelector('[data-foco-fonte="-1"]'), mais = g.querySelector('[data-foco-fonte="1"]');
    if (menos) menos.disabled = i <= 0;
    if (mais) mais.disabled = i >= ESCALAS_FOCO.length - 1;
  });
}
export function mudarEscalaFoco(delta) {
  const i = ESCALAS_FOCO.indexOf(escalaFoco);
  const novo = ESCALAS_FOCO[Math.max(0, Math.min(ESCALAS_FOCO.length - 1, (i < 0 ? 2 : i) + delta))];
  if (novo === escalaFoco) return;
  escalaFoco = novo;
  try { localStorage.setItem(CHAVE_ESCALA, String(novo)); } catch (_) { /* sem armazenamento */ }
  pintarEscala();
}
function ligarFonteFoco() {
  if (fonteLigada || typeof document === "undefined") return;
  fonteLigada = true;
  try { const v = Number(localStorage.getItem(CHAVE_ESCALA)); if (ESCALAS_FOCO.includes(v)) escalaFoco = v; } catch (_) { /* sem armazenamento */ }
  pintarEscala();
  // Botões sem data-action: não passam pelo mapa de ações da tela (que redesenharia o cartão).
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-foco-fonte]");
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    mudarEscalaFoco(Number(b.dataset.focoFonte));
  }, true);
  document.addEventListener("keydown", (e) => {
    if (!document.querySelector(".fc-foco .fq-fonte") || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (document.querySelector(".mm-overlay, .modal-overlay")) return;
    const d = e.key === "+" || e.key === "=" ? 1 : e.key === "-" || e.key === "_" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    mudarEscalaFoco(d);
  }, true);
}
function fonteHTML() {
  const i = ESCALAS_FOCO.indexOf(escalaFoco);
  return `<div class="fq-fonte" role="group" aria-label="Tamanho da letra">
      <button type="button" class="fq-fonte-btn" data-foco-fonte="-1" data-tip="Letra menor (tecla −)" aria-label="Diminuir a letra" ${i <= 0 ? "disabled" : ""}>${icone("a-arrow-down")}</button>
      <span class="fq-fonte-pct" aria-live="polite">${Math.round(escalaFoco * 100)}%</span>
      <button type="button" class="fq-fonte-btn" data-foco-fonte="1" data-tip="Letra maior (tecla +)" aria-label="Aumentar a letra" ${i >= ESCALAS_FOCO.length - 1 ? "disabled" : ""}>${icone("a-arrow-up")}</button>
    </div>`;
}

// ---- Exibição (Onda 3b): letra, largura e tela cheia num botão só ----
// Largura: «Leitura» (o cartão estreito de sempre), «Ampla» (depois de responder, em tela de 1200 px ou mais, a
// questão à esquerda e a correção, o comentário e a conversa à direita, cada coluna rolando sozinha) e «Tela
// inteira» (ocupa a largura, com a linha de leitura limitada). Lembrada por aparelho, como a letra. Atalhos: L
// troca a largura, T liga e desliga a tela cheia do sistema. Fica no <html> (data-fq-largura), como a escala.
const CHAVE_LARGURA = "mentor_foco_largura_v1";
export const LARGURAS_FOCO = [["leitura", "Leitura"], ["ampla", "Ampla"], ["inteira", "Largura total"]]; // F74 (D-74n): «Largura total», para não confundir com a tela cheia do sistema
let larguraFoco = "ampla";
let exibLigada = false;
function pintarLargura() {
  document.documentElement.setAttribute("data-fq-largura", larguraFoco);
  document.querySelectorAll("[data-foco-largura]").forEach((b) => { const on = b.dataset.focoLargura === larguraFoco; b.classList.toggle("is-on", on); b.setAttribute("aria-checked", String(on)); });
}
export function mudarLarguraFoco(v) {
  const ids = LARGURAS_FOCO.map((x) => x[0]);
  larguraFoco = ids.includes(v) ? v : ids[(ids.indexOf(larguraFoco) + 1) % ids.length];
  try { localStorage.setItem(CHAVE_LARGURA, larguraFoco); } catch (_) { /* sem armazenamento */ }
  pintarLargura();
}
const ehApp = () => typeof window !== "undefined" && !!(window.__TAURI_INTERNALS__ || window.__TAURI__);
let telaCheiaApp = false;
async function estaEmTelaCheia() {
  if (ehApp()) { try { const { getCurrentWindow } = await import("@tauri-apps/api/window"); return await getCurrentWindow().isFullscreen(); } catch (_) { return telaCheiaApp; } }
  return !!document.fullscreenElement;
}
async function pintarTelaCheia() {
  const on = await estaEmTelaCheia();
  document.querySelectorAll("[data-foco-telacheia]").forEach((b) => { b.classList.toggle("is-on", on); b.setAttribute("aria-checked", String(on)); });
}
// Tela cheia do sistema (C16): no app de computador, a janela do Tauri; no navegador, a Fullscreen API. Sair do foco
// devolve a janela ao tamanho de antes.
export async function alternarTelaCheiaSistema(forcar = null) {
  const on = forcar === null ? !(await estaEmTelaCheia()) : !!forcar;
  try {
    if (ehApp()) { const { getCurrentWindow } = await import("@tauri-apps/api/window"); await getCurrentWindow().setFullscreen(on); telaCheiaApp = on; }
    else if (on && !document.fullscreenElement) await document.documentElement.requestFullscreen();
    else if (!on && document.fullscreenElement) await document.exitFullscreen();
  } catch (_) { /* o sistema recusou (ex.: sem gesto do usuário); o botão continua mostrando o estado real */ }
  pintarTelaCheia();
}
// A dica do botão some enquanto o painel está aberto (ela cobria a linha «Letra»).
function dicaDoBotao(btn, ligada) {
  if (!btn) return;
  if (!ligada && btn.hasAttribute("data-tip")) { btn.setAttribute("data-tip-guardada", btn.getAttribute("data-tip")); btn.removeAttribute("data-tip"); esconderTooltip(); }
  if (ligada && btn.hasAttribute("data-tip-guardada")) { btn.setAttribute("data-tip", btn.getAttribute("data-tip-guardada")); btn.removeAttribute("data-tip-guardada"); }
}
function fecharExib() { document.querySelectorAll(".fq-exib-pop").forEach((pop) => { pop.hidden = true; const b = pop.closest(".fq-exib")?.querySelector(".fq-exib-btn"); b?.setAttribute("aria-expanded", "false"); dicaDoBotao(b, true); }); }
function ligarExibicao() {
  if (exibLigada || typeof document === "undefined") return;
  exibLigada = true;
  try { const v = localStorage.getItem(CHAVE_LARGURA); if (LARGURAS_FOCO.some((x) => x[0] === v)) larguraFoco = v; } catch (_) { /* sem armazenamento */ }
  pintarLargura();
  document.addEventListener("fullscreenchange", pintarTelaCheia);
  // Sem data-action: os botões não passam pelo mapa de ações da tela (que redesenharia o cartão).
  document.addEventListener("click", (e) => {
    const t = e.target.closest && e.target;
    const abre = t && t.closest("[data-foco-exib]");
    if (abre) {
      e.preventDefault(); e.stopPropagation();
      const pop = abre.closest(".fq-exib").querySelector(".fq-exib-pop");
      const abrir = pop.hidden; fecharExib(); pop.hidden = !abrir; abre.setAttribute("aria-expanded", String(abrir)); dicaDoBotao(abre, !abrir);
      if (abrir) { pintarLargura(); pintarTelaCheia(); }
      return;
    }
    const lg = t && t.closest("[data-foco-largura]");
    if (lg) { e.preventDefault(); e.stopPropagation(); mudarLarguraFoco(lg.dataset.focoLargura); return; }
    const tc = t && t.closest("[data-foco-telacheia]");
    if (tc) { e.preventDefault(); e.stopPropagation(); alternarTelaCheiaSistema(); return; }
    if (t && !t.closest(".fq-exib")) fecharExib();
    // Sair do foco devolve a janela ao tamanho de antes (a tela cheia do sistema é do foco).
    if (t && t.closest('[data-action="sair-foco"]')) estaEmTelaCheia().then((on) => { if (on) alternarTelaCheiaSistema(false); });
  }, true);
  document.addEventListener("keydown", (e) => {
    if (!document.querySelector(".fc-foco") || e.ctrlKey || e.metaKey || e.altKey) return;
    const el = e.target;
    if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
    if (document.querySelector(".mm-overlay, .modal-overlay")) return;
    if (e.key === "Escape" && document.querySelector(".fq-exib-pop:not([hidden])")) { e.preventDefault(); e.stopImmediatePropagation(); fecharExib(); document.querySelector(".fq-exib-btn")?.focus(); return; }
    const k = e.key.toLowerCase();
    if (k === "l") { e.preventDefault(); e.stopPropagation(); mudarLarguraFoco(); return; }
    if (k === "t") { e.preventDefault(); e.stopPropagation(); alternarTelaCheiaSistema(); }
  }, true);
}
// Auditoria F70–F72 (L10): no iPhone (Safari) não há API de tela cheia; a opção não aparece onde não funciona.
function telaCheiaDisponivel() {
  try { return ehApp() || !!document.fullscreenEnabled; } catch (_) { return false; }
}
function exibicaoHTML({ fonte = true } = {}) {
  return `<div class="fq-exib">
      <button type="button" class="fq-chip fq-exib-btn" data-foco-exib aria-haspopup="true" aria-expanded="false" data-tip="Exibição: letra, largura e tela cheia (L troca a largura · T tela cheia)">${icone("monitor")}<span class="fq-exib-rot">Exibição</span></button>
      <div class="fq-exib-pop" role="dialog" aria-label="Exibição" hidden>
        ${fonte ? `<div class="fq-exib-linha"><span class="fq-exib-tit">Letra</span>${fonteHTML()}</div>` : ""}
        <div class="fq-exib-linha fq-exib-largura"><span class="fq-exib-tit">Largura <kbd>L</kbd></span>
          <div class="seg fq-exib-seg" role="radiogroup" aria-label="Largura">${LARGURAS_FOCO.map(([v, r]) => `<button type="button" role="radio" class="seg-btn${v === larguraFoco ? " is-on" : ""}" aria-checked="${v === larguraFoco}" data-foco-largura="${v}">${r}</button>`).join("")}</div>
        </div>
        <p class="fq-exib-dica fq-exib-largura">${fonte ? "Na Ampla e na Largura total, em tela grande, a correção e a conversa ficam ao lado da questão depois de responder." : "Na Largura total, o texto fica centrado numa linha confortável de ler."}</p>
        ${telaCheiaDisponivel() ? `<div class="fq-exib-linha"><span class="fq-exib-tit">Tela cheia do sistema <kbd>T</kbd></span>
          <button type="button" class="fq-exib-switch" role="switch" aria-checked="false" data-foco-telacheia aria-label="Tela cheia do sistema"><span></span></button>
        </div>` : ""}
      </div>
    </div>`;
}

// ---- Markup do shell ----

// Chip do cronômetro + menu de modo (Progressivo × Regressivo com presets 10/25 + livre).
function cronoChipHTML() {
  const snap = crono.snapshot();
  const cronoOn = snap.running;
  const cronoAtivo = cronoOn || snap.elapsed > 0;
  return `
    <div class="fq-crono-wrap">
      <button class="fq-chip fq-crono ${cronoOn ? "on" : ""}" data-action="toggle-foco-crono" data-tip="${cronoOn ? "Pausar" : "Cronometrar esta sessão (fica aqui, sem sair da tela)"}">${icone("clock-3")} <span class="fq-crono-t">${cronoAtivo ? fmtMMSS(crono.displaySeg()) : "Cronômetro"}</span></button>
      <div class="fq-crono-menu" hidden>
        <button class="fq-cm-item" data-action="crono-prog">${icone("play")} Progressivo <span class="muted">(crescente)</span></button>
        <div class="fq-cm-reg">
          <span class="muted small">Regressivo:</span>
          <button class="fq-cm-min" data-action="crono-reg" data-min="10">10</button>
          <button class="fq-cm-min" data-action="crono-reg" data-min="25">25</button>
          <input class="fq-cm-input" type="number" min="1" max="600" inputmode="numeric" placeholder="livre" aria-label="Minutos personalizados" />
          <button class="fq-cm-go" data-action="crono-reg-livre" data-tip="Iniciar com esse tempo">${icone("play")}</button>
          <span class="muted small">min</span>
        </div>
      </div>
    </div>`;
}

// Chip de SEQUÊNCIA (acertos seguidos na sessão): aparece com 3+, some ao errar.
// Exportado para as telas atualizarem o chip NO LUGAR (sem re-render do overlay).
export function streakChipHTML(seq) {
  if (!seq || seq < 3) return "";
  return `<span class="fq-chip fq-seq" data-tip="Acertos seguidos nesta sessão (zera ao errar)">${icone("flame")} <span class="fq-seq-n">${seq} seguidas</span></span>`;
}

// Placar da sessão (✓ acertos · ✗ erros · precisão). Aceita objeto {acertos, erros, seq?}
// ou null (esconde — ex.: simulado, para não entregar o gabarito). `seq` (opcional) é a
// sequência atual de acertos: com 3+ ganha um chip de streak ao lado do placar.
function placarHTML(placar) {
  if (!placar) return "";
  const { acertos = 0, erros = 0, seq = 0 } = placar;
  const feitos = acertos + erros;
  const pct = feitos ? Math.round((acertos / feitos) * 100) : 0;
  return `${streakChipHTML(seq)}
    <div class="fq-placar" data-tip="Placar da sessão (acertos / erros / precisão)" aria-live="polite" aria-atomic="true" aria-label="Placar: ${acertos} acertos, ${erros} erros">
      <span class="fq-plc-ok">${icone("check")} ${acertos}</span>
      <span class="fq-plc-err">${icone("x")} ${erros}</span>
      <span class="fq-plc-pct">${feitos ? pct + "%" : '<span class="sem-dado">Sem dado</span>'}</span>
    </div>`;
}

/**
 * Monta o overlay do Modo Foco. O consumidor injeta o miolo e a legenda.
 * @param {object} o
 * @param {number} o.idx     posição atual (0-based)
 * @param {number} o.total   total de itens da sessão
 * @param {boolean} [o.fim]  true na tela de conclusão (esconde as setas)
 * @param {boolean} [o.mostrarNav=true] mostra as setas ← →
 * @param {object|null} [o.placar] {acertos, erros} ou null p/ esconder
 * @param {string} [o.placarExtra] HTML extra ao lado do placar (ex.: contador do simulado)
 * @param {string} o.centro   HTML do miolo (card/questão/conclusão)
 * @param {string} o.rodape   HTML da legenda de teclas
 * @param {string} [o.aria]   rótulo acessível do dialog
 * @param {string} [o.anim]   "in" (entrada plena, padrão) | "fade" (só opacidade, sem
 *                            movimento — para trocas em-lugar) | "none"
 * @param {boolean} [o.crono=true] mostra o chip do cronômetro de estudo (o Simulado usa
 *                            o seu próprio timer de prova, então passa false)
 * @param {string} [o.acoesExtra] HTML extra na barra de ações, antes do botão Sair
 * @param {boolean} [o.fonte=true] mostra «A− 100% A+» (tamanho da letra); a leitura em foco da
 *                            Lei Seca passa false (tem o próprio «Aa»)
 */
export function focoShellHTML({ idx, total, fim = false, mostrarNav = true, placar = null, placarExtra = "", centro, rodape, aria = "Modo foco", anim = "in", crono = true, acoesExtra = "", fonte = true }) {
  ligarTrapModoFoco(); // Fase 8: garante o focus-trap do overlay (idempotente)
  ligarFonteFoco(); // v0.27: tamanho da letra (idempotente; aplica a escala guardada)
  ligarExibicao(); // Onda 3b: largura e tela cheia (idempotente; aplica a largura guardada)
  ligarDeslizarFoco(); // celular: deslizar ← → navega (idempotente)
  queueMicrotask(ajustarAvisosFoco); // aviso já na tela quando o palco é recriado
  const pctProg = total ? Math.round((Math.min(idx, total) / total) * 100) : 100;
  const posicao = Math.min(idx + (fim ? 0 : 1), total);
  const nav = mostrarNav && !fim;
  const stageCls = anim === "fade" ? " fq-fade" : anim === "none" ? " fq-no-anim" : "";
  return `
    <div class="fc-foco" role="dialog" aria-modal="true" aria-label="${aria}">
      <div class="fq-aurora" aria-hidden="true"><span></span><span></span><span></span></div>
      <header class="fq-top">
        <div class="fq-topnav">
          ${nav ? `<button class="fq-nav" data-action="foco-anterior" data-tip="Anterior (←)" ${idx <= 0 ? "disabled" : ""}>${icone("arrow-left")}</button>` : ""}
          <div class="fq-prog" data-tip="Progresso da sessão">
            <div class="fq-prog-bar"><span style="width:${pctProg}%"></span></div>
            <span class="fq-prog-txt"><b>${posicao}</b><i>/</i>${total}</span>
          </div>
          ${nav ? `<button class="fq-nav" data-action="foco-proximo" data-tip="Próximo (→)">${icone("arrow-right")}</button>` : ""}
        </div>
        <div class="fq-top-acoes">
          ${placarExtra}${placarHTML(placar)}${acoesExtra}${exibicaoHTML({ fonte })}
          <button class="fq-chip fq-sair" data-action="sair-foco" data-tip="Sair (Esc)">${icone("x")}</button>
        </div>
      </header>
      <div class="fq-palco"><div class="fq-stage${stageCls}">${centro}</div></div>
      <footer class="fq-rodape">${rodape}</footer>
    </div>`;
}

// LISTA PRÓPRIA DOS <select> (v0.24c). Diretriz visual: nenhum controle nativo do sistema. O
// <select> continua no lugar (rótulo, valor, CSS, leitores de tela e todos os tratadores de
// `change` intactos); só a LISTA que abre deixa de ser a do sistema operacional, que variava entre
// Windows, Mac, Android e iOS e ignorava a fonte e as cores do app.
//
// Por delegação (um ouvinte para o app inteiro): não é preciso mudar as ~125 telas que usam
// <select>. Escolher grava `select.value` e dispara `input` e `change`, como o nativo.
// Fora: <select multiple>, com `size` > 1, desativado ou marcado com `data-nativo`.
//
// O foco FICA no <select> enquanto a lista está aberta (padrão ARIA de combobox: a opção ativa é
// anunciada por `aria-activedescendant`). Além de ser o correto para leitor de tela, isso mantém
// a guarda de redesenho do app (que adia o redesenho enquanto o foco está na área de edição).
// Teclado: Enter, Espaço, F4 ou Alt+↓ abrem; ↑ ↓ Home End movem; Enter/Espaço escolhem; Esc fecha
// (e só a lista: a janela por baixo continua aberta); Tab fecha e segue; letras pulam para a opção.
// Com mais de 10 opções há um campo de busca no topo.

let aberto = null;
let seq = 0;

const elegivel = (s) => !!s && s.tagName === "SELECT" && !s.multiple && !(s.size > 1) && !s.disabled && !s.hasAttribute("data-nativo");
const esc = (t) => String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const normaliza = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function nomeDo(s) {
  if (s.getAttribute("aria-label")) return s.getAttribute("aria-label");
  const l = s.labels && s.labels[0];
  return l ? l.textContent.replace(/\s+/g, " ").trim().slice(0, 80) : "Opções";
}

function fechar({ devolverFoco = false } = {}) {
  if (!aberto) return;
  const { sel, pop, desligar } = aberto;
  aberto = null;
  desligar();
  pop.remove();
  sel.removeAttribute("aria-expanded");
  sel.removeAttribute("aria-controls");
  sel.removeAttribute("aria-activedescendant");
  if (devolverFoco && document.body.contains(sel)) sel.focus({ preventScroll: true });
}

function posicionar() {
  if (!aberto) return;
  const { sel, pop } = aberto;
  if (!document.body.contains(sel)) return fechar();
  const r = sel.getBoundingClientRect();
  if (r.bottom < 0 || r.top > innerHeight) return fechar();
  const larg = Math.min(Math.max(r.width, 200), innerWidth - 16);
  pop.style.minWidth = larg + "px";
  pop.style.maxWidth = Math.max(larg, Math.min(420, innerWidth - 16)) + "px";
  const alturaPop = pop.offsetHeight;
  const baixo = innerHeight - r.bottom - 8, cima = r.top - 8;
  const paraCima = alturaPop > baixo && cima > baixo;
  const altMax = Math.max(160, Math.min(360, paraCima ? cima : baixo));
  pop.style.maxHeight = altMax + "px";
  const h = Math.min(alturaPop, altMax);
  pop.style.top = (paraCima ? Math.max(8, r.top - 4 - h) : r.bottom + 4) + "px";
  pop.style.left = Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8)) + "px";
  pop.classList.toggle("lp-cima", paraCima);
}

function escolher(i) {
  if (!aberto) return;
  const { sel, pop } = aberto;
  const op = sel.options[i];
  if (!op || op.disabled) return;
  const mudou = sel.selectedIndex !== i;
  sel.selectedIndex = i;
  fechar();
  if (mudou) {
    sel.dispatchEvent(new Event("input", { bubbles: true }));
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  }
  // Devolve o foco ao select, a menos que quem trata o `change` já o tenha levado a outro lugar
  // (ex.: o tamanho da letra devolve o foco ao editor).
  const ativo = document.activeElement;
  if ((!ativo || ativo === document.body) && document.body.contains(sel)) sel.focus({ preventScroll: true });
}

function marcarAtivo(idx, rolar = true) {
  if (!aberto) return;
  const vis = aberto.visiveis();
  if (!vis.length) return;
  const k = Math.max(0, Math.min(vis.length - 1, idx));
  aberto.itens.forEach((el) => el.classList.remove("on"));
  const el = vis[k];
  el.classList.add("on");
  aberto.ativo = k;
  aberto.lista.setAttribute("aria-activedescendant", el.id);
  aberto.sel.setAttribute("aria-activedescendant", el.id);
  if (rolar) el.scrollIntoView({ block: "nearest" });
}

export function abrirLista(sel) {
  if (!elegivel(sel)) return;
  fechar();
  const id = `lp-${++seq}`;
  const pop = document.createElement("div");
  pop.className = "lp-pop";
  pop.id = id;
  const comBusca = sel.options.length > 10;
  const nome = nomeDo(sel);
  let html = comBusca ? `<input type="text" class="lp-busca" placeholder="Digite para filtrar…" readonly tabindex="-1" aria-hidden="true" />` : "";
  html += `<div class="lp-lista" id="${id}-l" role="listbox" tabindex="-1" aria-label="${esc(nome)}">`;
  let n = 0;
  const op = (o) => {
    const i = [...sel.options].indexOf(o);
    const txt = esc(o.textContent.replace(/\s+/g, " ").trim()) || "&nbsp;";
    return `<div class="lp-op${o.disabled ? " lp-off" : ""}" role="option" id="${id}-o${n++}" data-i="${i}" aria-selected="${o.selected}"${o.disabled ? ' aria-disabled="true"' : ""}><span class="lp-txt">${txt}</span><svg class="lp-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></div>`;
  };
  for (const ch of sel.children) {
    if (ch.tagName === "OPTGROUP") {
      html += `<div class="lp-grupo" role="presentation">${esc(ch.label)}</div>`;
      for (const o of ch.children) if (o.tagName === "OPTION" && !o.hidden) html += op(o);
    } else if (ch.tagName === "OPTION" && !ch.hidden) html += op(ch);
  }
  html += `</div>`;
  pop.innerHTML = html;
  document.body.appendChild(pop);
  const lista = pop.querySelector(".lp-lista");
  const busca = pop.querySelector(".lp-busca");
  const itens = [...pop.querySelectorAll(".lp-op")];
  const visiveis = () => itens.filter((el) => !el.hidden && !el.classList.contains("lp-off"));
  sel.setAttribute("aria-expanded", "true");
  sel.setAttribute("aria-controls", `${id}-l`);

  let digitado = "", tDig = 0;
  const onTecla = (e) => {
    if (!aberto) return;
    const k = e.key;
    if (k === "Escape") { e.preventDefault(); e.stopPropagation(); fechar({ devolverFoco: true }); return; }
    if (k === "Tab") { fechar({ devolverFoco: true }); return; } // o Tab segue a partir do select
    const vis = visiveis();
    if (k === "ArrowDown") { e.preventDefault(); e.stopPropagation(); marcarAtivo(aberto.ativo + 1); return; }
    if (k === "ArrowUp") { e.preventDefault(); e.stopPropagation(); marcarAtivo(aberto.ativo - 1); return; }
    if (k === "Home") { e.preventDefault(); marcarAtivo(0); return; }
    if (k === "End") { e.preventDefault(); marcarAtivo(vis.length - 1); return; }
    if (k === "PageDown") { e.preventDefault(); marcarAtivo(aberto.ativo + 8); return; }
    if (k === "PageUp") { e.preventDefault(); marcarAtivo(aberto.ativo - 8); return; }
    if (k === "Enter" || (k === " " && !(busca && busca.value))) {
      e.preventDefault(); e.stopPropagation();
      const el = vis[aberto.ativo];
      if (el) escolher(Number(el.dataset.i));
      return;
    }
    // Com busca: o que se digita filtra (o foco continua no select).
    if (busca && (k === "Backspace" || (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey))) {
      e.preventDefault(); e.stopPropagation();
      busca.value = k === "Backspace" ? busca.value.slice(0, -1) : busca.value + k;
      filtrar();
      return;
    }
    // Letras sem busca: pula para a opção que começa com o que foi digitado.
    if (!busca && k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault(); e.stopPropagation();
      const agora = Date.now();
      digitado = agora - tDig > 700 ? k : digitado + k;
      tDig = agora;
      const alvo = normaliza(digitado);
      const j = vis.findIndex((el) => normaliza(el.textContent.trim()).startsWith(alvo));
      if (j >= 0) marcarAtivo(j);
    }
  };
  const onFora = (e) => { if (!aberto) return; if (pop.contains(e.target) || e.target === sel) return; fechar(); };
  const onRola = (e) => { if (aberto && !pop.contains(e.target)) posicionar(); };
  const onTam = () => fechar();
  window.addEventListener("keydown", onTecla, true);
  window.addEventListener("pointerdown", onFora, true);
  window.addEventListener("scroll", onRola, true);
  window.addEventListener("resize", onTam);
  aberto = {
    sel, pop, lista, itens, visiveis, ativo: 0,
    desligar: () => {
      window.removeEventListener("keydown", onTecla, true);
      window.removeEventListener("pointerdown", onFora, true);
      window.removeEventListener("scroll", onRola, true);
      window.removeEventListener("resize", onTam);
    },
  };
  // Clique numa opção (pointerdown não tira o foco; o clique escolhe).
  pop.addEventListener("mousedown", (e) => e.preventDefault()); // o foco não sai do select
  pop.addEventListener("click", (e) => { const el = e.target.closest(".lp-op"); if (el && !el.classList.contains("lp-off")) escolher(Number(el.dataset.i)); });
  pop.addEventListener("mousemove", (e) => { const el = e.target.closest(".lp-op"); if (!el || el.classList.contains("on")) return; const j = visiveis().indexOf(el); if (j >= 0) marcarAtivo(j, false); });
  function filtrar() {
    const t = normaliza(busca.value.trim());
    for (const el of itens) el.hidden = !!t && !normaliza(el.textContent).includes(t);
    pop.querySelectorAll(".lp-grupo").forEach((g) => {
      let x = g.nextElementSibling, algum = false;
      while (x && !x.classList.contains("lp-grupo")) { if (!x.hidden) algum = true; x = x.nextElementSibling; }
      g.hidden = !algum;
    });
    marcarAtivo(0);
    posicionar();
  }
  const atual = visiveis().findIndex((el) => Number(el.dataset.i) === sel.selectedIndex);
  posicionar();
  marcarAtivo(atual >= 0 ? atual : 0);
  if (document.activeElement !== sel) sel.focus({ preventScroll: true });
}

export function iniciarListasProprias() {
  if (typeof document === "undefined" || document.__listasProprias) return;
  document.__listasProprias = true;
  // Mouse: impede a lista do sistema (que abre no mousedown) e abre a nossa.
  document.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    const s = e.target && e.target.closest ? e.target.closest("select") : null;
    if (!elegivel(s)) return;
    e.preventDefault();
    if (aberto && aberto.sel === s) return fechar({ devolverFoco: true });
    s.focus({ preventScroll: true });
    abrirLista(s);
  }, true);
  // Toque (Android/iOS): o seletor do sistema abre no fim do toque; impede e abre a nossa.
  document.addEventListener("touchend", (e) => {
    const s = e.target && e.target.closest ? e.target.closest("select") : null;
    if (!elegivel(s)) return;
    e.preventDefault();
    if (aberto && aberto.sel === s) return fechar();
    abrirLista(s);
  }, { capture: true, passive: false });
  document.addEventListener("keydown", (e) => {
    const s = e.target;
    if (!elegivel(s) || (aberto && aberto.sel === s)) return;
    if (e.key === "Enter" || e.key === " " || e.key === "F4" || (e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp"))) {
      e.preventDefault();
      abrirLista(s);
    }
  }, true);
}

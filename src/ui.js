// Helpers de UI (vanilla JS): seleção, eventos, toast, modal de confirmação, selos.
import { SELO } from "./ia.js";
import { esc, humanizarErroIA, ehErroDaIA, msgErro } from "./util.js";
import { md } from "./md.js";
import { explicacaoV2 } from "./explicacao-ia.js";
import { icone } from "./icones.js";
import { disciplinaDoDocumento, tituloCurtoDoc, ordenarDocumentos, rotuloDocumento, GRUPO_AVULSOS } from "./estrutura.js";
import { NIVEIS_DIFICULDADE, normalizarDificuldade } from "./niveis.js";

// Ícone de impressora — Lucide único (Fase 0: fim do SVG desenhado à mão em paralelo).
export const iconImprimir = icone("printer", "ico-print");

// Ícone de MAPA MENTAL (SVG monocromático, herda a cor — como os demais ícones de botão).
// Um nó central ligado a dois ramos: leitura de "mapa mental". Escala com a fonte (1em).
// Ícone de mapa mental: usa o MESMO do botão lateral (Lucide "network") p/ consistência.
export const iconMapa = icone("network");

export function qs(sel, root = document) {
  return root.querySelector(sel);
}
export function qsa(sel, root = document) {
  return Array.from(root.querySelectorAll(sel));
}

// Liga handlers via delegação por [data-action].
export function bindActions(root, handlers) {
  root.addEventListener("click", (ev) => {
    const alvo = ev.target.closest("[data-action]");
    if (!alvo || !root.contains(alvo)) return;
    const acao = alvo.getAttribute("data-action");
    if (handlers[acao]) {
      ev.preventDefault();
      handlers[acao](alvo, ev);
    }
  });
}

// Container único dos toasts. Fase 8 (a11y): região viva "polite" — leitores de tela
// anunciam cada toast novo (aria-atomic=false: só o nó adicionado, não a pilha inteira).
function containerToasts() {
  let cont = qs("#toasts");
  if (!cont) {
    cont = document.createElement("div");
    cont.id = "toasts";
    cont.setAttribute("aria-live", "polite");
    cont.setAttribute("aria-atomic", "false");
    document.body.appendChild(cont);
    if (typeof ResizeObserver === "function") {
      obsAvisos = new ResizeObserver(ajustarAvisosFoco);
      palcoVisto = null; obsAvisos.observe(cont);
      window.addEventListener("resize", ajustarAvisosFoco);
    }
  }
  return cont;
}

// Modo foco: o aviso não cobre o texto. Ele fica no fim do palco (acima do rodapé e dos
// flutuantes) e, se o conteúdo chegaria até ali, o palco encolhe a altura do aviso enquanto ele
// dura. Com espaço livre embaixo do cartão, nada se mexe.
let obsAvisos = null;
let palcoVisto = null;
export function ajustarAvisosFoco() {
  const cont = qs("#toasts"), palco = qs(".fc-foco .fq-palco"), raiz = document.documentElement;
  if (palco !== palcoVisto) { // cada tela recria o palco: passa a observar o atual
    if (palcoVisto && obsAvisos) { obsAvisos.disconnect(); if (cont) obsAvisos.observe(cont); }
    palcoVisto = palco;
    if (palco && obsAvisos) { obsAvisos.observe(palco); if (palco.firstElementChild) obsAvisos.observe(palco.firstElementChild); }
  }
  const alto = cont && palco ? cont.offsetHeight : 0;
  if (!alto && !raiz.style.getPropertyValue("--foco-avisos")) return;
  // Mede sem o recuo do aviso e devolve a rolagem: quem lia o fim continua vendo o fim.
  const rolam = palco ? [palco, ...palco.querySelectorAll(".fq-qcard, .fq-revcard")] : [];
  const onde = rolam.map((e) => [e, e.scrollTop, e.scrollTop > 0 && e.scrollTop + e.clientHeight >= e.scrollHeight - 2]);
  raiz.style.removeProperty("--foco-avisos");
  if (alto) {
    const r = palco.getBoundingClientRect();
    const livre = (r.height - (palco.firstElementChild?.offsetHeight || 0)) / 2; // o palco centraliza
    raiz.style.setProperty("--foco-avisos-base", `${Math.round(window.innerHeight - r.bottom)}px`);
    raiz.style.setProperty("--foco-avisos", livre >= alto + 12 ? "0px" : `${alto + 8}px`);
  }
  for (const [e, y, noFim] of onde) e.scrollTop = noFim ? e.scrollHeight : y;
}

// opts (opcional): { acaoLabel, onAcao, duracao } — mostra um botão de 1 toque no toast.
export function toast(msg, tipo = "ok", opts) {
  const cont = containerToasts();
  // v0.27d: avisos do mesmo grupo (ex.: os do editor) não se empilham: o novo substitui o anterior.
  if (opts && opts.grupo) cont.querySelectorAll(".toast").forEach((v) => { if (v.dataset.grupo === opts.grupo) v.remove(); });
  const t = document.createElement("div");
  t.className = `toast toast-${tipo}`;
  if (opts && opts.grupo) t.dataset.grupo = opts.grupo;
  const fechar = () => { t.classList.remove("show"); setTimeout(() => t.remove(), 300); };
  if (opts && opts.acaoLabel && typeof opts.onAcao === "function") {
    const sp = document.createElement("span");
    sp.className = "toast-msg";
    sp.textContent = msg;
    const b = document.createElement("button");
    b.className = "toast-acao";
    b.textContent = opts.acaoLabel;
    b.addEventListener("click", () => { try { opts.onAcao(); } catch (_) {} fechar(); });
    t.appendChild(sp);
    t.appendChild(b);
  } else {
    t.textContent = msg;
  }
  cont.appendChild(t);
  setTimeout(() => t.classList.add("show"), 10);
  setTimeout(fechar, (opts && opts.duracao) || 2600);
  return t;
}

// Toast PERSISTENTE de "carregando" (spinner) — NÃO some sozinho; fica até a ação terminar.
// Devolve uma função que o fecha. Dá ao usuário a certeza de que algo está sendo processado,
// independentemente de onde o botão está (útil quando o clique fecha um menu/modal).
// opts.aoCancelar (Fase 4): botão "Cancelar" no próprio toast — para operações em lote
// (ex.: OCR página a página) que o usuário deve poder interromper sem perder o já feito.
export function toastCarregando(msg = "Processando…", opts = {}) {
  const cont = containerToasts();
  const t = document.createElement("div");
  t.className = "toast toast-load";
  t.innerHTML = `<span class="mini-spin"></span><span class="toast-msg"></span>${opts.aoCancelar ? `<button class="toast-acao" type="button">Cancelar</button>` : ""}`;
  t.querySelector(".toast-msg").textContent = msg;
  if (opts.aoCancelar) t.querySelector(".toast-acao").addEventListener("click", () => opts.aoCancelar());
  cont.appendChild(t);
  setTimeout(() => t.classList.add("show"), 10);
  let feito = false;
  // Progresso da geração (Onda 2, pediu N, recebe N): enquanto o app completa sozinho o que falta, o
  // rótulo diz quantas já estão prontas e aparece «Parar e guardar as prontas».
  const aoProgresso = (ev) => {
    const d = (ev && ev.detail) || {};
    if (feito || !d.pedidas || d.prontas >= d.pedidas) return;
    const nome = d.tipo === "flashcards" ? (d.pedidas === 1 ? "flashcard" : "flashcards") : d.pedidas === 1 ? "questão" : "questões";
    const m = t.querySelector(".toast-msg");
    if (m) m.textContent = `${d.prontas} de ${d.pedidas} ${nome} prontas. Completando o que falta…`;
    if (!t.querySelector(".toast-parar")) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "toast-acao toast-parar"; b.textContent = "Parar e guardar as prontas";
      b.addEventListener("click", () => {
        window.dispatchEvent(new CustomEvent("mentor:geracao-parar"));
        b.disabled = true; b.textContent = "Parando…";
      });
      t.appendChild(b);
    }
  };
  window.addEventListener("mentor:geracao-progresso", aoProgresso);
  return (novaMsg) => {
    if (novaMsg) { const m = t.querySelector(".toast-msg"); if (m) m.textContent = novaMsg; return; } // atualiza o rótulo sem fechar
    if (feito) return; feito = true;
    window.removeEventListener("mentor:geracao-progresso", aoProgresso);
    t.classList.remove("show"); setTimeout(() => t.remove(), 300);
  };
}

// O app RECUSOU a fonte antes de chamar a IA (questoes-reais.js): não é falha. A nota fica junto de onde a
// pessoa pediu (contêiner com data-recusa-aqui), sem cobrir a tela; sem esse lugar, um aviso comum.
// O valor de data-recusa-aqui, se houver, abre a nota no lugar de «Nada foi enviado à IA.»: na revisão do
// tópico a tela já mostra uma avaliação feita pela IA, e só o pedido de geração deixou de ir.
export const ehRecusa = (e) => !!(e && (e.trechoRecusado || e.semTeoria));
export function notaRecusaHTML(msg) {
  const [, ini, resto] = /^([^.]+\.)\s*([\s\S]*)$/.exec(msg) || [0, msg, ""];
  return `${icone("info")}<span><b>${esc(ini)}</b> ${esc(resto)}</span>`;
}
function mostrarRecusa(e, botao) {
  const aqui = botao && botao.closest("[data-recusa-aqui]");
  const lugar = aqui && botao.isConnected && botao.getClientRects().length ? aqui : null;
  const msg = aqui && aqui.dataset.recusaAqui ? e.message.replace(/^Nada foi enviado à IA\./, aqui.dataset.recusaAqui) : e.message;
  if (!lugar) return toast(msg, "info", { duracao: 9000, grupo: "recusa" });
  const nota = document.createElement("p");
  nota.className = "nota-recusa";
  nota.setAttribute("role", "status");
  lugar.after(nota);
  // Preenchida depois de entrar na página: só assim o leitor de tela a anuncia.
  requestAnimationFrame(() => { nota.innerHTML = notaRecusaHTML(msg); nota.scrollIntoView({ block: "nearest" }); });
}

// PADRÃO para toda AÇÃO ASSÍNCRONA (gerar, extrair, importar, chamar IA…): enquanto processa,
// mostra o toast "carregando" e deixa o botão ocupado (spinner + desabilitado); ao terminar,
// remove tudo. Em erro, mostra um toast de erro e devolve null (NÃO lança — o chamador não
// precisa de try/catch). Uso: `const r = await comOcupado(() => store.gerarX(...), { botao, msg })`.
export async function comOcupado(fn, { botao = null, msg = "Processando…", erro = "Não deu certo agora. Tente de novo em instantes." } = {}) {
  const fim = toastCarregando(msg);
  const aqui = botao && botao.closest("[data-recusa-aqui]");
  if (aqui && aqui.nextElementSibling && aqui.nextElementSibling.matches(".nota-recusa")) aqui.nextElementSibling.remove(); // a do pedido anterior
  if (botao) { botao.classList.add("carregando"); botao.disabled = true; botao.setAttribute("aria-busy", "true"); }
  try {
    return await fn();
  } catch (e) {
    // A pessoa escolheu não gravar os flashcards (janela de decisão): já foi dito, sem erro.
    if (e && e.code === "FC_NADA_GRAVADO") return null;
    if (ehRecusa(e)) { mostrarRecusa(e, botao); return null; }
    console.error(e);
    // Fase 2: erro de IA vira frase humana com a acao que resolve; o texto custom de
    // o erro (quando o chamador passou um) continua tendo prioridade.
    // Onda 5 (§7): erro da IA mostra o motivo real (o sistema já insistiu); o texto da tela fica para o resto.
    const padrao = "Não deu certo agora. Tente de novo em instantes.";
    toast(erro !== padrao && !ehErroDaIA(e) ? erro : humanizarErroIA(e), "erro");
    return null;
  } finally {
    fim();
    if (botao) { botao.classList.remove("carregando"); botao.disabled = false; botao.removeAttribute("aria-busy"); }
  }
}

// ===== Fase 8 (a11y): FOCUS-TRAP dos overlays/modais =====
// Enquanto um modal está aberto, o Tab não pode escapar para o app atrás dele (topbar,
// sidebar…). `prenderFoco(container)` prende o ciclo de Tab/Shift+Tab dentro do container,
// foca o primeiro focável ao prender e devolve a função de cleanup, que restaura o foco
// no elemento que estava ativo antes (se ainda existir). Suporta EMPILHAMENTO (modal
// sobre modal): só o trap do topo da pilha age.
const SELETOR_FOCAVEL = 'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';
const pilhaTraps = [];

function focaveisVisiveis(container) {
  return Array.from(container.querySelectorAll(SELETOR_FOCAVEL))
    .filter((el) => el.offsetParent !== null || el.getClientRects().length > 0);
}

// Um passo do ciclo de Tab dentro de `container` (chamar num keydown de Tab). Recalcula
// os focáveis a cada tecla — sobrevive a re-renders internos do overlay. Exportado
// também para o trap central do Modo Foco (foco-quiz.js), que não tem ciclo de vida
// de montagem/desmontagem próprio.
export function cicloTab(container, e) {
  const els = focaveisVisiveis(container);
  if (!els.length) { e.preventDefault(); return; }
  const atual = document.activeElement;
  const i = els.indexOf(atual);
  if (!container.contains(atual) || i === -1) { e.preventDefault(); els[e.shiftKey ? els.length - 1 : 0].focus(); return; }
  if (e.shiftKey && i === 0) { e.preventDefault(); els[els.length - 1].focus(); }
  else if (!e.shiftKey && i === els.length - 1) { e.preventDefault(); els[0].focus(); }
}

export function prenderFoco(container) {
  const anterior = document.activeElement;
  pilhaTraps.push(container);
  const onKey = (e) => {
    if (e.key !== "Tab") return;
    if (pilhaTraps[pilhaTraps.length - 1] !== container || !document.body.contains(container)) return;
    cicloTab(container, e);
  };
  document.addEventListener("keydown", onKey, true);
  const primeiro = focaveisVisiveis(container)[0];
  if (primeiro) primeiro.focus();
  else { container.setAttribute("tabindex", "-1"); container.focus(); }
  let solto = false;
  return () => {
    if (solto) return;
    solto = true;
    const idx = pilhaTraps.lastIndexOf(container);
    if (idx !== -1) pilhaTraps.splice(idx, 1);
    document.removeEventListener("keydown", onKey, true);
    if (anterior && typeof anterior.focus === "function" && document.body.contains(anterior)) anterior.focus();
  };
}

// Fase 0: fechamento ANIMADO de overlays (os modais entravam animados e saíam com corte
// seco). Adiciona .closing, espera a transição curta e remove. A Promise de quem chama
// resolve imediatamente — só o desmonte visual é adiado.
export function fecharAnimado(ov) {
  if (!ov || !document.body.contains(ov)) return;
  const reduz = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduz) { ov.remove(); return; }
  ov.classList.add("closing");
  setTimeout(() => ov.remove(), 160);
}

// Confirmação simples (Promise<boolean>).
// v0.24: o botão só é vermelho quando a ação é destrutiva (padrão, para não mudar os usos antigos
// de remover/apagar). Avisos que só pedem ciência passam { perigo: false, ok: "Continuar" }.
// `detalheHTML` (opcional): bloco extra abaixo da pergunta, já montado e escapado por quem chama.
export function confirmar(msg, { perigo = true, ok = "Confirmar", detalheHTML = "" } = {}) {
  return new Promise((resolve) => {
    const ov = document.createElement("div");
    ov.className = "modal-overlay";
    ov.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <p class="modal-msg">${esc(msg)}</p>${detalheHTML}
        <div class="modal-acoes">
          <button class="btn btn-ghost" data-c="cancel">Cancelar</button>
          <button class="btn ${perigo ? "btn-danger" : "btn-primary"}" data-c="ok">${esc(ok)}</button>
        </div>
      </div>`;
    document.body.appendChild(ov);
    const soltarFoco = prenderFoco(ov); // Fase 8: Tab preso no modal; foco volta ao gatilho no fim
    const fim = (v) => { soltarFoco(); fecharAnimado(ov); document.removeEventListener("keydown", onKey); resolve(v); };
    const onKey = (e) => { if (e.key === "Escape") fim(false); };
    document.addEventListener("keydown", onKey);
    ov.addEventListener("click", (e) => {
      const b = e.target.closest("[data-c]");
      if (!b && e.target !== ov) return;
      fim(!!(b && b.getAttribute("data-c") === "ok"));
    });
  });
}

// Modal de ESCOLHA com N opções (Promise<value> | null se fechar fora).
// opcoes: [{ label, value, cls? }]. cls aplica a classe do botão (ex.: "btn-primary").
// opts.lista = true → renderiza as opções como LISTA vertical (largura total, texto que
// quebra, com rolagem). Ideal para escolher 1 item entre MUITOS com rótulos longos
// (ex.: "DISCIPLINA · Tópico"), que estouravam o modal no layout de pílulas.
// opts.grupos (em vez de `opcoes`) = [{ rotulo, aberto?, itens: [{label,value,desc?,ico?}] }]
// → cada grupo vira um <details> RECOLHIDO por padrão (só abre se `aberto` ou tiver item
// marcado): é o seletor de tópico agrupado por DISCIPLINA — evitar 400 tópicos soltos numa
// lista só foi o pedido recorrente (registrar sessão, vincular questão, filtros). A busca
// filtra os itens E auto-abre/fecha os grupos conforme o que casa.
export function escolher(msg, opcoes, opts = {}) {
  return new Promise((resolve) => {
    const ov = document.createElement("div");
    ov.className = "modal-overlay";
    const grupos = opts.grupos;
    const itemHTML = (o) =>
      `<button class="btn ${o.cls || "btn-ghost"} escolha-item" data-v="${esc(o.value)}" data-busca="${esc(((o.label || "") + " " + (o.desc || "")).toLowerCase())}">${o.ico ? icone(o.ico) : ""}<span class="escolha-item-txt">${esc(o.label)}${o.desc ? `<span class="escolha-item-desc">${esc(o.desc)}</span>` : ""}</span></button>`;
    // Lista longa (vincular tópico chega a 300 opções) ganha um campo de BUSCA. Sem ele, o
    // único caminho era rolar um contêiner de ~55vh — inviável no celular.
    const totalItens = grupos ? grupos.reduce((n, g) => n + g.itens.length, 0) : opcoes.length;
    const comBusca = !opts.semBusca && (grupos || opts.lista) && totalItens > 12;
    // `extraNoFim`: itens soltos DEPOIS dos grupos. Usado pelos materiais avulsos, para a
    // ordem do seletor ser a mesma da lista de Materiais (avulsos no fim) — duas ordens para a
    // mesma coisa fazem procurar duas vezes.
    const extraHTML = opts.extra ? `<div class="escolha-extra${opts.extraNoFim ? " escolha-extra-fim" : ""}">${opts.extra.map(itemHTML).join("")}</div>` : "";
    const corpo = grupos
      ? `${comBusca ? `<input type="search" class="escolha-busca busca-input u-mt-8" placeholder="Buscar…" aria-label="Buscar nas opções" />` : ""}
        ${opts.extraNoFim ? "" : extraHTML}
        <div class="modal-lista escolha-grupos" style="max-height:55dvh;overflow:auto;margin-top:8px">
          ${grupos.map((g, gi) => `<details class="escolha-grupo" data-gi="${gi}" data-aberto="${g.aberto ? 1 : 0}"${g.aberto ? " open" : ""}><summary class="escolha-grupo-h">${esc(g.rotulo)}</summary><div class="escolha-grupo-itens">${g.itens.map(itemHTML).join("")}</div></details>`).join("")}
          ${opts.extraNoFim ? extraHTML : ""}
        </div>
        ${comBusca ? `<p class="escolha-vazia muted small u-mt-8" hidden>Nada encontrado.</p>` : ""}`
      : opts.lista
        ? `${comBusca ? `<input type="search" class="escolha-busca busca-input u-mt-8" placeholder="Buscar…" aria-label="Buscar nas opções" />` : ""}
        <div class="modal-lista" style="display:flex;flex-direction:column;gap:6px;max-height:55dvh;overflow:auto;margin-top:8px">
          ${opcoes.map(itemHTML).join("")}
        </div>
        ${comBusca ? `<p class="escolha-vazia muted small u-mt-8" hidden>Nada encontrado.</p>` : ""}`
        : `<div class="modal-acoes u-wrap">
          ${opcoes.map((o) => `<button class="btn ${o.cls || "btn-ghost"}" data-v="${esc(o.value)}">${esc(o.label)}</button>`).join("")}
        </div>`;
    ov.innerHTML = `
      <div class="modal${opts.compacto ? " modal-compacto" : ""}" role="dialog" aria-modal="true">
        <p class="modal-msg">${esc(msg)}</p>
        ${corpo}
      </div>`;
    document.body.appendChild(ov);
    const soltarFoco = prenderFoco(ov); // Fase 8: focus-trap + restauração do foco
    const fim = (v) => { soltarFoco(); fecharAnimado(ov); document.removeEventListener("keydown", onKey); resolve(v); };
    const onKey = (e) => { if (e.key === "Escape") fim(null); };
    document.addEventListener("keydown", onKey);
    // Filtro incremental da lista longa (não re-renderiza: só esconde o que não casa).
    const busca = ov.querySelector(".escolha-busca");
    if (busca) {
      const itens = [...ov.querySelectorAll(".escolha-item")];
      const gruposEls = [...ov.querySelectorAll(".escolha-grupo")];
      const semNada = ov.querySelector(".escolha-vazia");
      busca.addEventListener("input", () => {
        const t = busca.value.trim().toLowerCase();
        let n = 0;
        itens.forEach((b) => {
          const casa = !t || b.getAttribute("data-busca").includes(t);
          b.hidden = !casa;
          if (casa) n++;
        });
        gruposEls.forEach((g) => {
          if (!t) { g.hidden = false; g.open = g.getAttribute("data-aberto") === "1"; return; }
          const temMatch = [...g.querySelectorAll(".escolha-item")].some((b) => !b.hidden);
          g.hidden = !temMatch;
          if (temMatch) g.open = true;
        });
        if (semNada) semNada.hidden = n > 0;
      });
    }
    ov.addEventListener("click", (e) => {
      const b = e.target.closest("[data-v]");
      if (!b && e.target !== ov) return;
      fim(b ? b.getAttribute("data-v") : null);
    });
  });
}

// Monta os grupos por disciplina para o seletor de tópico agrupado (escolher com opts.grupos).
// `atual` marca o item já selecionado — o grupo dele abre sozinho, os demais ficam recolhidos.
export function gruposTopicosPara(st, { atual } = {}) {
  return (st.disciplinas || [])
    .map((d) => {
      const tops = (st.topicos || []).filter((t) => t.disciplinaId === d.id);
      if (!tops.length) return null;
      return { rotulo: d.nome, aberto: tops.some((t) => t.id === atual), itens: tops.map((t) => ({ label: t.nome, value: t.id })) };
    })
    .filter(Boolean);
}

// OPÇÕES DE MATERIAL agrupadas por DISCIPLINA, em ordem natural — para todo <select> que
// escolhe um material (Gerar com IA, adicionar questão, correção de redação, flashcards, lei
// seca). Com uma aula por PDF a biblioteca passa de 400 itens: lista corrida, na ordem de
// importação, torna impossível achar a aula certa — e lotes importados em datas diferentes
// deixam a mesma matéria espalhada pela lista.
export function opcoesMateriaisHTML(st, selecionadoId = "") {
  const docs = ordenarDocumentos(st, st.documentos || []);
  const grupos = new Map();
  for (const d of docs) {
    const disc = disciplinaDoDocumento(st, d);
    const nome = disc ? disc.nome : GRUPO_AVULSOS;
    if (!grupos.has(nome)) grupos.set(nome, []);
    grupos.get(nome).push({ d, curto: tituloCurtoDoc(d.titulo, disc && disc.nome) });
  }
  const chaves = [...grupos.keys()].sort((a, b) => (a === GRUPO_AVULSOS ? 1 : b === GRUPO_AVULSOS ? -1 : a.localeCompare(b, "pt")));
  return chaves
    .map((nome) => `<optgroup label="${esc(nome)}">${grupos.get(nome).map(({ d, curto }) => `<option value="${d.id}" ${d.id === selecionadoId ? "selected" : ""}>${esc(curto)}</option>`).join("")}</optgroup>`)
    .join("");
}

// Escolher um MATERIAL: agrupado por disciplina, com BUSCA — digitar "atos administrativos"
// ou "aula 07" acha a aula sem rolar nada. Mesma casca do escolherTopico, porque o problema é
// o mesmo (centenas de opções numa lista corrida) e a solução já estava resolvida ali.
// Material sem disciplina (edital, guia do cursinho, resumo de véspera) aparece SOLTO no topo,
// pelo próprio nome — não faz sentido escondê-lo atrás de um rótulo de grupo genérico.
export async function escolherMaterial(st, msg, { atual = "", filtro = null, incluirVazio = false } = {}) {
  const docs = ordenarDocumentos(st, (st.documentos || []).filter((d) => (filtro ? filtro(d) : true)));
  if (!docs.length) { toast("Você ainda não importou nenhum material.", "erro"); return null; }
  const porGrupo = new Map();
  const soltos = [];
  for (const d of docs) {
    const disc = disciplinaDoDocumento(st, d);
    const item = { label: disc ? tituloCurtoDoc(d.titulo, disc.nome) : d.titulo, value: d.id, desc: disc ? "" : "material avulso" };
    if (!disc) { soltos.push(item); continue; }
    if (!porGrupo.has(disc.nome)) porGrupo.set(disc.nome, []);
    porGrupo.get(disc.nome).push(item);
  }
  const grupos = [...porGrupo.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], "pt"))
    .map(([rotulo, itens]) => ({ rotulo, itens, aberto: itens.some((i) => i.value === atual) }));
  const extra = [...(incluirVazio ? [{ label: "nenhum", value: "" }] : []), ...soltos];
  if (!grupos.length) return escolher(msg, extra, { lista: true });
  return escolher(msg, [], { grupos, extra: extra.length ? extra : null, extraNoFim: true });
}

// CAMPO DE MATERIAL pronto: <select> oculto (continua sendo a fonte de verdade para quem já
// lê `.value`) + botão que abre o `escolherMaterial`, com busca. Mesmo par que o "Vincular ao
// tópico" usa — a diferença é que aqui a lista tem centenas de aulas, então digitar é a única
// forma decente de achar.
export function campoMaterialHTML(st, { id, selecionado = "", vazio = "escolher material", incluirVazio = true } = {}) {
  const doc = (st.documentos || []).find((d) => d.id === selecionado);
  const rot = doc ? rotuloDocumento(st, doc) : vazio;
  return (
    `<select id="${id}" hidden aria-hidden="true" tabindex="-1">${incluirVazio ? `<option value=""></option>` : ""}${opcoesMateriaisHTML(st, selecionado)}</select>` +
    `<button type="button" id="${id}-btn" class="rsx-topsel-btn" data-tip="Escolha o material: dá para digitar o nome da aula, da disciplina ou do curso." data-tip-pos="cima-esq"><span class="rsx-topsel-txt">${esc(rot)}</span>${icone("chevron-down")}</button>`
  );
}

// Liga o botão do campo acima. `aoTrocar(docId)` roda depois de o <select> já estar atualizado
// (e o evento `change` disparado, para quem escuta o select).
export function ligarCampoMaterial(raiz, st, { id, msg = "Escolha o material", filtro = null, incluirVazio = true, vazio = "escolher material", aoTrocar = null } = {}) {
  const sel = raiz.querySelector(`#${id}`);
  const btn = raiz.querySelector(`#${id}-btn`);
  if (!sel || !btn) return;
  btn.addEventListener("click", async () => {
    const escolhido = await escolherMaterial(st, msg, { atual: sel.value, filtro, incluirVazio });
    if (escolhido === null) return;
    sel.value = escolhido;
    const doc = (st.documentos || []).find((d) => d.id === escolhido);
    const txt = btn.querySelector(".rsx-topsel-txt");
    if (txt) txt.textContent = doc ? rotuloDocumento(st, doc) : vazio;
    sel.dispatchEvent(new Event("change"));
    if (aoTrocar) aoTrocar(escolhido);
  });
}

// Seletor de tópico agrupado por disciplina + busca (substitui os <select> flat com centenas
// de opções). Devolve o topicoId escolhido, "" (opção "sem tópico") ou null (cancelou).
export async function escolherTopico(st, msg, { atual, semTopico = true } = {}) {
  const grupos = gruposTopicosPara(st, { atual });
  if (!grupos.length) { toast("Você ainda não tem tópicos cadastrados.", "erro"); return null; }
  const extra = semTopico ? [{ label: "sem tópico", value: "" }] : null;
  return escolher(msg, [], { grupos, extra });
}

// Seletor de VÁRIOS tópicos ao mesmo tempo (checkboxes), mesma casca agrupada/pesquisável do
// escolherTopico — para gerar considerando mais de um tópico de uma vez. `pre` pré-marca (ex.:
// o tópico principal); `travados` fica marcado e não pode ser desmarcado (não faz sentido tirar
// o tópico principal da própria geração dele). Devolve array de topicoIds, ou null se cancelar.
export function escolherTopicos(st, msg, { pre = [], travados = [] } = {}) {
  return new Promise((resolve) => {
    const grupos = gruposTopicosPara(st, {});
    if (!grupos.length) { toast("Você ainda não tem tópicos cadastrados.", "erro"); resolve(null); return; }
    const sel = new Set(pre);
    const travadosSet = new Set(travados);
    grupos.forEach((g) => { if (g.itens.some((it) => sel.has(it.value))) g.aberto = true; });
    const totalItens = grupos.reduce((n, g) => n + g.itens.length, 0);
    const comBusca = totalItens > 12;
    const itemHTML = (it) => {
      const checked = sel.has(it.value);
      const travado = travadosSet.has(it.value);
      return `<label class="escolha-item escolha-check${travado ? " travado" : ""}" data-busca="${esc((it.label || "").toLowerCase())}">
        <input type="checkbox" value="${esc(it.value)}" ${checked ? "checked" : ""} ${travado ? "disabled" : ""} />
        <span class="escolha-item-txt">${esc(it.label)}</span>
      </label>`;
    };
    const ov = document.createElement("div");
    ov.className = "modal-overlay";
    ov.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <p class="modal-msg">${esc(msg)}</p>
        ${comBusca ? `<input type="search" class="escolha-busca busca-input u-mt-8" placeholder="Buscar…" aria-label="Buscar nas opções" />` : ""}
        <div class="modal-lista escolha-grupos" style="max-height:55dvh;overflow:auto;margin-top:8px">
          ${grupos.map((g, gi) => `<details class="escolha-grupo" data-gi="${gi}" data-aberto="${g.aberto ? 1 : 0}"${g.aberto ? " open" : ""}><summary class="escolha-grupo-h">${esc(g.rotulo)}</summary><div class="escolha-grupo-itens">${g.itens.map(itemHTML).join("")}</div></details>`).join("")}
        </div>
        ${comBusca ? `<p class="escolha-vazia muted small u-mt-8" hidden>Nada encontrado.</p>` : ""}
        <div class="modal-acoes u-mt-12">
          <button class="btn btn-ghost" data-v="cancelar">Cancelar</button>
          <button class="btn btn-primary" data-v="confirmar">Confirmar<span class="escolha-n"></span></button>
        </div>
      </div>`;
    document.body.appendChild(ov);
    const soltarFoco = prenderFoco(ov);
    const fim = (v) => { soltarFoco(); fecharAnimado(ov); document.removeEventListener("keydown", onKey); resolve(v); };
    const onKey = (e) => { if (e.key === "Escape") fim(null); };
    document.addEventListener("keydown", onKey);
    const contadorEl = ov.querySelector(".escolha-n");
    const atualizarContador = () => { contadorEl.textContent = sel.size ? ` (${sel.size})` : ""; };
    atualizarContador();
    ov.querySelectorAll('input[type="checkbox"]').forEach((cb) =>
      cb.addEventListener("change", () => {
        if (cb.checked) sel.add(cb.value); else sel.delete(cb.value);
        atualizarContador();
      })
    );
    const busca = ov.querySelector(".escolha-busca");
    if (busca) {
      const itens = [...ov.querySelectorAll(".escolha-item")];
      const gruposEls = [...ov.querySelectorAll(".escolha-grupo")];
      const semNada = ov.querySelector(".escolha-vazia");
      busca.addEventListener("input", () => {
        const t = busca.value.trim().toLowerCase();
        let n = 0;
        itens.forEach((b) => { const casa = !t || b.getAttribute("data-busca").includes(t); b.hidden = !casa; if (casa) n++; });
        gruposEls.forEach((g) => {
          if (!t) { g.hidden = false; g.open = g.getAttribute("data-aberto") === "1"; return; }
          const temMatch = [...g.querySelectorAll(".escolha-item")].some((b) => !b.hidden);
          g.hidden = !temMatch;
          if (temMatch) g.open = true;
        });
        if (semNada) semNada.hidden = n > 0;
      });
    }
    ov.addEventListener("click", (e) => {
      if (e.target === ov) return fim(null);
      const b = e.target.closest("[data-v]");
      if (!b) return;
      const v = b.getAttribute("data-v");
      if (v === "cancelar") fim(null);
      else if (v === "confirmar") fim([...sel]);
    });
  });
}

// Seletor de VÁRIOS itens quaisquer (checkboxes), lista FLAT (sem agrupar por disciplina) — usa
// a mesma casca do escolherTopicos, para casos como subtópicos de um material (índice), que não
// têm disciplina para agrupar. `opcoes`: [{label, value, desc?}]. Devolve array de values, ou
// null se cancelar.
export function escolherVarios(msg, opcoes, { pre = [] } = {}) {
  return new Promise((resolve) => {
    if (!opcoes || !opcoes.length) { toast("Nada para escolher.", "erro"); resolve(null); return; }
    const sel = new Set(pre);
    const comBusca = opcoes.length > 12;
    const itemHTML = (o) => `<label class="escolha-item escolha-check" data-busca="${esc((o.label || "").toLowerCase())}">
        <input type="checkbox" value="${esc(o.value)}" ${sel.has(o.value) ? "checked" : ""} />
        <span class="escolha-item-txt">${esc(o.label)}${o.desc ? `<span class="escolha-item-desc">${esc(o.desc)}</span>` : ""}</span>
      </label>`;
    const ov = document.createElement("div");
    ov.className = "modal-overlay";
    ov.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <p class="modal-msg">${esc(msg)}</p>
        ${comBusca ? `<input type="search" class="escolha-busca busca-input u-mt-8" placeholder="Buscar…" aria-label="Buscar nas opções" />` : ""}
        <div class="modal-lista" style="display:flex;flex-direction:column;gap:6px;max-height:55dvh;overflow:auto;margin-top:8px">
          ${opcoes.map(itemHTML).join("")}
        </div>
        ${comBusca ? `<p class="escolha-vazia muted small u-mt-8" hidden>Nada encontrado.</p>` : ""}
        <div class="modal-acoes u-mt-12">
          <button class="btn btn-ghost" data-v="cancelar">Cancelar</button>
          <button class="btn btn-primary" data-v="confirmar">Confirmar<span class="escolha-n"></span></button>
        </div>
      </div>`;
    document.body.appendChild(ov);
    const soltarFoco = prenderFoco(ov);
    const fim = (v) => { soltarFoco(); fecharAnimado(ov); document.removeEventListener("keydown", onKey); resolve(v); };
    const onKey = (e) => { if (e.key === "Escape") fim(null); };
    document.addEventListener("keydown", onKey);
    const contadorEl = ov.querySelector(".escolha-n");
    const atualizarContador = () => { contadorEl.textContent = sel.size ? ` (${sel.size})` : ""; };
    atualizarContador();
    ov.querySelectorAll('input[type="checkbox"]').forEach((cb) =>
      cb.addEventListener("change", () => { if (cb.checked) sel.add(cb.value); else sel.delete(cb.value); atualizarContador(); })
    );
    const busca = ov.querySelector(".escolha-busca");
    if (busca) {
      const itens = [...ov.querySelectorAll(".escolha-item")];
      const semNada = ov.querySelector(".escolha-vazia");
      busca.addEventListener("input", () => {
        const t = busca.value.trim().toLowerCase();
        let n = 0;
        itens.forEach((b) => { const casa = !t || b.getAttribute("data-busca").includes(t); b.hidden = !casa; if (casa) n++; });
        if (semNada) semNada.hidden = n > 0;
      });
    }
    ov.addEventListener("click", (e) => {
      if (e.target === ov) return fim(null);
      const b = e.target.closest("[data-v]");
      if (!b) return;
      const v = b.getAttribute("data-v");
      if (v === "cancelar") fim(null);
      else if (v === "confirmar") fim([...sel]);
    });
  });
}

// JANELA modal genérica (premium) — reaproveita a casca/CSS do mapa mental (.mm-overlay/.mm-modal):
// fundo escurecido, cabeçalho com Tela cheia + Fechar, corpo rolável, Esc/clique-fora fecham.
// `corpoHTML` é o conteúdo; `aoMontar(janelaEl, fechar)` permite ligar listeners aos elementos
// internos (botões/inputs do formulário). Devolve { overlay, fechar }.
// A janela ja se anuncia pelo titulo do cabecalho, e varios formularios repetem exatamente o
// mesmo texto num <h3> logo abaixo ("Novo resumo" duas vezes em 20px). Some com a repeticao —
// e SO com ela: titulos que dizem outra coisa ("Revisar 3 erros antes de adicionar", "Editar
// flashcard") continuam, porque acrescentam informacao.
function tirarTituloRepetido(overlay, titulo) {
  const alvo = overlay.querySelector(".mm-corpo > h3:first-child, .mm-corpo > * > h3:first-child");
  if (alvo && alvo.textContent.trim() === String(titulo).trim()) alvo.remove();
}

// "Não sei a minha senha" — UMA explicação, usada tanto em Configurações quanto na tela de
// entrar do primeiro uso. Em janela (e não num expansível) porque são duas telas diferentes
// e porque empilhar acordeões no card de sincronização ficava pesado.
export function abrirAjudaSenha() {
  abrirJanela({
    titulo: "Não sei a minha senha",
    corpoHTML: `
      <p class="u-mt-0">A senha <b>cifra</b> os seus dados e <b>não é guardada por ninguém</b>: nem por nós, nem pelo serviço de nuvem. Por isso não existe "recuperar senha": sem ela, aquele cofre não abre.</p>
      <p><b>O que dá para fazer:</b></p>
      <ul>
        <li><b>Num aparelho que ainda está conectado</b>: abra <b>Configurações → Dados</b> e use o botão <b>Ver senha</b>. É o caminho mais direto: leia a senha ali e use no outro aparelho.</li>
        <li><b>Sem nenhum aparelho conectado</b>: traga os dados sem senha: no aparelho que tem os estudos, use <b>Backup completo</b>; leve o arquivo e use <b>Importar backup</b> no outro. Vem tudo, inclusive todos os seus concursos.</li>
        <li><b>Só quer voltar a sincronizar</b>, e os dados já estão neste aparelho: escolha uma <b>senha nova</b>. Ela cria um cofre novo com o que está aqui; o antigo fica para trás.</li>
      </ul>
      <p class="muted small">Dica para a próxima: ao conectar, preencha o campo <b>Dica</b>. Ela fica guardada neste aparelho e aparece na hora de reconectar.</p>`,
  });
}

// `tamanho` (02/12/2026, auditoria dos fluxos de criação): "sm" (520 px: ações rápidas, um campo
// ou dois), "md" (660 px: gerar e adicionar/importar) ou "lg" (1080 px: mapa, leitor, editor).
// F74 E1 (D-74n): «Tela cheia» das janelas só com o ícone (o nome vai no rótulo e na dica), no mesmo tamanho dos
// ícones do leitor. As duas janelas (a comum e a do mapa) usam este botão.
function botaoTelaCheiaJanela() {
  return `<button type="button" class="mm-ico mm-full" aria-label="Tela cheia" aria-pressed="false" data-tip="Tela cheia (Esc volta)">${icone("maximize")}</button>`;
}
function trocarTelaCheiaJanela(b, full) {
  b.innerHTML = icone(full ? "minimize" : "maximize");
  b.setAttribute("aria-label", full ? "Sair da tela cheia" : "Tela cheia");
  b.setAttribute("aria-pressed", String(full));
  b.setAttribute("data-tip", full ? "Voltar ao tamanho normal (Esc)" : "Tela cheia (Esc volta)");
}
// Janela pequena não oferece «Tela cheia» (nada a expandir).
export function abrirJanela({ titulo = "", corpoHTML = "", telaCheia = false, semTelaCheia = false, aoMontar, tamanho = "lg" } = {}) {
  if (tamanho === "sm") semTelaCheia = true;
  // Reabrir a MESMA janela (mesmo título) empilhava um segundo .mm-overlay por cima. O de
  // baixo continuava no DOM capturando os cliques, e os botões da janela visível paravam de
  // responder — sem nenhum sinal na tela. Janela de título diferente ainda pode empilhar
  // (há fluxos que abrem uma sobre a outra de propósito).
  const jaAberta = [...document.querySelectorAll(".mm-overlay")].find(
    (o) => (o.querySelector(".mm-titulo")?.textContent || "").trim() === String(titulo).trim()
  );
  if (jaAberta && titulo) {
    jaAberta.querySelector(".mm-corpo input:not([type=hidden]), .mm-corpo textarea")?.focus();
    return { overlay: jaAberta, fechar: () => jaAberta.querySelector(".mm-close")?.click() };
  }
  const overlay = document.createElement("div");
  overlay.className = "mm-overlay";
  overlay.innerHTML = `
    <div class="mm-modal mm-modal--${tamanho === "sm" || tamanho === "md" ? tamanho : "lg"}" role="dialog" aria-modal="true">
      <div class="mm-head">
        <b class="mm-titulo">${esc(titulo)}</b>
        <span class="spacer"></span>
        ${semTelaCheia ? "" : botaoTelaCheiaJanela()}
        ${botaoFechar("mm-close")}
      </div>
      <div class="mm-corpo">${corpoHTML}</div>
    </div>`;
  document.body.appendChild(overlay);
  tirarTituloRepetido(overlay, titulo);
  const soltarFoco = prenderFoco(overlay); // Fase 8: focus-trap (o autofocus abaixo refina o alvo)
  const fechar = () => { soltarFoco(); fecharAnimado(overlay); document.removeEventListener("keydown", onKey); };
  // F74 E1 (D-74n): na tela cheia, o Esc volta ao tamanho normal; o segundo Esc fecha (como no leitor).
  const onKey = (e) => { if (e.key !== "Escape") return; if (overlay.classList.contains("mm-overlay--full") && fullBtn) { e.stopPropagation(); fullBtn.click(); return; } fechar(); };
  overlay.addEventListener("click", (e) => { if (e.target === overlay) fechar(); });
  overlay.querySelector(".mm-close").addEventListener("click", fechar);
  const fullBtn = overlay.querySelector(".mm-full");
  if (fullBtn) fullBtn.addEventListener("click", () => {
    const modal = overlay.querySelector(".mm-modal");
    const full = modal.classList.toggle("mm-modal--full");
    overlay.classList.toggle("mm-overlay--full", full);
    trocarTelaCheiaJanela(fullBtn, full);
  });
  document.addEventListener("keydown", onKey);
  if (telaCheia && fullBtn) fullBtn.click();
  if (aoMontar) aoMontar(overlay, fechar);
  // Autofocus no 1º campo (poupa um clique), ou no campo que a janela marcou com `data-autofocus` (o que
  // falta preencher). Espera o render do fluxo, se houver.
  setTimeout(() => {
    const primeiro = overlay.querySelector(".mm-corpo [data-autofocus]") || overlay.querySelector(".mm-corpo input:not([type=hidden]):not([type=checkbox]):not([type=radio]), .mm-corpo textarea, .mm-corpo select");
    if (primeiro && document.body.contains(overlay)) primeiro.focus();
  }, 40);
  return { overlay, fechar };
}

// Dica de um botão de ARQUIVO. A frase "você também pode arrastar o arquivo aqui" só faz
// sentido com mouse — no celular não há arrastar-e-soltar de arquivo, e a instrução vira
// ruído (o balão aparece ao TOCAR no botão, então o usuário lê algo impossível bem na hora
// de agir). Uso: data-tip="${dicaArquivo("Importar de um PDF ou .txt.")}"
export function dicaArquivo(base) {
  const temMouse = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(hover: hover)").matches;
  return temMouse ? `${base} Você também pode arrastar o arquivo aqui.` : base;
}

// Arrastar-para-reordenar genérico. Torna cada item [data-drag-id] dentro de `container`
// arrastável; `onSoltar(dragId, alvoId)` é chamado ao soltar (insere o arrastado ANTES do alvo).
export function ligarArrastar(container, seletor, onSoltar) {
  if (!container) return;
  let dragId = null;
  container.querySelectorAll(seletor).forEach((el) => {
    el.setAttribute("draggable", "true");
    el.addEventListener("dragstart", (e) => {
      dragId = el.getAttribute("data-drag-id");
      e.dataTransfer.effectAllowed = "move";
      try { e.dataTransfer.setData("text/plain", dragId); } catch (_) {}
      el.classList.add("arrastando");
    });
    el.addEventListener("dragend", () => {
      dragId = null;
      el.classList.remove("arrastando");
      container.querySelectorAll(".drop-antes").forEach((z) => z.classList.remove("drop-antes"));
    });
    el.addEventListener("dragover", (e) => {
      const alvo = el.getAttribute("data-drag-id");
      if (!dragId || alvo === dragId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      el.classList.add("drop-antes");
    });
    el.addEventListener("dragleave", (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove("drop-antes"); });
    el.addEventListener("drop", (e) => {
      e.preventDefault();
      el.classList.remove("drop-antes");
      const alvo = el.getAttribute("data-drag-id");
      const id = dragId || (e.dataTransfer && e.dataTransfer.getData("text/plain"));
      if (id && alvo && id !== alvo) onSoltar(id, alvo);
      dragId = null;
    });
  });
}

// JANELA modal com FLUXO stateful (multi-passo): input → preview → aplicar.
// O `app.refresh()` da tela NÃO alcança a janela (ela vive em document.body, fora do
// root), então o fluxo guarda o próprio estado e re-renderiza só o corpo da janela.
//
// `render(corpo, { rerender, fechar })` é chamado a cada passo: preencha
// `corpo.innerHTML` e religue listeners de elementos (inputs/selects que leem estado
// ao vivo). Chame `rerender()` quando a ESTRUTURA mudar (mudou de passo, removeu item).
// NÃO chame `rerender()` a cada tecla digitada — você perde o foco; atualize o estado
// local no evento `input`/`change` e leia o DOM no momento da ação.
//
// `handlers({ rerender, fechar, corpo })` (opcional) devolve o mapa de [data-action];
// é ligado UMA vez por delegação no corpo (sobrevive aos rerenders, sem duplicar).
export function abrirJanelaFluxo({ titulo = "", telaCheia = false, render, handlers, tamanho = "lg", semTelaCheia = false } = {}) {
  return abrirJanela({
    titulo,
    telaCheia,
    tamanho,
    semTelaCheia,
    aoMontar: (overlay, fechar) => {
      const corpo = overlay.querySelector(".mm-corpo");
      // O render reescreve o corpo inteiro (innerHTML), então TODA rolagem se perde: marcar um
      // subtópico no meio de uma lista de 30 jogava a janela de volta ao topo a cada clique.
      // Guarda a rolagem do corpo e a de cada área rolável identificada por `data-rolagem`,
      // e devolve depois — quem re-renderiza não precisa saber disso.
      const rerender = () => {
        const y = corpo.scrollTop;
        const internas = new Map();
        corpo.querySelectorAll("[data-rolagem]").forEach((el) => internas.set(el.getAttribute("data-rolagem"), el.scrollTop));
        render(corpo, { rerender, fechar });
        tirarTituloRepetido(overlay, titulo);
        if (y) corpo.scrollTop = y;
        if (internas.size) corpo.querySelectorAll("[data-rolagem]").forEach((el) => {
          const v = internas.get(el.getAttribute("data-rolagem"));
          if (v) el.scrollTop = v;
        });
      };
      if (handlers) bindActions(corpo, handlers({ rerender, fechar, corpo }));
      rerender();
    },
  });
}

// Modal para pedir um NÚMERO (ex.: quantas questões/flashcards a IA deve gerar).
// Atalhos rápidos (1 clique) + campo para um valor personalizado. Resolve com o número
// (entre min e max) ou null se cancelar/fechar fora.
//
// Opção `nivel`: quando true, mostra também um seletor de nível (Fácil…Muito difícil)
// e a Promise resolve com { n, dificuldade } em vez de só o número (ou null se cancelar).
// Default `nivel:false` mantém o comportamento antigo (resolve só o número) — chamadas
// existentes NÃO mudam. `nivelPadrao` define o nível pré-selecionado ("medio").

export function pedirNumero(
  msg,
  { min = 1, max = 50, padrao = 5, presets = [3, 5, 10], rotuloOk = "Gerar", nivel = false, nivelPadrao = "medio", formato = false } = {}
) {
  // `formato` (questões): mostra «Múltipla escolha | Certo/Errado» e devolve { n, dificuldade,
  // formato: "mc"|"ce" }. Sem valor fixo, usa a última escolha da pessoa (fica no aparelho).
  const CHAVE_FMT = "mentor_formato_questao";
  let formatoSel = formato === "mc" || formato === "ce" ? formato : (() => { try { return localStorage.getItem(CHAVE_FMT) || "mc"; } catch { return "mc"; } })();
  const nivelInicial = normalizarDificuldade(nivelPadrao);
  return new Promise((resolve) => {
    const ov = document.createElement("div");
    ov.className = "modal-overlay";
    const blocoNivel = nivel
      ? `<div class="num-linha">Nível
          <div class="nivel-chips" role="group" aria-label="Nível de dificuldade">
            ${NIVEIS_DIFICULDADE.map((nv) => `<button type="button" class="chip${nv.v === nivelInicial ? " on" : ""}" data-nivel="${nv.v}" aria-pressed="${nv.v === nivelInicial}">${nv.rot}</button>`).join("")}
          </div>
        </div>`
      : "";
    const blocoFormato = formato
      ? `<div class="num-linha">Tipo
          <div class="nivel-chips" role="group" aria-label="Tipo de questão">
            <button type="button" class="chip${formatoSel === "mc" ? " on" : ""}" data-formato="mc" aria-pressed="${formatoSel === "mc"}">Múltipla escolha</button>
            <button type="button" class="chip${formatoSel === "ce" ? " on" : ""}" data-formato="ce" aria-pressed="${formatoSel === "ce"}">Certo/Errado</button>
          </div>
        </div>`
      : "";
    ov.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <p class="modal-msg">${esc(msg)}</p>
        ${blocoFormato}
        <div class="num-presets">${presets.map((p) => `<button class="btn btn-ghost btn-sm" data-preset="${p}">${p}</button>`).join("")}</div>
        <label class="num-linha">Quantidade <input class="num-input" type="number" min="${min}" max="${max}" value="${padrao}" /></label>
        ${blocoNivel}
        <div class="modal-acoes">
          <button class="btn btn-ghost" data-c="cancel">Cancelar</button>
          <button class="btn btn-primary" data-c="ok">${esc(rotuloOk)}</button>
        </div>
      </div>`;
    document.body.appendChild(ov);
    const soltarFoco = prenderFoco(ov); // Fase 8: focus-trap (o focus() abaixo leva ao campo)
    const input = ov.querySelector(".num-input");
    input.focus();
    input.select();
    let nivelSel = nivelInicial;
    const clamp = (v) => Math.max(min, Math.min(max, v));
    const ler = () => {
      const v = parseInt(input.value, 10);
      return isNaN(v) ? null : clamp(v);
    };
    // Quando nivel=true devolve {n, dificuldade}; senão só o número (retrocompatível).
    const empacotar = (n) => {
      if (formato) { try { localStorage.setItem(CHAVE_FMT, formatoSel); } catch { /* sem espaço */ } return { n, dificuldade: nivelSel, formato: formatoSel }; }
      return nivel ? { n, dificuldade: nivelSel } : n;
    };
    const fechar = (val) => { soltarFoco(); fecharAnimado(ov); resolve(val); };
    // Fase 8: Esc fecha com o foco em QUALQUER elemento do modal (antes, só no input).
    ov.addEventListener("keydown", (e) => { if (e.key === "Escape") fechar(null); });
    ov.addEventListener("click", (e) => {
      const fmt = e.target.closest("[data-formato]");
      if (fmt) {
        formatoSel = fmt.getAttribute("data-formato");
        ov.querySelectorAll("[data-formato]").forEach((c) => { const on = c === fmt; c.classList.toggle("on", on); c.setAttribute("aria-pressed", on ? "true" : "false"); });
        return;
      }
      const chip = e.target.closest("[data-nivel]");
      if (chip) {
        nivelSel = chip.getAttribute("data-nivel");
        ov.querySelectorAll("[data-nivel]").forEach((c) => {
          const on = c === chip;
          c.classList.toggle("on", on);
          c.setAttribute("aria-pressed", on ? "true" : "false");
        });
        return;
      }
      const preset = e.target.closest("[data-preset]");
      if (preset) return fechar(empacotar(clamp(parseInt(preset.getAttribute("data-preset"), 10))));
      const b = e.target.closest("[data-c]");
      if (!b && e.target !== ov) return;
      if (b && b.getAttribute("data-c") === "ok") {
        const v = ler();
        if (v) fechar(empacotar(v));
      } else fechar(null);
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { const v = ler(); if (v) fechar(empacotar(v)); }
    });
  });
}

// Modal para pedir um TEXTO (ex.: nome de uma aula, renomear disciplina/tópico).
// Mesmo padrão visual de pedirNumero/confirmar. Resolve com a string digitada (sem
// espaços nas pontas) ou null se cancelar/fechar fora/digitar vazio. Foco automático
// no campo; Enter confirma (em input simples), Esc cancela. `multilinha` usa textarea.
export function pedirTexto(msg, { valor = "", placeholder = "", rotuloOk = "Salvar", multilinha = false } = {}) {
  return new Promise((resolve) => {
    const ov = document.createElement("div");
    ov.className = "modal-overlay";
    const campo = multilinha
      ? `<textarea class="num-input" rows="6" placeholder="${esc(placeholder)}" style="width:100%;box-sizing:border-box;resize:vertical;min-height:120px">${esc(valor)}</textarea>`
      : `<input class="num-input" type="text" value="${esc(valor)}" placeholder="${esc(placeholder)}" style="width:100%;box-sizing:border-box" />`;
    ov.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <p class="modal-msg">${esc(msg)}</p>
        <label class="num-linha" style="display:block;width:100%">${campo}</label>
        <div class="modal-acoes">
          <button class="btn btn-ghost" data-c="cancel">Cancelar</button>
          <button class="btn btn-primary" data-c="ok">${esc(rotuloOk)}</button>
        </div>
      </div>`;
    document.body.appendChild(ov);
    const soltarFoco = prenderFoco(ov); // Fase 8: focus-trap (o focus() abaixo leva ao campo)
    const input = ov.querySelector(".num-input");
    input.focus();
    if (input.select) input.select();
    const ler = () => {
      const v = (input.value || "").trim();
      return v || null;
    };
    const fechar = (val) => { soltarFoco(); fecharAnimado(ov); resolve(val); };
    // Fase 8: Esc fecha com o foco em QUALQUER elemento do modal (antes, só no input).
    ov.addEventListener("keydown", (e) => { if (e.key === "Escape") fechar(null); });
    ov.addEventListener("click", (e) => {
      const b = e.target.closest("[data-c]");
      if (!b && e.target !== ov) return;
      if (b && b.getAttribute("data-c") === "ok") fechar(ler());
      else fechar(null);
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !multilinha) { e.preventDefault(); fechar(ler()); }
    });
  });
}

// Aviso de função que exige IA conectada. Mostrado quando o usuário clica num botão
// de geração (questões/flashcards/comentário/correção de mérito) sem IA configurada.
// Some quando uma IA for conectada (Configurações). Retorna sempre (não bloqueia).
export function avisoIA(app, oQue = "Esta função") {
  const ov = document.createElement("div");
  ov.className = "modal-overlay";
  ov.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true">
      <p class="modal-msg">${icone("bot")} <b>${esc(oQue)}</b> usa inteligência artificial.</p>
      <p class="muted">Conecte uma IA em Configurações (o Google Gemini tem chave grátis) para liberar esta função.</p>
      <div class="modal-acoes">
        <button class="btn btn-ghost" data-c="cancel">Agora não</button>
        <button class="btn btn-primary" data-c="ir">Ir para Configurações</button>
      </div>
    </div>`;
  document.body.appendChild(ov);
  const soltarFoco = prenderFoco(ov); // Fase 8: focus-trap
  const fechar = (ir) => {
    soltarFoco();
    fecharAnimado(ov);
    if (ir && app && app.navigate) app.navigate("config");
  };
  // Fase 8: Esc fecha (este modal não tinha saída por teclado).
  ov.addEventListener("keydown", (e) => { if (e.key === "Escape") fechar(false); });
  ov.addEventListener("click", (e) => {
    const b = e.target.closest("[data-c]");
    if (!b && e.target !== ov) return;
    fechar(!!(b && b.getAttribute("data-c") === "ir"));
  });
}

// Arrastar-e-soltar: liga uma zona (por padrão, o cartão que contém o input) para
// receber arquivos arrastados. Ao soltar, injeta os arquivos NO PRÓPRIO input file e
// dispara o evento 'change' — reaproveitando o handler já existente da tela, sem
// duplicar lógica. Mostra realce visual enquanto o arquivo está sobre a zona.
export function ligarDropZone(inputEl, opts = {}) {
  if (!inputEl) return;
  const zona = opts.zona || inputEl.closest(".card") || inputEl.parentElement;
  if (!zona || zona.__dropLigado) return;
  zona.__dropLigado = true;
  zona.classList.add("dropzone");
  const prevent = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };
  const realce = (on) => zona.classList.toggle("dropzone-ativa", on);
  let dentro = 0;
  zona.addEventListener("dragenter", (e) => {
    prevent(e);
    dentro++;
    realce(true);
  });
  zona.addEventListener("dragover", (e) => {
    prevent(e);
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
  });
  zona.addEventListener("dragleave", (e) => {
    prevent(e);
    if (--dentro <= 0) realce(false);
  });
  zona.addEventListener("drop", (e) => {
    prevent(e);
    dentro = 0;
    realce(false);
    const arquivos = e.dataTransfer && e.dataTransfer.files;
    if (!arquivos || !arquivos.length) return;
    const dt = new DataTransfer();
    for (const f of arquivos) {
      dt.items.add(f);
      if (!opts.multiplos) break; // os handlers atuais usam files[0]
    }
    inputEl.files = dt.files;
    inputEl.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

// Exibe a explicação da IA com DOIS modos. Aceita string (legado/comentário manual) ou
// Markdown leve → HTML limpo. Renderiza o que a IA costuma devolver para NUNCA vazar marcação
// crua ("###", "**", "- ", "1.", "`código`", "---") na cara do usuário. Escapa antes (seguro).
// Inline: **negrito**, *itálico*, `código`. Bloco: # títulos, listas - • * e 1./1), régua ---.
// É o renderizador ÚNICO de resposta de IA no app (chat, explicações, correção, recall, mentor…).
// md() mora em src/md.js (puro, testável no Node); reexportado aqui para quem já o importa de ui.js.
export { md };

// objeto { resumido, detalhado }: mostra o resumido e oferece o detalhado (item a item)
// em "ver explicação detalhada". O usuário lê o nível que quiser. Passa por md() → sem markdown cru.
export function explicacaoIAHTML(c, selo = "amarelo") {
  if (!c) return "";
  if (typeof c === "string") return c.trim() ? `<div class="ia-comentario">${seloBadge(selo)}<div class="ia-coment-resumo">${md(c)}</div></div>` : "";
  const resumido = (c.resumido || "").trim();
  const detalhado = (c.detalhado || "").trim();
  // Frente 63 (C2/C3): só o formato v2 ÍNTEGRO ganha as camadas. String, objeto antigo e objeto misto (h não
  // confere) desenham como antes: a explicação antiga não ganha uma origem que nunca foi conferida.
  const v2 = explicacaoV2(c);
  const complemento = v2 ? String(c.complemento || "").trim() : "";
  if (!resumido && !detalhado && !complemento) return "";
  const nota = v2 && c.base === "geral" ? `<div class="ia-coment-base">Sem trecho do material: explicação com o conhecimento geral da IA.</div>` : "";
  const blocoCompl = complemento ? `<blockquote class="rt-complemento">${md(complemento)}</blockquote>` : "";
  const detCorpo = `${detalhado && resumido ? md(detalhado) : ""}${blocoCompl}`;
  return `<div class="ia-comentario">${seloBadge(selo)}${nota}
    <div class="ia-coment-resumo">${md(resumido || detalhado)}</div>
    ${detCorpo ? `<details class="ia-coment-det"><summary>Ver explicação detalhada</summary><div class="ia-coment-det-corpo">${detCorpo}</div></details>` : ""}
  </div>`;
}

// --- Mapa mental: árvore recolhível (indentada) num overlay ---
function mmRamoHTML(ramo, nivel, recordar = false) {
  const filhos = Array.isArray(ramo.ramos) ? ramo.ramos : [];
  if (!filhos.length) return `<li class="mm-folha">${esc(ramo.titulo)}</li>`;
  return `<li><details ${nivel <= 1 && !recordar ? "open" : ""}><summary>${esc(ramo.titulo)}${recordar ? `<span class="mm-rec-n">${filhos.length} ${filhos.length === 1 ? "item" : "itens"}</span>` : ""}</summary><ul>${filhos.map((f) => mmRamoHTML(f, nivel + 1, recordar)).join("")}</ul></details></li>`;
}
// F74 E9: `recordar` fecha todos os ramos (menos a raiz) e diz quantos itens há em cada: o aluno tenta lembrar e abre.
export function mapaMentalArvoreHTML(arv, { recordar = false } = {}) {
  return `<ul class="mm-arvore"><li><details open><summary class="mm-raiz-tit">${esc((arv && arv.titulo) || "Mapa mental")}</summary><ul>${((arv && arv.ramos) || []).map((r) => mmRamoHTML(r, 1, recordar)).join("")}</ul></details></li></ul>`;
}
// Abre o mapa mental num overlay. Opções:
//  onRemover()        → habilita "Remover".
//  onSalvarObs(texto) → salva a observação/comentário do usuário.
//  acoes: [{label, fn}] → botões extras (ex.: gerar flashcards/questões a partir do mapa).
// `original` = { imgData, pdfData } já carregado de fora do estado (store.binarioMapa).
// O binário não mora mais no objeto do mapa: quem abre o visualizador é que o busca.
export function abrirMapaMental(mapa, { onRemover, onSalvarObs, onSalvarArvore, acoes, editar, original } = {}) {
  let arv = mapa.arvore || mapa;
  const lista = Array.isArray(acoes) ? acoes : [];
  // Fase 2 (híbrido): se o mapa foi importado de imagem/PDF, dá para ver o ORIGINAL visual.
  const bin = original || { imgData: mapa.imgData, pdfData: mapa.pdfData };
  const temOriginal = !!((bin.imgData || bin.pdfData) && !mapa.binarioDescartado);
  const originalHTML = bin.imgData
    ? `<img src="${bin.imgData}" alt="Mapa original" style="max-width:100%;display:block;margin:0 auto"/>`
    : bin.pdfData
    ? `<iframe src="${bin.pdfData}" style="width:100%;height:70vh;border:0"></iframe>`
    : "";
  const overlay = document.createElement("div");
  overlay.className = "mm-overlay";
  overlay.innerHTML =
    `<div class="mm-modal" role="dialog" aria-modal="true">
      <div class="mm-head"><b class="mm-titulo">${esc(mapa.titulo || arv.titulo || "Mapa mental")}</b><span class="spacer"></span>
        <div class="mm-tabs" role="tablist">
          <button class="mm-tab mm-v-mapa is-active" data-tip="Ver como diagrama (mapa visual).">${icone("map")} Mapa</button>
          <button class="mm-tab mm-v-lista" data-tip="Ver como lista (árvore de texto).">${icone("file-text")} Lista</button>
          ${onSalvarArvore ? `<button class="mm-tab mm-edit-btn" data-tip="Editar a árvore: renomear, adicionar e remover ramos.">${icone("square-pen")} Editar</button>` : ""}
          ${temOriginal ? `<button class="mm-tab mm-v-orig" data-tip="Ver a imagem/PDF original importado.">${icone("image")} Original</button>` : ""}
        </div>
        ${botaoTelaCheiaJanela()}
        <button type="button" class="mm-ico mm-print" aria-label="Imprimir" data-tip="Imprimir ou salvar em PDF">${icone("printer")}</button>
        ${lista.length || onRemover ? `<details class="doc-mais mm-mais">
          <summary class="mm-ico" aria-label="Mais ações do mapa">${icone("ellipsis")}</summary>
          <div class="doc-mais-pop" role="menu">
            ${lista.map((a, i) => `<button type="button" class="menu-item mm-acao-menu" role="menuitem" data-i="${i}">${a.menuIco ? `<span class="menu-ico">${icone(a.menuIco)}</span> ` : ""}${esc(a.label)}${a.ia ? ` <span class="menu-ia" aria-hidden="true">✦</span>` : ""}</button>`).join("")}
            ${onRemover ? `${lista.length ? `<div class="menu-sep" role="separator"></div>` : ""}<button type="button" class="menu-item menu-item-danger mm-del" role="menuitem"><span class="menu-ico">${icone("trash-2")}</span> Remover o mapa</button>` : ""}
          </div>
        </details>` : ""}
        ${botaoFechar("mm-close")}
      </div>
      <div class="mm-corpo">
        <div class="mm-visual"><svg class="mm-svg" style="width:100%;height:62vh;display:block"></svg>
          <div class="mm-ctrls">
            <button class="mm-ctrl mm-toggleall" data-tip="Recolher tudo">${icone("chevron-up")}</button>
            <span class="mm-ctrl-sep"></span>
            <button class="mm-ctrl mm-zoom-in" data-tip="Aumentar zoom">${icone("plus")}</button>
            <span class="mm-zoom-lbl">100%</span>
            <button class="mm-ctrl mm-zoom-out" data-tip="Diminuir zoom">${icone("minus")}</button>
            <span class="mm-ctrl-sep"></span>
            <button class="mm-ctrl mm-fit" data-tip="Ajustar à tela">${icone("expand")}</button>
            <button class="mm-ctrl mm-png" data-tip="Baixar (PNG ou PDF)">${icone("download")}</button>
          </div>
        </div>
        <div class="mm-arvore" hidden>${mapaMentalArvoreHTML(arv)}</div>
        ${temOriginal ? `<div class="mm-original" hidden>${originalHTML}</div>` : ""}
        ${lista.some((a) => !a.soMenu) ? `<div class="mm-acoes">${lista.map((a, i) => a.soMenu ? "" : `<button class="btn ${a.principal ? "btn-primary" : a.ia ? "btn-ghost" : "btn-soft"} btn-sm mm-acao${a.ia ? " mm-acao-ia" : ""}" data-i="${i}">${a.ico ? icone(a.ico) + " " : ""}${esc(a.label)}${a.ia ? ` <span class="menu-ia" aria-hidden="true">✦</span>` : ""}</button>`).join("")}</div>` : ""}
        ${onSalvarObs ? `<div class="mm-obs">
          <label class="muted small">${icone("notebook-pen")} Observação / comentário</label>
          <textarea class="mm-obs-txt" rows="2" placeholder="Suas anotações sobre este mapa…">${esc(mapa.observacao || "")}</textarea>
          <button class="lnk mm-obs-salvar">salvar observação</button>
        </div>` : ""}
      </div>
    </div>`;
  document.body.appendChild(overlay);
  const soltarFoco = prenderFoco(overlay); // Fase 8: focus-trap do overlay do mapa
  const fechar = () => { soltarFoco(); fecharAnimado(overlay); document.removeEventListener("keydown", onKey); };
  // Esc não fecha durante a edição. F74 E1: na tela cheia, o primeiro Esc volta ao tamanho normal.
  // F74 E9: com outra janela aberta por cima (explicar o ramo, completar), o Esc fecha só a de cima.
  const onKey = (e) => { if (e.key !== "Escape" || work) return; const ovs = document.querySelectorAll(".mm-overlay, .modal-overlay"); if (ovs.length && ovs[ovs.length - 1] !== overlay) return; const fb = overlay.querySelector(".mm-full"); if (overlay.classList.contains("mm-overlay--full") && fb) { e.stopPropagation(); fb.click(); return; } fechar(); };
  overlay.addEventListener("click", (e) => { if (e.target === overlay && !work) fechar(); });
  overlay.querySelector(".mm-close").addEventListener("click", fechar);
  const arvEl = overlay.querySelector(".mm-arvore");
  const secVisual = overlay.querySelector(".mm-visual");
  const secOrig = overlay.querySelector(".mm-original");
  // Exportar/imprimir SEMPRE em tema claro (fundo branco, texto escuro): legível no papel e
  // econômico. O export estático é offscreen (não depende do zoom/pan da tela).
  const tituloMapa = () => `Mapa mental: ${mapa.titulo || arv.titulo || ""}`;
  async function svgExportMapa() {
    const { exportStaticSVG } = await import("./mm-tree.js");
    return exportStaticSVG(arv, { tema: "claro", collapsed: mmCollapsed });
  }
  // Impressão do mapa via IFRAME OCULTO contendo SÓ o título + o mapa. À prova de balas: não
  // depende de @media print nem do estado da tela; imprime exatamente esse documento isolado
  // (paisagem, 1 página). Imune a "window.print mudo" (usa o print do próprio iframe).
  async function imprimirMapa() {
    let ifr = null;
    try {
      const { svg, bw, bh } = await svgExportMapa();
      const ar = bw / Math.max(bh, 1);
      const availW = 275, availH = 175; // A4 paisagem útil (título é pequeno)
      let dw = availW, dh = availW / ar;
      if (dh > availH) { dh = availH; dw = availH * ar; }
      svg.setAttribute("width", dw.toFixed(1) + "mm");
      svg.setAttribute("height", dh.toFixed(1) + "mm");
      const t = esc(tituloMapa());
      const doc = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${t}</title>` +
        `<style>@page{size:landscape;margin:8mm}html,body{margin:0;background:#fff}` +
        `body{font-family:system-ui,-apple-system,Arial,sans-serif;text-align:center;color:#0f172a}` +
        `h1{font-size:15px;font-weight:700;margin:0 0 1px}.sub{font-size:9.5px;color:#64748b;margin:0 0 6px}` +
        `svg{display:block;margin:0 auto;max-width:100%}</style></head>` +
        `<body><h1>${t}</h1><div class="sub">Mentor Concurso</div>${svg.outerHTML}</body></html>`;
      ifr = document.createElement("iframe");
      ifr.setAttribute("aria-hidden", "true");
      ifr.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;opacity:0;border:0;pointer-events:none;";
      document.body.appendChild(ifr);
      // document.write (same-origin) é imune a CSP/Trusted-Types de srcdoc.
      const idoc = ifr.contentDocument || ifr.contentWindow.document;
      idoc.open(); idoc.write(doc); idoc.close();
      const imprimirIframe = () => {
        try { ifr.contentWindow.focus(); ifr.contentWindow.print(); } catch (_) {}
        setTimeout(() => { try { ifr.remove(); } catch (_) {} }, 3000);
      };
      // conteúdo é inline (SVG), então já está pronto; pequeno atraso garante o layout
      setTimeout(imprimirIframe, 200);
    } catch (e) {
      try { console.error(e); } catch (_) {}
      if (ifr) { try { ifr.remove(); } catch (_) {} }
      toast("Não consegui preparar a impressão do mapa.", "erro");
    }
  }
  async function baixarMapaPNG() {
    const { svg, bw, bh } = await svgExportMapa();
    const scale = 2;
    svg.setAttribute("width", bw); svg.setAttribute("height", bh);
    const xml = new XMLSerializer().serializeToString(svg);
    const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const cv = document.createElement("canvas");
    cv.width = Math.round(bw * scale); cv.height = Math.round(bh * scale);
    const ctx = cv.getContext("2d"); ctx.scale(scale, scale); ctx.drawImage(img, 0, 0);
    const blob = await new Promise((res) => cv.toBlob(res, "image/png"));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const nome = `mapa-mental-${(mapa.titulo || arv.titulo || "mapa").replace(/[^\w\-]+/g, "_").slice(0, 40)}.png`;
    await baixarArquivo(nome, bytes, "image/png"); // caixa de salvar nativa no desktop; download no navegador
  }
  async function baixarMapa() {
    const fmt = await escolher("Baixar o mapa como:", [
      { value: "png", label: "Imagem PNG", cls: "btn-primary" },
      { value: "pdf", label: "PDF (abre a impressão → Salvar como PDF)" },
    ]);
    if (!fmt) return;
    if (fmt === "pdf") return imprimirMapa();
    try { await baixarMapaPNG(); } catch (e) { try { console.error(e); } catch (_) {} toast("Não consegui gerar a imagem.", "erro"); }
  }
  overlay.querySelector(".mm-print").addEventListener("click", imprimirMapa);

  // ---- Visões: diagrama (tidy-tree próprio, carregado sob demanda) · lista · original ----
  let mmRendered = false;
  let mmInstance = null;
  const mmCollapsed = new Set(); // estado de recolhimento persistido entre re-renders
  let mmTodoExpandido = true;
  const zoomLbl = overlay.querySelector(".mm-zoom-lbl");
  const toggleBtn = overlay.querySelector(".mm-toggleall");
  async function renderVisual() {
    const svg = overlay.querySelector(".mm-svg");
    if (!svg) return;
    try {
      const { renderTidyTree } = await import("./mm-tree.js");
      const tema = document.documentElement.getAttribute("data-tema") === "escuro" ? "escuro" : "claro";
      if (mmInstance && mmInstance.destroy) mmInstance.destroy();
      mmInstance = renderTidyTree(svg, arv, {
        tema,
        collapsed: mmCollapsed,
        onZoom: (k) => { if (zoomLbl) zoomLbl.textContent = Math.round(k * 100) + "%"; },
        onToggleAll: (todoExp) => {
          mmTodoExpandido = todoExp;
          if (toggleBtn) {
            toggleBtn.innerHTML = todoExp ? icone("chevron-up") : icone("chevron-down");
            toggleBtn.setAttribute("data-tip", todoExp ? "Recolher tudo" : "Expandir tudo");
          }
        },
      });
      mmRendered = true;
    } catch (e) {
      try { console.error(e); } catch (_) {}
      secVisual.innerHTML = `<div class="muted small" style="padding:14px">Não foi possível desenhar o diagrama agora. Use Lista.</div>`;
    }
  }
  // Controles do diagrama (zoom/ajustar/expandir-recolher/PNG)
  overlay.querySelector(".mm-zoom-in")?.addEventListener("click", () => mmInstance?.zoomIn());
  overlay.querySelector(".mm-zoom-out")?.addEventListener("click", () => mmInstance?.zoomOut());
  overlay.querySelector(".mm-fit")?.addEventListener("click", () => mmInstance?.fit());
  if (toggleBtn) toggleBtn.addEventListener("click", () => { if (mmTodoExpandido) mmInstance?.collapseAll(); else mmInstance?.expandAll(); });
  overlay.querySelector(".mm-png")?.addEventListener("click", baixarMapa); // menu PNG/PDF
  // marca a aba ativa (segmented control) conforme a visão atual
  const abaPorVista = { visual: ".mm-v-mapa", lista: ".mm-v-lista", original: ".mm-v-orig" };
  const setAba = (sel) => overlay.querySelectorAll(".mm-tab").forEach((b) => b.classList.toggle("is-active", sel != null && b.matches(sel)));
  const vista = (nome) => {
    secVisual.toggleAttribute("hidden", nome !== "visual");
    arvEl.toggleAttribute("hidden", nome !== "lista");
    if (secOrig) secOrig.toggleAttribute("hidden", nome !== "original");
    if (nome === "visual" && !mmRendered) renderVisual();
    if (!work) setAba(abaPorVista[nome]); // em edição, a aba ativa é "Editar" (tratada à parte)
  };
  overlay.querySelector(".mm-v-mapa").addEventListener("click", () => { if (!work) vista("visual"); });
  overlay.querySelector(".mm-v-lista").addEventListener("click", () => { if (!work) vista("lista"); });
  const vOrig = overlay.querySelector(".mm-v-orig");
  if (vOrig) vOrig.addEventListener("click", () => { if (!work) vista("original"); });
  const fullBtn = overlay.querySelector(".mm-full");
  if (fullBtn) fullBtn.addEventListener("click", () => {
    const modal = overlay.querySelector(".mm-modal");
    const full = modal.classList.toggle("mm-modal--full");
    overlay.classList.toggle("mm-overlay--full", full);
    trocarTelaCheiaJanela(fullBtn, full);
    if (mmInstance) setTimeout(() => { try { mmInstance.fit(); } catch (_) {} }, 80); // re-ajusta o diagrama ao novo tamanho
  });

  // ---- Edição da árvore (Fase 3): renomear/adicionar/remover nós; salva via onSalvarArvore ----
  let work = null; // cópia de trabalho durante a edição (null = modo leitura)
  if (onSalvarArvore) {
    const clone = (o) => JSON.parse(JSON.stringify(o || { titulo: "", ramos: [] }));
    const nodeByPath = (a, path) => { let n = a; for (const i of path.split(".").map(Number)) n = n.ramos[i]; return n; };
    const parentInfo = (a, path) => { const idx = path.split(".").map(Number); const last = idx.pop(); let p = a; for (const i of idx) p = p.ramos[i]; return { parent: p, last }; };
    const treeEditHTML = (ramos, prefix) => {
      if (!ramos || !ramos.length) return "";
      return `<ul class="mm-edit-ul">${ramos.map((r, i) => {
        const path = prefix === "" ? String(i) : prefix + "." + i;
        return `<li><span class="mm-edit-row">
            <input class="mm-edit-titulo" data-path="${path}" value="${esc(r.titulo)}" />
            <button class="lnk mm-edit-add" data-path="${path}" data-tip="Adicionar sub-ramo">${icone("plus")}</button>
            <button class="lnk lnk-danger mm-edit-del" data-path="${path}" data-tip="Remover este ramo">${icone("x")}</button>
          </span>${treeEditHTML(r.ramos, path)}</li>`;
      }).join("")}</ul>`;
    };
    const renderEdit = () => {
      arvEl.innerHTML = `<div class="mm-edit">
        <label class="muted small">Tema central</label>
        <input class="mm-edit-root" value="${esc(work.titulo || "")}" placeholder="Tema central do mapa" />
        ${treeEditHTML(work.ramos, "")}
        <div class="barra-acoes u-mt-8">
          <button class="btn btn-soft btn-sm mm-edit-addraiz">Adicionar ramo principal</button>
          <span class="spacer"></span>
          <button class="btn btn-sm mm-edit-cancelar">Cancelar</button>
          <button class="btn btn-primary btn-sm mm-edit-salvar">Salvar</button>
        </div>`;
    };
    const sairEdit = () => { work = null; arvEl.innerHTML = mapaMentalArvoreHTML(arv); setAba(".mm-v-lista"); };
    const editBtn = overlay.querySelector(".mm-edit-btn");
    if (editBtn) editBtn.addEventListener("click", () => { if (work) return; vista("lista"); work = clone(arv); renderEdit(); setAba(".mm-edit-btn"); });
    arvEl.addEventListener("input", (e) => {
      if (!work) return;
      const t = e.target;
      if (t.classList.contains("mm-edit-root")) work.titulo = t.value;
      else if (t.classList.contains("mm-edit-titulo")) { const n = nodeByPath(work, t.getAttribute("data-path")); if (n) n.titulo = t.value; }
    });
    arvEl.addEventListener("click", (e) => {
      if (!work) return;
      const b = e.target.closest("button");
      if (!b) return;
      if (b.classList.contains("mm-edit-add")) { const n = nodeByPath(work, b.getAttribute("data-path")); n.ramos = n.ramos || []; n.ramos.push({ titulo: "Novo ramo", ramos: [] }); renderEdit(); }
      else if (b.classList.contains("mm-edit-del")) { const { parent, last } = parentInfo(work, b.getAttribute("data-path")); parent.ramos.splice(last, 1); renderEdit(); }
      else if (b.classList.contains("mm-edit-addraiz")) { work.ramos = work.ramos || []; work.ramos.push({ titulo: "Novo ramo", ramos: [] }); renderEdit(); }
      else if (b.classList.contains("mm-edit-cancelar")) { sairEdit(); }
      else if (b.classList.contains("mm-edit-salvar")) {
        const limpar = (rs) => (rs || []).map((r) => ({ titulo: (r.titulo || "").trim(), ramos: limpar(r.ramos) })).filter((r) => r.titulo);
        const nova = { titulo: (work.titulo || "").trim() || "Mapa mental", ramos: limpar(work.ramos) };
        onSalvarArvore(nova);
        arv = nova;
        overlay.querySelector(".mm-titulo").innerHTML = esc(nova.titulo);
        sairEdit();
        mmRendered = false; // árvore mudou → redesenha o diagrama
        vista("visual");
      }
    });
    if (editar) { vista("lista"); work = clone(arv); renderEdit(); setAba(".mm-edit-btn"); }
  }

  if (!work) vista("visual"); // vista inicial = diagrama (markmap), exceto se abriu em edição

  const del = overlay.querySelector(".mm-del");
  if (del && onRemover) del.addEventListener("click", () => { onRemover(); fechar(); });
  // F74 E1: as ações do mapa também no ··· do cabeçalho (a barra de baixo some na tela cheia).
  // F74 E9: a ação recebe o contexto da janela (fechar, a árvore atual e o modo de recordação).
  const ctxAcao = {
    overlay, fechar, arvore: () => arv,
    recordar: () => {
      if (work) return;
      const host = overlay.querySelector(".mm-corpo > .mm-arvore");
      if (!host) return;
      host.innerHTML = `<div class="mm-rec-aviso">${icone("eye-off")} <span><b>Recordação:</b> antes de abrir cada ramo, tente lembrar o que há nele. O número diz quantos itens são.</span> <button type="button" class="lnk mm-rec-sair">Mostrar tudo</button></div>${mapaMentalArvoreHTML(arv, { recordar: true })}`;
      host.classList.add("mm-recordando");
      host.querySelector(".mm-rec-sair").addEventListener("click", () => { host.classList.remove("mm-recordando"); host.innerHTML = mapaMentalArvoreHTML(arv); });
      vista("lista");
    },
  };
  overlay.querySelectorAll(".mm-acao-menu").forEach((b) => b.addEventListener("click", () => {
    b.closest("details")?.removeAttribute("open");
    const a = lista[+b.getAttribute("data-i")]; if (a && a.fn) a.fn(ctxAcao);
  }));
  overlay.querySelectorAll(".mm-acao").forEach((b) =>
    b.addEventListener("click", () => { const a = lista[+b.getAttribute("data-i")]; if (a && a.fn) a.fn(ctxAcao); })
  );
  const obsSalvar = overlay.querySelector(".mm-obs-salvar");
  if (obsSalvar && onSalvarObs) obsSalvar.addEventListener("click", () => {
    onSalvarObs(overlay.querySelector(".mm-obs-txt").value);
    obsSalvar.innerHTML = `${icone("check")} salvo`;
    setTimeout(() => { obsSalvar.textContent = "salvar observação"; }, 1500);
  });
  document.addEventListener("keydown", onKey);
  return overlay;
}

// fonte (opcional): { tipo, titulo } indicando DE QUAL material/conteúdo veio.
// `compacto`: mostra só o ícone do selo (a origem completa fica no tooltip). Usado em
// tabelas densas (ex.: "todos os flashcards") para a coluna Origem não estourar a largura.
export function seloBadge(tipo, fonte, { compacto = false } = {}) {
  const s = SELO[tipo] || SELO.amarelo;
  let texto;
  if (fonte && fonte.titulo) {
    const ref = fonte.titulo.length > 32 ? fonte.titulo.slice(0, 32) + "…" : fonte.titulo;
    if (tipo === "verde") texto = `Fonte: ${ref}`;
    else if (tipo === "amarelo") texto = `IA. Fonte: ${ref}`;
    else if (tipo === "oficial") texto = `Prova: ${ref}`;
    else texto = s.rotulo;
  } else {
    texto = s.rotulo;
  }
  const pag = fonte && Array.isArray(fonte.paginas) ? ` (p.${fonte.paginas[0]} a ${fonte.paginas[1]})` : "";
  const tipFull = fonte && fonte.titulo ? `${s.rotulo} · ${fonte.titulo}${pag}` : s.rotulo;
  // O selo de IA (amarelo) recebe a borda-gradiente da marca (chip-ia): assinatura visual
  // coerente com o orb e o botão de IA.
  const ia = tipo === "amarelo" ? " chip-ia" : "";
  if (compacto) return `<span class="selo selo-${tipo}${ia} selo-compacto" data-tip="${esc(tipFull)}">${icone(s.icone)}</span>`;
  return `<span class="selo selo-${tipo}${ia}" data-tip="${esc(tipFull)}">${icone(s.icone)} ${esc(texto)}</span>`;
}

// Salva um arquivo (bytes) escolhendo o caminho. No app DESKTOP (Tauri) usa a CAIXA DE SALVAR
// NATIVA (comando Rust save_bytes) — o <a download> nem sempre abre diálogo no webview. No
// navegador (ou se o nativo falhar), cai no <a download> com Blob URL. Retorna false se o
// usuário cancelar o diálogo nativo.
export async function baixarArquivo(nome, bytes, mime) {
  const ehTauri = typeof window !== "undefined" && (!!window.__TAURI_INTERNALS__ || !!window.__TAURI__);
  if (ehTauri) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      let bin = "";
      const CH = 0x8000; // fatia p/ não estourar o argumento do fromCharCode
      for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
      const salvo = await invoke("save_bytes", { name: nome, data: btoa(bin) });
      return salvo !== null; // null = cancelou
    } catch (e) { try { console.warn("[baixar] save nativo indisponível; usando download do navegador", e); } catch (_) {} }
  }
  const blob = new Blob([bytes], { type: mime || "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return true;
}

// Impressão: monta uma área limpa (#print-area) e dispara window.print().
// @media print mostra só essa área e esconde o app — funciona no navegador e no Tauri.
// opts.cls: classe extra no #print-area (ex.: "pa-mapa" p/ encaixar o diagrama em 1 página).
// opts.landscape: força orientação paisagem (mapas largos cabem inteiros).
export function imprimir(titulo, htmlInterno, opts = {}) {
  let area = document.getElementById("print-area");
  if (!area) {
    area = document.createElement("div");
    area.id = "print-area";
    document.body.appendChild(area);
  }
  area.className = opts.cls || ""; // reseta a cada impressão (não vaza entre mapa e listas)
  const quando = new Date().toLocaleString("pt-BR");
  area.innerHTML = `<h1>${esc(titulo)}</h1><div class="print-cabec">Mentor Concurso · impresso em ${esc(quando)}</div>${htmlInterno}`;
  // Remove qualquer @page pendente de uma impressão anterior (senão a orientação paisagem do
  // mapa poderia "vazar" para uma impressão de lista disparada logo em seguida).
  document.getElementById("mm-print-page")?.remove();
  let pageStyle = null;
  if (opts.landscape) {
    pageStyle = document.createElement("style");
    pageStyle.id = "mm-print-page";
    pageStyle.textContent = "@page { size: landscape; margin: 10mm; }";
    document.head.appendChild(pageStyle);
  }
  // Papel é sempre branco: no tema escuro, os textos e gráficos sairiam claros sobre o branco.
  // Imprime com as cores do tema claro e volta ao tema do usuário depois (v0.31).
  // `opts.temaOriginal`: quem já trocou o tema antes de montar o HTML (para medir as cores dos
  // gráficos no claro) informa qual era, para ele ser restaurado aqui.
  const docEl = document.documentElement;
  const temaOriginal = opts.temaOriginal || docEl.getAttribute("data-tema");
  let temaTrocado = temaOriginal === "escuro";
  if (temaTrocado) docEl.setAttribute("data-tema", "claro");
  const limpar = () => {
    if (pageStyle) { pageStyle.remove(); pageStyle = null; }
    if (temaTrocado) { temaTrocado = false; docEl.setAttribute("data-tema", temaOriginal); }
    window.removeEventListener("afterprint", limpar);
  };
  window.addEventListener("afterprint", limpar);
  // Etapa 3: as fórmulas do que vai ser impresso são desenhadas ANTES de abrir a impressão
  // (sem fórmula, nada do KaTeX é carregado e a impressão sai na hora, como antes).
  const imprimirJa = () => { window.print(); setTimeout(limpar, 1500); }; // fallback caso afterprint não dispare
  if (area.querySelector(".rt-math[data-tex], .rt-math-block[data-tex]")) {
    import("./matematica.js").then((m) => m.hidratarMat(area)).catch(() => {}).then(imprimirJa);
  } else imprimirJa();
}

// Modal de OPÇÕES DE IMPRESSÃO (reusado pelos botões "Imprimir" de cabeçalho): cada grupo
// vira um conjunto de radios. `grupos` = [{ key, label, opcoes:[{v, rot}], def }].
// Resolve com um objeto { [key]: v } ao clicar Imprimir, ou null se cancelar/fechar.
export function opcoesImpressao(titulo, grupos) {
  return new Promise((resolve) => {
    const ov = document.createElement("div");
    ov.className = "modal-overlay";
    ov.innerHTML = `
      <div class="modal op-impressao" role="dialog" aria-modal="true">
        <p class="modal-msg">${esc(titulo)}</p>
        ${grupos
          .map(
            (g) => `<div class="op-grupo">
          <span class="op-grupo-lbl">${esc(g.label)}</span>
          <div class="op-opcoes">${g.opcoes
            .map((o) => `<label class="op-radio"><input type="radio" name="op-${esc(g.key)}" value="${esc(o.v)}" ${(g.def ?? g.opcoes[0].v) === o.v ? "checked" : ""} /> ${esc(o.rot)}</label>`)
            .join("")}</div>
        </div>`
          )
          .join("")}
        <div class="modal-acoes" style="justify-content:flex-end; margin-top:6px">
          <button class="btn btn-ghost btn-sm" data-x="cancel">Cancelar</button>
          <button class="btn btn-primary btn-sm" data-x="ok">${iconImprimir} Imprimir</button>
        </div>
      </div>`;
    document.body.appendChild(ov);
    const fechar = (val) => { fecharAnimado(ov); resolve(val); };
    ov.addEventListener("click", (e) => {
      if (e.target === ov) return fechar(null);
      const x = e.target.closest("[data-x]");
      if (!x) return;
      if (x.getAttribute("data-x") === "cancel") return fechar(null);
      const res = {};
      grupos.forEach((g) => { res[g.key] = ov.querySelector(`input[name="op-${g.key}"]:checked`)?.value ?? (g.def ?? g.opcoes[0].v); });
      fechar(res);
    });
  });
}

export function botaoImprimir() {
  return `<button class="btn btn-ghost btn-sm no-print" data-action="imprimir" data-tip-pos="bottom" data-tip="Imprimir ou salvar em PDF (Ctrl+P).">${iconImprimir} Imprimir</button>`;
}

// Pluralização enxuta p/ contagens visíveis (evita o feio "1 dia(s)"). Ex.: plural(1,"dia","dias") → "1 dia".
export function plural(n, singular, pluralForma) {
  return `${n} ${n === 1 ? singular : pluralForma}`;
}

// Glossário de métricas (Etapa F.3): a IA orienta por números, então eles precisam ser claros.
// Texto canônico dos tooltips [?]. Use defMetrica("chave") ao lado do número/rótulo.
export const MET = {
  cobertura: "Cobertura: % dos tópicos do seu edital marcados como concluídos. Os tópicos marcados como Não cai ficam fora da conta.",
  desempenho: "Desempenho: % de acertos nas questões que você resolveu nos últimos 30 dias.",
  aproveitamento: "Aproveitamento: % de acertos na amostra atual (deste tópico, disciplina ou sessão).",
  constancia: "Constância: a cor de cada dia mostra quanto tempo você estudou (mais escuro = mais). Folga não pune.",
  relevancia: "Relevância: o quanto o tema costuma cair, em faixa (com % ou 'Mais cai' quando o % é desconhecido).",
  vencimento: "Vencimento: quando este item volta para revisão pela curva do esquecimento.",
  streak: "Sequência: dias seguidos estudando (a folga configurada não quebra a sequência).",
  // Frente 73 (A9 e N27): os conceitos do Edital, com o mesmo nome em toda tela.
  questoes: "Questões: questões cadastradas no tópico; o aproveitamento conta as que você resolveu.",
  estudado: "Estudado: quantas sessões de estudo você registrou no tópico e quando foi a última.",
  concluidos: "Concluídos: tópicos que você marcou com o ✓. Os marcados como Não cai ficam fora da conta.",
};
// Um ícone por conceito (A9): o mesmo no Edital, no Dossiê e no painel da disciplina.
export const ICO_MET = { aproveitamento: "target", cobertura: "list-checks", questoes: "pencil-line", estudado: "clock-3", concluidos: "check-check" };
// Marcador [?] discreto com o texto do glossário (tooltip via portal). pos: data-tip-pos opcional.
// ÍCONE DE INFORMAÇÃO padrão (v0.30c, docs/design/PADROES_VISUAIS.md): o «i» é um controle.
// Recebe foco (Tab) com anel visível; o leitor de tela lê «Sobre <assunto>: <texto>»; abre no
// foco, no clique e no toque; fecha com Esc, ao sair ou ao tocar fora (tooltip.js).
export function dicaInfo(texto, { assunto = "", pos = "cima" } = {}) {
  const rot = assunto ? `Sobre ${assunto}: ${texto}` : texto;
  return `<button type="button" class="info-dica" data-tip="${esc(texto)}" data-tip-pos="${pos}" aria-label="${esc(rot)}">${icone("info")}</button>`;
}
// v0.31: o antigo «?» das métricas virou o mesmo «i» do resto do app (dicaInfo): recebe foco,
// tem rótulo para leitor de tela e fecha com Esc. O texto continua sendo o do glossário MET.
const MET_ASSUNTO = { cobertura: "a cobertura", desempenho: "o desempenho", aproveitamento: "o aproveitamento", constancia: "a constância", relevancia: "a relevância", vencimento: "o vencimento", streak: "a sequência", questoes: "as questões", estudado: "o estudado", concluidos: "os concluídos" };
export function defMetrica(chave, pos = "cima") {
  if (!MET[chave]) return "";
  return dicaInfo(MET[chave], { assunto: MET_ASSUNTO[chave] || "", pos });
}

// CAMPO DE ESCOLHA do app (v0.31): parece um campo, abre a lista própria (escolher/escolherData)
// em vez do seletor do sistema. Só devolve o HTML; a tela liga a ação pelo data-action.
// `vazio`: texto quando nada está escolhido (fica em tom apagado).
export function campoEscolhaHTML({ acao, rotulo = "", texto = "", vazio = "Escolher", icone: ico = "chevron-down", dados = {}, id = "" } = {}) {
  const extras = Object.entries(dados).map(([k, v]) => ` data-${k}="${esc(String(v))}"`).join("");
  const val = texto || vazio;
  return `<button type="button" class="campo-escolha${texto ? "" : " is-vazio"}" data-action="${esc(acao)}"${id ? ` id="${esc(id)}"` : ""}${extras}${rotulo ? ` aria-label="${esc(rotulo)}: ${esc(val)}"` : ""}><span class="campo-escolha-txt">${esc(val)}</span>${icone(ico)}</button>`;
}

// SELETOR DE DATA do app (v0.31): um mês navegável, no lugar do calendário do sistema. Devolve a
// data ISO escolhida, "" (limpar) ou null (cancelou). Teclado: setas movem o dia, PageUp/PageDown
// trocam o mês, Enter escolhe, Esc fecha.
export function escolherData(msg, { atual = "", min = "", max = "", limpar = true } = {}) {
  return new Promise((resolve) => {
    const hoje = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; })();
    const iso = (a, m, d) => `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const somaDias = (d, n) => { const [a, m, dd] = d.split("-").map(Number); const x = new Date(a, m - 1, dd + n); return iso(x.getFullYear(), x.getMonth() + 1, x.getDate()); };
    const fora = (d) => (min && d < min) || (max && d > max);
    // O foco nunca fica num dia desativado: fora do intervalo De/Até, vai para o limite mais
    // próximo (hoje fora dos limites, setas ou PageUp/PageDown que passariam do intervalo).
    const noIntervalo = (d) => (min && d < min ? min : max && d > max ? max : d);
    let foco = noIntervalo(atual || hoje);
    let mes = foco.slice(0, 7);
    const mesIni = min ? min.slice(0, 7) : "", mesFim = max ? max.slice(0, 7) : "";
    const ov = document.createElement("div");
    ov.className = "modal-overlay";
    const grade = () => {
      const [a, m] = mes.split("-").map(Number);
      const nomeRaw = new Date(a, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
      const nome = nomeRaw.charAt(0).toUpperCase() + nomeRaw.slice(1);
      const ini = new Date(a, m - 1, 1).getDay();
      const n = new Date(a, m, 0).getDate();
      let cel = "";
      for (let i = 0; i < ini; i++) cel += `<span></span>`;
      for (let d = 1; d <= n; d++) {
        const k = iso(a, m, d);
        cel += `<button type="button" class="dp-dia${k === atual ? " on" : ""}${k === hoje ? " hoje" : ""}" data-d="${k}" tabindex="${k === foco ? 0 : -1}" ${fora(k) ? "disabled" : ""} aria-label="${new Date(a, m - 1, d).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}"${k === atual ? ' aria-pressed="true"' : ""}>${d}</button>`;
      }
      return `<div class="dp-cab">
          <button type="button" class="btn btn-ghost btn-sm dp-nav" data-nav="-1" aria-label="Mês anterior" ${mesIni && mes <= mesIni ? "disabled" : ""}>${icone("chevron-left")}</button>
          <b class="dp-mes" aria-live="polite">${esc(nome)}</b>
          <button type="button" class="btn btn-ghost btn-sm dp-nav" data-nav="1" aria-label="Próximo mês" ${mesFim && mes >= mesFim ? "disabled" : ""}>${icone("chevron-right")}</button>
        </div>
        <div class="dp-sem" aria-hidden="true">${["D", "S", "T", "Q", "Q", "S", "S"].map((x) => `<span>${x}</span>`).join("")}</div>
        <div class="dp-grade" role="group" aria-label="${esc(nome)}">${cel}</div>`;
    };
    ov.innerHTML = `
      <div class="modal modal-compacto dp-modal" role="dialog" aria-modal="true" aria-label="${esc(msg)}">
        <p class="modal-msg">${esc(msg)}</p>
        <div class="dp-corpo">${grade()}</div>
        <div class="modal-acoes u-mt-12">
          <button type="button" class="btn btn-ghost btn-sm" data-x="hoje" ${fora(hoje) ? 'disabled title="Hoje está fora do intervalo permitido"' : ""}>Hoje</button>
          ${limpar && atual ? `<button type="button" class="btn btn-ghost btn-sm" data-x="limpar">Limpar</button>` : ""}
          <span class="spacer"></span>
          <button type="button" class="btn btn-ghost btn-sm" data-x="cancelar">Cancelar</button>
        </div>
      </div>`;
    document.body.appendChild(ov);
    const corpo = ov.querySelector(".dp-corpo");
    const soltarFoco = prenderFoco(ov);
    const redesenhar = (focar) => { corpo.innerHTML = grade(); if (focar) corpo.querySelector(`[data-d="${foco}"]`)?.focus(); };
    const fim = (v) => { soltarFoco(); fecharAnimado(ov); document.removeEventListener("keydown", onKey); resolve(v); };
    const irPara = (d) => { foco = noIntervalo(d); mes = foco.slice(0, 7); redesenhar(true); };
    const mover = (n) => irPara(somaDias(foco, n));
    const onKey = (e) => {
      if (e.key === "Escape") return fim(null);
      if (!e.target.closest || !e.target.closest(".dp-grade")) return;
      const passo = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      if (passo) { e.preventDefault(); mover(passo); }
      else if (e.key === "PageUp" || e.key === "PageDown") { e.preventDefault(); const [a, m, d] = foco.split("-").map(Number); const x = new Date(a, m - 1 + (e.key === "PageUp" ? -1 : 1), 1); const ult = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate(); irPara(iso(x.getFullYear(), x.getMonth() + 1, Math.min(d, ult))); }
    };
    document.addEventListener("keydown", onKey);
    ov.addEventListener("click", (e) => {
      if (e.target === ov) return fim(null);
      const nav = e.target.closest("[data-nav]");
      if (nav) {
        if (nav.disabled) return;
        const [a, m] = mes.split("-").map(Number); const x = new Date(a, m - 1 + Number(nav.getAttribute("data-nav")), 1);
        // Foco no 1º dia válido do mês mostrado (o Tab entra na grade por ele).
        const novo = noIntervalo(iso(x.getFullYear(), x.getMonth() + 1, 1));
        mes = iso(x.getFullYear(), x.getMonth() + 1, 1).slice(0, 7);
        foco = novo.slice(0, 7) === mes ? novo : mes + "-01";
        redesenhar(false);
        // O redesenho recria os botões: o foco volta ao mesmo botão de mês; se ele ficou
        // desativado no limite, vai para o dia em foco (ou para o outro botão de mês).
        const mesmo = corpo.querySelector(`.dp-nav[data-nav="${nav.getAttribute("data-nav")}"]:not([disabled])`);
        const dia = corpo.querySelector(`[data-d="${foco}"]:not([disabled])`);
        (mesmo || dia || corpo.querySelector(".dp-nav:not([disabled])"))?.focus();
        return;
      }
      const dia = e.target.closest("[data-d]");
      if (dia && !dia.disabled) return fim(dia.getAttribute("data-d"));
      const x = e.target.closest("[data-x]");
      if (!x) return;
      const k = x.getAttribute("data-x");
      if (k === "cancelar") fim(null);
      else if (k === "limpar") fim("");
      else if (k === "hoje" && !fora(hoje)) fim(hoje);
    });
    setTimeout(() => corpo.querySelector(`[data-d="${foco}"]`)?.focus(), 40);
  });
}

// Cabeçalho padrão de tela.
// `opts.subHtml`: o subtítulo já vem montado (e escapado) por quem chama, com HTML (o anel do Edital).
// `opts.ajuda` (F74): o «i» colado ao título (ajudaTitulo, em screens/pecas-comuns.js).
export function header(titulo, subtitulo = "", extra = "", opts = {}) {
  const clsH1 = opts.tituloClasse ? ` class="${opts.tituloClasse}"` : "";
  return `
    <div class="page-head">
      <div>
        ${opts.ajuda ? `<div class="ph-tit"><h1${clsH1}>${esc(titulo)}</h1>${opts.ajuda}</div>` : `<h1${clsH1}>${esc(titulo)}</h1>`}
        ${subtitulo ? `<p class="sub">${opts.subHtml ? subtitulo : esc(subtitulo)}</p>` : ""}
      </div>
      <div class="page-head-extra">${extra}</div>
    </div>`;
}

// ===== Camada de IA contextual: faixa de insight () =====
// Faixa fina e dispensável que faz a inteligência do sistema "aparecer" dentro das telas
// (não só na página do Mentor IA). `texto` pode conter HTML seguro (caller faz esc do dinâmico).
// Auto-wiring global via ligarFaixasIA (chamado no roteador), sem handler por tela.
const faixasIADispensadas = new Set();
export function faixaIA({ texto, ctaLabel = "", rota = "", key = "" }) {
  if (key && faixasIADispensadas.has(key)) return "";
  return `<div class="faixa-ia"${key ? ` data-faixa-key="${esc(key)}"` : ""}>
    <span class="faixa-ia-selo"><span class="orb orb-xs" aria-hidden="true"></span></span>
    <span class="faixa-ia-txt">${texto}</span>
    ${ctaLabel && rota ? `<button class="faixa-ia-cta" data-faixa-rota="${esc(rota)}">${esc(ctaLabel)} →</button>` : ""}
    ${key ? `<button class="faixa-ia-x" data-faixa-fechar="${esc(key)}" title="Dispensar este aviso">${icone("x")}</button>` : ""}
  </div>`;
}
export function ligarFaixasIA(root, app) {
  root.querySelectorAll(".faixa-ia").forEach((f) => {
    const cta = f.querySelector("[data-faixa-rota]");
    if (cta) cta.addEventListener("click", () => app.navigate(cta.getAttribute("data-faixa-rota")));
    const x = f.querySelector("[data-faixa-fechar]");
    if (x) x.addEventListener("click", () => { faixasIADispensadas.add(x.getAttribute("data-faixa-fechar")); f.remove(); });
  });
}

// Botão de FECHAR canônico (redondo, ícone x centralizado). Use em modais/painéis.
export function botaoFechar(extra = "", label = "Fechar") {
  return `<button class="btn-fechar ${extra}" aria-label="${esc(label)}" data-fechar>${icone("x")}</button>`;
}

// Confete sutil (sem lib, spans CSS) para marcos: fila de flashcards concluída, meta batida.
// Respeita prefers-reduced-motion. x/y = origem (padrão: canto inferior direito).
export function confetti(x, y) {
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const cont = document.createElement("div");
  cont.className = "cft-wrap";
  cont.style.left = (x == null ? window.innerWidth - 90 : x) + "px";
  cont.style.top = (y == null ? window.innerHeight - 150 : y) + "px";
  const cores = ["#2563eb", "#06b6d4", "#16a34a", "#f59e0b", "#e4374d", "#9333ea"];
  for (let i = 0; i < 20; i++) {
    const s = document.createElement("i");
    s.className = "cft";
    const ang = Math.random() * Math.PI - Math.PI; // sobe e espalha
    const dist = 60 + Math.random() * 90;
    s.style.setProperty("--dx", Math.cos(ang) * dist + "px");
    s.style.setProperty("--dy", (-40 - Math.random() * 90) + "px");
    s.style.setProperty("--rot", Math.random() * 720 - 360 + "deg");
    s.style.setProperty("--dur", 0.8 + Math.random() * 0.5 + "s");
    s.style.background = cores[i % cores.length];
    cont.appendChild(s);
  }
  document.body.appendChild(cont);
  setTimeout(() => cont.remove(), 1400);
}

// Confete quando uma sessão faz o tempo do dia CRUZAR a meta diária (mesma regra em toda
// parte — antes duplicada em hoje.js e registro-sessao.js). `antes` = store.metas() capturado
// ANTES de registrar a sessão.
export function celebrarMeta(store, antes) {
  const dep = store.metas();
  if (dep.metaDiariaMin > 0 && (antes.feitoHojeMin || 0) < dep.metaDiariaMin && (dep.feitoHojeMin || 0) >= dep.metaDiariaMin) {
    confetti();
    toast("Meta diária batida! Excelente ritmo.", "ok");
  }
}

// Esqueleto de documento "nascendo" (shimmer) — mostrado durante gerações de IA no lugar
// de um spinner. Passa a sensação premium de que o conteúdo está sendo redigido.
export function skeletonDoc(linhas = 5, { titulo = true } = {}) {
  const ws = [70, 95, 88, 62, 92, 80, 55, 90];
  const lns = Array.from({ length: linhas }, (_, i) => `<div class="skel skel-ln" style="width:${ws[i % ws.length]}%"></div>`).join("");
  return `<div class="skel-doc" role="status" aria-label="Gerando…">${titulo ? `<div class="skel skel-tit"></div>` : ""}${lns}</div>`;
}

// Ponto colorido (marcação/status) como CSS — substitui os emojis 🟡🔵🔴🟢🟣🟠 na UI.
const PONTO_COR = { amarelo: "#f4c000", azul: "#2563eb", vermelho: "#dc2626", verde: "#16a34a", roxo: "#9333ea", laranja: "#ea580c" };
export function pontoCor(cor) {
  return `<span class="pt-cor" style="--c:${PONTO_COR[cor] || cor}" aria-hidden="true"></span>`;
}

// Estado vazio premium. `msg` pode ser "Título" ou "Título\nSubtítulo" (1ª linha vira
// título forte; o resto, subtítulo). `cta` é HTML de um botão (opcional). `ico` é o HTML
// de um ícone Lucide contextual (opcional; padrão = inbox). Compatível com vazio(msg, cta).
export function vazio(msg, cta = "", ico = "") {
  const linhas = String(msg || "").split("\n");
  const titulo = esc(linhas.shift() || "");
  const sub = esc(linhas.join(" ").trim());
  return `<div class="empty">
    <div class="empty-icon">${ico || icone("inbox")}</div>
    <p class="empty-titulo">${titulo}</p>
    ${sub ? `<p class="empty-sub">${sub}</p>` : ""}
    ${cta ? `<div class="empty-acao">${cta}</div>` : ""}
  </div>`;
}

// Deep-link: rola até o item marcado com [data-foco-id="ID"] dentro de root e o
// destaca brevemente. Usado pelo Dossiê (pasta viva): ao abrir uma tela apontando
// para um item específico, ele "pisca" para o usuário localizá-lo.
// Duplo rAF: o render() restaura a rolagem preservada no 1º frame; rolamos depois.
export function focarItem(root, id) {
  if (!id) return;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const alvo = root.querySelector(`[data-foco-id="${CSS.escape(id)}"]`);
      if (!alvo) return;
      // Se o alvo está dentro de <details> recolhidos (ex.: Título/Capítulo da lei no leitor),
      // abre-os primeiro — senão ele fica display:none e o scrollIntoView não sai do lugar.
      for (let anc = alvo.parentElement; anc; anc = anc.parentElement) {
        if (anc.tagName === "DETAILS" && !anc.open) anc.open = true;
      }
      alvo.scrollIntoView({ behavior: "smooth", block: "center" });
      alvo.classList.add("item-foco");
      setTimeout(() => alvo.classList.remove("item-foco"), 2200);
    })
  );
}

// ===== FASE 0 — movimento =====
// Revela elementos [data-reveal] ao entrarem na viewport (uma vez). Chamado pelo
// roteador após cada render; as telas só precisam marcar o atributo.
export function ativarReveal(scope = document) {
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const alvos = scope.querySelectorAll("[data-reveal]:not(.reveal)");
  if (!alvos.length) return;
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("reveal");
          io.unobserve(e.target);
        }
      });
    },
    { rootMargin: "0px 0px -8% 0px" }
  );
  alvos.forEach((el) => io.observe(el));
}

// Anima números de 0 até o valor final (elementos com data-count="N"). O texto final
// pode ter sufixo (ex.: "87%"): passe só o número em data-count e o sufixo em data-suf.
export function ativarCountUp(scope = document) {
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  scope.querySelectorAll("[data-count]:not([data-counted])").forEach((el) => {
    el.setAttribute("data-counted", "1");
    const fim = parseFloat(el.getAttribute("data-count"));
    if (!isFinite(fim)) return;
    const suf = el.getAttribute("data-suf") || "";
    const dur = 600;
    const t0 = performance.now();
    const passo = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      el.textContent = Math.round(fim * (1 - Math.pow(1 - p, 3))) + suf;
      if (p < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  });
}

// Revelação progressiva de texto (efeito "digitando" do Mentor). Aceita plain text;
// clique no elemento pula para o texto completo. Respeita prefers-reduced-motion.
export function revelarTexto(el, texto, { cps = 260, aoFim } = {}) {
  if (!el) return;
  const completo = String(texto || "");
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    el.textContent = completo;
    if (aoFim) aoFim();
    return;
  }
  el.classList.add("stream-cursor");
  let i = 0;
  let vivo = true;
  const terminar = () => {
    vivo = false;
    el.textContent = completo;
    el.classList.remove("stream-cursor");
    el.removeEventListener("click", terminar);
    if (aoFim) aoFim();
  };
  el.addEventListener("click", terminar);
  const passoMs = Math.max(8, Math.round(1000 / cps) * 3); // revela ~3 chars por tick
  const tick = () => {
    if (!vivo) return;
    i = Math.min(completo.length, i + 3);
    el.textContent = completo.slice(0, i);
    if (i < completo.length) setTimeout(tick, passoMs);
    else terminar();
  };
  tick();
}


// v0.24: texto livre do usuário (nota de tarefa, observação) com quebras de linha e endereços
// clicáveis. O clique em link externo é desviado para o navegador padrão por abrir-link.js.
// v0.24c (P7): também «www.…» sem o «https://» (endereço colado assim ficava texto puro e o clique
// não abria nada); a pontuação que fecha a frase não entra no link.
const RX_URL_LINK = /\b((?:https?:\/\/|www\.)[^\s<>"')]+)/gi;
export function textoComLinks(texto) {
  return esc(String(texto || ""))
    .split("\n")
    .map((l) => l.replace(RX_URL_LINK, (bruto) => {
      const u = bruto.replace(/[.,;:!?]+$/, "");
      const href = /^www\./i.test(u) ? "https://" + u : u;
      return `<a href="${href}" target="_blank" rel="noopener">${u}</a>${bruto.slice(u.length)}`;
    }))
    .join("<br>");
}


// Auditoria F74 (defeito 7, princípio 5): a IA dentro de uma janela. `executar` faz o pedido e desenha o resultado;
// se falhar (já depois dos fallbacks do `chamar`), o app tenta de novo sozinho uma vez, com uma pausa no ritmo do plano
// grátis; se falhar de novo, mostra o motivo e «Tentar de novo» ali mesmo, sem o aluno refazer o caminho do menu.
export function iaNaJanela(corpo, executar, { carregando = "", antesDoBotao = "", espera = 6000 } = {}) {
  const tentar = async (n) => {
    try { await executar(); }
    catch (e) {
      if (!corpo.isConnected) return;
      if (n === 0) {
        corpo.innerHTML = `<p class="muted small ia-tentando">${icone("refresh-cw")} A IA não respondeu. O Mentor está tentando de novo…</p>`;
        await new Promise((r) => setTimeout(r, espera));
        if (corpo.isConnected) await tentar(1);
        return;
      }
      // O aviso e o botão ficam juntos, numa caixa só, no topo (no celular, um cartão longo não os esconde).
      corpo.innerHTML = `<div class="ia-falha" role="status"><p>A IA não respondeu agora. ${esc(msgErro(e))}</p><button type="button" class="btn btn-soft btn-sm" data-ia-tentar>${icone("refresh-cw")} Tentar de novo</button></div>${antesDoBotao}`;
      corpo.querySelector("[data-ia-tentar]").addEventListener("click", () => { if (carregando) corpo.innerHTML = carregando; tentar(1); });
    }
  };
  return tentar(0);
}

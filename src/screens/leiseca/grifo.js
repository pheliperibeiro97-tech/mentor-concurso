// Lei Seca / Jurisprudência — GRIFO pelo gesto de seleção (menu flutuante tipo Kindle),
// popover das marcas feitas e "Perguntar à IA" sobre um trecho.
// (Extraído mecanicamente de leiseca.js — comportamento idêntico.)
import { toast, avisoIA, abrirJanela, bindActions } from "../../ui.js";
import { conversaHTML, acoesPosResposta, ligarPosResposta, abrirConversaPorAlvo } from "../../pos-resposta.js";
import { esc } from "../../util.js";
import { icone } from "../../icones.js";
import { CORES_FIXAS, CORES_LIVRES } from "../../marcacao.js";
import { S } from "./estado.js";
import { instrucaoDeContexto } from "../../contexto-trecho.js";

// GRIFAR INDIVIDUAL (tipo Kindle): ao selecionar um trecho no leitor, um menu FLUTUANTE aparece.
// "Grifar" abre as CORES ali mesmo e pinta o trecho DIRETO sobre o texto (sem painel); "Comentar"
// abre o campo de anotação na hora. O offset é mapeado da seleção (bloco data-raw) para o texto CRU,
// e a marca guarda o trecho+contexto (âncora resiliente). Copiar e Perguntar à IA seguem no menu.
const CORES_GRIFO = [...CORES_FIXAS, ...CORES_LIVRES]; // fonte única: marcacao.js (nunca duplicar)
export function garantirGrifoFlutuante() {
  if (typeof document === "undefined" || window.__grifoFut) return;
  window.__grifoFut = true;
  const bar = document.createElement("div");
  bar.className = "grifo-fut";
  bar.style.display = "none";
  document.body.appendChild(bar);
  let modo = "menu";      // "menu" | "cores" | "nota"
  let cap = null;         // { id, ini, fim, exact, prefix, suffix, texto } capturado quando o menu abre
  let trecho = null;      // Range do trecho capturado
  // Focar o campo da nota APAGA a seleção do navegador: sem este realce, quem escrevia deixava de ver
  // qual trecho estava anotando. (Navegador sem a API: só não realça; a captura não depende dela.)
  const realcar = (r) => { if (!window.Highlight || !window.CSS?.highlights) return; if (r) CSS.highlights.set("gf-trecho", new Highlight(r)); else CSS.highlights.delete("gf-trecho"); };
  const esconder = () => { bar.style.display = "none"; modo = "menu"; cap = null; trecho = null; realcar(null); };
  const finalizar = () => { try { window.getSelection().removeAllRanges(); } catch {} esconder(); const ctx = S._leitorCtx; if (ctx) { if (ctx.onMarca) ctx.onMarca(); else ctx.app.refresh(); } }; // no Foco, re-renderiza o overlay (não o fundo)

  // Offset no texto CRU a partir de um ponto (node,off) da seleção: base do bloco (data-raw) +
  // caracteres de texto até o ponto. Os blocos são contíguos ao cru, então isso é exato.
  const offsetCru = (corpoEl, node, off) => {
    let el = node.nodeType === 1 ? node : node.parentElement;
    const bloco = el && el.closest ? el.closest("[data-raw]") : null;
    if (!bloco || !corpoEl.contains(bloco)) return null;
    let total = 0, n; const walker = document.createTreeWalker(bloco, NodeFilter.SHOW_TEXT);
    while ((n = walker.nextNode())) { if (n === node) return +bloco.getAttribute("data-raw") + total + off; total += n.textContent.length; }
    return +bloco.getAttribute("data-raw") + total;
  };
  const selDentro = () => {
    if (document.querySelector(".mm-overlay, .modal-overlay")) return null;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount || !sel.toString().trim()) return null;
    const range = sel.getRangeAt(0);
    const anc = range.commonAncestorContainer;
    const el = anc.nodeType === 1 ? anc : anc.parentElement;
    // Fase 5 (grifo único): vale em QUALQUER corpo com data-art-corpo — leitor, Foco e os cards
    // de texto (juris/metas), que perderam o painel-pincel e grifam só pelo gesto de seleção.
    const corpo = el && el.closest ? el.closest("[data-art-corpo]") : null;
    // A exibição cola «§ 3º»/«art. 174» com espaço inseparável: o texto copiado volta ao espaço comum.
    return corpo ? { range, corpo, texto: sel.toString().replace(/ /g, " ").trim() } : null;
  };
  const capturar = (s) => {
    if (!s || !s.corpo) return null;
    const id = s.corpo.getAttribute("data-art-corpo");
    if (!id) return { texto: s.texto };
    const ctx = S._leitorCtx; if (!ctx) return null;
    const ind = ctx.store.get().indicacoes.find((x) => x.id === id);
    if (!ind || !ind.texto) return { id, texto: s.texto }; // sem offset (só copiar/IA)
    let ini = offsetCru(s.corpo, s.range.startContainer, s.range.startOffset);
    let fim = offsetCru(s.corpo, s.range.endContainer, s.range.endOffset);
    if (ini == null || fim == null) return { id, texto: s.texto };
    if (ini > fim) [ini, fim] = [fim, ini];
    const raw = ind.texto;
    while (ini < fim && /\s/.test(raw[ini])) ini++;
    while (fim > ini && /\s/.test(raw[fim - 1])) fim--;
    if (fim <= ini) return { id, texto: s.texto };
    return { id, ini, fim, exact: raw.slice(ini, fim), prefix: raw.slice(Math.max(0, ini - 24), ini), suffix: raw.slice(fim, fim + 24), texto: s.texto };
  };

  const render = () => {
    if (modo === "nota") {
      bar.innerHTML = `<button class="gf-voltar" data-gf="voltar" data-tip="Voltar">${icone("arrow-left")}</button>` +
        `<textarea class="gf-nota" rows="3" placeholder="Escreva seu comentário…"></textarea>` +
        `<button class="gf-ia gf-nota-ok" data-gf="nota-ok" data-tip="Salvar (Ctrl+Enter)">${icone("check")}</button>`;
    } else {
      // Cores JÁ na linha (clique = grifa) · separador · demais ações.
      bar.innerHTML =
        `<div class="gf-cores">${CORES_GRIFO.map((c) => `<button class="mk-swatch mk-${c.id}" data-cor="${c.id}" data-tip="Grifar: ${c.nome}"></button>`).join("")}</div>` +
        `<span class="gf-sep"></span>` +
        `<button data-gf="comentar">${icone("message-square")}<span>Comentar</span></button>` +
        `<button data-gf="copiar">${icone("copy")}<span>Copiar</span></button>` +
        `<button data-gf="ia" class="gf-ia">${icone("sparkles")}<span>Perguntar</span></button>`;
    }
  };
  // Fim da área que se vê: o teclado do celular pode encolher só a janela VISUAL.
  const fundoVisivel = () => { const v = window.visualViewport; return v ? Math.min(window.innerHeight, v.offsetTop + v.height) : window.innerHeight; };
  const posicionar = (rect) => {
    bar.style.display = "flex";
    const bw = bar.offsetWidth, bh = bar.offsetHeight;
    const fundo = fundoVisivel();
    let top;
    if (modo === "nota") { // campo de comentário: ABAIXO da seleção (não cobre o texto)
      top = rect.bottom + 8;
      if (top + bh > fundo - 8) top = Math.max(8, Math.min(rect.top - bh - 8, fundo - bh - 8));
    } else { // menu de cores/ações: acima (ou abaixo se não couber)
      top = rect.top - bh - 8; if (top < 8) top = rect.bottom + 8;
    }
    let left = rect.left + rect.width / 2 - bw / 2;
    left = Math.max(8, Math.min(left, window.innerWidth - bw - 8));
    bar.style.top = `${top}px`; bar.style.left = `${left}px`;
  };
  let lastRect = null;
  const posicionarAtual = () => { if (lastRect) posicionar(lastRect); };
  const abrir = () => {
    const s = selDentro();
    if (!s) { if (modo === "menu") esconder(); return; }
    // Fim atrasado do MESMO toque (80/350 ms) com a nota já aberta: não troca o campo pelo menu.
    if (modo === "nota" && trecho && s.range.compareBoundaryPoints(Range.START_TO_START, trecho) === 0 && s.range.compareBoundaryPoints(Range.END_TO_END, trecho) === 0) return;
    cap = capturar(s); trecho = s.range.cloneRange(); realcar(null);
    lastRect = s.range.getBoundingClientRect();
    modo = "menu"; render();
    posicionar(lastRect);
  };

  // ===== Abertura do menu: mouse E toque =====
  // No computador, o gesto termina em `mouseup`. No CELULAR não existe mouseup confiável: a
  // seleção nasce de toque longo e é ajustada arrastando as alças, e o navegador não emite
  // mouseup nesse fluxo — por isso grifar / comentar / copiar / "Perguntar à IA" simplesmente
  // não abriam no telefone. Aqui o toque tem dois gatilhos próprios: `touchend` (fim do toque
  // longo) e `selectionchange` com espera (o dedo arrastando a alça dispara dezenas de eventos;
  // só abrimos quando ele para). O `selectionchange` de ABERTURA é exclusivo do toque — no
  // computador ele faria o menu aparecer no meio do arrasto do mouse.
  const ehToque = () => typeof window !== "undefined" && window.matchMedia && window.matchMedia("(hover: none)").matches;
  // Enquanto o dedo está NA barra, a seleção pode colapsar (o toque no botão tira a seleção do
  // texto). Sem esta trava o menu se escondia antes de o clique chegar ao botão.
  let tocandoBarra = false;
  bar.addEventListener("touchstart", () => { tocandoBarra = true; }, { passive: true });
  bar.addEventListener("touchend", () => { setTimeout(() => { tocandoBarra = false; }, 500); }, { passive: true });

  let selTimer = null;
  document.addEventListener("mouseup", () => setTimeout(abrir, 0));
  document.addEventListener("touchend", () => { if (ehToque()) setTimeout(abrir, 80); }, { passive: true });
  document.addEventListener("selectionchange", () => {
    if (tocandoBarra) return;
    if (modo === "menu" && window.getSelection().isCollapsed) { esconder(); return; }
    if (!ehToque() || modo !== "menu") return; // no toque, abre quando o dedo para de ajustar
    clearTimeout(selTimer);
    selTimer = setTimeout(abrir, 350);
  });
  // Fase 5: rolar NÃO fecha mais o menu (fechava e o usuário "perdia" a seleção) — REPOSICIONA
  // junto da seleção (throttle por rAF); só fecha se a seleção se perdeu/colapsou.
  let _reposPend = false;
  window.addEventListener("scroll", () => {
    if (modo !== "menu" || bar.style.display === "none" || _reposPend) return;
    _reposPend = true;
    requestAnimationFrame(() => {
      _reposPend = false;
      if (modo !== "menu" || bar.style.display === "none") return;
      const s = selDentro();
      if (!s) { esconder(); return; }
      lastRect = s.range.getBoundingClientRect();
      posicionarAtual();
    });
  }, true);
  // No celular, ABRIR O TECLADO dispara `resize` — e isso fechava o campo de comentário no
  // instante em que o usuário ia digitar. Redimensionar só fecha o menu, nunca a nota.
  // A nota acompanha: trecho e campo ficam acima do teclado.
  const acompanharTeclado = () => {
    if (modo !== "nota" || bar.style.display === "none" || !trecho || !trecho.startContainer.isConnected) return;
    const palco = trecho.startContainer.parentElement?.closest(".fq-palco");
    const base = trecho.getBoundingClientRect().bottom;
    // Cabe o campo abaixo do trecho, e o trecho não fica atrás do rodapé do foco.
    const sobra = palco ? Math.max(base + bar.offsetHeight + 20 - fundoVisivel(), base + 8 - palco.getBoundingClientRect().bottom) : 0;
    if (sobra > 0) palco.scrollTop += sobra;
    lastRect = trecho.getBoundingClientRect(); posicionarAtual();
  };
  window.addEventListener("resize", () => { if (modo !== "nota") esconder(); else acompanharTeclado(); });
  window.visualViewport?.addEventListener("resize", acompanharTeclado);
  bar.addEventListener("mousedown", (e) => { if (!e.target.closest(".gf-nota")) e.preventDefault(); }); // não perde a seleção (menos no input)
  bar.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && e.target.closest(".gf-nota")) { e.preventDefault(); salvarNota(); } if (e.key === "Escape") esconder(); });

  const grifar = (cor) => {
    const ctx = S._leitorCtx; if (!ctx || !cap) return;
    if (cap.ini == null) { toast("Selecione dentro de um parágrafo para grifar.", "erro"); return; }
    ctx.store.addMarca({ alvoTipo: "indicacao", alvoId: cap.id, cor, inicio: cap.ini, fim: cap.fim, texto: cap.exact, prefix: cap.prefix, suffix: cap.suffix });
    finalizar();
  };
  const salvarNota = () => {
    const ctx = S._leitorCtx; if (!ctx || !cap) return;
    const val = (bar.querySelector(".gf-nota")?.value || "").trim();
    if (cap.ini == null) { toast("Selecione dentro de um parágrafo para comentar.", "erro"); return; }
    const nova = ctx.store.addMarca({ alvoTipo: "indicacao", alvoId: cap.id, cor: "comentario", inicio: cap.ini, fim: cap.fim, texto: cap.exact, prefix: cap.prefix, suffix: cap.suffix });
    if (nova && val) ctx.store.setMarcaNota(nova.id, val);
    finalizar();
  };

  // Fase 5: entrada externa (botão "Anotar" do Foco) — abre o modo NOTA direto sobre a seleção
  // atual. Devolve false se não há seleção grifável (o chamador mostra a dica).
  S._gfAbrirNota = () => {
    const s = selDentro();
    if (!s) return false;
    cap = capturar(s);
    if (!cap || cap.ini == null) { cap = null; return false; }
    trecho = s.range.cloneRange(); realcar(trecho);
    lastRect = s.range.getBoundingClientRect();
    modo = "nota"; render(); posicionar(lastRect);
    bar.querySelector(".gf-nota")?.focus();
    return true;
  };

  bar.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-gf],[data-cor]"); if (!btn) return;
    const ctx = S._leitorCtx; if (!ctx) return;
    if (btn.hasAttribute("data-cor")) return grifar(btn.getAttribute("data-cor"));
    const acao = btn.getAttribute("data-gf");
    if (acao === "voltar") { modo = "menu"; render(); posicionarAtual(); return; }
    if (acao === "comentar") { modo = "nota"; realcar(trecho); render(); posicionarAtual(); bar.querySelector(".gf-nota")?.focus(); return; }
    if (acao === "nota-ok") return salvarNota();
    if (acao === "copiar") { const t = cap ? cap.texto : ""; if (t) { try { await navigator.clipboard.writeText(t); toast("Trecho copiado."); } catch { toast("Não consegui copiar.", "erro"); } } finalizar(); return; }
    if (acao === "ia") { const t = cap ? cap.texto : ""; const id = cap ? cap.id : null; esconder(); if (t) perguntarIASobreTrecho(ctx, id, t); return; }
  });
}

// Clicar num grifo já feito → popover: mostra a nota (comentário) e permite editar/remover.
// Instalado uma vez; lê S._leitorCtx. Só age em clique simples (sem seleção em andamento).
export function garantirPopoverMarca() {
  if (typeof document === "undefined" || window.__marcaPop) return;
  window.__marcaPop = true;
  const pop = document.createElement("div");
  pop.className = "marca-pop";
  pop.style.display = "none";
  document.body.appendChild(pop);
  const fechar = () => { pop.style.display = "none"; };
  const abrir = (mk, marca, ctx) => {
    const ehCom = marca.cor === "comentario";
    pop.innerHTML =
      (ehCom ? `<div class="marca-pop-nota">${marca.nota ? esc(marca.nota) : '<span class="muted">(comentário vazio. Toque em Editar)</span>'}</div>` : "") +
      `<div class="marca-pop-acoes">${ehCom ? `<button class="lnk" data-mp="editar">${icone("square-pen")} Editar</button>` : ""}<button class="lnk lnk-danger" data-mp="remover">${icone("x")} Remover</button></div>`;
    posicionar(mk);
    pop.onclick = (ev) => {
      const b = ev.target.closest("[data-mp]"); if (!b) return;
      const a = b.getAttribute("data-mp");
      if (a === "remover") { ctx.store.removerMarca(marca.id); fechar(); ctx.onMarca ? ctx.onMarca() : ctx.app.refresh(); }
      else if (a === "editar") {
        pop.innerHTML = `<textarea class="marca-pop-inp" rows="3" placeholder="Comentário…">${esc(marca.nota || "")}</textarea><div class="marca-pop-acoes"><button class="lnk" data-mp="salvar">${icone("check")} Salvar</button><button class="lnk" data-mp="cancelar">cancelar</button></div>`;
        posicionar(mk); pop.querySelector(".marca-pop-inp")?.focus();
        pop.onclick = (e2) => {
          const bb = e2.target.closest("[data-mp]"); if (!bb) return;
          const aa = bb.getAttribute("data-mp");
          if (aa === "salvar") { ctx.store.setMarcaNota(marca.id, pop.querySelector(".marca-pop-inp").value); fechar(); ctx.onMarca ? ctx.onMarca() : ctx.app.refresh(); }
          else if (aa === "cancelar") fechar();
        };
      }
    };
  };
  const posicionar = (mk) => {
    const r = mk.getBoundingClientRect();
    pop.style.display = "block";
    const pw = pop.offsetWidth, ph = pop.offsetHeight;
    let top = r.bottom + 6; if (top + ph > window.innerHeight - 8) top = Math.max(8, r.top - ph - 6);
    let left = Math.max(8, Math.min(r.left, window.innerWidth - pw - 8));
    pop.style.top = `${top}px`; pop.style.left = `${left}px`;
  };
  document.addEventListener("click", (e) => {
    if (e.target.closest(".marca-pop")) return;
    const mk = e.target.closest("[data-art-corpo] mark.mk[data-mid]"); // leitor, Foco e cards (Fase 5)
    if (!mk || !window.getSelection().isCollapsed) return fechar();
    const ctx = S._leitorCtx; if (!ctx) return fechar();
    const marca = ctx.store.get().marcacoes.find((x) => x.id === mk.getAttribute("data-mid"));
    if (!marca) return fechar();
    abrir(mk, marca, ctx);
  });
  window.addEventListener("scroll", fechar, true);
}

// F2: "Perguntar à IA" sobre o trecho — INTERATIVO. O usuário escreve a dúvida (o trecho vira
// contexto) OU pede "Explicar em outras palavras". Pode ativar consulta à web. Nada automático.
// opts (leitor de materiais): { referencia, oQue, fontes, tema } — «oQue» descreve a origem no
// pedido à IA (padrão: «trecho da lei»); «fontes» é o contexto (a página com o trecho marcado
// entre ⟦ ⟧ e as bordas das vizinhas, ver contexto-trecho.js); «tema», tópico e disciplina.
export function perguntarIASobreTrecho(ctx, id, trecho, opts = {}) {
  const { store, app } = ctx;
  const st = store.get();
  if (!store.iaDisponivel()) return avisoIA(app, "Perguntar à IA");
  const ind = id ? st.indicacoes.find((i) => i.id === id) : null;
  const ref = opts.referencia || (ind ? ind.referencia || "" : "");
  const oQue = opts.oQue || "trecho da lei";
  const fontes = Array.isArray(opts.fontes) ? opts.fontes : [];
  // Com contexto: a IA lê o trecho DENTRO da página (a questão inteira, o caput do inciso) e
  // não um pedaço de frase solto (contexto-trecho.js).
  const comCtx = fontes.length ? instrucaoDeContexto({ achado: opts.achado !== false, delimitado: !!opts.delimitado, tema: opts.tema }) : "";
  const marcar = (t) => esc(t).replace(/⟦([\s\S]*?)⟧/g, "<mark>$1</mark>");
  const ctxHTML = fontes.length
    ? `<details class="ia-ctx"><summary class="small muted">${icone("info")} Também vai para a IA: ${esc(fontes.map((f) => f.rotulo || f.origem).join(" · "))}${opts.achado === false ? " (o trecho não foi localizado no texto extraído; as páginas vizinhas não vão)" : ""}. Conferir</summary>
        <div class="ia-ctx-corpo">${fontes.map((f) => `<div class="ia-ctx-fonte"><div class="small muted">${esc(f.origem)}</div><pre class="ia-ctx-txt">${marcar(f.trecho)}</pre></div>`).join("")}</div>
      </details>`
    : "";
  // Onda 3a (B9): a mesma conversa da questão. Várias perguntas seguidas, com a resposta chegando aos poucos;
  // a conversa fica guardada (por dispositivo ou por trecho) e continua quando o trecho for aberto de novo.
  const tipo = opts.oQue ? "trecho" : "dispositivo";
  const alvoId = id && !opts.oQue ? id : `t${hashCurto(`${ref}|${trecho}`)}`;
  const contexto = [`${oQue.toUpperCase()}${ref ? ` (${ref})` : ""}:`, trecho, comCtx ? `\nCOMO LER O CONTEXTO: ${comCtx.trim()}` : "",
    fontes.length ? `\nCONTEXTO DO MATERIAL:\n${fontes.map((f, i) => `[${i + 1}] (${f.origem})\n${f.trecho}`).join("\n\n")}` : ""].filter(Boolean).join("\n");
  const alvo = { tipo, id: alvoId, titulo: ref || trecho.slice(0, 80), contexto, rotulo: `o ${oQue}${ref ? ` (${ref})` : ""}` };
  abrirConversaPorAlvo(alvo);
  const explicar = `Explique em outras palavras este ${oQue}: o que significa, as pegadinhas de prova e as palavras-chave.`;
  const corpoHTML = () => `<div class="card ia-trecho-box">
      ${ref ? `<div class="muted small">${icone(opts.oQue ? "book-open" : "scroll-text")} ${esc(ref)}</div>` : ""}
      <blockquote class="ia-trecho">${esc(trecho)}</blockquote>
      ${ctxHTML}
      ${(store.conversaDe(tipo, alvoId)?.mensagens || []).length ? "" : `<div class="ia-sugestoes"><button type="button" class="chip-sug" data-ia-sug="${esc(explicar)}">${icone("sparkles")} Explicar em outras palavras</button><button type="button" class="chip-sug" data-ia-sug="Que pegadinhas as bancas costumam fazer com isto?">Pegadinhas de prova</button><button type="button" class="chip-sug" data-ia-sug="Dê um exemplo prático de aplicação.">Um exemplo prático</button></div>`}
      ${conversaHTML(store, alvo, { placeholder: opts.oQue ? "Pergunte sobre este trecho…" : "Pergunte sobre este dispositivo…" })}
    </div>`;
  abrirJanela({
    titulo: opts.titulo || "Perguntar à IA",
    corpoHTML: `<div data-ia-trecho>${corpoHTML()}</div>`,
    aoMontar: (overlay) => {
      const corpo = overlay.querySelector("[data-ia-trecho]");
      const repintar = () => {
        const campo = corpo.querySelector(".pr-campo"); const rasc = campo ? campo.value : "";
        corpo.innerHTML = corpoHTML();
        const novo = corpo.querySelector(".pr-campo"); if (novo && rasc) novo.value = rasc;
      };
      ligarPosResposta(corpo, store);
      bindActions(corpo, acoesPosResposta(store, app, { repintar, alvoDe: () => alvo }));
      corpo.addEventListener("click", (e) => {
        const b = e.target.closest("[data-ia-sug]"); if (!b) return;
        const campo = corpo.querySelector(".pr-campo"); if (!campo) return;
        campo.value = b.getAttribute("data-ia-sug");
        corpo.querySelector('[data-action="pr-enviar"]')?.click();
      });
      setTimeout(() => corpo.querySelector(".pr-campo")?.focus({ preventScroll: true }), 30);
      // F74 E9: «Explicar o artigo ✦» abre a mesma conversa e já faz a pergunta. Auditoria F74 (defeito 8): também
      // quando a conversa já começou (aí o chip de sugestão não existe, e a pergunta vai direto pelo campo).
      if (opts.explicar) setTimeout(() => {
        const campo = corpo.querySelector(".pr-campo");
        if (!campo) return;
        campo.value = explicar;
        corpo.querySelector('[data-action="pr-enviar"]')?.click();
      }, 60);
    },
  });
}
function hashCurto(t) { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }

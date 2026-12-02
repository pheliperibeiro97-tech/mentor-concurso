// LEITOR COM ANOTAÇÕES — painel duplo (Onda 6, 29/11/2026).
//
// Abre um material na página escolhida: o TEXTO da página à esquerda e, à direita, as anotações
// e notas daquela página. No celular, as duas metades viram abas ("Texto" e "Notas").
// Selecionar um trecho mostra uma barrinha: grifar em 3 cores, comentar ou GERAR (v0.23: abre o
// Estúdio só com aquele trecho, e o que nascer dele guarda material e página). A anotação fica
// ancorada por página + citação + contexto (src/ancoras.js): se a página mudar, ela é
// reencontrada; se não for achada com segurança, aparece como "a revalidar", com o trecho
// citado, para o aluno escolher de novo — nunca pintada em outro lugar.
// Funciona sobre o texto extraído, então vale para todo material, com ou sem o PDF guardado.

import { esc } from "./util.js";
import { icone } from "./icones.js";
import { toast, confirmar, prenderFoco, fecharAnimado } from "./ui.js";
import { segmentos } from "./ancoras.js";

const CORES = { amarelo: "Importante", verde: "Entendi / revisar", vermelho: "Cai em prova" };
let aberto = null;

export async function abrirLeitor(app, docId, pagina = 1) {
  const { store } = app;
  if (aberto) aberto.fechar();
  try { await store.garantirConteudoDoc(docId); } catch (_) {}
  const d = store.get().documentos.find((x) => x.id === docId);
  const paginas = d && Array.isArray(d.paginas) ? d.paginas.filter((p) => p && p.n) : [];
  if (!paginas.length) return toast("Este material ainda não tem texto por página para ler aqui.", "erro");
  let idx = Math.max(0, paginas.findIndex((p) => p.n === pagina));
  let aba = "texto"; // celular
  let reancorandoId = null;

  const ov = document.createElement("div");
  ov.className = "modal-overlay leitor-ov";
  ov.innerHTML = `<div class="leitor" role="dialog" aria-modal="true" aria-label="Leitor de ${esc(d.titulo)}"></div>`;
  document.body.appendChild(ov);
  const caixa = ov.querySelector(".leitor");
  const soltarFoco = prenderFoco(ov);
  const barra = document.createElement("div");
  barra.className = "leitor-barra";
  barra.hidden = true;
  barra.innerHTML = Object.entries(CORES).map(([c, rot]) => `<button type="button" class="leitor-cor cor-${c}" data-cor="${c}" title="Grifar: ${esc(rot)}" aria-label="Grifar: ${esc(rot)}"></button>`).join("") + `<button type="button" class="leitor-comentar" data-comentar title="Grifar e comentar" aria-label="Grifar e comentar">${icone("message-square")}</button>`
    + `<span class="leitor-barra-sep" aria-hidden="true"></span><button type="button" class="leitor-gerar" data-gerar title="Gerar questões ou flashcards deste trecho" aria-label="Gerar questões ou flashcards deste trecho">${icone("sparkles")} Gerar</button>`;
  ov.appendChild(barra);

  const pg = () => paginas[idx];
  const anots = () => store.anotacoesDoDoc(docId);

  function desenhar() {
    // Página nova (ou redesenho): a barra da seleção anterior some — nunca se gera/grifa de uma
    // seleção que já não está na tela.
    barra.hidden = true; barra._sel = null;
    const p = pg();
    const loc = store.conferirAnotacoesDaPagina(docId, p.n);
    const daPagina = anots().filter((a) => a.pagina === p.n);
    const porId = new Map(daPagina.map((a) => [a.id, a]));
    const seg = segmentos(p.texto || "", loc);
    const textoHTML = seg.map((s) => (s.id ? `<mark class="ann cor-${esc(porId.get(s.id)?.cor || "amarelo")}" data-ann="${esc(s.id)}">${esc(s.texto)}</mark>` : esc(s.texto))).join("");
    const outras = anots().filter((a) => a.pagina !== p.n).sort((a, b) => a.pagina - b.pagina);
    const item = (a) => `<li class="ann-item${a.estado === "revalidar" ? " ann-revalidar" : ""}" data-ann-item="${esc(a.id)}">
        <span class="ann-cit cor-${esc(a.cor)}">«${esc(a.citacao.length > 160 ? a.citacao.slice(0, 158) + "…" : a.citacao)}»</span>
        ${a.estado === "revalidar" ? `<span class="small ann-aviso">${icone("triangle-alert")} O texto desta página mudou e o trecho não foi reencontrado com segurança. ${reancorandoId === a.id ? "<b>Selecione o trecho certo no texto.</b>" : `<button type="button" class="lnk" data-reancorar="${esc(a.id)}">escolher de novo</button>`}</span>` : ""}
        <textarea class="ann-nota input" rows="2" data-nota="${esc(a.id)}" placeholder="Comentário (opcional)">${esc(a.nota || "")}</textarea>
        <span class="small ann-acoes">${Object.keys(CORES).map((c) => `<button type="button" class="leitor-cor mini cor-${c}${a.cor === c ? " on" : ""}" data-mudar-cor="${c}" data-id="${esc(a.id)}" title="${esc(CORES[c])}"></button>`).join("")} <button type="button" class="lnk lnk-danger" data-apagar="${esc(a.id)}">apagar</button></span>
      </li>`;
    caixa.innerHTML = `
      <header class="leitor-topo">
        <b class="leitor-titulo" title="${esc(d.titulo)}">${esc(d.titulo)}</b>
        <span class="leitor-pag">
          <button type="button" class="btn btn-ghost btn-sm" data-pag="-1" ${idx === 0 ? "disabled" : ""} aria-label="Página anterior">${icone("chevron-left")}</button>
          <span>pág. ${p.n} <span class="muted">de ${paginas[paginas.length - 1].n}</span></span>
          <button type="button" class="btn btn-ghost btn-sm" data-pag="1" ${idx === paginas.length - 1 ? "disabled" : ""} aria-label="Próxima página">${icone("chevron-right")}</button>
        </span>
        <span class="leitor-abas" role="tablist">
          <button type="button" role="tab" aria-selected="${aba === "texto"}" class="${aba === "texto" ? "on" : ""}" data-aba="texto">Texto</button>
          <button type="button" role="tab" aria-selected="${aba === "notas"}" class="${aba === "notas" ? "on" : ""}" data-aba="notas">Notas (${daPagina.length})</button>
        </span>
        <button type="button" class="btn btn-ghost btn-sm" data-fechar aria-label="Fechar">${icone("x")}</button>
      </header>
      <div class="leitor-corpo aba-${aba}">
        <article class="leitor-texto" tabindex="0">${textoHTML || '<span class="muted">(página sem texto)</span>'}</article>
        <aside class="leitor-notas">
          <p class="small muted u-m-0">Selecione um trecho do texto para grifar, comentar ou gerar questões e flashcards dele.</p>
          <p class="small muted u-m-0 leitor-dica-teclado">${icone("keyboard")} Pelo teclado: ligue a navegação por cursor com <kbd>F7</kbd>, selecione com <kbd>Shift</kbd> + setas e use <kbd>Tab</kbd> para chegar às ações; <kbd>Esc</kbd> fecha a barra.</p>
          <ul class="ann-lista">${daPagina.map(item).join("") || ""}</ul>
          <label class="small u-mt-8" style="display:block">Nota sobre esta página <span class="muted">(vai para a Caixa de entrada, ligada ao tópico)</span>
            <textarea class="input leitor-nota-pag" rows="3" placeholder="Ex.: o prazo da apelação conta em dias úteis"></textarea></label>
          <button type="button" class="btn btn-soft btn-sm u-mt-4" data-nota-pagina>Guardar nota</button>
          ${outras.length ? `<details class="u-mt-8"><summary class="small">Anotações em outras páginas (${outras.length})</summary><ul class="ann-lista">${outras.map((a) => `<li class="small"><button type="button" class="lnk" data-ir-pag="${a.pagina}">pág. ${a.pagina}</button> «${esc(a.citacao.slice(0, 90))}»${a.nota ? ` — ${esc(a.nota.slice(0, 80))}` : ""}</li>`).join("")}</ul></details>` : ""}
        </aside>
      </div>`;
  }

  // Seleção → offsets no texto da página (o <article> tem exatamente o texto da página).
  function selecaoNoTexto() {
    const sel = window.getSelection();
    const art = caixa.querySelector(".leitor-texto");
    if (!sel || sel.isCollapsed || !art || !art.contains(sel.anchorNode) || !art.contains(sel.focusNode)) return null;
    const r = sel.getRangeAt(0);
    const pre = document.createRange();
    pre.selectNodeContents(art);
    pre.setEnd(r.startContainer, r.startOffset);
    const inicio = pre.toString().length;
    const fim = inicio + r.toString().length;
    return fim > inicio ? { inicio, fim, rect: r.getBoundingClientRect() } : null;
  }
  function mostrarBarra() {
    const s = selecaoNoTexto();
    if (!s) { barra.hidden = true; return; }
    if (reancorandoId) {
      store.reancorarAnotacao(reancorandoId, s.inicio, s.fim);
      reancorandoId = null;
      window.getSelection().removeAllRanges();
      toast("Anotação reposicionada.", "ok");
      return desenhar();
    }
    barra.hidden = false;
    barra.style.top = Math.max(8, s.rect.top - 44) + "px";
    barra.style.left = Math.max(8, Math.min(window.innerWidth - 200, s.rect.left)) + "px";
    barra._sel = s;
  }
  let mouseApertado = false;
  caixa.addEventListener("mousedown", () => { mouseApertado = true; });
  caixa.addEventListener("mouseup", () => { mouseApertado = false; setTimeout(mostrarBarra, 0); });
  caixa.addEventListener("keyup", (e) => { if (e.shiftKey) setTimeout(mostrarBarra, 0); });
  document.addEventListener("selectionchange", aoMudarSelecao);
  // TOQUE (celular): a seleção por toque longo não dá mouseup — a barra aparece quando a seleção
  // assenta. Com o mouse apertado (arrastando) espera o mouseup; reposicionar anotação só por gesto.
  let assentar = null;
  function aoMudarSelecao() {
    const s = selecaoNoTexto();
    if (!s) {
      if (!barra.matches(":hover") && !barra.contains(document.activeElement)) barra.hidden = true;
      return;
    }
    clearTimeout(assentar);
    if (mouseApertado || reancorandoId) return;
    assentar = setTimeout(() => { if (selecaoNoTexto()) mostrarBarra(); }, 350);
  }
  // TECLADO: com a barra aberta, Tab no texto leva às ações dela; Escape na barra volta ao texto
  // (a seleção fica guardada na barra — focar um botão não a perde).
  caixa.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || e.shiftKey || barra.hidden || !e.target.closest(".leitor-texto")) return;
    const b = barra.querySelector("button");
    if (b) { e.preventDefault(); b.focus(); }
  });
  barra.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); barra.hidden = true; caixa.querySelector(".leitor-texto")?.focus(); }
  });

  barra.addEventListener("mousedown", (e) => e.preventDefault()); // não perde a seleção
  barra.addEventListener("click", (e) => {
    const s = barra._sel;
    if (!s) { barra.hidden = true; return; }
    const b = e.target.closest("button");
    if (!b) return;
    // GERAR: captura o texto e a origem ANTES de soltar a seleção; não grifa nada.
    if (b.hasAttribute("data-gerar")) {
      const texto = (pg().texto || "").slice(s.inicio, s.fim);
      barra.hidden = true;
      window.getSelection().removeAllRanges();
      import("./screens/seletor-escopo.js").then(({ abrirSeletorEscopo }) => abrirSeletorEscopo(app, {
        titulo: "Gerar do trecho", tipo: "questoes", escolherTipo: true,
        trecho: { texto, fonteId: docId, fonteTipo: "documento", titulo: d.titulo, pagina: pg().n, topicoId: store.topicoDaPagina(d, pg().n) || null },
        aoAbrirResultado: () => fechar(),
      }));
      return;
    }
    const a = store.addAnotacao({ docId, pagina: pg().n, inicio: s.inicio, fim: s.fim, cor: b.dataset.cor || "amarelo" });
    barra.hidden = true;
    window.getSelection().removeAllRanges();
    if (!a) return toast("Não consegui guardar a anotação.", "erro");
    if (b.hasAttribute("data-comentar")) aba = "notas";
    desenhar();
    if (b.hasAttribute("data-comentar")) caixa.querySelector(`[data-nota="${a.id}"]`)?.focus();
  });

  caixa.addEventListener("click", async (e) => {
    const t = e.target.closest("button, mark");
    if (!t) return;
    if (t.matches("[data-fechar]")) return fechar();
    if (t.dataset.pag) { idx = Math.min(paginas.length - 1, Math.max(0, idx + Number(t.dataset.pag))); reancorandoId = null; return desenhar(); }
    if (t.dataset.aba) { aba = t.dataset.aba; return desenhar(); }
    if (t.dataset.irPag) { const i = paginas.findIndex((p) => p.n === Number(t.dataset.irPag)); if (i >= 0) { idx = i; aba = "notas"; desenhar(); } return; }
    if (t.dataset.reancorar) { reancorandoId = t.dataset.reancorar; aba = "texto"; desenhar(); return toast("Selecione no texto o trecho certo desta anotação."); }
    if (t.dataset.mudarCor) { store.editarAnotacao(t.dataset.id, { cor: t.dataset.mudarCor }); return desenhar(); }
    if (t.dataset.apagar) { if (await confirmar("Apagar esta anotação?")) { store.removerAnotacao(t.dataset.apagar); desenhar(); } return; }
    if (t.matches("mark[data-ann]")) { aba = "notas"; desenhar(); caixa.querySelector(`[data-nota="${t.dataset.ann}"]`)?.focus(); return; }
    if (t.matches("[data-nota-pagina]")) {
      const ta = caixa.querySelector(".leitor-nota-pag");
      const texto = (ta.value || "").trim();
      if (!texto) return toast("Escreva a nota.", "erro");
      store.addNotaRapida({ texto: `${d.titulo} (pág. ${pg().n})\n${texto}`, topicoId: store.topicoDaPagina(d, pg().n), tela: "leitor" });
      ta.value = "";
      toast("Nota guardada na Caixa de entrada.", "ok");
    }
  });
  // Comentário: grava ao sair do campo.
  caixa.addEventListener("change", (e) => { const id = e.target.dataset && e.target.dataset.nota; if (id) store.editarAnotacao(id, { nota: e.target.value }); });
  const teclas = (e) => {
    // Outra janela por cima (ex.: o Estúdio aberto pelo «Gerar»): as teclas são dela.
    if (e.target && e.target !== document.body && !ov.contains(e.target)) return;
    if (e.target && barra.contains(e.target)) return; // a barra trata as próprias teclas (Escape fecha só ela)
    if (e.key === "Escape") { e.preventDefault(); fechar(); }
    if (e.target && /TEXTAREA|INPUT/.test(e.target.tagName)) return;
    if (e.key === "ArrowRight" && idx < paginas.length - 1) { idx++; desenhar(); }
    if (e.key === "ArrowLeft" && idx > 0) { idx--; desenhar(); }
  };
  document.addEventListener("keydown", teclas, true);
  function fechar() {
    document.removeEventListener("keydown", teclas, true);
    document.removeEventListener("selectionchange", aoMudarSelecao);
    barra.remove();
    soltarFoco();
    fecharAnimado(ov);
    aberto = null;
  }
  aberto = { fechar };
  desenhar();
  return aberto;
}

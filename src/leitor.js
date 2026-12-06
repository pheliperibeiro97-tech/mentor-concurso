// LEITOR COM ANOTAÇÕES — painel duplo (Onda 6, 29/11/2026; v0.26: vista PDF).
//
// Abre um material na página escolhida: à esquerda a PÁGINA, à direita as anotações e notas
// daquela página. A página tem duas vistas, num seletor no topo: «Texto» (a transcrição) e
// «PDF» (a página como ela é, desenhada pelo pdf.js com a camada de texto por cima). As duas
// vistas mostram e criam AS MESMAS anotações: selecionar um trecho, no texto ou sobre o PDF,
// mostra a barrinha (grifar em 3 cores, comentar ou gerar). A anotação fica ancorada no texto da
// página (página + citação + contexto, src/ancoras.js); no PDF ela é reencontrada pelo
// «esqueleto» das letras (sem espaços e hifenização de linha). O que não for reencontrado com
// segurança não é pintado em outro lugar.
// No celular, página e notas viram abas («Página» e «Notas»).
// A nota da página não se perde: o rascunho sobrevive a redesenhos e, ao trocar de página ou
// fechar com uma nota escrita e não guardada, o leitor pergunta se quer guardar.

import { registrarGuardaDeSaida } from "./saida.js";
import { esc } from "./util.js";
import { icone } from "./icones.js";
import { toast, confirmar, escolher, prenderFoco, fecharAnimado } from "./ui.js";
import { segmentos, compactar, selecaoPdfNaPagina, trechoNaCamada } from "./ancoras.js";

const CORES = { amarelo: "Importante", verde: "Entendi / revisar", vermelho: "Cai em prova" };
const CHAVE_MODO = "mentor_leitor_modo_v1";
let aberto = null;

export async function abrirLeitor(app, docId, pagina = 1) {
  const { store } = app;
  // Outro material por cima do atual (Dossiê, gravação, Materiais): a nota não guardada do
  // leitor aberto passa pela mesma pergunta; «Continuar escrevendo» mantém o atual e não abre o novo.
  if (aberto && !(await aberto.fechar())) return null;
  try { await store.garantirConteudoDoc(docId); } catch (_) {}
  const d = store.get().documentos.find((x) => x.id === docId);
  const paginas = d && Array.isArray(d.paginas) ? d.paginas.filter((p) => p && p.n) : [];
  if (!paginas.length) return toast("Este material ainda não tem texto por página para ler aqui.", "erro");
  let idx = Math.max(0, paginas.findIndex((p) => p.n === pagina));
  let aba = "texto"; // celular: "texto" (a página, em qualquer vista) | "notas"
  let reancorandoId = null;
  const temPdf = store.podeTerPdf(d);
  let modo = "texto";
  try { if (temPdf && localStorage.getItem(CHAVE_MODO) === "pdf") modo = "pdf"; } catch (_) { /* sem armazenamento */ }
  let rascunho = ""; // nota da página em edição (sobrevive aos redesenhos)

  // PDF: carregado uma vez, só quando a vista PDF é aberta.
  let pdfjs = null, pdfDoc = null, pdfErro = "", pdfCarregando = null;
  let cachePag = null; // { n, larg, el } da última página desenhada (evita redesenhar ao grifar)
  let renderToken = 0;

  const ov = document.createElement("div");
  ov.className = "modal-overlay leitor-ov";
  ov.innerHTML = `<div class="leitor" role="dialog" aria-modal="true" aria-label="Leitor de ${esc(d.titulo)}"></div>`;
  document.body.appendChild(ov);
  const caixa = ov.querySelector(".leitor");
  const soltarFoco = prenderFoco(ov);
  const barra = document.createElement("div");
  barra.className = "leitor-barra";
  barra.hidden = true;
  barra.innerHTML = Object.entries(CORES).map(([c, rot]) => `<button type="button" class="leitor-cor cor-${c}" data-cor="${c}" title="Grifar: ${esc(rot)}" aria-label="Grifar: ${esc(rot)}"></button>`).join("") + `<button type="button" class="leitor-comentar" data-comentar title="Grifar e anotar" aria-label="Grifar e anotar">${icone("message-square")}</button>`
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
    const ultima = paginas[paginas.length - 1].n;
    const vistaPdf = modo === "pdf";
    caixa.innerHTML = `
      <header class="leitor-topo">
        <b class="leitor-titulo" title="${esc(d.titulo)}">${esc(d.titulo)}</b>
        <span class="seg leitor-modo" role="group" aria-label="Ver a página como">
          <button type="button" data-modo="texto" class="${!vistaPdf ? "on" : ""}" aria-pressed="${!vistaPdf}">${icone("file-text")} Texto</button>
          <button type="button" data-modo="pdf" class="${vistaPdf ? "on" : ""}" aria-pressed="${vistaPdf}" ${temPdf ? "" : `disabled data-tip="Este material não tem o PDF neste aparelho (só o texto). Vincule o arquivo original no menu do material." data-tip-pos="bottom"`}>${icone("book-open")} PDF</button>
        </span>
        <span class="leitor-pag">
          <button type="button" class="btn btn-ghost btn-sm" data-pag="-1" ${idx === 0 ? "disabled" : ""} aria-label="Página anterior">${icone("chevron-left")}</button>
          <span>pág. ${p.n} <span class="muted">de ${ultima}</span></span>
          <button type="button" class="btn btn-ghost btn-sm" data-pag="1" ${idx === paginas.length - 1 ? "disabled" : ""} aria-label="Próxima página">${icone("chevron-right")}</button>
        </span>
        <span class="leitor-abas" role="tablist">
          <button type="button" role="tab" aria-selected="${aba === "texto"}" class="${aba === "texto" ? "on" : ""}" data-aba="texto">Página</button>
          <button type="button" role="tab" aria-selected="${aba === "notas"}" class="${aba === "notas" ? "on" : ""}" data-aba="notas">Notas (${daPagina.length})</button>
        </span>
        <button type="button" class="btn btn-ghost btn-sm" data-fechar aria-label="Fechar">${icone("x")}</button>
      </header>
      <div class="leitor-corpo aba-${aba}">
        ${vistaPdf
          ? `<div class="leitor-pdf" tabindex="0" aria-label="Página ${p.n} em PDF"><div class="leitor-pdf-msg"><span class="mini-spin"></span> <span class="leitor-pdf-prog">Abrindo o PDF…</span></div></div>`
          : `<article class="leitor-texto" tabindex="0">${textoHTML || '<span class="muted">(página sem texto)</span>'}</article>`}
        <aside class="leitor-notas">
          <p class="small muted u-m-0">Selecione um trecho ${vistaPdf ? "sobre o PDF" : "do texto"} para grifar, anotar ou gerar questões e flashcards dele. Os grifos aparecem nas duas vistas.</p>
          <p class="small muted u-m-0 leitor-dica-teclado">${icone("keyboard")}<span>Pelo teclado: ligue a navegação por cursor com <kbd>F7</kbd>, selecione com <kbd>Shift</kbd> e as setas e use <kbd>Tab</kbd> para chegar às ações; <kbd>Esc</kbd> fecha a barra.</span></p>
          <ul class="ann-lista">${daPagina.map(item).join("") || ""}</ul>
          <label class="small u-mt-8 leitor-nota-rot">Nota sobre esta página <span class="muted">(vai para a Caixa de entrada, ligada ao tópico)</span>
            <textarea class="input leitor-nota-pag" rows="3" placeholder="Ex.: o prazo da apelação conta em dias úteis">${esc(rascunho)}</textarea></label>
          <button type="button" class="btn btn-soft btn-sm u-mt-4" data-nota-pagina>Guardar nota</button>
          ${outras.length ? `<details class="u-mt-8"><summary class="small">Anotações em outras páginas (${outras.length})</summary><ul class="ann-lista">${outras.map((a) => `<li class="small"><button type="button" class="lnk" data-ir-pag="${a.pagina}">pág. ${a.pagina}</button> «${esc(a.citacao.slice(0, 90))}»${a.nota ? ` · ${esc(a.nota.slice(0, 80))}` : ""}</li>`).join("")}</ul></details>` : ""}
        </aside>
      </div>`;
    if (vistaPdf) montarPdf();
  }

  // ---------------------------------------------------------------- vista PDF
  async function carregarPdf() {
    if (pdfDoc || pdfErro) return;
    if (!pdfCarregando) {
      pdfCarregando = (async () => {
        // Original grande (lido em pedaços): o aviso mostra quanto já veio.
        const r = await store.pdfParaLer(docId, { aoProgresso: (f) => { const el = caixa.querySelector(".leitor-pdf-prog"); if (el && f < 1) el.textContent = `Abrindo o PDF… ${Math.round(f * 100)}%`; } });
        if (!r) { pdfErro = "O PDF deste material não está neste aparelho (só o texto). Vincule o arquivo original no menu do material, ou leia pela vista Texto."; return; }
        pdfjs = await import("pdfjs-dist");
        const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
        pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
        pdfDoc = await pdfjs.getDocument({ data: r.bytes }).promise;
      })().catch((e) => {
        const m = String(e && e.message ? e.message : e).replace(/\.\s*$/, "");
        // Recusa explicada pelo app («Este PDF tem 120 MB…») vai como está; o resto é falha.
        pdfErro = `${/^Este PDF /.test(m) ? m : `Não consegui abrir o PDF: ${m}`}. Leia pela vista Texto, ou use «Abrir no programa do computador» no menu do material.`;
      });
    }
    await pdfCarregando;
  }

  async function montarPdf() {
    const cont = caixa.querySelector(".leitor-pdf");
    if (!cont) return;
    const token = ++renderToken;
    const n = pg().n;
    await carregarPdf();
    if (token !== renderToken || !cont.isConnected) return;
    const msg = (t) => { cont.innerHTML = `<div class="leitor-pdf-msg">${icone("file-text")}<p>${esc(t)}</p><button type="button" class="btn btn-soft btn-sm" data-modo="texto">Ver o texto da página</button></div>`; };
    if (!pdfDoc) return msg(pdfErro || "Não consegui abrir o PDF.");
    if (n > pdfDoc.numPages) return msg(`O PDF tem ${pdfDoc.numPages} páginas; esta é a página ${n} do texto.`);
    const larg = Math.max(280, Math.min(1100, cont.clientWidth - 32));
    if (cachePag && cachePag.n === n && cachePag.larg === larg) {
      cont.innerHTML = "";
      cont.appendChild(cachePag.el);
      return pintarGrifosPdf();
    }
    try {
      const page = await pdfDoc.getPage(n);
      const escala = larg / page.getViewport({ scale: 1 }).width;
      const vp = page.getViewport({ scale: escala });
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const wrap = document.createElement("div");
      wrap.className = "pdf-page leitor-pdf-pag";
      wrap.style.width = vp.width + "px";
      wrap.style.height = vp.height + "px";
      wrap.style.setProperty("--scale-factor", String(escala));
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(vp.width * dpr);
      canvas.height = Math.floor(vp.height * dpr);
      canvas.style.width = vp.width + "px";
      canvas.style.height = vp.height + "px";
      const grifos = document.createElement("div");
      grifos.className = "leitor-pdf-grifos";
      const camada = document.createElement("div");
      camada.className = "textLayer";
      wrap.append(canvas, grifos, camada);
      await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null }).promise;
      if (token !== renderToken) return;
      const tl = new pdfjs.TextLayer({ textContentSource: await page.getTextContent(), container: camada, viewport: vp });
      await tl.render();
      if (token !== renderToken || !cont.isConnected) return;
      if (cachePag && cachePag.el !== wrap) { const c = cachePag.el.querySelector("canvas"); if (c) { c.width = 0; c.height = 0; } }
      cachePag = { n, larg, el: wrap };
      cont.innerHTML = "";
      cont.appendChild(wrap);
      pintarGrifosPdf();
    } catch (e) {
      if (token === renderToken) msg(`Não consegui desenhar esta página do PDF: ${e && e.message ? e.message : e}`);
    }
  }

  // Esqueleto da camada de texto do PDF com o mapa de volta para (nó, posição).
  function esqueletoCamada(camada) {
    const pos = [];
    let s = "";
    const w = document.createTreeWalker(camada, NodeFilter.SHOW_TEXT);
    let no;
    while ((no = w.nextNode())) {
      const t = no.data;
      for (let i = 0; i < t.length; i++) {
        const c = compactar(t[i]).s;
        for (const x of c) { s += x; pos.push([no, i]); }
      }
    }
    return { s, pos };
  }

  // Pinta os grifos da página sobre o PDF (retângulos sob a camada de texto, que segue
  // selecionável). Anotação «a revalidar» ou não reencontrada no PDF não é pintada.
  function pintarGrifosPdf() {
    const wrap = caixa.querySelector(".leitor-pdf-pag");
    if (!wrap) return;
    const camada = wrap.querySelector(".textLayer");
    const grifos = wrap.querySelector(".leitor-pdf-grifos");
    grifos.innerHTML = "";
    const p = pg();
    const loc = store.conferirAnotacoesDaPagina(docId, p.n);
    const porId = new Map(anots().filter((a) => a.pagina === p.n).map((a) => [a.id, a]));
    const esq = esqueletoCamada(camada);
    const base = wrap.getBoundingClientRect();
    let naoAchadas = 0;
    for (const l of loc) {
      if (l.estado === "revalidar" || !(l.fim > l.inicio)) continue;
      const tr = trechoNaCamada(p.texto || "", l.inicio, l.fim, esq.s);
      if (!tr) { naoAchadas++; continue; }
      const [a, b] = [esq.pos[tr[0]], esq.pos[tr[1] - 1]];
      const rg = document.createRange();
      rg.setStart(a[0], a[1]);
      rg.setEnd(b[0], b[1] + 1);
      const cor = (porId.get(l.id) && porId.get(l.id).cor) || "amarelo";
      for (const r of rg.getClientRects()) {
        if (r.width < 1 || r.height < 1) continue;
        const m = document.createElement("span");
        m.className = `leitor-pdf-grifo cor-${cor}`;
        m.dataset.ann = l.id;
        m.style.left = r.left - base.left + "px";
        m.style.top = r.top - base.top + "px";
        m.style.width = r.width + "px";
        m.style.height = r.height + "px";
        grifos.appendChild(m);
      }
    }
    wrap.dataset.naoAchadas = String(naoAchadas);
  }

  // ---------------------------------------------------------------- seleção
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
  // Seleção sobre o PDF → offsets no texto da página, pelo esqueleto das letras.
  function selecaoNoPdf() {
    const sel = window.getSelection();
    const camada = caixa.querySelector(".leitor-pdf-pag .textLayer");
    if (!sel || sel.isCollapsed || !camada || !camada.contains(sel.anchorNode) || !camada.contains(sel.focusNode)) return null;
    const r = sel.getRangeAt(0);
    const pre = document.createRange();
    pre.selectNodeContents(camada);
    pre.setEnd(r.startContainer, r.startOffset);
    const pos = compactar(pre.toString()).s.length;
    const achado = selecaoPdfNaPagina(pg().texto || "", r.toString(), pos);
    if (!achado) return { naoAchado: true, rect: r.getBoundingClientRect() };
    return { ...achado, rect: r.getBoundingClientRect() };
  }
  const selecaoAtual = () => (modo === "pdf" ? selecaoNoPdf() : selecaoNoTexto());

  let avisouNaoAchado = false;
  function mostrarBarra() {
    const s = selecaoAtual();
    if (!s) { barra.hidden = true; return; }
    if (s.naoAchado) {
      barra.hidden = true;
      if (!avisouNaoAchado) { avisouNaoAchado = true; toast("Esse trecho do PDF não está igual no texto desta página (figura, tabela ou texto escaneado). Grife pela vista Texto.", "erro", { duracao: 7000 }); }
      return;
    }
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
  caixa.addEventListener("mousedown", () => { mouseApertado = true; avisouNaoAchado = false; });
  caixa.addEventListener("mouseup", () => { mouseApertado = false; setTimeout(mostrarBarra, 0); });
  caixa.addEventListener("keyup", (e) => { if (e.shiftKey) setTimeout(mostrarBarra, 0); });
  document.addEventListener("selectionchange", aoMudarSelecao);
  // TOQUE (celular): a seleção por toque longo não dá mouseup — a barra aparece quando a seleção
  // assenta. Com o mouse apertado (arrastando) espera o mouseup; reposicionar anotação só por gesto.
  let assentar = null;
  function aoMudarSelecao() {
    const s = selecaoAtual();
    if (!s) {
      if (!barra.matches(":hover") && !barra.contains(document.activeElement)) barra.hidden = true;
      return;
    }
    clearTimeout(assentar);
    if (mouseApertado || reancorandoId) return;
    assentar = setTimeout(() => { if (selecaoAtual()) mostrarBarra(); }, 350);
  }
  // TECLADO: com a barra aberta, Tab na página leva às ações dela; Escape na barra volta à página
  // (a seleção fica guardada na barra — focar um botão não a perde).
  caixa.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || e.shiftKey || barra.hidden || !e.target.closest(".leitor-texto, .leitor-pdf")) return;
    const b = barra.querySelector("button");
    if (b) { e.preventDefault(); b.focus(); }
  });
  barra.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); barra.hidden = true; caixa.querySelector(".leitor-texto, .leitor-pdf")?.focus(); }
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
        // O resultado já está gravado; sair do leitor para vê-lo também passa pela pergunta da nota.
        aoAbrirResultado: () => fechar(),
      }));
      return;
    }
    salvarComentarios();
    const a = store.addAnotacao({ docId, pagina: pg().n, inicio: s.inicio, fim: s.fim, cor: b.dataset.cor || "amarelo" });
    barra.hidden = true;
    window.getSelection().removeAllRanges();
    if (!a) return toast("Não consegui guardar a anotação.", "erro");
    if (b.hasAttribute("data-comentar")) aba = "notas";
    desenhar();
    if (b.hasAttribute("data-comentar")) caixa.querySelector(`[data-nota="${a.id}"]`)?.focus();
  });

  // ---------------------------------------------------------------- notas
  // Comentários das anotações: gravam ao sair do campo (change) e, por garantia, antes de trocar
  // de página, de vista ou fechar (Esc fecha sem tirar o foco do campo, e o change não viria).
  function salvarComentarios() {
    const porId = new Map(anots().map((a) => [a.id, a]));
    caixa.querySelectorAll("textarea[data-nota]").forEach((ta) => {
      const a = porId.get(ta.dataset.nota);
      if (a && (a.nota || "") !== ta.value) store.editarAnotacao(a.id, { nota: ta.value });
    });
  }
  function guardarNota() {
    const texto = rascunho.trim();
    if (!texto) { toast("Escreva a nota.", "erro"); return false; }
    store.addNotaRapida({ texto: `${d.titulo} (pág. ${pg().n})\n${texto}`, topicoId: store.topicoDaPagina(d, pg().n), tela: "leitor" });
    rascunho = "";
    const ta = caixa.querySelector(".leitor-nota-pag");
    if (ta) ta.value = "";
    toast("Nota guardada na Caixa de entrada.", "ok");
    return true;
  }
  // Antes de sair da página (ou fechar): nota escrita e não guardada → pergunta.
  // Pergunta já aberta (Esc e, em seguida, o X da janela): a segunda chamada espera a mesma
  // resposta em vez de empilhar outro aviso.
  let perguntaAberta = null;
  function podeSairDaPagina() {
    if (!perguntaAberta) perguntaAberta = perguntarSobreNota().finally(() => { perguntaAberta = null; });
    return perguntaAberta;
  }
  async function perguntarSobreNota() {
    salvarComentarios();
    if (!rascunho.trim()) return true;
    const v = await escolher(`Você escreveu uma nota na pág. ${pg().n} e ainda não guardou. Quer guardar a nota?`, [
      { label: "Guardar nota", value: "guardar", cls: "btn-primary" },
      { label: "Descartar", value: "descartar" },
      { label: "Continuar escrevendo", value: "voltar" },
    ]);
    if (v === "guardar") return guardarNota();
    if (v === "descartar") { rascunho = ""; return true; }
    const ta = caixa.querySelector(".leitor-nota-pag");
    if (ta) { mostrarAba("notas"); ta.focus(); }
    return false;
  }
  // Celular: troca a aba sem redesenhar (preserva o foco e o texto do campo). Corpo, botões e
  // aria-selected mudam juntos.
  function mostrarAba(nova) {
    aba = nova;
    const corpo = caixa.querySelector(".leitor-corpo");
    if (corpo) { corpo.classList.remove("aba-texto", "aba-notas"); corpo.classList.add(`aba-${nova}`); }
    caixa.querySelectorAll(".leitor-abas [data-aba]").forEach((b) => {
      const on = b.dataset.aba === nova;
      b.classList.toggle("on", on);
      b.setAttribute("aria-selected", String(on));
    });
  }
  async function irParaIndice(novo, abaDepois) {
    if (novo === idx || novo < 0 || novo > paginas.length - 1) return;
    if (!(await podeSairDaPagina())) return;
    idx = novo; reancorandoId = null;
    if (abaDepois) aba = abaDepois;
    desenhar();
  }

  caixa.addEventListener("input", (e) => { if (e.target.classList && e.target.classList.contains("leitor-nota-pag")) rascunho = e.target.value; });
  caixa.addEventListener("click", async (e) => {
    const t = e.target.closest("button, mark");
    if (!t || t.disabled) return;
    if (t.matches("[data-fechar]")) return fechar();
    if (t.dataset.modo) {
      if (t.dataset.modo === modo) return;
      salvarComentarios();
      modo = t.dataset.modo;
      try { localStorage.setItem(CHAVE_MODO, modo); } catch (_) { /* sem armazenamento */ }
      aba = "texto";
      return desenhar();
    }
    if (t.dataset.pag) return irParaIndice(Math.min(paginas.length - 1, Math.max(0, idx + Number(t.dataset.pag))));
    if (t.dataset.aba) { salvarComentarios(); aba = t.dataset.aba; return desenhar(); }
    if (t.dataset.irPag) { const i = paginas.findIndex((p) => p.n === Number(t.dataset.irPag)); if (i >= 0) irParaIndice(i, "notas"); return; }
    if (t.dataset.reancorar) { reancorandoId = t.dataset.reancorar; aba = "texto"; if (modo !== "texto") modo = "texto"; desenhar(); return toast("Selecione no texto o trecho certo desta anotação."); }
    if (t.dataset.mudarCor) { salvarComentarios(); store.editarAnotacao(t.dataset.id, { cor: t.dataset.mudarCor }); return desenhar(); }
    if (t.dataset.apagar) { if (await confirmar("Apagar esta anotação?")) { salvarComentarios(); store.removerAnotacao(t.dataset.apagar); desenhar(); } return; }
    if (t.matches("mark[data-ann]")) { aba = "notas"; desenhar(); caixa.querySelector(`[data-nota="${t.dataset.ann}"]`)?.focus(); return; }
    if (t.matches("[data-nota-pagina]")) guardarNota();
  });
  // Comentário: grava ao sair do campo.
  caixa.addEventListener("change", (e) => { const id = e.target.dataset && e.target.dataset.nota; if (id) store.editarAnotacao(id, { nota: e.target.value }); });
  // Redimensionar a janela: a página do PDF é redesenhada na largura nova.
  let redim = null;
  const aoRedimensionar = () => { clearTimeout(redim); redim = setTimeout(() => { if (modo === "pdf") montarPdf(); }, 200); };
  window.addEventListener("resize", aoRedimensionar);
  const teclas = (e) => {
    // Outra janela por cima (ex.: o Estúdio aberto pelo «Gerar», a pergunta da nota): as teclas são dela.
    if (e.target && e.target !== document.body && !ov.contains(e.target)) return;
    if (e.target && barra.contains(e.target)) return; // a barra trata as próprias teclas (Escape fecha só ela)
    // Esc: a pergunta da nota (se houver) abre DEPOIS deste evento; aberta durante ele, o mesmo
    // Esc chegava a ela e a fechava na hora.
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setTimeout(() => fechar(), 0); return; }
    if (e.target && /TEXTAREA|INPUT/.test(e.target.tagName)) return;
    if (e.key === "ArrowRight" && idx < paginas.length - 1) { e.preventDefault(); irParaIndice(idx + 1); }
    if (e.key === "ArrowLeft" && idx > 0) { e.preventDefault(); irParaIndice(idx - 1); }
  };
  document.addEventListener("keydown", teclas, true);
  let fechando = false;
  // Devolve true se fechou (ou já estava fechando) e false se o aluno escolheu continuar escrevendo.
  async function fechar(forcar = false) {
    if (fechando) return true;
    if (!forcar && !(await podeSairDaPagina())) return false;
    fechando = true;
    salvarComentarios();
    document.removeEventListener("keydown", teclas, true);
    document.removeEventListener("selectionchange", aoMudarSelecao);
    window.removeEventListener("resize", aoRedimensionar);
    renderToken++;
    if (cachePag) { const c = cachePag.el.querySelector("canvas"); if (c) { c.width = 0; c.height = 0; } cachePag = null; }
    if (pdfDoc) { try { pdfDoc.destroy(); } catch (_) { /* já fechado */ } pdfDoc = null; }
    barra.remove();
    soltarFoco();
    fecharAnimado(ov);
    window.removeEventListener("beforeunload", aoSairDaJanela);
    tirarGuardaDeSaida();
    if (aberto && aberto.fechar === fechar) aberto = null;
    return true;
  }
  // Fechar a janela ou recarregar a página com nota escrita: o navegador pede confirmação.
  function aoSairDaJanela(e) { if (rascunho.trim()) { e.preventDefault(); e.returnValue = ""; } }
  window.addEventListener("beforeunload", aoSairDaJanela);
  // App de computador: o X da janela passa por aqui antes de gravar e encerrar (ver saida.js).
  const tirarGuardaDeSaida = registrarGuardaDeSaida(() => podeSairDaPagina());
  aberto = { fechar };
  desenhar();
  return aberto;
}

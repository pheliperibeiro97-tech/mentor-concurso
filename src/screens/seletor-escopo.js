// Seletor de escopo unificado para GERAR/EXTRAIR conteúdo (Flashcards, Questões, Itens C/E,
// Mapa mental, Resumo). Base ÚNICA: o MATERIAL importado. O usuário escolhe um material (aula)
// e, opcionalmente, um SUBTÓPICO do índice dele. A geração usa SEMPRE o conteúdo real do
// material (nunca "o conhecimento do Mentor" solto). Resolve um ESCOPO (store.resolverEscopo).
// Janela via abrirJanelaFluxo + shim { store, refresh } (o app.refresh real não alcança a
// janela, que vive fora do root) — mesmo padrão dos outros modais.
import { abrirJanelaFluxo, toast, avisoIA, campoMaterialHTML, ligarCampoMaterial, imprimir } from "../ui.js";
import { listarFontes, montarEscopoMulti } from "../fontes-multi.js";
import { lerArquivoTexto } from "../pdf.js";
import { sanitize } from "./resumos.js";
import { disciplinaDoDocumento } from "../estrutura.js";
import { esc, humanizarErroIA } from "../util.js";
import { icone } from "../icones.js";

// Cada tipo sabe seu rótulo, padrão de quantidade e como gerar/extrair pelo store.
const TIPOS = {
  flashcards: { rotulo: "flashcards", padrao: 6, pedeQuantidade: true, gerar: (s, e, n, d) => s.gerarFlashcardsDeEscopo(e, n, d), extrair: null },
  questoes: { rotulo: "questões", padrao: 5, pedeQuantidade: true, gerar: (s, e, n, d) => s.gerarQuestoesDeEscopo(e, n, d), extrair: (s, e) => s.extrairQuestoesDeEscopo(e) },
  ce: { rotulo: "itens Certo/Errado", padrao: 6, pedeQuantidade: true, gerar: (s, e, n, d) => s.gerarQuestoesCEDeEscopo(e, n, d), extrair: (s, e) => s.extrairQuestoesCEDeEscopo(e) },
  // Mapa: agora TAMBÉM pergunta a quantidade (coerência com as demais telas). Gera N mapas do
  // mesmo escopo (variações) chamando o gerador N vezes.
  mapa: { rotulo: "mapa mental", padrao: 1, pedeQuantidade: true, semNivel: true, gerar: async (s, e, n) => { const out = []; for (let i = 0; i < Math.max(1, n || 1); i++) out.push(await s.gerarMapaMentalDeEscopo(e)); return out; }, extrair: null },
  resumo: { rotulo: "resumo", padrao: 1, pedeQuantidade: false, gerar: (s, e) => s.gerarResumoDeEscopo(e), extrair: null },
};

// Tela que mostra o resultado de cada tipo (para onde navegar depois de gerar).
const DESTINO = { flashcards: "flashcards", questoes: "pratica", ce: "pratica-ce", mapa: "mapas", resumo: "resumos" };

// Contexto (disciplina · tópico) do material, para o usuário se situar.
function contextoDoMaterial(st, doc) {
  // A disciplina vem do MATERIAL (campo próprio), não do 1º tópico vinculado: material sem
  // vínculo nenhum mostrava contexto vazio, e material com vínculo herdado mostrava a
  // disciplina do vínculo — que é justamente o que podia estar errado.
  const disc = disciplinaDoDocumento(st, doc);
  const tid = doc && (doc.topicoId || (Array.isArray(doc.topicoIds) && doc.topicoIds[0]));
  const t = tid ? st.topicos.find((x) => x.id === tid) : null;
  if (disc && t) return `${disc.nome} · ${t.nome}`;
  if (disc) return disc.nome;
  return t ? t.nome : "";
}

export function abrirSeletorEscopo(app, { tipo = "flashcards", titulo = "Gerar com IA", permiteExtrair = false, varias = false, cadernoId = "" } = {}) {
  const store = app.store;
  if (!store.iaDisponivel()) return avisoIA(app, titulo);
  let cfg = TIPOS[tipo] || TIPOS.flashcards; // muda se a pessoa trocar múltipla escolha ↔ Certo/Errado
  // matBlocos: subtópicos (índices) marcados — pode ser mais de um, para gerar combinando
  // vários de uma vez (pedido do usuário: "e se eu quiser dois?"). Vazio = material inteiro.
  const estado = { docId: "", matBlocos: [], n: cfg.padrao, dificuldade: "medio",
    // Várias fontes: ids marcados ("doc:…", "res:…", "aula:…", "arq:…"), foco e arquivos soltos.
    varias: !!varias, sel: new Set(), foco: "", filtro: "", arquivos: {}, lendo: 0,
    // Resumo: em qual caderno a página nasce ("" = sem caderno).
    cadernoId: cadernoId || "" };
  let ocupado = false;
  let rerender = () => {};
  let fecharJanela = () => {};

  // Rótulo do lote: a tela de destino abre mostrando SÓ o que acabou de ser gerado.
  const rotuloLote = (escopo) => `de «${String((escopo && escopo.contexto) || "material").slice(0, 40)}»`;

  // Terminou de gerar/extrair: fecha a janela e ABRE a tela do resultado, como fazem os demais
  // fluxos (documentos.js, revtopico.js, mapa-mental.js). Antes daqui saía só um toast e um
  // app.refresh() com a janela ainda aberta por cima — no computador dava para ver a lista
  // atrás da caixa; no celular a janela ocupa a tela toda e a impressão era de que nada
  // acontecera depois de gerar.
  function abrirResultado(lote, rot, res) {
    fecharJanela();
    // Resumo vira PÁGINA do Caderno, aberta para editar (completar, reescrever, marcar) — e,
    // dali, «PDF». Antes ia para a lista de resumos.
    if (tipo === "resumo" && res && res.id) {
      if (estado.cadernoId) store.moverResumoParaCaderno(res.id, estado.cadernoId);
      app.navigate("resumos", { abrirPagina: res.id });
      return;
    }
    app.navigate(DESTINO[tipo] || "flashcards", { lote, loteRotulo: rot });
  }

  // Escopo = 1 material (com subtópico(s) opcionais — pode marcar mais de um).
  function escopoAtual() {
    if (!estado.docId) return { texto: "", modo: "material" };
    const bis = estado.matBlocos.length ? estado.matBlocos : null;
    const bi = bis && bis.length === 1 ? bis[0] : null;
    return store.resolverEscopo({ docId: estado.docId, bi, bis });
  }

  async function gerar() {
    if (ocupado) return;
    if (estado.varias) return gerarVarias();
    // Conteúdo sob demanda: neste aparelho o material pode existir só como ficha. Sem baixar
    // antes, `resolverEscopo` devolveria texto vazio e o usuário levaria um "escolha um
    // material" logo depois de ter escolhido um — o erro mais confuso possível.
    if (estado.docId && store.conteudoPendente((store.get().documentos || []).find((d) => d.id === estado.docId))) {
      ocupado = true;
      rerender();
      toast("Baixando o conteúdo deste material…");
      const r = await store.garantirConteudoDoc(estado.docId);
      ocupado = false;
      rerender();
      if (!r || !r.ok) return toast("Não consegui baixar o conteúdo deste material agora.", "erro");
    }
    const escopo = escopoAtual();
    if (!escopo.texto) return toast("Escolha um material importado para gerar.", "erro");
    ocupado = true;
    rerender();
    toast(`Gerando ${cfg.rotulo} com IA…`);
    const rot = rotuloLote(escopo);
    const lote = store.iniciarLoteGeracao(rot);
    let qtd = 0, res = null;
    try {
      res = await cfg.gerar(store, escopo, estado.n, estado.dificuldade);
      qtd = Array.isArray(res) ? res.length : res ? 1 : 0;
      toast(qtd ? (tipo === "resumo" ? "Resumo pronto — abri no caderno para você revisar e ajustar." : `Gerei ${qtd} ${cfg.rotulo} (IA).`) : "A IA não retornou nada.", qtd ? "ok" : "erro");
    } catch (e) {
      toast(humanizarErroIA(e), "erro");
    } finally {
      store.encerrarLoteGeracao();
      ocupado = false;
      if (qtd) abrirResultado(lote, rot, res);
      else rerender();
    }
  }

  // Várias fontes: monta o escopo (baixa material do cofre e transcrição se preciso) e gera.
  async function gerarVarias() {
    if (!estado.sel.size) return toast("Marque ao menos uma fonte.", "erro");
    ocupado = true;
    rerender();
    let escopo;
    try { escopo = await montarEscopoMulti(store, [...estado.sel], { foco: estado.foco, arquivos: estado.arquivos }); }
    catch (e) { ocupado = false; rerender(); return toast("Não consegui ler as fontes escolhidas agora.", "erro"); }
    if (!escopo.texto) { ocupado = false; rerender(); return toast("As fontes marcadas não têm texto para usar.", "erro"); }
    const av = escopo.avisos || {};
    if (estado.foco.trim() && av.semRelevancia && av.semRelevancia.length === estado.sel.size) {
      ocupado = false; rerender();
      return toast(`Nenhuma das fontes fala de «${estado.foco.trim()}». Confira o foco ou as fontes.`, "erro");
    }
    toast(`Gerando ${cfg.rotulo} com IA a partir de ${estado.sel.size} fonte${estado.sel.size > 1 ? "s" : ""}…`);
    const rot = rotuloLote(escopo);
    const lote = store.iniciarLoteGeracao(rot);
    let qtd = 0, res = null;
    try {
      res = await cfg.gerar(store, escopo, estado.n, estado.dificuldade);
      qtd = Array.isArray(res) ? res.length : res ? 1 : 0;
      const fora = av.semRelevancia && av.semRelevancia.length ? ` (sem nada sobre o foco: ${av.semRelevancia.join(", ").slice(0, 120)})` : "";
      if (!qtd) toast("A IA não retornou nada.", "erro");
      else if (tipo === "resumo" && res && res.id) {
        // A página abre no Caderno para editar; o «Salvar em PDF» fica aqui também.
        const fontesTxt = (escopo.fonte.fontes || []).join("; ");
        toast(`Resumo pronto${fora} — abri no caderno para revisar.`, "ok", { acaoLabel: "Salvar em PDF", duracao: 12000, onAcao: () => { const r = store.get().resumos.find((x) => x.id === res.id) || res; imprimir(`Resumo — ${r.titulo}`, `<div class="print-meta">Fontes: ${esc(fontesTxt)}</div><div class="resumo-corpo">${sanitize(r.conteudoHTML || "")}</div>`); } });
      } else toast(`Gerei ${qtd} ${cfg.rotulo} (IA)${fora}.`);
    } catch (e) {
      toast(humanizarErroIA(e), "erro");
    } finally {
      store.encerrarLoteGeracao();
      ocupado = false;
      if (qtd) abrirResultado(lote, rot, res);
      else rerender();
    }
  }

  // Lista de fontes (materiais, resumos/notas, aulas transcritas, arquivos soltos) com busca.
  function variasHTML() {
    const todas = [...listarFontes(store), ...Object.entries(estado.arquivos).map(([id, a]) => ({ id: "arq:" + id, tipo: "arquivo", titulo: a.nome, sub: `${a.texto.length.toLocaleString("pt-BR")} caracteres · do computador` }))];
    const f = estado.filtro.trim().toLowerCase();
    const visiveis = f ? todas.filter((x) => (x.titulo + " " + x.sub).toLowerCase().includes(f) || estado.sel.has(x.id)) : todas;
    const GRUPOS = [["arquivo", "Arquivos do computador"], ["material", "Materiais"], ["resumo", "Resumos"], ["nota", "Notas"], ["aula", "Aulas transcritas"]];
    const grupos = GRUPOS.map(([t, nome]) => {
      const itens = visiveis.filter((x) => x.tipo === t);
      if (!itens.length) return "";
      return `<div class="vf-grupo"><div class="vf-grupo-tit">${esc(nome)} <span class="muted">${itens.length}</span></div>${itens.map((x) => `<label class="escolha-item escolha-check vf-item"><input type="checkbox" data-se="fonte" value="${esc(x.id)}" ${estado.sel.has(x.id) ? "checked" : ""} /> <span class="escolha-item-txt">${esc(x.titulo)}<span class="escolha-item-desc">${esc(x.sub || "")}</span></span></label>`).join("")}</div>`;
    }).join("");
    const n = estado.sel.size;
    return `
      <label class="vf-foco-lbl u-mt-8">Foco <span class="muted small">(opcional — o assunto que você quer; vazio = o conteúdo todo)</span>
        <input type="text" data-se="foco" value="${esc(estado.foco)}" placeholder="ex.: prescrição e decadência" class="vf-foco" />
      </label>
      <div class="vf-barra u-mt-12">
        <input type="search" data-se="filtro" value="${esc(estado.filtro)}" placeholder="Filtrar fontes…" aria-label="Filtrar fontes" />
        <label class="btn btn-ghost btn-sm btn-file">${icone("paperclip")} Arquivos do computador<input type="file" data-se="arquivos" multiple accept=".pdf,.txt,.md,image/*" hidden /></label>
      </div>
      ${estado.lendo ? `<p class="muted small u-mt-8"><span class="mini-spin"></span> Lendo ${estado.lendo} arquivo${estado.lendo > 1 ? "s" : ""}…</p>` : ""}
      <div class="vf-lista" data-rolagem="vf-lista">${grupos || `<p class="muted small">Nada encontrado.</p>`}</div>
      <p class="muted small u-mt-8">${n ? `${n} fonte${n > 1 ? "s" : ""} marcada${n > 1 ? "s" : ""}.` : "Marque as fontes que entram."} Com foco, a IA recebe os trechos que mais falam dele, de todas as fontes marcadas.</p>`;
  }

  // Onde a página do resumo nasce (Caderno).
  function cadernoDestinoHTML(st) {
    const cads = st.cadernos || [];
    if (!cads.length) return "";
    const caminho = (c) => { const p = []; let x = c; while (x) { p.unshift(x.nome); x = cads.find((y) => y.id === x.paiId); } return p.join(" › "); };
    const ops = cads.map((c) => ({ id: c.id, rot: caminho(c) })).sort((a, b) => a.rot.localeCompare(b.rot, "pt-BR"));
    return `<label class="vf-foco-lbl u-mt-12">Guardar no caderno
        <select data-se="caderno" class="vf-foco"><option value="">— sem caderno —</option>${ops.map((o) => `<option value="${esc(o.id)}" ${estado.cadernoId === o.id ? "selected" : ""}>${esc(o.rot)}</option>`).join("")}</select>
      </label>`;
  }

  async function extrair() {
    if (ocupado || !cfg.extrair) return;
    const escopo = escopoAtual();
    if (escopo.modo !== "material" || !escopo.docIds || !escopo.docIds.length) return toast("Escolha um material (ou subtópico) para extrair.", "erro");
    ocupado = true;
    rerender();
    toast(`Extraindo ${cfg.rotulo} do material…`);
    const rot = rotuloLote(escopo);
    const lote = store.iniciarLoteGeracao(rot);
    let qtd = 0;
    try {
      const res = await cfg.extrair(store, escopo);
      qtd = Array.isArray(res) ? res.length : 0;
      toast(qtd ? `Extraí ${qtd} ${cfg.rotulo} do material.` : "Não encontrei itens prontos no material.", qtd ? "ok" : "erro");
    } catch (e) {
      toast("A IA não conseguiu extrair agora. Tente de novo em instantes.", "erro");
    } finally {
      store.encerrarLoteGeracao();
      ocupado = false;
      if (qtd) abrirResultado(lote, rot);
      else rerender();
    }
  }

  function materialHTML(st) {
    const docs = st.documentos || [];
    if (!docs.length) return `<p class="muted small u-mt-8">Você ainda não importou nenhum material. Vá em <b>Materiais</b> e adicione um material para poder gerar a partir dele.</p>`;
    const doc = estado.docId ? docs.find((d) => d.id === estado.docId) : null;
    if (estado.docId && !doc) estado.docId = "";
    const blocos = (doc && doc.estrutura && doc.estrutura.blocos) || [];
    estado.matBlocos = estado.matBlocos.filter((bi) => blocos[bi]);
    const ctx = doc ? contextoDoMaterial(st, doc) : "";
    return `
      <label class="inline u-mb-8 u-block">Material (aula)
        ${campoMaterialHTML(st, { id: "escopo-mat", selecionado: estado.docId, vazio: "— escolha um material —", incluirVazio: false })}
      </label>
      ${ctx ? `<p class="muted small u-mt-4 u-mb-4">${icone("list-checks")} ${esc(ctx)}</p>` : ""}
      ${
        blocos.length
          ? `<label class="inline u-block u-mt-8">Subtópicos (índice) <span class="muted small">— marque um ou mais; nenhum marcado = material inteiro</span></label>
             <div class="escopo-blocos" data-rolagem="escopo-blocos">
               ${blocos.map((b, bi) => `<label class="escolha-item escolha-check escopo-bloco-item"><input type="checkbox" data-se="matbloco" value="${bi}" ${estado.matBlocos.includes(bi) ? "checked" : ""} /> <span class="escolha-item-txt">${esc(`${b.numero || ""} ${b.titulo}`.trim())}</span></label>`).join("")}
             </div>`
          : doc
            ? `<p class="muted small u-mt-8">Este material não tem índice aplicado — será usado inteiro.</p>`
            : ""
      }`;
  }

  abrirJanelaFluxo({
    titulo,
    render: (corpo, ctx) => {
      rerender = ctx.rerender;
      fecharJanela = ctx.fechar;
      const st = store.get();
      const escopo = escopoAtual();
      const docSel = estado.docId ? (st.documentos || []).find((d) => d.id === estado.docId) : null;
      const soNaNuvem = !!(docSel && store.conteudoPendente(docSel));
      const temConteudo = !!(escopo && escopo.texto) || soNaNuvem;

      const podeGerar = estado.varias ? estado.sel.size > 0 && !estado.lendo : temConteudo;
      corpo.innerHTML = `
        <div class="seg vf-seg" role="group" aria-label="De onde gerar">
          <button type="button" data-se="modo" data-v="um" class="${estado.varias ? "" : "on"}" aria-pressed="${!estado.varias}">Um material</button>
          <button type="button" data-se="modo" data-v="varias" class="${estado.varias ? "on" : ""}" aria-pressed="${estado.varias}">Várias fontes</button>
        </div>
        <p class="muted small" style="margin-top:10px; display:flex; align-items:center; gap:7px"><span class="orb orb-xs" aria-hidden="true"></span><span>${estado.varias ? "Junte <b>materiais, resumos, notas, aulas transcritas e arquivos</b> do computador, e diga o <b>foco</b>." : "A IA gera a partir do <b>material importado</b> que você escolher (ou de um <b>subtópico</b> específico dele)."}</span></p>
        ${estado.varias ? variasHTML() : materialHTML(st)}
        ${
          tipo === "questoes" || tipo === "ce"
            ? `<div class="num-linha u-mt-12">Tipo
                <div class="nivel-chips" role="group" aria-label="Tipo de questão">
                  <button type="button" class="chip${tipo === "questoes" ? " on" : ""}" data-se="tipoq" data-v="questoes" aria-pressed="${tipo === "questoes"}">Múltipla escolha</button>
                  <button type="button" class="chip${tipo === "ce" ? " on" : ""}" data-se="tipoq" data-v="ce" aria-pressed="${tipo === "ce"}">Certo/Errado</button>
                </div>
              </div>`
            : ""
        }
        ${
          cfg.pedeQuantidade
            ? `<div class="form-row" style="gap:14px; margin-top:12px; align-items:flex-end">
                <label class="inline">Quantidade <input type="number" data-se="n" min="1" max="30" value="${estado.n}" style="width:64px; margin-left:6px" /></label>
                ${
                  cfg.semNivel
                    ? ""
                    : `<label class="inline">Nível
                        <select data-se="dif">
                          <option value="facil" ${estado.dificuldade === "facil" ? "selected" : ""}>Fácil</option>
                          <option value="medio" ${estado.dificuldade === "medio" ? "selected" : ""}>Médio</option>
                          <option value="dificil" ${estado.dificuldade === "dificil" ? "selected" : ""}>Difícil</option>
                          <option value="muito_dificil" ${estado.dificuldade === "muito_dificil" ? "selected" : ""}>Muito difícil</option>
                          <option value="avancada" ${estado.dificuldade === "avancada" ? "selected" : ""}>Avançada (banca pesada)</option>
                        </select>
                      </label>`
                }
              </div>`
            : ""
        }
        <p class="muted small u-mt-12" ${estado.varias ? "hidden" : ""}>${
          temConteudo
            ? "Escopo: " + esc(escopo.contexto || "")
            : "Escolha um material."
        }</p>
        ${tipo === "resumo" ? cadernoDestinoHTML(st) : ""}
        <div class="form-acoes">
          ${cfg.extrair && permiteExtrair && !estado.varias ? `<button class="btn btn-ghost" data-se="extrair" ${ocupado ? "disabled" : ""} data-tip="Puxa itens que JÁ existem no material (não inventa).">${icone("clipboard-list")} Extrair do material</button>` : ""}
          <button class="btn btn-ia ${ocupado ? "is-generating" : ""}" data-se="gerar" ${!podeGerar || ocupado ? "disabled" : ""} data-tip="Gera a partir do material do escopo escolhido.">${ocupado ? "Processando…" : `${icone("sparkles")} Gerar`}</button>
        </div>`;

      // ---- listeners (reatados a cada rerender) ----
      ligarCampoMaterial(corpo, st, {
        id: "escopo-mat",
        msg: "Escolha o material (aula)",
        incluirVazio: false,
        aoTrocar: (docId) => { estado.docId = docId; estado.matBlocos = []; rerender(); },
      });
      corpo.querySelectorAll('[data-se="matbloco"]').forEach((chk) =>
        chk.addEventListener("change", (e) => {
          const bi = parseInt(e.target.value, 10);
          if (e.target.checked) { if (!estado.matBlocos.includes(bi)) estado.matBlocos.push(bi); }
          else estado.matBlocos = estado.matBlocos.filter((x) => x !== bi);
          rerender();
        })
      );
      // Quantidade/nível: atualizam o estado SEM rerender (não perder foco do campo).
      corpo.querySelector('[data-se="n"]')?.addEventListener("input", (e) => {
        estado.n = Math.max(1, Math.min(30, parseInt(e.target.value, 10) || cfg.padrao));
      });
      corpo.querySelector('[data-se="dif"]')?.addEventListener("change", (e) => {
        estado.dificuldade = e.target.value;
      });
      corpo.querySelector('[data-se="gerar"]')?.addEventListener("click", () => gerar());
      corpo.querySelector('[data-se="caderno"]')?.addEventListener("change", (e) => { estado.cadernoId = e.target.value; });
      corpo.querySelectorAll('[data-se="tipoq"]').forEach((b) => b.addEventListener("click", () => { tipo = b.dataset.v; cfg = TIPOS[tipo]; estado.n = cfg.padrao; rerender(); }));
      corpo.querySelectorAll('[data-se="modo"]').forEach((b) => b.addEventListener("click", () => { estado.varias = b.dataset.v === "varias"; rerender(); }));
      corpo.querySelectorAll('[data-se="fonte"]').forEach((chk) => chk.addEventListener("change", (e) => {
        if (e.target.checked) estado.sel.add(e.target.value); else estado.sel.delete(e.target.value);
        rerender();
      }));
      // Foco: sem redesenhar a cada tecla (não perde o cursor). Filtro: redesenha e devolve o cursor.
      corpo.querySelector('[data-se="foco"]')?.addEventListener("input", (e) => { estado.foco = e.target.value; });
      corpo.querySelector('[data-se="filtro"]')?.addEventListener("input", (e) => {
        estado.filtro = e.target.value; const pos = e.target.selectionStart; rerender();
        const novo = corpo.querySelector('[data-se="filtro"]'); if (novo) { novo.focus(); try { novo.setSelectionRange(pos, pos); } catch (_) { /* tipo search */ } }
      });
      corpo.querySelector('[data-se="arquivos"]')?.addEventListener("change", async (e) => {
        const files = [...(e.target.files || [])];
        if (!files.length) return;
        estado.lendo += files.length; rerender();
        for (const f of files) {
          try {
            const texto = (await lerArquivoTexto(f, store.get().config, "material de estudo para concurso: transcreva fielmente o texto")) || "";
            if (texto.trim()) { const id = "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); estado.arquivos[id] = { nome: f.name, texto }; estado.sel.add("arq:" + id); }
            else toast(`${f.name}: sem texto reconhecido.`, "erro");
          } catch (_) { toast(`${f.name}: não consegui ler.`, "erro"); }
          estado.lendo--; rerender();
        }
      });
      corpo.querySelector('[data-se="extrair"]')?.addEventListener("click", extrair);
    },
  });
}

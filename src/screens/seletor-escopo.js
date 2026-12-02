// ESTÚDIO DE GERAÇÃO (02/12/2026; auditorias de UX dos fluxos de criação) — a ÚNICA janela de
// gerar com IA do app: questões (múltipla escolha ou Certo/Errado), flashcards, resumo e mapa.
//
// Regras:
//  - herda o CONTEXTO de quem abriu: material (docId, partes do índice), tópico (fontes dele já
//    marcadas), fontes pré-marcadas (aula gravada, página do caderno…), caderno de destino. Nada
//    óbvio é perguntado de novo;
//  - origem em linguagem do aluno: «Um material», «Várias fontes» (materiais, resumos, notas,
//    aulas, lei seca, jurisprudência, arquivos do computador) e, só no resumo, «Compilar do
//    acervo» (flashcards, erros, lei, juris — fiel sem IA ou sintetizado);
//  - o resto fica RECOLHIDO numa linha («5 questões · Múltipla escolha · Médio · Ajustar») que
//    lembra as escolhas da pessoa (no aparelho). Partes do índice também começam recolhidas;
//  - ao terminar, abre o resultado: o lote novo filtrado, ou o resumo como página do Caderno.
import { LIMITE_TEXTO_GERAR } from "../ia-provider.js";
import { abrirJanelaFluxo, toast, avisoIA, campoMaterialHTML, ligarCampoMaterial, imprimir, escolherTopico, escolherTopicos, plural } from "../ui.js";
import { listarFontes, montarEscopoMulti, fontesDoTopico } from "../fontes-multi.js";
import { lerArquivoTexto } from "../pdf.js";
import { sanitize } from "./resumos.js";
import { disciplinaDoDocumento } from "../estrutura.js";
import { esc, humanizarErroIA } from "../util.js";
import { icone } from "../icones.js";

// Cada tipo sabe seu rótulo, padrão de quantidade e como gerar/extrair pelo store.
const TIPOS = {
  flashcards: { rotulo: "flashcards", unidade: ["flashcard", "flashcards"], padrao: 6, pedeQuantidade: true, gerar: (s, e, n, d) => s.gerarFlashcardsDeEscopo(e, n, d), extrair: null },
  questoes: { rotulo: "questões", unidade: ["questão", "questões"], padrao: 5, pedeQuantidade: true, gerar: (s, e, n, d) => s.gerarQuestoesDeEscopo(e, n, d), extrair: (s, e) => s.extrairQuestoesDeEscopo(e) },
  ce: { rotulo: "itens Certo/Errado", unidade: ["item Certo/Errado", "itens Certo/Errado"], padrao: 6, pedeQuantidade: true, gerar: (s, e, n, d) => s.gerarQuestoesCEDeEscopo(e, n, d), extrair: (s, e) => s.extrairQuestoesCEDeEscopo(e) },
  // Mapa: UM mapa por vez (pedir «quantos mapas» confundia mais do que ajudava).
  mapa: { rotulo: "mapa mental", unidade: ["mapa", "mapas"], padrao: 1, pedeQuantidade: false, semNivel: true, gerar: async (s, e) => [await s.gerarMapaMentalDeEscopo(e)].filter(Boolean), extrair: null },
  resumo: { rotulo: "resumo", unidade: ["resumo", "resumos"], padrao: 1, pedeQuantidade: false, semNivel: true, gerar: (s, e) => s.gerarResumoDeEscopo(e), extrair: null },
};
// Saídas que aceitam um TRECHO (v0.23): as que já guardam origem por item. Resumo e mapa ficam de
// fora até terem onde guardar a página do trecho — não se anuncia o que não funciona.
const TRECHO_ACEITA = ["questoes", "ce", "flashcards"];
const SAIDAS = [["resumo", "Resumo", "file-text"], ["questoes", "Questões", "notebook-pen"], ["flashcards", "Flashcards", "layers"], ["mapa", "Mapa mental", "network"]];
const NIVEIS = [["facil", "Fácil"], ["medio", "Médio"], ["dificil", "Difícil"], ["muito_dificil", "Muito difícil"], ["avancada", "Avançada"]];
const FONTES_ACERVO = [["material", "Materiais"], ["flashcards", "Flashcards"], ["erros", "Caderno de erros"], ["lei", "Lei seca"], ["juris", "Jurisprudência"]];

// Tela que mostra o resultado de cada tipo (para onde navegar depois de gerar).
const DESTINO = { flashcards: "flashcards", questoes: "pratica", ce: "pratica-ce", mapa: "mapas", resumo: "resumos" };

// Preferências da pessoa (no aparelho): quantidade/nível por tipo, formato da questão e a origem.
const CHAVE_PREFS = "mentor_estudio_prefs_v1";
const lerPrefs = () => { try { return JSON.parse(localStorage.getItem(CHAVE_PREFS) || "{}") || {}; } catch { return {}; } };
const gravarPrefs = (p) => { try { localStorage.setItem(CHAVE_PREFS, JSON.stringify(p)); } catch { /* sem espaço */ } };

// Contexto (disciplina · tópico) do material, para o usuário se situar.
function contextoDoMaterial(st, doc) {
  const disc = disciplinaDoDocumento(st, doc);
  const tid = doc && (doc.topicoId || (Array.isArray(doc.topicoIds) && doc.topicoIds[0]));
  const t = tid ? st.topicos.find((x) => x.id === tid) : null;
  if (disc && t) return `${disc.nome} · ${t.nome}`;
  if (disc) return disc.nome;
  return t ? t.nome : "";
}

/**
 * @param {object} o
 *  tipo         "questoes" | "ce" | "flashcards" | "resumo" | "mapa"
 *  escolherTipo mostrar a escolha do resultado (entrada neutra: Materiais, Dossiê, Aula, Ctrl+K)
 *  varias       abrir em «Várias fontes»
 *  docId, bis   material e partes do índice já escolhidos (cartão/sumário do material)
 *  topicoId     tópico do contexto: marca as fontes dele em «Várias fontes»
 *  preSel       ids de fontes já marcadas ("aula:…", "res:…", "doc:…")
 *  cadernoId    caderno onde o resumo nasce
 *  permiteExtrair  questões: oferecer «extrair as que já estão no material»
 *  trecho       (v0.23) TRECHO SELECIONADO com a origem — { texto, fonteId, fonteTipo: "documento",
 *               titulo, pagina, topicoId }. Abre direto com a origem resumida («Trecho de X,
 *               pág. N»), só com as saídas que aceitam trecho (questões MC/C-E e flashcards), e o
 *               item gerado guarda material, página e citação. Texto solto sem origem não entra.
 *  aoAbrirResultado  chamado antes de ir para o resultado (o leitor fecha para não cobrir a tela)
 */
export function abrirSeletorEscopo(app, o = {}) {
  let { tipo = "flashcards" } = o;
  const { titulo = "Gerar com IA", permiteExtrair = true, escolherTipo = false, docId = "", bis = null, topicoId = null, preSel = null, cadernoId = "", aoAbrirResultado = null } = o;
  // Contrato do trecho: texto E origem. Sem os dois, ignora (não gera de texto solto).
  const trecho = o.trecho && String(o.trecho.texto || "").trim() && o.trecho.fonteId ? { ...o.trecho, texto: String(o.trecho.texto).trim() } : null;
  if (trecho && !TRECHO_ACEITA.includes(tipo)) tipo = "questoes";
  const store = app.store;
  if (!store.iaDisponivel()) return avisoIA(app, titulo);
  const prefs = lerPrefs();
  if (tipo === "questoes" && prefs.formatoQuestao === "ce" && escolherTipo) tipo = "ce";
  let cfg = TIPOS[tipo] || TIPOS.flashcards;
  const prefDe = (t) => (prefs[t] || {});
  const pre = new Set([...(preSel || []), ...(topicoId ? fontesDoTopico(store, topicoId) : [])]);
  const modoInicial = trecho ? "trecho" : o.varias || pre.size ? "varias" : docId ? "material" : prefs.modo === "varias" ? "varias" : "material";
  const estado = {
    modo: modoInicial, // "material" | "varias" | "acervo"
    docId: docId || (trecho ? trecho.fonteId : ""), matBlocos: Array.isArray(bis) ? [...bis] : [], partesAbertas: Array.isArray(bis) && bis.length > 0,
    n: prefDe(tipo).n || cfg.padrao, dificuldade: prefDe(tipo).dificuldade || "medio",
    sel: pre, foco: "", filtro: "", arquivos: {}, lendo: 0,
    cadernoId: cadernoId || "",
    ajustes: false,
    acervo: new Set(["material"]), acervoTopicos: topicoId ? [topicoId] : "todos", acervoIA: true,
  };
  let ocupado = false;
  let rerender = () => {};
  let fecharJanela = () => {};

  const trocarTipo = (t) => {
    if (estado.modo === "trecho" && !TRECHO_ACEITA.includes(t)) return;
    tipo = t; cfg = TIPOS[t];
    estado.n = prefDe(t).n || cfg.padrao;
    estado.dificuldade = prefDe(t).dificuldade || "medio";
    if (t !== "resumo" && estado.modo === "acervo") estado.modo = "material";
  };
  const lembrar = () => {
    const p = lerPrefs();
    p.modo = estado.modo === "acervo" || estado.modo === "trecho" ? p.modo : estado.modo;
    if (cfg.pedeQuantidade) p[tipo] = { n: estado.n, dificuldade: estado.dificuldade };
    if (tipo === "questoes" || tipo === "ce") p.formatoQuestao = tipo === "ce" ? "ce" : "mc";
    gravarPrefs(p);
  };

  // Rótulo do lote: a tela de destino abre mostrando SÓ o que acabou de ser gerado.
  const rotuloLote = (escopo) => `de «${String((escopo && escopo.contexto) || "material").slice(0, 40)}»`;

  // Terminou: fecha a janela e ABRE o resultado (lote filtrado; resumo como página do Caderno).
  function abrirResultado(lote, rot, res) {
    fecharJanela();
    if (aoAbrirResultado) { try { aoAbrirResultado(); } catch (_) { /* quem abriu já fechou */ } }
    if (tipo === "resumo" && res && res.id) {
      if (estado.cadernoId) store.moverResumoParaCaderno(res.id, estado.cadernoId);
      app.navigate("resumos", { abrirPagina: res.id });
      return;
    }
    app.navigate(DESTINO[tipo] || "flashcards", { lote, loteRotulo: rot });
  }

  // Escopo = 1 material (com parte(s) opcionais do índice).
  function escopoAtual() {
    if (!estado.docId) return { texto: "", modo: "material" };
    const b = estado.matBlocos.length ? estado.matBlocos : null;
    const bi = b && b.length === 1 ? b[0] : null;
    return store.resolverEscopo({ docId: estado.docId, bi, bis: b });
  }

  async function executar(fnEscopo, msgFeita) {
    lembrar();
    ocupado = true;
    rerender();
    let escopo;
    try { escopo = await fnEscopo(); } catch (e) { ocupado = false; rerender(); return toast(e && e.message ? e.message : "Não consegui ler o conteúdo agora.", "erro"); }
    if (!escopo) { ocupado = false; return rerender(); }
    toast(`Gerando ${cfg.rotulo} com IA…`);
    const rot = rotuloLote(escopo);
    const lote = store.iniciarLoteGeracao(rot);
    let qtd = 0, res = null;
    try {
      res = await cfg.gerar(store, escopo, estado.n, estado.dificuldade);
      qtd = Array.isArray(res) ? res.length : res ? 1 : 0;
      if (!qtd) toast("A IA não retornou nada.", "erro");
      else msgFeita(res, qtd, escopo);
    } catch (e) {
      toast(humanizarErroIA(e), "erro");
    } finally {
      store.encerrarLoteGeracao();
      ocupado = false;
      if (qtd) abrirResultado(lote, rot, res);
      else rerender();
    }
  }

  const msgPadrao = (res, qtd) => toast(tipo === "resumo" ? "Resumo pronto — abri no caderno para você revisar e ajustar." : `Gerei ${plural(qtd, cfg.unidade[0], cfg.unidade[1])} (IA).`);

  async function gerarDeMaterial() {
    const doc = (store.get().documentos || []).find((d) => d.id === estado.docId);
    if (!doc) return toast("Escolha um material.", "erro");
    // Conteúdo sob demanda: neste aparelho o material pode existir só como ficha.
    if (store.conteudoPendente(doc)) {
      toast("Baixando o conteúdo deste material…");
      const r = await store.garantirConteudoDoc(estado.docId);
      if (!r || !r.ok) return toast("Não consegui baixar o conteúdo deste material agora.", "erro");
    }
    return executar(async () => {
      const e = escopoAtual();
      if (!e.texto) throw new Error("Este material não tem texto para usar.");
      return e;
    }, msgPadrao);
  }

  // Escopo do TRECHO: o texto selecionado, com material, página e citação na origem (fonte
  // tipo "documento", como a do material — o selo mostra a página e o filtro por material vale).
  function escopoTrecho() {
    const st = store.get();
    const doc = (st.documentos || []).find((d) => d.id === trecho.fonteId);
    const tit = trecho.titulo || (doc && doc.titulo) || "material";
    const pag = trecho.pagina ? `, pág. ${trecho.pagina}` : "";
    // O texto que a IA LÊ (os geradores cortam no limite): é ele que vai no escopo e é dele que sai
    // a citação gravada — nada de citar um pedaço que a geração nem viu.
    const usado = trecho.texto.slice(0, LIMITE_TEXTO_GERAR);
    return {
      texto: usado,
      topicoId: trecho.topicoId || null,
      contexto: `trecho de ${tit}${pag}`,
      fonte: { tipo: trecho.fonteTipo || "documento", id: trecho.fonteId, titulo: `${tit} · trecho${pag}`, ...(trecho.pagina ? { paginas: [trecho.pagina, trecho.pagina] } : {}), trecho: usado.length > 160 ? usado.slice(0, 158) + "…" : usado },
      docIds: [trecho.fonteId], bloco: null, modo: "trecho",
    };
  }
  async function gerarDoTrecho() {
    if (trecho.texto.length < 40) return toast("Trecho curto demais: selecione ao menos uma frase inteira.", "erro");
    return executar(async () => escopoTrecho(), msgPadrao);
  }

  async function gerarVarias() {
    if (!estado.sel.size) return toast("Marque ao menos uma fonte.", "erro");
    let avisos = null;
    return executar(async () => {
      const e = await montarEscopoMulti(store, [...estado.sel], { foco: estado.foco, arquivos: estado.arquivos });
      if (!e.texto) throw new Error("As fontes marcadas não têm texto para usar.");
      const av = e.avisos || {};
      if (estado.foco.trim() && av.semRelevancia && av.semRelevancia.length === estado.sel.size) throw new Error(`Nenhuma das fontes fala de «${estado.foco.trim()}». Confira o foco ou as fontes.`);
      avisos = av;
      return e;
    }, (res, qtd, escopo) => {
      const fora = avisos && avisos.semRelevancia && avisos.semRelevancia.length ? ` (sem nada sobre o foco: ${avisos.semRelevancia.join(", ").slice(0, 120)})` : "";
      if (tipo === "resumo" && res && res.id) {
        const fontesTxt = (escopo.fonte.fontes || []).join("; ");
        toast(`Resumo pronto${fora} — abri no caderno para revisar.`, "ok", { acaoLabel: "Salvar em PDF", duracao: 12000, onAcao: () => { const r = store.get().resumos.find((x) => x.id === res.id) || res; imprimir(`Resumo — ${r.titulo}`, `<div class="print-meta">Fontes: ${esc(fontesTxt)}</div><div class="resumo-corpo">${sanitize(r.conteudoHTML || "")}</div>`); } });
      } else toast(`Gerei ${plural(qtd, cfg.unidade[0], cfg.unidade[1])} (IA)${fora}.`);
    });
  }

  // Resumo compilado do acervo (flashcards, erros, lei, juris, materiais): fiel (sem IA) ou sintetizado.
  async function compilarAcervo() {
    const fontes = [...estado.acervo];
    if (!fontes.length) return toast("Marque pelo menos uma fonte do acervo.", "erro");
    lembrar();
    ocupado = true; rerender();
    let r = null;
    try {
      r = estado.acervoIA ? await store.gerarResumoSinteseIA(fontes, estado.acervoTopicos) : store.gerarResumoMulti(fontes, estado.acervoTopicos);
    } catch (e) { toast(humanizarErroIA(e), "erro"); }
    ocupado = false;
    if (!r) { rerender(); return toast("Sem conteúdo nessas fontes e tópicos.", "erro"); }
    toast(estado.acervoIA ? "Resumo sintetizado — abri no caderno para você conferir e ajustar." : "Resumo compilado — abri no caderno para você editar.");
    abrirResultado(null, null, r);
  }

  async function extrair() {
    if (ocupado || !cfg.extrair) return;
    const escopo = escopoAtual();
    if (!escopo.docIds || !escopo.docIds.length) return toast("Escolha um material para extrair.", "erro");
    ocupado = true; rerender();
    toast(`Extraindo ${cfg.rotulo} do material…`);
    const rot = rotuloLote(escopo);
    const lote = store.iniciarLoteGeracao(rot);
    let qtd = 0;
    try {
      const res = await cfg.extrair(store, escopo);
      qtd = Array.isArray(res) ? res.length : 0;
      toast(qtd ? `Extraí ${plural(qtd, cfg.unidade[0], cfg.unidade[1])} do material.` : "Não encontrei itens prontos no material.", qtd ? "ok" : "erro");
    } catch (e) {
      toast("A IA não conseguiu extrair agora. Tente de novo em instantes.", "erro");
    } finally {
      store.encerrarLoteGeracao();
      ocupado = false;
      if (qtd) abrirResultado(lote, rot);
      else rerender();
    }
  }

  // ------------------------------------------------------------ partes da janela
  function saidaHTML() {
    if (!escolherTipo) return "";
    const atual = tipo === "ce" ? "questoes" : tipo;
    const saidas = estado.modo === "trecho" ? SAIDAS.filter(([v]) => TRECHO_ACEITA.includes(v)) : SAIDAS;
    return `<div class="est-saidas" role="group" aria-label="O que gerar">${saidas.map(([v, rot, ico]) => `<button type="button" class="est-saida${atual === v ? " on" : ""}" data-se="saida" data-v="${v}" aria-pressed="${atual === v}">${icone(ico)}<span>${rot}</span></button>`).join("")}</div>`;
  }

  function origemHTML() {
    if (estado.modo === "trecho") {
      const pag = trecho.pagina ? `, pág. ${trecho.pagina}` : "";
      const t = store.get().topicos.find((x) => x.id === trecho.topicoId);
      return `<div class="est-trecho">
        <div class="est-trecho-cab">${icone("quote")} <b>Trecho de ${esc(trecho.titulo || "material")}${esc(pag)}</b>${t ? ` <span class="muted small">· ${esc(t.nome)}</span>` : ""}</div>
        <blockquote class="est-trecho-txt" tabindex="0" aria-label="Trecho selecionado">${esc(trecho.texto.length > 600 ? trecho.texto.slice(0, 598) + "…" : trecho.texto)}</blockquote>
        ${trecho.texto.length > LIMITE_TEXTO_GERAR ? `<p class="pv-alerta-tag est-trecho-longo" role="note">${icone("triangle-alert")} Trecho longo (${trecho.texto.length.toLocaleString("pt-BR")} caracteres): a IA lê os primeiros ${LIMITE_TEXTO_GERAR.toLocaleString("pt-BR")}. Para usar outra parte, selecione menos.</p>` : ""}
        ${!trecho.topicoId ? `<p class="muted small u-m-0">Esta página não está ligada a um tópico: o que for criado fica sem tópico (dá para vincular depois).</p>` : ""}
        <p class="muted small u-m-0">Gera só deste trecho; o que for criado guarda o material e a página. <button type="button" class="lnk" data-se="trecho-material">Usar o material inteiro</button></p>
      </div>`;
    }
    const ops = [["material", "Um material"], ["varias", "Várias fontes"]];
    if (tipo === "resumo") ops.push(["acervo", "Compilar do acervo"]);
    return `<div class="seg est-origem" role="group" aria-label="De onde gerar">${ops.map(([v, rot]) => `<button type="button" data-se="modo" data-v="${v}" class="${estado.modo === v ? "on" : ""}" aria-pressed="${estado.modo === v}">${rot}</button>`).join("")}</div>`;
  }

  function materialHTML(st) {
    const docs = st.documentos || [];
    if (!docs.length) return `<p class="muted small u-mt-8">Você ainda não importou nenhum material. Em <b>Materiais</b>, adicione um para gerar a partir dele — ou use <b>Várias fontes</b>.</p>`;
    const doc = estado.docId ? docs.find((d) => d.id === estado.docId) : null;
    if (estado.docId && !doc) estado.docId = "";
    const blocos = (doc && doc.estrutura && doc.estrutura.blocos) || [];
    estado.matBlocos = estado.matBlocos.filter((bi) => blocos[bi]);
    const ctx = doc ? contextoDoMaterial(st, doc) : "";
    const resumoPartes = estado.matBlocos.length
      ? `${plural(estado.matBlocos.length, "parte escolhida", "partes escolhidas")}`
      : "Material inteiro";
    return `
      <label class="est-campo">Material
        ${campoMaterialHTML(st, { id: "escopo-mat", selecionado: estado.docId, vazio: "— escolha um material —", incluirVazio: false })}
      </label>
      ${ctx ? `<p class="muted small est-ctx">${icone("list-checks")} ${esc(ctx)}</p>` : ""}
      ${blocos.length ? `<div class="cfg-resumo est-partes">${icone("list-tree")} <b>${esc(resumoPartes)}</b> · <button type="button" class="lnk" data-se="partes">${estado.partesAbertas ? "Fechar partes" : `Escolher partes do índice (${blocos.length})`}</button></div>
        ${estado.partesAbertas ? `<div class="escopo-blocos" data-rolagem="escopo-blocos">
          ${blocos.map((b, bi) => `<label class="escolha-item escolha-check escopo-bloco-item"><input type="checkbox" data-se="matbloco" value="${bi}" ${estado.matBlocos.includes(bi) ? "checked" : ""} /> <span class="escolha-item-txt">${esc(`${b.numero || ""} ${b.titulo}`.trim())}</span></label>`).join("")}
        </div><p class="muted small">Nenhuma marcada = o material inteiro.</p>` : ""}` : ""}
      ${(tipo === "questoes" || tipo === "ce") && permiteExtrair && doc ? `<p class="small est-extrair">${icone("clipboard-list")} O material já tem questões? <button type="button" class="lnk" data-se="extrair" ${ocupado ? "disabled" : ""}>Extrair as que já estão nele</button> <span class="muted">(não inventa nada)</span></p>` : ""}`;
  }

  function variasHTML() {
    const todas = [...listarFontes(store), ...Object.entries(estado.arquivos).map(([id, a]) => ({ id: "arq:" + id, tipo: "arquivo", titulo: a.nome, sub: `${a.texto.length.toLocaleString("pt-BR")} caracteres · do computador` }))];
    const f = estado.filtro.trim().toLowerCase();
    const visiveis = f ? todas.filter((x) => (x.titulo + " " + x.sub).toLowerCase().includes(f) || estado.sel.has(x.id)) : todas;
    const GRUPOS = [["arquivo", "Arquivos do computador"], ["material", "Materiais"], ["resumo", "Resumos"], ["nota", "Notas"], ["aula", "Aulas transcritas"], ["lei", "Lei seca"], ["juris", "Jurisprudência"]];
    const grupos = GRUPOS.map(([t, nome]) => {
      const itens = visiveis.filter((x) => x.tipo === t);
      if (!itens.length) return "";
      return `<div class="vf-grupo"><div class="vf-grupo-tit">${esc(nome)} <span class="muted">${itens.length}</span></div>${itens.map((x) => `<label class="escolha-item escolha-check vf-item"><input type="checkbox" data-se="fonte" value="${esc(x.id)}" ${estado.sel.has(x.id) ? "checked" : ""} /> <span class="escolha-item-txt">${esc(x.titulo)}<span class="escolha-item-desc">${esc(x.sub || "")}</span></span></label>`).join("")}</div>`;
    }).join("");
    const n = estado.sel.size;
    return `
      <label class="vf-foco-lbl">Foco <span class="muted small">(opcional — vazio usa o conteúdo todo das fontes marcadas)</span>
        <input type="text" data-se="foco" value="${esc(estado.foco)}" placeholder="ex.: prescrição e decadência" class="vf-foco" />
      </label>
      <div class="vf-barra u-mt-12">
        <input type="search" data-se="filtro" value="${esc(estado.filtro)}" placeholder="Filtrar fontes…" aria-label="Filtrar fontes" />
        <button type="button" class="btn btn-ghost btn-sm" data-se="do-topico" data-tip="Marca de uma vez as fontes ligadas a um tópico do edital (materiais, resumos, aulas, lei e juris).">${icone("tag")} De um tópico</button>
        <label class="btn btn-ghost btn-sm btn-file">${icone("paperclip")} Arquivos<input type="file" data-se="arquivos" multiple accept=".pdf,.txt,.md,image/*" hidden /></label>
      </div>
      ${estado.lendo ? `<p class="muted small u-mt-8"><span class="mini-spin"></span> Lendo ${estado.lendo} arquivo${estado.lendo > 1 ? "s" : ""}…</p>` : ""}
      <div class="vf-lista" data-rolagem="vf-lista">${grupos || `<p class="muted small">Nada encontrado.</p>`}</div>
      <p class="muted small u-mt-8">${n ? `${plural(n, "fonte marcada", "fontes marcadas")}.` : "Marque as fontes que entram."}${n ? ` <button type="button" class="lnk" data-se="limpar">limpar</button>` : ""}</p>`;
  }

  function acervoHTML(st) {
    const nT = estado.acervoTopicos === "todos" ? "Todos os tópicos" : plural(estado.acervoTopicos.length, "tópico", "tópicos");
    return `
      <p class="muted small">Junta o que você já tem — os seus flashcards, o caderno de erros, a lei seca e a jurisprudência marcadas, os materiais — num resumo.</p>
      <div class="ger-fontes">${FONTES_ACERVO.map(([v, n]) => `<label class="ger-fonte-chip"><input type="checkbox" data-se="acervo" value="${v}" ${estado.acervo.has(v) ? "checked" : ""} /> ${n}</label>`).join("")}</div>
      <div class="cfg-resumo u-mt-12">${icone("tag")} <b>${esc(nT)}</b> · <button type="button" class="lnk" data-se="acervo-topicos">escolher</button></div>
      <div class="seg u-mt-12" role="group" aria-label="Como montar">
        <button type="button" data-se="acervo-ia" data-v="0" class="${!estado.acervoIA ? "on" : ""}" aria-pressed="${!estado.acervoIA}">Fiel (sem IA)</button>
        <button type="button" data-se="acervo-ia" data-v="1" class="${estado.acervoIA ? "on" : ""}" aria-pressed="${estado.acervoIA}">${icone("sparkles")} Sintetizar com IA</button>
      </div>`;
  }

  // Linha recolhida dos ajustes + painel.
  function ajustesHTML(st) {
    const partes = [];
    if (tipo === "questoes" || tipo === "ce") partes.push(tipo === "ce" ? "Certo/Errado" : "Múltipla escolha");
    if (cfg.pedeQuantidade) partes.unshift(plural(estado.n, cfg.unidade[0], cfg.unidade[1]));
    if (!cfg.semNivel) partes.push((NIVEIS.find((x) => x[0] === estado.dificuldade) || NIVEIS[1])[1]);
    const cads = st.cadernos || [];
    if (tipo === "resumo" && cads.length) { const c = cads.find((x) => x.id === estado.cadernoId); partes.push(c ? `no caderno «${c.nome}»` : "sem caderno"); }
    if (!partes.length) return "";
    const caminho = (c) => { const p = []; let x = c; while (x) { p.unshift(x.nome); x = cads.find((y) => y.id === x.paiId); } return p.join(" › "); };
    return `<div class="cfg-resumo est-ajustes">${partes.map((p) => `<b>${esc(p)}</b>`).join(" · ")} · <button type="button" class="lnk" data-se="ajustar" aria-expanded="${estado.ajustes}">${estado.ajustes ? "Fechar ajustes" : "Ajustar"}</button></div>
      <div class="cfg-painel" ${estado.ajustes ? "" : "hidden"}>
        ${tipo === "questoes" || tipo === "ce" ? `<div class="num-linha">Tipo <div class="nivel-chips" role="group" aria-label="Tipo de questão">
          <button type="button" class="chip${tipo === "questoes" ? " on" : ""}" data-se="tipoq" data-v="questoes" aria-pressed="${tipo === "questoes"}">Múltipla escolha</button>
          <button type="button" class="chip${tipo === "ce" ? " on" : ""}" data-se="tipoq" data-v="ce" aria-pressed="${tipo === "ce"}">Certo/Errado</button></div></div>` : ""}
        ${cfg.pedeQuantidade ? `<div class="num-linha">Quantidade <div class="nivel-chips" role="group" aria-label="Quantidade">${[3, 5, 10, 15].map((q) => `<button type="button" class="chip${estado.n === q ? " on" : ""}" data-se="nq" data-v="${q}" aria-pressed="${estado.n === q}">${q}</button>`).join("")}
          <input type="number" data-se="n" min="1" max="30" value="${estado.n}" class="num-input est-n" aria-label="Outra quantidade" /></div></div>` : ""}
        ${!cfg.semNivel ? `<div class="num-linha">Nível <div class="nivel-chips" role="group" aria-label="Nível">${NIVEIS.map(([v, r]) => `<button type="button" class="chip${estado.dificuldade === v ? " on" : ""}" data-se="nivel" data-v="${v}" aria-pressed="${estado.dificuldade === v}">${r}</button>`).join("")}</div></div>` : ""}
        ${tipo === "resumo" && cads.length ? `<label class="est-campo">Guardar no caderno <select data-se="caderno"><option value="">— sem caderno —</option>${cads.map((c) => ({ id: c.id, rot: caminho(c) })).sort((a, b) => a.rot.localeCompare(b.rot, "pt-BR")).map((x) => `<option value="${esc(x.id)}" ${estado.cadernoId === x.id ? "selected" : ""}>${esc(x.rot)}</option>`).join("")}</select></label>` : ""}
      </div>`;
  }

  // Mapa: as outras formas (tema livre, tópicos do edital, arquivo, montar à mão) a um toque.
  function outrasFormasMapaHTML() {
    if (tipo !== "mapa") return "";
    return `<p class="muted small est-outras">${icone("network")} Outras formas: ${[["tema", "tema livre"], ["topicos", "tópicos do edital"], ["arquivo", "de um arquivo"], ["manual", "montar à mão"]].map(([v, r]) => `<button type="button" class="lnk" data-se="mapa-outra" data-v="${v}">${r}</button>`).join(" · ")}</p>`;
  }

  abrirJanelaFluxo({
    titulo,
    tamanho: "md",
    semTelaCheia: true,
    render: (corpo, ctx) => {
      rerender = ctx.rerender;
      fecharJanela = ctx.fechar;
      const st = store.get();
      const podeGerar = estado.modo === "trecho" ? !ocupado : estado.modo === "varias" ? estado.sel.size > 0 && !estado.lendo : estado.modo === "acervo" ? estado.acervo.size > 0 : !!estado.docId;
      corpo.innerHTML = `
        ${saidaHTML()}
        ${origemHTML()}
        ${estado.modo === "trecho" ? "" : `<div class="est-corpo">${estado.modo === "varias" ? variasHTML() : estado.modo === "acervo" ? acervoHTML(st) : materialHTML(st)}</div>`}
        ${outrasFormasMapaHTML()}
        <div class="est-rodape">
          ${estado.modo === "acervo" ? "" : ajustesHTML(st)}
          <button class="btn btn-ia ${ocupado ? "is-generating" : ""}" data-se="gerar" ${!podeGerar || ocupado ? "disabled" : ""}>${ocupado ? "Processando…" : `${icone("sparkles")} ${estado.modo === "acervo" && !estado.acervoIA ? "Compilar" : "Gerar"}`}</button>
        </div>`;

      // ---- listeners (reatados a cada rerender) ----
      const q = (s) => corpo.querySelector(s);
      const qa = (s) => corpo.querySelectorAll(s);
      ligarCampoMaterial(corpo, st, { id: "escopo-mat", msg: "Escolha o material", incluirVazio: false, aoTrocar: (id) => { estado.docId = id; estado.matBlocos = []; estado.partesAbertas = false; rerender(); } });
      qa('[data-se="saida"]').forEach((b) => b.addEventListener("click", () => { const v = b.dataset.v; trocarTipo(v === "questoes" && lerPrefs().formatoQuestao === "ce" ? "ce" : v); rerender(); }));
      q('[data-se="trecho-material"]')?.addEventListener("click", () => { estado.modo = "material"; estado.docId = trecho.fonteId; estado.matBlocos = []; rerender(); });
      qa('[data-se="modo"]').forEach((b) => b.addEventListener("click", () => { estado.modo = b.dataset.v; rerender(); }));
      q('[data-se="partes"]')?.addEventListener("click", () => { estado.partesAbertas = !estado.partesAbertas; rerender(); });
      qa('[data-se="matbloco"]').forEach((chk) => chk.addEventListener("change", (e) => {
        const bi = parseInt(e.target.value, 10);
        if (e.target.checked) { if (!estado.matBlocos.includes(bi)) estado.matBlocos.push(bi); } else estado.matBlocos = estado.matBlocos.filter((x) => x !== bi);
        rerender();
      }));
      q('[data-se="extrair"]')?.addEventListener("click", extrair);
      qa('[data-se="fonte"]').forEach((chk) => chk.addEventListener("change", (e) => { if (e.target.checked) estado.sel.add(e.target.value); else estado.sel.delete(e.target.value); rerender(); }));
      q('[data-se="limpar"]')?.addEventListener("click", () => { estado.sel.clear(); rerender(); });
      q('[data-se="foco"]')?.addEventListener("input", (e) => { estado.foco = e.target.value; });
      q('[data-se="filtro"]')?.addEventListener("input", (e) => {
        estado.filtro = e.target.value; const pos = e.target.selectionStart; rerender();
        const novo = q('[data-se="filtro"]'); if (novo) { novo.focus(); try { novo.setSelectionRange(pos, pos); } catch (_) { /* search */ } }
      });
      q('[data-se="do-topico"]')?.addEventListener("click", async () => {
        const t = await escolherTopico(store.get(), "Marcar as fontes de qual tópico?", { semTopico: false });
        if (!t) return;
        const ids = fontesDoTopico(store, t);
        if (!ids.length) return toast("Nenhuma fonte ligada a esse tópico ainda.", "erro");
        ids.forEach((id) => estado.sel.add(id));
        toast(`${plural(ids.length, "fonte marcada", "fontes marcadas")}.`);
        rerender();
      });
      q('[data-se="arquivos"]')?.addEventListener("change", async (e) => {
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
      qa('[data-se="acervo"]').forEach((chk) => chk.addEventListener("change", (e) => { if (e.target.checked) estado.acervo.add(e.target.value); else estado.acervo.delete(e.target.value); rerender(); }));
      q('[data-se="acervo-topicos"]')?.addEventListener("click", async () => {
        const ids = await escolherTopicos(store.get(), "Compilar de quais tópicos? (nenhum marcado = todos)", { pre: Array.isArray(estado.acervoTopicos) ? estado.acervoTopicos : [] });
        if (ids === null) return;
        estado.acervoTopicos = ids.length ? ids : "todos"; rerender();
      });
      qa('[data-se="acervo-ia"]').forEach((b) => b.addEventListener("click", () => { estado.acervoIA = b.dataset.v === "1"; rerender(); }));
      q('[data-se="ajustar"]')?.addEventListener("click", () => { estado.ajustes = !estado.ajustes; rerender(); });
      qa('[data-se="tipoq"]').forEach((b) => b.addEventListener("click", () => { trocarTipo(b.dataset.v); rerender(); }));
      qa('[data-se="nq"]').forEach((b) => b.addEventListener("click", () => { estado.n = parseInt(b.dataset.v, 10); rerender(); }));
      q('[data-se="n"]')?.addEventListener("input", (e) => { estado.n = Math.max(1, Math.min(30, parseInt(e.target.value, 10) || cfg.padrao)); });
      qa('[data-se="nivel"]').forEach((b) => b.addEventListener("click", () => { estado.dificuldade = b.dataset.v; rerender(); }));
      q('[data-se="caderno"]')?.addEventListener("change", (e) => { estado.cadernoId = e.target.value; rerender(); });
      qa('[data-se="mapa-outra"]').forEach((b) => b.addEventListener("click", async () => {
        fecharJanela();
        const { abrirOutraFormaMapa } = await import("./mapas.js");
        abrirOutraFormaMapa(app, b.dataset.v);
      }));
      q('[data-se="gerar"]')?.addEventListener("click", () => {
        if (ocupado) return;
        if (estado.modo === "trecho") return gerarDoTrecho();
        if (estado.modo === "varias") return gerarVarias();
        if (estado.modo === "acervo") return compilarAcervo();
        return gerarDeMaterial();
      });
    },
  });
}

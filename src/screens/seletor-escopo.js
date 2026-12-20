// ESTÚDIO DE GERAÇÃO (02/12/2026; auditorias de UX dos fluxos de criação) — a ÚNICA janela de
// gerar com IA do app: questões (múltipla escolha ou Certo/Errado), flashcards, resumo e mapa.
//
// Regras:
//  - herda o CONTEXTO de quem abriu: material (docId, partes do índice), tópico (fontes dele já
//    marcadas), fontes pré-marcadas (aula gravada, página do caderno…), caderno de destino. Nada
//    óbvio é perguntado de novo;
//  - origem em linguagem do aluno: «Um material» ou «Várias fontes» (materiais, resumos gerados,
//    páginas do Caderno, aulas, flashcards, caderno de erros, lei seca, jurisprudência, arquivos
//    do computador). No resumo, dois modos: «Sintetizar com IA» e «Organizar sem IA» (copia
//    todos os trechos, na ordem, com a localização; funciona sem IA conectada). v0.24: o antigo
//    «Compilar do acervo» foi fundido aqui (não há mais caminho paralelo no store);
//  - o resto fica RECOLHIDO numa linha («5 questões · Múltipla escolha · Médio · Ajustar») que
//    lembra as escolhas da pessoa (no aparelho). Partes do índice também começam recolhidas;
//  - ao terminar, abre o resultado: o lote novo filtrado, ou o resumo como página do Caderno.
import { LIMITE_TEXTO_GERAR, LIMITE_ESCOPO_INTEIRO_QUESTOES, PROFUNDIDADES_RESUMO, FORMAS_RESUMO } from "../ia-provider.js";
import { abrirJanelaFluxo, toast, avisoIA, campoMaterialHTML, ligarCampoMaterial, imprimir, escolherTopico, plural, confirmar, ehRecusa, notaRecusaHTML } from "../ui.js";
import { NIVEIS_DIFICULDADE, normalizarDificuldade as nivelLegado } from "../niveis.js";
import {
  MODALIDADES, ESTILOS_GERACAO, normalizarModalidades, rotuloModalidade,
  temJurisprudencia, resolverModalidadesParaFonte, normalizarEstilo, perfilEstilo, sugerirEstiloPorBanca,
} from "../modalidades-banca.js";
import { planoDoResumo } from "../ia-provider.js";
import { listarFontes, montarEscopoMulti, fontesDoTopico, ORCAMENTO_RESUMO, organizarSemIA } from "../fontes-multi.js";
import { lerArquivoFonte } from "../leitura-fontes.js";
import { sanitize } from "./resumos.js";
import { disciplinaDoDocumento } from "../estrutura.js";
import { esc, humanizarErroIA, msgErro } from "../util.js";
import { icone } from "../icones.js";
// Frente 67 (D-67h): a partir de quantas formas marcadas o seletor avisa (ver modoResumoHTML).
export const LIMIAR_AVISO_FORMAS = 4;

// Cada tipo sabe seu rótulo, padrão de quantidade e como gerar/extrair pelo store.
const TIPOS = {
  flashcards: { rotulo: "flashcards", unidade: ["flashcard", "flashcards"], padrao: 6, pedeQuantidade: true, gerar: (s, e, n, d) => s.gerarFlashcardsDeEscopo(e, n, d), extrair: null },
  questoes: { rotulo: "questões", unidade: ["questão", "questões"], padrao: 5, pedeQuantidade: true, gerar: (s, e, n, d, op) => s.gerarQuestoesDeEscopo(e, n, d, op), extrair: (s, e) => s.extrairQuestoesDeEscopo(e) },
  ce: { rotulo: "itens Certo/Errado", unidade: ["item Certo/Errado", "itens Certo/Errado"], padrao: 6, pedeQuantidade: true, gerar: (s, e, n, d, op) => s.gerarQuestoesCEDeEscopo(e, n, d, op), extrair: (s, e) => s.extrairQuestoesCEDeEscopo(e) },
  // Mapa: UM mapa por vez (pedir «quantos mapas» confundia mais do que ajudava).
  mapa: { rotulo: "mapa mental", unidade: ["mapa", "mapas"], padrao: 1, pedeQuantidade: false, semNivel: true, gerar: async (s, e) => [await s.gerarMapaMentalDeEscopo(e)].filter(Boolean), extrair: null },
  resumo: { rotulo: "resumo", unidade: ["resumo", "resumos"], padrao: 1, pedeQuantidade: false, semNivel: true, gerar: (s, e) => s.gerarResumoDeEscopo(e), extrair: null },
};
// Saídas que aceitam um TRECHO (v0.23): as que já guardam origem por item. Resumo e mapa ficam de
// fora até terem onde guardar a página do trecho — não se anuncia o que não funciona.
const TRECHO_ACEITA = ["questoes", "ce", "flashcards"];
const SAIDAS = [["resumo", "Resumo", "file-text", "para revisar"], ["questoes", "Questões", "notebook-pen", "para treinar"], ["flashcards", "Flashcards", "layers", "para memorizar"], ["mapa", "Mapa mental", "network", "visão do todo"]];
const NIVEIS = NIVEIS_DIFICULDADE.map(({ v, rot }) => [v, rot]);

// Tela que mostra o resultado de cada tipo (para onde navegar depois de gerar).
const DESTINO = { flashcards: "flashcards", questoes: "pratica", ce: "pratica-ce", mapa: "mapas", resumo: "resumos" };
// Onde o resultado fica quando o aluno escolhe não sair da tela em que está (o leitor).
const ONDE_FICA = { flashcards: "os flashcards estão em Flashcards", questoes: "as questões estão em Questões", ce: "os itens estão em Questões C/E", mapa: "o mapa está em Mapas mentais", resumo: "o resumo está no Caderno" };

// Preferências da pessoa (no aparelho): quantidade/nível por tipo, formato da questão e a origem.
const CHAVE_PREFS = "mentor_estudio_prefs_v1";
const ESTILO_PADRAO_ESTUDIO = "narrativo_5";
const lerPrefs = () => { try { return JSON.parse(localStorage.getItem(CHAVE_PREFS) || "{}") || {}; } catch { return {}; } };
const gravarPrefs = (p) => { try { localStorage.setItem(CHAVE_PREFS, JSON.stringify(p)); } catch { /* sem espaço */ } };

// Nomes de tópicos para mostrar o escopo escolhido (com a disciplina; até 3 nomes + «e mais N»).
function nomesTopicos(st, ids) {
  const nomes = (ids || []).map((id) => {
    const t = st.topicos.find((x) => x.id === id);
    if (!t) return "";
    const d = st.disciplinas.find((x) => x.id === t.disciplinaId);
    const n = t.nome.length > 60 ? t.nome.slice(0, 58) + "…" : t.nome;
    return d ? `${d.nome} · ${n}` : n;
  }).filter(Boolean);
  return nomes.length <= 3 ? nomes.join("; ") : `${nomes.slice(0, 3).join("; ")} e mais ${nomes.length - 3}`;
}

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
// Acima disto, o resumo pede confirmação antes, só pelo TEMPO (Onda 4, A13: a cota não é problema do aluno).
const LIMIAR_AVISO_PEDIDOS = 8;

export function abrirSeletorEscopo(app, o = {}) {
  let { tipo = "flashcards" } = o;
  const { titulo = "Gerar com IA", permiteExtrair = true, escolherTipo = false, docId = "", bis = null, topicoId = null, focoTopicoId = null, fixarFormato = false, revisarAntesDeGravar = false, aoConcluirRevisao = null, preSel = null, cadernoId = "", aoAbrirResultado = null } = o;
  // Contrato do trecho: texto E origem. Sem os dois, ignora (não gera de texto solto).
  const trecho = o.trecho && String(o.trecho.texto || "").trim() && o.trecho.fonteId ? { ...o.trecho, texto: String(o.trecho.texto).trim() } : null;
  if (trecho && !TRECHO_ACEITA.includes(tipo)) tipo = "questoes";
  const store = app.store;
  // v0.24: sem IA conectada, só «Organizar sem IA» funciona (é o único que não chama a IA). Quem
  // abre pedindo outra coisa fixa (questões, flashcards…) recebe o aviso de conectar a IA.
  const semIA = !store.iaDisponivel();
  if (semIA && !(escolherTipo || tipo === "resumo") || semIA && trecho) return avisoIA(app, titulo);
  if (semIA) tipo = "resumo";
  const prefs = lerPrefs();
  if (tipo === "questoes" && prefs.formatoQuestao === "ce" && escolherTipo) tipo = "ce";
  let cfg = TIPOS[tipo] || TIPOS.flashcards;
  const prefDe = (t) => (prefs[t] || {});
  // Quando docId vem do contexto (ex.: simulado filtrado por material + tópico), mantém «Um material»
  // sem puxar outras fontes ligadas ao tópico via fontesDoTopico.
  const pre = new Set([...(preSel || []), ...(topicoId && !docId ? fontesDoTopico(store, topicoId) : [])]);
  const modoInicial = trecho ? "trecho" : o.varias || pre.size ? "varias" : docId ? "material" : prefs.modo === "varias" ? "varias" : "material";
  const estado = {
    modo: modoInicial, // "material" | "varias" | "trecho"
    docId: docId || (trecho ? trecho.fonteId : ""), matBlocos: Array.isArray(bis) ? [...bis] : [], partesAbertas: Array.isArray(bis) && bis.length > 0,
    n: o.n || prefDe(tipo).n || cfg.padrao, dificuldade: nivelLegado(o.dificuldade || prefDe(tipo).dificuldade || "medio"),
    modalidades: normalizarModalidades(o.modalidades || prefDe(tipo).modalidades || ["mista"]),
    estiloQuestao: normalizarEstilo(o.estilo || prefDe(tipo).estilo || ESTILO_PADRAO_ESTUDIO),
    // v0.24 (G10): como o resumo sai. Sempre visível no resumo (nada escondido em «Ajustar»).
    profundidade: (prefs.resumo && prefs.resumo.profundidade) || "equilibrado",
    estilo: (prefs.resumo && prefs.resumo.estilo) || "topicos",
    forma: new Set((prefs.resumo && prefs.resumo.forma) || ["pegadinhas"]),
    sel: pre, foco: "", filtro: "", arquivos: {}, lendo: 0, lendoTxt: "", pararLeitura: false,
    cadernoId: cadernoId || "",
    ajustes: false,
    topicosMarcados: topicoId ? [topicoId] : [],
    gruposFechados: new Set(),
    // v0.24: como montar o resumo de várias fontes: «ia» (sintetizar) ou «sem-ia» (organizar).
    montagem: semIA ? "sem-ia" : (prefs.resumo && prefs.resumo.montagem) || "ia",
  };
  let ocupado = false;
  // Fonte recusada antes de chamar a IA: a nota fica junto dela e some quando a pessoa troca a fonte.
  let recusa = null; // { msg, fonte }
  const fonteAgora = () => JSON.stringify([estado.modo, estado.docId, estado.matBlocos, [...estado.sel]]);
  const recusaHTML = () => (recusa && recusa.fonte === fonteAgora() ? `<p class="nota-recusa" role="status">${notaRecusaHTML(recusa.msg)}</p>` : "");
  const recusar = (e) => { recusa = { msg: e.message, fonte: fonteAgora() }; };
  const mostrarRecusa = () => { rerender(); document.querySelectorAll('#toasts .toast[data-grupo="gerando"]').forEach((x) => x.remove()); // já não é verdade
    document.querySelector(".nota-recusa")?.scrollIntoView({ block: "nearest" }); };
  let cancelamento = null; // v0.24d: { cancelado } do resumo em curso (vale ao fim da parte atual)
  // Onda 2 (pediu N, recebe N): enquanto o app completa sozinho o que falta, o botão diz quantas estão
  // prontas e «Parar e guardar as prontas» encerra guardando o que já saiu.
  let progressoGer = null, parando = false, naFila = false;
  const aoProgressoGer = (ev) => {
    const d = (ev && ev.detail) || {};
    if (!ocupado || !d.pedidas || d.prontas >= d.pedidas) return;
    progressoGer = { prontas: d.prontas, pedidas: d.pedidas };
    try { rerender(); } catch (_) { /* a janela já fechou */ }
  };
  let rerender = () => {};
  let fecharJanela = () => {};

  const trocarTipo = (t) => {
    if (estado.modo === "trecho" && !TRECHO_ACEITA.includes(t)) return;
    tipo = t; cfg = TIPOS[t];
    estado.n = prefDe(t).n || cfg.padrao;
    estado.dificuldade = nivelLegado(prefDe(t).dificuldade || "medio");
    if (t === "questoes" || t === "ce") {
      estado.modalidades = normalizarModalidades(prefDe(t).modalidades || ["mista"]);
      estado.estiloQuestao = normalizarEstilo(prefDe(t).estilo || ESTILO_PADRAO_ESTUDIO);
    }
  };
  const lembrar = () => {
    const p = lerPrefs();
    p.modo = estado.modo === "trecho" ? p.modo : estado.modo;
    if (cfg.pedeQuantidade) {
      p[tipo] = {
        n: estado.n,
        dificuldade: estado.dificuldade,
        ...(tipo === "questoes" || tipo === "ce" ? { modalidades: estado.modalidades, estilo: estado.estiloQuestao } : {}),
      };
    }
    if (tipo === "questoes" || tipo === "ce") p.formatoQuestao = tipo === "ce" ? "ce" : "mc";
    if (tipo === "resumo") p.resumo = { profundidade: estado.profundidade, estilo: estado.estilo, forma: [...estado.forma], montagem: semIA ? (p.resumo && p.resumo.montagem) || "ia" : estado.montagem };
    gravarPrefs(p);
  };

  // Heurística textual local para saber se a fonte atual tem menção detectável a tribunal/súmula.
  // Retorna true | false | null (null = fonte ainda não escolhida ou conteúdo pendente de download).
  function fonteTemJuris(st) {
    if (estado.modo === "trecho") return temJurisprudencia(trecho && trecho.texto);
    if (estado.modo === "material") {
      if (!estado.docId) return null;
      const doc = (st.documentos || []).find((d) => d.id === estado.docId);
      if (!doc || store.conteudoPendente(doc)) return null;
      if (estado.matBlocos.length) {
        const e = escopoAtual();
        return e && e.texto ? temJurisprudencia(e.texto) : false;
      }
      return temJurisprudencia(doc.texto || "");
    }
    if (!estado.sel.size) return null;
    for (const id of estado.sel) {
      if (id.startsWith("juris:")) return true;
      if (id.startsWith("doc:")) {
        const doc = (st.documentos || []).find((d) => d.id === id.slice(4));
        if (doc && store.conteudoPendente(doc)) return null;
        if (doc && temJurisprudencia(doc.texto || "")) return true;
      } else if (id.startsWith("res:")) {
        const res = (st.resumos || []).find((r) => r.id === id.slice(4));
        if (res && temJurisprudencia(res.conteudoHTML || res.texto || "")) return true;
      } else if (id.startsWith("arq:")) {
        const arq = estado.arquivos[id.slice(4)];
        if (arq && temJurisprudencia(arq.texto || "")) return true;
      }
    }
    return false;
  }

  // Rótulo do lote: a tela de destino abre mostrando SÓ o que acabou de ser gerado.
  const rotuloLote = (escopo) => `de “${String((escopo && escopo.contexto) || "material").slice(0, 40)}”`;

  // Terminou: fecha a janela e ABRE o resultado (lote filtrado; resumo como página do Caderno).
  async function abrirResultado(lote, rot, res) {
    fecharJanela();
    if (tipo === "resumo" && res && res.id && estado.cadernoId) store.moverResumoParaCaderno(res.id, estado.cadernoId);
    // Quem abriu (o leitor) pode pedir para ficar: nota não guardada e «Continuar escrevendo».
    // O que foi gerado já está gravado; só não sai da tela.
    if (aoAbrirResultado) {
      let saiu = true;
      try { saiu = (await aoAbrirResultado()) !== false; } catch (_) { /* quem abriu já fechou */ }
      if (!saiu) { toast(`Pronto: ${ONDE_FICA[tipo] || "o resultado foi guardado"}.`, "ok"); return; }
    }
    if (tipo === "resumo" && res && res.id) {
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
    const e = store.resolverEscopo({ docId: estado.docId, bi, bis: b });
    if (focoTopicoId && estado.docId === docId) e.topicoId = focoTopicoId;
    return e;
  }

  async function executar(fnEscopo, msgFeita) {
    lembrar();
    recusa = null;
    ocupado = true;
    rerender();
    let escopo;
    try { escopo = await fnEscopo(); } catch (e) { ocupado = false; if (ehRecusa(e)) { recusar(e); return mostrarRecusa(); } rerender(); return toast(e && e.message ? e.message : "Não consegui ler o conteúdo agora.", "erro"); }
    if (!escopo) { ocupado = false; return rerender(); }
    // v0.24l: o material vai inteiro. Muitos pedidos? Avisa ANTES do tempo e deixa decidir.
    if (tipo === "resumo") {
      const pl = planoDoResumo(escopo.texto, estado.profundidade);
      if (pl.partes > LIMIAR_AVISO_PEDIDOS) {
        const min = Math.max(1, Math.round((pl.partes * 30) / 60));
        const okGerar = await confirmar(`Resumo do material inteiro: ${pl.caracteres.toLocaleString("pt-BR")} caracteres, em ${pl.partes} pedidos à IA (cerca de ${min} min). Você pode continuar estudando enquanto ele fica pronto. Gerar agora?`, { ok: "Gerar o resumo completo", perigo: false });
        if (!okGerar) { ocupado = false; return rerender(); }
      }
    }
    toast(`Gerando ${cfg.rotulo} com IA…`, "ok", { grupo: "gerando" });
    const rot = rotuloLote(escopo);
    if (store.geracaoEmAndamento()) { naFila = true; rerender(); } // fila: começa quando a geração em andamento terminar
    await store.esperarVezDeGerar(rot);
    if (naFila) { naFila = false; rerender(); }
    const lote = store.iniciarLoteGeracao(rot);
    window.addEventListener("mentor:geracao-progresso", aoProgressoGer);
    let qtd = 0, res = null;
    try {
      if (tipo === "resumo") {
        cancelamento = { cancelado: false };
        escopo.resumoOpts = {
          profundidade: estado.profundidade, estilo: estado.estilo, forma: [...estado.forma], cancelar: cancelamento,
          onProgresso: (i, n) => { if (n > 1 && !cancelamento.cancelado) toast(`Resumindo a parte ${i} de ${n}…`); },
        };
        rerender();
      }
      const opGerar = (tipo === "questoes" || tipo === "ce")
        ? { modalidades: estado.modalidades, estilo: estado.estiloQuestao, ...(revisarAntesDeGravar ? { adiarGravacao: true } : {}) }
        : undefined;
      res = await cfg.gerar(store, escopo, estado.n, estado.dificuldade, opGerar);
      const ehAdiado = !!(res && res.adiado);
      qtd = ehAdiado ? (Array.isArray(res.itens) ? res.itens.length : 0) : (Array.isArray(res) ? res.length : res ? 1 : 0);
      const inc = tipo === "resumo" && res && res.origem && res.origem.incompleto;
      if (!qtd) toast("A IA não retornou nada.", "erro");
      else if (ehAdiado) { /* nada foi gravado ainda: a revisão assume o fluxo */ }
      // v0.24d: resumo com parte que falhou NUNCA sai como «pronto», venha de onde vier.
      else if (inc) toast(`Resumo salvo, mas INCOMPLETO: ${(inc.partes || [inc.parte]).length > 1 ? `as partes ${inc.partes.join(", ")}` : `a parte ${inc.parte}`} de ${inc.de} não ${(inc.partes || []).length > 1 ? "saíram" : "saiu"}: a IA não respondeu nem depois de várias tentativas, com pausas. O resto está pronto, na ordem.`, "erro", { duracao: 12000 });
      else msgFeita(res, qtd, escopo);
    } catch (e) {
      if (e && e.code === "CANCELADO") toast("Resumo cancelado: nada foi salvo.");
      else if (e && e.code === "FC_NADA_GRAVADO") { /* a janela de decisão já disse */ }
      else if (e && e.code === "MODALIDADE_INDISPONIVEL") recusar(e);
      else if (ehRecusa(e)) recusar(e);
      else toast(humanizarErroIA(e), "erro");
    } finally {
      store.encerrarLoteGeracao();
      window.removeEventListener("mentor:geracao-progresso", aoProgressoGer);
      ocupado = false;
      cancelamento = null;
      progressoGer = null; parando = false;
      if (qtd && res && res.adiado && typeof aoConcluirRevisao === "function") {
        fecharJanela();
        document.querySelectorAll('#toasts .toast[data-grupo="gerando"]').forEach((x) => x.remove());
        aoConcluirRevisao({ ...res, escopo });
      } else if (qtd) abrirResultado(lote, rot, res);
      else if (recusa) mostrarRecusa();
      else rerender();
    }
  }

  const msgPadrao = (res, qtd) => (res && res.geradasPeloTema
    ? toast(`Gerei ${plural(qtd, cfg.unidade[0], cfg.unidade[1])} sobre “${String(res.geradasPeloTema).slice(0, 80)}”. O material só tinha questões de prova; elas não são copiadas, então a IA elaborou pelo tema.`, "ok", { duracao: 9000, grupo: "gerando" })
    : toast(tipo === "resumo" ? "Resumo pronto: abri como página do Caderno para você revisar e ajustar." : `Gerei ${plural(qtd, cfg.unidade[0], cfg.unidade[1])} (IA).`, "ok", { grupo: "gerando" }));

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
    const limTrecho = (estado.tipo === "questoes" || estado.tipo === "ce") ? LIMITE_ESCOPO_INTEIRO_QUESTOES : LIMITE_TEXTO_GERAR;
    const usado = trecho.texto.slice(0, limTrecho);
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

  // «Ler as que faltaram» / «Ler as figuras» / «Ler as imagens que faltaram» (só com IA e algo pendente).
  function botoesPendentes(x) {
    const p = x.pend;
    if (!p || estado.lendo) return "";
    const b = (pedido, rot) => `<button type="button" class="lnk small vf-reler" data-se="reler" data-id="${esc(x.arqId)}" data-pedido="${pedido}">${rot}</button>`;
    const out = [];
    if (p.paginas && p.paginas.length) out.push(b("paginas", `Ler as ${plural(p.paginas.length, "página que faltou", "páginas que faltaram")}`));
    if (p.imagens && p.imagens.length) out.push(b("imagens", `Ler as ${plural(p.imagens.length, "imagem que faltou", "imagens que faltaram")}`));
    if (p.figuras && p.figuras.length) out.push(b("figuras", `Ler as figuras pela IA (${plural(p.figuras.length, "página", "páginas")}; envia a página inteira)`));
    if (p.pequenas && p.pequenas.length) out.push(b("pequenas", `Ler também as pequenas (${plural(p.pequenas.length, "imagem", "imagens")})`));
    return out.length ? `<span class="vf-reler-linha">${out.join("")}</span>` : "";
  }
  function novoIdArquivo() { return "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  async function gerarVarias() {
    if (!estado.sel.size) return toast("Marque ao menos uma fonte.", "erro");
    let avisos = null;
    return executar(async () => {
      // Resumo: material inteiro (o foco só orienta a ênfase). Os outros geradores filtram pelo foco.
      const e = await montarEscopoMulti(store, [...estado.sel], { foco: estado.foco, arquivos: estado.arquivos, orcamento: tipo === "resumo" ? ORCAMENTO_RESUMO : undefined, integral: tipo === "resumo", temaSeSemTeoria: tipo === "questoes" || tipo === "ce" || tipo === "flashcards", semQuestoes: tipo !== "resumo" && tipo !== "mapa" });
      if (e.semTeoria) { avisos = {}; return e; } // Onda 4: só questões de prova nas fontes; o store gera pelo tema
      if (!e.texto) throw new Error("As fontes marcadas não têm texto para usar.");
      const av = e.avisos || {};
      if (tipo !== "resumo" && estado.foco.trim() && av.semRelevancia && av.semRelevancia.length === estado.sel.size) throw new Error(`Nenhuma das fontes fala de “${estado.foco.trim()}”. Confira o foco ou as fontes.`);
      avisos = av;
      return e;
    }, (res, qtd, escopo) => {
      const fora = avisos && avisos.semRelevancia && avisos.semRelevancia.length ? ` (sem nada sobre o foco: ${avisos.semRelevancia.join(", ").slice(0, 120)})` : "";
      if (tipo === "resumo" && res && res.id) {
        const fontesTxt = (escopo.fonte.fontes || []).join("; ");
        toast(`Resumo pronto${fora}: abri como página do Caderno para revisar.`, "ok", { acaoLabel: "Salvar em PDF", duracao: 12000, onAcao: () => { const r = store.get().resumos.find((x) => x.id === res.id) || res; imprimir(`Resumo · ${r.titulo}`, `<div class="print-meta">Fontes: ${esc(fontesTxt)}</div><div class="resumo-corpo">${sanitize(r.conteudoHTML || "")}</div>`); } });
      } else if (res && res.geradasPeloTema) toast(`Gerei ${plural(qtd, cfg.unidade[0], cfg.unidade[1])} sobre “${String(res.geradasPeloTema).slice(0, 80)}”. As fontes marcadas só tinham questões de prova; elas não são copiadas, então a IA elaborou pelo tema.`, "ok", { duracao: 9000, grupo: "gerando" });
      else toast(`Gerei ${plural(qtd, cfg.unidade[0], cfg.unidade[1])} (IA)${fora}.`, "ok", { grupo: "gerando" });
    });
  }

  // Sem IA conectada, a opção que precisa dela não é aplicada: diz o porquê e onde conectar.
  const precisaIA = (oQue) => toast(`${oQue} usa inteligência artificial. Conecte uma IA em Configurações (o Google Gemini tem chave grátis). Sem IA, use Resumo › Organizar sem IA.`, "erro", { duracao: 9000 });

  // v0.24: ORGANIZAR SEM IA. Tudo o que foi marcado entra, na ordem, com a localização de cada
  // trecho; volume grande vira várias páginas («parte N de M»). Ver fontes-multi.organizarSemIA.
  async function organizar() {
    const ids = estado.modo === "material" ? (estado.docId ? ["doc:" + estado.docId] : []) : [...estado.sel];
    if (!ids.length) return toast(estado.modo === "material" ? "Escolha um material." : "Marque ao menos uma fonte.", "erro");
    lembrar();
    ocupado = true; rerender();
    try {
      const { paginas, relatorio, relatorios } = await organizarSemIA(store, ids, { arquivos: estado.arquivos });
      const catalogo = listarFontes(store);
      const fontes = ids.map((id) => catalogo.find((x) => x.id === id) || (id.startsWith("arq:") && estado.arquivos[id.slice(4)] ? { id, titulo: estado.arquivos[id.slice(4)].nome } : null)).filter(Boolean);
      const tops = [...new Set(fontes.map((x) => x.topicoId).filter(Boolean))];
      const titulo = fontes.length === 1 ? `Organizado: ${fontes[0].titulo}` : `Organizado de ${fontes.length} fontes`;
      const criadas = store.salvarPaginasOrganizadas(paginas, { titulo, fontes, topicoId: tops.length === 1 ? tops[0] : null, cadernoId: estado.cadernoId || null, relatorio, relatorios });
      ocupado = false;
      if (!criadas.length) { rerender(); return toast("Não consegui criar a página.", "erro"); }
      const vazias = relatorio.vazias.length ? ` ${plural(relatorio.vazias.length, "fonte ficou", "fontes ficaram")} de fora por não ter texto (veja no topo da página).` : "";
      toast(`${relatorio.partes > 1 ? `${relatorio.partes} páginas criadas` : "Página criada"} com ${plural(relatorio.trechos, "trecho", "trechos")} de ${plural(relatorio.fontesComTexto, "fonte", "fontes")}, sem IA.${vazias}`, vazias ? "erro" : "ok", { duracao: 9000 });
      abrirResultado(null, null, criadas[0]);
    } catch (e) {
      ocupado = false; rerender();
      toast(e && e.message ? e.message : "Não consegui organizar as fontes.", "erro");
    }
  }

  async function extrair() {
    if (ocupado || !cfg.extrair) return;
    const escopo = escopoAtual();
    if (!escopo.docIds || !escopo.docIds.length) return toast("Escolha um material para extrair.", "erro");
    ocupado = true; rerender();
    toast(`Extraindo ${cfg.rotulo} do material…`);
    const rot = rotuloLote(escopo);
    if (store.geracaoEmAndamento()) { naFila = true; rerender(); } // fila: começa quando a geração em andamento terminar
    await store.esperarVezDeGerar(rot);
    if (naFila) { naFila = false; rerender(); }
    const lote = store.iniciarLoteGeracao(rot);
    let qtd = 0;
    try {
      const res = await cfg.extrair(store, escopo);
      qtd = Array.isArray(res) ? res.length : 0;
      toast(qtd ? `Extraí ${plural(qtd, cfg.unidade[0], cfg.unidade[1])} do material.` : "Não encontrei itens prontos no material.", qtd ? "ok" : "erro");
    } catch (e) {
      toast(msgErro(e, "A IA não conseguiu extrair agora. Tente de novo em instantes."), "erro");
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
    // v0.24c: faixa compacta (antes, quatro cartões grandes competiam com a escolha das fontes).
    // v0.26: cada saída tem cor e finalidade próprias (identidade), num cartão baixo: dá para
    // reconhecer de relance sem competir com a escolha das fontes.
    return `<div class="est-tipos" role="group" aria-label="O que gerar">${saidas.map(([v, rot, ico, desc]) => `<button type="button" class="est-tipo t-${v}${atual === v ? " on" : ""}" data-se="saida" data-v="${v}" aria-pressed="${atual === v}"><span class="est-tipo-ico" aria-hidden="true">${icone(ico)}</span><span class="est-tipo-txt"><b>${rot}</b><span>${esc(desc)}</span></span></button>`).join("")}</div>`;
  }

  // v0.24c: a escolha das fontes é a área principal da janela; o resto é secundário.
  function fontesSecHTML(st) {
    if (estado.modo === "trecho") return `<section class="est-sec est-sec-fontes">${origemHTML()}</section>`;
    return `<section class="est-sec est-sec-fontes" aria-labelledby="est-h-fontes">
      <div class="est-sec-cab"><h3 class="est-sec-tit" id="est-h-fontes">Fontes</h3>${origemHTML()}</div>
      <div class="est-corpo">${estado.modo === "varias" ? variasHTML() : materialHTML(st)}</div>
      ${recusaHTML()}
      ${focoHTML()}
    </section>`;
  }
  function focoHTML() {
    if (estado.modo !== "varias" || semMontagemIA()) return "";
    return `<label class="est-foco">${icone("target")}<span class="est-foco-rot">Foco</span>
      <input type="text" data-se="foco" value="${esc(estado.foco)}" placeholder="opcional, ex.: prescrição e decadência" aria-describedby="est-foco-d" /></label>
      <p class="est-desc" id="est-foco-d">${tipo === "resumo" ? "O resumo cobre sempre tudo o que você marcou; o foco só diz em que assunto aprofundar." : "Vazio: usa o conteúdo todo das fontes marcadas. Preenchido: só os trechos que falam do assunto."}</p>`;
  }
  function comoSaiHTML() {
    if (tipo !== "resumo") return "";
    const m = montagemHTML(), r = modoResumoHTML();
    if (!m && !r) return "";
    return `<section class="est-sec est-sec-como" aria-labelledby="est-h-como"><h3 class="est-sec-tit" id="est-h-como">Como o resumo sai</h3>${m}${r}</section>`;
  }

  function origemHTML() {
    if (estado.modo === "trecho") {
      const pag = trecho.pagina ? `, pág. ${trecho.pagina}` : "";
      const t = store.get().topicos.find((x) => x.id === trecho.topicoId);
      return `<div class="est-trecho">
        <div class="est-trecho-cab">${icone("quote")} <b>Trecho de ${esc(trecho.titulo || "material")}${esc(pag)}</b>${t ? ` <span class="muted small">· ${esc(t.nome)}</span>` : ""}</div>
        <blockquote class="est-trecho-txt" tabindex="0" aria-label="Trecho selecionado">${esc(trecho.texto.length > 600 ? trecho.texto.slice(0, 598) + "…" : trecho.texto)}</blockquote>
        ${recusaHTML()}
        ${(() => { const limT = (estado.tipo === "questoes" || estado.tipo === "ce") ? LIMITE_ESCOPO_INTEIRO_QUESTOES : LIMITE_TEXTO_GERAR; return trecho.texto.length > limT ? `<p class="pv-alerta-tag est-trecho-longo" role="note">${icone("triangle-alert")} Trecho longo (${trecho.texto.length.toLocaleString("pt-BR")} caracteres): a IA lê os primeiros ${limT.toLocaleString("pt-BR")}. Para usar outra parte, selecione menos.</p>` : ""; })()}
        ${!trecho.topicoId ? `<p class="muted small u-m-0">Esta página não está ligada a um tópico: o que for criado fica sem tópico (dá para vincular depois).</p>` : ""}
        <p class="muted small u-m-0">Gera só deste trecho; o que for criado guarda o material e a página. <button type="button" class="lnk" data-se="trecho-material">Usar o material inteiro</button></p>
      </div>`;
    }
    const ops = [["material", "Um material"], ["varias", "Várias fontes"]];
    return `<div class="seg est-origem" role="group" aria-label="De onde gerar">${ops.map(([v, rot]) => `<button type="button" data-se="modo" data-v="${v}" class="${estado.modo === v ? "on" : ""}" aria-pressed="${estado.modo === v}">${rot}</button>`).join("")}</div>`;
  }

  function materialHTML(st) {
    const docs = st.documentos || [];
    if (!docs.length) return `<p class="muted small u-mt-8">Você ainda não importou nenhum material. Em <b>Materiais</b>, adicione um para gerar a partir dele, ou use <b>Várias fontes</b>.</p>`;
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
        ${campoMaterialHTML(st, { id: "escopo-mat", selecionado: estado.docId, vazio: "escolha um material", incluirVazio: false })}
      </label>
      ${ctx ? `<p class="muted small est-ctx">${icone("list-checks")} ${esc(ctx)}</p>` : ""}
      ${semMontagemIA() && blocos.length ? `<p class="muted small">${icone("list-tree")} Organizar sem IA usa o material <b>inteiro</b>, página a página; a escolha de partes do índice vale só para a IA.</p>` : ""}
      ${blocos.length && !semMontagemIA() ? `<div class="cfg-resumo est-partes">${icone("list-tree")} <b>${esc(resumoPartes)}</b> · <button type="button" class="lnk" data-se="partes">${estado.partesAbertas ? "Fechar partes" : `Escolher partes do índice (${blocos.length})`}</button></div>
        ${(tipo === "questoes" || tipo === "ce") && !estado.matBlocos.length && doc && (((Array.isArray(doc.paginas) && doc.paginas.length ? doc.paginas.reduce((a, p) => a + (p.texto || "").length, 0) : (doc.texto || "").length) > LIMITE_ESCOPO_INTEIRO_QUESTOES)) ? `<p class="muted small est-aviso-cap">Material longo: as questões vão sair dos capítulos mais relevantes. Para focar, escolha partes do índice acima.</p>` : ""}
        ${estado.partesAbertas ? `<div class="escopo-blocos" data-rolagem="escopo-blocos">
          ${blocos.map((b, bi) => `<label class="escolha-item escolha-check escopo-bloco-item"><input type="checkbox" data-se="matbloco" value="${bi}" ${estado.matBlocos.includes(bi) ? "checked" : ""} /> <span class="escolha-item-txt">${esc(`${b.numero || ""} ${b.titulo}`.trim())}</span></label>`).join("")}
        </div><p class="muted small">Nenhuma marcada = o material inteiro.</p>` : ""}` : ""}
      ${(tipo === "questoes" || tipo === "ce") && permiteExtrair && doc ? `<p class="small est-extrair">${icone("clipboard-list")} O material já tem questões? <button type="button" class="lnk" data-se="extrair" ${ocupado ? "disabled" : ""}>Extrair as que já estão nele</button> <span class="muted">(não inventa nada)</span></p>` : ""}`;
  }

  // Ícone de cada tipo de fonte (grupos, bandeja de marcadas).
  const ICO_FONTE = { arquivo: "paperclip", material: "file-text", resumo: "sparkles", pagina: "notebook-pen", aula: "mic", flashcard: "layers", erro: "circle-x", lei: "scale", juris: "landmark" };
  // v0.26: grupos em ordem de uso; «Seu desempenho» (erros e flashcards, o antigo «Compilar do
  // acervo») fica junto, com a finalidade dita em uma linha, em vez de solto no fim da lista.
  const GRUPOS_FONTE = [
    ["arquivo", "Arquivos do computador", ""], ["material", "Materiais", ""], ["resumo", "Resumos gerados", ""], ["pagina", "Páginas do Caderno", ""], ["aula", "Aulas transcritas", ""],
    ["erro", "Caderno de erros", "O que você errou: bom para revisar exatamente os pontos fracos."], ["flashcard", "Flashcards", "O que você já memoriza: bom para um resumo de revisão."],
    ["lei", "Lei seca", ""], ["juris", "Jurisprudência", ""],
  ];
  function catalogoFontes() {
    return [...listarFontes(store), ...Object.entries(estado.arquivos).map(([id, a]) => ({ id: "arq:" + id, tipo: "arquivo", titulo: a.nome, sub: `${a.resumo ? a.resumo + " · " : ""}${a.texto.length.toLocaleString("pt-BR")} caracteres · do computador`, avisos: a.avisos, pend: a.pendentes, arqId: id }))];
  }
  // Bandeja «Na geração»: tudo o que está marcado, à vista e removível (antes, o tópico escolhido
  // aparecia numa linha pequena e as fontes marcadas podiam estar fora da área visível da lista).
  function bandejaHTML(todas) {
    const st = store.get();
    const marcadas = todas.filter((x) => estado.sel.has(x.id));
    if (!marcadas.length && !estado.topicosMarcados.length) return "";
    const MAX = 6;
    const chipsTop = estado.topicosMarcados.map((tid) => {
      const nome = nomesTopicos(st, [tid]);
      return `<span class="vf-chip vf-chip-top" title="${esc(nome)}">${icone("tag")}<span class="vf-chip-txt">Tópico: ${esc(nome)}</span><button type="button" class="vf-chip-x" data-se="tirar-top" data-v="${esc(tid)}" aria-label="Tirar o tópico ${esc(nome)} e as fontes dele">${icone("x")}</button></span>`;
    }).join("");
    const chipsFonte = marcadas.slice(0, MAX).map((x) => `<span class="vf-chip" title="${esc(x.titulo)}">${icone(ICO_FONTE[x.tipo] || "file-text")}<span class="vf-chip-txt">${esc(x.titulo)}</span><button type="button" class="vf-chip-x" data-se="tirar" data-v="${esc(x.id)}" aria-label="Tirar ${esc(x.titulo)}">${icone("x")}</button></span>`).join("");
    const mais = marcadas.length > MAX ? `<span class="vf-chip vf-chip-mais">e mais ${marcadas.length - MAX}</span>` : "";
    return `<div class="vf-sel" aria-live="polite">
      <div class="vf-sel-cab"><b>${marcadas.length ? plural(marcadas.length, "fonte marcada", "fontes marcadas") : "Nenhuma fonte marcada"}</b><button type="button" class="lnk" data-se="limpar">Limpar tudo</button></div>
      <div class="vf-sel-chips">${chipsTop}${chipsFonte}${mais}</div>
    </div>`;
  }
  function variasHTML() {
    const todas = catalogoFontes();
    const f = estado.filtro.trim().toLowerCase();
    const visiveis = f ? todas.filter((x) => (x.titulo + " " + x.sub).toLowerCase().includes(f) || estado.sel.has(x.id)) : todas;
    const grupos = GRUPOS_FONTE.map(([t, nome, desc]) => {
      const itens = visiveis.filter((x) => x.tipo === t);
      if (!itens.length) return "";
      const nSel = itens.filter((x) => estado.sel.has(x.id)).length;
      const aberto = f || !estado.gruposFechados.has(t);
      return `<details class="vf-grupo" data-grupo-fonte="${t}"${aberto ? " open" : ""}>
        <summary class="vf-grupo-tit"><span class="vf-grupo-seta" aria-hidden="true">${icone("chevron-right")}</span>${icone(ICO_FONTE[t] || "file-text")}<span class="vf-grupo-nome">${esc(nome)}</span><span class="vf-grupo-n">${nSel ? `${nSel} de ${itens.length}` : itens.length}</span></summary>
        ${desc ? `<p class="vf-grupo-desc">${esc(desc)}</p>` : ""}
        ${itens.map((x) => `<label class="escolha-item escolha-check vf-item"><input type="checkbox" data-se="fonte" value="${esc(x.id)}" ${estado.sel.has(x.id) ? "checked" : ""} /> <span class="escolha-item-txt"><span class="vf-item-tit">${esc(x.titulo)}</span><span class="escolha-item-desc">${esc(x.sub || "")}</span>${(x.avisos || []).length ? `<span class="vf-avisos">${x.avisos.map((a) => `<span class="vf-aviso${/^NÃO lid/.test(a) ? " vf-aviso-falta" : ""}">${icone(/^NÃO lid/.test(a) ? "triangle-alert" : "info")}<span>${esc(a)}</span></span>`).join("")}</span>` : ""}${botoesPendentes(x)}</span></label>`).join("")}
      </details>`;
    }).join("");
    return `
      <div class="vf-barra">
        <label class="vf-busca">${icone("search")}<input type="search" data-se="filtro" value="${esc(estado.filtro)}" placeholder="Filtrar fontes" aria-label="Filtrar fontes" /></label>
        <button type="button" class="vf-acao" data-se="do-topico" data-tip="Marca de uma vez as fontes ligadas a um tópico do edital (materiais, resumos, aulas, lei e juris). Dá para escolher mais de um.">${icone("tag")} Por tópico</button>
        <label class="vf-acao btn-file" data-tip="PDF, Word (.docx), Excel (.xlsx; .xlsm só os dados, macros nunca rodam), CSV ou TSV, PowerPoint (.pptx), texto (.txt, .md) ou imagem. Vários de uma vez.">${icone("paperclip")} Arquivos<input type="file" data-se="arquivos" multiple accept=".pdf,.docx,.xlsx,.xlsm,.csv,.tsv,.pptx,.txt,.md,image/*" hidden /></label>
      </div>
      ${bandejaHTML(todas)}
      ${estado.lendo ? `<p class="muted small u-mt-8 vf-lendo"><span class="mini-spin"></span> <span data-se="lendo-txt">${esc(estado.lendoTxt || `Lendo ${estado.lendo} arquivo${estado.lendo > 1 ? "s" : ""}…`)}</span> <button type="button" class="lnk" data-se="parar-leitura" ${estado.pararLeitura ? "disabled" : ""}>${estado.pararLeitura ? "parando…" : "parar"}</button></p>` : ""}
      <div class="vf-lista" data-rolagem="vf-lista">${grupos || `<p class="muted small">Nada encontrado.</p>`}</div>
      ${estado.sel.size ? "" : `<p class="muted small vf-dica">Marque as fontes que entram, ou use <b>Por tópico</b>.</p>`}`;
  }

  // v0.24 (G10): como o resumo deve sair. Perguntado sempre, à vista: profundidade, forma e extras.
  // «Sem IA» só existe no resumo de várias fontes.
  function semMontagemIA() { return tipo === "resumo" && estado.modo !== "trecho" && estado.montagem === "sem-ia"; }
  function montagemHTML() {
    if (tipo !== "resumo" || estado.modo === "trecho") return "";
    const op = (v, ico, rot) => `<button type="button" class="${estado.montagem === v ? "on" : ""}" data-se="montagem" data-v="${v}" aria-pressed="${estado.montagem === v}" ${semIA && v === "ia" ? `data-precisa-ia="1"` : ""}>${icone(ico)} ${rot}</button>`;
    const desc = estado.montagem === "sem-ia"
      ? "Copia tudo o que você marcar, na ordem, com a localização de cada trecho. Nada é resumido nem reescrito; foco e profundidade valem só para a síntese."
      : "A IA reescreve as fontes num texto didático, na profundidade escolhida.";
    return `<div class="est-linha"><span class="est-rot" id="est-r-mont">Montagem</span><div class="est-linha-ops">
      <div class="seg est-seg" role="group" aria-labelledby="est-r-mont">${op("ia", "sparkles", "Sintetizar com IA")}${op("sem-ia", "list-tree", "Organizar sem IA")}</div>
      <p class="est-desc">${desc}</p>
      ${semIA ? `<p class="est-desc est-sem-ia">${icone("plug")}<span>Sem IA conectada: só <b>Organizar sem IA</b> funciona; sintetizar, questões, flashcards e mapas pedem uma IA (Configurações).</span></p>` : ""}
    </div></div>`;
  }
  // Frente 67 (D-67h, P5/D-5o): com 4 formas ou mais no mesmo pedido, a amostra real da frente 60 (caso C6)
  // deixou uma forma de fora e trouxe Destaque com termo de fora da fonte. Só avisa; não bloqueia.
  function modoResumoHTML() {
    if (tipo !== "resumo" || semMontagemIA()) return "";
    const p = PROFUNDIDADES_RESUMO[estado.profundidade] || PROFUNDIDADES_RESUMO.equilibrado;
    return `<div class="est-linha"><span class="est-rot" id="est-r-prof">Profundidade</span><div class="est-linha-ops">
        <div class="seg est-seg" role="group" aria-labelledby="est-r-prof">${Object.entries(PROFUNDIDADES_RESUMO).map(([v, x]) => `<button type="button" class="${estado.profundidade === v ? "on" : ""}" data-se="prof" data-v="${v}" aria-pressed="${estado.profundidade === v}">${esc(x.nome)}</button>`).join("")}</div>
        <p class="est-desc">${esc(p.desc.charAt(0).toUpperCase() + p.desc.slice(1))}.</p></div></div>
      <div class="est-linha"><span class="est-rot" id="est-r-forma">Forma</span><div class="est-linha-ops">
        <div class="seg est-seg" role="group" aria-labelledby="est-r-forma"><button type="button" data-se="estilo" data-v="topicos" class="${estado.estilo === "topicos" ? "on" : ""}" aria-pressed="${estado.estilo === "topicos"}">Tópicos</button><button type="button" data-se="estilo" data-v="texto" class="${estado.estilo === "texto" ? "on" : ""}" aria-pressed="${estado.estilo === "texto"}">Texto guiado</button></div></div></div>
      <div class="est-linha"><span class="est-rot" id="est-r-inc">Incluir</span><div class="est-linha-ops">
        <div class="nivel-chips est-chips" role="group" aria-labelledby="est-r-inc">${Object.entries(FORMAS_RESUMO).map(([v, x]) => `<button type="button" class="chip${estado.forma.has(v) ? " on" : ""}" data-se="forma" data-v="${v}" aria-pressed="${estado.forma.has(v)}">${esc(x.nome)}</button>`).join("")}</div>${estado.forma.size >= LIMIAR_AVISO_FORMAS ? `<p class="est-desc est-aviso-formas" role="status">Com muitas formas juntas, a IA tende a esquecer alguma e a sair do material nos destaques. Se puder, gere em duas vezes.</p>` : ""}</div></div>`;
  }

  // Linha recolhida dos ajustes + painel. v0.26: controles segmentados de mesma altura (antes,
  // pílulas largas e um campo de número de outra altura, desalinhado ao lado delas).
  function ajustesHTML(st, statusMod = null) {
    const ehQ = tipo === "questoes" || tipo === "ce";
    const partes = [];
    if (ehQ) partes.push(tipo === "ce" ? "Certo/Errado" : "Múltipla escolha");
    if (cfg.pedeQuantidade) partes.unshift(plural(estado.n, cfg.unidade[0], cfg.unidade[1]));
    if (!cfg.semNivel) partes.push((NIVEIS.find((x) => x[0] === estado.dificuldade) || NIVEIS[1])[1]);
    if (ehQ) {
      const modsVis = statusMod && !statusMod.bloqueada ? statusMod.modalidades : estado.modalidades;
      if (modsVis.length && !(modsVis.length === 1 && modsVis[0] === "mista")) {
        partes.push(modsVis.length === 1 ? rotuloModalidade(modsVis[0]) : `${modsVis.length} modalidades`);
      }
      if (estado.estiloQuestao && estado.estiloQuestao !== ESTILO_PADRAO_ESTUDIO) {
        const rotEst = perfilEstilo(estado.estiloQuestao).rot;
        partes.push(tipo === "ce" ? rotEst.replace(/\s*\(\d+\s*opções\)/, "") : rotEst);
      }
    }
    const cads = st.cadernos || [];
    if (tipo === "resumo" && cads.length) { const c = cads.find((x) => x.id === estado.cadernoId); partes.push(c ? `no caderno “${c.nome}”` : "sem caderno"); }
    if (tipo === "resumo") partes.unshift(...(semMontagemIA() ? ["Organizar sem IA"] : [(PROFUNDIDADES_RESUMO[estado.profundidade] || PROFUNDIDADES_RESUMO.equilibrado).nome, estado.estilo === "texto" ? "Texto guiado" : "Tópicos"]));
    if (!partes.length) return "";
    const irComo = tipo === "resumo" ? `<button type="button" class="est-aj-btn" data-se="ir-como">${icone("pencil-line")} Mudar</button>` : "";
    const caminho = (c) => { const p = []; let x = c; while (x) { p.unshift(x.nome); x = cads.find((y) => y.id === x.paiId); } return p.join(" › "); };
    const seg = (rotulo, se, ops, atual) => `<div class="est-segm" role="group" aria-label="${esc(rotulo)}">${ops.map(([v, r]) => `<button type="button" class="${String(atual) === String(v) ? "on" : ""}" data-se="${se}" data-v="${v}" aria-pressed="${String(atual) === String(v)}">${r}</button>`).join("")}</div>`;
    const linha = (rot, html) => `<div class="est-aj-linha"><span class="est-aj-rot">${rot}</span><div class="est-aj-ops">${html}</div></div>`;
    const ajustar = tipo === "resumo" && !cads.length ? "" : `<button type="button" class="est-aj-btn" data-se="ajustar" aria-expanded="${estado.ajustes}">${icone(estado.ajustes ? "chevron-up" : "sliders-horizontal")} ${estado.ajustes ? "Fechar" : "Ajustar"}</button>`;

    let modHTML = "", estHTML = "", avisoModHTML = "";
    if (ehQ) {
      // Onda 2: jurisprudencial sempre disponível (o material é base, não teto; a revisão da IA confere).
      const chipsMod = MODALIDADES.map((m) => {
        const ativa = estado.modalidades.includes(m.v);
        return `<button type="button" class="chip${ativa ? " on" : ""}" data-se="modalidade" data-v="${m.v}" aria-pressed="${ativa}" title="${esc(m.desc)}">${esc(m.rot)}</button>`;
      }).join("");
      modHTML = linha("Modalidade", `<div class="nivel-chips est-chips" role="group" aria-label="Modalidade das questões">${chipsMod}</div>`);

      if (statusMod && statusMod.bloqueada) {
        avisoModHTML = `<p class="est-aviso-mod is-bloq" role="status">${icone("triangle-alert")}<span>A modalidade <b>Jurisprudencial</b> não está disponível porque não detectamos referência a tribunal ou súmula nesta fonte. Escolha outra modalidade ou <button type="button" class="lnk" data-se="mod-mista">usar Mista</button>.</span></p>`;
      } else if (statusMod && statusMod.removidas && statusMod.removidas.length) {
        const restRot = statusMod.modalidades.map(rotuloModalidade).join(", ");
        avisoModHTML = `<p class="est-aviso-mod" role="status">${icone("info")}<span><b>Jurisprudencial</b> foi retirada para esta fonte (sem referência detectável a tribunal ou súmula). A geração seguirá com: ${esc(restRot)}.</span></p>`;
      }

      const opsEst = ESTILOS_GERACAO.map((e) => [e.v, tipo === "ce" ? e.rot.replace(/\s*\(\d+\s*opções\)/, "") : e.rot, e.desc]);
      const chipsEst = opsEst.map(([v, r, d]) => `<button type="button" class="chip${estado.estiloQuestao === v ? " on" : ""}" data-se="estilo-q" data-v="${v}" aria-pressed="${estado.estiloQuestao === v}" title="${esc(d)}">${esc(r)}</button>`).join("");
      const sug = sugerirEstiloPorBanca(st.concurso && st.concurso.banca);
      const sugPerf = sug ? perfilEstilo(sug) : null;
      const rotSug = sugPerf ? (tipo === "ce" ? sugPerf.rot.replace(/\s*\(\d+\s*opções\)/, "") : sugPerf.rot) : "";
      const notaEstilo = sugPerf
        ? (estado.estiloQuestao === sug
          ? `<p class="est-desc est-estilo-nota">Sugestão aplicada para o seu concurso (você pode escolher outro estilo acima).</p>`
          : `<p class="est-desc est-estilo-nota">Sugestão para o seu concurso: <b>${esc(rotSug)}</b>. <button type="button" class="lnk" data-se="estilo-sug" data-v="${sug}">Aplicar</button></p>`)
        : `<p class="est-desc est-estilo-nota">${esc(perfilEstilo(estado.estiloQuestao).desc)}</p>`;
      estHTML = linha("Estilo", `<div class="nivel-chips est-chips" role="group" aria-label="Estilo da questão">${chipsEst}</div>${notaEstilo}`);
    }

    return `<div class="cfg-resumo est-ajustes"><span class="est-aj-resumo">${partes.map((p) => `<span class="est-aj-pill">${esc(p)}</span>`).join("")}</span>${irComo}${ajustar}</div>
      ${!estado.ajustes && avisoModHTML ? avisoModHTML : ""}
      <div class="cfg-painel est-aj-painel" ${estado.ajustes ? "" : "hidden"}>
        ${ehQ && !fixarFormato ? linha("Tipo", seg("Tipo de questão", "tipoq", [["questoes", "Múltipla escolha"], ["ce", "Certo/Errado"]], tipo)) : ""}
        ${cfg.pedeQuantidade ? linha("Quantidade", `${seg("Quantidade", "nq", [3, 5, 10, 15].map((q) => [q, q]), [3, 5, 10, 15].includes(estado.n) ? estado.n : "")}
          <div class="est-qtd" role="group" aria-label="Outra quantidade"><button type="button" data-se="n-passo" data-v="-1" aria-label="Uma a menos" ${estado.n <= 1 ? "disabled" : ""}>${icone("minus")}</button><input type="number" data-se="n" min="1" max="60" value="${estado.n}" aria-label="Quantidade" /><button type="button" data-se="n-passo" data-v="1" aria-label="Uma a mais" ${estado.n >= 60 ? "disabled" : ""}>${icone("plus")}</button></div>`) : ""}
        ${!cfg.semNivel ? linha("Nível", seg("Nível", "nivel", NIVEIS, estado.dificuldade)) : ""}
        ${modHTML}
        ${avisoModHTML}
        ${estHTML}
        ${tipo === "resumo" && cads.length ? `<label class="est-campo">Guardar no caderno <select data-se="caderno"><option value="">Sem caderno</option>${cads.map((c) => ({ id: c.id, rot: caminho(c) })).sort((a, b) => a.rot.localeCompare(b.rot, "pt-BR")).map((x) => `<option value="${esc(x.id)}" ${estado.cadernoId === x.id ? "selected" : ""}>${esc(x.rot)}</option>`).join("")}</select></label>` : ""}
      </div>`;
  }

  // Mapa: as outras formas (tema livre, tópicos do edital, arquivo, montar à mão) a um toque.
  function outrasFormasMapaHTML() {
    if (tipo !== "mapa") return "";
    return `<p class="muted small est-outras">${icone("network")} Outras formas: ${[["tema", "tema livre"], ["topicos", "tópicos do edital"], ["arquivo", "de um arquivo"], ["manual", "montar à mão"]].map(([v, r]) => `<button type="button" class="lnk" data-se="mapa-outra" data-v="${v}">${r}</button>`).join(" · ")}</p>`;
  }

  abrirJanelaFluxo({
    titulo: semIA ? "Organizar fontes sem IA" : titulo,
    tamanho: "md",
    semTelaCheia: true,
    render: (corpo, ctx) => {
      rerender = ctx.rerender;
      fecharJanela = ctx.fechar;
      const st = store.get();
      const ehQ = tipo === "questoes" || tipo === "ce";
      const temJuris = ehQ ? fonteTemJuris(st) : null;
      const statusMod = ehQ
        ? { temJuris, ...(temJuris === false ? resolverModalidadesParaFonte(estado.modalidades, { comFonte: true, temJuris: false }) : { modalidades: estado.modalidades, removidas: [], bloqueada: false }) }
        : null;
      const podeGerarBase = estado.modo === "trecho" ? !ocupado : estado.modo === "varias" ? estado.sel.size > 0 && !estado.lendo : !!estado.docId;
      const podeGerar = podeGerarBase && !(statusMod && statusMod.bloqueada);
      corpo.innerHTML = `
        ${saidaHTML()}
        ${fontesSecHTML(st)}
        ${outrasFormasMapaHTML()}
        ${comoSaiHTML()}
        <div class="est-rodape">
          ${ajustesHTML(st, statusMod)}
          ${ocupado && cancelamento ? `<button type="button" class="btn btn-ghost" data-se="cancelar" ${cancelamento.cancelado ? "disabled" : ""}>${cancelamento.cancelado ? "Cancelando…" : "Cancelar"}</button>` : ""}
          ${ocupado && progressoGer ? `<button type="button" class="btn btn-ghost" data-se="parar-ger" ${parando ? "disabled" : ""}>${parando ? "Parando…" : "Parar e guardar as prontas"}</button>` : ""}
          <button class="btn btn-ia ${ocupado ? "is-generating" : ""}" data-se="gerar" ${!podeGerar || ocupado ? "disabled" : ""}>${ocupado ? (progressoGer ? `${progressoGer.prontas} de ${progressoGer.pedidas} prontas…` : naFila ? "Na fila…" : "Processando…") : `${icone(semMontagemIA() ? "list-tree" : "sparkles")} ${semMontagemIA() ? "Organizar" : "Gerar"}`}</button>
        </div>`;

      // ---- listeners (reatados a cada rerender) ----
      const q = (s) => corpo.querySelector(s);
      const qa = (s) => corpo.querySelectorAll(s);
      ligarCampoMaterial(corpo, st, { id: "escopo-mat", msg: "Escolha o material", incluirVazio: false, aoTrocar: (id) => { estado.docId = id; estado.matBlocos = []; estado.partesAbertas = false; rerender(); } });
      qa('[data-se="saida"]').forEach((b) => b.addEventListener("click", () => {
        const v = b.dataset.v;
        if (semIA && v !== "resumo") return precisaIA(SAIDAS.find((x) => x[0] === v)[1]);
        trocarTipo(v === "questoes" && lerPrefs().formatoQuestao === "ce" ? "ce" : v); rerender();
      }));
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
      qa('[data-se="montagem"]').forEach((b) => b.addEventListener("click", () => {
        if (b.dataset.precisaIa) return precisaIA("Sintetizar com IA");
        estado.montagem = b.dataset.v;
        rerender();
      }));
      qa('[data-se="prof"]').forEach((b) => b.addEventListener("click", () => { estado.profundidade = b.dataset.v; rerender(); }));
      qa('[data-se="estilo"]').forEach((b) => b.addEventListener("click", () => { estado.estilo = b.dataset.v; rerender(); }));
      qa('[data-se="forma"]').forEach((b) => b.addEventListener("click", () => { const v = b.dataset.v; if (estado.forma.has(v)) estado.forma.delete(v); else estado.forma.add(v); rerender(); }));
      q('[data-se="limpar"]')?.addEventListener("click", () => { estado.sel.clear(); estado.topicosMarcados = []; rerender(); });
      qa('[data-se="tirar"]').forEach((b) => b.addEventListener("click", () => { estado.sel.delete(b.dataset.v); rerender(); }));
      // Tirar um tópico desmarca as fontes DELE, menos as que outro tópico marcado também trouxe.
      qa('[data-se="tirar-top"]').forEach((b) => b.addEventListener("click", () => {
        const tid = b.dataset.v;
        estado.topicosMarcados = estado.topicosMarcados.filter((x) => x !== tid);
        const ficam = new Set(estado.topicosMarcados.flatMap((t) => fontesDoTopico(store, t)));
        for (const id of fontesDoTopico(store, tid)) if (!ficam.has(id)) estado.sel.delete(id);
        rerender();
      }));
      qa("details[data-grupo-fonte]").forEach((d) => d.addEventListener("toggle", () => { if (estado.filtro.trim()) return; if (d.open) estado.gruposFechados.delete(d.dataset.grupoFonte); else estado.gruposFechados.add(d.dataset.grupoFonte); }));
      q('[data-se="n-passo"]') && qa('[data-se="n-passo"]').forEach((b) => b.addEventListener("click", () => { estado.n = Math.max(1, Math.min(60, estado.n + Number(b.dataset.v))); rerender(); }));
      q('[data-se="foco"]')?.addEventListener("input", (e) => { estado.foco = e.target.value; });
      q('[data-se="filtro"]')?.addEventListener("input", (e) => {
        estado.filtro = e.target.value; const pos = e.target.selectionStart; rerender();
        const novo = q('[data-se="filtro"]'); if (novo) { novo.focus(); try { novo.setSelectionRange(pos, pos); } catch (_) { /* search */ } }
      });
      q('[data-se="do-topico"]')?.addEventListener("click", async () => {
        const t = await escolherTopico(store.get(), "Marcar as fontes de qual tópico?", { semTopico: false });
        if (!t) return;
        const ids = fontesDoTopico(store, t);
        const nome = nomesTopicos(store.get(), [t]);
        if (!ids.length) return toast(`Nenhuma fonte ligada a “${nome}” ainda.`, "erro");
        const novas = ids.filter((id) => !estado.sel.has(id)).length;
        ids.forEach((id) => estado.sel.add(id));
        if (!estado.topicosMarcados.includes(t)) estado.topicosMarcados.push(t);
        // O que entrou fica à vista: a bandeja mostra o tópico e as fontes, e o aviso diz o nome.
        toast(novas ? `${nome}: ${plural(novas, "fonte marcada", "fontes marcadas")}.` : `${nome}: as fontes dele já estavam marcadas.`);
        rerender();
      });
      // v0.24l: leitura com cobertura real (leitura-fontes.js). Nada entra como «lido» sem ter sido.
      const progresso = (t) => { estado.lendoTxt = t; const el = q('[data-se="lendo-txt"]'); if (el) el.textContent = t; };
      const lerUm = async (f, extra = {}) => lerArquivoFonte(f, store.get().config, { progresso, parar: () => estado.pararLeitura, ...extra });
      q('[data-se="arquivos"]')?.addEventListener("change", async (e) => {
        const files = [...(e.target.files || [])];
        if (!files.length) return;
        estado.lendo += files.length; estado.pararLeitura = false; rerender();
        for (const f of files) {
          if (estado.pararLeitura) { estado.lendo--; continue; }
          try {
            const r = await lerUm(f);
            const id = novoIdArquivo();
            estado.arquivos[id] = { ...r, nome: f.name, arquivo: f };
            estado.sel.add("arq:" + id);
            if (r.pendentes && (r.pendentes.paginas.length || r.pendentes.imagens.length)) toast(`${f.name}: parte não foi lida. Veja o aviso na lista.`, "erro", { duracao: 8000 });
          } catch (err) {
            // erro com código já explica o motivo; sem código (inesperado), diz só que não leu
            toast(`${f.name}: ${err && err.code && err.message ? err.message : "não consegui ler."}`, "erro", { duracao: 9000 });
          }
          estado.lendo--; estado.lendoTxt = ""; rerender();
        }
        estado.pararLeitura = false;
      });
      q('[data-se="parar-leitura"]')?.addEventListener("click", (e) => { e.preventDefault(); estado.pararLeitura = true; const b = e.currentTarget; b.disabled = true; b.textContent = "parando…"; });
      qa('[data-se="reler"]').forEach((b) => b.addEventListener("click", async (e) => {
        e.preventDefault(); e.stopPropagation(); // o botão está dentro da linha (label): não marca/desmarca
        const id = b.dataset.id, a = estado.arquivos[id];
        if (!a || !a.arquivo || estado.lendo) return;
        estado.lendo++; estado.pararLeitura = false; rerender();
        try {
          const r = await lerUm(a.arquivo, { anterior: a, pedido: b.dataset.pedido });
          estado.arquivos[id] = { ...r, nome: a.nome, arquivo: a.arquivo };
        } catch (err) { toast(`${a.nome}: ${err && err.message ? err.message : "não consegui ler."}`, "erro", { duracao: 9000 }); }
        estado.lendo--; estado.lendoTxt = ""; estado.pararLeitura = false; rerender();
      }));
      q('[data-se="ajustar"]')?.addEventListener("click", () => { estado.ajustes = !estado.ajustes; rerender(); });
      q('[data-se="parar-ger"]')?.addEventListener("click", () => { parando = true; window.dispatchEvent(new CustomEvent("mentor:geracao-parar")); rerender(); });
      q('[data-se="cancelar"]')?.addEventListener("click", () => { if (!cancelamento) return; cancelamento.cancelado = true; toast("Cancelando: paro ao fim da parte em curso e não salvo nada."); rerender(); });
      q('[data-se="ir-como"]')?.addEventListener("click", () => { const s = q(".est-sec-como"); if (s) { s.scrollIntoView({ block: "start", behavior: "smooth" }); s.querySelector("button.on, button")?.focus({ preventScroll: true }); } });
      qa('[data-se="tipoq"]').forEach((b) => b.addEventListener("click", () => { trocarTipo(b.dataset.v); rerender(); }));
      qa('[data-se="nq"]').forEach((b) => b.addEventListener("click", () => { estado.n = parseInt(b.dataset.v, 10); rerender(); }));
      q('[data-se="n"]')?.addEventListener("input", (e) => { estado.n = Math.max(1, Math.min(60, parseInt(e.target.value, 10) || cfg.padrao)); });
      qa('[data-se="nivel"]').forEach((b) => b.addEventListener("click", () => { estado.dificuldade = b.dataset.v; rerender(); }));
      qa('[data-se="modalidade"]').forEach((b) => b.addEventListener("click", () => {
        const v = b.dataset.v;
        if (v === "mista") {
          estado.modalidades = ["mista"];
        } else {
          const atual = estado.modalidades.filter((x) => x !== "mista");
          const prox = atual.includes(v) ? atual.filter((x) => x !== v) : [...atual, v];
          estado.modalidades = prox.length ? prox : ["mista"];
        }
        rerender();
      }));
      q('[data-se="mod-mista"]')?.addEventListener("click", () => { estado.modalidades = ["mista"]; rerender(); });
      qa('[data-se="estilo-q"]').forEach((b) => b.addEventListener("click", () => { estado.estiloQuestao = normalizarEstilo(b.dataset.v); rerender(); }));
      q('[data-se="estilo-sug"]')?.addEventListener("click", (e) => { estado.estiloQuestao = normalizarEstilo(e.currentTarget.dataset.v); rerender(); });
      q('[data-se="caderno"]')?.addEventListener("change", (e) => { estado.cadernoId = e.target.value; rerender(); });
      qa('[data-se="mapa-outra"]').forEach((b) => b.addEventListener("click", async () => {
        fecharJanela();
        const { abrirOutraFormaMapa } = await import("./mapas.js");
        abrirOutraFormaMapa(app, b.dataset.v);
      }));
      q('[data-se="gerar"]')?.addEventListener("click", () => {
        if (ocupado) return;
        // Ordem importa: «Organizar sem IA» vale em «Um material» e em «Várias fontes», e nunca
        // passa por um caminho de IA (antes caía em gerarVarias e pedia a chave).
        if (estado.modo === "trecho") return semIA ? precisaIA("Gerar com IA") : gerarDoTrecho();
        if (semMontagemIA()) return organizar();
        if (semIA) return precisaIA(tipo === "resumo" ? "Sintetizar com IA" : "Gerar com IA");
        if (estado.modo === "varias") return gerarVarias();
        return gerarDeMaterial();
      });
    },
  });
}

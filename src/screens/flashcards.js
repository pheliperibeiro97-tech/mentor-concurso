// Flashcards / Revisão: recall ativo + repetição espaçada (escada fixa 24h/7/15/30, ver
// sm2.js: NÃO é o algoritmo SM-2) + exportação para o Anki (.txt).
// Criar cards em abas (um cartão, vários/Anki, das minhas questões); gerar com IA pelo Estúdio
// de geração (botão próprio na barra). Revisão filtrável por disciplina/tópicos.
import { bindActions, toast, header, seloBadge, vazio, imprimir, botaoImprimir, opcoesImpressao, avisoIA, confirmar, ligarDropZone, focarItem, pedirNumero, explicacaoIAHTML, abrirJanela, abrirJanelaFluxo, confetti , plural, comOcupado, dicaArquivo, escolherTopico, md, iaNaJanela } from "../ui.js";
import { esc, fmtData, todayISO, addDays, MOTIVOS_ERRO, textoComentario, msgErro } from "../util.js";
import { icone } from "../icones.js";
import { botaoFoco } from "./pecas-comuns.js";
import { checkSelecao, faixaMentor } from "./edital-pecas.js";
import { melhorarFlashcardConferido } from "../ia-provider.js";
import * as sm2 from "../sm2.js";
import { store } from "../store.js"; // prévia dos intervalos (agendador FSRS, Onda 7)
import { filtroTopicosBotaoHTML, filtroTopicosPainelHTML, ligarFiltroTopicos, questaoNoFiltro } from "./questoes-filtro.js";
import { abrirSeletorEscopo } from "./seletor-escopo.js";
import { novoPv, pvHTML, pvTexto, pvAcoes, pvIncluidos, pvSalvarEdicao } from "../revisao-lote.js";
import { focoShellHTML, bindFocoCrono, focoChromeKey, teclaDoControle, ligarTickCrono } from "./foco-quiz.js";
import { abrirRegistroSessao } from "../registro-sessao.js";
import * as crono from "../cronometro.js";
import { conversaHTML, acoesPosResposta, ligarPosResposta, comentarioAutomaticoLigado } from "../pos-resposta.js";

let revelado = false;
let focoAtivo = false; // modo Foco: quiz imersivo em tela cheia (usa a fila filtrada atual)
let focoFila = [];     // ids da sessão de foco (snapshot da fila filtrada) — navegação livre
let focoIdx = 0;       // posição atual na sessão
let focoPlacar = {};   // id -> nota dada nesta sessão (para o placar ✓/✗/%)
let mostrarLista = false;
// F74 E5: lista «Ver todos» em linhas, com busca e seleção em lote.
let buscaLista = "";
let selModoFc = false;
let selFc = new Set();
let editandoId = null;
const filtroRev = { sel: [], aberto: false }; // multi-tópico da revisão
let filtroTipo = "todos"; // todos | qa | afirmacao (C/E)
let perguntandoMotivoId = null; // após "Errei": pergunta o motivo (1 toque) antes de avançar
// Onda 6 (seção 8, decisão do usuário): esqueceu o cartão → a IA explica sozinha, no painel do motivo.
// cardId → "comentando" | "feito" | { erro }. Uma vez por cartão na sessão.
const fcAutoComent = new Map();
function explicacaoNoMotivoHTML(c) {
  if (c.comentarioIA) return `<div class="fc-motivo-expl">${explicacaoIAHTML(c.comentarioIA)}</div>`;
  const a = fcAutoComent.get(c.id);
  if (a === "comentando") return `<div class="fc-motivo-expl ia-comentario pr-coment-auto" role="status" aria-live="polite">
      <div class="pr-coment-auto-topo">${icone("sparkles")} <span>A IA está explicando este cartão…</span></div>
      <div class="skel-doc" aria-hidden="true"><span class="skel skel-ln" style="width:90%"></span><span class="skel skel-ln" style="width:70%"></span></div>
    </div>`;
  if (a && a.erro) return `<p class="small pr-coment-falhou">${icone("triangle-alert")} ${esc(a.erro)}</p>`;
  return "";
}
let puladosSessao = new Set(); // ids pulados nesta sessão (voltam depois)
let mostrarExport = false; // painel de exportação Anki (oculto até clicar)
let podeDesfazer = false; // ha nota para desfazer nesta sessao (store.podeDesfazerRevisao)
let revisarId = null; // estuda UM card específico sob demanda (da lista "Ver todos"), mesmo não vencido
let ordemRev = "recentes"; // ordem da fila: "recentes" (recém-criados primeiro, padrão) | "vencimento"
let filtroLote = null; // #4: quando veio de uma geração, estuda SÓ os recém-gerados (geracaoId)
let filtroLoteRotulo = ""; // rótulo do lote (ex.: "do material «X»")

// Opções de "baralho" (Todos / por disciplina / por tópico) — usado só na exportação.
function opcoesBaralho(st, sel) {
  return (
    `<option value="todos" ${sel === "todos" ? "selected" : ""}>Todos os baralhos</option>` +
    st.disciplinas
      .map((d) => {
        const tops = st.topicos.filter((t) => t.disciplinaId === d.id);
        return (
          `<optgroup label="${esc(d.nome)}">` +
          `<option value="disc:${d.id}" ${sel === "disc:" + d.id ? "selected" : ""}>Toda a disciplina</option>` +
          tops.map((t) => `<option value="${t.id}" ${sel === t.id ? "selected" : ""}>${esc(t.nome)}</option>`).join("") +
          `</optgroup>`
        );
      })
      .join("")
  );
}

// Filtra flashcards por escopo (todos | disc:<id> | <topicoId>) — usado na exportação.
function filtrarPorEscopo(st, escopo) {
  if (!escopo || escopo === "todos") return st.flashcards;
  if (String(escopo).startsWith("disc:")) {
    const id = escopo.slice(5);
    return st.flashcards.filter((f) => {
      if (f.disciplinaId === id) return true;
      const t = f.topicoId ? st.topicos.find((x) => x.id === f.topicoId) : null;
      return t ? t.disciplinaId === id : false;
    });
  }
  return st.flashcards.filter((f) => f.topicoId === escopo);
}

// Nota → qualidade (0-5). O intervalo que cada uma agenda é calculado e MOSTRADO no botão
// (`1d`, `7d`, `15d`, `30d`), com o prazo por extenso no tooltip.
const NOTAS = [
  { q: 0, label: "Errei", cls: "n-erro" },
  { q: 3, label: "Difícil", cls: "n-dif" },
  { q: 4, label: "Bom", cls: "n-bom" },
  { q: 5, label: "Fácil", cls: "n-facil" },
];

export default function renderFlashcards(root, app) {
  // F75 (visto no teste de largura): «Ver todos» no celular troca o cartão pela lista; ao voltar à tela vinda de
  // outra, ela começa pelo cartão de estudo (a lista aberta da visita anterior escondia o cartão).
  if (!document.body.classList.contains("redesenho")) mostrarLista = false;
  const { store } = app;
  const st = store.get();
  podeDesfazer = store.podeDesfazerRevisao(); // mostra "desfazer a última" só quando há o que desfazer
  // Foco num flashcard específico (Dossiê): abre a lista "Ver todos" e rola até ele.
  let focoFc = null;
  if (app.params && app.params.focoFlashcardId) {
    focoFc = app.params.focoFlashcardId;
    app.params.focoFlashcardId = null;
    mostrarLista = true;
  }
  // Escopo vindo do "Hoje" (Revisar → deste tópico): pré-filtra a revisão pelo tópico.
  if (app.params && app.params.topicoId) {
    filtroRev.sel = [app.params.topicoId];
    app.params.topicoId = null;
  }
  // Fase 1: emenda vinda da Central ("Continuar com os N flashcards") — entra DIRETO
  // no modo foco com todos os vencidos, sem exigir mais um clique.
  if (app.params && app.params.iniciarFoco) {
    app.params.iniciarFoco = null;
    filtroRev.sel = [];
    filtroTipo = "todos";
    puladosSessao = new Set();
    focoFila = store.flashcardsVencidos().map((c) => c.id);
    focoIdx = 0;
    focoPlacar = {};
    focoAtivo = focoFila.length > 0;
    revelado = false;
    perguntandoMotivoId = null;
  }
  // #4: veio de uma geração → estuda SÓ os recém-gerados (some ao clicar "Ver todos" ou ao concluir).
  if (app.params && app.params.lote) {
    filtroLote = app.params.lote;
    filtroLoteRotulo = app.params.loteRotulo || "";
    app.params.lote = null; app.params.loteRotulo = null;
    mostrarLista = false; revisarId = null; puladosSessao = new Set();
    filtroRev.sel = []; filtroTipo = "todos"; // não confundir com filtros antigos
  }
  // Lote sem cards a estudar: desfaz o filtro. Mas são DOIS casos com significados opostos —
  // "acabei de revisar todos" (parabéns) e "os cartões sumiram" (algo deu errado, por exemplo
  // uma sincronização que trouxe um estado mais novo de outro aparelho). Antes os dois davam
  // o mesmo toast de sucesso, o que escondia a perda.
  if (filtroLote) {
    const existem = st.flashcards.some((c) => c.geracaoId === filtroLote);
    const sobraram = st.flashcards.some((c) => c.geracaoId === filtroLote && !c.suspenso);
    if (!existem) {
      filtroLote = null; filtroLoteRotulo = "";
      toast("Não encontrei os flashcards recém-gerados (podem ter vindo de outra sincronização). Mostrando os demais.", "erro");
    } else if (!sobraram) {
      filtroLote = null; filtroLoteRotulo = "";
      toast("Você concluiu os flashcards recém-gerados! Mostrando os demais.", "ok");
    }
  }
  const vencidos = filtroLote
    ? st.flashcards.filter((c) => c.geracaoId === filtroLote && !c.suspenso && !puladosSessao.has(c.id) && tipoNoFiltro(c, filtroTipo))
    : store.flashcardsVencidos().filter((c) => !puladosSessao.has(c.id) && questaoNoFiltro(c, filtroRev.sel) && tipoNoFiltro(c, filtroTipo));
  // Ordem "recém-criados primeiro": resolve o caso de gerar novos cards e querer revisá-los
  // ANTES dos pendentes antigos (sem ter que zerar a fila). Senão, ordem padrão (vencimento).
  if (ordemRev === "recentes") vencidos.sort((a, b) => (b.criadoEm || "").localeCompare(a.criadoEm || ""));
  // "Revisar este" (da lista) força UM card específico no topo, mesmo não vencido.
  const atual = (revisarId && st.flashcards.find((c) => c.id === revisarId && !c.suspenso)) || vencidos[0];
  // No modo foco: card da sessão pela posição (permite ← →); pula os removidos/suspensos.
  const cardFoco = focoAtivo ? st.flashcards.find((c) => c.id === focoFila[focoIdx] && !c.suspenso) : null;
  // Após "Errei": passo de 1 toque para classificar o motivo (fica pinado até escolher/pular).
  const cardMotivo = perguntandoMotivoId ? st.flashcards.find((c) => c.id === perguntandoMotivoId) : null;
  if (perguntandoMotivoId && !cardMotivo) perguntandoMotivoId = null;
  const suspensos = st.flashcards.filter((f) => f.suspenso).length;
  // Resumo do cabeçalho (global, sem o filtro): pendentes hoje · já revisados hoje · total geral.
  const hoje = todayISO();
  const pendentesHoje = store.flashcardsVencidos().length;
  const revisadosHoje = st.flashcards.filter((f) => f.sm2.lastReview === hoje).length;
  // PROVA do plano no fim da fila: quantos cartões voltam amanhã e nos próximos 7 dias
  // (via sm2.dueDate, mesmos filtros do flashcardsVencidos: só os não suspensos).
  const amanhaISO = addDays(hoje, 1);
  const seteISO = addDays(hoje, 7);
  const fcAtivos = st.flashcards.filter((f) => !f.suspenso && f.sm2 && f.sm2.dueDate);
  const voltamAmanha = fcAtivos.filter((f) => f.sm2.dueDate === amanhaISO).length;
  const voltam7d = fcAtivos.filter((f) => f.sm2.dueDate > amanhaISO && f.sm2.dueDate <= seteISO).length;
  const provaPlano = voltamAmanha
    ? `Amanhã ${voltamAmanha === 1 ? "volta" : "voltam"} ${plural(voltamAmanha, "cartão", "cartões")}${voltam7d ? `; nos próximos 7 dias, mais ${voltam7d}` : ""}.`
    : voltam7d
      ? `Nos próximos 7 dias ${voltam7d === 1 ? "volta" : "voltam"} ${plural(voltam7d, "cartão", "cartões")}.`
      : "";

  root.innerHTML = `
    ${header("Flashcards", `Recordação ativa e repetição espaçada · ${st.flashcards.length} ${st.flashcards.length === 1 ? "cartão" : "cartões"}`, botaoImprimir())}
    ${faixaFlashcards(store)}
    ${memoriaRecordacaoHTML(store)}

    <div class="barra-acoes">
      <button class="btn ${atual ? "btn-ghost" : "btn-ia"} btn-sm" data-action="fc-gerar" data-tip-pos="cima-esq" data-tip="A IA cria flashcards a partir de um material ou de várias fontes.">${atual ? "Gerar com IA ✦" : `${icone("sparkles")} Gerar com IA`}</button>
      <button class="btn btn-add btn-sm" data-action="toggle-criar" data-tip-pos="cima-esq" data-tip="Um cartão, vários de uma vez (colar ou arquivo do Anki) ou a partir das suas questões.">Criar flashcards</button>
      ${atual ? botaoFoco({ acao: "entrar-foco", tip: "Estudar no modo foco, sem distrações: usa o filtro atual. Espaço vira, 1 a 4 nota, Esc sai." }) : ""}
      <span class="spacer"></span>
      <button class="btn btn-ghost btn-sm" data-action="toggle-lista" data-tip-pos="cima-dir" data-tip="Lista todos os seus flashcards em tabela.">${mostrarLista ? "Ocultar lista" : "Ver todos"}</button>
      <details class="doc-mais">
        <summary class="lnk" data-tip-pos="cima-dir" data-tip="Mais ações: exportar para o Anki.">${icone("ellipsis")}</summary>
        <div class="doc-mais-pop" role="menu">
          <button class="menu-item" data-action="toggle-export" ${st.flashcards.length ? "" : "disabled"}>${mostrarExport ? "Fechar exportação" : "Exportar p/ Anki"}</button>
          <button class="menu-item lnk-danger" data-action="limpar-fc" ${st.flashcards.length ? "" : "disabled"}>${icone("trash-2")} Limpar todos os flashcards</button>
        </div>
      </details>
    </div>

    ${editandoId ? editFormHTML(st) : ""}

    ${(() => {
      const pendentes = store.todosExtrasFlashcardsPendentes();
      const exAtivo = filtroLote ? pendentes.find((x) => x.geracaoId === filtroLote) : null;
      const outrosEx = pendentes.filter((x) => !exAtivo || x.geracaoId !== exAtivo.geracaoId);
      const blocos = [];
      if (filtroLote) {
        const nEx = exAtivo ? exAtivo.count : 0;
        const acoesEx = nEx
          ? `<button class="lnk" data-action="fc-incluir-extras" data-lote="${esc(filtroLote)}" data-tip="Incluir ${nEx === 1 ? "1 flashcard extra válido" : `${nEx} flashcards extras válidos`} desta geração neste lote.">Incluir +${nEx} ${nEx === 1 ? "extra" : "extras"}</button><button class="lnk" data-action="fc-descartar-extras" data-lote="${esc(filtroLote)}" data-tip="Descartar os flashcards extras pendentes desta geração.">Descartar extras</button>`
          : "";
        blocos.push(`<div class="lote-banner">${icone("sparkles")}<span>Estudando só os <b>${vencidos.length}</b> flashcards recém-gerados ${esc(filtroLoteRotulo)}.</span><div class="lote-acoes">${acoesEx}<button class="lnk" data-action="lote-ver-todos" data-tip="Voltar para todos os seus flashcards (fila normal de revisão).">Ver todos</button></div></div>`);
      }
      // Extras pendentes permanecem acessíveis mesmo ao sair do filtro («Ver todos»), concluir o lote ou iniciar outro lote.
      if (outrosEx.length) {
        const reg = outrosEx[outrosEx.length - 1];
        const sufixo = reg.rotulo ? ` ${esc(reg.rotulo)}` : "";
        const mais = outrosEx.length > 1 ? ` (+${outrosEx.length - 1} ${outrosEx.length - 1 === 1 ? "outro lote" : "outros lotes"})` : "";
        blocos.push(`<div class="lote-banner">${icone("sparkles")}<span>Há <b>${reg.count}</b> ${reg.count === 1 ? "flashcard extra válido pendente" : "flashcards extras válidos pendentes"}${sufixo}${mais}.</span><div class="lote-acoes"><button class="lnk" data-action="fc-incluir-extras" data-lote="${esc(reg.geracaoId)}" data-tip="Incluir ${reg.count === 1 ? "1 flashcard extra válido" : `${reg.count} flashcards extras válidos`} no baralho.">Incluir +${reg.count} ${reg.count === 1 ? "extra" : "extras"}</button><button class="lnk" data-action="fc-descartar-extras" data-lote="${esc(reg.geracaoId)}" data-tip="Descartar os flashcards extras pendentes.">Descartar extras</button></div></div>`);
      }
      return blocos.join("");
    })()}

    ${
      mostrarExport
        ? `<div class="card export-panel">
            <h3>${icone("download")} Exportar para o Anki</h3>
            <p class="muted small">Escolha quais flashcards exportar. Gera um <b>.txt</b> que o Anki importa (no computador: Arquivo → Importar; no celular, abra o arquivo pelo AnkiDroid/AnkiMobile).</p>
            <div class="form-row u-items-end">
              <label class="u-grow">Baralho <select id="export-escopo">${opcoesBaralho(st, "todos")}</select></label>
              <label class="inline"><input type="checkbox" id="export-venc" /> Só os vencidos (revisar hoje)</label>
              <button class="btn btn-primary" data-action="baixar-anki">Baixar .txt</button>
            </div>
          </div>`
        : ""
    }

    <div class="rev-barra">
      ${filtroTopicosBotaoHTML(st, filtroRev.sel, filtroRev.aberto)}
      <div class="filtro-par"><span class="filtro-lbl muted small">Tipo:</span>
      <div class="seg seg-sm" role="tablist" data-tip-pos="cima-esq" data-tip="Filtra por formato: pergunta/resposta ou afirmações Certo/Errado.">
        <button class="${filtroTipo === "todos" ? "on" : ""}" data-filtro-tipo="todos">Todos</button>
        <button class="${filtroTipo === "qa" ? "on" : ""}" data-filtro-tipo="qa">P/R</button>
        <button class="${filtroTipo === "afirmacao" ? "on" : ""}" data-filtro-tipo="afirmacao">C/E</button>
      </div></div>
      ${(filtroRev.sel.length || filtroTipo !== "todos") ? `<span class="muted small">${vencidos.length} nesta seleção</span>` : ""}
      <div class="filtro-par"><span class="filtro-lbl muted small">Ordem:</span>
      <div class="seg seg-sm" role="tablist" data-tip-pos="cima-esq" data-tip="“Mais recentes” traz ao topo os flashcards recém-gerados, sem zerar os pendentes antigos.">
        <button class="${ordemRev === "vencimento" ? "on" : ""}" data-ordem-rev="vencimento">Vencimento</button>
        <button class="${ordemRev === "recentes" ? "on" : ""}" data-ordem-rev="recentes">Mais recentes</button>
      </div></div>
      <span class="spacer"></span>
      ${suspensos ? `<button class="lnk" data-action="reativar-susp" data-tip="Voltam a aparecer nas revisões.">${icone("ban")} ${plural(suspensos, "dispensado", "dispensados")}: reativar</button>` : ""}
    </div>
    ${filtroTopicosPainelHTML(st, filtroRev.sel, filtroRev.aberto)}

    ${
      !focoAtivo && st.flashcards.length && revisadosHoje + pendentesHoje > 0
        ? `<div class="fc-progresso">
            <div class="fc-prog-bar"><span style="width:${Math.round((revisadosHoje / (revisadosHoje + pendentesHoje)) * 100)}%"></span></div>
            <span class="fc-prog-txt">${revisadosHoje} de ${revisadosHoje + pendentesHoje} hoje</span>
          </div>`
        : ""
    }

    ${
      focoAtivo
        ? ""
        : `<div class="revisao-area${mostrarLista ? " com-lista" : ""}">
      ${
        cardMotivo
          ? motivoPanelHTML(st, cardMotivo)
          : atual
          ? cardRevisaoHTML(st, atual)
          : st.flashcards.length
            ? `<div class="card revisao-vazia">
                <div class="rev-emoji">${icone("check")}</div>
                <h3>Tudo revisado por hoje!</h3>
                <p class="muted">Volte amanhã ou adiante a revisão criando novos flashcards.</p>
                ${provaPlano ? `<p class="muted small">${provaPlano}</p>` : ""}
              </div>`
            : `<div class="card revisao-vazia">
                <div class="rev-emoji">${icone("layers")}</div>
                <h3>Nenhum flashcard ainda</h3>
                <p class="muted">Crie cartões para revisar com recordação ativa e repetição espaçada.</p>
                <button class="btn btn-add u-mt-12" data-action="toggle-criar">Criar flashcards</button>
              </div>`
      }
      ${desfazerHTML()}
    </div>`
    }

    ${mostrarLista && !focoAtivo ? listaHTML(st) : ""}
    ${focoAtivo ? focoQuizHTML(st, { card: cardFoco, cardMotivo, idx: focoIdx, total: focoFila.length, placar: focoPlacar }) : ""}`;

  ligarFiltroTopicos(root, app, filtroRev);
  focarItem(root, focoFc);
  root.querySelectorAll("[data-filtro-tipo]").forEach((b) =>
    b.addEventListener("click", () => {
      filtroTipo = b.getAttribute("data-filtro-tipo");
      revelado = false;
      app.refresh();
    })
  );
  root.querySelectorAll("[data-ordem-rev]").forEach((b) =>
    b.addEventListener("click", () => {
      ordemRev = b.getAttribute("data-ordem-rev");
      revisarId = null;
      revelado = false;
      app.refresh();
    })
  );
  // ao abrir o editor, rola até ele. Duplo rAF: roda DEPOIS que o main.js
  // restaura a rolagem preservada (senão a restauração sobrescreve o scroll).
  if (editandoId) {
    const alvo = root.querySelector(".form-flashcard");
    if (alvo) requestAnimationFrame(() => requestAnimationFrame(() => alvo.scrollIntoView({ behavior: "smooth", block: "center" })));
  }

  ligarPosResposta(root, store);
  bindActions(root, {
    ...acoesPosResposta(store, app, { repintar: () => (focoAtivo ? atualizarFocoFlash(root, store) : app.refresh()) }),
    imprimir: async () => {
      // Respeita os filtros da tela (tópico + tipo); oferece "frente e verso" ou "só a frente".
      const cards = st.flashcards.filter((c) => questaoNoFiltro(c, filtroRev.sel) && tipoNoFiltro(c, filtroTipo));
      if (!cards.length) return toast("Nenhum flashcard no filtro atual para imprimir.", "erro");
      const op = await opcoesImpressao("Imprimir flashcards", [
        { key: "lados", label: "O que mostrar", opcoes: [{ v: "ambos", rot: "Frente e verso" }, { v: "frente", rot: "Só a frente (para auto-teste)" }], def: "ambos" },
      ]);
      if (!op) return;
      imprimir("Flashcards: Mentor Concurso", printFlashcards(st, cards, op.lados));
    },
    "toggle-criar": () => abrirCriarFlashcards(app),
    "fc-incluir-extras": async (el) => {
      const loteId = (el && el.getAttribute("data-lote")) || filtroLote;
      if (!loteId) return;
      try {
        const incl = await store.incluirExtrasFlashcardsDoLote(loteId);
        if (incl.length) { toast(incl.length === 1 ? "1 flashcard extra incluído no lote." : `${incl.length} flashcards extras incluídos no lote.`); app.refresh(); }
      } catch (_) { toast("Não foi possível incluir os extras agora. Tente novamente.", "erro"); }
    },
    "fc-descartar-extras": (el) => {
      const loteId = (el && el.getAttribute("data-lote")) || filtroLote;
      if (!loteId) return;
      if (store.descartarExtrasFlashcardsDoLote(loteId)) { toast("Extras descartados."); app.refresh(); }
    },
    "lote-ver-todos": () => { filtroLote = null; filtroLoteRotulo = ""; app.refresh(); },
    "fc-abrir-artigo": (el) => { // #13: abre o artigo de origem do flashcard (lei/juris)
      const ref = el.getAttribute("data-ref"), t = el.getAttribute("data-tipo");
      const ind = store.get().indicacoes.find((i) => i.tipo === t && !i.citada && (i.referencia || "") === ref);
      if (!ind) return toast("Artigo de origem não encontrado (pode ter sido editado ou removido).", "erro");
      app.navigate(t === "juris" ? "jurisprudencia" : "leiseca", { focoIndicacaoId: ind.id });
    },
    "limpar-fc": async () => {
      if (!st.flashcards.length) return;
      if (!(await confirmar(`Apagar todos os ${st.flashcards.length} flashcards? Esta ação não pode ser desfeita.`))) return;
      const n = store.limparFlashcards();
      filtroLote = null; filtroLoteRotulo = "";
      toast(`${plural(n, "flashcard apagado", "flashcards apagados")}.`);
      app.refresh();
    },
    "toggle-lista": () => {
      mostrarLista = !mostrarLista;
      app.refresh();
    },
    editar: (el) => {
      const c = store.get().flashcards.find((f) => f.id === el.getAttribute("data-id"));
      if (!c) return;
      abrirJanela({
        titulo: "Editar flashcard",
        corpoHTML: editFormHTML(st, c),
        aoMontar: (jan, fechar) => {
          jan.querySelector('[data-action="cancelar-edicao"]').addEventListener("click", fechar);
          jan.querySelector('[data-action="salvar-edicao"]').addEventListener("click", () => {
            const frente = jan.querySelector("#ed-fc-frente").value.trim();
            const verso = jan.querySelector("#ed-fc-verso").value.trim();
            const topicoId = jan.querySelector("#ed-fc-top").value;
            if (!frente || !verso) return toast("Preencha frente e verso.", "erro");
            store.editarFlashcard(c.id, { frente, verso, topicoId: topicoId || null });
            toast("Flashcard atualizado.");
            fechar();
            app.refresh();
          });
        },
      });
    },
    "salvar-edicao": () => {
      const frente = root.querySelector("#ed-fc-frente").value.trim();
      const verso = root.querySelector("#ed-fc-verso").value.trim();
      const topicoId = root.querySelector("#ed-fc-top").value;
      if (!frente || !verso) return toast("Preencha frente e verso.", "erro");
      store.editarFlashcard(editandoId, { frente, verso, topicoId: topicoId || null });
      editandoId = null;
      toast("Flashcard atualizado.");
    },
    "cancelar-edicao": () => {
      editandoId = null;
      app.refresh();
    },
    "fc-gerar": () => abrirSeletorEscopo(app, { tipo: "flashcards", titulo: "Gerar flashcards" }),
    // F74 E9 (§10): «Melhorar este cartão» ✦. A IA propõe; o aluno escolhe (com Desfazer).
    "fc-melhorar": (el) => { el.closest("details")?.removeAttribute("open"); abrirMelhorar(app, el.getAttribute("data-id")); },
    "fc-mais-erra": () => {
      focoFila = store.flashcardsMaisErrados(2).map((c) => c.id);
      if (!focoFila.length) return;
      focoIdx = 0; focoPlacar = {}; focoAtivo = true; revelado = false; perguntandoMotivoId = null;
      app.refresh();
    },
    "fc-ver-longo": (el) => { revisarId = el.getAttribute("data-id"); revelado = false; app.refresh(); },
    "comentar-fc": async (el) => {
      if (!store.iaDisponivel()) return avisoIA(app, "Comentar este flashcard com IA");
      const r = await comOcupado(() => store.comentarFlashcardIA(el.getAttribute("data-id")), { botao: el, msg: "Explicando este cartão com a IA…" });
      if (r === null) return;
      toast("Comentário da IA gerado.");
      // No Modo Foco o render global é suspenso (para o overlay não ser recriado a cada
      // gravação); quem repinta o card é esta chamada. Sem ela, a explicação fica salva mas
      // invisível até sair do foco.
      if (focoAtivo) atualizarFocoFlash(root, store);
    },
    // Após "Errei": um toque classifica o motivo no registro (auto) do Caderno e avança.
    "motivo-fc": (el) => {
      store.classificarErroFlashcard(el.getAttribute("data-id"), el.getAttribute("data-motivo"));
      perguntandoMotivoId = null;
      if (focoAtivo) { focoIdx++; if (focoIdx >= focoFila.length) confetti(); atualizarFocoFlash(root, store); return; }
      if (store.flashcardsVencidos().length === 0) { confetti(); toast("Fila concluída! Registrei o erro no Caderno.", "ok"); }
      else toast("Motivo registrado. Próximo cartão.");
    },
    "pular-motivo": () => {
      perguntandoMotivoId = null;
      if (focoAtivo) { focoIdx++; if (focoIdx >= focoFila.length) confetti(); atualizarFocoFlash(root, store); return; }
      if (store.flashcardsVencidos().length === 0) { confetti(); toast("Fila concluída!", "ok"); }
      app.refresh();
    },
    revelar: () => {
      revelado = true;
      // No modo foco, o card faz FLIP 3D: anima trocando a classe sem re-render (o verso já
      // está no DOM). Fora do foco, re-renderiza normalmente.
      if (focoAtivo) {
        const card = root.querySelector(".fq-card");
        if (card) {
          card.classList.add("is-flipped");
          // Onda 3b: a conversa já começada deste cartão aparece embaixo dele (fora do cartão que gira).
          const c = store.get().flashcards.find((x) => x.id === card.dataset.id);
          if (c && !card.parentElement.querySelector(".fq-card-conversa")) {
            const html = conversaHTML(store, { tipo: "flashcard", id: c.id }, { placeholder: "Pergunte sobre este cartão…" });
            if (html) card.insertAdjacentHTML("afterend", `<div class="fq-card-conversa">${html}</div>`);
          }
          return;
        }
      }
      app.refresh();
    },
    // Volta à pergunta (desvira o card) — no foco anima sem re-render.
    "voltar-pergunta": () => {
      revelado = false;
      root.querySelector(".fq-card-conversa")?.remove();
      if (focoAtivo) {
        const card = root.querySelector(".fq-card");
        if (card) { card.classList.remove("is-flipped"); return; }
      }
      app.refresh();
    },
    "entrar-foco": () => {
      // Snapshot da fila FILTRADA atual → vira a sessão navegável (livre ← →).
      const fila = store.flashcardsVencidos().filter((c) => questaoNoFiltro(c, filtroRev.sel) && tipoNoFiltro(c, filtroTipo));
      if (ordemRev === "recentes") fila.sort((a, b) => (b.criadoEm || "").localeCompare(a.criadoEm || ""));
      focoFila = fila.map((c) => c.id);
      focoIdx = 0;
      focoPlacar = {};
      focoAtivo = true;
      revelado = false;
      perguntandoMotivoId = null;
      app.refresh();
    },
    "foco-anterior": () => { if (focoIdx > 0) { focoIdx--; revelado = false; atualizarFocoFlash(root, store); } },
    "foco-proximo": () => { if (focoIdx < focoFila.length) { focoIdx++; revelado = false; atualizarFocoFlash(root, store); } },
    "sair-foco": () => {
      focoAtivo = false;
      revelado = false;
      app.refresh();
    },
    "foco-registrar-tempo": () => {
      const temTempo = crono.snapshot().elapsed >= 60;
      focoAtivo = false;
      revelado = false;
      app.refresh();
      abrirRegistroSessao(store, app, { modo: temTempo ? "crono" : "manual", fasePadrao: "R" });
    },
    ...bindFocoCrono({}), // cronômetro do foco (toggle/prog/reg/livre) — módulo compartilhado
    // Desfaz a última nota. Os quatro botões ficam lado a lado e, no celular, um toque errado
    // empurrava o cartão por 30 dias sem volta.
    "desfazer-nota": () => {
      const c = store.desfazerUltimaRevisao();
      if (!c) return toast("Não há nota para desfazer.", "erro");
      // No foco, volta o passo para o cartão desfeito, senão o desfazer conserta o
      // agendamento mas a tela segue no cartão seguinte, e o aluno não vê o que aconteceu.
      if (focoAtivo) {
        const i = focoFila.findIndex((x) => (x.id || x) === c.id);
        if (i >= 0) focoIdx = i;
        delete focoPlacar[c.id];
      }
      revelado = false;
      revisarId = null;
      perguntandoMotivoId = null;
      toast(`Desfeito. “${(c.frente || "").slice(0, 40)}” voltou ao agendamento anterior.`, "ok");
      if (focoAtivo) atualizarFocoFlash(root, store); else app.refresh();
    },
    nota: (el) => {
      const q = parseInt(el.getAttribute("data-q"), 10);
      const id = el.getAttribute("data-id");
      const tinhaFila = store.flashcardsVencidos().length;
      const aplicar = () => {
        if (focoAtivo) focoPlacar[id] = q; // placar da sessão (✓/✗/%)
        store.revisarFlashcard(id, q); // grava SM-2 + (se Errei) registra no Caderno; commit re-renderiza
        revelado = false;
        revisarId = null;
        // "Errei": o card já entrou no Caderno; pergunta o motivo (1 toque) antes de avançar.
        if (q === 0) {
          perguntandoMotivoId = id;
          const card0 = store.get().flashcards.find((x) => x.id === id);
          if (card0 && !card0.comentarioIA && !fcAutoComent.has(id) && store.iaDisponivel() && comentarioAutomaticoLigado(store)) {
            fcAutoComent.set(id, "comentando");
            store.comentarFlashcardIA(id)
              .then(() => fcAutoComent.set(id, "feito"))
              .catch((e) => fcAutoComent.set(id, { erro: msgErro(e, "Não consegui explicar agora.") }))
              .finally(() => {
                if (perguntandoMotivoId !== id) return; // a pessoa já seguiu: a explicação fica guardada no cartão
                if (focoAtivo) atualizarFocoFlash(root, store); else app.refresh();
              });
          }
          if (focoAtivo) atualizarFocoFlash(root, store); else app.refresh();
          return;
        }
        // No foco, avança pela POSIÇÃO da sessão (permite voltar depois); zerou tudo → confete.
        if (focoAtivo) {
          focoIdx++;
          if (focoIdx >= focoFila.length) confetti();
          atualizarFocoFlash(root, store);
          return;
        }
        if (tinhaFila && store.flashcardsVencidos().length === 0) { confetti(); toast("Fila de revisão concluída! Mandou bem.", "ok"); }
        else toast("Revisado. Próximo cartão.");
      };
      // No foco, anima a SAÍDA do card antes de trocar pelo próximo.
      const stage = focoAtivo ? root.querySelector(".fq-stage") : null;
      if (stage) { stage.classList.add("fq-out"); setTimeout(aplicar, 230); }
      else aplicar();
    },
    pular: (el) => {
      puladosSessao.add(el.getAttribute("data-id"));
      revelado = false;
      revisarId = null;
      app.refresh();
    },
    adiar: (el) => {
      store.adiarFlashcard(el.getAttribute("data-id"), 1);
      revelado = false;
      revisarId = null;
      toast("Cartão adiado para amanhã.");
    },
    dispensar: (el) => {
      store.suspenderFlashcard(el.getAttribute("data-id"));
      revelado = false;
      revisarId = null;
      toast("Cartão dispensado. Reative quando quiser.");
    },
    // Estudar UM card específico da lista "Ver todos": joga no topo (área de revisão) e rola até lá.
    "revisar-este": (el) => {
      revisarId = el.getAttribute("data-id");
      revelado = false;
      app.refresh();
      setTimeout(() => { const ct = document.getElementById("content"); if (ct) ct.scrollTop = 0; }, 70);
    },
    "reativar-susp": () => {
      store.get().flashcards.forEach((f) => {
        if (f.suspenso) store.suspenderFlashcard(f.id);
      });
      toast("Cartões dispensados reativados.");
    },
    // F74 E5: remover sem pergunta, com Desfazer (o cartão volta com o mesmo id e o mesmo agendamento).
    "del-card": (el) => {
      el.closest("details")?.removeAttribute("open");
      revelado = false;
      const d = store.removerFlashcards([el.getAttribute("data-id")]);
      if (d) toast("Flashcard removido.", "ok", { duracao: 8000, acaoLabel: "Desfazer", onAcao: () => { if (store.restaurarFlashcards(d)) toast("Flashcard de volta."); } });
    },
    "fc-mover": async (el) => {
      el.closest("details")?.removeAttribute("open");
      const id = el.getAttribute("data-id");
      const c = store.get().flashcards.find((f) => f.id === id);
      const top = await escolherTopico(store.get(), "Mover para qual tópico?", { atual: c ? c.topicoId : "", incluirVazio: true });
      if (top == null) return;
      store.moverFlashcards([id], top || null);
      toast(top ? "Cartão movido." : "Cartão sem tópico.");
    },
    "fc-suspender": (el) => {
      el.closest("details")?.removeAttribute("open");
      const id = el.getAttribute("data-id");
      const c = store.get().flashcards.find((f) => f.id === id);
      store.suspenderFlashcard(id);
      toast(c && !c.suspenso ? "Cartão suspenso das revisões." : "Cartão reativado.");
    },
    "fc-selmode": () => { selModoFc = !selModoFc; if (!selModoFc) selFc.clear(); app.refresh(); },
    "fc-sel": (el) => { const id = el.getAttribute("data-id"); if (selFc.has(id)) selFc.delete(id); else selFc.add(id); app.refresh(); },
    "fc-sel-todos": () => {
      const q = buscaLista.trim().toLowerCase();
      const vis = store.get().flashcards.filter((c) => !q || (c.frente + " " + c.verso + " " + (vinculoFlashcard(store.get(), c) || "")).toLowerCase().includes(q)).map((c) => c.id);
      if (vis.every((id) => selFc.has(id))) vis.forEach((id) => selFc.delete(id)); else vis.forEach((id) => selFc.add(id));
      app.refresh();
    },
    "fc-sel-mover": async () => {
      const ids = [...selFc]; if (!ids.length) return;
      const top = await escolherTopico(store.get(), `Mover ${plural(ids.length, "cartão", "cartões")} para qual tópico?`, { incluirVazio: true });
      if (top == null) return;
      store.moverFlashcards(ids, top || null); selFc.clear();
      toast(`${plural(ids.length, "cartão movido", "cartões movidos")}.`);
    },
    "fc-sel-suspender": () => {
      const ids = [...selFc]; if (!ids.length) return;
      const n = store.suspenderFlashcards(ids, true); selFc.clear();
      toast(n ? `${plural(n, "cartão suspenso", "cartões suspensos")} das revisões.` : "Já estavam suspensos.");
    },
    "fc-sel-remover": async () => {
      const ids = [...selFc]; if (!ids.length) return;
      if (!(await confirmar(`Remover ${plural(ids.length, "flashcard", "flashcards")}? Dá para desfazer logo em seguida.`, { ok: "Remover" }))) return;
      const d = store.removerFlashcards(ids); selFc.clear();
      if (d) toast(`${plural(d.cards.length, "flashcard removido", "flashcards removidos")}.`, "ok", { duracao: 10000, acaoLabel: "Desfazer", onAcao: () => { if (store.restaurarFlashcards(d)) toast("Flashcards de volta."); } });
    },
    "toggle-export": () => {
      mostrarExport = !mostrarExport;
      app.refresh();
    },
    "baixar-anki": () => {
      const escopo = root.querySelector("#export-escopo").value;
      const soVenc = root.querySelector("#export-venc").checked;
      const cards = soVenc ? store.flashcardsVencidos(escopo) : filtrarPorEscopo(st, escopo);
      exportarAnki(st, cards);
    },
  });

  // Atalhos de teclado na revisão (como Anki/MEI): Espaço/Enter revela; 1–4 dá a nota.
  // Ignora digitação em campos e quando há modal aberto. O listener é recriado a cada
  // render (o main.js chama o cleanup retornado antes de re-renderizar), então lê sempre
  // o estado atual de `revelado`.
  function onKey(e) {
    // No foco, o shell trata Esc/setas/campo do cronômetro; segue só se sobrar um atalho de card.
    if (focoAtivo) {
      const r = focoChromeKey(e, { root, bloquearNav: !!perguntandoMotivoId });
      if (r) return; // "stop" (consumiu) ou "input" (digitando/modal)
    } else {
      const a = e.target;
      if (a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.tagName === "SELECT" || a.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector(".mm-overlay, .modal-overlay")) return;
    }
    // D5: Enter/Espaço num botão focado do cartão (Comentar, chips, links) é do próprio botão.
    // A face escondida do cartão que gira não conta (o botão dela continua focado depois de girar).
    if (teclaDoControle(e, focoAtivo ? root.querySelector(".fq-palco") : root) && !e.target.closest?.(revelado ? ".fq-front" : ".fq-back")) return;
    // Passo do motivo (após "Errei"): 1–4 classifica; Espaço/Enter pula.
    if (perguntandoMotivoId) {
      const chips = root.querySelectorAll('.fc-motivo-chips [data-action="motivo-fc"]');
      const mi = { "1": 0, "2": 1, "3": 2, "4": 3 }[e.key];
      if (mi !== undefined && chips[mi]) { e.preventDefault(); chips[mi].click(); }
      else if (e.key === " " || e.key === "Enter") { e.preventDefault(); root.querySelector('[data-action="pular-motivo"]')?.click(); }
      return;
    }
    // Escopo do card: no foco é o quiz (.fq-card/.fq-notas); fora, o inline.
    const notasSel = focoAtivo ? ".fq-notas" : ".fc-notas";
    const cardSel = focoAtivo ? ".fq-card" : ".flashcard";
    if (!root.querySelector(cardSel)) return;
    if (!revelado) {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); root.querySelector('[data-action="revelar"]')?.click(); }
      return;
    }
    const idx = { "1": 0, "2": 1, "3": 2, "4": 3 }[e.key];
    if (idx !== undefined) { e.preventDefault(); root.querySelectorAll(`${notasSel} [data-action="nota"]`)[idx]?.click(); }
    else if (e.key === "z" || e.key === "Z") { e.preventDefault(); root.querySelector('[data-action="desfazer-nota"]')?.click(); } // Z = desfaz a última nota
    else if (e.key === "c" || e.key === "C") { e.preventDefault(); root.querySelector('[data-action="comentar-fc"]:not([disabled])')?.click(); } // C = comentar com IA
    else if (e.key === " " || e.key === "Enter") { e.preventDefault(); root.querySelector('[data-action="voltar-pergunta"]')?.click(); } // Espaço alterna: volta à pergunta
  }
  document.addEventListener("keydown", onKey);
  // F74 E5: busca da lista; redesenha e devolve o foco e o cursor ao campo.
  const busca = root.querySelector("[data-fc-busca]");
  if (busca) {
    let tmB = null;
    busca.addEventListener("input", () => {
      clearTimeout(tmB);
      tmB = setTimeout(() => {
        buscaLista = busca.value; const pos = busca.selectionStart;
        app.refresh();
        const nb = document.querySelector("[data-fc-busca]");
        if (nb) { nb.focus(); try { nb.setSelectionRange(pos, pos); } catch (_) {} }
      }, 180);
    });
  }
  // Cronômetro no foco: mantém o tempo do chip vivo (por segundo) sem re-renderizar a tela.
  const offTick = focoAtivo ? ligarTickCrono(root) : null;
  return () => { document.removeEventListener("keydown", onKey); if (offTick) offTick(); };
}

// «Criar flashcards» (02/12/2026, auditorias): uma forma por vez, em abas — Um cartão (salva
// em 1 clique), Vários/Anki (colar ou arquivo, com revisão) e Das minhas questões (sem IA).
// Gerar com IA tem botão próprio na barra (Estúdio de geração), não se repete aqui.
function nomeTopicoSel(st, id) {
  const t = id && st.topicos.find((x) => x.id === id);
  return t ? nomeTopico(st, t) : "";
}
function criarPanelHTML(st, estado) {
  const aba = estado.aba;
  const b = (v, rot) => `<button type="button" data-fc-aba="${v}" class="${aba === v ? "on" : ""}" aria-pressed="${aba === v}">${rot}</button>`;
  const topo = `<div class="seg mb-abas" role="group" aria-label="Como criar">${b("um", "Um cartão")}${b("varios", "Vários / Anki")}${st.questoes.length ? b("questoes", "Das minhas questões") : ""}</div>`;
  const nomeT = nomeTopicoSel(st, estado.topico);
  // O <select> escondido é o que o classificador (classificacao-ui.js) preenche pelo texto.
  const topicoLinha = `<div class="cfg-resumo fc-top-linha"><select id="fc-add-top" hidden aria-hidden="true" tabindex="-1"><option value="">Sem tópico</option>${nomeT ? `<option value="${esc(estado.topico)}" selected>${esc(nomeT)}</option>` : ""}</select>${icone("tag")} <b>${nomeT ? esc(nomeT) : "Sem tópico"}</b> · <button type="button" class="lnk" data-action="fc-topico">${nomeT ? "trocar" : "vincular a um tópico"}</button></div>`;
  if (aba === "um") {
    return `${topo}
      <label class="mb-campo">Frente (pergunta)<textarea id="fc-um-frente" rows="2" placeholder="Ex.: Prazo da apelação no CPC?">${esc(estado.umFrente || "")}</textarea></label>
      <label class="mb-campo">Verso (resposta)<textarea id="fc-um-verso" rows="3" placeholder="Ex.: 15 dias úteis (art. 1.003, § 5º)">${esc(estado.umVerso || "")}</textarea></label>
      ${topicoLinha}
      <div class="form-acoes">
        <button class="btn btn-ghost" data-action="fc-um-outro">Salvar e criar outro</button>
        <button class="btn btn-primary" data-action="fc-um-salvar">Salvar</button>
      </div>`;
  }
  if (aba === "questoes") {
    const tq = nomeTopicoSel(st, estado.topicoQ);
    return `${topo}
      <p class="muted small u-m-0 u-mb-8">Transforma questões que você já tem em cartões: sem IA.</p>
      <div class="cfg-resumo">${icone("tag")} <b>${tq ? esc(tq) : "Todas as questões"}</b> · <button type="button" class="lnk" data-action="fc-topico-q">${tq ? "trocar" : "só de um tópico"}</button>${tq ? ` · <button type="button" class="lnk" data-action="fc-topico-q-todas">todas</button>` : ""}</div>
      <div class="mb-opcoes modal-lista">
        <button type="button" class="btn btn-ghost escolha-item" data-action="gerar-questoes">${icone("layers")}<span class="escolha-item-txt">Pergunta e resposta<span class="escolha-item-desc">Frente = o enunciado; verso = a alternativa correta.</span></span></button>
        <button type="button" class="btn btn-ghost escolha-item" data-action="gerar-afirmacoes">${icone("check-check")}<span class="escolha-item-txt">Afirmações Certo/Errado<span class="escolha-item-desc">A correta vira CERTO; um distrator vira ERRADO.</span></span></button>
      </div>`;
  }
  return `${topo}
    <label class="drop-zona" data-tip="${dicaArquivo("Arquivo .txt/.csv (formato Anki).")}">${icone("paperclip")}<span><b>Arquivo do Anki ou .txt</b>: clique ou arraste</span>
      <input id="fc-add-file" type="file" accept=".txt,.csv,.tsv,text/plain" hidden /></label>
    <label class="mb-campo u-mt-12">Ou cole: um cartão por linha, frente e verso separados por Tab, ; ou |
      <textarea id="fc-add-texto" rows="5" placeholder="${esc("Capital do Brasil ; Brasília\nPrazo da apelação | 15 dias úteis (art. 1.003, CPC)")}">${esc(estado.texto || "")}</textarea></label>
    ${topicoLinha}
    <div class="form-acoes">
      <button class="btn btn-ghost" data-action="cancelar-criar">Cancelar</button>
      <button class="btn btn-primary" data-action="adicionar-fc">Revisar</button>
    </div>`;
}

function editFormHTML(st, c) {
  if (!c) return "";
  const ops = st.topicos
    .map((t) => `<option value="${t.id}" ${t.id === c.topicoId ? "selected" : ""}>${esc(nomeTopico(st, t))}</option>`)
    .join("");
  return `<div class="card form-flashcard">
    <h3>${icone("square-pen")} Editar flashcard ${seloBadge(c.selo, c.fonte)}</h3>
    <label>Tópico <select id="ed-fc-top"><option value="">Sem tópico</option>${ops}</select></label>
    <label>Frente (pergunta) <textarea id="ed-fc-frente" rows="2">${esc(c.frente)}</textarea></label>
    <label>Verso (resposta) <textarea id="ed-fc-verso" rows="3">${esc(c.verso)}</textarea></label>
    <div class="form-acoes">
      <button class="btn btn-ghost" data-action="cancelar-edicao">Cancelar</button>
      <button class="btn btn-primary" data-action="salvar-edicao">Salvar alterações</button>
    </div>
  </div>`;
}

// Importa flashcards de texto: uma linha por card, separando frente/verso por
// tabulação, ponto e vírgula, barra vertical ou a primeira vírgula (compatível com Anki).
// Parser (offline): cada linha vira {frente, verso}. Separadores Tab, ;, | ou a 1ª vírgula.
function parseFlashcards(texto) {
  return String(texto || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      let partes;
      if (l.includes("\t")) partes = l.split("\t");
      else if (l.includes(";")) partes = l.split(";");
      else if (l.includes("|")) partes = l.split("|");
      else partes = l.split(/,(.+)/);
      return { frente: (partes[0] || "").trim(), verso: (partes.slice(1).join(" ") || "").trim() };
    })
    .filter((c) => c.frente);
}

// REVISÃO dos flashcards antes de adicionar (v0.21 — kit src/revisao-lote.js). A frente é o
// texto; o VERSO continua oculto (não estraga o recall) atrás de «Ver verso». Incluir/fora, uma
// a uma, ✎ só no cartão aberto. Verso vazio pede atenção e abre direto para escrever.
function adFlashcards(st, estado) {
  const tituloTop = () => { const t = estado.topico && st.topicos.find((x) => x.id === estado.topico); return t ? t.nome : "Sem tópico"; };
  return {
    singular: "flashcard",
    plural: "flashcards",
    masc: true,
    alertaNaLinha: (c) => !!(c.frente || "").trim() && !(c.verso || "").trim(), // «Escrever o verso» já está na linha
    titulo: (c) => c.frente,
    verbo: "Adicionar",
    atencao: (c) => (!(c.frente || "").trim() ? "Frente vazia" : !(c.verso || "").trim() ? "Verso vazio" : ""),
    linha: (c, i, { modo, espiado }) => {
      const frente = (c.frente || "").trim();
      const verso = (c.verso || "").trim();
      const corpoVerso = !verso
        ? `<div class="pv-fix"><p class="pv-fix-tit">${icone("triangle-alert")} Verso vazio: sem ele o cartão não entra.</p><button type="button" class="btn btn-soft btn-sm" data-action="pv-editar" data-i="${i}">${icone("pencil-line")} Escrever o verso</button></div>`
        : `${espiado ? `<div class="pv-verso">${esc(verso)}</div>` : ""}<button type="button" class="pv-espiar" data-action="pv-espiar" data-i="${i}" aria-expanded="${espiado}">${icone(espiado ? "eye-off" : "eye")} ${espiado ? "Ocultar verso" : "Ver verso"}</button>`;
      return `${pvTexto(frente ? esc(frente) : `<span class="pv-muted">(frente vazia)</span>`, i, modo)}${corpoVerso}`;
    },
    editor: (c) => `<label class="pv-campo"><span>Frente</span><textarea class="pv-inp" data-k="frente" rows="2">${esc(c.frente || "")}</textarea></label>
      <label class="pv-campo"><span>Verso</span><textarea class="pv-inp" data-k="verso" rows="3">${esc(c.verso || "")}</textarea></label>`,
    lerEditor: (el, c) => {
      c.frente = el.querySelector('[data-k="frente"]')?.value ?? c.frente;
      c.verso = el.querySelector('[data-k="verso"]')?.value ?? c.verso;
    },
    ferramentas: () => st.topicos.length ? `<button type="button" class="lnk pv-lnk" data-action="fc-topico" data-tip="Tópico de todos os cartões">${icone("tag")} ${esc(tituloTop())}</button>` : "",
  };
}

// Janela modal "Criar flashcards" — fluxo stateful (editar → preview → adicionar)
// com render-loop próprio (abrirJanelaFluxo). Substitui o painel inline antigo.
export function abrirCriarFlashcards(app, textoInicial = "") {
  const { store } = app;
  const estado = { aba: textoInicial ? "varios" : "um", preview: null, pv: null, texto: textoInicial || "", topico: "", topicoQ: "", umFrente: "", umVerso: "" };
  // Guarda o que já foi digitado antes de redesenhar (trocar de aba, escolher tópico).
  const guardar = (corpo) => {
    const v = (sel) => corpo.querySelector(sel);
    if (v("#fc-um-frente")) estado.umFrente = v("#fc-um-frente").value;
    if (v("#fc-um-verso")) estado.umVerso = v("#fc-um-verso").value;
    if (v("#fc-add-texto")) estado.texto = v("#fc-add-texto").value;
    if (v("#fc-add-top")) estado.topico = v("#fc-add-top").value;
  };
  const salvarUm = (corpo, fechar, rerender, fecharDepois) => {
    guardar(corpo);
    const frente = (estado.umFrente || "").trim(), verso = (estado.umVerso || "").trim();
    if (!frente || !verso) return toast("Preencha a frente e o verso.", "erro");
    store.addFlashcard({ frente, verso, topicoId: estado.topico || null, selo: "manual" });
    toast("Flashcard criado.");
    estado.umFrente = ""; estado.umVerso = "";
    if (fecharDepois) { fechar(); app.refresh(); }
    else { rerender(); corpo.querySelector("#fc-um-frente")?.focus(); }
  };

  abrirJanelaFluxo({
    titulo: "Criar flashcards",
    tamanho: "md",
    semTelaCheia: true,
    render: (corpo, { rerender }) => {
      const st = store.get();
      corpo.closest(".mm-modal")?.classList.toggle("mm-modal--pv", !!estado.preview);
      if (estado.preview) {
        if (!estado.pv) estado.pv = novoPv();
        corpo.innerHTML = pvHTML(estado.preview, estado.pv, adFlashcards(st, estado), { voltar: "voltar-fc", descartar: "descartar-fc", aceitar: "aceitar-fc" });
        return;
      }
      corpo.innerHTML = criarPanelHTML(st, estado);
      corpo.querySelectorAll("[data-fc-aba]").forEach((b) => b.addEventListener("click", () => { guardar(corpo); estado.aba = b.dataset.fcAba; rerender(); }));
      const addFile = corpo.querySelector("#fc-add-file");
      if (addFile) {
        ligarDropZone(addFile);
        addFile.addEventListener("change", async (e) => {
          const f = e.target.files[0];
          if (!f) return;
          try {
            const texto = await f.text();
            corpo.querySelector("#fc-add-texto").value = texto;
            toast(texto.trim() ? "Texto carregado. Revise e adicione." : "Arquivo vazio.", texto.trim() ? "ok" : "erro");
          } catch (err) {
            toast("Falha ao ler: " + err.message, "erro");
          }
        });
      }
    },
    handlers: ({ rerender, fechar, corpo }) => ({
      ...pvAcoes({ get: () => (estado.preview && estado.pv ? { itens: estado.preview, pv: estado.pv, ad: adFlashcards(store.get(), estado) } : null), rerender, corpo }),
      "cancelar-criar": () => fechar(),
      "fc-um-salvar": () => salvarUm(corpo, fechar, rerender, true),
      "fc-um-outro": () => salvarUm(corpo, fechar, rerender, false),
      "fc-topico": async () => {
        guardar(corpo);
        const id = await escolherTopico(store.get(), "Vincular a qual tópico?", { atual: estado.topico });
        if (id === null || id === undefined) return;
        estado.topico = id; rerender();
      },
      "fc-topico-q": async () => {
        const id = await escolherTopico(store.get(), "Questões de qual tópico?", { atual: estado.topicoQ, semTopico: false });
        if (!id) return;
        estado.topicoQ = id; rerender();
      },
      "fc-topico-q-todas": () => { estado.topicoQ = ""; rerender(); },
      "adicionar-fc": () => {
        guardar(corpo);
        const texto = estado.texto || "";
        if (!texto.trim()) return toast("Digite ou cole ao menos um cartão.", "erro");
        const itens = parseFlashcards(texto);
        if (!itens.length) return toast("Nada reconhecido. Use 'frente ; verso' por linha.", "erro");
        estado.preview = itens;
        estado.pv = null; // revisão nova: tudo incluído, em lista
        rerender();
      },
      "voltar-fc": () => { estado.preview = null; estado.pv = null; rerender(); },
      "descartar-fc": () => fechar(),
      "aceitar-fc": () => {
        pvSalvarEdicao(corpo, estado.preview, estado.pv, adFlashcards(store.get(), estado));
        estado.pv.editando = -1;
        const incluidos = pvIncluidos(estado.preview, estado.pv);
        const incompletos = incluidos.filter((c) => !(c.frente || "").trim() || !(c.verso || "").trim()).length;
        if (incompletos) {
          estado.pv.filtro = "atencao"; // leva direto aos que faltam
          rerender();
          return toast(`${plural(incompletos, "cartão incluído está incompleto", "cartões incluídos estão incompletos")}. Escreva frente e verso, ou deixe de fora.`, "erro");
        }
        const itens = incluidos;
        if (!itens.length) return toast("Marque ao menos um cartão.", "erro");
        itens.forEach((c) => store.addFlashcard({ frente: c.frente, verso: c.verso, topicoId: estado.topico || null, selo: "manual" }));
        toast(`${plural(itens.length, "flashcard adicionado", "flashcards adicionados")}.`);
        fechar();
        app.refresh();
      },
      "gerar-questoes": () => {
        const filtro = estado.topicoQ || "todos";
        const cards = store.gerarFlashcardsDeQuestoes(filtro);
        toast(cards.length ? `${plural(cards.length, "flashcard", "flashcards")} com gabarito comentado.` : "Nenhuma questão para gerar.", cards.length ? "ok" : "erro");
        if (cards.length) { fechar(); app.refresh(); }
      },
      "gerar-afirmacoes": () => {
        const filtro = estado.topicoQ || "todos";
        const cards = store.gerarAfirmacoesDeQuestoes(filtro);
        toast(cards.length ? `${plural(cards.length, "afirmação Certo/Errado gerada", "afirmações Certo/Errado geradas")} (revise).` : "Nenhuma questão para gerar.", cards.length ? "ok" : "erro");
        if (cards.length) { fechar(); app.refresh(); }
      },
    }),
  });
}

// Filtro por tipo de card: qa (pergunta/resposta) | afirmacao (Certo/Errado).
function tipoNoFiltro(c, tipo) {
  if (tipo === "todos") return true;
  if (tipo === "afirmacao") return c.tipo === "afirmacao";
  return c.tipo !== "afirmacao";
}

function vinculoFlashcard(st, c) {
  const t = c.topicoId ? st.topicos.find((x) => x.id === c.topicoId) : null;
  if (t) return nomeTopico(st, t);
  if (c.disciplinaId) {
    const d = st.disciplinas.find((x) => x.id === c.disciplinaId);
    if (d) return d.nome;
  }
  return null;
}

// ===================== MODO FOCO — quiz imersivo em tela cheia =====================
// Overlay full-viewport (fundo aurora + card em vidro com flip 3D). Reusa os mesmos
// handlers (revelar/nota/motivo-fc…) e a fila FILTRADA atual. Teclado: Espaço vira, 1–4 nota.
function focoQuizHTML(st, { card, cardMotivo, idx, total, placar }, anim = "in") {
  const notas = Object.values(placar || {});
  const erros = notas.filter((q) => q === 0).length;      // "Errei"
  const acertos = notas.filter((q) => q >= 3).length;      // Difícil/Bom/Fácil
  const feitos = acertos + erros;
  const fim = idx >= total; // passou de todos → conclusão
  // O desfazer entra no CENTRO, e não dentro do cartão: precisa sobreviver à virada para o
  // cartão seguinte e à tela de conclusão, que é justamente onde o toque errado aparece
  // ("marquei o último como Fácil sem querer e a fila acabou").
  const centro = (cardMotivo ? quizMotivoHTML(st, cardMotivo) : card ? quizCardHTML(st, card) : quizConclusaoHTML(feitos, acertos)) + desfazerHTML();
  const rodape = cardMotivo
    ? `<kbd>Esc</kbd> sair · <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd><kbd>4</kbd> motivo · <kbd>Espaço</kbd> pular`
    : `<kbd>Esc</kbd> sair · <kbd>←</kbd><kbd>→</kbd> navegar · <kbd>Espaço</kbd> virar · <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd><kbd>4</kbd> nota · <kbd>Z</kbd> desfazer`;
  return focoShellHTML({
    idx, total, fim, anim,
    mostrarNav: !cardMotivo, // no passo de motivo, esconde as setas
    placar: { acertos, erros },
    centro, rodape,
  });
}

// Atualiza o overlay do foco NO LUGAR (navegação ← →), trocando só o CONTEÚDO de .fc-foco. Se
// trocássemos o outerHTML (ou déssemos app.refresh), o .fc-foco re-dispararia sua animação de
// entrada (fq-fade) e o overlay "piscaria" (parece fechar e reabrir). O keydown (document) e o
// tick do cronômetro sobrevivem — buscam elementos frescos a cada evento/segundo.
function atualizarFocoFlash(root, store) {
  const st = store.get();
  podeDesfazer = store.podeDesfazerRevisao();
  const card = st.flashcards.find((c) => c.id === focoFila[focoIdx] && !c.suspenso);
  const cardMotivo = perguntandoMotivoId ? st.flashcards.find((c) => c.id === perguntandoMotivoId) : null;
  // "fade": só opacidade no miolo (16ms). Sem isto, cada troca em-lugar reexecutava a
  // animação de ENTRADA plena (fq-stage-in, 340ms com deslocamento) — o card "subia" de novo
  // a cada nota, que é o efeito de "recarregou a tela" percebido no celular.
  const novoHTML = focoQuizHTML(st, { card, cardMotivo, idx: focoIdx, total: focoFila.length, placar: focoPlacar }, "fade");
  const foco = root.querySelector(".fc-foco");
  if (!foco) return;
  const tmp = document.createElement("div");
  tmp.innerHTML = novoHTML;
  const novoFoco = tmp.querySelector(".fc-foco");
  if (novoFoco) foco.replaceChildren(...Array.from(novoFoco.childNodes));
  else foco.outerHTML = novoHTML;
}

// "Sua memória" (Onda 7): retenção estimada pelo FSRS, o que está esquecendo e o acerto por
// tipo de cartão. Só aparece depois de haver cartões revisados no FSRS.
const NOME_TIPO_CARTAO = { cloze: "lacunas", ocultacao: "continuar de memória", pergunta: "pergunta direta", afirmacao: "certo ou errado", comum: "cartões comuns" };
function memoriaRecordacaoHTML(store) {
  const m = store.metricasRecordacao();
  if (!m.cartoes) return "";
  const pct = (x) => Math.round(x * 100) + "%";
  const tipos = Object.entries(m.porTipo).filter(([, o]) => o.n >= 1).map(([t, o]) => `<span class="mem-tipo">${esc(NOME_TIPO_CARTAO[t] || t)}: <b>${pct(o.lembrou / o.n)}</b> <span class="muted">(${o.n})</span></span>`).join("");
  return `<section class="card fc-memoria">
    <div class="plano-h"><h3>${icone("brain")} Sua memória</h3><span class="muted small">estimativa do FSRS em ${m.cartoes} ${m.cartoes === 1 ? "cartão revisado" : "cartões revisados"}</span></div>
    <p class="u-m-0">Se fosse revisar tudo agora, você lembraria de cerca de <b>${pct(m.retencaoMedia)}</b>.</p>
    ${m.esquecendo.length ? `<p class="small u-mb-0"><b>O que você está esquecendo:</b></p><ul class="small fc-esquecendo">${m.esquecendo.map((e) => `<li>${esc(String(e.frente).slice(0, 110))} <span class="muted">· ${pct(e.retencao)}</span></li>`).join("")}</ul>` : `<p class="small muted u-mb-0">Nada abaixo de 85% agora.</p>`}
    ${tipos ? `<p class="small u-mb-0">Acerto por tipo: ${tipos}</p>` : ""}
  </section>`;
}

function quizCardHTML(st, c) {
  const vinc = vinculoFlashcard(st, c);
  const notas = NOTAS.map((n, i) => {
    const dias = store.previaDiasFlashcard(c, n.q);
    const int = dias < 1 ? "hoje" : `${dias}d`;
    return `<button class="fq-nota ${n.cls}" data-action="nota" data-q="${n.q}" data-id="${c.id}" data-tip="Atalho ${i + 1}"><span class="fq-nota-l">${n.label}</span><span class="fq-nota-i">${int}</span></button>`;
  }).join("");
  return `
    <div class="fq-card ${revelado ? "is-flipped" : ""} ${c.comentarioIA ? "fq-card--ia" : ""}" data-id="${c.id}">
      <div class="fq-face fq-front">
        <div class="fq-tags">${vinc ? `<span class="fq-tag">${esc(vinc)}</span>` : ""}${c.tipo === "afirmacao" ? `<span class="fq-tag fq-tag-ce">Certo ou errado?</span>` : ""}</div>
        <div class="fq-q">${esc(c.frente)}</div>
        <button class="fq-mostrar" data-action="revelar">${icone("eye")} Mostrar resposta</button>
      </div>
      <div class="fq-face fq-back">
        <div class="fq-back-topo">
          <span class="fq-back-rot">${icone("corner-down-right")} Resposta</span>
          <button class="btn btn-ia btn-sm" data-action="comentar-fc" data-id="${c.id}" data-tip="A IA explica este cartão para tirar a sua dúvida. Atalho: C">${icone("sparkles")} Comentar com IA</button>
          <button type="button" class="btn btn-ghost btn-sm" data-action="pr-abrir-conversa" data-tipo="flashcard" data-id="${c.id}" data-tip="Converse com a IA sobre este cartão: tire dúvidas, peça exemplos, pergunte “e se…”.">${icone("message-square")} Perguntar à IA${(() => { const n = (store.conversaDe("flashcard", c.id)?.mensagens || []).length; return n ? ` <span class="pr-badge">${n}</span>` : ""; })()}</button>
        </div>
        <div class="fq-back-corpo">
          <div class="fq-back-pergunta">${esc(c.frente)}</div>
          ${c.tipo === "afirmacao" ? `<div class="fq-gab ${c.gabaritoCerto ? "certo" : "errado"}">${c.gabaritoCerto ? `${icone("check")} Certo` : `${icone("x")} Errado`}</div>` : ""}
          <div class="fq-a">${esc(c.verso)}</div>
          ${explicacaoIAHTML(c.comentarioIA)}
        </div>
        <div class="fq-notas">${notas}</div>
      </div>
    </div>
    ${revelado ? `<div class="fq-card-conversa">${conversaHTML(store, { tipo: "flashcard", id: c.id }, { placeholder: "Pergunte sobre este cartão…" })}</div>` : ""}`;
}

// O desfazer mora FORA do cartão, de propósito. Dentro da face de trás ele só existia enquanto
// a resposta estava revelada, ou seja, sumia no instante em que passava a ser útil: dar a nota
// vira o cartão seguinte e esconde tudo o que estava na face de trás do anterior.
function desfazerHTML() {
  if (!podeDesfazer) return "";
  return `<button class="fc-desfazer lnk" data-action="desfazer-nota" data-tip="Devolve o cartão anterior ao agendamento que ele tinha.">${icone("rotate-ccw")} desfazer a última nota (Z)</button>`;
}

function quizMotivoHTML(st, c) {
  return `
    <div class="fq-panel fq-panel-motivo">
      <div class="fq-motivo-selo">${icone("flag")} Anotado no Caderno de Erros</div>
      <div class="fq-q fq-q-sm">${esc(c.frente)}</div>
      ${explicacaoNoMotivoHTML(c)}
      <div class="fq-motivo-q">Por que você errou?</div>
      <div class="fc-motivo-chips fq-motivo-chips">
        ${MOTIVOS_ERRO.map((m, i) => `<button class="fc-motivo-chip" data-action="motivo-fc" data-id="${c.id}" data-motivo="${esc(m)}" data-tip="Atalho ${i + 1}">${esc(m)}</button>`).join("")}
      </div>
      <button class="lnk fq-motivo-pular" data-action="pular-motivo" data-tip="Pular sem escolher um motivo (Espaço)">Pular sem classificar</button>
    </div>`;
}

function quizConclusaoHTML(feitos, acertos = 0) {
  const pct = feitos ? Math.round((acertos / feitos) * 100) : 0;
  return `
    <div class="fq-panel fq-conclusao">
      <div class="fq-check">${icone("check")}</div>
      <h2>Sessão concluída</h2>
      <p class="muted">Você revisou <b>${feitos}</b> ${feitos === 1 ? "cartão" : "cartões"} neste foco.</p>
      ${feitos ? `<div class="fq-conc-placar">
        <div class="fq-conc-item ok"><strong>${acertos}</strong><span>acertos</span></div>
        <div class="fq-conc-item err"><strong>${feitos - acertos}</strong><span>erros</span></div>
        <div class="fq-conc-item pct"><strong>${pct}%</strong><span>precisão</span></div>
      </div>` : ""}
      <div class="fq-conclusao-acoes">
        ${feitos ? `<button class="btn btn-soft btn-lg" data-action="foco-registrar-tempo" data-tip="Lança o TEMPO desta revisão de flashcards no seu histórico de sessões.">${icone("clock-3")} Registrar tempo</button>` : ""}
        <button class="btn btn-primary btn-lg" data-action="sair-foco">${icone("check")} Concluir</button>
      </div>
    </div>`;
}

// Passo pós-"Errei": registro já feito no Caderno; um toque classifica o motivo (ou pula).
function motivoPanelHTML(st, c) {
  const vinc = vinculoFlashcard(st, c);
  return `
    <div class="card fc-motivo">
      <div class="fc-motivo-head">${icone("flag")} Anotado no Caderno de Erros${vinc ? ` · <b>${esc(vinc)}</b>` : ""}</div>
      <div class="fc-motivo-frente">${esc(c.frente)}</div>
      ${explicacaoNoMotivoHTML(c)}
      <div class="fc-motivo-q">Por que você errou?</div>
      <div class="fc-motivo-chips">
        ${MOTIVOS_ERRO.map((m, i) => `<button class="fc-motivo-chip" data-action="motivo-fc" data-id="${c.id}" data-motivo="${esc(m)}" data-tip="Atalho ${i + 1}"><span class="fc-motivo-num">${i + 1}</span> ${esc(m)}</button>`).join("")}
      </div>
      <button class="lnk fc-motivo-pular" data-action="pular-motivo" data-tip="Espaço">agora não · pular</button>
    </div>`;
}

// F74 E5: a letra do cartão acompanha o tamanho do texto (curto, médio, longo); o longo alinha à esquerda.
function tamTexto(t) { const n = String(t || "").length; return n <= 90 ? "curto" : n <= 260 ? "medio" : "longo"; }
function cardRevisaoHTML(st, c) {
  const vinc = vinculoFlashcard(st, c);
  return `
    <div class="card flashcard">
      <div class="fc-meta">
        ${vinc ? `<span class="tag-topico">${esc(vinc)}</span>` : ""}
        ${seloBadge(c.selo, c.fonte)}
        <span class="spacer"></span>
        <details class="doc-mais fc-mais">
          <summary class="lnk" aria-label="Mais ações do cartão" data-tip-pos="cima-dir" data-tip="Editar ou remover este cartão">${icone("ellipsis")}</summary>
          <div class="doc-mais-pop" role="menu">
            <button class="menu-item" data-action="editar" data-id="${c.id}">${icone("square-pen")} Editar</button>
            <button class="menu-item" data-action="fc-melhorar" data-id="${c.id}">${icone("wand-sparkles")} Melhorar este cartão <span class="menu-ia" aria-hidden="true">✦</span></button>
            <button class="menu-item lnk-danger" data-action="del-card" data-id="${c.id}">${icone("trash-2")} Remover</button>
          </div>
        </details>
      </div>
      ${c.tipo === "afirmacao" ? '<div class="fc-tipo-tag">Afirmação · Certo ou Errado?</div>' : ""}
      <div class="fc-frente fc-tam-${tamTexto(c.frente)}">${esc(c.frente)}</div>
      ${
        revelado
          ? `${c.tipo === "afirmacao" ? `<div class="fc-gabarito ${c.gabaritoCerto ? "certo" : "errado"}">${c.gabaritoCerto ? `${icone("check")} CERTO` : `${icone("x")} ERRADO`}</div>` : ""}
             <div class="fc-verso fc-tam-${tamTexto(c.verso)}">${esc(c.verso)}</div>
             ${explicacaoIAHTML(c.comentarioIA)}
             <div class="fc-notas">
               ${NOTAS.map((n, i) => {
                 const dias = store.previaDiasFlashcard(c, n.q);
                 const intCurto = dias < 1 ? "hoje" : `${dias}d`;
                 const quando = dias < 1 ? "volta ainda hoje" : dias === 1 ? "volta amanhã" : `volta em ~${dias} dias`;
                 return `<button class="btn btn-nota ${n.cls}" data-action="nota" data-q="${n.q}" data-id="${c.id}" data-tip="Atalho ${i + 1} · ${esc(n.label)}: ${quando}."><span class="nota-lbl">${n.label}</span><span class="nota-int">${intCurto}</span></button>`;
               }).join("")}
             </div>
             <div class="fc-atalhos muted small">${icone("keyboard")} <b>1 a 4</b> nota · <b>Espaço</b> vira · <b>Z</b> desfaz</div>
             <div class="fc-extra">
               <button class="btn btn-ia btn-sm" data-action="comentar-fc" data-id="${c.id}" data-tip="A IA explica este cartão para tirar a sua dúvida.">${icone("sparkles")} Comentar com IA</button>
               <button type="button" class="btn btn-ghost btn-sm" data-action="pr-abrir-conversa" data-tipo="flashcard" data-id="${c.id}" data-tip="Converse com a IA sobre este cartão: tire dúvidas, peça exemplos, pergunte “e se…”.">${icone("message-square")} Perguntar à IA${(() => { const n = (store.conversaDe("flashcard", c.id)?.mensagens || []).length; return n ? ` <span class="pr-badge">${n}</span>` : ""; })()}</button>
               ${c.fonte && (c.fonte.tipo === "lei" || c.fonte.tipo === "juris") ? `<button class="btn btn-ghost btn-sm" data-action="fc-abrir-artigo" data-ref="${esc(c.fonte.titulo || "")}" data-tipo="${c.fonte.tipo}" data-tip="Abrir o artigo de origem na ${c.fonte.tipo === "juris" ? "Jurisprudência" : "Lei Seca"}.">${icone("book-open")} Abrir artigo</button>` : ""}
             </div>
             ${conversaHTML(store, { tipo: "flashcard", id: c.id }, { placeholder: "Pergunte sobre este cartão…" })}`
          : `<button class="btn btn-primary btn-lg" data-action="revelar">Mostrar resposta</button>
             <div class="fc-atalhos muted small">${icone("keyboard")} <b>Espaço</b> para mostrar</div>`
      }
      <div class="fc-sessao">
        <button class="fc-acao" data-action="pular" data-id="${c.id}" data-tip="Vê outro agora; este volta nesta sessão.">${icone("skip-forward")} Pular</button>
        <button class="fc-acao" data-action="adiar" data-id="${c.id}" data-tip="Reagenda este cartão para amanhã.">${icone("alarm-clock")} Adiar 1 dia</button>
        <button class="fc-acao fc-acao-danger" data-action="dispensar" data-id="${c.id}" data-tip="Suspende o cartão das revisões (reative depois).">${icone("ban")} Dispensar</button>
      </div>
    </div>`;
}

function listaHTML(st) {
  if (!st.flashcards.length)
    return `<div class="card">${vazio(
      "Você ainda não tem flashcards\nCrie cartões para revisar com recordação ativa e repetição espaçada.",
      `<button class="btn btn-add btn-sm" data-action="toggle-criar">Criar flashcards</button>`,
      icone("layers")
    )}</div>`;
  // "Ver todos" mostra TODOS os cards (é a lista completa e a via de acesso para gerenciar
  // qualquer cartão) — sem o filtro de tópico/tipo da barra acima; senão um cartão SEM tópico
  // (ou fora do filtro ativo) ficaria invisível e impossível de editar/excluir pela UI.
  // Mantém só a ORDEM da barra (recém-criados sobem quando "Mais recentes").
  const cards = [...st.flashcards].sort((a, b) =>
    ordemRev === "vencimento"
      ? (a.sm2.dueDate || "").localeCompare(b.sm2.dueDate || "")
      : (b.criadoEm || "").localeCompare(a.criadoEm || "")
  );
  const q = buscaLista.trim().toLowerCase();
  const vis = q ? cards.filter((c) => (c.frente + " " + c.verso + " " + (vinculoFlashcard(st, c) || "")).toLowerCase().includes(q)) : cards;
  const contagem = vis.length === st.flashcards.length ? `${vis.length}` : `${vis.length} de ${st.flashcards.length}`;
  const hojeISO = todayISO();
  const nSel = [...selFc].filter((id) => vis.some((c) => c.id === id)).length;
  return `
    <div class="lista-flashcards">
      <div class="plano-h"><h2>Todos os flashcards</h2><span class="cnt">${contagem}</span></div>
      <div class="fc-lista-barra">
        <label class="fc-busca">${icone("search")}<input type="search" class="busca-input" data-fc-busca value="${esc(buscaLista)}" placeholder="Buscar nos flashcards…" aria-label="Buscar flashcards" /></label>
        <button type="button" class="btn ${selModoFc ? "btn-soft" : "btn-ghost"} btn-sm" data-action="fc-selmode" aria-pressed="${selModoFc}">${icone("list-checks")} ${selModoFc ? "Concluir seleção" : "Selecionar"}</button>
      </div>
      ${selModoFc ? `<div class="ed-sel-73 fc-sel-barra" role="toolbar" aria-label="Ações nos selecionados">
          <span class="fc-sel-n"><b>${nSel}</b> ${nSel === 1 ? "selecionado" : "selecionados"}</span>
          <button type="button" class="lnk" data-action="fc-sel-todos">${nSel === vis.length && vis.length ? "Desmarcar todos" : "Marcar todos"}</button>
          <span class="spacer"></span>
          <button type="button" class="btn btn-ghost btn-sm" data-action="fc-sel-mover" ${nSel ? "" : "disabled"}>${icone("folder-open")} Mover de tópico</button>
          <button type="button" class="btn btn-ghost btn-sm" data-action="fc-sel-suspender" ${nSel ? "" : "disabled"}>${icone("ban")} Suspender</button>
          <button type="button" class="btn btn-ghost btn-sm lnk-danger" data-action="fc-sel-remover" ${nSel ? "" : "disabled"}>${icone("trash-2")} Remover</button>
        </div>` : ""}
      ${
        vis.length
          ? `<div class="fc-linhas" role="list">${vis.map((c) => fcLinhaHTML(st, c, hojeISO)).join("")}</div>`
          : `<p class="muted small u-m-0 u-mt-8">Nenhum flashcard com “${esc(buscaLista)}”.</p>`
      }
    </div>`;
}

// F74 E9 (§10): faixa do Mentor. Os cartões que mais erra (estudar em foco) e os de frente longa (melhorar).
function faixaFlashcards(store) {
  const st = store.get();
  const mais = store.flashcardsMaisErrados(2);
  const longos = st.flashcards.filter((f) => !f.suspenso && String(f.frente || "").length > 220);
  return faixaMentor([
    mais.length ? { tipo: "classificacoes", html: `Você errou <b>${mais.length}</b> ${mais.length === 1 ? "cartão" : "cartões"} duas vezes ou mais. Estudar ${mais.length === 1 ? "esse" : "esses"} agora, em foco?`, acoes: `<button type="button" class="btn btn-ghost btn-sm" data-action="fc-mais-erra">Estudar ${mais.length === 1 ? "esse" : "esses"}</button>` } : null,
    longos.length ? { tipo: "relevancia", html: `<b>${longos.length}</b> ${longos.length === 1 ? "cartão tem" : "cartões têm"} a frente longa. Cartão curto se lembra melhor: no ⋯ do cartão, “Melhorar este cartão” ✦.`, acoes: `<button type="button" class="btn btn-ghost btn-sm" data-action="fc-ver-longo" data-id="${longos[0].id}">Ver o primeiro</button>` } : null,
  ]);
}

function abrirMelhorar(app, id) {
  const { store } = app;
  const c = store.get().flashcards.find((x) => x.id === id);
  if (!c) return;
  if (!store.iaDisponivel()) return avisoIA(app, "Melhorar este cartão");
  const erros = (store.get().revisoes || []).filter((r) => r.flashcardId === id && r.nota === 0).length;
  const t = c.topicoId ? store.get().topicos.find((x) => x.id === c.topicoId) : null;
  const afirm = c.tipo === "afirmacao";
  // Reauditoria F74 (R2): na afirmação Certo/Errado, o gabarito aparece em cada bloco (o do aluno e o de cada proposta).
  const gabHTML = (certo) => (afirm && certo != null ? `<span class="fcm-gab ${certo ? "is-certo" : "is-errado"}">${certo ? "Certo" : "Errado"}</span>` : "");
  const bloco = (rot, f, v, certo) => `<div class="fcm-bloco"><div class="fcm-rot"><span class="fcm-rot-txt">${rot}</span>${gabHTML(certo)}</div><div class="fcm-frente">${esc(f)}</div><div class="fcm-verso">${esc(v)}</div></div>`;
  abrirJanela({
    titulo: "Melhorar este cartão",
    tamanho: "md",
    corpoHTML: `<div class="fcm" data-fcm><p class="muted small fcm-carregando">${icone("sparkles")} O Mentor está reescrevendo o cartão…</p>${bloco("O seu cartão", c.frente, c.verso, c.gabaritoCerto)}</div>`,
    aoMontar: (ov, fechar) => {
      const corpo = ov.querySelector("[data-fcm]");
      const carregando = corpo.innerHTML;
      iaNaJanela(corpo, async () => {
        const p = await melhorarFlashcardConferido(store.get().config, { frente: c.frente, verso: c.verso, erros, tipo: c.tipo, topico: t ? t.nome : "", gabaritoCerto: afirm ? !!c.gabaritoCerto : null });
        if (!corpo.isConnected) return;
        const conferiu = p.corrigido && p.corrigido.length
          ? `<p class="fcm-conf small">${icone("shield-check")} O Mentor conferiu o conteúdo e corrigiu: ${p.corrigido.map((e) => esc(e.certo)).join("; ")}</p>`
          : p.semConferencia ? `<p class="fcm-conf small muted">${icone("triangle-alert")} Não deu para conferir o conteúdo agora: revise antes de usar.</p>` : `<p class="fcm-conf small muted">${icone("shield-check")} Conteúdo conferido pelo Mentor.</p>`;
        if (p.manter || !p.cartoes.length) {
          corpo.innerHTML = `${bloco("O seu cartão", c.frente, c.verso, c.gabaritoCerto)}<div class="fcm-motivo">${md(p.motivo || "O cartão já está bom: uma ideia, pergunta direta e resposta exata.")}</div><div class="rsx-rodape"><button class="btn btn-primary" data-fcm-fechar>Fechar</button></div>`;
        } else {
          const n = p.cartoes.length;
          const varios = n > 1;
          corpo.innerHTML = `<div class="fcm-par">${bloco("O seu cartão", c.frente, c.verso, c.gabaritoCerto)}<div class="fcm-props">${p.cartoes.map((x, i) => bloco(varios ? `Proposta do Mentor ✦ · ${i + 1} de ${n}` : "A proposta do Mentor ✦", x.frente, x.verso, x.certo)).join("")}</div></div>
            ${p.motivo ? `<div class="fcm-motivo">${md(p.motivo)}</div>` : ""}${conferiu}
            <div class="rsx-rodape fcm-rodape"><button class="btn btn-ghost" data-fcm-fechar>Manter o meu</button>${varios ? `<button class="btn btn-soft" data-fcm-usar="1">Usar só o primeiro</button>` : ""}<button class="btn btn-primary" data-fcm-usar="${n}">${varios ? `Usar os ${n} cartões` : "Usar a proposta"}</button></div>`;
          corpo.querySelectorAll("[data-fcm-usar]").forEach((b) => b.addEventListener("click", () => {
            const quantos = +b.getAttribute("data-fcm-usar");
            const antes = { frente: c.frente, verso: c.verso, ...(afirm ? { gabaritoCerto: !!c.gabaritoCerto } : {}) };
            store.editarFlashcard(id, { frente: p.cartoes[0].frente, verso: p.cartoes[0].verso, ...(afirm ? { gabaritoCerto: p.cartoes[0].certo } : {}) });
            const novos = p.cartoes.slice(1, quantos).map((x) => store.addFlashcard({ topicoId: c.topicoId || null, disciplinaId: c.disciplinaId || null, frente: x.frente, verso: x.verso, selo: c.selo || "manual", tipo: c.tipo, ...(afirm ? { gabaritoCerto: x.certo } : {}) })).filter(Boolean).map((f) => f.id);
            fechar();
            toast(novos.length ? `Cartão reescrito e ${novos.length === 1 ? "1 cartão novo" : `${novos.length} cartões novos`} no mesmo tópico.` : "Cartão reescrito.", "ok", { duracao: 8000, acaoLabel: "Desfazer", onAcao: () => { store.editarFlashcard(id, antes); if (novos.length) store.removerFlashcards(novos); toast("O cartão voltou ao que era."); } });
          }));
        }
        corpo.querySelector("[data-fcm-fechar]")?.addEventListener("click", fechar);
      }, { carregando, antesDoBotao: bloco("O seu cartão", c.frente, c.verso, c.gabaritoCerto) });
    },
  });
}

// Prazo relativo da próxima revisão (semáforo suave): atrasado / hoje / em N dias.
function vencimentoFc(dueDate, hojeISO) {
  if (!dueDate) return { txt: "sem data", cls: "" };
  if (dueDate < hojeISO) return { txt: "atrasado", cls: "venc-atraso" };
  if (dueDate === hojeISO) return { txt: "vence hoje", cls: "venc-hoje" };
  const d1 = new Date(dueDate + "T00:00:00"), d0 = new Date(hojeISO + "T00:00:00");
  const dias = Math.round((d1 - d0) / 86400000);
  return { txt: dias <= 30 ? `vence em ${dias}d` : `vence ${fmtData(dueDate)}`, cls: "venc-ok" };
}

// Trunca sem cortar palavra no meio: corta no último espaço antes do limite e sinaliza
// com reticências. Sem espaço útil (palavra gigante), corta seco no limite mesmo.
function truncarPalavra(s, max = 120) {
  const t = String(s || "");
  if (t.length <= max) return t;
  const corte = t.slice(0, max);
  const i = corte.lastIndexOf(" ");
  return (i > 0 ? corte.slice(0, i) : corte).replace(/[\s.,;:]+$/, "") + "…";
}

// F74 E5 (D-74l): linha da lista. O clique no texto estuda o cartão; o ⋯ tem Editar, Comentar com IA ✦,
// Mover de tópico, Suspender e Remover (com Desfazer). No modo seleção, a caixa da F73 entra no começo.
function fcLinhaHTML(st, c, hojeISO) {
  const vinc = vinculoFlashcard(st, c);
  const v = vencimentoFc(c.sm2.dueDate, hojeISO);
  return `<div class="fc-linha${c.suspenso ? " is-suspenso" : ""}${selFc.has(c.id) ? " is-sel" : ""}" role="listitem" data-foco-id="${c.id}">
    ${selModoFc ? checkSelecao({ on: selFc.has(c.id), rotulo: truncarPalavra(c.frente, 60), id: c.id }).replace('data-action="sel-top"', 'data-action="fc-sel"') : ""}
    <button type="button" class="fc-linha-txt" data-action="${selModoFc ? "fc-sel" : "revisar-este"}" data-id="${c.id}" data-tip-pos="cima" data-tip="${selModoFc ? "Marcar ou desmarcar" : "Estudar este cartão agora (abre no topo)"}">
      <span class="fc-linha-frente">${esc(truncarPalavra(c.frente, 140))}</span>
      <span class="fc-linha-meta">${vinc ? `<span>${esc(vinc)}</span>` : ""}<span class="${v.cls}">${c.suspenso ? "suspenso" : v.txt}</span>${seloBadge(c.selo, c.fonte, { compacto: true })}</span>
    </button>
    <details class="doc-mais fc-mais">
      <summary class="lnk" aria-label="Mais ações do cartão">${icone("ellipsis")}</summary>
      <div class="doc-mais-pop" role="menu">
        <button class="menu-item" data-action="editar" data-id="${c.id}">${icone("square-pen")} Editar</button>
        <button class="menu-item" data-action="fc-melhorar" data-id="${c.id}">${icone("wand-sparkles")} Melhorar este cartão <span class="menu-ia" aria-hidden="true">✦</span></button>
        <button class="menu-item" data-action="comentar-fc" data-id="${c.id}">${icone("message-square-quote")} Comentar com IA <span class="menu-ia" aria-hidden="true">✦</span></button>
        <button class="menu-item" data-action="fc-mover" data-id="${c.id}">${icone("folder-open")} Mover de tópico</button>
        <button class="menu-item" data-action="fc-suspender" data-id="${c.id}">${icone("ban")} ${c.suspenso ? "Reativar" : "Suspender"}</button>
        <button class="menu-item lnk-danger" data-action="del-card" data-id="${c.id}">${icone("trash-2")} Remover</button>
      </div>
    </details>
  </div>`;
}

// Exporta um .txt que o Anki importa SEM configuração manual: cabeçalhos com
// #separator, #html (para os <br>), #deck e #tags. Quebras de linha no verso
// (ex.: gabarito comentado) viram <br>. Cada card leva tag "Disciplina::Tópico".
function exportarAnki(st, cards) {
  cards = cards || st.flashcards;
  if (!cards.length) return toast("Nenhum flashcard neste filtro para exportar.", "erro");

  const campo = (txt) =>
    String(txt || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\t/g, " ")
      .replace(/\r?\n/g, "<br>");

  const limpaTag = (s) => String(s || "").trim().replace(/\s+/g, "_").replace(/[^0-9A-Za-zÀ-ÿ_:-]/g, "");
  const tagDe = (c) => {
    const t = c.topicoId ? st.topicos.find((x) => x.id === c.topicoId) : null;
    const d = t
      ? st.disciplinas.find((x) => x.id === t.disciplinaId)
      : c.disciplinaId
      ? st.disciplinas.find((x) => x.id === c.disciplinaId)
      : null;
    const partes = [];
    if (d) partes.push(limpaTag(d.nome));
    if (t) partes.push(limpaTag(t.nome));
    return partes.length ? partes.join("::") : "MentorConcurso";
  };

  const cabecalho = ["#separator:tab", "#html:true", "#deck:Mentor Concurso", "#tags column:3"];
  const linhas = cards.map((c) => `${campo(c.frente)}\t${campo(c.verso)}\t${tagDe(c)}`);
  const conteudo = cabecalho.join("\n") + "\n" + linhas.join("\n") + "\n";

  const blob = new Blob([conteudo], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "mentor_concurso_anki.txt";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  toast(`${plural(cards.length, "cartão exportado", "cartões exportados")}. Importe o .txt no Anki.`);
}

function printFlashcards(st, cards, lados = "ambos") {
  cards = cards || st.flashcards;
  if (!cards.length) return "<p>Nenhum flashcard.</p>";
  return cards
    .map((c) => {
      const topico = st.topicos.find((t) => t.id === c.topicoId);
      return `<div class="print-item">
        <div><b>P:</b> ${esc(c.frente)}</div>
        ${lados === "frente" ? "" : `<div class="print-verso"><b>R:</b> ${esc(c.verso)}</div>`}
        <div class="print-meta">${topico ? esc(nomeTopico(st, topico)) : "sem tópico"}${c.fonte ? " · " + esc(c.fonte.titulo) : ""}</div>
      </div>`;
    })
    .join("");
}

function nomeTopico(st, t) {
  const d = st.disciplinas.find((x) => x.id === t.disciplinaId);
  return `${d ? d.nome + " · " : ""}${t.nome}`;
}

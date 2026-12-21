// Tela de Prática de questões, em DOIS formatos (mesma estrutura):
//  • 'mc' = múltipla escolha (rota "pratica", título "Questões")
//  • 'ce' = Certo/Errado     (rota "pratica-ce", título "Questões C/E")
// Itens C/E são modelados como questão de 2 alternativas ["Certo","Errado"],
// então tentativas, Caderno de Erros e Acompanhamento funcionam igual.
import { abrirSeletorEscopo } from "./seletor-escopo.js";
import { bindActions, toast, header, seloBadge, vazio, imprimir, botaoImprimir, opcoesImpressao, avisoIA, confirmar, pedirTexto, focarItem, explicacaoIAHTML, abrirJanela , plural, comOcupado, dicaInfo } from "../ui.js";
import { esc, MOTIVOS_ERRO as MOTIVOS } from "../util.js";
import { chipsEscolha } from "../componentes.js";
import { posRespostaHTML as pecaPosResposta, acoesPosResposta, ligarPosResposta } from "../pos-resposta.js";
import { icone } from "../icones.js";
import { situacaoLote, detalheLote, resumoTooltipLote, blocosDetalheLote } from "../questoes-conferencia.js";

function avisoRevisaoCegaHTML(q) {
  const rc = q && q.geracao && q.geracao.revisaoCega;
  if (!rc || rc.status !== "sinalizada") return "";
  const mot = rc.motivo ? ` ${esc(rc.motivo)}` : "";
  return `<div class="q-revcega-aviso">${icone("alert-triangle")} <span><b>Conferir (revisão cruzada heurística):</b>${mot}</span></div>`;
}
// Onda 2: o que a revisão da IA fez com a questão e se ela vai além do material ("conhecimento geral").
function selosIAHTML(q) {
  const g = (q && q.geracao) || {};
  const rv = g.revisaoIA || {};
  const selos = [];
  if (rv.status === "confirmada") selos.push(`<span class="q-selo-ia" data-tip="${esc(rv.motivo || "A IA resolveu a questão de novo e confirmou o gabarito.")}">${icone("shield-check")} Revisada pela IA</span>`);
  else if (rv.status === "corrigida") selos.push(`<span class="q-selo-ia" data-tip="${esc(rv.motivo || "A revisão achou um erro e corrigiu.")}">${icone("shield-check")} Corrigida pela IA</span>`);
  if (g.alemDoMaterial) selos.push(`<span class="q-selo-ia q-selo-geral" data-tip="Vai além do material: conhecimento jurídico ligado ao tema (lei, doutrina ou jurisprudência).">${icone("book-open")} Conhecimento geral</span>`);
  const aviso = avisoRevisaoCegaHTML(q);
  return (selos.length ? `<div class="q-selos-ia">${selos.join("")}</div>` : "") + aviso;
}
// O porquê de cada alternativa (decisão 1 da Onda 2), embaixo dela, depois de responder.
function altRespondidaHTML(q, i, a, cls, tag) {
  const p = Array.isArray(q.porques) ? String(q.porques[i] || "").trim() : "";
  if (!p) return `<div class="${cls}"><span class="alt-letra">${letra(i)}</span> ${esc(a)}${tag}</div>`;
  return `<div class="${cls} com-porque"><span class="alt-letra">${letra(i)}</span><span class="alt-corpo"><span class="alt-txt">${esc(a)}</span><span class="alt-porque">${esc(p)}</span></span>${tag}</div>`;
}
import { NIVEIS_DIFICULDADE, normalizarDificuldade, rotuloDificuldade } from "../niveis.js";
import { addQuestoesBotaoHTML, addQuestoesPanelHTML, ligarAddQuestoesArquivo, addQuestoesHandlers, statusQuestao } from "./questoes-add.js";
import { filtroTopicosBotaoHTML, filtroTopicosPainelHTML, ligarFiltroTopicos, questaoNoFiltro } from "./questoes-filtro.js";
import { focoShellHTML, bindFocoCrono, focoChromeKey, teclaDoControle, ligarTickCrono, streakChipHTML } from "./foco-quiz.js";
import { abrirRegistroSessao } from "../registro-sessao.js";
import * as crono from "../cronometro.js";

// Estado independente por formato (Questões e Questões C/E não se misturam).
function novoEstado() {
  return { subModo: "treino", filtroTop: { sel: [], aberto: false }, filtroStatus: "todas", addState: { aberto: false }, editandoId: null, refazer: new Set(), loteDetalheAberto: false,
    focoAtivo: false, focoFila: [], focoIdx: 0, focoPlacar: {}, focoAnimEntrada: false,
    focoStreak: 0, focoMelhorSeq: 0, // Modo Foco: quiz imersivo (+ sequência de acertos da sessão)
    focoSelecao: null, focoRiscadas: new Set(), focoTagsOcultas: false }; // seleção pendente de confirmação, alternativas riscadas (não contam como resposta) e tags do cabeçalho ocultáveis
}
const S = { mc: novoEstado(), ce: novoEstado() };

const TXT = {
  mc: {
    titulo: "Questões",
    sub: "Treine com gabarito imediato",
    vazioTit: "Você ainda não tem questões",
    vazioSub: "Adicione, importe de uma prova, ou gere com a IA.",
    vazioIco: icone("notebook-pen"),
    vazioCta: "Adicionar questões",
  },
  ce: {
    titulo: "Questões C/E",
    sub: "Itens C/E (Certo ou Errado), com gabarito imediato",
    vazioTit: "Você ainda não tem itens C/E",
    vazioSub: "Adicione, importe de uma prova, ou gere com a IA.",
    vazioIco: icone("square-pen"),
    vazioCta: "Adicionar itens C/E",
  },
};

// Estado vazio premium da lista de prática, com CTA que reusa o data-action real
// de adicionar questões (toggle-addq, tratado por addQuestoesHandlers).
function vazioPratica(formato) {
  const t = TXT[formato];
  const cta = `<button class="btn btn-add" data-action="toggle-addq">${t.vazioCta}</button>`;
  return vazio(`${t.vazioTit}\n${t.vazioSub}`, cta, t.vazioIco);
}

// Gate da lista de prática: questão do formato certo e NÃO anulada (anuladas, vindas de
// provas anteriores, ficam fora da prática e da pontuação — não têm gabarito válido).
const ehDoFormato = (q, formato) => !q.anulada && (formato === "ce" ? q.formato === "ce" : q.formato !== "ce");

export default function renderPratica(root, app) {
  return render(root, app, "mc");
}
export function renderPraticaCE(root, app) {
  return render(root, app, "ce");
}

let storeTela = null; // a peça pós-resposta (Onda 3a) lê a conversa da questão na loja
function render(root, app, formato) {
  storeTela = app.store;
  const s = S[formato];
  const { store } = app;
  idDesfazivel = store.podeDesfazerTentativa() ? store.idUltimaTentativa() : null;
  // "Simulado" migrou para a tela "Simulados" (hub). Aqui é só o Treino (gabarito imediato).
  s.subModo = "treino";
  // Questões C/E é um MODO desta tela (a rota "pratica-ce" saiu da barra lateral):
  // o seg no header alterna entre os dois formatos navegando entre as rotas.
  const segFormato = `
    <div class="seg" role="tablist" data-tip-pos="bottom" data-tip="Alterne o formato do treino. O simulado cronometrado fica em Simulados.">
      <button class="${formato === "mc" ? "on" : ""}" data-formato-rota="pratica">Múltipla escolha</button>
      <button class="${formato === "ce" ? "on" : ""}" data-formato-rota="pratica-ce">Certo/Errado</button>
    </div>`;
  root.innerHTML = `
    ${header(TXT[formato].titulo, TXT[formato].sub, segFormato + botaoImprimir())}
    <div id="prat-body"></div>`;
  root.querySelectorAll("[data-formato-rota]").forEach((b) =>
    b.addEventListener("click", () => {
      const rota = b.getAttribute("data-formato-rota");
      if (rota !== (formato === "ce" ? "pratica-ce" : "pratica")) app.navigate(rota);
    })
  );
  root.querySelector('[data-action="imprimir"]')?.addEventListener("click", async () => {
    const st = app.store.get();
    const qs = st.questoes
      .filter((q) => ehDoFormato(q, formato) && questaoNoFiltro(q, s.filtroTop.sel) && (s.filtroStatus === "todas" || statusQuestao(st, q) === s.filtroStatus))
      .sort((a, b) => (b.criadoEm || "").localeCompare(a.criadoEm || "")); // recém-criadas primeiro
    if (!qs.length) return toast("Nada no filtro atual para imprimir.", "erro");
    const op = await opcoesImpressao(`Imprimir ${TXT[formato].titulo.toLowerCase()}`, [
      { key: "gab", label: "Gabarito", opcoes: [{ v: "sem", rot: "Sem gabarito (folha para resolver)" }, { v: "com", rot: "Com gabarito" }], def: "com" },
    ]);
    if (!op) return;
    imprimir(`${TXT[formato].titulo}: Mentor Concurso`, printQuestoes(st, qs, formato, op.gab === "com"));
  });
  const body = root.querySelector("#prat-body");
  return renderTreino(body, app, formato);
}

function renderTreino(root, app, formato) {
  const { store } = app;
  const st = store.get();
  const s = S[formato];
  if (app.params && app.params.topicoId) {
    s.filtroTop.sel = [app.params.topicoId];
    app.params.topicoId = null;
  }
  // #4: veio de uma geração → mostra SÓ as recém-geradas (some ao clicar "Ver todas").
  if (app.params && app.params.lote) {
    s.filtroLote = app.params.lote;
    s.filtroLoteRotulo = app.params.loteRotulo || "";
    app.params.lote = null; app.params.loteRotulo = null;
    s.filtroStatus = "todas"; s.filtroTop.sel = []; s.addState.aberto = false;
  }
  // Lote vazio: cai para a lista inteira. Se as questões nem existem mais (ex.: uma
  // sincronização trouxe um estado mais novo de outro aparelho no meio da geração), avisa —
  // antes o filtro caía calado e parecia que "gerou e não abriu nada".
  if (s.filtroLote && !st.questoes.some((q) => q.geracaoId === s.filtroLote && ehDoFormato(q, formato))) {
    if (!st.questoes.some((q) => q.geracaoId === s.filtroLote)) {
      toast("Não encontrei as questões recém-geradas (podem ter vindo de outra sincronização). Mostrando as demais.", "erro");
    }
    s.filtroLote = null; s.filtroLoteRotulo = "";
  }
  // Refazer erros em foco (vindo do Caderno de Erros): entra direto no Modo Foco com a
  // fila = questões erradas passadas (pode misturar MC e C/E — o foco detecta por questão).
  if (app.params && app.params.focoErrosIds) {
    const ids = app.params.focoErrosIds;
    app.params.focoErrosIds = null;
    s.focoFila = ids.filter((id) => st.questoes.some((q) => q.id === id));
    s.focoFila.forEach((id) => s.refazer.add(id)); // começam EM BRANCO (refazer, não rever)
    s.focoIdx = 0;
    s.focoPlacar = {};
    s.focoStreak = 0;
    s.focoMelhorSeq = 0;
    s.focoAtivo = s.focoFila.length > 0;
    s.focoAnimEntrada = true;
  }
  // Foco numa questão (Dossiê): garante que ela apareça (limpa o filtro de situação
  // e foca o tópico dela) e rola até ela ao final.
  let focoQ = null;
  if (app.params && app.params.focoQuestaoId) {
    focoQ = app.params.focoQuestaoId;
    app.params.focoQuestaoId = null;
    const q = st.questoes.find((x) => x.id === focoQ);
    s.filtroStatus = "todas";
    s.filtroTop.sel = q && q.topicoId ? [q.topicoId] : [];
    s.addState.aberto = false;
  }

  // Itens de TREINO (drill "letra da lei") não entram na lista de Questões — só no Treinar da Lei Seca.
  const questoes = st.questoes
    .filter((q) => !q.treino && ehDoFormato(q, formato) && (!s.filtroLote || q.geracaoId === s.filtroLote) && questaoNoFiltro(q, s.filtroTop.sel) && (s.filtroStatus === "todas" || statusQuestao(st, q) === s.filtroStatus))
    .sort((a, b) => (b.criadoEm || "").localeCompare(a.criadoEm || "")); // recém-criadas primeiro (padrão)
  const loteReg = s.filtroLote ? store.registroGeracao(s.filtroLote) : null; // situação, tempo e custo do lote
  const nExtras = s.filtroLote ? store.extrasDoLote(s.filtroLote).length : 0;
  const nErradas = st.questoes.filter((q) => !q.treino && ehDoFormato(q, formato) && statusQuestao(st, q) === "errei").length;
  // Fila inteligente do herói "Praticar agora": dentro do FILTRO atual, erradas primeiro,
  // depois pendentes, e por fim as já acertadas (revisão). O herói só aparece se houver
  // pendência real (errada ou pendente) — senão o botão "Modo foco" da barra cobre a revisão.
  const filaErradas = questoes.filter((q) => statusQuestao(st, q) === "errei").map((q) => q.id);
  const filaPendentes = questoes.filter((q) => statusQuestao(st, q) === "pendente").map((q) => q.id);
  const nPraticar = filaErradas.length + filaPendentes.length;
  // Há questões do formato, mas nenhuma passou no filtro atual? Então é um vazio de
  // filtro (não "não tem nada"): mostra mensagem orientando a ajustar os filtros.
  const totalFormato = st.questoes.filter((q) => !q.treino && ehDoFormato(q, formato)).length;

  const opcoesVincular = `<option value="">Sem tópico</option>` + st.topicos.map((t) => `<option value="${t.id}">${esc(nomeTopico(st, t))}</option>`).join("");
  const editObj = s.editandoId ? st.questoes.find((q) => q.id === s.editandoId) : null;

  root.innerHTML = `
    <div class="barra-acoes">
      ${addQuestoesBotaoHTML(s.addState.aberto, formato)}
      <button class="btn btn-ia btn-sm" data-action="pr-gerar" data-tip="A IA cria ${formato === "ce" ? "itens Certo/Errado" : "questões"} a partir de um material ou de várias fontes${s.filtroTop.sel.length === 1 ? " (já com o tópico do filtro)" : ""}.">${icone("sparkles")} Gerar com IA</button>
      ${nPraticar ? "" : `<button class="btn btn-sm fc-foco-btn" data-action="entrar-foco" ${questoes.length ? "" : "disabled"} data-tip="Resolver uma a uma, em tela cheia, sem distração (respeita o filtro atual).">${icone("expand")} Modo foco</button>`}
      <button class="btn btn-sm btn-treinar" data-action="treinar-erradas" ${nErradas ? "" : "disabled"} data-tip="Refaz, em branco, todas as que você errou. Cada uma sai da lista quando você acerta.">Treinar erros (<span class="num">${nErradas}</span>)</button>
      <span class="spacer"></span>
      <details class="doc-mais prat-mais">
        <summary class="lnk" data-tip-pos="cima-dir" data-tip="Mais ações.">${icone("ellipsis")}</summary>
        <div class="doc-mais-pop" role="menu">
          <button class="menu-item menu-item-danger" data-action="limpar-questoes" ${questoes.length ? "" : "disabled"} data-tip-pos="cima-dir" data-tip="Apaga ${formato === "ce" ? "os itens C/E" : "as questões"} que estão no filtro atual (tópico + situação). Não pode ser desfeito."><span class="menu-ico">${icone("trash-2")}</span> Limpar (${questoes.length})</button>
        </div>
      </details>
    </div>

    ${editObj ? editFormHTML(st, editObj, opcoesVincular, formato) : ""}

    <div class="barra-acoes filtro-bar">
      ${filtroTopicosBotaoHTML(st, s.filtroTop.sel, s.filtroTop.aberto)}
      <span class="ls-fpill ${s.filtroStatus !== "todas" ? "on" : ""}"><span class="ls-fpill-lbl">Situação</span>
        <select class="ls-fpill-sel" id="filtro-status">
          <option value="todas" ${s.filtroStatus === "todas" ? "selected" : ""}>Todas</option>
          <option value="pendente" ${s.filtroStatus === "pendente" ? "selected" : ""}>Pendentes</option>
          <option value="acertei" ${s.filtroStatus === "acertei" ? "selected" : ""}>Acertei</option>
          <option value="errei" ${s.filtroStatus === "errei" ? "selected" : ""}>Errei</option>
        </select></span>
    </div>
    ${filtroTopicosPainelHTML(st, s.filtroTop.sel, s.filtroTop.aberto)}

    ${s.filtroLote ? `<div class="lote-banner${s.loteDetalheAberto && loteReg ? " com-detalhe" : ""}">${icone("sparkles")}<span>Praticando só ${formato === "ce" ? "os" : "as"} <b>${questoes.length}</b> ${formato === "ce" ? "itens C/E recém-gerados" : "questões recém-geradas"} ${esc(s.filtroLoteRotulo)}.${loteReg ? ` <button type="button" class="lote-info-btn" data-action="lote-toggle-detalhe" aria-expanded="${s.loteDetalheAberto ? "true" : "false"}" aria-label="Detalhes de como foram geradas" data-tip="${esc(resumoTooltipLote(loteReg))}">${icone("info")}</button>${loteReg.questoes < loteReg.pedidas ? `<br>${esc(`Geração concluída em parte: ${loteReg.questoes} de ${loteReg.pedidas}.`)}` : ""}` : ""}</span><div class="lote-acoes">${nExtras ? `<button class="lnk" data-action="lote-incluir-extras" data-tip="Incluir ${nExtras === 1 ? "1 item extra válido" : `${nExtras} itens extras válidos`} desta geração neste lote.">Incluir +${nExtras} ${nExtras === 1 ? "extra" : "extras"}</button>` : ""}<button class="lnk" data-action="lote-ver-todos" data-tip="Voltar para ${formato === "ce" ? "todos os seus itens C/E" : "todas as suas questões"}.">${formato === "ce" ? "Ver todos" : "Ver todas"}</button></div>${s.loteDetalheAberto && loteReg ? `<div class="lote-detalhe" role="region" aria-label="Detalhes da geração">${blocosDetalheLote(loteReg).map((b) => `<div class="lote-detalhe-item"><b>${esc(b.rotulo)}:</b> ${esc(b.texto)}</div>`).join("")}<div class="lote-detalhe-rodape"><button type="button" class="lnk lote-detalhe-fechar" data-action="lote-toggle-detalhe">Ocultar detalhes</button></div></div>` : ""}</div>` : ""}

    ${nPraticar ? `
    <section class="card foco-hero pratica-hero">
      <div class="foco-eyebrow">Pronto para treinar</div>
      <p class="foco-desc">Você tem <b>${nPraticar}</b> ${formato === "ce" ? (nPraticar === 1 ? "item C/E" : "itens C/E") : (nPraticar === 1 ? "questão" : "questões")} para resolver neste filtro${filaErradas.length ? ": o que você errou entra primeiro na fila, depois o restante" : ""}. Entre no Modo Foco e resolva uma a uma, sem distração.</p>
      <div class="foco-acoes">
        <button class="btn btn-primary btn-lg" data-action="praticar-agora" data-tip="Modo Foco com a fila inteligente: erradas e pendentes primeiro.">${icone("play")} Praticar agora (${nPraticar})</button>
      </div>
    </section>` : ""}

    ${totalFormato ? `<div class="plano-h"><h2>${formato === "ce" ? "Seus itens C/E" : "Suas questões"}</h2><span class="cnt">${questoes.length}</span>${questoes.length ? `<span class="tempo-est" data-tip="Tempo estimado para resolver este conjunto (${formato === "ce" ? "~1,2 min" : "~2,2 min"} por ${formato === "ce" ? "item C/E" : "questão"}).">${icone("clock-3")} ≈ ${Math.max(1, Math.round(questoes.length * (formato === "ce" ? 1.2 : 2.2)))} min</span>` : ""}<span class="sp"></span></div>` : ""}
    <div class="lista-questoes">
      ${
        questoes.length
          ? questoes.map((q) => questaoHTML(st, q, formato, s)).join("")
          : totalFormato
            ? vazio(
                `Nada nesse filtro\n${formato === "ce" ? "Nenhum item C/E" : "Nenhuma questão"} corresponde à situação ou aos tópicos selecionados. Ajuste os filtros acima.`,
                `<button class="btn btn-ghost" data-action="limpar-filtros">Limpar filtros</button>`,
                icone("dices")
              )
            : vazioPratica(formato)
      }
    </div>
    ${s.focoAtivo ? focoOverlayHTML(st, s, formato, s.focoAnimEntrada ? "in" : "fade") : ""}`;
  s.focoAnimEntrada = false; // consumido: re-renders seguintes (ex.: comentar IA) não "pulam"

  root.querySelector("#filtro-status")?.addEventListener("change", (e) => {
    s.filtroStatus = e.target.value;
    app.refresh();
  });
  ligarFiltroTopicos(root, app, s.filtroTop);
  ligarAddQuestoesArquivo(root, app, formato);
  focarItem(root, focoQ);
  // ao abrir o editor, rola até ele. Duplo rAF: roda DEPOIS que o main.js
  // restaura a rolagem preservada (senão a restauração sobrescreve o scroll).
  if (editObj) {
    const alvo = root.querySelector(".form-questao");
    if (alvo) requestAnimationFrame(() => requestAnimationFrame(() => alvo.scrollIntoView({ behavior: "smooth", block: "center" })));
  }

  ligarPosResposta(root, store);
  bindActions(root, {
    // Onda 3a: Comentar, Perguntar à IA, «Esta questão está errada?», motivo e anotação (src/pos-resposta.js).
    ...acoesPosResposta(store, app, { repintar: () => (s.focoAtivo ? atualizarOverlayFoco(root, store, s, formato) : app.refresh()) }),
    // Estúdio de geração: herda o formato da tela e o tópico do filtro (se houver só um).
    "pr-gerar": () => {
      const st0 = app.store.get();
      const tid = s.filtroTop.sel.length === 1 && st0.topicos.some((t) => t.id === s.filtroTop.sel[0]) ? s.filtroTop.sel[0] : null;
      abrirSeletorEscopo(app, { tipo: formato === "ce" ? "ce" : "questoes", titulo: formato === "ce" ? "Gerar itens Certo/Errado" : "Gerar questões", topicoId: tid });
    },
    ...addQuestoesHandlers(root, app, s.addState, formato),
    ...bindFocoCrono({}), // cronômetro do foco (toggle/prog/reg/livre) — módulo compartilhado
    "entrar-foco": () => {
      // Snapshot da fila FILTRADA atual → sessão navegável.
      s.focoFila = questoes.map((q) => q.id);
      s.focoIdx = 0;
      s.focoPlacar = {};
      s.focoStreak = 0;
      s.focoMelhorSeq = 0;
      s.focoAtivo = true;
      s.focoAnimEntrada = true; // só a 1ª aparição tem animação plena (as demais, fade)
      app.refresh();
    },
    // Herói "Praticar agora": Modo Foco com a fila INTELIGENTE do filtro atual —
    // erradas primeiro (em branco, para refazer), depois pendentes, e as acertadas por fim.
    "praticar-agora": () => {
      const acertadas = questoes.filter((q) => statusQuestao(st, q) === "acertei").map((q) => q.id);
      s.focoFila = [...filaErradas, ...filaPendentes, ...acertadas];
      filaErradas.forEach((id) => s.refazer.add(id)); // erradas recomeçam EM BRANCO
      s.focoIdx = 0;
      s.focoPlacar = {};
      s.focoStreak = 0;
      s.focoMelhorSeq = 0;
      s.focoAtivo = true;
      s.focoAnimEntrada = true;
      app.refresh();
    },
    // Conclusão do foco: refaz SÓ as erradas DESTA sessão (nova rodada, em branco).
    "foco-refazer-erradas": () => {
      const ids = Object.entries(s.focoPlacar).filter(([, v]) => v === false).map(([id]) => id);
      if (!ids.length) return;
      s.focoFila = ids;
      ids.forEach((id) => s.refazer.add(id));
      s.focoIdx = 0;
      s.focoPlacar = {};
      s.focoStreak = 0;
      s.focoMelhorSeq = 0;
      app.refresh();
    },
    "foco-anterior": () => { if (s.focoIdx > 0) { s.focoIdx--; atualizarOverlayFoco(root, store, s, formato); } },
    "foco-proximo": () => { if (s.focoIdx < s.focoFila.length) { s.focoIdx++; atualizarOverlayFoco(root, store, s, formato); } },
    "sair-foco": () => { s.focoAtivo = false; app.refresh(); },
    "foco-registrar-tempo": () => {
      const temTempo = crono.snapshot().elapsed >= 60;
      s.focoAtivo = false;
      app.refresh();
      abrirRegistroSessao(store, app, { modo: temTempo ? "crono" : "manual", fasePadrao: "A" });
    },
    "lote-incluir-extras": async () => {
      try {
        const incl = await store.incluirExtrasDoLote(s.filtroLote);
        if (incl.length) { toast(incl.length === 1 ? "1 extra incluído no lote." : `${incl.length} extras incluídos no lote.`); app.refresh(); }
      } catch (_) { toast("Não foi possível incluir os extras agora. Tente novamente.", "erro"); }
    },
    "lote-toggle-detalhe": () => { s.loteDetalheAberto = !s.loteDetalheAberto; app.refresh(); },
    "lote-ver-todos": () => { s.filtroLote = null; s.filtroLoteRotulo = ""; s.loteDetalheAberto = false; app.refresh(); },
    // Vazio-de-filtro: zera os filtros da tela (tópicos selecionados + situação) num clique.
    "limpar-filtros": () => { s.filtroTop.sel = []; s.filtroTop.aberto = false; s.filtroStatus = "todas"; app.refresh(); },
    "abrir-artigo-lei": (el) => { app.navigate("leiseca", { focoIndicacaoId: el.getAttribute("data-id") }); }, // #11: abre o artigo na Lei Seca
    "treinar-erradas": () => {
      // Filtra as erradas e as apresenta EM BRANCO (sem gabarito) para refazer.
      s.filtroStatus = "errei";
      s.addState.aberto = false;
      st.questoes.forEach((q) => {
        if (ehDoFormato(q, formato) && statusQuestao(st, q) === "errei") s.refazer.add(q.id);
      });
      app.refresh();
    },
    "limpar-questoes": async () => {
      // Apaga exatamente o conjunto que está no filtro atual (tópico + situação).
      if (!questoes.length) return;
      const desc = [];
      if (s.filtroTop.sel.length) desc.push(s.filtroTop.sel.length === 1 ? "do tópico selecionado" : "dos tópicos selecionados");
      if (s.filtroStatus !== "todas") desc.push(`com situação "${s.filtroStatus}"`);
      const ctx = desc.length ? " " + desc.join(" e ") : " (todos os tópicos e situações)";
      // Lotes grandes (> 50) exigem confirmação FORTE: digitar o número exato.
      if (questoes.length > 50) {
        const digitado = await pedirTexto(
          `Apagar ${plural(questoes.length, formato === "ce" ? "item C/E" : "questão", formato === "ce" ? "itens C/E" : "questões")}${ctx}? Esta ação não pode ser desfeita. Digite ${questoes.length} para confirmar.`,
          { placeholder: String(questoes.length), rotuloOk: "Apagar" }
        );
        if (digitado === null) return; // cancelou
        if (digitado.trim() !== String(questoes.length)) return toast("Número não confere: nada foi apagado.", "erro");
      } else if (!(await confirmar(`Apagar ${plural(questoes.length, formato === "ce" ? "item C/E" : "questão", formato === "ce" ? "itens C/E" : "questões")}${ctx}? Esta ação não pode ser desfeita.`))) {
        return;
      }
      questoes.forEach((q) => store.removerQuestao(q.id));
      toast(`${plural(questoes.length, formato === "ce" ? "item C/E removido" : "questão removida", formato === "ce" ? "itens C/E removidos" : "questões removidas")}.`);
      app.refresh();
    },
    // PILOTO de "janela": editar abre numa JANELA modal premium (antes expandia inline + scrollIntoView).
    editar: (el) => {
      const id = el.getAttribute("data-q");
      const q = store.get().questoes.find((x) => x.id === id);
      if (!q) return;
      abrirJanela({
        titulo: formato === "ce" ? "Editar item C/E" : "Editar questão",
        corpoHTML: editFormHTML(st, q, opcoesVincular, formato),
        aoMontar: (jan, fechar) => {
          jan.querySelector('[data-action="cancelar-edicao"]').addEventListener("click", fechar);
          jan.querySelector("#qe-alts")?.addEventListener("input", (e) => {
            const nAlts = Math.max(2, e.target.value.split(/\r?\n/).map((a) => a.trim()).filter(Boolean).length);
            const gabEl = jan.querySelector("#qe-gab");
            if (gabEl) gabEl.max = String(nAlts);
          });
          jan.querySelector('[data-action="salvar-edicao"]').addEventListener("click", () => {
            const enun = jan.querySelector("#qe-enun").value.trim();
            const topicoId = jan.querySelector("#qe-top").value || null;
            const referencia = jan.querySelector("#qe-ref").value.trim();
            if (!enun) return toast(formato === "ce" ? "Escreva o texto do item." : "Escreva o enunciado.", "erro");
            if (formato === "ce") {
              const certo = jan.querySelector("#qe-ce").value === "certo";
              const justificativa = jan.querySelector("#qe-justif").value.trim();
              store.editarQuestao(id, { enunciado: enun, alternativas: ["Certo", "Errado"], gabarito: certo ? 0 : 1, justificativa, topicoId, referencia });
            } else {
              const alts = jan.querySelector("#qe-alts").value.split(/\r?\n/).map((a) => a.trim()).filter(Boolean);
              const gab = parseInt(jan.querySelector("#qe-gab").value, 10);
              const nivel = jan.querySelector("#qe-nivel").value || null;
              if (alts.length < 2) return toast("Informe ao menos 2 alternativas (uma por linha).", "erro");
              if (!gab || gab < 1 || gab > alts.length) return toast(`Gabarito deve ser entre 1 e ${alts.length}.`, "erro");
              store.editarQuestao(id, { enunciado: enun, alternativas: alts, gabarito: gab - 1, justificativa: jan.querySelector("#qe-justif").value.trim(), topicoId, nivel, referencia });
            }
            toast(formato === "ce" ? "Item atualizado." : "Questão atualizada.");
            fechar();
            app.refresh();
          });
        },
      });
    },
    responder: (el) => {
      const qId = el.getAttribute("data-q");
      const escolha = parseInt(el.getAttribute("data-i"), 10);
      const t = store.registrarTentativa({ questaoId: qId, escolha });
      s.refazer.delete(qId);
      if (s.focoAtivo && t) {
        // No foco: registra no placar da sessão e atualiza SÓ o miolo + o placar, no lugar
        // (sem app.refresh, senão o overlay re-anima e "parece recarregar").
        s.focoPlacar[qId] = t.acertou;
        // Sequência de acertos: soma no acerto, zera no erro; guarda a melhor da sessão.
        if (t.acertou) {
          s.focoStreak = (s.focoStreak || 0) + 1;
          if (s.focoStreak > (s.focoMelhorSeq || 0)) s.focoMelhorSeq = s.focoStreak;
        } else {
          s.focoStreak = 0;
        }
        const st2 = store.get();
        const q = st2.questoes.find((x) => x.id === qId);
        const stage = root.querySelector(".fq-stage");
        if (stage && q) stage.innerHTML = focoQuestaoHTML(st2, q, formato, s);
        atualizarPlacarFoco(root, s);
        return;
      }
      // Auditoria F70–F72 (V1): a faixa do resultado, logo abaixo das alternativas, já diz se acertou e que o erro foi
      // para o Caderno; o toast repetia (o erro aparecia três vezes em vermelho). Só avisa se a faixa ficou fora da tela.
      if (t) requestAnimationFrame(() => {
        let faixa = null;
        for (let n = root.querySelector(`[data-q="${CSS.escape(qId)}"]`); n && n !== root && !faixa; n = n.parentElement) faixa = n.querySelector(".feedback");
        const r = faixa && faixa.getBoundingClientRect();
        if (!r || r.bottom > window.innerHeight || r.top < 0) toast(t.acertou ? "Acertou!" : "Errou. Registrado no caderno.", t.acertou ? "ok" : "erro");
      });
    },
    // Modo Foco (só lá: fora dele o clique na alternativa já responde direto, via `responder`
    // acima): clicar SELECIONA — só marca, não registra. Troca de ideia à vontade antes de
    // confirmar. Se a alternativa estava riscada, selecioná-la também desfaz o risco (clicar
    // para escolher uma alternativa que você tinha descartado é, na prática, mudar de ideia).
    // Atualização LOCAL (toggle de classe/atributo nos elementos já no DOM) — chamar
    // atualizarOverlayFoco aqui reconstruía o cabeçalho + placar inteiros a cada clique, o que
    // piscava a tela (o usuário via como "a página recarregando").
    "selecionar-alt": (el) => {
      const qId = el.getAttribute("data-q");
      const i = parseInt(el.getAttribute("data-i"), 10);
      s.focoSelecao = { qId, i };
      const key = `${qId}:${i}`;
      const eraRiscada = s.focoRiscadas.has(key);
      if (eraRiscada) s.focoRiscadas.delete(key);
      const qcard = el.closest(".fq-qcard");
      if (qcard) {
        qcard.querySelectorAll(".fq-qalts .alt-wrap").forEach((wrap) => {
          const alt = wrap.querySelector(".alt");
          if (!alt) return;
          const souEu = alt === el;
          alt.classList.toggle("selected", souEu);
          alt.setAttribute("aria-pressed", souEu ? "true" : "false");
          if (souEu && eraRiscada) {
            alt.classList.remove("riscada");
            const riscarBtn = wrap.querySelector(".alt-riscar");
            if (riscarBtn) { riscarBtn.setAttribute("data-tip", "Riscar esta alternativa"); riscarBtn.setAttribute("aria-label", "Riscar alternativa"); }
          }
        });
        const confirmar = qcard.querySelector(".fq-confirmar");
        if (confirmar) confirmar.hidden = false;
      }
    },
    // Risca/desrisca (tesoura no hover) — puramente visual, não é resposta nem seleção. Também
    // local: só alterna a classe do card e o tip/aria-label do próprio botão.
    "riscar-alt": (el) => {
      const qId = el.getAttribute("data-q");
      const i = el.getAttribute("data-i");
      const key = `${qId}:${i}`;
      const riscada = s.focoRiscadas.has(key);
      if (riscada) s.focoRiscadas.delete(key);
      else s.focoRiscadas.add(key);
      const novaRiscada = !riscada;
      el.closest(".alt-wrap")?.querySelector(".alt")?.classList.toggle("riscada", novaRiscada);
      el.setAttribute("data-tip", novaRiscada ? "Reexibir esta alternativa" : "Riscar esta alternativa");
      el.setAttribute("aria-label", novaRiscada ? "Reexibir alternativa" : "Riscar alternativa");
    },
    // Confirma a seleção pendente: SÓ AQUI a resposta é de fato registrada (clique no botão
    // ou tecla Enter). Reusa a mesma contabilidade de placar/sequência do `responder` acima.
    "confirmar-resposta": (el) => {
      const qId = el.getAttribute("data-q");
      if (!s.focoSelecao || s.focoSelecao.qId !== qId) return;
      const escolha = s.focoSelecao.i;
      s.focoSelecao = null;
      const t = store.registrarTentativa({ questaoId: qId, escolha });
      s.refazer.delete(qId);
      if (t) {
        s.focoPlacar[qId] = t.acertou;
        if (t.acertou) {
          s.focoStreak = (s.focoStreak || 0) + 1;
          if (s.focoStreak > (s.focoMelhorSeq || 0)) s.focoMelhorSeq = s.focoStreak;
        } else {
          s.focoStreak = 0;
        }
      }
      atualizarOverlayFoco(root, store, s, formato); // reconstrói o chrome inteiro (placar incluso)
    },
    // Tópico/tags do cabeçalho: um só toggle esconde a linha inteira (poluição visual);
    // o nome do tópico, quando visível, também expande/recolhe (trunca por padrão). Local:
    // só alterna `hidden` na linha de tags e troca o ícone/tip do próprio botão.
    "foco-tags-toggle": (el) => {
      s.focoTagsOcultas = !s.focoTagsOcultas;
      const tags = el.closest(".fq-tags-bar")?.querySelector(".fq-tags");
      if (tags) tags.hidden = s.focoTagsOcultas;
      el.innerHTML = icone(s.focoTagsOcultas ? "eye" : "eye-off");
      el.setAttribute("data-tip", s.focoTagsOcultas ? "Mostrar tópico/tags" : "Ocultar tópico/tags");
      el.setAttribute("aria-label", s.focoTagsOcultas ? "Mostrar tags" : "Ocultar tags");
    },
    "foco-tag-expandir": (el) => { el.classList.toggle("expandido"); },
    // Motivo do erro em 1 toque (antes era um select). Tocar de novo no mesmo chip
    // desmarca — classificar continua sendo opcional. Redesenha SÓ a linha de chips:
    // um app.refresh() aqui rolaria a página e tiraria o card de baixo do olho.
    "motivo-chip": (el) => {
      const tId = el.getAttribute("data-t");
      const jaEra = el.getAttribute("aria-pressed") === "true";
      const valor = jaEra ? "" : el.getAttribute("data-valor");
      store.setMotivoErro(tId, valor);
      const linha = el.closest(".chips-rapidos");
      if (linha) {
        linha.outerHTML = chipsEscolha({
          rotulo: "Por que errou?",
          opcoes: MOTIVOS,
          valor,
          acao: "motivo-chip",
          nome: "Motivo do erro",
          dados: { t: tId },
        });
      }
    },
    refazer: (el) => {
      s.refazer.add(el.getAttribute("data-q"));
      app.refresh();
    },
    // Desfaz o toque errado. Diferente de "Refazer", que ACRESCENTA uma tentativa e deixa o
    // erro no caderno: aqui a resposta some, como se não tivesse acontecido.
    "desfazer-tentativa": () => {
      const t = store.desfazerUltimaTentativa();
      if (!t) return toast("Não há resposta para desfazer.", "erro");
      s.refazer.delete(t.questaoId); // volta a mostrar as alternativas clicáveis
      toast("Resposta desfeita. A questão voltou a ficar sem resposta.", "ok");
      app.refresh();
    },
    "comentar-ia": async (el) => {
      if (!store.iaDisponivel()) return avisoIA(app, "Comentar o erro");
      const tId = el.getAttribute("data-t");
      const inp = document.getElementById("duv-" + tId); // considera a dúvida digitada mesmo sem clicar "Salvar" antes
      if (inp && inp.value.trim()) store.setDuvida(tId, inp.value.trim());
      const r = await comOcupado(() => store.comentarErroIA(tId), { botao: el, msg: "Analisando o erro com a IA…" });
      if (r === null) return;
      toast(inp && inp.value.trim() ? "A IA respondeu sua dúvida." : "Comentário da IA gerado.");
      // No Modo Foco o render global é suspenso (para o overlay não ser recriado a cada
      // gravação); quem repinta o card é esta chamada. Sem ela, o comentário fica salvo mas
      // invisível até sair do foco.
      if (s.focoAtivo) atualizarOverlayFoco(root, store, s, formato);
    },
    "comentar-questao": async (el) => {
      if (!store.iaDisponivel()) return avisoIA(app, "Comentar a questão");
      const qId = el.getAttribute("data-q");
      const tId = el.getAttribute("data-t"); // no acerto há um campo de dúvida ligado à tentativa
      const inp = tId ? document.getElementById("duv-" + tId) : null;
      const duvida = inp && inp.value.trim() ? inp.value.trim() : "";
      if (duvida && tId) store.setDuvida(tId, duvida);
      const r = await comOcupado(() => store.comentarQuestaoIA(qId, duvida), { botao: el, msg: "A IA está comentando a questão…" });
      if (r === null) return;
      toast(duvida ? "A IA respondeu sua dúvida." : "Comentário gerado.");
      if (s.focoAtivo) atualizarOverlayFoco(root, store, s, formato); // idem: repinta o card no foco
    },
    "del-questao": async (el) => {
      if (await confirmar(formato === "ce" ? "Remover este item?" : "Remover esta questão?")) {
        store.removerQuestao(el.getAttribute("data-q"));
        toast(formato === "ce" ? "Item removido." : "Questão removida.");
      }
    },
  });


  // ===== Modo Foco: teclado + cronômetro vivo (só quando ativo) =====
  if (!s.focoAtivo) return;
  function onKey(e) {
    const chrome = focoChromeKey(e, { root }); // Esc/setas/campo do cronômetro
    if (chrome) return;
    const qcard = root.querySelector(".fq-qcard");
    if (!qcard) return; // tela de conclusão: só o chrome
    if (teclaDoControle(e, root.querySelector(".fq-palco"))) return; // D5: Enter/Espaço do botão focado
    if (qcard.classList.contains("is-answered")) {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); root.querySelector('[data-action="foco-proximo"]')?.click(); }
      else if (e.key === "c" || e.key === "C") { e.preventDefault(); root.querySelector('.fq-qcard [data-action="pr-comentar"]:not([disabled])')?.click(); }
      return;
    }
    // Enter CONFIRMA a seleção pendente (se houver) — as letras só selecionam, não respondem.
    if (e.key === "Enter") {
      const confirmar = root.querySelector('[data-action="confirmar-resposta"]');
      if (confirmar) { e.preventDefault(); confirmar.click(); }
      return;
    }
    // Ainda não respondida: as teclas SELECIONAM (C/E nos itens, A–F na múltipla). Detecta o
    // formato pelo DOM da questão atual (sessão pode ser mista).
    if (root.querySelector(".fq-qalts.ce")) {
      if (e.key === "c" || e.key === "C") { e.preventDefault(); root.querySelector('.fq-qalts [data-action="selecionar-alt"][data-i="0"]')?.click(); }
      else if (e.key === "e" || e.key === "E") { e.preventDefault(); root.querySelector('.fq-qalts [data-action="selecionar-alt"][data-i="1"]')?.click(); }
      return;
    }
    const letraDig = e.key.length === 1 ? e.key.toUpperCase() : "";
    const idx = letraDig >= "A" && letraDig <= "F" ? letraDig.charCodeAt(0) - 65 : undefined;
    if (idx !== undefined) { e.preventDefault(); root.querySelectorAll('.fq-qalts [data-action="selecionar-alt"]')[idx]?.click(); }
  }
  document.addEventListener("keydown", onKey);
  const offTick = ligarTickCrono(root);
  return () => { document.removeEventListener("keydown", onKey); offTick(); };
}

// Formulário de EDIÇÃO (estruturado), específico por formato.
function editFormHTML(st, q, opcoesVincular, formato) {
  const tid = q.topicoId || "";
  const opTop = opcoesVincular.replace(`value="${tid}">`, `value="${tid}" selected>`);
  if (formato === "ce") {
    return `
    <div class="card form-questao">
      <h3>${icone("square-pen")} Editar item C/E</h3>
      <div class="form-row">
        <label class="u-grow-2">Tópico (opcional) <select id="qe-top">${opTop}</select></label>
        <label>Gabarito <select id="qe-ce"><option value="certo" ${q.gabarito === 0 ? "selected" : ""}>Certo</option><option value="errado" ${q.gabarito === 1 ? "selected" : ""}>Errado</option></select></label>
      </div>
      <label>Afirmação <textarea id="qe-enun" rows="2">${esc(q.enunciado)}</textarea></label>
      <label>Justificativa (opcional) <textarea id="qe-justif" rows="2">${esc(q.justificativa || "")}</textarea></label>
      <label>Referência (opcional) <input id="qe-ref" type="text" value="${esc(q.referencia || "")}" placeholder="Ex.: Q12345 · Prova Cebraspe 2023" /></label>
      <div class="form-acoes">
        <button class="btn btn-ghost" data-action="cancelar-edicao">Cancelar</button>
        <button class="btn btn-primary" data-action="salvar-edicao" data-q="${q.id}">Salvar</button>
      </div>
    </div>`;
  }
  return `
    <div class="card form-questao">
      <h3>${icone("square-pen")} Editar questão</h3>
      <div class="form-row">
        <label>Tópico (opcional) <select id="qe-top">${opTop}</select></label>
        <label>Nível <select id="qe-nivel"><option value="">Sem nível</option>${NIVEIS_DIFICULDADE.map(({ v, rot: n }) => `<option ${q.nivel && normalizarDificuldade(q.nivel) === v ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      </div>
      <label>Enunciado <textarea id="qe-enun" rows="2">${esc(q.enunciado)}</textarea></label>
      <label>Alternativas (uma por linha)
        <textarea id="qe-alts" rows="${Math.max(4, q.alternativas.length)}">${esc(q.alternativas.join("\n"))}</textarea>
      </label>
      <label>Justificativa (opcional) <textarea id="qe-justif" rows="2">${esc(q.justificativa || "")}</textarea></label>
      <div class="form-row">
        <label>Nº da alternativa correta <input id="qe-gab" type="number" min="1" max="${q.alternativas.length}" value="${q.gabarito + 1}" /></label>
        <label class="u-grow-2">Referência (opcional) <input id="qe-ref" type="text" value="${esc(q.referencia || "")}" placeholder="Ex.: Q12345 · Prova VUNESP 2023 · art. 1.003 CPC" /></label>
      </div>
      <div class="form-acoes">
        <button class="btn btn-ghost" data-action="cancelar-edicao">Cancelar</button>
        <button class="btn btn-primary" data-action="salvar-edicao" data-q="${q.id}">Salvar</button>
      </div>
    </div>`;
}

function vinculoQuestao(st, q) {
  const t = q.topicoId ? st.topicos.find((x) => x.id === q.topicoId) : null;
  if (t) return nomeTopico(st, t);
  if (q.disciplinaId) {
    const d = st.disciplinas.find((x) => x.id === q.disciplinaId);
    if (d) return d.nome;
  }
  return null;
}

// Id da tentativa que ainda dá para desfazer nesta sessão (a última registrada). Módulo, e não
// parâmetro, porque `questaoHTML` é chamada de vários pontos e só um card por vez a exibe.
let idDesfazivel = null;

function rotuloBadgeNivel(q) {
  if (!q || !q.nivel) return "";
  if (q.geracao && q.geracao.nivelPedido && rotuloDificuldade(q.geracao.nivelPedido) === q.nivel) {
    return `Pedido à IA: ${q.nivel}`;
  }
  return q.nivel;
}

function questaoHTML(st, q, formato, s) {
  const ce = formato === "ce";
  const tentativas = st.tentativas.filter((t) => t.questaoId === q.id);
  const ultima = tentativas[tentativas.length - 1];
  const respondida = ultima && !s.refazer.has(q.id);

  let altsHTML;
  if (ce) {
    if (respondida) {
      altsHTML = `<div class="ce-opcoes">
        ${[0, 1].map((i) => {
          const rotulo = i === 0 ? "Certo" : "Errado";
          const cls = i === q.gabarito ? "ce-opt correta" : i === ultima.escolha ? "ce-opt errada" : "ce-opt";
          const tag = i === q.gabarito ? ` ${icone("check")}` : i === ultima.escolha ? ` ${icone("x")}` : "";
          return `<div class="${cls}">${rotulo}${tag}</div>`;
        }).join("")}
      </div>`;
    } else {
      altsHTML = `<div class="ce-opcoes">
        <button class="btn ce-btn ce-certo" data-action="responder" data-q="${q.id}" data-i="0">Certo</button>
        <button class="btn ce-btn ce-errado" data-action="responder" data-q="${q.id}" data-i="1">Errado</button>
      </div>`;
    }
  } else {
    altsHTML = q.alternativas
      .map((a, i) => {
        if (respondida) {
          const cls = i === q.gabarito ? "alt correta" : i === ultima.escolha ? "alt errada" : "alt";
          const tag = i === q.gabarito ? ` ${icone("check")}` : i === ultima.escolha ? ` ${icone("x")}` : "";
          return altRespondidaHTML(q, i, a, cls, tag);
        }
        return `<button class="alt alt-btn" data-action="responder" data-q="${q.id}" data-i="${i}"><span class="alt-letra">${letra(i)}</span> ${esc(a)}</button>`;
      })
      .join("");
  }

  // Bloco de feedback (após responder) e ações do card (Refazer fica sempre como
  // ação do card, fora do painel de feedback/erro).
  let feedback = "";
  let cardAcoes = "";
  if (respondida) {
    const justif = (q.justificativa ? `<div class="ce-justif"><b>Justificativa:</b> ${esc(q.justificativa)}</div>` : "") + selosIAHTML(q);
    if (ultima.acertou) {
      feedback = `<div class="feedback ok">${icone("check")} Você acertou.</div>${justif}
        ${posRespostaHTML(q, ultima)}`;
      cardAcoes = `
        <div class="questao-rodape">
          <button class="btn btn-ghost btn-sm" data-action="refazer" data-q="${q.id}" data-tip-pos="cima-esq" data-tip="Responder de novo, sem apagar o registro do acerto.">${icone("refresh-cw")} Refazer</button>
          ${ultima && ultima.id === idDesfazivel ? `<button class="btn btn-ghost btn-sm" data-action="desfazer-tentativa" data-tip-pos="cima-esq" data-tip="Apaga esta resposta como se não tivesse acontecido (para o toque errado).">${icone("rotate-ccw")} Não era essa</button>` : ""}
        </div>`;
    } else {
      // Painel "Análise do erro": agrupa o que é relacionado ao erro
      // (feedback ✗, motivo, anotação/dúvida e comentar com IA).
      feedback = `
        <div class="feedback erro">${icone("x")} Resposta incorreta. Salva no Caderno de Erros.</div>${justif}
        ${posRespostaHTML(q, ultima)}`;
      cardAcoes = `
        <div class="questao-rodape">
          <button class="btn btn-ghost btn-sm" data-action="refazer" data-q="${q.id}" data-tip-pos="cima-dir" data-tip="Responder de novo. O erro continua registrado no Caderno de Erros.">${icone("refresh-cw")} Refazer</button>
          ${ultima && ultima.id === idDesfazivel ? `<button class="btn btn-ghost btn-sm" data-action="desfazer-tentativa" data-tip-pos="cima-dir" data-tip="Apaga esta resposta como se não tivesse acontecido. É para o toque errado: Refazer acrescenta uma tentativa nova e mantém o erro no caderno; este apaga a última.">${icone("rotate-ccw")} Não era essa</button>` : ""}
        </div>`;
    }
  }

  return `
    <div class="card questao" data-foco-id="${q.id}">
      <div class="questao-meta">
        ${(() => { const v = vinculoQuestao(st, q); return v ? `<span class="tag-topico">${esc(v)}</span>` : ""; })()}
        ${ce ? `<span class="mini-tag">Certo/Errado</span>` : ""}
        ${q.nivel ? `<span class="nivel-badge nivel-${esc(q.nivel.toLowerCase().replace(/\s+/g, "-"))}">${esc(rotuloBadgeNivel(q))}</span>` : ""}
        ${seloBadge(q.selo, q.fonte)}
        <div class="questao-acoes-meta">
          ${q.referencia ? `<span class="questao-ref-chip" data-tip-pos="cima-dir" data-tip="Referência / numeração de origem.">${icone("paperclip")} ${esc(q.referencia)}</span>` : ""}
          <button class="lnk" data-action="editar" data-q="${q.id}" data-tip-pos="cima-dir" data-tip="Editar.">${icone("square-pen")}</button>
          <button class="lnk lnk-danger" data-action="del-questao" data-q="${q.id}" data-tip-pos="cima-dir" data-tip="Remover.">${icone("x")}</button>
        </div>
      </div>
      <div class="questao-enun">${esc(q.enunciado)}</div>
      <div class="questao-alts">${altsHTML}</div>
      ${feedback}
      ${cardAcoes}
    </div>`;
}

// Peça pós-resposta (Onda 3a, src/pos-resposta.js): a MESMA no modo normal e no foco, e também no Caderno e no
// simulado. Comentar com IA (Resumido | Detalhado), Perguntar à IA (conversa guardada), «Esta questão está
// errada?» e Sua anotação. Substitui o campo único de dúvida, que era pergunta à IA e anotação ao mesmo tempo.
function posRespostaHTML(q, ultima, { foco = false } = {}) {
  return pecaPosResposta(storeTela, q, ultima, { foco });
}

// ===================== MODO FOCO — quiz imersivo de questões =====================
// Reaproveita o shell compartilhado (foco-quiz.js): overlay + aurora + barra (nav ← →,
// placar, cronômetro) + palco animado. O miolo é a questão (enunciado + alternativas +
// correção imediata). Fila = snapshot da lista filtrada; revisitar mostra o resultado
// anterior (sem nova tentativa).
function focoOverlayHTML(st, s, formato, anim = "in") {
  const total = s.focoFila.length;
  const idx = s.focoIdx;
  const fim = idx >= total;
  const q = fim ? null : st.questoes.find((x) => x.id === s.focoFila[idx]);
  const vals = Object.values(s.focoPlacar);
  const acertos = vals.filter((v) => v === true).length;
  const erros = vals.filter((v) => v === false).length;
  const centro = q ? focoQuestaoHTML(st, q, formato, s) : focoConclusaoHTML(acertos, erros, s);
  const rodape = !q
    ? `<kbd>Esc</kbd> sair`
    : q.formato === "ce" // legenda por questão (sessão pode ser mista, ex.: refazer erros)
      ? `<kbd>Esc</kbd> sair · <kbd>←</kbd><kbd>→</kbd> navegar · <kbd>C</kbd> certo · <kbd>E</kbd> errado · <kbd>Enter</kbd> confirma · <kbd>Espaço</kbd> próxima`
      : `<kbd>Esc</kbd> sair · <kbd>←</kbd><kbd>→</kbd> navegar · <kbd>A</kbd> a <kbd>${String.fromCharCode(65 + Math.min(q.alternativas.length, 6) - 1)}</kbd> selecionam · <kbd>Enter</kbd> confirma · <kbd>Espaço</kbd> próxima · <kbd>C</kbd> comentar`;
  return focoShellHTML({
    idx, total, fim: !q, anim,
    placar: { acertos, erros, seq: s.focoStreak || 0 },
    centro, rodape,
    aria: formato === "ce" ? "Modo foco Certo/Errado" : "Modo foco Questões",
  });
}

// Atualiza o overlay do foco NO LUGAR — troca só o CONTEÚDO de .fc-foco, mantendo o próprio
// elemento montado. Se trocássemos o outerHTML, o novo .fc-foco re-dispararia sua animação de
// entrada (animation: fq-fade) e o overlay "piscaria" (parece fechar e reabrir). Só o miolo
// (.fq-stage) tem a transição de fade, sem movimento.
function atualizarOverlayFoco(root, store, s, formato) {
  const foco = root.querySelector(".fc-foco");
  const novoHTML = focoOverlayHTML(store.get(), s, formato, "fade");
  if (!foco) return;
  const tmp = document.createElement("div");
  tmp.innerHTML = novoHTML;
  const novoFoco = tmp.querySelector(".fc-foco");
  if (novoFoco) foco.replaceChildren(...Array.from(novoFoco.childNodes));
  else foco.outerHTML = novoHTML;
}

// Drill "letra da lei": realça na afirmação já respondida o trecho que a banca alterou (vermelho).
function enunTreino(q, respondida) {
  if (respondida && q.treino && q.diff && q.diff.trechoAlterado) {
    const alvo = q.diff.trechoAlterado;
    const i = q.enunciado.toLowerCase().indexOf(alvo.toLowerCase());
    if (i >= 0) {
      return `${esc(q.enunciado.slice(0, i))}<span class="ls-diff-red">${esc(q.enunciado.slice(i, i + alvo.length))}</span>${esc(q.enunciado.slice(i + alvo.length))}`;
    }
  }
  return esc(q.enunciado);
}
// Correção colorida do drill: trecho trocado (vermelho) → texto correto guardado (verde).
// #11: para itens de Lei Seca, mostra também a INCIDÊNCIA (★, quanto cai), o TEXTO INTEGRAL do
// artigo e um botão para ABRIR o artigo na Lei Seca.
function diffTreinoHTML(q, st) {
  if (!q.treino) return "";
  const diff = q.diff && q.diff.trechoOriginal
    ? `<div class="ls-diff"><span class="ls-diff-red">${esc(q.diff.trechoAlterado)}</span> ${icone("arrow-right")} <span class="ls-diff-green">${esc(q.diff.trechoOriginal)}</span> <span class="muted small">(texto correto)</span></div>`
    : `<div class="ls-diff ls-diff-fiel">${icone("check")} Afirmação fiel à letra do texto.</div>`;
  const ind = q.treino.indicacaoId && st ? st.indicacoes.find((i) => i.id === q.treino.indicacaoId) : null;
  if (!ind) return diff;
  const nEstrelas = ind.pqIncidencia == null ? 0 : Math.max(1, Math.min(5, Math.round(ind.pqIncidencia / 20)));
  const estrelas = ind.pqIncidencia != null
    ? `<span class="ce-inc" data-tip="O quanto este artigo cai em prova (incidência).">${Array.from({ length: 5 }, (_, k) => `<span class="${k < nEstrelas ? "on" : ""}">${icone("star")}</span>`).join("")}</span>`
    : "";
  const ref = String(ind.referencia || "").split(",")[0].trim();
  const texto = String(ind.texto || "").replace(/^\s*Art\.?\s*\d+\s*[ºo°]?(?:-[A-Z])?\s*[-–—.:]?\s*/i, "").trim() || ind.texto || "";
  return diff + `<div class="ce-artigo">
      <div class="ce-artigo-h"><b>${esc(ref)}</b>${estrelas}<span class="spacer"></span><button class="lnk" data-action="abrir-artigo-lei" data-id="${ind.id}" data-tip="Abrir este artigo na Lei Seca (com grifos e ações).">${icone("book-open")} Abrir artigo</button></div>
      <div class="ce-artigo-txt">${esc(texto)}</div>
    </div>`;
}

function focoQuestaoHTML(st, q, formato, s) {
  const ce = q.formato === "ce"; // por QUESTÃO (permite sessão mista: refazer erros MC+CE)
  const tentativas = st.tentativas.filter((t) => t.questaoId === q.id);
  const ultima = tentativas[tentativas.length - 1];
  // Respondida (mostra correção) a menos que esteja marcada p/ refazer (aí começa em branco).
  const respondida = !!ultima && !s.refazer.has(q.id);
  const vinc = vinculoQuestao(st, q);
  // Histórico da questão (como no MEI): quantas vezes já tentou e o placar ✓/✗.
  const nTent = tentativas.length;
  const acT = tentativas.filter((t) => t.acertou).length;
  const histChip = nTent
    ? `<span class="fq-tag fq-tag-hist" data-tip="Seu histórico nesta questão (todas as tentativas)">${icone("rotate-ccw")} ${nTent} ${nTent === 1 ? "tentativa" : "tentativas"} · <b class="hist-ok">${icone("check")} ${acT}</b> <b class="hist-err">${icone("x")} ${nTent - acT}</b>${!respondida ? " · nova conta" : ""}</span>`
    : "";

  // Alternativa não respondida ainda: CLICAR SELECIONA (não responde). Riscar (tesoura,
  // aparece no hover) é independente da seleção — só um lembrete visual de "descartei essa",
  // reversível. Confirmar (botão ou Enter) é que efetivamente registra. Sem <kbd> por
  // alternativa: a letra já está no alt-letra/rótulo; a legenda de teclas fica só no rodapé.
  const selAtual = s.focoSelecao && s.focoSelecao.qId === q.id ? s.focoSelecao.i : null;
  const altPendenteHTML = (i, rotuloHTML) => {
    const riscada = s.focoRiscadas.has(`${q.id}:${i}`);
    const selecionada = selAtual === i;
    return `<div class="alt-wrap">
        <button class="alt alt-btn${selecionada ? " selected" : ""}${riscada ? " riscada" : ""}" data-action="selecionar-alt" data-q="${q.id}" data-i="${i}" aria-pressed="${selecionada}">${rotuloHTML}</button>
        <button type="button" class="alt-riscar" data-action="riscar-alt" data-q="${q.id}" data-i="${i}" data-tip="${riscada ? "Reexibir esta alternativa" : "Riscar esta alternativa"}" aria-label="${riscada ? "Reexibir alternativa" : "Riscar alternativa"}">${icone("scissors")}</button>
      </div>`;
  };

  let alts;
  if (ce) {
    alts = [0, 1].map((i) => {
      const rot = i === 0 ? "Certo" : "Errado";
      if (respondida) {
        const cls = i === q.gabarito ? "alt correta" : i === ultima.escolha ? "alt errada" : "alt alt-off";
        const tag = i === q.gabarito ? ` ${icone("check")}` : i === ultima.escolha ? ` ${icone("x")}` : "";
        return `<div class="${cls}">${rot}${tag}</div>`;
      }
      return altPendenteHTML(i, rot);
    }).join("");
  } else {
    alts = q.alternativas.map((a, i) => {
      if (respondida) {
        const cls = i === q.gabarito ? "alt correta" : i === ultima.escolha ? "alt errada" : "alt alt-off";
        const tag = i === q.gabarito ? ` ${icone("check")}` : i === ultima.escolha ? ` ${icone("x")}` : "";
        return altRespondidaHTML(q, i, a, cls, tag);
      }
      return altPendenteHTML(i, `<span class="alt-letra">${letra(i)}</span> <span class="alt-txt">${esc(a)}</span>`);
    }).join("");
  }
  // Sempre no DOM (só oculto por atributo) quando não respondida: selecionar-alt/riscar-alt
  // fazem atualização LOCAL (toggle de classe), sem reconstruir o cabeçalho/placar — reconstruir
  // tudo a cada clique de riscar/selecionar piscava a tela inteira (parecia "recarregar a página").
  const confirmarHTML = respondida
    ? ""
    : `<div class="fq-confirmar"${selAtual === null ? " hidden" : ""}><button class="btn btn-primary" data-action="confirmar-resposta" data-q="${q.id}">${icone("check")} Confirmar resposta</button><span class="muted small">ou tecla Enter</span></div>`;

  let feedback = "";
  if (respondida) {
    const justif = (q.justificativa ? `<div class="ce-justif"><b>Justificativa:</b> ${esc(q.justificativa)}</div>` : "") + selosIAHTML(q);
    feedback = `
      <div class="fq-qfeedback">
        <div class="feedback ${ultima.acertou ? "ok" : "erro"}">${icone(ultima.acertou ? "check" : "x")} ${ultima.acertou ? "Você acertou." : "Resposta incorreta. Salva no Caderno de Erros."}</div>
        ${diffTreinoHTML(q, st)}
        ${justif}
        ${posRespostaHTML(q, ultima, { foco: true })}
        <div class="fq-qia-topo"><span class="fq-qia-dica muted small">→ ou Espaço para a próxima</span></div>
      </div>`;
  }

  // Tags do cabeçalho: ocultáveis por inteiro (botão de olho) e o nome do tópico — que pode
  // ser longo ("Disciplina · Tópico") — trunca com reticências e expande no clique.
  const tagsOcultas = !!s.focoTagsOcultas;
  const tagsHTML = `<div class="fq-tags-bar">
      <div class="fq-tags"${tagsOcultas ? " hidden" : ""}>
        ${vinc ? `<button type="button" class="fq-tag fq-tag-topico" data-action="foco-tag-expandir" data-tip="Clique para expandir/recolher.">${esc(vinc)}</button>` : ""}
        ${ce ? `<span class="fq-tag fq-tag-ce">Certo ou errado?</span>` : ""}
        ${q.nivel ? `<span class="fq-tag">${esc(rotuloBadgeNivel(q))}</span>` : ""}
        ${histChip}
      </div>
      ${vinc || histChip ? `<button type="button" class="fq-tags-toggle" data-action="foco-tags-toggle" data-tip="${tagsOcultas ? "Mostrar tópico/tags" : "Ocultar tópico/tags"}" aria-label="${tagsOcultas ? "Mostrar tags" : "Ocultar tags"}">${icone(tagsOcultas ? "eye" : "eye-off")}</button>` : ""}
    </div>`;

  return `
    <div class="fq-qcard ${respondida ? "is-answered" : ""} ${respondida && (q.comentarioIA || ultima.comentarioIA) ? "fq-qcard--ia" : ""}" data-id="${q.id}">
      <div class="fq-qcol fq-qcol-q">
      ${tagsHTML}
      <div class="fq-qenun">${enunTreino(q, respondida)}</div>
      <div class="fq-qalts ${ce ? "ce" : ""}">${alts}</div>
      ${confirmarHTML}
      ${
        respondida
          ? ""
          : `<div class="fc-atalhos muted small">${icone("keyboard")} ${
              ce
                ? `<b>C</b> certo · <b>E</b> errado · <b>Enter</b> confirma`
                : `teclas <b>A</b> a <b>${String.fromCharCode(65 + Math.min(q.alternativas.length, 6) - 1)}</b> selecionam · <b>Enter</b> confirma`
            }</div>`
      }
      </div>
      ${feedback ? `<div class="fq-qcol fq-qcol-r">${feedback}</div>` : ""}
    </div>`;
}

// Conclusão SENSÍVEL AO DESEMPENHO: 3 faixas de mensagem (≥80% / 50–79% / <50%) e CTA
// primário contextual — com erros, "Refazer as N erradas" (foco só com as erradas DESTA
// sessão); sem erros, "Concluir". Mostra também a melhor sequência de acertos da sessão.
function focoConclusaoHTML(acertos, erros, s) {
  const feitos = acertos + erros;
  const pct = feitos ? Math.round((acertos / feitos) * 100) : 0;
  const melhorSeq = (s && s.focoMelhorSeq) || 0;
  let titulo = "Sessão concluída";
  let msg = `Você resolveu <b>${feitos}</b> ${feitos === 1 ? "questão" : "questões"} neste foco.`;
  if (feitos) {
    if (pct >= 80) {
      titulo = `Mandou bem: ${acertos} de ${feitos} (${pct}%)`;
      msg = erros ? `Só <b>${erros}</b> ${erros === 1 ? "escapou" : "escaparam"}. Dá para zerar agora.` : `Aproveitamento cheio: sessão impecável.`;
    } else if (pct >= 50) {
      titulo = `Bom treino: ${acertos} de ${feitos}`;
      msg = `As <b>${erros}</b> que escaparam já estão prontas para refazer.`;
    } else {
      titulo = `Treino difícil: vamos reconstruir a base?`;
      msg = `Refazer as <b>${erros}</b> erradas agora, com calma, é o caminho mais curto.`;
    }
  }
  return `
    <div class="fq-panel fq-conclusao">
      <div class="fq-check">${icone("check")}</div>
      <h2>${titulo}</h2>
      <p class="muted">${msg}</p>
      ${feitos ? `<div class="fq-conc-placar">
        <div class="fq-conc-item ok"><strong>${acertos}</strong><span>acertos</span></div>
        <div class="fq-conc-item err"><strong>${erros}</strong><span>erros</span></div>
        <div class="fq-conc-item pct"><strong>${pct}%</strong><span>precisão</span></div>
        ${melhorSeq >= 2 ? `<div class="fq-conc-item seq"><strong>${melhorSeq}</strong><span>melhor sequência</span></div>` : ""}
      </div>` : ""}
      <div class="fq-conclusao-acoes">
        ${feitos ? `<button class="btn btn-soft btn-lg" data-action="foco-registrar-tempo" data-tip="Lança o TEMPO desta sessão de prática (as questões já foram contadas uma a uma).">${icone("clock-3")} Registrar tempo</button>` : ""}
        ${erros
          ? `<button class="btn btn-primary btn-lg" data-action="foco-refazer-erradas" data-tip="Nova rodada, em branco, só com as que você errou nesta sessão.">${icone("repeat-2")} Refazer as ${erros} erradas</button>
             <button class="btn btn-ghost btn-lg" data-action="sair-foco">Concluir</button>`
          : `<button class="btn btn-primary btn-lg" data-action="sair-foco">${icone("check")} Concluir</button>`}
      </div>
    </div>`;
}

// Atualiza o placar da sessão no lugar (sem re-render), após responder no foco.
// Também cuida do chip de SEQUÊNCIA (aparece com 3+ acertos seguidos, some ao errar).
function atualizarPlacarFoco(root, s) {
  const vals = Object.values(s.focoPlacar);
  const acertos = vals.filter((v) => v === true).length;
  const erros = vals.filter((v) => v === false).length;
  const feitos = acertos + erros;
  const box = root.querySelector(".fq-placar");
  if (!box) return;
  const ok = box.querySelector(".fq-plc-ok");
  if (ok) ok.innerHTML = `${icone("check")} ${acertos}`;
  const er = box.querySelector(".fq-plc-err");
  if (er) er.innerHTML = `${icone("x")} ${erros}`;
  const pc = box.querySelector(".fq-plc-pct");
  if (pc) pc.textContent = feitos ? Math.round((acertos / feitos) * 100) + "%" : "Sem dado";
  // Chip de streak, no lugar: atualiza o número, insere ao chegar em 3 ou remove ao zerar.
  const seq = s.focoStreak || 0;
  const chip = root.querySelector(".fq-seq");
  if (seq >= 3) {
    if (chip) {
      const n = chip.querySelector(".fq-seq-n");
      if (n) n.textContent = `${seq} seguidas`;
    } else {
      box.insertAdjacentHTML("beforebegin", streakChipHTML(seq));
    }
  } else if (chip) {
    chip.remove();
  }
}

function printQuestoes(st, questoes, formato, comGab = true) {
  if (!questoes.length) return "<p>Nada para imprimir.</p>";
  return questoes
    .map((q, n) => {
      const topico = st.topicos.find((t) => t.id === q.topicoId);
      let corpo;
      if (formato === "ce") {
        corpo = `<div style="margin-top:4px">( ) Certo ( ) Errado${comGab ? ` <span class="gab">(gabarito: ${q.gabarito === 0 ? "Certo" : "Errado"})</span>` : ""}</div>${comGab && q.justificativa ? `<div class="print-meta">${esc(q.justificativa)}</div>` : ""}`;
      } else {
        const alts = q.alternativas.map((a, i) => `${letra(i)} ${esc(a)}${comGab && i === q.gabarito ? ' <span class="gab">(gabarito)</span>' : ""}`).join("<br>");
        corpo = `<div style="margin-top:4px">${alts}</div>`;
      }
      return `<div class="print-item">
        <div><b>${n + 1}.</b> ${esc(q.enunciado)}${q.referencia ? ` <span class="print-meta">[${esc(q.referencia)}]</span>` : ""}</div>
        ${corpo}
        <div class="print-meta">${topico ? esc(nomeTopico(st, topico)) : "sem tópico"}</div>
      </div>`;
    })
    .join("");
}

function letra(i) {
  return String.fromCharCode(65 + i) + ")";
}
function nomeTopico(st, t) {
  const d = st.disciplinas.find((x) => x.id === t.disciplinaId);
  return `${d ? d.nome + " · " : ""}${t.nome}`;
}

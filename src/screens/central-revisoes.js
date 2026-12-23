// Central de Revisões: consolida TODAS as revisões espaçadas (tópicos, resumos, mapas,
// lei/juris) + flashcards (item-lote) num lugar só. É uma VISÃO sobre o estado real
// (store.revisoesConsolidadas()) — sincroniza sozinha: fez a revisão em qualquer tela,
// some daqui; registrou sessão, aparece. Fase 1: ver/filtrar + Iniciar (roteia).
import { bindActions, header, vazio, defMetrica, toast, abrirJanela, confirmar, confetti, campoEscolhaHTML, escolher, escolherData } from "../ui.js";
import { esc, fmtData, todayISO, addDays } from "../util.js";
import { icone } from "../icones.js";
import { numerosCompactos, botaoFoco } from "./pecas-comuns.js";
import { barraControles, faixaMentor } from "./edital-pecas.js";
import { focoShellHTML, bindFocoCrono, focoChromeKey, ligarTickCrono } from "./foco-quiz.js";
import { abrirRegistroSessao } from "../registro-sessao.js";
import { sanitize } from "./resumos.js"; // sanitiza conteudoHTML também na LEITURA (sync/import antigo pode não ter passado pelo save)
import { corpoArtigoLimpo } from "./leiseca/leitor.js"; // limpa o texto do artigo p/ a cloze do foco
import * as crono from "../cronometro.js";
import { agruparRevisoesReta } from "../reta.js";

// Cloze do foco (lei/juris): normaliza (acento/caixa) e renderiza o texto com <input> nas lacunas.
const _clNorm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
function clozeInputsHTML(clean, lac) {
  const ls = [...lac].sort((a, b) => a.idx - b.idx);
  let out = "", pos = 0;
  ls.forEach((l, k) => {
    out += esc(clean.slice(pos, l.idx));
    const w = Math.max(3, Math.min(l.palavra.length, 14));
    out += `<input class="cl-blank" data-k="${k}" data-resp="${esc(l.palavra)}" style="width:${w}ch" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="lacuna ${k + 1}">`;
    pos = l.idx + l.len;
  });
  out += esc(clean.slice(pos));
  return out;
}

// Filtros (persistem entre re-renders da sessão). "" = sem filtro.
let filtroStatus = "pendentes"; // pendentes | todas | atrasada | hoje | proxima | concluidas
let filtroDisc = "";
let filtroTop = "";
let filtroTipo = "";

// Sessão única "Revisar tudo em foco": percorre as revisões vencidas (exceto o lote de
// flashcards, que tem foco próprio) uma a uma — recorde → revele → "Revisei" (concluirRevisao).
let focoRev = { ativo: false, fila: [], idx: 0, revelado: false, feitas: {}, anim: true, fcVenc: 0, celebrou: false };

// Celebra a CONCLUSÃO da fila (confetti) uma única vez por sessão de foco — só quando o
// usuário de fato deu baixa em algo (feitas > 0); re-renders não re-disparam (focoRev.celebrou).
function celebrarConclusaoRev() {
  if (!focoRev.ativo || focoRev.celebrou) return;
  if (focoRev.idx < focoRev.fila.length) return; // ainda há itens na fila
  if (!Object.keys(focoRev.feitas).length) return; // saiu pulando tudo: nada a celebrar
  focoRev.celebrou = true;
  confetti();
}

const TIPO_INFO = {
  topico: { ico: "repeat-2", nome: "Tópico", cor: "#f59e0b" },
  flashcards: { ico: "layers", nome: "Flashcards", cor: "#fbbf24" },
  resumo: { ico: "file-text", nome: "Página do Caderno", cor: "#d97706" },
  mapa: { ico: "network", nome: "Mapa mental", cor: "#d97706" },
  lei: { ico: "scroll-text", nome: "Lei seca", cor: "#8b5cf6" },
  juris: { ico: "scale", nome: "Jurisprudência", cor: "#a855f7" },
};

function quando(it) {
  if (it.status === "atrasada") return `atrasada há ${it.diasAtraso} ${it.diasAtraso === 1 ? "dia" : "dias"}`;
  if (it.status === "hoje") return "ponto ideal: hoje";
  return fmtData(it.proxima);
}

function cardItem(it) {
  const ti = TIPO_INFO[it.tipo] || TIPO_INFO.topico;
  const meta = [ti.nome, it.disciplinaNome && it.disciplinaNome !== "—" ? it.disciplinaNome : null].filter(Boolean).join(" · ");
  // Fase 1: baixa GRADUADA (mesma escala das telas de origem) — o "Concluir" binário
  // achatava tudo em "lembrei" e corrompia o espaçamento de quem tinha esquecido.
  // Ordem das ações: Reprogramar → baixa graduada → REMOVER por último. A lixeira abria a
  // fileira, encostada nos três botões que o aluno toca dezenas de vezes seguidas (e, no
  // celular, num alvo de dedo). Destrutivo por último é o padrão dos tiles de Flashcards.
  const acoes = it.acoes
    ? `<button class="btn btn-ghost btn-sm" data-action="rev-reprogramar" data-id="${it.id}" data-tip="Adiar para outra data">${icone("calendar-days")} Reprogramar</button>
       <span class="rev-grad u-flex-6" role="group" aria-label="Dar baixa: como foi lembrar?">
         <button class="btn-grad bg-esqueci" data-action="rev-concluir" data-id="${it.id}" data-r="esqueci" data-tip="Esqueci: reinicia a curva (volta em 24h)">Esqueci</button>
         <button class="btn-grad bg-lembrei" data-action="rev-concluir" data-id="${it.id}" data-r="lembrei" data-tip="Lembrei: sobe um degrau na escada">Lembrei</button>
         <button class="btn-grad bg-facil" data-action="rev-concluir" data-id="${it.id}" data-r="facil" data-tip="Fácil: sobe dois degraus">Fácil</button>
       </span>
       <button class="rev-remover" data-action="rev-remover" data-id="${it.id}" data-tip="Remover da fila de revisão">${icone("trash-2")}</button>`
    : "";
  return `<div class="rev-item rev-${it.status}" style="--cor:${ti.cor}" data-id="${it.id}">
      <span class="rev-ico">${icone(ti.ico)}</span>
      <div class="rev-corpo">
        <div class="rev-titulo">${esc(it.titulo)}</div>
        <div class="rev-meta">${esc(meta)} <span class="rev-quando rev-q-${it.status}">${quando(it)}</span></div>
      </div>
      <div class="rev-acoes">
        ${acoes}
        <button class="btn btn-ghost btn-sm rev-iniciar" data-action="rev-iniciar" data-id="${it.id}">${icone("play")} Iniciar</button>
      </div>
    </div>`;
}

function secao(titulo, itens, iconeNome, cls, extraHeader = "") {
  if (!itens.length) return "";
  return `<section class="rev-secao ${cls}">
      <h3 class="rev-secao-h">${icone(iconeNome)} ${titulo} <span class="cnt">${itens.length}</span>${extraHeader ? `<span class="rev-secao-sp"></span>${extraHeader}` : ""}</h3>
      <div class="rev-lista">${itens.map(cardItem).join("")}</div>
    </section>`;
}

// Reta final (v0.30d): as revisões vencidas (Atrasadas e Para hoje) em grupos de relevância do
// tópico (Altíssima → Não cai e, no fim, «Sem tópico»: lote de flashcards e revisões sem tópico);
// em cada grupo, a mais atrasada primeiro. Nenhuma some: só muda a ordem.
function secaoReta(titulo, iconeNome, cls, grupos, total, extraHeader, nota) {
  if (!total) return "";
  return `<section class="rev-secao ${cls} rev-sec-reta">
      <h3 class="rev-secao-h">${icone(iconeNome)} ${titulo} <span class="cnt">${total}</span>${extraHeader ? `<span class="rev-secao-sp"></span>${extraHeader}` : ""}</h3>
      ${nota ? `<p class="rev-reta-nota muted small">${icone("flame")} <span>Reta final: em ordem de relevância do tópico e, no mesmo grupo, da mais atrasada para a menos.</span></p>` : ""}
      ${grupos.map((g) => `<h4 class="rev-grupo-h">${esc(g.nome)} <span class="cnt" aria-label="${g.itens.length} ${g.itens.length === 1 ? "revisão" : "revisões"}">${g.itens.length}</span></h4>
      <div class="rev-lista">${g.itens.map(cardItem).join("")}</div>`).join("")}
    </section>`;
}

function cardConcluida(c) {
  const ti = TIPO_INFO[c.tipo] || { ico: "scroll-text", nome: "Lei / juris", cor: "#8b5cf6" };
  return `<div class="rev-item rev-concluida" style="--cor:${ti.cor}">
      <span class="rev-ico rev-ico-ok">${icone("check-check")}</span>
      <div class="rev-corpo">
        <div class="rev-titulo">${esc(c.titulo || ti.nome)}</div>
        <div class="rev-meta">${esc(ti.nome)} · revisado ${esc(fmtData(c.data))}</div>
      </div>
    </div>`;
}

// F74 E9 (§10): faixa do Mentor. Prioridade de hoje, carga de amanhã e, com várias atrasadas, a proposta de
// espalhar pelos próximos dias (só com o OK do aluno, com Desfazer). Sem filtro: olha a fila inteira.
function faixaRevisoes(store) {
  const todas = store.revisoesConsolidadas();
  const atr = todas.filter((i) => i.status === "atrasada" && i.acoes).sort((a, b) => (b.diasAtraso || 0) - (a.diasAtraso || 0));
  const amanha = addDays(todayISO(), 1);
  const nAmanha = todas.filter((i) => i.status === "proxima" && i.proxima === amanha).length;
  const p = atr[0] || todas.find((i) => i.status === "hoje" && i.acoes);
  // Auditoria externa (X14): o que vence hoje vem antes de amanhã; «Amanhã» só quando hoje está em dia.
  const nHoje = todas.filter((i) => i.status === "hoje").length;
  return faixaMentor([
    !p && nHoje ? { tipo: "classificacoes", html: `Hoje: <b>${nHoje}</b> ${nHoje === 1 ? "revisão vence" : "revisões vencem"}.` } : null,
    p ? { tipo: "classificacoes", html: `Comece por <b>${esc(p.titulo || "esta revisão")}</b>${p.status === "atrasada" && p.diasAtraso ? `: atrasada há ${p.diasAtraso} ${p.diasAtraso === 1 ? "dia" : "dias"}` : ": vence hoje"}.`, acoes: `<button type="button" class="btn btn-ghost btn-sm" data-action="rev-iniciar" data-id="${esc(p.id)}">Começar</button>` } : null,
    atr.length >= 3 ? { tipo: "proposta", html: `<b>${atr.length}</b> revisões atrasadas. Quer que eu espalhe pelos próximos 3 dias, as mais antigas primeiro?`, acoes: `<button type="button" class="btn btn-ghost btn-sm" data-action="rev-redistribuir">Redistribuir</button>` } : null,
    nAmanha && !nHoje && !atr.length ? { tipo: "progresso", html: `Amanhã: <b>${nAmanha}</b> ${nAmanha === 1 ? "revisão" : "revisões"}${nAmanha >= 15 ? ". Dia cheio: adiantar algumas hoje alivia." : "."}` } : null,
  ]);
}

export default function renderCentralRevisoes(root, app) {
  const { store } = app;
  const st = store.get();
  // Abertura vinda de outra tela já com um filtro de status aplicado (ex.: o Planejamento
  // aponta para cá quando há revisões atrasadas). Consome o parâmetro para o filtro não
  // voltar a se aplicar sozinho no próximo re-render.
  if (app.params && app.params.status) {
    filtroStatus = app.params.status;
    app.params.status = null;
  }
  const cont = store.revisoesResumoContagem();
  // Fila da sessão única: vencidas (atrasada+hoje) que dão baixa (exclui o lote de flashcards).
  let pendentesFoco = store.revisoesConsolidadas().filter((i) => (i.status === "atrasada" || i.status === "hoje") && i.acoes);
  // Reta final: a sessão em foco segue a mesma ordem da lista (relevância, depois atraso).
  if (store.retaFinal().ativo) {
    const tp = (id) => st.topicos.find((t) => t.id === id);
    const ordem = (status) => agruparRevisoesReta(pendentesFoco.filter((i) => i.status === status), tp).flatMap((g) => g.itens);
    pendentesFoco = [...ordem("atrasada"), ...ordem("hoje")];
  }

  const fcVencidos = store.flashcardsVencidos().length;
  let itens = store.revisoesConsolidadas();
  // Filtros
  if (filtroDisc) itens = itens.filter((i) => i.disciplinaId === filtroDisc);
  if (filtroTop) itens = itens.filter((i) => i.topicoId === filtroTop);
  if (filtroTipo) itens = itens.filter((i) => i.tipo === filtroTipo);
  if (filtroStatus === "pendentes") itens = itens.filter((i) => i.status !== "proxima");
  else if (filtroStatus !== "todas") itens = itens.filter((i) => i.status === filtroStatus);

  const atrasadas = itens.filter((i) => i.status === "atrasada").sort((a, b) => b.diasAtraso - a.diasAtraso);
  // Reta final: a mesma lista, agrupada pela relevância do tópico (ver secaoAtrasadasReta).
  const naReta = store.retaFinal().ativo;
  const topPorId = (id) => st.topicos.find((t) => t.id === id);
  const gruposReta = naReta ? agruparRevisoesReta(atrasadas, topPorId) : null;
  const gruposHojeReta = naReta ? agruparRevisoesReta(itens.filter((i) => i.status === "hoje"), topPorId) : null;
  const hoje = itens.filter((i) => i.status === "hoje");
  const proximas = itens.filter((i) => i.status === "proxima").sort((a, b) => a.proxima.localeCompare(b.proxima));

  // F74 E5: os números são o filtro de situação (os chips saíram); Disciplina, Tópico e Tipo vão na barra comum,
  // com o campo de escolha do app (sem <select> nativo).
  const nomeDisc = filtroDisc ? (st.disciplinas.find((d) => d.id === filtroDisc) || {}).nome || "" : "";
  const nomeTop = filtroTop ? (st.topicos.find((t) => t.id === filtroTop) || {}).nome || "" : "";
  const nomeTipo = filtroTipo ? (TIPO_INFO[filtroTipo] || {}).nome || "" : "";
  const segSit = (v, lbl) => `<button type="button" class="${filtroStatus === v ? "on" : ""}" data-action="rev-status" data-v="${v}" aria-pressed="${filtroStatus === v}">${lbl}</button>`;
  const algumFiltro = filtroDisc || filtroTop || filtroTipo || filtroStatus !== "pendentes";
  const modoConcluidas = filtroStatus === "concluidas";
  const concluidas = store.revisoesConcluidasLog(30);
  const listaVazia = !atrasadas.length && !hoje.length && !proximas.length;

  root.innerHTML = `
    ${header("Central de Revisões", "O que sua memória pede hoje: cada item no ponto ideal da curva do esquecimento.")}
    ${faixaRevisoes(store)}

    ${numerosCompactos([
      { ico: "triangle-alert", num: cont.atrasadas, rot: "Atrasadas", alerta: cont.atrasadas > 0, acao: "rev-num", dados: { v: "atrasada" }, on: filtroStatus === "atrasada", tip: "Mostrar só as atrasadas (de novo: volta às pendentes)" },
      { ico: "calendar-check", num: cont.hoje, rot: "Para hoje", acao: "rev-num", dados: { v: "hoje" }, on: filtroStatus === "hoje", tip: "Mostrar só as de hoje" },
      { ico: "calendar-days", num: cont.proximas7, rot: "Próximos 7 dias", acao: "rev-num", dados: { v: "proxima" }, on: filtroStatus === "proxima", tip: "Mostrar as próximas" },
      { ico: "trending-up", num: cont.taxaConclusao == null ? "" : cont.taxaConclusao + "%", semDado: cont.taxaConclusao == null, rot: "Concluídas (30 dias)", acao: "rev-num", dados: { v: "concluidas" }, on: filtroStatus === "concluidas", tom: cont.taxaConclusao == null ? "" : cont.taxaConclusao >= 70 ? "ok" : cont.taxaConclusao < 50 ? "baixo" : "", tip: "Das revisões que exigiram atenção nos últimos 30 dias (concluídas + ainda atrasadas), quantas você fez. Alto = em dia. Toque para ver a lista das concluídas." },
    ], { rotulo: "Revisões em números", classe: "rev-nums" })}

    ${pendentesFoco.length ? `<div class="rev-foco-cta">
      ${botaoFoco({ rotulo: "Revisar tudo em foco", acao: "rev-foco-tudo", principal: true, n: pendentesFoco.length, tip: "Revise tudo de hoje em sequência, no modo foco. Ao final, emendamos os flashcards." })}
    </div>` : fcVencidos ? `<div class="rev-foco-cta">
      ${botaoFoco({ rotulo: "Revisar tudo em foco", acao: "rev-foco-flashcards", principal: true, n: fcVencidos, tip: "Hoje só vencem flashcards: revise todos em sequência, no modo foco." })}
    </div>` : ""}

    ${barraControles({
      classe: "rev-barra-74",
      esquerda: `<div class="seg seg-sm" role="group" aria-label="Situação">${segSit("pendentes", "Pendentes")}${segSit("todas", "Todas")}</div>`,
      direita: `${campoEscolhaHTML({ acao: "rev-f-disc", rotulo: "Disciplina", texto: nomeDisc, vazio: "Disciplina: todas" })}
        ${campoEscolhaHTML({ acao: "rev-f-top", rotulo: "Tópico", texto: nomeTop, vazio: "Tópico: todos" })}
        ${campoEscolhaHTML({ acao: "rev-f-tipo", rotulo: "Tipo", texto: nomeTipo, vazio: "Tipo: todos" })}
        ${algumFiltro ? `<button class="lnk rev-limpar" data-action="rev-limpar">limpar filtros</button>` : ""}`,
    })}

    ${
      modoConcluidas
        ? concluidas.length
          ? `<section class="rev-secao"><h3 class="rev-secao-h">${icone("check-check")} Concluídas (últimos 30 dias) <span class="cnt">${concluidas.length}</span></h3><div class="rev-lista">${concluidas.map(cardConcluida).join("")}</div></section>`
          : vazio(
              "Nenhuma revisão concluída ainda\nAo concluir revisões aqui (ou fazê-las nas outras telas), elas aparecem neste histórico.",
              `<button class="btn btn-add btn-sm" data-action="rev-status" data-v="pendentes">${icone("calendar-check")} Ver as pendentes</button>`,
              icone("check-check")
            )
        : listaVazia
        // Esta é a tela onde o aluno vem para AGIR: vazia sem uma saída, ela virava um beco.
        // Sem nada agendado, o caminho é registrar o estudo (é o registro que liga a curva de
        // revisão); vazia por filtro, o caminho é limpar o filtro.
        ? cont.total === 0
          ? vazio(
              "Nenhuma revisão agendada\nEstude um tópico e ligue as revisões no registro para começar a alimentar sua repetição espaçada.",
              `<button class="btn btn-add btn-sm" data-action="rev-registrar-estudo">${icone("clipboard-list")} Registrar estudo</button>`,
              icone("calendar-check")
            )
          : vazio(
              "Nada aqui com esses filtros\nAjuste o status ou os filtros acima.",
              `<button class="btn btn-add btn-sm" data-action="rev-limpar">${icone("x")} Limpar filtros</button>`,
              icone("calendar-check")
            )
        : `${(() => {
            const lote = atrasadas.length ? `<button class="btn btn-ghost btn-sm rev-lote" data-action="rev-lote-atrasadas" data-tip="Move todas as atrasadas para hoje">${icone("calendar-check")} Trazer todas para hoje</button>` : "";
            return gruposReta ? secaoReta("Atrasadas", "triangle-alert", "rev-sec-atraso", gruposReta, atrasadas.length, lote, true) : secao("Atrasadas", atrasadas, "triangle-alert", "rev-sec-atraso", lote);
          })()}
           ${gruposHojeReta ? secaoReta("Para hoje", "calendar-check", "rev-sec-hoje", gruposHojeReta, hoje.length, "", !atrasadas.length) : secao("Para hoje", hoje, "calendar-check", "rev-sec-hoje")}
           ${secao("Próximas", proximas, "calendar-days", "rev-sec-prox")}`
    }
    ${focoRev.ativo ? focoRevOverlayHTML(st, focoRev.anim ? "in" : "fade") : ""}`;
  focoRev.anim = false; // só a 1ª aparição anima; re-renders seguintes usam fade
  celebrarConclusaoRev(); // re-render caiu direto na conclusão (guarda interna evita repetir)

  bindActions(root, {
    ...bindFocoCrono({}), // cronômetro do foco (compartilhado)
    "rev-foco-tudo": () => {
      // Enriquece os tópicos com o conteúdo do "reler" (palavras-chave marcadas 🟡 +
      // resumos vinculados) para o reveal ter substância, não só um prompt.
      focoRev.fcVenc = store.flashcardsVencidos().length;
      focoRev.fila = pendentesFoco.map((it) => {
        if (it.tipo === "topico") {
          it._keywords = store.palavrasChaveDoTopico(it.refId);
          it._resumos = st.resumos.filter((r) => r.topicoId === it.refId);
        } else if (it.tipo === "lei" || it.tipo === "juris") {
          // Lei/Juris no foco = Completar a letra (cloze, médio). Precomputa aqui (offline).
          const ind = st.indicacoes.find((x) => x.id === it.refId);
          it._clean = ind ? corpoArtigoLimpo(ind.texto || "") : "";
          it._lac = it._clean ? store.lacunasCloze(it._clean, "medio") : [];
        }
        return it;
      }); // objetos (snapshot estável na sessão)
      focoRev.idx = 0;
      focoRev.revelado = false;
      focoRev.feitas = {};
      focoRev.ativo = focoRev.fila.length > 0;
      focoRev.anim = true;
      focoRev.celebrou = false; // nova sessão → pode celebrar de novo ao concluir
      app.refresh();
    },
    "revelar-rev": () => {
      focoRev.revelado = true;
      atualizarFocoRev(root, store);
    },
    "foco-anterior": () => { if (focoRev.idx > 0) { focoRev.idx--; focoRev.revelado = false; atualizarFocoRev(root, store); } },
    "foco-proximo": () => { if (focoRev.idx < focoRev.fila.length) { focoRev.idx++; focoRev.revelado = false; atualizarFocoRev(root, store); } },
    "rev-foco-concluir": (el) => {
      const id = el.getAttribute("data-id");
      const grau = el.getAttribute("data-r") || "lembrei";
      const dias = store.concluirRevisao(id, el.getAttribute("data-titulo") || "", grau);
      focoRev.feitas[id] = true;
      if (dias != null) toast(grau === "esqueci" ? `Volta ${dias === 1 ? "amanhã" : `em ${dias} dias`} para fixar.` : `Revisada: próxima em ${dias} ${dias === 1 ? "dia" : "dias"}.`, "ok");
      focoRev.idx++;
      focoRev.revelado = false;
      atualizarFocoRev(root, store);
    },
    // Completar (lei/juris): confere as lacunas, revela as certas e AUTO-nota pela pontuação.
    "rev-cloze-conferir": () => {
      const card = root.querySelector(".fq-revcard.fq-cloze"); if (!card) return;
      const blanks = [...card.querySelectorAll(".cl-blank")]; if (!blanks.length) return;
      let ok = 0;
      blanks.forEach((b) => {
        const certo = _clNorm(b.value) === _clNorm(b.getAttribute("data-resp"));
        if (certo) { ok++; b.classList.add("ok"); } else { b.classList.add("errado"); b.value = b.getAttribute("data-resp"); }
        b.setAttribute("readonly", "");
      });
      const total = blanks.length;
      const grau = ok === total ? "facil" : ok >= Math.ceil(total * 0.6) ? "lembrei" : "esqueci";
      focoRev.clozeGrau = grau;
      const sc = card.querySelector(".cl-score");
      if (sc) sc.innerHTML = `<b class="${ok === total ? "cl-full" : ""}">${ok}/${total}</b> ${ok === total ? "corretas. Completou! " + icone("party-popper") : "corretas"}`;
      const acoes = card.querySelector(".fq-rev-acoes");
      if (acoes) acoes.innerHTML = `<span class="rev-cl-grade rev-cl-${grau}">${grau === "esqueci" ? "Esqueci" : grau === "facil" ? "Fácil" : "Lembrei"} · automático</span><button class="btn btn-primary" data-action="rev-cloze-continuar">${icone("arrow-right")} Continuar</button>`;
    },
    "rev-cloze-continuar": () => {
      const it = focoRev.fila[focoRev.idx]; if (!it) return;
      const grau = focoRev.clozeGrau || "lembrei";
      const dias = store.concluirRevisao(it.id, it.titulo, grau);
      focoRev.feitas[it.id] = true;
      if (dias != null) toast(grau === "esqueci" ? `Volta ${dias === 1 ? "amanhã" : `em ${dias} dias`} para fixar.` : `Revisada: próxima em ${dias} ${dias === 1 ? "dia" : "dias"}.`, "ok");
      focoRev.clozeGrau = null;
      focoRev.idx++;
      focoRev.revelado = false;
      atualizarFocoRev(root, store);
    },
    // Fase 1: ao fim da fila da Central, emenda os flashcards vencidos (funil único do dia).
    "rev-foco-flashcards": () => {
      focoRev.ativo = false;
      app.navigate("flashcards", { iniciarFoco: true });
    },
    "rev-foco-pular": () => { focoRev.idx++; focoRev.revelado = false; atualizarFocoRev(root, store); },
    "sair-foco": () => { focoRev.ativo = false; app.refresh(); },
    // Fim do lote: registra o TEMPO da sessão de revisão de uma vez (fase R). Se o cronômetro do
    // foco acumulou tempo (≥1 min), abre no modo cronômetro (captura); senão, modo manual.
    "rev-foco-registrar": () => {
      const temTempo = crono.snapshot().elapsed >= 60;
      focoRev.ativo = false;
      app.refresh();
      abrirRegistroSessao(store, app, { modo: temTempo ? "crono" : "manual", fasePadrao: "R" });
    },
    "rev-status": (el) => { filtroStatus = el.getAttribute("data-v"); app.refresh(); },
    "rev-num": (el) => { const v = el.getAttribute("data-v"); filtroStatus = filtroStatus === v ? "pendentes" : v; app.refresh(); },
    "rev-f-disc": async () => {
      const v = await escolher("Filtrar por disciplina", [{ value: "", label: "Todas" }, ...st.disciplinas.map((d) => ({ value: d.id, label: d.nome }))], { lista: true });
      if (v == null) return;
      filtroDisc = v;
      if (filtroTop && filtroDisc) { const t = st.topicos.find((x) => x.id === filtroTop); if (!t || t.disciplinaId !== filtroDisc) filtroTop = ""; }
      app.refresh();
    },
    "rev-f-top": async () => {
      const tops = st.topicos.filter((t) => !filtroDisc || t.disciplinaId === filtroDisc);
      const v = await escolher("Filtrar por tópico", [{ value: "", label: "Todos" }, ...tops.map((t) => ({ value: t.id, label: t.nome, desc: (st.disciplinas.find((d) => d.id === t.disciplinaId) || {}).nome || "" }))], { lista: true });
      if (v == null) return;
      filtroTop = v; app.refresh();
    },
    "rev-f-tipo": async () => {
      const v = await escolher("Filtrar por tipo", [{ value: "", label: "Todos" }, ...Object.entries(TIPO_INFO).map(([k, x]) => ({ value: k, label: x.nome }))], { lista: true, semBusca: true });
      if (v == null) return;
      filtroTipo = v; app.refresh();
    },
    "rev-limpar": () => { filtroStatus = "pendentes"; filtroDisc = ""; filtroTop = ""; filtroTipo = ""; app.refresh(); },
    // CTA do estado vazio "nenhuma revisão agendada": é o registro da sessão que liga a curva.
    "rev-registrar-estudo": () => abrirRegistroSessao(store, app, { modo: "manual" }),
    "rev-iniciar": (el) => {
      const it = store.revisoesConsolidadas().find((x) => x.id === el.getAttribute("data-id"));
      if (!it) return;
      // Lei/Juris: abre o ESTUDAR travado só naquele dispositivo (revisão ATIVA — Certo/Errado,
      // Completar, etc.), não a releitura passiva do texto nem a aba genérica.
      if ((it.tipo === "lei" || it.tipo === "juris") && it.refId) {
        app.navigate(it.rota, { escopoIndId: it.refId });
        return;
      }
      // Demais tipos: roteia para o fluxo do tipo, apontando ao tópico quando faz sentido.
      const params = it.topicoId ? { topicoId: it.topicoId } : {};
      app.navigate(it.rota, params);
    },
    "rev-concluir": (el) => {
      const it = store.revisoesConsolidadas().find((x) => x.id === el.getAttribute("data-id"));
      if (!it) return;
      const grau = el.getAttribute("data-r") || "lembrei";
      const dias = store.concluirRevisao(it.id, it.titulo, grau);
      if (dias == null) return;
      // Ponte: oferece REGISTRAR O TEMPO da revisão (abre o registro pré-preenchido: tópico + fase R).
      const msg = grau === "esqueci"
        ? `Sem problema: volta ${dias === 1 ? "amanhã" : `em ${dias} dias`} para fixar.`
        : `Revisão concluída: próxima em ${dias} ${dias === 1 ? "dia" : "dias"}.`;
      toast(
        msg,
        "ok",
        it.topicoId ? { acaoLabel: "Registrar tempo", duracao: 6500, onAcao: () => abrirRegistroSessao(store, app, { modo: "manual", fasePadrao: "R", topicoPadrao: it.topicoId }) } : undefined
      );
      app.refresh();
    },
    "rev-reprogramar": (el) => {
      const it = store.revisoesConsolidadas().find((x) => x.id === el.getAttribute("data-id"));
      if (it) abrirReprogramar(store, app, it);
    },
    "rev-remover": async (el) => {
      const it = store.revisoesConsolidadas().find((x) => x.id === el.getAttribute("data-id"));
      if (!it) return;
      if (!(await confirmar(`Remover a revisão de "${it.titulo}" da fila?\n\nO ${it.tipo === "topico" ? "tópico" : it.tipo} em si NÃO é apagado. Só deixa de estar agendado para revisão.`))) return;
      store.removerRevisao(it.id);
      toast("Revisão removida da fila.", "ok");
      app.refresh();
    },
    "rev-redistribuir": async () => {
      if (!(await confirmar("Espalhar as revisões atrasadas pelos próximos 3 dias, começando hoje, as mais antigas primeiro?", { ok: "Redistribuir", perigo: false }))) return;
      const r = store.redistribuirAtrasadas(3);
      if (!r) return toast("Nenhuma atrasada.");
      toast(`${r.n} ${r.n === 1 ? "revisão redistribuída" : "revisões redistribuídas"}: até ${r.porDia} por dia.`, "ok", { duracao: 8000, acaoLabel: "Desfazer", onAcao: () => { store.restaurarDatasRevisao(r.antes); toast("Datas de volta."); app.refresh(); } });
      app.refresh();
    },
    "rev-lote-atrasadas": async () => {
      if (!(await confirmar("Trazer TODAS as revisões atrasadas para hoje?"))) return;
      const n = store.trazerAtrasadasParaHoje();
      toast(n ? `${n} ${n === 1 ? "revisão trazida" : "revisões trazidas"} para hoje.` : "Nenhuma atrasada.", "ok");
      app.refresh();
    },
  });

  // ===== Sessão única em foco: teclado + cronômetro vivo =====
  if (!focoRev.ativo) return;
  // Live-check das lacunas (cloze de lei/juris no foco): verde ao acertar; pula p/ a próxima.
  function onInput(e) {
    const b = e.target.closest && e.target.closest(".cl-blank"); if (!b) return;
    if (_clNorm(b.value) === _clNorm(b.getAttribute("data-resp"))) {
      b.classList.add("ok");
      const nx = b.parentElement.querySelector(".cl-blank:not(.ok)"); nx && nx.focus();
    } else b.classList.remove("ok");
  }
  root.addEventListener("input", onInput);
  function onKey(e) {
    const chrome = focoChromeKey(e, { root }); // Esc/setas/campo do cronômetro
    if (chrome) return;
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return; // digitando (cloze/cronômetro) — não sequestrar teclas
    const card = root.querySelector(".fq-revcard");
    if (!card) return; // conclusão
    // Cloze (lei/juris): Enter confere e, depois, continua. Sem atalhos de nota (a nota é automática).
    if (card.classList.contains("fq-cloze") || card.querySelector('[data-action="rev-cloze-continuar"]')) {
      if (e.key === "Enter") { e.preventDefault(); (root.querySelector('[data-action="rev-cloze-conferir"]') || root.querySelector('[data-action="rev-cloze-continuar"]'))?.click(); }
      return;
    }
    if (!focoRev.revelado && !card.classList.contains("is-feita")) {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); root.querySelector('[data-action="revelar-rev"]')?.click(); }
      return;
    }
    if (e.key === "Enter" || e.key === "2") { e.preventDefault(); root.querySelector('[data-action="rev-foco-concluir"][data-r="lembrei"]')?.click(); }
    else if (e.key === "1") { e.preventDefault(); root.querySelector('[data-action="rev-foco-concluir"][data-r="esqueci"]')?.click(); }
    else if (e.key === "3") { e.preventDefault(); root.querySelector('[data-action="rev-foco-concluir"][data-r="facil"]')?.click(); }
    else if (e.key === " ") { e.preventDefault(); root.querySelector('[data-action="rev-foco-pular"]')?.click(); }
  }
  document.addEventListener("keydown", onKey);
  const offTick = ligarTickCrono(root);
  return () => { document.removeEventListener("keydown", onKey); root.removeEventListener("input", onInput); offTick(); };
}

// Troca o overlay da sessão de revisão no lugar (fade), sem re-render da Central. Troca só o
// CONTEÚDO de .fc-foco (não o elemento), senão ele re-dispara a animação de entrada (fq-fade)
// e o overlay "pisca" (parece fechar e reabrir).
function atualizarFocoRev(root, store) {
  const foco = root.querySelector(".fc-foco");
  focoRev.fcVenc = store.flashcardsVencidos().length; // mantém a oferta de emenda atualizada
  const novoHTML = focoRevOverlayHTML(store.get(), "fade");
  if (!foco) return;
  const tmp = document.createElement("div");
  tmp.innerHTML = novoHTML;
  const novoFoco = tmp.querySelector(".fc-foco");
  if (novoFoco) foco.replaceChildren(...Array.from(novoFoco.childNodes));
  else foco.outerHTML = novoHTML;
  celebrarConclusaoRev(); // acabou de dar baixa no último item → confetti (1x por sessão)
}

// Conteúdo revelado por tipo (o que se tenta recordar). Resumo/lei/juris têm texto;
// tópico/mapa não têm conteúdo compacto → mostram uma confirmação orientada.
function conteudoRevelado(st, it) {
  if (it.tipo === "resumo") {
    const r = st.resumos.find((x) => x.id === it.refId);
    return r && r.conteudoHTML ? `<div class="fq-rev-conteudo">${sanitize(r.conteudoHTML)}</div>` : `<p class="muted">Página sem conteúdo.</p>`;
  }
  if (it.tipo === "lei" || it.tipo === "juris") {
    const ind = st.indicacoes.find((x) => x.id === it.refId);
    return ind ? `<div class="fq-rev-conteudo">${ind.referencia ? `<b>${esc(ind.referencia)}</b><br>` : ""}${esc(ind.texto || "")}</div>` : `<p class="muted">Item não encontrado.</p>`;
  }
  if (it.tipo === "topico") {
    const kws = it._keywords || [];
    const resumos = it._resumos || st.resumos.filter((r) => r.topicoId === it.refId);
    // Prioridade igual à Revisão de Tópicos: palavras-chave marcadas 🟡 > resumo > prompt.
    if (kws.length) {
      return `<div class="fq-rev-conteudo"><p class="muted small">Palavras-chave marcadas neste tópico:</p><ul class="fq-rev-kws">${kws.map((k) => `<li>${esc(k)}</li>`).join("")}</ul></div>`;
    }
    if (resumos.length && resumos[0].conteudoHTML) {
      return `<div class="fq-rev-conteudo">${sanitize(resumos[0].conteudoHTML)}</div>`;
    }
    return `<div class="fq-rev-conteudo"><p>Revise mentalmente o essencial de <b>${esc(it.titulo)}</b>. O que caiu, os pontos-chave e onde você erra.</p><p class="muted small">Dica: marque as palavras-chave (grifo amarelo) ou crie um resumo deste tópico para elas aparecerem aqui.</p></div>`;
  }
  if (it.tipo === "mapa") {
    return `<div class="fq-rev-conteudo"><p>Percorra de cabeça os ramos do mapa <b>${esc(it.titulo)}</b>. Abra a tela de Mapas depois se quiser rever o mapa completo.</p></div>`;
  }
  return `<div class="fq-rev-conteudo"><p>${esc(it.titulo)}</p></div>`;
}

// Card de uma revisão na sessão (recorde → revele → Revisei).
function revCardHTML(st, it, revelado, feita) {
  const ti = TIPO_INFO[it.tipo] || TIPO_INFO.topico;
  const meta = [ti.nome, it.disciplinaNome && it.disciplinaNome !== "—" ? it.disciplinaNome : null].filter(Boolean).join(" · ");
  const tags = `<div class="fq-tags"><span class="fq-tag" style="color:${ti.cor};background:color-mix(in srgb, ${ti.cor} 16%, transparent)">${icone(ti.ico)} ${esc(ti.nome)}</span>${it.disciplinaNome && it.disciplinaNome !== "—" ? `<span class="fq-tag">${esc(it.disciplinaNome)}</span>` : ""}</div>`;
  if (feita) {
    return `<div class="fq-revcard is-feita" data-id="${it.id}">
      ${tags}
      <div class="fq-rev-feita">${icone("check-check")} Revisada nesta sessão</div>
      <div class="fq-rev-titulo-sm">${esc(it.titulo)}</div>
      <div class="fq-rev-acoes"><button class="fq-mostrar" data-action="foco-proximo">${icone("arrow-right")} Continuar</button></div>
    </div>`;
  }
  // Lei/Juris → Completar a letra (cloze, nível médio) com nota AUTOMÁTICA pela pontuação.
  // Texto sem lacunas suficientes cai no recordar→revelar padrão (abaixo).
  if ((it.tipo === "lei" || it.tipo === "juris") && it._lac && it._lac.length) {
    return `<div class="fq-revcard fq-cloze" data-id="${it.id}">
      ${tags}
      <div class="fq-rev-cue">Complete a letra de</div>
      <div class="fq-q fq-q-sm">${esc(it.titulo)}</div>
      <div class="cl-corpo">${clozeInputsHTML(it._clean, it._lac)}</div>
      <div class="cl-score" aria-live="polite"></div>
      <div class="fq-rev-acoes">
        <button class="btn btn-ghost" data-action="rev-foco-pular" data-tip="Não dar baixa agora">Pular</button>
        <button class="btn btn-primary" data-action="rev-cloze-conferir">${icone("check")} Conferir</button>
      </div>
      <div class="fc-atalhos muted small">${icone("keyboard")} Preencha as lacunas · <b>Enter</b> confere · acerto vira a nota</div>
    </div>`;
  }
  if (!revelado) {
    return `<div class="fq-revcard" data-id="${it.id}">
      ${tags}
      <div class="fq-rev-cue">Recorde o essencial de</div>
      <div class="fq-q">${esc(it.titulo)}</div>
      <button class="fq-mostrar" data-action="revelar-rev">${icone("eye")} Revelar</button>
      <div class="fc-atalhos muted small">${icone("keyboard")} <b>Espaço</b> para revelar</div>
    </div>`;
  }
  return `<div class="fq-revcard is-revelada" data-id="${it.id}">
    ${tags}
    ${it.tipo === "lei" || it.tipo === "juris" ? "" : `<div class="fq-rev-titulo-sm">${esc(it.titulo)}</div>`}
    ${conteudoRevelado(st, it)}
    <div class="fq-rev-acoes">
      <button class="btn btn-ghost" data-action="rev-foco-pular" data-tip="Não dar baixa agora (Espaço)">Pular</button>
      <span class="rev-grad u-flex-6" role="group" aria-label="Como foi lembrar?">
        <button class="btn-grad bg-esqueci" data-action="rev-foco-concluir" data-id="${it.id}" data-titulo="${esc(it.titulo)}" data-r="esqueci" data-tip="Reinicia a curva: volta em 24h (tecla 1)">Esqueci</button>
        <button class="btn-grad bg-lembrei" data-action="rev-foco-concluir" data-id="${it.id}" data-titulo="${esc(it.titulo)}" data-r="lembrei" data-tip="Sobe um degrau na escada (tecla 2 ou Enter)">Lembrei</button>
        <button class="btn-grad bg-facil" data-action="rev-foco-concluir" data-id="${it.id}" data-titulo="${esc(it.titulo)}" data-r="facil" data-tip="Sobe dois degraus (tecla 3)">Fácil</button>
      </span>
    </div>
    <div class="fc-atalhos muted small">${icone("keyboard")} <b>1</b> esqueci · <b>2</b>/<b>Enter</b> lembrei · <b>3</b> fácil · <b>Espaço</b> pular</div>
  </div>`;
}

function revConclusaoHTML(feitas, total) {
  const fc = focoRev.fcVenc || 0;
  return `<div class="fq-panel fq-conclusao">
      <div class="fq-check">${icone("check-check")}</div>
      <h2>Revisões em dia</h2>
      <p class="muted">Você concluiu <b>${feitas}</b> de ${total} ${total === 1 ? "revisão" : "revisões"} nesta sessão.</p>
      <div class="fq-conclusao-acoes">
        ${fc ? `<button class="btn btn-primary btn-lg" data-action="rev-foco-flashcards" data-tip="Emenda a revisão de flashcards no modo foco: fecha o dia num funil só.">${icone("layers")} Continuar com ${fc} ${fc === 1 ? "flashcard" : "flashcards"}</button>` : ""}
        ${feitas ? `<button class="btn btn-soft btn-lg" data-action="rev-foco-registrar" data-tip="Lança o tempo desta sessão de revisão (usa o cronômetro do foco).">${icone("clock-3")} Registrar tempo</button>` : ""}
        <button class="btn ${fc ? "btn-ghost" : "btn-primary"} btn-lg" data-action="sair-foco">${icone("check")} Concluir</button>
      </div>
    </div>`;
}

// Overlay da sessão única (shell compartilhado). `focoRev.fila` guarda os OBJETOS da
// revisão (snapshot estável na sessão).
function focoRevOverlayHTML(st, anim = "in") {
  const total = focoRev.fila.length;
  const idx = focoRev.idx;
  const it = idx >= total ? null : focoRev.fila[idx];
  const feitasCount = Object.keys(focoRev.feitas).length;
  const centro = it ? revCardHTML(st, it, focoRev.revelado, !!focoRev.feitas[it.id]) : revConclusaoHTML(feitasCount, total);
  const placarExtra = `<div class="fq-chip fq-revplc" data-tip="Revisadas nesta sessão">${icone("check-check")} <span>${feitasCount}</span>/${total}</div>`;
  const rodape = !it
    ? `<kbd>Esc</kbd> sair`
    : focoRev.feitas[it.id]
      ? `<kbd>Esc</kbd> sair · <kbd>←</kbd><kbd>→</kbd> navegar`
      : focoRev.revelado
        ? `<kbd>Esc</kbd> sair · <kbd>←</kbd><kbd>→</kbd> navegar · <kbd>Enter</kbd> revisei · <kbd>Espaço</kbd> pular`
        : `<kbd>Esc</kbd> sair · <kbd>←</kbd><kbd>→</kbd> navegar · <kbd>Espaço</kbd> revelar`;
  return focoShellHTML({
    idx, total, fim: !it, anim, placar: null, placarExtra, centro, rodape,
    aria: "Revisar tudo em foco",
  });
}

// Modal de reprogramação: atalhos (Hoje/Amanhã/+3d/+1sem) + calendário. Só move a data.
function abrirReprogramar(store, app, it) {
  const hoje = todayISO();
  const atalhos = [
    { d: 0, lbl: "Hoje" },
    { d: 1, lbl: "Amanhã" },
    { d: 3, lbl: "Em 3 dias" },
    { d: 7, lbl: "Em 1 semana" },
  ];
  const corpoHTML = `<div class="rev-repro">
      <div class="rev-repro-atual">${icone("calendar-days")} Programada para <b>${esc(fmtData(it.proxima))}</b></div>
      <div class="rsx-lbl">Nova data</div>
      <div class="rev-repro-chips">
        ${atalhos.map((a) => `<button type="button" class="rev-chip" data-d="${a.d}">${a.lbl}</button>`).join("")}
      </div>
      <div class="rev-repro-cal">Ou escolha no calendário ${campoEscolhaHTML({ acao: "rr-data", rotulo: "Nova data", texto: fmtData(hoje), icone: "calendar-days", id: "rev-repro-data" })}</div>
      <div class="rev-repro-rodape">
        <button class="btn btn-ghost" data-rr-cancelar>Cancelar</button>
        <button class="btn btn-primary" data-rr-ok>Confirmar nova data</button>
      </div>
    </div>`;
  abrirJanela({
    titulo: "Reprogramar revisão",
    corpoHTML,
    aoMontar: (overlay, fechar) => {
      const scope = overlay.querySelector(".mm-corpo");
      // Auditoria externa (X14): o seletor de data do app no lugar do calendário do sistema.
      const campo = scope.querySelector("#rev-repro-data");
      const inp = { _v: hoje, get value() { return this._v; }, set value(v) { this._v = v; const t = campo.querySelector(".campo-escolha-txt"); if (t) t.textContent = fmtData(v); } };
      campo.addEventListener("click", () => {
        escolherData("Nova data da revisão", { atual: inp.value, min: addDays(hoje, -365), limpar: false }).then((v) => {
          if (!v) return;
          inp.value = v;
          scope.querySelectorAll(".rev-chip[data-d]").forEach((x) => x.classList.remove("on"));
        });
      });
      scope.querySelectorAll(".rev-chip[data-d]").forEach((b) =>
        b.addEventListener("click", () => {
          inp.value = addDays(hoje, parseInt(b.getAttribute("data-d"), 10));
          scope.querySelectorAll(".rev-chip[data-d]").forEach((x) => x.classList.remove("on"));
          b.classList.add("on");
        })
      );
      scope.querySelector("[data-rr-cancelar]").addEventListener("click", fechar);
      scope.querySelector("[data-rr-ok]").addEventListener("click", () => {
        const nova = inp.value || hoje;
        store.reprogramarRevisao(it.id, nova);
        toast(`Revisão reprogramada para ${fmtData(nova)}.`, "ok");
        fechar();
        app.refresh();
      });
    },
  });
}

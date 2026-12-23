// Acompanhamento (v0.31). Ordem da tela, decidida com o usuário:
//   1. «O que fazer agora» (até 3 ações com link; junta o antigo «O Mentor notou» e as Sugestões)
//   2. indicadores (cada um leva ao lugar onde se age sobre ele)
//   3. Metas e Revisões · resumo da semana calculado pelo app (explicação por IA opcional)
//   4. Constância, com «Ver mês» (o calendário deixou de ser um bloco à parte)
//   5. blocos temáticos expansíveis, fechados, cada um com um resumo de uma linha visível
//   6. histórico de sessões, com as anotações dentro (filtro «Com anotação»)
// Nenhum controle do sistema: períodos em segmentos, disciplina/tópico pelo campo de escolha do
// app, datas pelo seletor de data do app. SEM "previsão de aprovação" (decisão do plano).
import { abrirDadosConcurso } from "./concurso-dados.js";
import { bindActions, header, vazio, toast, confirmar, focarItem, abrirJanela, imprimir, botaoImprimir, plural, defMetrica, dicaInfo, campoEscolhaHTML, escolher, escolherData, avisoIA } from "../ui.js";
import { esc, fmtTempo, fmtTempoCurto, fmtMin, fmtData, todayISO, daysBetween, diaLocal, LEITURA_MOTIVO, urlSegura, msgErro } from "../util.js";
import { padroesPorDisciplina } from "./erros.js";
import { icone } from "../icones.js";
import { FASES, ORDEM_FASES } from "../ciclo.js";
import { linhaConstanciaMes, progressRing } from "../viz.js";
import { ligarTooltipsGraficos, tipAttrs } from "../chart-tooltip.js";
import { nivelRelevancia } from "../reta.js";
import { linhasResumoSemana, periodoSemana, ONDE } from "../resumo-semana.js";
import { htmlImpressao, SECOES_IMPRESSAO } from "./diagnostico-impressao.js";

let periodoSel = "semana"; // hoje | semana | mes | tudo (v0.31: abre nos últimos 7 dias, com as anotações recentes)
let diaSel = null; // 'yyyy-mm-dd' quando um dia do calendário é clicado
let mesCal = null; // 'yyyy-mm' em exibição no calendário
let calFiltro = "tudo"; // filtro do calendário: "tudo" | "E" (estudo) | "A" (prática) | "R" (revisão)
let desempDisc = ""; // filtro do gráfico "Evolução do desempenho": disciplina (id) — "" = todas
let desempTop = "";  // filtro do gráfico "Evolução do desempenho": tópico (id, contextual à disciplina) — "" = todos
let sessaoSort = { col: "data", dir: "desc" }; // ordenação da tabela de sessões
// Filtros do histórico de sessões. "" = sem filtro.
let sessFiltroDisc = "";
let sessFiltroFase = "";
let sessFiltroTop = "";
let sessFiltroIni = "";
let sessFiltroFim = "";
let sessFiltroObs = ""; // busca por texto na anotação
let sessComAnotacao = false; // só sessões com anotação
let sessComQuestoes = false; // só sessões com questões
let sessFiltrosAbertos = false;
let rolarParaSessoes = false; // ao escolher um dia ou «Na semana», rola até o histórico
const blocosAbertos = new Set(); // blocos expansíveis abertos (sobrevive ao redesenho)
let mesAberto = false; // «Ver mês» da Constância
let kpiAnimou = false; // count-up dos KPIs só na 1ª renderização da sessão
let semanaIA = null; // resposta conferida do «Explicar com IA»
let explicandoSemana = false;
// Onda 6 (seção 8, decisão do usuário): a semana já vem explicada pela IA, uma vez por dia (guardada no store).
let semanaFechada = false; // «Fechar» esconde nesta sessão
let tentouAutoSemana = ""; // dia em que já tentou sozinho (falha não insiste em loop)
let semanaIaInfoAberta = false;
const sessEdit = new Set(); // ids de sessões em edição
const sessDet = new Set(); // ids de sessões com o detalhamento aberto

const LABEL = { hoje: "Hoje", semana: "Últimos 7 dias", mes: "Mês atual", tudo: "Todo o período" };
const SEG_PERIODO = { hoje: "Hoje", semana: "7 dias", mes: "Mês", tudo: "Tudo" };
const SEMANA = ["D", "S", "T", "Q", "Q", "S", "S"];

function pad2(n) {
  return String(n).padStart(2, "0");
}
function haQuantoTempo(iso) {
  if (!iso) return "nunca estudado";
  const n = daysBetween(iso.slice(0, 10), todayISO());
  if (n <= 0) return "hoje";
  if (n === 1) return "ontem";
  return `há ${n} dias`;
}

// Rótulo do intervalo de datas ativo (para chip e título). Sem travessão: usa "a".
function rotuloIntervalo() {
  if (sessFiltroIni && sessFiltroFim) return `${fmtData(sessFiltroIni)} a ${fmtData(sessFiltroFim)}`;
  if (sessFiltroIni) return `desde ${fmtData(sessFiltroIni)}`;
  return `até ${fmtData(sessFiltroFim)}`;
}

// Aplica os filtros do histórico de sessões e ordena.
// Prioridade da data: intervalo (De/Até) > dia (calendário) > período (segmentos).
function filtrarSessoes(store) {
  const todasSessoes = store.sessoesDetalhadas();
  const hoje = todayISO();
  const mesAtual = hoje.slice(0, 7);
  const preds = {
    hoje: (d) => d === hoje,
    semana: (d) => { const n = daysBetween(d, hoje); return n >= 0 && n < 7; },
    mes: (d) => d.slice(0, 7) === mesAtual,
    tudo: () => true,
  };
  let ss, recorte;
  if (sessFiltroIni || sessFiltroFim) {
    ss = todasSessoes.filter((s) => {
      const d = diaLocal(s.data);
      if (sessFiltroIni && d < sessFiltroIni) return false;
      if (sessFiltroFim && d > sessFiltroFim) return false;
      return true;
    });
    recorte = rotuloIntervalo();
  } else if (diaSel) {
    ss = todasSessoes.filter((s) => diaLocal(s.data) === diaSel);
    recorte = fmtData(diaSel);
  } else {
    ss = todasSessoes.filter((s) => preds[periodoSel](diaLocal(s.data)));
    recorte = LABEL[periodoSel];
  }
  if (sessFiltroDisc) ss = ss.filter((s) => s.disciplinaId === sessFiltroDisc);
  if (sessFiltroFase) ss = ss.filter((s) => s.fase === sessFiltroFase);
  if (sessFiltroTop) ss = ss.filter((s) => s.topicoId === sessFiltroTop);
  if (sessComAnotacao) ss = ss.filter((s) => (s.comentario || "").trim());
  if (sessComQuestoes) ss = ss.filter((s) => (s.qAcertos || 0) + (s.qErros || 0) > 0);
  const q = sessFiltroObs.trim().toLowerCase();
  if (q) ss = ss.filter((s) => (s.comentario || "").toLowerCase().includes(q));
  ss = ordenarSessoes(ss, sessaoSort);
  return { todasSessoes, sessoesFiltradas: ss, recorte };
}

function nomeDisc(st, id) { return (st.disciplinas.find((d) => d.id === id) || {}).nome || ""; }
function nomeTop(st, id) { return (st.topicos.find((t) => t.id === id) || {}).nome || ""; }

// Chips dos filtros ativos (com × individual) + "limpar tudo".
function sessChipsHTML(st) {
  const chip = (label, tipo) => `<span class="sess-chip">${esc(label)}<button type="button" class="sess-chip-x" data-action="sess-chip-remover" data-tipo="${tipo}" aria-label="Remover o filtro ${esc(label)}">${icone("x")}</button></span>`;
  const chips = [];
  if (sessFiltroIni || sessFiltroFim) chips.push(chip(rotuloIntervalo(), "data"));
  else if (diaSel) chips.push(chip(fmtData(diaSel), "dia"));
  if (sessFiltroDisc) chips.push(chip(nomeDisc(st, sessFiltroDisc) || "?", "disc"));
  if (sessFiltroTop) chips.push(chip(nomeTop(st, sessFiltroTop) || "?", "top"));
  if (sessFiltroFase) chips.push(chip(FASES[sessFiltroFase].nome, "fase"));
  if (sessComAnotacao) chips.push(chip("Com anotação", "anot"));
  if (sessComQuestoes) chips.push(chip("Com questões", "quest"));
  if (sessFiltroObs.trim()) chips.push(chip(`"${sessFiltroObs.trim()}"`, "obs"));
  if (!chips.length) return "";
  return `<div class="sess-chips">${chips.join("")}<button type="button" class="lnk small sess-limpar" data-action="sess-limpar-tudo">limpar tudo</button></div>`;
}

// Painel de filtros: só componentes do app (campo de escolha, segmentos, seletor de data).
function sessPainelHTML(st) {
  if (!sessFiltrosAbertos) return "";
  const semDisc = !st.disciplinas.length;
  const fases = [["", "Todas"], ...ORDEM_FASES.map((f) => [f, FASES[f].nome])];
  const temFiltro = sessFiltroDisc || sessFiltroFase || sessFiltroTop || sessFiltroIni || sessFiltroFim || sessFiltroObs.trim() || sessComAnotacao || sessComQuestoes || diaSel;
  const tg = (on, acao, rot) => `<button type="button" class="chip-sel${on ? " on" : ""}" data-action="${acao}" aria-pressed="${on}">${on ? icone("check") : ""}${rot}</button>`;
  return `<div class="sess-filtros-painel" role="region" aria-label="Filtros do histórico">
      <div class="sff-head">
        <span class="sff-tit">${icone("list-filter")} Filtros</span>
        ${temFiltro ? `<button type="button" class="sff-limpar" data-action="sess-limpar-tudo">${icone("rotate-ccw")} Limpar filtros</button>` : ""}
      </div>
      <div class="sff-grid">
        <div class="sff-field"><span class="sff-lbl" id="sff-l-disc">Disciplina</span>${semDisc ? `<span class="muted small">sem disciplinas</span>` : campoEscolhaHTML({ acao: "sess-esc-disc", rotulo: "Disciplina", texto: nomeDisc(st, sessFiltroDisc), vazio: "Todas as disciplinas" })}</div>
        <div class="sff-field"><span class="sff-lbl">Tópico</span>${semDisc ? `<span class="muted small">sem tópicos</span>` : campoEscolhaHTML({ acao: "sess-esc-top", rotulo: "Tópico", texto: nomeTop(st, sessFiltroTop), vazio: "Todos os tópicos" })}</div>
        <div class="sff-field"><span class="sff-lbl">De</span>${campoEscolhaHTML({ acao: "sess-esc-ini", rotulo: "Data inicial", texto: sessFiltroIni ? fmtData(sessFiltroIni) : "", vazio: "Qualquer data", icone: "calendar-days" })}</div>
        <div class="sff-field"><span class="sff-lbl">Até</span>${campoEscolhaHTML({ acao: "sess-esc-fim", rotulo: "Data final", texto: sessFiltroFim ? fmtData(sessFiltroFim) : "", vazio: "Qualquer data", icone: "calendar-days" })}</div>
      </div>
      <div class="sff-linha">
        <span class="sff-lbl" id="sff-l-fase">Fase</span>
        <span class="seg seg-sm" role="group" aria-labelledby="sff-l-fase">${fases.map(([v, r]) => `<button type="button" data-action="sess-fase" data-v="${v}" class="${sessFiltroFase === v ? "on" : ""}" aria-pressed="${sessFiltroFase === v}">${r}</button>`).join("")}</span>
      </div>
      <div class="sff-linha">
        <span class="sff-lbl">Mostrar só</span>
        <span class="chips-rapidos">${tg(sessComAnotacao, "sess-anot", "Com anotação")}${tg(sessComQuestoes, "sess-quest", "Com questões")}</span>
      </div>
      <div class="sff-busca">${icone("search")}<input id="sess-busca" type="search" class="sff-busca-input" placeholder="Buscar nas anotações…" aria-label="Buscar nas anotações" value="${esc(sessFiltroObs)}" /></div>
    </div>`;
}

// RISCO POR GRUPO — a forma mais comum de reprovar em concurso grande é o piso de um
// bloco, não a média. Até aqui o app só mostrava a média, o que TRANQUILIZA quem está
// caminhando para o corte: 80% em Civil e 10% em Tributário viram "60%, bom caminho".
//
// Só aparece se o usuário tiver definido grupos E uma regra (Config → Dados & concurso).
// Sem isso não há veredito a dar, e um painel vazio seria só ocupação de tela.
function riscoGrupoHTML(d) {
  if (!d.configurado) return "";
  const abaixo = d.grupos.filter((g) => g.abaixo);
  const semAmostra = d.grupos.filter((g) => !g.suficiente);
  const linhas = d.grupos
    .map((g) => {
      // Sem amostra o grupo não recebe cor de veredito — ele informa o que falta medir.
      if (!g.suficiente) {
        return `<li class="rg-linha rg-medindo">
          <span class="rg-nome">${esc(g.grupo)}</span>
          <span class="rg-num rg-num-fraco">${g.pct === null ? '<span class="sem-dado">Sem dado</span>' : g.pct + "%"}</span>
          <span class="rg-det">${g.total} de ${d.minAmostra} questões · faltam ${g.faltam} para medir</span>
        </li>`;
      }
      // o mínimo é o DAQUELE grupo (pode diferir entre grupos), não um único global
      const alvo = g.min != null ? ` · <span class="rg-alvo">mín. ${g.min}%</span>` : "";
      // peso só aparece quando ALGUM grupo tem peso ≠ 1; senão seria "peso 1" em toda
      // linha, que é enfeite
      const peso = d.temPeso ? ` · <span class="rg-alvo">peso ${g.peso}</span>` : "";
      return `<li class="rg-linha ${g.abaixo ? "rg-abaixo" : "rg-ok"}">
        <span class="rg-nome">${esc(g.grupo)}</span>
        <span class="rg-num">${g.pct}%</span>
        <span class="rg-det">${g.acertos}/${g.total}${alvo}${peso}</span>
      </li>`;
    })
    .join("");

  // DISTÂNCIA, não sentença. A prova é no futuro e este número existe justamente porque
  // muda: "você seria eliminado" afirma um fato sobre um evento que ainda não aconteceu,
  // e transforma diagnóstico em ameaça — que produz evitação, não estudo.
  let frase;
  if (abaixo.length) {
    const pior = [...abaixo].sort((a, b) => b.gap - a.gap)[0];
    frase =
      abaixo.length === 1
        ? `<b>${esc(pior.grupo)}</b> está <b>${pior.gap} ${pior.gap === 1 ? "ponto" : "pontos"}</b> abaixo do mínimo. É o que decide a aprovação antes da média.`
        : `${abaixo.length} grupos estão abaixo do mínimo. O mais distante é <b>${esc(pior.grupo)}</b>, a <b>${pior.gap} pontos</b>: comece por ele.`;
  } else if (d.geralAbaixo) {
    frase = `Nenhum grupo abaixo do mínimo, mas a ${d.notaGeralPonderada ? "nota ponderada" : "média geral"} (${d.notaGeral}%) ainda não alcança os ${d.regra.minGeral}%.`;
  } else if (d.grupos.every((g) => !g.suficiente)) {
    frase = `Ainda sem questões suficientes para medir os grupos.`;
  } else {
    frase = `Nenhum grupo abaixo do mínimo${d.regra.minGeral != null && d.notaGeralSuficiente ? ` e a ${d.notaGeralPonderada ? "nota ponderada" : "média geral"} (${d.notaGeral}%) atende aos ${d.regra.minGeral}%` : ""}.`;
  }
  const ressalva = semAmostra.length && !d.grupos.every((g) => !g.suficiente)
    ? ` <span class="muted">${semAmostra.length === 1 ? "Um grupo ainda não tem" : `${semAmostra.length} grupos ainda não têm`} questões suficientes para medir.</span>`
    : "";
  // Média ponderada: só com peso definido. "Parcial" quando algum grupo ainda não tem
  // amostra — a nota estimada vai mudar, e omitir isso seria vender precisão que não há.
  const pond =
    d.ponderada != null
      ? `<p class="rg-pond">Nota ponderada pelos pesos: <b>${d.ponderada}%</b>${
          d.ponderadaParcial ? ` <span class="muted">(parcial, só com os grupos já medidos)</span>` : ""
        }</p>`
      : "";
  // Pré-edital a regra é referência de um certame passado — informa, não sentencia.
  const nota = d.referencia
    ? `<p class="rg-nota">${icone("circle-help")} Sem data de prova cadastrada: estes mínimos valem como <b>referência</b>, não como a regra do seu certame.</p>`
    : "";
  // O vermelho só acende quando há veredito de verdade: amostra suficiente E grupo
  // abaixo. Alarme que dispara sempre é desligado, e aí não avisa quando importa.
  const alerta = abaixo.length > 0;
  return `<section class="card risco-grupo${alerta ? " rg-alerta" : ""}" data-print="risco">
    <h3>${icone(alerta ? "triangle-alert" : "target")} Desempenho por grupo de matérias</h3>
    <p class="rg-veredito">${frase}${ressalva}</p>
    <ul class="rg-lista">${linhas}</ul>
    ${pond}
    ${nota}
  </section>`;
}


// «O que fazer agora»: os pontos de atenção do app (os mesmos do Hoje e do Mentor), até 3, cada
// um com o link para onde se resolve. Junta o antigo «O Mentor notou» (1 ponto) e as Sugestões.
function agoraHTML(pontos) {
  const top = pontos.slice(0, 3);
  const lista = top.length
    ? `<ol class="agora-lista">${top
        .map(
          (p) => `<li class="agora-item">
            <span class="agora-ico" aria-hidden="true">${icone(p.icone || "arrow-right")}</span>
            <span class="agora-txt">${esc(p.txt)}</span>
            ${p.acao ? `<button type="button" class="lnk agora-ir" data-action="ponto-acao" data-rota="${esc(p.acao.rota)}" data-disc="${esc(p.acao.disc || "")}" data-aba="${esc(p.acao.aba || "")}">${esc(p.acao.label)} ${icone("arrow-right")}</button>` : ""}
          </li>`
        )
        .join("")}</ol>`
    : `<p class="muted small u-m-0">Nada pedindo atenção agora. Siga o plano do dia.</p>`;
  const mais = pontos.length > 3 ? `${pontos.length - 3} ${pontos.length - 3 === 1 ? "outro ponto" : "outros pontos"} no Mentor` : "Ver tudo no Mentor";
  return `<section class="card agora-card" data-print="agora">
    <div class="agora-cab">
      <h2>${icone("compass")} O que fazer agora</h2>
      <button type="button" class="lnk small agora-mentor no-print" data-action="ir-mentor">${mais} ${icone("arrow-right")}</button>
    </div>
    ${lista}
  </section>`;
}

// Indicadores. Cada um tem um link para onde se age sobre ele (o «i» explica a métrica).
function kpisHTML(store, { diag, r, m, kpiAnima }) {
  const st = store.get();
  const discComTop = diag.porDisciplina.filter((l) => l.topicos.length);
  const cob = discComTop.length ? Math.round(discComTop.reduce((a, l) => a + l.cobertura, 0) / discComTop.length) : null;
  // Cobertura dos tópicos de relevância Alta e Altíssima (v0.28): o que mais cai, à parte.
  const altos = st.topicos.filter((t) => ["alta", "altissima"].includes(nivelRelevancia(t)));
  const cobAltos = altos.length ? Math.round((altos.filter((t) => store.topicoCoberto(t)).length / altos.length) * 100) : null;
  const semDado = `<span class="sem-dado">Sem dado</span>`;
  const delta = (atual, anterior, fmt, suf = "") => {
    if (atual == null || anterior == null) return "";
    const d = atual - anterior;
    if (d === 0) return `<span class="sc-delta flat">igual à semana passada</span>`;
    return `<span class="sc-delta ${d > 0 ? "up" : "down"}">${icone(d > 0 ? "trending-up" : "trending-down")} ${d > 0 ? "+" : "−"}${fmt(Math.abs(d))}${suf} <span class="sr-only">em relação à semana passada</span></span>`;
  };
  const ir = (acao, rot, extra = "") => `<button type="button" class="lnk sc-ir no-print" data-action="${acao}"${extra}>${rot} ${icone("arrow-right")}</button>`;
  const reta = r.prova.reta;
  let prova;
  if (!m.dataProva) {
    prova = `<span class="kpi-ico">${icone("calendar-days")}</span><span class="sc-num sc-num-vazio">${semDado}</span><span class="sc-rot">Data da prova</span>${ir("ir-config-prova", "Definir a data")}`;
  } else if (m.diasProva < 0) {
    prova = `<span class="kpi-ico">${icone("calendar-days")}</span><span class="sc-num sc-num-vazio">${semDado}</span><span class="sc-rot">A prova de ${fmtData(m.dataProva)} já passou</span>${ir("ir-config-prova", "Mudar a data")}`;
  } else {
    prova = `<span class="kpi-ico">${icone("calendar-days")}</span><span class="sc-num" ${kpiAnima ? `data-count="${m.diasProva}"` : ""}>${m.diasProva}</span><span class="sc-rot">${m.diasProva === 1 ? "dia" : "dias"} até a prova · ${fmtData(m.dataProva)}</span>${
      reta.ativo ? `<span class="sc-reta">${icone("flame")} ${reta.semanaFinal ? "Semana da prova" : "Reta final"}</span>${ir("ir-reta", "Ver no Planejamento")}` : ""
    }`;
  }
  return `<section class="scorecard acp-kpis stagger" data-print="kpis">
      <div class="sc-pilar">
        <span class="kpi-ico">${icone("list-checks")}</span>
        <span class="sc-num" ${cob === null || !kpiAnima ? "" : `data-count="${cob}" data-suf="%"`}>${cob === null ? semDado : cob + "%"}</span>
        <span class="sc-rot">Cobertura do edital ${defMetrica("cobertura")}</span>
        ${cobAltos != null ? `<span class="sc-sub">relevância alta e altíssima: <b>${cobAltos}%</b></span>` : ""}
        ${ir("ir-edital", "Ver no edital")}
      </div>
      <div class="sc-pilar">
        <span class="kpi-ico">${icone("target")}</span>
        <span class="sc-num ${perfClasse(store, diag.percentGeral)}" ${diag.percentGeral === null || !kpiAnima ? "" : `data-count="${diag.percentGeral}" data-suf="%"`}>${diag.percentGeral === null ? semDado : diag.percentGeral + "%"}</span>
        <span class="sc-rot">Aproveitamento ${defMetrica("aproveitamento")}</span>
        ${delta(r.questoes.total ? r.questoes.pct : null, r.questoes.pctAnterior, (v) => v, " pontos")}
        ${ir("ir-erros", "Ver os erros")}
      </div>
      <div class="sc-pilar">
        <span class="kpi-ico">${icone("clock-3")}</span>
        <span class="sc-num">${fmtTempoCurto(r.tempoSeg)}</span>
        <span class="sc-rot">Nesta semana ${dicaInfo("Tempo em foco desde segunda-feira (a semana do Planejamento). A comparação usa os mesmos dias da semana passada.", { assunto: "o tempo da semana" })}</span>
        ${delta(r.tempoSeg, r.tempoAntSeg, (v) => fmtTempoCurto(v))}
        ${ir("ver-sessoes-semana", "Ver as sessões")}
      </div>
      <div class="sc-prova${reta.ativo ? " sc-prova-reta" : ""}">${prova}</div>
    </section>`;
}

// Metas (o mesmo cálculo do Hoje) + link para ajustá-las.
function metasCompactasHTML(m) {
  const partes = [];
  const parte = (rot, feito, meta) => {
    const pct = Math.round((feito / meta) * 100);
    return `<span class="meta-parte">${rot} <b>${fmtMin(feito)} / ${fmtMin(meta)}</b> <span class="muted">(${pct}%)</span>${pct >= 100 ? ` <span class="meta-tag-ok">${icone("check")} batida</span>` : ""}</span>`;
  };
  if (m.metaDiariaMin) partes.push(parte("Hoje", m.feitoHojeMin, m.metaDiariaMin));
  if (m.metaSemanalMin) partes.push(parte("Semana", m.feitoSemanaMin, m.metaSemanalMin));
  if (m.metaMensalMin) partes.push(parte("Mês", m.feitoMesMin, m.metaMensalMin));
  const corpo = partes.length ? partes.join("") : `<span class="muted">Sem metas definidas.</span>`;
  const disp = m.dispDiariaMin ? `<p class="muted small u-m-0">Disponível: ${fmtMin(m.dispDiariaMin)} por dia${m.dispAteProvaMin != null ? ` · cerca de ${Math.round(m.dispAteProvaMin / 60)}h até a prova` : ""}</p>` : "";
  return `<section class="card metas-card" data-print="metas">
    <div class="acp-card-cab"><h3>${icone("target")} Metas</h3><button type="button" class="lnk small no-print" data-action="ir-config-metas">${partes.length ? "Ajustar" : "Definir metas"} ${icone("arrow-right")}</button></div>
    <div class="metas-itens small">${corpo}</div>
    ${disp}
  </section>`;
}

function revisoesCardHTML(revCont) {
  if (!revCont.total) {
    return `<section class="card rev-resumo-card" data-print="metas">
      <div class="acp-card-cab"><h3>${icone("calendar-check")} Revisões</h3></div>
      <p class="muted small u-m-0">Nenhuma revisão agendada.</p>
    </section>`;
  }
  const taxa = revCont.taxaConclusao;
  return `<section class="card rev-resumo-card ${revCont.atrasadas ? "rev-resumo-alerta" : ""}" data-print="metas">
    <div class="acp-card-cab"><h3>${icone("calendar-check")} Revisões</h3><button type="button" class="lnk small no-print" data-action="ir-central-revisoes">Abrir a central ${icone("arrow-right")}</button></div>
    <div class="rev-resumo-sub small">${revCont.atrasadas ? `<b class="rev-resumo-atraso">${revCont.atrasadas} ${revCont.atrasadas > 1 ? "atrasadas" : "atrasada"}</b> · ` : ""}${revCont.hoje} para hoje · ${revCont.total} agendadas</div>
    <p class="muted small u-m-0">Concluídas nos últimos 30 dias: <b class="rev-resumo-num ${taxa != null && taxa >= 70 ? "ok" : taxa != null && taxa < 50 ? "baixo" : ""}">${taxa == null ? "sem dado" : taxa + "%"}</b></p>
  </section>`;
}

// Resumo da semana (calculado pelo app, funciona sem IA) + «Explicar com IA» opcional.
function semanaCarregandoHTML() {
  return `<div class="acp-semana-ia acp-semana-ia-carregando" role="status" aria-live="polite">
        <div class="acp-semana-ia-cab"><span class="orb orb-xs" aria-hidden="true"></span> <b>A IA está lendo a sua semana…</b></div>
        <div class="skel-doc" aria-hidden="true"><span class="skel skel-ln" style="width:94%"></span><span class="skel skel-ln" style="width:80%"></span><span class="skel skel-ln" style="width:55%"></span></div>
      </div>`;
}
function semanaHTML(r, store) {
  const linhas = linhasResumoSemana(r);
  const res = semanaFechada ? null : semanaIA || (store && store.explicacaoSemanaDoDia());
  const carregando = explicandoSemana && !res && !semanaFechada ? semanaCarregandoHTML() : "";
  const ia = res
    ? `<div class="acp-semana-ia" role="status">
        <div class="acp-semana-ia-cab"><span class="orb orb-xs" aria-hidden="true"></span> <b>Explicação da IA</b><span class="sp"></span><button type="button" class="lnk small no-print" data-action="acp-semana-ia-fechar">Fechar</button></div>
        ${res.comentario ? `<p class="acp-semana-ia-com">${esc(res.comentario)}</p>` : ""}
        ${res.ajustes.length ? `<ol class="acp-semana-ia-ajustes">${res.ajustes.map((a) => `<li><span>${esc(a.texto)}</span><button type="button" class="lnk small no-print" data-action="semana-ir" data-rota="${ONDE[a.onde].rota}">${ONDE[a.onde].label} ${icone("arrow-right")}</button></li>`).join("")}</ol>` : `<p class="muted small u-m-0">A IA não sugeriu ajustes para esta semana.</p>`}
        ${res.descartados ? `<p class="muted small u-m-0">${res.descartados} ${res.descartados === 1 ? "sugestão ficou" : "sugestões ficaram"} de fora (passou de 3 ou veio sem texto).</p>` : ""}
      </div>`
    : "";
  return `<section class="card acp-semana-card" data-print="semana">
    <div class="acp-card-cab">
      <h3>${icone("calendar-days")} Sua semana <span class="muted small acp-semana-datas">${esc(periodoSemana(r)).replace(/ · (\d+º dia de 7)$/, ' · <span class="u-nowrap">$1</span>')}</span></h3>
      <button type="button" class="btn btn-ia btn-sm no-print" data-action="explicar-semana" ${explicandoSemana ? "disabled" : ""}>${icone("sparkles")} ${explicandoSemana ? "Explicando…" : res ? "Explicar de novo" : "Explicar com IA"}</button>
    </div>
    <dl class="acp-semana-lista">${linhas
      .map((l) => `<div class="acp-semana-linha${l.alerta ? " is-alerta" : ""}"><dt>${esc(l.rot)}</dt><dd><span class="acp-semana-val">${esc(l.txt)}</span>${l.det ? `<span class="acp-semana-det">${esc(l.det)}</span>` : ""}${l.semDia ? `<span class="acp-semana-det acp-semana-semdia"><span class="acp-semdia-txt">${esc(l.semDia)}</span><span class="acp-semdia-acao no-print"><span class="acp-semdia-sep" aria-hidden="true">·</span><button type="button" class="lnk small" data-action="ver-avulsas">Ver nas Tarefas avulsas</button></span></span>` : ""}</dd></div>`)
      .join("")}</dl>
    <details class="cad-como-feito acp-semana-ia-recebe no-print" ${semanaIaInfoAberta ? "open" : ""}>
      <summary>${icone("info")} O que a IA recebe?</summary>
      <p>Uma vez por dia, sozinho (e quando você pede de novo), o app envia ao provedor de IA configurado <b>exatamente o que este cartão mostra</b>: o período do título (datas e dia da semana) e as linhas abaixo dele. Nada além disso: nem os dados do seu perfil (nome, e-mail), nem materiais, anotações, tarefas ou enunciados. Os nomes das disciplinas vão como você os escreveu.</p>
      <p>A resposta volta como sugestão: um comentário e até 3 ajustes, cada um com um link para onde você faz a mudança. Nada é gravado nem muda no seu plano.</p>
    </details>
    ${ia}${carregando}
  </section>`;
}

// Bloco expansível temático: linha-cartão com resumo de uma linha visível mesmo fechado.
function blocoHTML({ id, ico, titulo, resumo, corpo, print }) {
  return `<details class="acp-bloco" id="${id}" data-bloco="${id}" data-print="${print}" ${blocosAbertos.has(id) ? "open" : ""}>
    <summary class="acp-bloco-sum">
      <span class="acp-bloco-ico" aria-hidden="true">${icone(ico)}</span>
      <span class="acp-bloco-txt"><span class="acp-bloco-tit">${titulo}</span><span class="acp-bloco-res">${resumo}</span></span>
      <span class="acp-bloco-seta" aria-hidden="true">${icone("chevron-right")}</span>
    </summary>
    <div class="acp-bloco-corpo">${corpo}</div>
  </details>`;
}

// Segmentos do período do gráfico (7 · 14 · 30 · 90 dias).
function segDias(atual) {
  return `<span class="seg seg-sm seg-linha" role="group" aria-label="Período do gráfico">${[7, 14, 30, 90]
    .map((n) => `<button type="button" data-action="hist-periodo" data-v="${n}" class="${atual === n ? "on" : ""}" aria-pressed="${atual === n}">${n} dias</button>`)
    .join("")}</span>`;
}

export default function renderDiagnostico(root, app) {
  const { store } = app;
  const st = store.get();
  const diag = store.diagnostico();
  // Padrão 7 dias. Escolhas feitas a partir da v0.31 gravam histPeriodoEscolhido e valem sempre.
  // Antes só o número era gravado: um 14 sem a marca pode ser o padrão antigo OU uma escolha
  // manual — não há como distinguir —, e os dois passam a 7 (decisão aprovada). 30 e 90 salvos
  // nunca foram padrão, então são escolhas e continuam.
  const histSalvo = Number(st.config.histPeriodo);
  const histPeriodo = [7, 14, 30, 90].includes(histSalvo) && (st.config.histPeriodoEscolhido || histSalvo !== 14) ? histSalvo : 7;
  const hist = store.historico(histPeriodo);
  const ofens = store.ofensiva();
  const r = store.resumoSemana();
  const m = store.metas();
  if (!mesCal) mesCal = todayISO().slice(0, 7);
  // Deep-link de uma sessão específica (vindo do Dossiê): mostra todo o período,
  // limpa filtros, abre o histórico e rola até a linha dela.
  let focoSess = null;
  if (app.params && app.params.focoSessaoId) {
    focoSess = app.params.focoSessaoId;
    app.params.focoSessaoId = null;
    limparFiltros();
    periodoSel = "tudo";
    blocosAbertos.add("acp-sessoes");
  }

  const { todasSessoes, sessoesFiltradas, recorte } = filtrarSessoes(store);
  const nFiltros = (sessFiltroIni || sessFiltroFim || diaSel ? 1 : 0) + (sessFiltroDisc ? 1 : 0) + (sessFiltroFase ? 1 : 0) + (sessFiltroTop ? 1 : 0) + (sessFiltroObs.trim() ? 1 : 0) + (sessComAnotacao ? 1 : 0) + (sessComQuestoes ? 1 : 0);
  const pontos = store.pontosAtencao();
  const revCont = store.revisoesResumoContagem();
  const kpiAnima = !kpiAnimou;
  kpiAnimou = true;

  // ----- resumos de uma linha dos blocos -----
  const resEvolucao = `${fmtTempoCurto(r.tempoSeg)} nesta semana${r.metaSemanalMin ? ` · ritmo ${Math.round((r.tempoSeg / 60 / r.metaSemanalMin) * 100)}% da meta` : ` · ${plural(r.sessoes, "sessão", "sessões")}`}`;
  const comQ = diag.porDisciplina.filter((l) => l.percentAcerto !== null).sort((a, b) => a.percentAcerto - b.percentAcerto);
  const resDisc = !diag.porDisciplina.length ? "nenhuma disciplina ainda" : comQ.length ? `pior: ${esc(comQ[0].disciplina.nome)} ${comQ[0].percentAcerto}%` : `${plural(diag.porDisciplina.length, "disciplina", "disciplinas")} · sem questões ainda`;
  const rel = store.questoesRelatorio();
  const esf = store.esforcoPorTipo();
  const resBanca = rel && rel.total ? `${plural(rel.total, "questão", "questões")}${rel.porFormato.mc.total ? ` · Múltipla escolha ${rel.porFormato.mc.percent}%` : ""}${rel.porFormato.ce.total ? ` · Certo/errado ${rel.porFormato.ce.percent}%` : ""}` : esf && (esf.paginas || esf.videoMin) ? `${esf.paginas} páginas · ${esf.videoMin} min de vídeo` : "sem questões nem materiais registrados";
  const fcRel = store.flashcardsRelatorio();
  const comp = store.comportamentoHorario();
  const temHorario = comp && comp.total && comp.melhorFaixaIdx != null;
  const resSess = `${plural(todasSessoes.length, "sessão registrada", "sessões registradas")}${todasSessoes.some((s) => (s.comentario || "").trim()) ? ` · ${todasSessoes.filter((s) => (s.comentario || "").trim()).length} com anotação` : ""}`;

  const blocos = [
    blocoHTML({ id: "acp-evolucao", ico: "trending-up", titulo: "Evolução", resumo: resEvolucao, print: "evolucao", corpo: evolucaoHTML(store, st, hist, histPeriodo, m) }),
    blocoHTML({
      id: "acp-disciplinas", ico: "library", titulo: "Por disciplina", resumo: resDisc, print: "disciplinas",
      corpo: diag.porDisciplina.length
        ? `<div class="disc-grid">${diag.porDisciplina.map((l) => cardDisciplina(l, store)).join("")}</div>
           <p class="diag-totais muted small">${plural(diag.totalTentativas, "questão resolvida", "questões resolvidas")} no total · ${fmtTempo(diag.tempoTotalSeg)} em foco.<span class="no-print"> Toque numa disciplina para abrir o painel dela.</span></p>
           ${pontosFracosHTML(store, diag.porDisciplina)}`
        : vazio("Nenhuma disciplina ainda\nCadastre disciplinas e tópicos no Edital para acompanhar o desempenho.", "", icone("library")),
    }),
    blocoHTML({ id: "acp-banca", ico: "clipboard-list", titulo: "Banca e volume", resumo: resBanca, print: "banca", corpo: `${blocoPorBanca(store, rel)}${volumeHTML(esf)}` }),
    fcRel && fcRel.total ? blocoHTML({ id: "acp-flash", ico: "repeat-2", titulo: "Flashcards", resumo: `${plural(fcRel.total, "cartão", "cartões")} · ${fcRel.vencidos} ${fcRel.vencidos === 1 ? "vencido" : "vencidos"} hoje`, print: "flashcards", corpo: blocoFlashcards(store) }) : "",
    temHorario ? blocoHTML({ id: "acp-comport", ico: "clock-3", titulo: "Comportamento", resumo: `você rende mais: ${DIAS_LBL[comp.melhorDiaIdx]} · ${FAIXAS_LBL[comp.melhorFaixaIdx].toLowerCase()}`, print: "comport", corpo: `<p class="muted small u-m-0 u-mb-8">Quando você estuda mais, por dia da semana e faixa do dia.</p><div class="comport-heat">${heatmapHorario(comp)}</div>` }) : "",
    blocoHTML({
      id: "acp-sessoes", ico: "clock-3", titulo: "Histórico de sessões", resumo: resSess, print: "sessoes",
      corpo: sessoesHTML(st, { todasSessoes, sessoesFiltradas, recorte, nFiltros }),
    }),
  ].join("");

  root.innerHTML = `
    ${header("Acompanhamento", "Sua evolução, num relance.", botaoImprimir())}
    ${agoraHTML(pontos)}
    ${riscoGrupoHTML(store.desempenhoPorGrupo())}
    ${kpisHTML(store, { diag, r, m, kpiAnima })}
    <div class="acp-par">
      ${metasCompactasHTML(m)}
      ${revisoesCardHTML(revCont)}
    </div>
    ${semanaHTML(r, store)}
    <section class="card constancia-card" data-print="constancia">
      <div class="acp-card-cab">
        <h3>${icone("flame")} Constância ${defMetrica("constancia")}</h3>
        <span class="chip chip-count constancia-seq">${ofensivaTexto(ofens)}</span>
      </div>
      ${linhaConstanciaMes(st.sessoes, { folgaDias: st.config.diasFolga || [] })}
      <div class="constancia-pe no-print">
        <span class="muted small">${mesAberto ? "Selecione um dia para ver as sessões dele." : "Cada quadrado é um dia deste mês."}</span>
        <button type="button" class="lnk small" data-action="ver-mes" aria-expanded="${mesAberto}" aria-controls="cal-container">${mesAberto ? "Fechar o mês" : "Ver mês"} ${icone(mesAberto ? "chevron-up" : "chevron-down")}</button>
      </div>
      ${mesAberto ? `<div id="cal-container" class="constancia-mes">${calendarioHTML(store)}</div>` : ""}
    </section>
    <div class="acp-blocos">${blocos}</div>`;

  focarItem(root, focoSess);

  if (rolarParaSessoes) {
    rolarParaSessoes = false;
    const ir = () => {
      const sec = root.querySelector("#acp-sessoes");
      if (!sec) return;
      sec.scrollIntoView({ behavior: "smooth", block: "start" });
      sec.classList.remove("flash-destaque");
      void sec.offsetWidth;
      sec.classList.add("flash-destaque");
    };
    requestAnimationFrame(() => requestAnimationFrame(ir));
    setTimeout(ir, 160);
  }

  ligarTooltipsGraficos(root);

  const abrirHistorico = () => { blocosAbertos.add("acp-sessoes"); rolarParaSessoes = true; };
  const desempFiltro = () => (desempTop ? { topicoId: desempTop } : desempDisc ? { disciplinaId: desempDisc } : null);

  // Onda 6: sem explicação de hoje, a IA lê a semana sozinha (uma tentativa por dia; falha fica em silêncio, o
  // botão continua). Desligável junto com a análise automática do Mentor, em Configurações › IA.
  if (!semanaFechada && !semanaIA && !explicandoSemana && tentouAutoSemana !== todayISO() && store.iaDisponivel()
      && st.config.mentorAutoSemanal !== false && !store.explicacaoSemanaDoDia() && root.querySelector(".acp-semana-card")) {
    tentouAutoSemana = todayISO();
    explicandoSemana = true;
    setTimeout(() => {
      store.explicarSemanaIA().then((r) => { semanaIA = r; }).catch(() => {}).finally(() => { explicandoSemana = false; app.refresh(); });
    }, 0);
    const cab = root.querySelector(".acp-semana-card");
    if (cab && !cab.querySelector(".acp-semana-ia-carregando")) cab.insertAdjacentHTML("beforeend", semanaCarregandoHTML());
    const bt = cab && cab.querySelector('[data-action="explicar-semana"]');
    if (bt) { bt.disabled = true; bt.innerHTML = `${icone("sparkles")} Explicando…`; }
  }
  bindActions(root, {
    "ponto-acao": (el) => {
      const params = {};
      if (el.getAttribute("data-disc")) params.focoDisciplinaId = el.getAttribute("data-disc");
      if (el.getAttribute("data-aba")) params.aba = el.getAttribute("data-aba");
      app.navigate(el.getAttribute("data-rota"), params);
    },
    "ir-mentor": () => app.navigate("mentor"),
    "ir-edital": () => app.navigate("edital"),
    "ir-erros": () => app.navigate("erros"),
    "ir-erros-disc": (el) => app.navigate("erros", { disciplinaId: el.getAttribute("data-id") }),
    "ir-reta": () => app.navigate("planejamento", { focoReta: true }),
    // Decisão de 23/12/2026: a data da prova mora nos dados do concurso.
    "ir-config-prova": () => abrirDadosConcurso(app, { foco: "dataProva" }),
    "ir-config-metas": () => app.navigate("config", { aba: "estudo", focoCampo: "cfg-meta-dia-h" }),
    "ir-central-revisoes": () => app.navigate("revisoes"),
    "ir-flashcards-venc": () => app.navigate("flashcards"),
    "ver-sessoes-semana": () => {
      limparFiltros();
      periodoSel = "semana";
      abrirHistorico();
      app.refresh();
    },
    "ver-mes": () => {
      mesAberto = !mesAberto;
      app.refresh();
    },
    "explicar-semana": async () => {
      if (explicandoSemana) return;
      if (!store.iaDisponivel()) return avisoIA(app, "A explicação da semana");
      explicandoSemana = true; semanaFechada = false;
      app.refresh();
      try {
        semanaIA = await store.explicarSemanaIA();
      } catch (e) {
        toast(msgErro(e, "Não consegui explicar agora. Verifique a conexão e tente de novo em instantes."), "erro");
      }
      explicandoSemana = false;
      app.refresh();
    },
    "acp-semana-ia-fechar": () => { semanaIA = null; semanaFechada = true; app.refresh(); },
    "semana-ir": (el) => app.navigate(el.getAttribute("data-rota")),
    // Abre o Planejamento já na Lista (avulsas), onde se dá dia às pendentes.
    "ver-avulsas": () => app.navigate("planejamento", { verAvulsas: true }),
    "hist-periodo": (el) => {
      store.setConfig({ histPeriodo: Number(el.getAttribute("data-v")) || 7, histPeriodoEscolhido: true });
    },
    "desemp-esc-disc": async () => {
      const opc = [{ label: "Todas as disciplinas", value: "" }, ...st.disciplinas.map((d) => ({ label: d.nome, value: d.id }))];
      const v = await escolher("Evolução do desempenho: disciplina", opc, { lista: true, compacto: true });
      if (v === null) return;
      desempDisc = v;
      desempTop = "";
      app.refresh();
    },
    "desemp-esc-top": async () => {
      const opc = [{ label: "Todos os tópicos", value: "" }, ...st.topicos.filter((t) => t.disciplinaId === desempDisc).map((t) => ({ label: t.nome, value: t.id }))];
      const v = await escolher("Evolução do desempenho: tópico", opc, { lista: true, compacto: true });
      if (v === null) return;
      desempTop = v;
      app.refresh();
    },
    "ampliar-hist": () => abrirJanela({
      titulo: `Tempo em foco (últimos ${histPeriodo} dias)`,
      semTelaCheia: true,
      corpoHTML: `<div class="grafico-ampliado">${graficoHistorico(store.historico(histPeriodo).porDia, histPeriodo)}</div>`,
      aoMontar: (ov) => ligarTooltipsGraficos(ov),
    }),
    "ampliar-horas": () => abrirJanela({
      titulo: "Ritmo semanal",
      semTelaCheia: true,
      corpoHTML: `<div class="grafico-ampliado">${graficoHorasSemana(store.tempoPorSemana(8), store.metas().metaSemanalMin)}</div>`,
      aoMontar: (ov) => ligarTooltipsGraficos(ov),
    }),
    "ampliar-pizza": () => abrirJanela({
      titulo: "Para onde vai seu tempo",
      semTelaCheia: true,
      corpoHTML: `<div class="grafico-ampliado grafico-centro">${graficoTempoPizza(store.historico(histPeriodo).tempoFase)}</div>`,
      aoMontar: (ov) => ligarTooltipsGraficos(ov),
    }),
    "ampliar-acuracia": () => abrirJanela({
      titulo: "Evolução do desempenho",
      semTelaCheia: true,
      corpoHTML: `<div class="grafico-ampliado">${graficoAcuraciaSemanal(store.acuraciaPorSemana(12, desempFiltro()))}</div>`,
      aoMontar: (ov) => ligarTooltipsGraficos(ov),
    }),
    // Impressão por seções, sem sobreposição: cada seção da lista aparece uma vez no papel.
    imprimir: () => {
      const itens = SECOES_IMPRESSAO.filter((s) => s.tem({ store, pontos, fcRel, temHorario, todasSessoes }))
        .map((s) => `<label class="escolha-item escolha-check imp-sec"><input type="checkbox" class="imp-chk" value="${s.key}" checked /><span class="escolha-item-txt">${esc(s.label)}${s.desc ? `<span class="escolha-item-desc">${esc(s.desc)}</span>` : ""}</span></label>`)
        .join("");
      abrirJanela({
        titulo: "Imprimir acompanhamento",
        semTelaCheia: true,
        tamanho: "md",
        corpoHTML: `
          <p class="muted small u-m-0 u-mb-8">Escolha o que vai para o papel. Cada seção sai uma vez, sem botões nem filtros.</p>
          <div class="imp-lista">${itens}</div>
          <div class="barra-acoes u-mt-16">
            <button type="button" class="btn btn-ghost btn-sm imp-toggle">Marcar ou desmarcar todas</button>
            <span class="spacer"></span>
            <button type="button" class="btn btn-primary btn-sm imp-go">${icone("printer")} Imprimir</button>
          </div>`,
        aoMontar: (overlay, fechar) => {
          overlay.querySelector(".imp-toggle").addEventListener("click", () => {
            const chks = [...overlay.querySelectorAll(".imp-chk")];
            const todos = chks.every((c) => c.checked);
            chks.forEach((c) => (c.checked = !todos));
          });
          overlay.querySelector(".imp-go").addEventListener("click", () => {
            const escolhidas = [...overlay.querySelectorAll(".imp-chk:checked")].map((c) => c.value);
            if (!escolhidas.length) return toast("Selecione ao menos uma seção.", "erro");
            // Mede as cores dos gráficos já no tema claro (o papel é branco); imprimir() volta ao
            // tema do usuário no fim.
            const temaOriginal = document.documentElement.getAttribute("data-tema");
            document.documentElement.setAttribute("data-tema", "claro");
            imprimir("Acompanhamento", htmlImpressao(root, escolhidas), { cls: "pa-acomp", temaOriginal });
            fechar();
          });
        },
      });
    },
    "disc-painel": (el) => app.navigate("edital", { dossieDiscId: el.getAttribute("data-id") }),
    periodo: (el) => {
      periodoSel = el.getAttribute("data-p");
      diaSel = null;
      sessFiltroIni = "";
      sessFiltroFim = "";
      app.refresh();
    },
    "limpar-dia": () => {
      diaSel = null;
      app.refresh();
    },
    "mes-prev": () => { mesCal = deslocaMes(mesCal, -1); rerenderCal(root, store); },
    "mes-next": () => { mesCal = deslocaMes(mesCal, 1); rerenderCal(root, store); },
    "mes-hoje": () => { mesCal = todayISO().slice(0, 7); rerenderCal(root, store); },
    "cal-filtro": (el) => { const f = el.getAttribute("data-f") || "tudo"; calFiltro = calFiltro === f ? "tudo" : f; rerenderCal(root, store); },
    dia: (el) => {
      const d = el.getAttribute("data-dia");
      diaSel = diaSel === d ? null : d;
      sessFiltroIni = "";
      sessFiltroFim = "";
      if (diaSel) abrirHistorico();
      app.refresh();
    },
    "sort-sessao": (el) => {
      const col = el.getAttribute("data-col");
      if (sessaoSort.col === col) sessaoSort.dir = sessaoSort.dir === "asc" ? "desc" : "asc";
      else sessaoSort = { col, dir: col === "data" || col === "tempo" || col === "questoes" ? "desc" : "asc" };
      app.refresh();
    },
    "toggle-sess-det": (el) => {
      const id = el.getAttribute("data-id");
      if (sessDet.has(id)) sessDet.delete(id);
      else sessDet.add(id);
      app.refresh();
    },
    "edit-sessao": (el) => {
      sessEdit.add(el.getAttribute("data-id"));
      app.refresh();
    },
    "cancelar-sessao": (el) => {
      sessEdit.delete(el.getAttribute("data-id"));
      app.refresh();
    },
    "salvar-sessao": (el) => {
      const id = el.getAttribute("data-id");
      const data = root.querySelector(`.se-data[data-id="${id}"]`)?.value || null;
      const fase = root.querySelector(`.se-fase[data-id="${id}"]`)?.value;
      const topicoId = root.querySelector(`.se-top[data-id="${id}"]`)?.value || null;
      const aulaId = root.querySelector(`.se-aula[data-id="${id}"]`)?.value || null;
      const min = parseInt(root.querySelector(`.se-min[data-id="${id}"]`)?.value, 10) || 0;
      const pini = parseInt(root.querySelector(`.se-pini[data-id="${id}"]`)?.value, 10) || 0;
      const pfim = parseInt(root.querySelector(`.se-pfim[data-id="${id}"]`)?.value, 10) || 0;
      const paginas = pini > 0 && pfim >= pini ? pfim - pini + 1 : 0;
      let ac = parseInt(root.querySelector(`.se-ac[data-id="${id}"]`)?.value, 10) || 0;
      const tot = parseInt(root.querySelector(`.se-tot[data-id="${id}"]`)?.value, 10) || 0;
      if (ac > tot) ac = tot;
      const er = Math.max(0, tot - ac);
      const comentario = root.querySelector(`.se-obs[data-id="${id}"]`)?.value || "";
      const missaoId = root.querySelector(`.se-missao[data-id="${id}"]`)?.value || null;
      // Reconcilia o objeto `materiais` (item principal) com os campos legados editados,
      // para o detalhamento não ficar defasado do que a linha mostra.
      const s0 = store.get().sessoes.find((x) => x.id === id);
      let materiais = s0 && s0.materiais ? { ...s0.materiais } : null;
      if (materiais) {
        if (Array.isArray(materiais.leituras) && materiais.leituras.length) {
          materiais.leituras = [...materiais.leituras];
          materiais.leituras[0] = { ...materiais.leituras[0], de: pini || null, ate: pfim || null, paginas };
        }
        if (materiais.questoes) materiais.questoes = { ...materiais.questoes, acertos: ac, erros: er };
      }
      store.editarSessao(id, {
        data, fase, topicoId, aulaId,
        tempoSeg: min * 60,
        paginaInicial: pini || null, paginaFinal: pfim || null, paginas,
        qAcertos: ac, qErros: er,
        comentario, missaoId,
        ...(materiais ? { materiais } : {}),
      });
      sessEdit.delete(id);
      toast("Sessão atualizada.");
    },
    "del-sessao": async (el) => {
      if (await confirmar("Apagar esta sessão? (não afeta as questões resolvidas na Prática)")) {
        store.removerSessao(el.getAttribute("data-id"));
        toast("Sessão apagada.");
      }
    },
    "sess-filtros-toggle": () => {
      sessFiltrosAbertos = !sessFiltrosAbertos;
      app.refresh();
    },
    "sess-esc-disc": async () => {
      const opc = [{ label: "Todas as disciplinas", value: "" }, ...st.disciplinas.map((d) => ({ label: d.nome, value: d.id }))];
      const v = await escolher("Filtrar por disciplina", opc, { lista: true, compacto: true });
      if (v === null) return;
      sessFiltroDisc = v;
      if (sessFiltroDisc && sessFiltroTop) {
        const t = st.topicos.find((x) => x.id === sessFiltroTop);
        if (!t || t.disciplinaId !== sessFiltroDisc) sessFiltroTop = "";
      }
      app.refresh();
    },
    "sess-esc-top": async () => {
      const ts = st.topicos.filter((t) => !sessFiltroDisc || t.disciplinaId === sessFiltroDisc);
      const grupos = st.disciplinas
        .map((d) => ({ rotulo: d.nome, aberto: d.id === sessFiltroDisc || ts.some((t) => t.id === sessFiltroTop && t.disciplinaId === d.id), itens: ts.filter((t) => t.disciplinaId === d.id).map((t) => ({ label: t.nome, value: t.id })) }))
        .filter((g) => g.itens.length);
      const v = await escolher("Filtrar por tópico", [], { grupos, extra: [{ label: "Todos os tópicos", value: "" }] });
      if (v === null) return;
      sessFiltroTop = v;
      app.refresh();
    },
    "sess-esc-ini": async () => {
      const v = await escolherData("Sessões a partir de", { atual: sessFiltroIni, max: sessFiltroFim || "" });
      if (v === null) return;
      sessFiltroIni = v;
      diaSel = null;
      app.refresh();
    },
    "sess-esc-fim": async () => {
      const v = await escolherData("Sessões até", { atual: sessFiltroFim, min: sessFiltroIni || "" });
      if (v === null) return;
      sessFiltroFim = v;
      diaSel = null;
      app.refresh();
    },
    "sess-fase": (el) => { sessFiltroFase = el.getAttribute("data-v") || ""; app.refresh(); },
    "sess-anot": () => { sessComAnotacao = !sessComAnotacao; app.refresh(); },
    "sess-quest": () => { sessComQuestoes = !sessComQuestoes; app.refresh(); },
    "sess-limpar-tudo": () => {
      limparFiltros();
      app.refresh();
    },
    "sess-chip-remover": (el) => {
      const tipo = el.getAttribute("data-tipo");
      if (tipo === "data") { sessFiltroIni = ""; sessFiltroFim = ""; }
      else if (tipo === "dia") diaSel = null;
      else if (tipo === "disc") { sessFiltroDisc = ""; sessFiltroTop = ""; }
      else if (tipo === "fase") sessFiltroFase = "";
      else if (tipo === "top") sessFiltroTop = "";
      else if (tipo === "obs") sessFiltroObs = "";
      else if (tipo === "anot") sessComAnotacao = false;
      else if (tipo === "quest") sessComQuestoes = false;
      app.refresh();
    },
  });

  // Blocos: lembra quais estão abertos (sobrevive ao redesenho).
  root.querySelectorAll(".acp-bloco").forEach((d) =>
    d.addEventListener("toggle", () => {
      if (d.open) blocosAbertos.add(d.id);
      else blocosAbertos.delete(d.id);
    })
  );
  root.querySelector(".acp-semana-ia-recebe")?.addEventListener("toggle", (e) => { semanaIaInfoAberta = e.target.open; });

  // Busca na anotação: atualiza SÓ o corpo da tabela + contagem (não redesenha; preserva o foco).
  root.querySelector("#sess-busca")?.addEventListener("input", (e) => {
    sessFiltroObs = e.target.value;
    const { sessoesFiltradas: ss } = filtrarSessoes(store);
    const tbody = root.querySelector(".tabela-sessoes tbody");
    if (tbody)
      tbody.innerHTML = ss.length
        ? ss.map((s) => linhaSessao(s, st, sessEdit.has(s.id))).join("")
        : `<tr><td colspan="5" class="muted small sess-sem-texto">Nenhuma sessão com esse texto.</td></tr>`;
    const cnt = root.querySelector("#sess-count");
    if (cnt) cnt.textContent = plural(ss.length, "sessão", "sessões");
  });
}

function limparFiltros() {
  sessFiltroDisc = "";
  sessFiltroFase = "";
  sessFiltroTop = "";
  sessFiltroIni = "";
  sessFiltroFim = "";
  sessFiltroObs = "";
  sessComAnotacao = false;
  sessComQuestoes = false;
  periodoSel = "tudo";
  diaSel = null;
}

// Conteúdo do bloco «Evolução»: os quatro gráficos, com segmentos e campo de escolha do app.
// No celular (até 560px) os rótulos dos eixos sobem para 16 unidades do viewBox (styles.css), para
// que, reduzidos pela escala do SVG, fiquem legíveis; as margens do desenho acompanham essa fonte,
// senão o primeiro dígito do eixo Y e a última data do eixo X saem cortados.
function eixoLargo() { return typeof matchMedia === "function" && matchMedia("(max-width: 560px)").matches; }

function evolucaoHTML(store, st, hist, histPeriodo, m) {
  const nomeD = desempDisc ? nomeDisc(st, desempDisc) : "";
  const nomeT = desempTop ? nomeTop(st, desempTop) : "";
  return `<div class="graficos-grid">
      <div class="grafico-bloco" data-graf="hist">
        <div class="grafico-tit-linha">
          <h4 class="grafico-tit">Tempo em foco <span class="muted small">por dia</span></h4>
          <span class="grafico-tit-acoes no-print">
            ${segDias(histPeriodo)}
            <button type="button" class="lnk" data-action="ampliar-hist">${icone("maximize")} Ampliar</button>
          </span>
        </div>
        ${graficoHistorico(hist.porDia, histPeriodo)}
      </div>
      <div class="grafico-bloco" data-graf="horas">
        <div class="grafico-tit-linha">
          <h4 class="grafico-tit">Ritmo semanal <span class="muted small">horas por semana × meta</span></h4>
          <span class="grafico-tit-acoes no-print"><button type="button" class="lnk" data-action="ampliar-horas">${icone("maximize")} Ampliar</button></span>
        </div>
        ${graficoHorasSemana(store.tempoPorSemana(8), m.metaSemanalMin)}
      </div>
      <div class="grafico-bloco" data-graf="pizza">
        <div class="grafico-tit-linha">
          <h4 class="grafico-tit">Para onde vai seu tempo <span class="muted small">por etapa, últimos ${histPeriodo} dias</span></h4>
          <span class="grafico-tit-acoes no-print"><button type="button" class="lnk" data-action="ampliar-pizza">${icone("maximize")} Ampliar</button></span>
        </div>
        <div class="grafico-centro">${graficoTempoPizza(hist.tempoFase)}</div>
      </div>
      <div class="grafico-bloco" data-graf="acuracia">
        <div class="grafico-tit-linha">
          <h4 class="grafico-tit">Evolução do desempenho <span class="muted small">% de acerto por semana${nomeT ? ` · ${esc(nomeT)}` : nomeD ? ` · ${esc(nomeD)}` : ""}</span></h4>
          <span class="grafico-tit-acoes no-print">
            ${st.disciplinas.length ? campoEscolhaHTML({ acao: "desemp-esc-disc", rotulo: "Disciplina do gráfico", texto: nomeD, vazio: "Todas as disciplinas" }) : ""}
            ${desempDisc ? campoEscolhaHTML({ acao: "desemp-esc-top", rotulo: "Tópico do gráfico", texto: nomeT, vazio: "Todos os tópicos" }) : ""}
            <button type="button" class="lnk" data-action="ampliar-acuracia">${icone("maximize")} Ampliar</button>
          </span>
        </div>
        ${graficoAcuraciaSemanal(store.acuraciaPorSemana(12, desempTop ? { topicoId: desempTop } : desempDisc ? { disciplinaId: desempDisc } : null))}
      </div>
    </div>`;
}

// Volume por tipo de material (dentro de «Banca e volume»).
function volumeHTML(esf) {
  return `<div class="stat-sub"><span class="stat-sub-tit">${icone("layers")} Volume por tipo</span> <span class="muted small">quanto de cada material você consumiu</span></div>
    ${blocoEsforcoTipo(esf)}`;
}

// Conteúdo do bloco «Histórico de sessões» (com as anotações dentro).
function sessoesHTML(st, { todasSessoes, sessoesFiltradas, recorte, nFiltros }) {
  const periodoAtivo = !sessFiltroIni && !sessFiltroFim && !diaSel;
  return `<section id="sess-sec" class="sess-sec">
      <div class="sess-cab">
        <span class="seg seg-sm seg-linha sess-periodos no-print" role="group" aria-label="Período do histórico">${["hoje", "semana", "mes", "tudo"]
          .map((p) => `<button type="button" data-action="periodo" data-p="${p}" class="${periodoAtivo && periodoSel === p ? "on" : ""}" aria-pressed="${periodoAtivo && periodoSel === p}">${SEG_PERIODO[p]}</button>`)
          .join("")}</span>
        <span class="cnt" id="sess-count">${plural(sessoesFiltradas.length, "sessão", "sessões")}</span>
        <span class="muted small sess-recorte">${esc(recorte)}</span>
        ${diaSel ? `<button type="button" class="lnk small no-print" data-action="limpar-dia">${icone("arrow-left")} Voltar ao período</button>` : ""}
        <span class="sp"></span>
        <button type="button" class="btn btn-ghost btn-sm no-print ${sessFiltrosAbertos || nFiltros ? "on" : ""}" data-action="sess-filtros-toggle" aria-expanded="${sessFiltrosAbertos}">${icone("list-filter")} Filtros${nFiltros ? ` <span class="cnt">${nFiltros}</span>` : ""}</button>
      </div>
      ${sessChipsHTML(st)}
      ${sessPainelHTML(st)}
      ${
        sessoesFiltradas.length
          ? `<div class="tab-scroll"><table class="tabela tabela-sessoes">
              <thead><tr>
                ${thSort("data", "Data")}
                ${thSort("disciplina", "Disciplina / Tópico")}
                ${thSort("tempo", "Tempo", " num")}
                ${thSort("questoes", "Questões", " num")}
                <th class="th-acoes"><span class="sr-only">Ações</span></th>
              </tr></thead>
              <tbody>${sessoesFiltradas.map((s) => linhaSessao(s, st, sessEdit.has(s.id))).join("")}</tbody>
            </table></div>`
          : todasSessoes.length
          ? vazio("Nenhuma sessão neste filtro\nAjuste o período ou os filtros acima.", "", icone("search"))
          : vazio("Ainda sem sessões registradas\nRegistre estudo no Hoje e seu progresso aparece aqui.", "", icone("clipboard-list"))
      }
      <p class="muted small u-mt-8">As anotações que você escreve ao registrar uma sessão aparecem na própria linha. O Mentor também as lê ao conversar e ao analisar seu progresso.</p>
    </section>`;
}

// Re-renderiza SÓ o calendário (mês/filtro) sem app.refresh — evita fechar o bloco.
function rerenderCal(root, store) {
  const cont = root.querySelector("#cal-container");
  if (cont) cont.innerHTML = calendarioHTML(store);
}
// ----- calendário mensal -----
function calendarioHTML(store) {
  const [ano, mes] = mesCal.split("-").map(Number);
  const primeiroDia = new Date(ano, mes - 1, 1).getDay();
  const diasNoMes = new Date(ano, mes, 0).getDate();
  const nomeMesRaw = new Date(ano, mes - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const nomeMes = nomeMesRaw.charAt(0).toUpperCase() + nomeMesRaw.slice(1); // "Junho de 2026"
  const dados = store.calendarioMes(mesCal);
  const hoje = todayISO();
  // Tempo do dia conforme o filtro: "tudo" = total; senão só a fase escolhida.
  const tempoDoDia = (reg) => (!reg ? 0 : calFiltro === "tudo" ? reg.tempoSeg : (reg.fases && reg.fases[calFiltro]) || 0);
  const maxTempo = Math.max(1, ...Object.values(dados).map((x) => tempoDoDia(x)));
  const totalMesSeg = Object.values(dados).reduce((a, x) => a + tempoDoDia(x), 0);
  // Sessões contadas conforme o filtro (dias que têm a fase filtrada).
  const totalMesSess = Object.values(dados).reduce((a, x) => a + (calFiltro === "tudo" ? x.sessoes : (x.fases && x.fases[calFiltro] ? 1 : 0)), 0);
  const corFiltro = calFiltro === "tudo" ? "var(--accent)" : FASES[calFiltro] ? FASES[calFiltro].cor : "var(--accent)";

  let celulas = "";
  for (let i = 0; i < primeiroDia; i++) celulas += `<div class="cal-vazio"></div>`;
  for (let d = 1; d <= diasNoMes; d++) {
    const diaISO = `${ano}-${pad2(mes)}-${pad2(d)}`;
    const reg = dados[diaISO];
    const ehHoje = diaISO === hoje;
    const sel = diaISO === diaSel;
    const seg = tempoDoDia(reg);
    const temNoFiltro = seg > 0;
    const intensidade = temNoFiltro ? 0.28 + 0.55 * (seg / maxTempo) : 0;
    // Sem filtro: fundo neutro (acento) + pontinhos por tipo. Com filtro: cor da fase.
    const cor = calFiltro === "tudo" ? "var(--accent)" : corFiltro;
    const estilo = temNoFiltro ? `style="--int:${intensidade.toFixed(2)};--cal-cor:${cor}"` : "";
    const fasesPresentes = reg && reg.fases ? ["E", "A", "R"].filter((f) => reg.fases[f] > 0) : [];
    const titulo = reg
      ? `${plural(reg.sessoes, "sessão", "sessões")} · ${fmtTempo(reg.tempoSeg)}${calFiltro !== "tudo" ? ` · ${FASES[calFiltro].nome}: ${fmtTempo(seg)}` : fasesPresentes.length ? " · " + fasesPresentes.map((f) => FASES[f].nome).join(", ") : ""}`
      : "sem registros";
    const rodape = calFiltro === "tudo"
      ? (fasesPresentes.length ? `<span class="cal-dots">${fasesPresentes.map((f) => `<span class="cal-dot" style="background:${FASES[f].cor}"></span>`).join("")}</span>` : "")
      : (temNoFiltro ? `<span class="cal-min">${fmtMin(seg / 60)}</span>` : "");
    celulas += `
      <button class="cal-dia ${temNoFiltro ? "tem" : ""} ${ehHoje ? "hoje" : ""} ${sel ? "sel" : ""}" data-action="dia" data-dia="${diaISO}" ${estilo} data-tip="${titulo}">
        <span class="cal-num">${d}</span>
        ${rodape}
      </button>`;
  }

  const chip = (v, rot, cor) => `<button class="cal-filtro ${calFiltro === v ? "on" : ""}" data-action="cal-filtro" data-f="${v}" style="--fc:${cor}"><span class="cal-filtro-dot"></span>${rot}</button>`;
  return `
    <div class="cal-head">
      <button class="btn btn-ghost btn-sm" data-action="mes-prev" data-tip="Mês anterior">${icone("chevron-left")}</button>
      <div class="cal-mes">${esc(nomeMes)}</div>
      <button class="btn btn-ghost btn-sm" data-action="mes-next" data-tip="Próximo mês">${icone("chevron-right")}</button>
      <button class="btn btn-ghost btn-sm" data-action="mes-hoje" data-tip="Ir para o mês atual">hoje</button>
    </div>
    <div class="cal-filtros" data-tip="Sem filtro = mostra tudo. Selecione um tipo para destacar só ele; toque de novo para limpar.">
      ${chip("E", "Estudo", FASES.E.cor)}
      ${chip("A", "Prática", FASES.A.cor)}
      ${chip("R", "Revisão", FASES.R.cor)}
    </div>
    <div class="cal-grid cal-semana">${SEMANA.map((s) => `<div class="cal-wd">${s}</div>`).join("")}</div>
    <div class="cal-grid">${celulas}</div>
    <div class="cal-total">Total do mês${calFiltro !== "tudo" ? ` <span style="color:${corFiltro}">(${FASES[calFiltro].nome})</span>` : ""}: <b>${fmtMin(totalMesSeg / 60)}</b> <span class="muted">· ${plural(totalMesSess, calFiltro === "tudo" ? "sessão" : "dia", calFiltro === "tudo" ? "sessões" : "dias")}</span></div>`;
}
function deslocaMes(mesISO, delta) {
  let [ano, mes] = mesISO.split("-").map(Number);
  mes += delta;
  if (mes < 1) {
    mes = 12;
    ano -= 1;
  } else if (mes > 12) {
    mes = 1;
    ano += 1;
  }
  return `${ano}-${pad2(mes)}`;
}

// ----- ordenação da tabela de sessões -----
function aprovSessao(s) {
  const t = s.qAcertos + s.qErros;
  return t ? s.qAcertos / t : -1; // sessões sem questões vão para o fim
}
function ordenarSessoes(lista, sort) {
  const dir = sort.dir === "asc" ? 1 : -1;
  const chaves = {
    data: (s) => s.data,
    // Coluna unificada "Disciplina / Tópico": ordena por disciplina e, dentro dela, por tópico.
    disciplina: (s) => `${(s.disciplinaNome || "").toLowerCase()} · ${(s.topicoNome || "").toLowerCase()}`,
    tempo: (s) => s.tempoSeg || 0,
    questoes: (s) => aprovSessao(s),
  };
  const key = chaves[sort.col] || chaves.data;
  return [...lista].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    const cmp = typeof ka === "string" ? ka.localeCompare(kb, "pt-BR") : ka - kb;
    return cmp * dir;
  });
}
// Cabeçalho clicável com indicador de seta (▲/▼) ao lado do nome.
function thSort(col, label, extra = "") {
  const ativo = sessaoSort.col === col;
  const cls = `sortavel${extra}${ativo ? " ativo " + sessaoSort.dir : ""}`;
  return `<th class="${cls}" data-action="sort-sessao" data-col="${col}" data-tip="Ordenar por ${label.toLowerCase()}">
    <span class="th-in"><span>${label}</span><span class="sort-ar"><b class="up">${icone("chevron-up")}</b><b class="down">${icone("chevron-down")}</b></span></span>
  </th>`;
}

// Painel de detalhamento aberto sob a linha. Depois da dieta de colunas (9→4), é ele que
// carrega fase, páginas e observação (que saíram da linha), além dos materiais múltiplos.
function detalhesSessao(s, st) {
  const m = s.materiais || {};
  const blocos = [];
  const fi = FASES[s.fase];
  if (fi) blocos.push(`<span class="sd-chip">${icone("layers")} ${esc(fi.nome)}</span>`);
  const nLeit = (m.leituras && m.leituras.length) || 0;
  if (s.paginaInicial && s.paginaFinal)
    blocos.push(`<span class="sd-chip">${icone("book-open")} págs. ${s.paginaInicial} a ${s.paginaFinal} (${s.paginas})${nLeit > 1 ? ` <span class="muted">+${nLeit - 1} leituras</span>` : ""}</span>`);
  else if (s.paginas) blocos.push(`<span class="sd-chip">${icone("book-open")} ${plural(s.paginas, "página lida", "páginas lidas")}</span>`);
  if (s.aulaId) {
    const a = st.aulas.find((x) => x.id === s.aulaId);
    if (a) blocos.push(`<span class="sd-chip">${icone("graduation-cap")} ${esc(a.nome)}</span>`);
  }
  const chips = blocos.length ? `<div class="sd-chips">${blocos.join("")}</div>` : "";

  const leituras = (m.leituras || []).filter((l) => l.titulo || l.paginas);
  const listaLeituras = leituras.length
    ? `<div class="sd-grupo"><b>${icone("library")} Leituras</b><ul>${leituras
        .map((l) => `<li>${esc(l.titulo || "Leitura")}${l.de && l.ate ? ` <span class="muted">· págs. ${l.de} a ${l.ate} (${l.paginas})</span>` : l.paginas ? ` <span class="muted">· ${l.paginas} págs.</span>` : ""}</li>`)
        .join("")}</ul></div>`
    : "";

  const videos = m.videos || [];
  const listaVideos = videos.length
    ? `<div class="sd-grupo"><b>${icone("play")} Vídeos / aulas</b><ul>${videos
        .map((v) => {
          const tempo = v.ini != null && v.fim != null ? ` <span class="muted">· ${v.ini} a ${v.fim} min</span>` : "";
          const link = v.link ? ` <a href="${esc(urlSegura(v.link) || "#")}" target="_blank" rel="noopener" class="sd-link">${icone("external-link")} abrir</a>` : "";
          return `<li>${esc(v.titulo || "Vídeo")}${tempo}${link}</li>`;
        })
        .join("")}</ul></div>`
    : "";

  const qlink = (m.questoes && m.questoes.link) || s.questoesLink;
  const linkQ = qlink ? `<div class="sd-grupo"><b>${icone("list-checks")} Questões</b><ul><li><a href="${esc(urlSegura(qlink) || "#")}" target="_blank" rel="noopener" class="sd-link">${icone("external-link")} ${esc(qlink)}</a></li></ul></div>` : "";

  // Materiais novos (lei seca, jurisprudência, flashcards, resumo, mapa) — num grupo só.
  const extras = [];
  if (m.leiSeca) extras.push(`<li>${icone("scroll-text")} <b>Lei Seca:</b> ${esc(m.leiSeca)}</li>`);
  if (m.jurisprudencia) extras.push(`<li>${icone("scale")} <b>Jurisprudência:</b> ${esc(m.jurisprudencia)}</li>`);
  if (m.flashcards) extras.push(`<li>${icone("layers")} <b>Flashcards:</b> ${m.flashcards} revisados</li>`);
  if (m.resumo) extras.push(`<li>${icone("file-text")} <b>Resumo:</b> ${esc(m.resumo)}</li>`);
  if (m.mapa) extras.push(`<li>${icone("brain")} <b>Mapa mental:</b> ${esc(m.mapa)}</li>`);
  const listaExtras = extras.length ? `<div class="sd-grupo"><b>${icone("library")} Lei, jurisprudência e revisões</b><ul>${extras.join("")}</ul></div>` : "";

  const obs = s.comentario ? `<div class="sd-grupo"><b>${icone("message-square")} Anotação</b><ul><li>${esc(s.comentario)}</li></ul></div>` : "";

  return `<div class="sess-det">${chips}${listaLeituras}${listaVideos}${linkQ}${listaExtras}${obs}</div>`;
}

// ----- linha de sessão (+ edição inline) -----
// Dieta de colunas (Fase 5): a linha mostra só Data · Disciplina/Tópico · Tempo · Questões.
// Fase, páginas e observação moram no detalhamento expansível (toda linha tem o botão).
function linhaSessao(s, st, editando) {
  const traco = `<span class="cel-vazia" aria-label="sem dado">—</span>`;
  const tq = s.qAcertos + s.qErros;
  const q = tq ? `${s.qAcertos}/${tq} (${Math.round((s.qAcertos / tq) * 100)}%)` : traco;
  const fi = FASES[s.fase];
  const cor = fi ? fi.cor : "var(--muted)";
  const disc = s.disciplinaNome && s.disciplinaNome !== "—" ? esc(s.disciplinaNome) : "";
  const top = s.topicoNome && s.topicoNome !== "—" ? esc(s.topicoNome) : "";
  const anot = (s.comentario || "").trim();
  const discTopTd = `${disc || top ? `${disc || top}${disc && top ? `<div class="muted small">${top}</div>` : ""}` : traco}${anot ? `<div class="sess-anot" title="${esc(anot)}">${icone("message-square")}<span>${esc(anot)}</span></div>` : ""}`;
  const aberto = sessDet.has(s.id);
  const btnDet = `<button class="mover-btn sess-det-btn ${aberto ? "on" : ""}" data-action="toggle-sess-det" data-id="${s.id}" data-tip-pos="cima-dir" data-tip="${aberto ? "Ocultar" : "Ver"} detalhes (fase, páginas, anotação, materiais)" aria-label="${aberto ? "Ocultar" : "Ver"} detalhes da sessão" aria-expanded="${aberto}">${icone("chevron-down")}</button>`;
  const linha = `<tr class="sess-row ${aberto ? "det-aberto" : ""}" style="--cor:${cor}" data-foco-id="${s.id}">
    <td>${fmtData(s.data)}</td>
    <td>${discTopTd}</td>
    <td class="num">${fmtTempoCurto(s.tempoSeg)}</td>
    <td class="num">${q}</td>
    <td class="sess-acoes">
      ${btnDet}
      <button class="mover-btn" data-action="edit-sessao" data-id="${s.id}" data-tip-pos="cima-dir" data-tip="Editar sessão" aria-label="Editar sessão">${icone("square-pen")}</button>
      <button class="mover-btn mover-del" data-action="del-sessao" data-id="${s.id}" data-tip-pos="cima-dir" data-tip="Remover sessão" aria-label="Remover sessão">${icone("x")}</button>
    </td>
  </tr>`;
  const detRow = aberto && !editando ? `<tr class="sess-det-row"><td colspan="5">${detalhesSessao(s, st)}</td></tr>` : "";
  if (!editando) return linha + detRow;

  const topOpts =
    `<option value="">Sem tópico</option>` +
    st.topicos.map((t) => `<option value="${t.id}" ${t.id === s.topicoId ? "selected" : ""}>${esc(rotuloTopico(st, t))}</option>`).join("");
  const faseOpts = ORDEM_FASES.map((f) => `<option value="${f}" ${f === s.fase ? "selected" : ""}>${FASES[f].nome}</option>`).join("");
  // Aula: só oferece se o tópico atual pertence a alguma aula do cursinho.
  const aulasT = (st.aulas || []).filter((a) => Array.isArray(a.topicoIds) && a.topicoIds.includes(s.topicoId));
  const aulaField = aulasT.length
    ? `<label class="inline">Aula <select class="se-aula" data-id="${s.id}"><option value="">Nenhuma</option>${aulasT
        .map((a) => `<option value="${a.id}" ${a.id === s.aulaId ? "selected" : ""}>${esc(a.nome)}</option>`)
        .join("")}</select></label>`
    : "";
  const form = `<tr class="sess-edit-row"><td colspan="5">
    <div class="sess-edit">
      <label class="inline">Data <input type="date" class="se-data" data-id="${s.id}" value="${diaLocal(s.data)}" /></label>
      <label class="inline">Fase <select class="se-fase" data-id="${s.id}">${faseOpts}</select></label>
      <label class="inline">Tópico <select class="se-top" data-id="${s.id}">${topOpts}</select></label>
      ${aulaField}
      <label class="inline">Minutos <input type="number" min="0" max="1440" class="se-min" data-id="${s.id}" value="${Math.round((s.tempoSeg || 0) / 60)}" /></label>
      <label class="inline">Pág. de <input type="number" min="0" max="99999" class="se-pini" data-id="${s.id}" value="${s.paginaInicial || 0}" /></label>
      <label class="inline">Pág. até <input type="number" min="0" max="99999" class="se-pfim" data-id="${s.id}" value="${s.paginaFinal || 0}" /></label>
      <label class="inline">Certas <input type="number" min="0" max="9999" class="se-ac" data-id="${s.id}" value="${s.qAcertos || 0}" /></label>
      <label class="inline">Total <input type="number" min="0" max="9999" class="se-tot" data-id="${s.id}" value="${tq}" /></label>
      <label class="inline">Anotação <input type="text" class="se-obs" data-id="${s.id}" value="${esc(s.comentario || "")}" /></label>
      <label class="inline">Tarefa <select class="se-missao" data-id="${s.id}">${opcoesMissaoSessao(st, s.missaoId)}</select></label>
      <button class="btn btn-ghost btn-sm" data-action="cancelar-sessao" data-id="${s.id}">Cancelar</button>
      <button class="btn btn-primary btn-sm" data-action="salvar-sessao" data-id="${s.id}">Salvar</button>
    </div>
  </td></tr>`;
  return linha + form;
}

function rotuloTopico(st, t) {
  const d = st.disciplinas.find((x) => x.id === t.disciplinaId);
  return `${d ? d.nome + " · " : ""}${t.nome}`;
}
// Opções de tarefa para vincular a uma sessão: pendentes + a já vinculada (mesmo concluída).
function opcoesMissaoSessao(st, sel) {
  const lista = st.missoes.filter((m) => !m.concluida || m.id === sel);
  return (
    `<option value="">Nenhuma</option>` +
    lista
      .map((m) => {
        const t = m.topicoId ? st.topicos.find((x) => x.id === m.topicoId) : null;
        const rot = (t ? rotuloTopico(st, t) + " · " : "") + m.titulo + (m.concluida ? " (concluída)" : "");
        return `<option value="${m.id}" ${m.id === sel ? "selected" : ""}>${esc(rot)}</option>`;
      })
      .join("")
  );
}

// ----- por disciplina (expansível por tópico) -----
// Cor de semáforo do aproveitamento (anel do card): >70 verde, ≥50 âmbar, <50 vermelho.
function corAproveitamento(v) {
  if (v == null) return "var(--muted)";
  if (v >= 70) return "var(--success)";
  if (v >= 50) return "var(--warn)";
  return "var(--danger)";
}

// Card premium por disciplina (substitui a linha de tabela). Clique → Painel da disciplina.
function cardDisciplina(l, store) {
  const aprov = l.percentAcerto;
  const cor = store.corDisciplina(l.disciplina.id);
  const anel = aprov === null
    ? `<div class="pring pring-vazio" style="width:66px;height:66px"><span class="pring-txt muted" style="font-size:var(--fs-2xs)">sem<br>questões</span></div>`
    : progressRing(aprov, { cor: corAproveitamento(aprov) });
  const ultimo = l.ultimoEstudo ? haQuantoTempo(l.ultimoEstudo) : "nunca estudado";
  return `<button type="button" class="card card-click disc-card" data-action="disc-painel" data-id="${l.disciplina.id}" aria-label="Abrir o painel de ${esc(l.disciplina.nome)}">
    <div class="disc-card-top">
      <span class="disc-cor" style="background:${cor}"></span>
      <span class="disc-card-nome">${esc(l.disciplina.nome)}</span>
    </div>
    <div class="disc-card-mid">
      ${anel}
      <div class="disc-card-metas">
        <div class="disc-meta"><span class="disc-meta-lbl">Aproveitamento</span><span class="disc-meta-val">${aprov === null ? '<span class="cel-vazia" title="sem questões" aria-label="sem questões">—</span>' : aprov + "%"}</span></div>
        <div class="disc-meta"><span class="disc-meta-lbl">Cobertura</span><span class="disc-meta-val">${l.cobertura}%</span></div>
        <div class="disc-meta"><span class="disc-meta-lbl">Tempo</span><span class="disc-meta-val">${fmtTempoCurto(l.tempoSeg)}</span></div>
      </div>
    </div>
    <div class="disc-card-foot muted small">${plural(l.topicos.length, "tópico", "tópicos")} · ${ultimo}</div>
  </button>`;
}

// ----- ofensiva (constância): linha discreta, sem caixa -----
function ofensivaTexto(o) {
  if (!o || !o.atual) return `<span>Comece sua sequência hoje.</span>`;
  const dias = `${o.atual} dia${o.atual === 1 ? "" : "s"}`;
  return `<span>Sequência: <b>${dias}</b> · recorde ${o.recorde}</span>`;
}

// ----- semáforo de desempenho: classe CSS a partir de store.corDesempenho() -----
function perfClasse(store, percent) {
  const cor = store.corDesempenho(percent); // "ruim" | "regular" | "bom" | null
  return cor ? `perf-${cor}` : "";
}

// ----- pontos fracos ("onde você mais erra"): até 5 piores aproveitamentos -----
// Mostra a DISCIPLINA e, quando o Caderno de Erros já tem massa para dizer, também a
// CAUSA dominante. Esta lista sozinha diz onde doer; sem o porquê, ela manda estudar
// mais — o que é a receita errada quando o problema é leitura de enunciado ou memória.
function pontosFracosHTML(store, porDisciplina) {
  const fracos = (porDisciplina || [])
    .filter((l) => l.percentAcerto !== null)
    .sort((a, b) => a.percentAcerto - b.percentAcerto)
    .slice(0, 5);
  if (!fracos.length) return "";
  const st = store.get();
  // mesma função do Caderno (mesmos limites de amostra e concentração)
  const porCausa = new Map(padroesPorDisciplina(st, store.cadernoErros()).map((p) => [p.disc, p]));
  const itens = fracos
    .map((l) => {
      const p = porCausa.get(l.disciplina.nome);
      const causa = p
        ? `<span class="fraco-causa" title="${p.n} dos ${p.total} erros classificados nesta disciplina. ${esc(LEITURA_MOTIVO[p.motivo] || "")}">${icone("flag")} ${esc(p.motivo.toLowerCase())}</span>`
        : "";
      return `<li><button type="button" class="fraco-item" data-action="ir-erros-disc" data-id="${l.disciplina.id}" aria-label="${esc(l.disciplina.nome)}, ${l.percentAcerto}%: abrir os erros desta disciplina">
        <span class="fraco-nome">${esc(l.disciplina.nome)}</span>
        ${causa}
        <span class="fraco-pct ${perfClasse(store, l.percentAcerto)}">${l.percentAcerto}%</span>
        <span class="fraco-ir" aria-hidden="true">${icone("chevron-right")}</span>
      </button></li>`;
    })
    .join("");
  return `
    <h4 class="fracos-tit">${icone("target")} Onde você mais erra ${dicaInfo("Disciplinas com pior aproveitamento (só as que têm questões). Quando há erros classificados suficientes, mostra também a causa dominante. Toque numa linha para abrir os erros dela.", { assunto: "onde você mais erra" })}</h4>
    <ul class="fracos-lista">${itens}</ul>`;
}

// ----- gráfico de rosca (donut): "para onde vai seu tempo" por etapa -----
// Relatório dos FLASHCARDS no Acompanhamento (centraliza a análise; a tela Flashcards fica só
// para estudar). Tiles + barra de composição; o tile "vencidos hoje" é clicável → vai revisar.
function blocoFlashcards(store) {
  const rel = store.flashcardsRelatorio();
  if (!rel || !rel.total) return "";
  const comp = rel.novos + rel.aprendizado + rel.maduros || 1;
  const pct = (n) => Math.round((n / comp) * 100);
  const tile = (ico, num, rot, action) =>
    `<div class="esf-tile${action ? " esf-tile-click" : ""}"${action ? ` role="button" tabindex="0" data-action="${action}" data-tip="Revisar os vencidos agora"` : ""}><span class="esf-ico">${icone(ico)}</span><b class="esf-num">${num}</b><span class="esf-rot">${rot}</span></div>`;
  return `<div class="fc-relatorio">
    <div class="esf-tipos">
      ${tile("layers", rel.total, `cartões${rel.suspensos ? ` · ${rel.suspensos} dispensado${rel.suspensos > 1 ? "s" : ""}` : ""}`)}
      ${tile("alarm-clock", rel.vencidos, `vencidos hoje${rel.atrasados ? ` · ${rel.atrasados} atrasado${rel.atrasados > 1 ? "s" : ""}` : ""}`, rel.vencidos ? "ir-flashcards-venc" : "")}
      ${tile("target", rel.precisao != null ? rel.precisao + "%" : '<span class="cel-vazia" aria-label="sem dado">—</span>', `precisão (${rel.dias}d) · ${rel.revisados} ${rel.revisados === 1 ? "revisão" : "revisões"}`)}
    </div>
    <div class="fc-comp u-mt-16">
      <div class="fc-comp-barra" role="img" aria-label="Composição: ${rel.novos} novos, ${rel.aprendizado} em aprendizado, ${rel.maduros} maduros">
        <span class="fc-comp-seg fc-comp-novo" style="width:${pct(rel.novos)}%"></span>
        <span class="fc-comp-seg fc-comp-apr" style="width:${pct(rel.aprendizado)}%"></span>
        <span class="fc-comp-seg fc-comp-mad" style="width:${pct(rel.maduros)}%"></span>
      </div>
      <div class="fc-comp-leg">
        <span><i class="fc-comp-novo"></i> Novos <b>${rel.novos}</b></span>
        <span><i class="fc-comp-apr"></i> Em aprendizado <b>${rel.aprendizado}</b></span>
        <span><i class="fc-comp-mad"></i> Maduros <b>${rel.maduros}</b></span>
      </div>
    </div>
  </div>`;
}

// Desempenho por BANCA (barras) + por TIPO (MC × C/E). Só aparece com questões praticadas.
// Religado dentro de "Estatísticas detalhadas" (Fase 5): o card solto tinha se perdido do render.
function blocoPorBanca(store, rel) {
  if (!rel || !rel.total) return "";
  const bancas = rel.porBanca.filter((b) => b.banca !== "Sem banca");
  const { mc, ce } = rel.porFormato;
  const tipo = (lbl, o) => (o.total ? `<span class="qb-tipo">${lbl} <b class="${perfClasse(store, o.percent)}">${o.percent}%</b> <span class="muted small">(${o.total})</span></span>` : "");
  const lista = bancas.length
    ? `<div class="qb-lista">${bancas.slice(0, 10).map((b) => `<div class="qb-row">
        <span class="qb-nome" title="${esc(b.banca)}">${esc(b.banca)}</span>
        <div class="qb-bar"><span style="width:${b.percent}%"></span></div>
        <span class="qb-pct ${perfClasse(store, b.percent)}">${b.percent}%</span>
        <span class="qb-tot muted small">${b.total}q</span>
      </div>`).join("")}</div>`
    : `<p class="muted small u-m-0 u-mt-8">Importe questões de provas com banca (em Prática/Questões) para ver o desempenho por banca.</p>`;
  return `<div class="stat-sub"><span class="stat-sub-tit">${icone("clipboard-list")} Por banca</span> <span class="muted small">acerto nas questões praticadas, por banca e tipo</span></div>
  <div class="qb-bloco">
    <p class="muted small u-m-0 u-mb-12">${rel.total} praticadas no treino · ${tipo("Múltipla escolha", mc)}${mc.total && ce.total ? " · " : ""}${tipo("Certo/Errado", ce)}</p>
    ${lista}
  </div>`;
}

const DIAS_LBL = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const FAIXAS_LBL = ["Madrugada", "Manhã", "Tarde", "Noite"];
// Heatmap "quando você rende mais": dia da semana (linhas) × faixa do dia (colunas), célula
// mais forte = mais tempo em foco. Dá a leitura CONCRETA que a análise por IA descreve em texto.
function heatmapHorario(comp) {
  if (!comp || !comp.total)
    return vazio("Sem dados de horário ainda\nRegistre sessões com o cronômetro para ver quando você rende mais.", "", icone("clock-3"));
  const diasLbl = DIAS_LBL;
  const faixasLbl = FAIXAS_LBL;
  const nivel = (v) => { if (!v) return 0; const r = v / comp.maxCel; return r > 0.75 ? 4 : r > 0.5 ? 3 : r > 0.25 ? 2 : 1; };
  const cabec = `<div class="hh-row hh-head"><span class="hh-dia"></span>${faixasLbl.map((f) => `<span class="hh-cel-lbl">${f}</span>`).join("")}</div>`;
  const linhas = diasLbl.map((d, di) =>
    `<div class="hh-row"><span class="hh-dia">${d}</span>${comp.grade[di].map((v, fi) => `<span class="hh-cel hh-n${nivel(v)}" data-tip="${d} · ${faixasLbl[fi]}: ${fmtTempoCurto(v)}"></span>`).join("")}</div>`
  ).join("");
  const insight = comp.melhorDiaIdx != null
    ? `<p class="hh-insight"><span class="orb orb-sm" aria-hidden="true"></span> Você rende mais: <b>${diasLbl[comp.melhorDiaIdx]}</b>${comp.melhorFaixaIdx != null ? ` · <b>${faixasLbl[comp.melhorFaixaIdx]}</b>` : ""}</p>`
    : "";
  // Legenda da intensidade (mesmo idioma da Constância: "menos → mais").
  const legenda = `<div class="hh-leg muted small">menos <span class="hh-cel hh-n1"></span><span class="hh-cel hh-n2"></span><span class="hh-cel hh-n3"></span><span class="hh-cel hh-n4"></span> mais tempo/dia</div>`;
  return `<div class="hh-grid">${cabec}${linhas}</div>${legenda}${insight}`;
}

// Volume de estudo por TIPO de material: páginas lidas (+ ritmo), vídeo (min→h) e questões.
// Complementa a pizza "por etapa" mostrando QUANTO de cada material o aluno consumiu.
function blocoEsforcoTipo(e) {
  if (!e || (!e.paginas && !e.videoMin && !e.questoes && !e.flashcardsRev && !e.leiSecaN && !e.jurisN && !e.resumoN && !e.mapaN))
    return vazio("Sem materiais registrados ainda\nRegistre leituras, vídeos ou questões ao registrar uma sessão.", "", icone("layers"));
  const hV = Math.floor(e.videoMin / 60), mV = e.videoMin % 60;
  const tempoVideo = e.videoMin ? (hV ? `${hV}h${mV ? String(mV).padStart(2, "0") : ""}` : `${mV}min`) : "0 min";
  const tile = (ico, num, rot) => `<div class="esf-tile"><span class="esf-ico">${icone(ico)}</span><b class="esf-num">${num}</b><span class="esf-rot">${rot}</span></div>`;
  const tileSe = (cond, ico, num, rot) => (cond ? tile(ico, num, rot) : "");
  const sess = (n) => `${plural(n, "sessão", "sessões")}`;
  // Sem o % aqui (o aproveitamento fica no KPI) — aqui é VOLUME. Lei seca/juris/resumo/mapa contam
  // por nº de SESSÕES em que apareceram; flashcards, por cartões revisados.
  return `<div class="esf-tipos">
    ${tile("book-open", e.paginas, `páginas lidas${e.paginasPorHora ? ` · ${e.paginasPorHora}/h` : ""}`)}
    ${tile("play", tempoVideo, `de vídeo${e.videosCount ? ` · ${e.videosCount} vídeo${e.videosCount > 1 ? "s" : ""}` : ""}`)}
    ${tile("clipboard-list", e.questoes, "questões resolvidas")}
    ${tileSe(e.flashcardsRev, "layers", e.flashcardsRev, "flashcards revisados")}
    ${tileSe(e.leiSecaN, "scroll-text", e.leiSecaN, `lei seca · ${sess(e.leiSecaN)}`)}
    ${tileSe(e.jurisN, "scale", e.jurisN, `jurisprudência · ${sess(e.jurisN)}`)}
    ${tileSe(e.resumoN, "file-text", e.resumoN, `resumos · ${sess(e.resumoN)}`)}
    ${tileSe(e.mapaN, "brain", e.mapaN, `mapas · ${sess(e.mapaN)}`)}
  </div>`;
}

function graficoTempoPizza(tempoFase) {
  const tf = tempoFase || {};
  const fatias = ORDEM_FASES.concat("Pl")
    .map((f) => ({ f, seg: tf[f] || 0, info: FASES[f] }))
    .filter((x) => x.seg > 0);
  const total = fatias.reduce((a, x) => a + x.seg, 0);
  if (!total) return vazio("Sem tempo registrado ainda\nRegistre estudo no Hoje para ver a distribuição por etapa.", "", icone("clock-3"));

  const cx = 80;
  const cy = 80;
  const r = 64;
  const sw = 19; // espessura da rosca (mais fina = anel elegante + mais espaço p/ o número central)
  const rInner = r - sw / 2;
  const circ = 2 * Math.PI * rInner;
  let offset = 0;
  const segs = fatias
    .map((x) => {
      const frac = x.seg / total;
      const len = frac * circ;
      const dash = `${len.toFixed(2)} ${(circ - len).toFixed(2)}`;
      const seg = `<circle cx="${cx}" cy="${cy}" r="${rInner}" fill="none"
        stroke="${x.info.cor}" stroke-width="${sw}" class="donut-seg"
        stroke-dasharray="${dash}" stroke-dashoffset="${(-offset).toFixed(2)}"
        transform="rotate(-90 ${cx} ${cy})"${tipAttrs(x.info.nome, `${fmtTempoCurto(x.seg)} (${Math.round(frac * 100)}%)`, x.info.cor)}></circle>`;
      offset += len;
      return seg;
    })
    .join("");

  const legenda = fatias
    .map(
      (x) => `<span class="leg-item">
        <i class="leg-dot" style="background:${x.info.cor}"></i>${esc(x.info.nome)}
        <span class="muted">${Math.round((x.seg / total) * 100)}%</span>
      </span>`
    )
    .join("");

  // Fonte do número central adapta ao tamanho do texto para não encostar/ser cortado pelo anel.
  const numStr = fmtTempoCurto(total);
  const numCls = numStr.length > 7 ? "donut-centro-num donut-centro-num-xs" : numStr.length > 5 ? "donut-centro-num donut-centro-num-sm" : "donut-centro-num";
  return `
    <div class="donut-wrap">
      <svg viewBox="0 0 160 160" class="donut-svg" data-gtip="rosca" role="img" aria-label="Distribuição do tempo de estudo por etapa">
        ${segs}
        <text x="${cx}" y="${cy - 3}" class="${numCls}" text-anchor="middle">${numStr}</text>
        <text x="${cx}" y="${cy + 14}" class="donut-centro-rot" text-anchor="middle">total</text>
      </svg>
      <div class="donut-legenda">${legenda}</div>
    </div>`;
}

// ----- gráficos SVG (vanilla, sem dependências) -----

// Série temporal real: hist.porDia[] (14 dias) com tempoSeg por dia.
// Gráfico de linha do tempo em foco; pontos marcados, eixo de datas espaçado.
function graficoHistorico(porDia, janelaDias = 14) {
  const serie = porDia || [];
  const algumDado = serie.some((d) => (d.tempoSeg || 0) > 0);
  if (!serie.length || !algumDado) return vazio("Sem histórico ainda\nRegistre estudo no Hoje para ver seu tempo em foco ao longo dos dias.", "", icone("bar-chart-3"));

  const W = 520;
  const H = 200;
  const padR = eixoLargo() ? 26 : 14;
  const padTop = 14;
  const padBottom = 26;
  const maxSeg = Math.max(1, ...serie.map((d) => d.tempoSeg || 0));
  // arredonda o topo para o múltiplo de 30 min mais próximo acima (mín. 30 min)
  const maxMin = Math.max(30, Math.ceil(maxSeg / 60 / 30) * 30);
  // Margem esquerda dimensionada pelo MAIOR rótulo do eixo Y (senão o 1º dígito é cortado, ex.: "1h30min").
  const rotulosY = [0, maxMin / 2, maxMin].map(fmtMin);
  const maxLabel = Math.max(...rotulosY.map((s) => s.length));
  const padL = Math.max(40, Math.round(maxLabel * (eixoLargo() ? 10 : 6.4)) + 12);
  const innerW = W - padL - padR;
  const innerH = H - padTop - padBottom;
  const n = serie.length;
  const xAt = (i) => padL + (n === 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const yAt = (seg) => padTop + innerH - (seg / 60 / maxMin) * innerH;

  const pts = serie.map((d, i) => ({ x: xAt(i), y: yAt(d.tempoSeg || 0), d }));
  const linha = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const area = `${linha} L${pts[pts.length - 1].x.toFixed(1)},${(padTop + innerH).toFixed(1)} L${pts[0].x.toFixed(1)},${(padTop + innerH).toFixed(1)} Z`;

  // grades horizontais (0, meio, topo) com rótulo em minutos
  const niveis = [0, maxMin / 2, maxMin];
  const grades = niveis
    .map((minv) => {
      const y = yAt(minv * 60);
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" class="g-grade"></line>
              <text x="${padL - 6}" y="${(y + 3).toFixed(1)}" class="g-eixo" text-anchor="end">${fmtMin(minv)}</text>`;
    })
    .join("");

  // rótulos de data: ~5 marcas IGUALMENTE espaçadas do 1º ao último ponto (inclusive),
  // sem colisão (o esquema "i % passo + último forçado" sobrepunha as 2 últimas datas).
  // Até 7 pontos (o padrão é 7 dias), todos os dias têm rótulo: cabem mesmo no celular.
  const nTicks = n <= 7 ? n : 5;
  const div = Math.max(1, nTicks - 1);
  const tickIdx = new Set(Array.from({ length: nTicks }, (_, k) => Math.round((k * (n - 1)) / div)));
  const eixoX = serie
    .map((d, i) => {
      if (!tickIdx.has(i)) return "";
      const dd = d.data.slice(8, 10);
      const mm = d.data.slice(5, 7);
      return `<text x="${xAt(i).toFixed(1)}" y="${H - 8}" class="g-eixo" text-anchor="middle">${dd}/${mm}</text>`;
    })
    .join("");

  const pontos = pts
    .map(
      (p) =>
        `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3" class="g-ponto"${tipAttrs(fmtData(p.d.data), `${fmtMin((p.d.tempoSeg || 0) / 60)} · ${plural(p.d.sessoes, "sessão", "sessões")}`, "var(--primary)")}></circle>`
    )
    .join("");

  return `
    <div class="grafico-svg-wrap">
      <svg viewBox="0 0 ${W} ${H}" class="grafico-svg" data-gtip="linha" data-plot-left="${padL}" data-plot-right="${W - padR}" data-plot-top="${padTop}" data-plot-bot="${padTop + innerH}" role="img" aria-label="Tempo em foco por dia nos últimos ${janelaDias} dias">
        ${grades}
        <path d="${area}" class="g-area"></path>
        <path d="${linha}" class="g-linha"></path>
        ${pontos}
        ${eixoX}
      </svg>
    </div>`;
}

// Evolução da ACURÁCIA (% de acerto) por semana — linha com faixas de referência
// (bom ≥70% / atenção <50%). Semana sem questões vira lacuna (não inventa ponto).
function graficoAcuraciaSemanal(serie) {
  const comDado = (serie || []).filter((s) => s.pct !== null);
  if (comDado.length < 2) return vazio("Poucos dados ainda\nResolva questões (na Prática ou no registro) por algumas semanas para ver sua evolução de acerto.", "", icone("trending-up"));

  const W = 520, H = 200, padR = 44, padTop = 14, padBottom = 26, padL = eixoLargo() ? 52 : 40;
  const innerW = W - padL - padR;
  const innerH = H - padTop - padBottom;
  const n = serie.length;
  const xAt = (i) => padL + (n === 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const yAt = (pct) => padTop + innerH - (pct / 100) * innerH;

  // Grades + eixo Y (0 / 50 / 100 %)
  const grades = [0, 50, 100]
    .map((v) => {
      const y = yAt(v);
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" class="g-grade"></line>
              <text x="${padL - 6}" y="${(y + 3).toFixed(1)}" class="g-eixo" text-anchor="end">${v}%</text>`;
    })
    .join("");

  // Faixas de referência: bom ≥70% (verde) e atenção <50% (vermelho)
  const ref = (v, cls, lbl) => {
    const y = yAt(v);
    return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" class="g-ref ${cls}"></line>
            <text x="${(W - padR + 4).toFixed(1)}" y="${(y + 3).toFixed(1)}" class="g-ref-lbl ${cls}" text-anchor="start">${lbl}</text>`;
  };
  const refs = ref(70, "g-ref-bom", "bom") + ref(50, "g-ref-ruim", "atenção");

  // Linha em segmentos: só liga semanas ADJACENTES com dado (quebra nas lacunas).
  let segs = "";
  for (let i = 0; i < n - 1; i++) {
    if (serie[i].pct !== null && serie[i + 1].pct !== null) {
      segs += `<line x1="${xAt(i).toFixed(1)}" y1="${yAt(serie[i].pct).toFixed(1)}" x2="${xAt(i + 1).toFixed(1)}" y2="${yAt(serie[i + 1].pct).toFixed(1)}" class="g-linha-seg"></line>`;
    }
  }
  const pontos = serie
    .map((s, i) =>
      s.pct === null
        ? ""
        : `<circle cx="${xAt(i).toFixed(1)}" cy="${yAt(s.pct).toFixed(1)}" r="3.2" class="g-ponto"${tipAttrs(fmtData(s.inicio), `${s.pct}% (${s.acertos}/${s.total})`, "var(--primary)")}></circle>`
    )
    .join("");

  const nTicks = Math.min(5, n);
  const div = Math.max(1, nTicks - 1);
  const tickIdx = new Set(Array.from({ length: nTicks }, (_, k) => Math.round((k * (n - 1)) / div)));
  const eixoX = serie
    .map((s, i) => {
      if (!tickIdx.has(i)) return "";
      return `<text x="${xAt(i).toFixed(1)}" y="${H - 8}" class="g-eixo" text-anchor="middle">${s.inicio.slice(8, 10)}/${s.inicio.slice(5, 7)}</text>`;
    })
    .join("");

  return `
    <div class="grafico-svg-wrap">
      <svg viewBox="0 0 ${W} ${H}" class="grafico-svg" data-gtip="linha" data-plot-left="${padL}" data-plot-right="${W - padR}" data-plot-top="${padTop}" data-plot-bot="${padTop + innerH}" role="img" aria-label="Evolução do desempenho (% de acerto) por semana">
        ${grades}
        ${refs}
        ${segs}
        ${pontos}
        ${eixoX}
      </svg>
    </div>`;
}

// Horas de estudo por SEMANA (barras verticais) com linha de meta semanal. Visão agregada
// que complementa o "Desempenho histórico" (dia a dia): mostra se a soma da semana bate a meta.
function graficoHorasSemana(serie, metaSemanalMin = 0) {
  const dados = serie || [];
  const algum = dados.some((s) => (s.tempoSeg || 0) > 0);
  if (!dados.length || !algum) return vazio("Sem horas registradas ainda\nRegistre estudo para ver suas horas por semana.", "", icone("bar-chart-3"));

  const W = 520, H = 200, padTop = 16, padBottom = 26, padR = eixoLargo() ? 26 : 14;
  const metaSeg = (metaSemanalMin || 0) * 60;
  const maxSeg = Math.max(1, ...dados.map((s) => s.tempoSeg || 0), metaSeg);
  // topo arredondado para a hora cheia acima (mín. 1h)
  const maxMin = Math.max(60, Math.ceil(maxSeg / 60 / 60) * 60);
  const rotulosY = [0, maxMin / 2, maxMin].map(fmtMin);
  const maxLabel = Math.max(...rotulosY.map((s) => s.length));
  const padL = Math.max(40, Math.round(maxLabel * (eixoLargo() ? 10 : 6.4)) + 12);
  const innerW = W - padL - padR;
  const innerH = H - padTop - padBottom;
  const n = dados.length;
  const yAt = (seg) => padTop + innerH - (seg / 60 / maxMin) * innerH;
  const slot = innerW / n;
  const bw = Math.min(34, slot * 0.62);

  const grades = [0, maxMin / 2, maxMin]
    .map((minv) => {
      const y = yAt(minv * 60);
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" class="g-grade"></line>
              <text x="${padL - 6}" y="${(y + 3).toFixed(1)}" class="g-eixo" text-anchor="end">${fmtMin(minv)}</text>`;
    })
    .join("");

  // Linha de meta semanal (se houver meta definida).
  let metaLn = "";
  if (metaSeg > 0) {
    const y = yAt(metaSeg);
    metaLn = `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" class="g-ref g-ref-meta"></line>
              <text x="${(W - padR).toFixed(1)}" y="${(y - 4).toFixed(1)}" class="g-ref-lbl g-ref-meta" text-anchor="end">meta ${fmtMin(metaSemanalMin)}</text>`;
  }

  const barras = dados
    .map((s) => {
      const cx = padL + slot * dados.indexOf(s) + slot / 2;
      const x = cx - bw / 2;
      const h = (s.tempoSeg / 60 / maxMin) * innerH;
      const y = padTop + innerH - h;
      const dd = s.inicio.slice(8, 10), mm = s.inicio.slice(5, 7);
      const atingiu = metaSeg > 0 && s.tempoSeg >= metaSeg;
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0, h).toFixed(1)}" rx="3" class="g-bar-sem${atingiu ? " g-bar-sem-ok" : ""}"${tipAttrs(`Semana de ${fmtData(s.inicio)}`, `${fmtMin((s.tempoSeg || 0) / 60)} · ${plural(s.sessoes, "sessão", "sessões")}`, atingiu ? "var(--success)" : "var(--primary)")}></rect>
              <text x="${cx.toFixed(1)}" y="${H - 8}" class="g-eixo" text-anchor="middle">${dd}/${mm}</text>`;
    })
    .join("");

  return `
    <div class="grafico-svg-wrap">
      <svg viewBox="0 0 ${W} ${H}" class="grafico-svg" data-gtip="barras" role="img" aria-label="Ritmo semanal: horas de estudo por semana × meta">
        ${grades}
        ${metaLn}
        ${barras}
      </svg>
    </div>`;
}

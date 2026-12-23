// Bootstrap: inicializa o store, monta o shell (navegação) e roteia as telas.
// Fontes da marca (bundladas localmente via @fontsource — offline-first p/ Tauri):
// Inter (texto) + JetBrains Mono (números: cronômetro e KPIs). Só o eixo de peso.
import renderGravacoes from "./screens/gravacoes.js";
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import { store } from "./store.js";
import { tentarSerAbaDona, pedirArmazenamentoPersistente } from "./persistence.js";
import { toast, toastCarregando, plural, confirmar, escolher } from "./ui.js";
import { preencherEntradaUnica } from "./entrada-unica.js";
import { esc, fmtMMSS } from "./util.js";
import { montarChat, atualizarChatVisibilidade } from "./chat.js";
import { registrarDecisorFlashcards } from "./fc-decisao.js";
import { abrirPaleta } from "./paleta.js";
import { ligarFaixasIA, ativarReveal, ativarCountUp } from "./ui.js";
import { montarCronometro, encaixarCronoNoTopo, setEstiloAlarme, montarCronoMini, setAoPedirRegistro, snapshot as cronoSnapshot, setModoTela as cronoFoco, onTick as cronoOnTick } from "./cronometro.js";
import { abrirRegistroSessao, abrirPropostaSessao } from "./registro-sessao.js";
import { observarClassificacao } from "./classificacao-ui.js";
import { iniciarCapturaErros, registrarErro } from "./erro-log.js";
import { dispararNotificacoesDevidas, iniciarAgendadorDiario } from "./notificacoes.js";
import { checarLicenca } from "./licenca.js";
import { verificarAtualizacao } from "./updater.js";
import { ligarLinksExternos } from "./abrir-link.js";
import { sincronizarNuvemAoFechar, iniciarSyncNuvemAuto } from "./sync-nuvem.js";
import { icone } from "./icones.js";
import { temNovidade, abrirNovidades } from "./novidades.js";
import { montarLembretesFab, abrirLembretes } from "./lembretes.js";
import { initTooltips, esconderTooltip } from "./tooltip.js";
import { iniciarListasProprias } from "./lista-escolha.js";
import { montarOrbs, setOrbsOffline } from "./orb.js";

iniciarCapturaErros(); // captura erros não tratados desde o início (para o relatório de diagnóstico)

import renderOnboarding, { iniciarFluxoNovoConcurso, onboardingEmCurso } from "./screens/onboarding.js";
import renderEdital, { faixaEditalMudou, anotarFoco as anotarFocoEdital, devolverFoco as devolverFocoEdital } from "./screens/edital.js";
import { abrirDadosConcurso } from "./screens/concurso-dados.js";
import renderHoje from "./screens/hoje.js";
import renderPratica, { renderPraticaCE } from "./screens/pratica.js";
import renderErros from "./screens/erros.js";
import renderFlashcards from "./screens/flashcards.js";
import renderCentralRevisoes from "./screens/central-revisoes.js";
import renderSimulados from "./screens/simulados.js";
import renderResumos from "./screens/resumos.js";
import renderDocumentos from "./screens/documentos.js";
import { renderLeiSeca, renderJurisprudencia } from "./screens/leiseca.js";
import renderCorrecao from "./screens/correcao.js";
import renderPlanejamento from "./screens/planejamento.js";
import renderDiagnostico from "./screens/diagnostico.js";
import renderMentor from "./screens/mentor.js";
import renderRevTopico from "./screens/revtopico.js";
import renderMapas from "./screens/mapas.js";
import renderConfig from "./screens/config.js";
import renderAjuda from "./screens/ajuda.js";
import renderComecar from "./screens/comecar.js";
import { iniciarMatematica } from "./matematica.js";

// Botões agrupados por função, cada grupo com uma família de cor (menos poluição):
// Rotina (azul) → Estudo (roxo) → Prática (verde) → Revisão (âmbar) → Sistema (neutro).
const ROTAS = [
  { id: "hoje", label: "Hoje", icone: "clock-3", cor: "#2563eb", grupo: "Rotina", render: renderHoje },
  { id: "planejamento", label: "Planejamento", icone: "calendar-days", cor: "#3b82f6", grupo: "Rotina", render: renderPlanejamento },
  { id: "diagnostico", label: "Acompanhamento", icone: "trending-up", cor: "#60a5fa", grupo: "Rotina", render: renderDiagnostico },
  { id: "mentor", label: "Mentor IA", icone: "compass", cor: "#4f9bf5", grupo: "Rotina", render: renderMentor },

  { id: "edital", label: "Edital", icone: "list-checks", cor: "#7c3aed", grupo: "Estudo", render: renderEdital },
  { id: "documentos", label: "Materiais", icone: "library", cor: "#7c3aed", grupo: "Estudo", render: renderDocumentos },
  { id: "leiseca", label: "Lei Seca", icone: "scroll-text", cor: "#7c3aed", grupo: "Estudo", render: renderLeiSeca },
  { id: "jurisprudencia", label: "Jurisprudência", icone: "scale", cor: "#7c3aed", grupo: "Estudo", render: renderJurisprudencia },
  // Fase 1: Resumos e Mapas são ARTEFATOS DE ESTUDO (criação); a revisão deles vive na Central.
  { id: "resumos", label: "Caderno", icone: "notebook-pen", cor: "#7c3aed", grupo: "Estudo", render: renderResumos },
  { id: "mapas", label: "Mapas mentais", icone: "network", cor: "#7c3aed", grupo: "Estudo", render: renderMapas },
  // Frente 66 (D-66b): Aulas gravadas é aba de Materiais (materiais-abas.js); a rota fica (links, chat, comandos).
  { id: "gravacoes", label: "Aulas gravadas", icone: "mic", cor: "#7c3aed", grupo: "Estudo", semNav: true, render: renderGravacoes }, // Onda 8

  { id: "pratica", label: "Questões", icone: "pencil-line", cor: "#059669", grupo: "Prática", render: renderPratica },
  // Fase 1: "Questões C/E" saiu da barra — vira modo dentro de Questões (rota preservada p/ deep-links).
  { id: "pratica-ce", label: "Questões C/E", icone: "check-check", cor: "#059669", grupo: "Prática", semNav: true, render: renderPraticaCE },
  { id: "correcao", label: "Escrita", icone: "square-pen", cor: "#059669", grupo: "Prática", render: renderCorrecao },
  { id: "simulados", label: "Simulados", icone: "clipboard-list", cor: "#059669", grupo: "Prática", render: renderSimulados },

  { id: "revisoes", label: "Revisões", icone: "calendar-check", cor: "#f59e0b", grupo: "Revisão", render: renderCentralRevisoes },
  { id: "flashcards", label: "Flashcards", icone: "layers", cor: "#f59e0b", grupo: "Revisão", render: renderFlashcards },
  // Fase 1: a LISTAGEM de Revisão de Tópicos é subconjunto da Central; o FLUXO continua
  // acessível (a Central e o Hoje navegam para cá) — só sai da barra lateral.
  { id: "revtopico", label: "Revisão de Tópicos", icone: "repeat-2", cor: "#f59e0b", grupo: "Revisão", semNav: true, render: renderRevTopico },
  { id: "erros", label: "Caderno de Erros", icone: "flag", cor: "#f59e0b", grupo: "Revisão", render: renderErros },

  { id: "config", label: "Configurações", icone: "settings", cor: "#64748b", grupo: "Sistema", render: renderConfig },
  // Guia: navegável (via botão em Configurações), mas FORA da barra lateral (semNav).
  { id: "ajuda", label: "Guia do sistema", icone: "circle-help", cor: "#64748b", grupo: "Sistema", semNav: true, render: renderAjuda },
  { id: "comecar", label: "Por onde começar", icone: "rocket", cor: "#64748b", grupo: "Sistema", semNav: true, render: renderComecar },
];

// Metadados leves das telas que aparecem na BARRA (exclui as semNav, como o Guia).
export const NAV_ITENS = ROTAS.filter((r) => !r.semNav).map(({ id, label, grupo, icone }) => ({ id, label, grupo, icone }));
// Telas que NUNCA podem ser ocultadas (a rotina e o próprio painel de ajustes).
export const NAV_FIXOS = ["hoje", "config"];
// Rota fora da barra que acende a entrada da tela-mãe (Frente 66: Aulas gravadas → Materiais).
const ROTA_NA_BARRA = { gravacoes: "documentos" };

// Ordem efetiva dos botões do MEIO (exclui hoje/config): respeita a ordem salva e
// acrescenta no fim qualquer botão ainda não ordenado. Usada na barra e em Configurações.
export function ordemNavEfetiva(ordemSalva) {
  const meio = NAV_ITENS.filter((it) => !NAV_FIXOS.includes(it.id)).map((it) => it.id);
  const salva = (ordemSalva || []).filter((id) => meio.includes(id));
  return [...salva, ...meio.filter((id) => !salva.includes(id))];
}

// Ordem fixa dos GRUPOS na barra (os grupos não se movem; os itens reordenam dentro).
export const GRUPOS_NAV = ["Rotina", "Estudo", "Prática", "Revisão", "Sistema"];

// Itens da barra agrupados e já ordenados dentro de cada grupo (fixos primeiro:
// HOJE encabeça a Rotina; Configurações é o único do Sistema, último).
export function gruposNav(cfg) {
  const ordem = ordemNavEfetiva(cfg.ordemNav);
  const idx = (id) => {
    const i = ordem.indexOf(id);
    return i < 0 ? 999 : i;
  };
  return GRUPOS_NAV.map((grupo) => {
    const itens = NAV_ITENS.filter((it) => it.grupo === grupo).sort((a, b) => {
      const af = NAV_FIXOS.includes(a.id);
      const bf = NAV_FIXOS.includes(b.id);
      if (af !== bf) return af ? -1 : 1; // fixo encabeça o grupo
      return idx(a.id) - idx(b.id);
    });
    return { grupo, itens };
  }).filter((g) => g.itens.length);
}

let rotaAtual = "hoje";
let rotaRenderizada = null; // última rota efetivamente montada (p/ animar só na TROCA de tela)
let navSecAbrindo = null; // seção da barra lateral que o usuário ACABOU de abrir (só ela anima)
let params = {};
let cleanupAtual = null;

// ROLAGEM DO USUÁRIO MANDA (v0.27). Todo redesenho troca o #content por um elemento novo: o
// gesto de rolagem em andamento (roda com inércia, touchpad, dedo) fica preso ao elemento velho
// e morre ali, e a posição era devolvida quatro vezes seguidas, por cima do que o usuário
// acabara de rolar. Com gravações em segundo plano (a sincronização ao abrir o app grava o
// progresso a cada segundo), a tela «fingia que descia» e voltava. Agora o redesenho que não
// veio de um gesto do usuário espera a rolagem parar, e a posição só é devolvida se ninguém
// rolou depois do redesenho começar. Medido em dev/e2e/e2e-v027.mjs.
const ROLAGEM_ATIVA_MS = 450;
let rolagemDoUsuarioEm = -Infinity; // último sinal de rolagem do usuário (performance.now)
let inerciaAte = -Infinity; // dedo solto: a página ainda desliza por inércia até este instante
let arrastandoBarra = false; // arrastando a barra de rolagem com o mouse
const usuarioRolando = () => { const t = performance.now(); return arrastandoBarra || t < inerciaAte || t - rolagemDoUsuarioEm < ROLAGEM_ATIVA_MS; };
let deteccaoRolagemLigada = false;
function ligarDeteccaoDeRolagem() {
  if (deteccaoRolagemLigada) return;
  deteccaoRolagemLigada = true;
  const op = { capture: true, passive: true };
  const marca = () => { rolagemDoUsuarioEm = performance.now(); };
  document.addEventListener("wheel", marca, op);
  // Inércia só depois de um toque que ROLOU: um toque simples num botão não pode atrasar o
  // redesenho do que ele gravou (auditoria do PR #137).
  // (O dedo treme uns pixels num toque: só conta como rolagem passando de 8 px.)
  let tocouERolou = false, toqueX = 0, toqueY = 0;
  document.addEventListener("touchstart", (e) => { tocouERolou = false; const t = e.touches[0]; if (t) { toqueX = t.clientX; toqueY = t.clientY; } }, op);
  document.addEventListener("touchmove", (e) => {
    const t = e.touches[0];
    if (!tocouERolou && t && Math.abs(t.clientX - toqueX) < 8 && Math.abs(t.clientY - toqueY) < 8) return;
    tocouERolou = true;
    marca();
  }, op);
  document.addEventListener("touchend", () => { if (tocouERolou) inerciaAte = performance.now() + 900; tocouERolou = false; }, op);
  const TECLAS_ROLAGEM = new Set(["PageDown", "PageUp", "ArrowDown", "ArrowUp", "Home", "End", " "]);
  document.addEventListener("keydown", (e) => {
    const t = e.target;
    if (!TECLAS_ROLAGEM.has(e.key) || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))) return;
    // F73: com Alt/Ctrl/Meta a seta é atalho (Alt+↑/↓ muda a ordem no dia), não rolagem; sem isto
    // o redesenho do atalho, agora que o ✓ é botão e não caixa nativa, esperava a «rolagem» parar.
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    // Espaço num botão, link ou controle aciona o controle (não rola): sem isto, o redesenho do
    // clique pelo teclado esperaria meio segundo.
    if (e.key === " " && t && t.closest && t.closest("button, a[href], summary, label, [role], [tabindex]:not(#content)")) return;
    marca();
  }, op);
  // Clique comum (não na barra de rolagem) encerra a inércia: o redesenho do clique é imediato.
  document.addEventListener("pointerdown", (e) => {
    const el = e.target;
    const naBarra = el && el.nodeType === 1 && el.scrollHeight > el.clientHeight && e.clientX >= el.getBoundingClientRect().left + el.clientLeft + el.clientWidth;
    if (naBarra) { arrastandoBarra = true; marca(); return; }
    inerciaAte = -Infinity; rolagemDoUsuarioEm = -Infinity;
  }, op);
  const soltar = () => { if (arrastandoBarra) { arrastandoBarra = false; marca(); } };
  document.addEventListener("pointerup", soltar, op);
  document.addEventListener("pointercancel", soltar, op);
}
// Sidebar de 2 níveis: quais grupos colapsáveis (Estudar/Praticar/Revisar) estão abertos.
// O grupo que contém a rota ativa é sempre mantido aberto.
let gruposNavAbertos = null;
// Celular: a gaveta ("Mais") abre com Estudar/Praticar/Revisar já expandidos — os grupos são
// semeados uma única vez, para o usuário ainda poder recolher o que não usa.
let gavetaSemeada = false;

const app = {
  store,
  navigate(id, p = {}) {
    rotaAtual = id;
    params = p;
    // Janelas (.mm-overlay), gaveta e painel do Mentor vivem FORA do #app — o render()
    // troca só o #app e não os remove. No computador isso passava batido (são caixas no meio
    // da tela); no celular cada um deles ocupa a tela inteira, então a tela nova abria ATRÁS
    // e a sensação era de que "gerou e não aconteceu nada". Fecha pelo próprio botão de
    // fechar da janela, para soltar o focus-trap e os listeners junto.
    document.querySelectorAll(".mm-overlay").forEach((ov) => ov.querySelector(".mm-close")?.click());
    document.body.classList.remove("nav-aberta"); // gaveta do celular
    // v0.25: só no celular/foco, onde o chat cobre a tela nova. No computador a conversa fica
    // aberta ao lado (o resultado de «Criei 3 questões» continua visível na tela de Questões).
    // E fecha pelo chat (inert + foco), não só escondendo: escondido sem inert, o campo
    // continuava recebendo Tab «no escuro».
    if (window.matchMedia("(max-width: 900px)").matches || document.querySelector(".fc-foco")) app.fecharChat?.();
    render(false); // navegar volta ao topo
    // A rolagem do DOCUMENTO (que aparece no celular quando a barra de endereço some/volta)
    // não é reiniciada pelo innerHTML — sem isto a tela nova abre "no meio".
    if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
  },
  toast,
  refresh: () => render(),
  get params() {
    return params;
  },
  // Fase 2: o chat do Mentor usa a rota atual para chips/contexto por tela.
  get rotaAtual() {
    return rotaAtual;
  },
};
// Handle de depuração (inofensivo): permite navegar/testar via console — window.app.navigate("leiseca").
if (typeof window !== "undefined") window.app = app;

function renderOnboardingFull(root) {
  root.innerHTML = `<div class="onboarding-wrap"></div>`;
  const cont = root.querySelector(".onboarding-wrap");
  return renderOnboarding(cont, app);
}

// Navegação de um atalho conforme seu tipo (tela / disciplina / tópico / simulado).
function navegarAtalho(a) {
  if (!a) return;
  if (a.tipo === "disciplina") app.navigate("edital", { focoDisciplinaId: a.alvo });
  else if (a.tipo === "topico") app.navigate("edital", { dossieTopicoId: a.alvo });
  // Atalho de Questões: abre a tela de Questões já filtrada pelo tópico escolhido.
  else if (a.tipo === "questoes") app.navigate("pratica", { topicoId: a.alvo });
  // Atalho de Simulado (legado): abre a tela de Simulados.
  else if (a.tipo === "simulado") app.navigate("simulados");
  else app.navigate(a.alvo);
}

function navHTML() {
  const cfg = store.get().config;
  const c = store.get().concurso;
  const ocultos = cfg.botoesOcultos || [];
  const rotaPorId = (id) => ROTAS.find((r) => r.id === id);
  // Selo de pendência no botão da barra (ponto âmbar pulsante + tooltip). Calculado uma vez.
  // Selo só para o que tem AGENDAMENTO/vencimento (ou lembrete periódico do Mentor). O
  // Caderno de Erros é uma lista sem prazo, então não recebe selo (nagaria para sempre).
  const fcVenc = store.flashcardsVencidos().length;
  const revTop = store.revisoesTopicoCount();
  const resumosRev = store.resumosParaRevisar();
  const selos = {
    // Fase 3: plano novo AINDA NÃO VISTO tem prioridade (a auto-análise roda no boot;
    // o selo é o que leva o aluno até ela). Sem plano novo, vale o lembrete periódico.
    mentor: store.mentorPlanoNaoVisto()
      ? "O Mentor preparou um plano novo para você"
      : store.mentorPrecisaReanalise() ? "Hora de rever seu progresso com o Mentor IA" : "",
    flashcards: fcVenc ? `${plural(fcVenc, "flashcard vencido", "flashcards vencidos")} para revisar` : "",
    // Fase 1: revtopico/resumos saíram da barra — o selo de vencimentos vive na Central.
    revisoes: revTop + resumosRev ? `${plural(revTop + resumosRev, "revisão vence", "revisões vencem")} hoje` : "",
  };
  const btn = (r, extraCls = "") =>
    r
      ? `<button class="nav-item ${extraCls} ${r.id === (ROTA_NA_BARRA[rotaAtual] || rotaAtual) ? "ativo" : ""}" data-rota="${r.id}" title="${esc(r.label)}" data-tip="${esc(r.label)}" data-tip-trilho>
          <span class="nav-ico">${icone(r.icone)}</span><span>${esc(r.label)}</span>
          ${selos[r.id] ? `<span class="nav-selo" data-tip="${esc(selos[r.id])}" data-tip-pos="cima-dir"></span>` : ""}
        </button>`
      : "";

  // Atalhos aparecem sempre na barra lateral (única localização desde a remoção da opção "Hoje").
  const atalhosNav = (cfg.atalhos || []);
  const atalhosHTML = atalhosNav.length
    ? `<div class="nav-grupo">Atalhos</div>` +
      atalhosNav
        .map(
          (a) => `<button class="nav-item" data-atalho="${a.id}">
            <span class="nav-ico">${icone(a.icone) || icone("star")}</span><span>${esc(a.nome)}</span>
          </button>`
        )
        .join("")
    : "";

  // Itens ordenados por grupo (reaproveita a ordenação/visibilidade existentes).
  const itensPorGrupo = {};
  for (const g of gruposNav(cfg)) {
    itensPorGrupo[g.grupo] = g.itens.filter((it) => NAV_FIXOS.includes(it.id) || !ocultos.includes(it.id));
  }

  // 1) As 4 áreas conceituais no topo (espinha do produto). Mentor IA com destaque visual.
  const AREAS = ["hoje", "planejamento", "diagnostico", "mentor"];
  const areasHTML = AREAS
    .filter((id) => NAV_FIXOS.includes(id) || !ocultos.includes(id))
    .map((id) => btn(rotaPorId(id), id === "mentor" ? "nav-mentor" : "nav-area"))
    .join("");

  // 2) Grupos colapsáveis (orientados por objetivo do usuário). Mapeiam os grupos
  //    técnicos existentes. O grupo da rota ativa fica sempre aberto.
  const COLAPSAVEIS = [
    { grupo: "Estudo", label: "Estudar" },
    { grupo: "Prática", label: "Praticar" },
    { grupo: "Revisão", label: "Revisar" },
  ];
  if (!gruposNavAbertos) gruposNavAbertos = new Set();
  const grupoDaRota = (rotaPorId(rotaAtual) || {}).grupo;
  if (COLAPSAVEIS.some((c) => c.grupo === grupoDaRota)) gruposNavAbertos.add(grupoDaRota);

  // No CELULAR a barra vira a gaveta do botão "Mais": ela é aberta de propósito, para
  // procurar um destino, e rola por conta própria. Abrir os 3 grupos de saída evita o toque
  // extra em cada um — no computador o rail continua abrindo só o grupo da tela atual.
  // Semeia UMA vez (não força a cada render): assim recolher um grupo continua funcionando.
  const ehGaveta = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(max-width: 900px)").matches;
  if (ehGaveta && !gavetaSemeada) {
    gavetaSemeada = true;
    COLAPSAVEIS.forEach((c) => gruposNavAbertos.add(c.grupo));
  }
  const colapsaveisHTML = COLAPSAVEIS.map(({ grupo, label }) => {
    const visiveis = itensPorGrupo[grupo] || [];
    if (!visiveis.length) return "";
    const aberto = !!cfg.sidebarColapsada || gruposNavAbertos.has(grupo);
    // Selo agregado: se fechado e algum item dentro tem pendência, sinaliza no cabeçalho.
    const temSelo = !aberto && visiveis.some((it) => selos[it.id]);
    return `<div class="nav-sec ${aberto ? "aberta" : ""}">
        <button class="nav-sec-head" data-grupo="${grupo}">
          <span class="nav-sec-label">${esc(label)}</span>
          ${temSelo ? `<span class="nav-selo" data-tip="Há pendências aqui dentro" data-tip-pos="cima-dir"></span>` : ""}
          <span class="nav-chev">${icone(aberto ? "chevron-down" : "chevron-right")}</span>
        </button>
        ${aberto ? `<div class="nav-sec-itens${grupo === navSecAbrindo ? " abrindo" : ""}">${visiveis.map((it) => btn(rotaPorId(it.id))).join("")}</div>` : ""}
      </div>`;
  }).join("");
  navSecAbrindo = null; // a animação vale só para este desenho

  // 3) Atalhos + Configurações no rodapé da navegação.
  const configHTML = (itensPorGrupo["Sistema"] || []).map((it) => btn(rotaPorId(it.id))).join("");
  const novidadeBadge = temNovidade(store);

  return `
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-logo"><svg class="marca-m" viewBox="0 0 28 28" role="img" aria-label="Mentor Concurso"><path d="M5 22V7.5l7.5 9 7.5-9V15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="20" cy="21" r="3" fill="var(--side-active)"/></svg></div>
        <div class="brand-txt">
          <div class="brand-nome">Mentor Concurso</div>
          ${
            // No celular a topbar é reservada à barra de comando, então o seletor aparece
            // aqui — onde o cargo já era mostrado. No desktop este fica oculto (o do topo
            // vale), porque a barra lateral pode estar recolhida.
            perfilSeletorHTML(store, "lateral") || `<div class="brand-sub">${esc(c ? c.cargo : "")}</div>`
          }
        </div>
        <button class="sidebar-toggle" data-toggle-sidebar title="Recolher / expandir o menu" aria-label="Recolher ou expandir o menu">${icone("chevrons-left")}</button>
      </div>
      <nav class="nav">
        <div class="nav-areas">${areasHTML}</div>
        <div class="nav-secs">${colapsaveisHTML}</div>
        ${atalhosHTML ? `<div class="nav-atalhos">${atalhosHTML}</div>` : ""}
        <div class="nav-sistema">
          <button class="nav-item" data-lembretes-menu title="Lembretes" data-tip="Lembretes" data-tip-trilho>${icone("notebook-pen")}<span>Lembretes</span></button>
          <button class="nav-item nav-novidades" data-novidades title="Novidades">${icone("sparkles")}<span>Novidades</span>${novidadeBadge ? '<span class="nov-badge"></span>' : ""}</button>
          ${configHTML}
        </div>
      </nav>
    </aside>`;
}

// Barra de comando no topo: gatilho VISÍVEL da paleta ⌘K (navegar + perguntar à IA).
// Não recria um input próprio — clicar (ou Ctrl/⌘+K) abre a paleta, que já tem o campo real
// e reusa 100% o motor do chat (interpretar → propor → confirmar → executar).
const EH_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/.test(navigator.platform || "");

// Saudação + data do topo. Extraída do topbarHTML para o watcher da virada do dia
// (setInterval no bootstrap) poder recomputar e comparar sem re-render global.
// `chave` identifica o par saudação+data corrente (vai num data-attr do chip).
function heyInfo(store) {
  const st = store.get();
  const hora = new Date().getHours();
  const saud = hora < 5 ? "Boa madrugada" : hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";
  const dataFmt = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  // O cargo saiu daqui e virou o SELETOR DE PERFIL (perfilSeletorHTML): este bloco é
  // reescrito pelo watcher da virada do dia, o que fecharia o menu aberto e destruiria
  // os listeners dele.
  return {
    chave: `${saud}|${dataFmt}`,
    html: `${esc(saud)} · <b>${esc(dataFmt)}</b>`,
  };
}

// Seletor de perfil (= concurso) no topo. Reusa o padrão de menu do app (.doc-mais +
// .doc-mais-pop), então herda posicionamento, foco de teclado e as duas paletas.
// Com um só perfil ele continua sendo o nome do concurso — só que clicável, revelando
// "Novo concurso" quando o usuário quiser um segundo.
// `onde`: "topo" (topbar, desktop) ou "lateral" (cabeçalho da barra lateral, celular).
// Dois lugares porque nenhum sozinho serve sempre: no celular a topbar é reservada à barra
// de comando, e no desktop a barra lateral pode estar RECOLHIDA (só ícones), o que
// esconderia o seletor. Cada um aparece na largura em que funciona; os handlers são
// plurais e cobrem os dois.
function perfilSeletorHTML(store, onde = "topo") {
  const perfis = store.perfis ? store.perfis() : [];
  if (!perfis.length) return "";
  const atual = perfis.find((p) => p.ativo) || perfis[0];
  const rotulo = atual.cargo || atual.nome;
  const item = (p) => {
    const detalhe = [p.topicos ? `${p.topicos} tópicos` : "", p.questoes ? `${p.questoes} questões` : ""]
      .filter(Boolean)
      .join(" · ");
    return `<button class="menu-item" data-perfil-ir="${esc(p.id)}"${p.ativo ? " disabled" : ""}>
      <span class="menu-ico">${p.ativo ? icone("check") : ""}</span>
      <span class="tb-perfil-nome">
        <span class="tb-perfil-rot">${esc(p.nome)}</span>
        ${detalhe ? `<span class="muted small">${esc(detalhe)}</span>` : ""}
      </span>
    </button>`;
  };
  return `
    <details class="doc-mais tb-perfil tb-perfil--${onde}">
      <summary class="tb-cargo" data-tip="${perfis.length > 1 ? "Trocar de concurso" : "Seus concursos"}" aria-label="Perfil: ${esc(atual.nome)}">
        <span class="tb-perfil-atual">${esc(rotulo)}</span>${icone("chevron-down")}
      </summary>
      <div class="doc-mais-pop tb-perfil-pop">
        <div class="menu-rotulo">${perfis.length > 1 ? "Concursos" : "Concurso"}</div>
        ${perfis.map(item).join("")}
        <div class="menu-sep"></div>
        <button class="menu-item" data-perfil-novo>Adicionar concurso</button>
        <button class="menu-item" data-perfil-dados>Dados do concurso</button>
        ${
          perfis.length > 1
            ? `<button class="menu-item menu-item-danger" data-perfil-remover>Remover este concurso</button>`
            : ""
        }
      </div>
    </details>`;
}

function topbarHTML(store) {
  const st = store.get();
  const hey = heyInfo(store);
  // Contexto persistente no topo (reusa os mesmos sinais da tela Hoje): prova + ofensiva.
  let provaChip = "";
  try {
    const m = store.metas ? store.metas() : null;
    const dias = m && typeof m.diasProva === "number" ? m.diasProva : null;
    const reta = store.retaFinal ? store.retaFinal() : { ativo: false };
    if (dias != null && dias >= 0)
      provaChip = `<div class="tb-chip${reta.ativo ? " urg" : ""}" data-tip="Contagem regressiva da prova">${icone("calendar")}<b>${dias}</b> ${dias === 1 ? "dia" : "dias"} p/ prova</div>`;
  } catch (_) {}
  let streakChip = "";
  try {
    const ofe = store.ofensiva ? store.ofensiva() : null;
    if (ofe && ofe.atual > 0)
      streakChip = `<button type="button" class="tb-chip tb-streak" data-nav="diagnostico" data-tip="Sequência de dias estudando: ver constância">${icone("flame")}<b>${ofe.atual}</b> ${ofe.atual === 1 ? "dia" : "dias"}</button>`;
  } catch (_) {}
  // Cronômetro e lembretes saíram do topo: agora são botões FLUTUANTES (cronometro.js e
  // lembretes.js), presentes em todas as telas inclusive no foco. Aqui no topo ficam prova
  // e ofensiva.
  return `
    <header class="topbar">
      <div class="topbar-inner">
        <div class="tb-hey" data-hey="${esc(hey.chave)}">${hey.html}</div>
        ${perfilSeletorHTML(store, "topo")}
        <div class="tb-sp"></div>
        ${provaChip}
        ${streakChip}
        <button class="cmdbar" data-cmdk type="button" data-tip="Paleta de comando: navegar ou perguntar ao Mentor" data-tip-pos="bottom">
          ${icone("sparkles")}
          <span class="cmdbar-ph"><span class="cmdbar-ph-longo">Ir para… ou perguntar</span><span class="cmdbar-ph-curto">Ir para…</span></span>
          <kbd class="cmdbar-kbd">${EH_MAC ? "⌘K" : "Ctrl K"}</kbd>
        </button>
        <button class="tb-tema" data-toggle-tema type="button" data-tip="Alternar tema (claro/escuro)" aria-label="Alternar tema">
          ${
            st.config.tema === "escuro"
              ? `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`
              : `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`
          }
        </button>
        <button class="tb-mentor" data-tb-mentor type="button" data-tip="Conversar com o Mentor" data-tip-pos="bottom" aria-label="Conversar com o Mentor">${icone("bot")}</button>
        <!-- Frente 66 (D-66c, revisto pelo usuário): VAGA do cronômetro no fluxo do topo, logo depois do Mentor.
             O cronômetro (#crono-fab, cronometro.js) mora fora do topo, que é redesenhado a cada tela, e se
             encaixa exatamente sobre esta vaga (encaixarCronoNoTopo). -->
        <span class="tb-crono-vaga" aria-hidden="true"></span>
      </div>
    </header>`;
}


// Barra inferior do mobile: três áreas + "Mais" (abre a sidebar como drawer). Sempre no DOM;
// só aparece via CSS abaixo do breakpoint. Onda 9: Cronômetro, Lembretes e Mentor (chat) ficam
// ENCAIXADOS à direita desta barra (CSS, fim do styles.css) em vez de flutuarem por cima da
// leitura; a tela "Mentor IA" segue no "Mais", e o botão do Mentor abre o chat. Rótulos curtos
// para caber em 360 px junto com os três botões.
// D-74r (F74 E7): um nome só em todos os aparelhos: "Planejamento" e "Acompanhamento" (sem rótulo curto).
const ROTULO_CURTO = {};
function bottomBarHTML() {
  const AREAS = ["hoje", "planejamento", "diagnostico"];
  const itens = AREAS.map((id) => {
    const r = ROTAS.find((x) => x.id === id);
    if (!r) return "";
    const ativo = id === rotaAtual;
    return `<button class="mbb-item ${ativo ? "ativo" : ""}" data-rota="${id}" title="${esc(r.label)}"${ativo ? ' aria-current="page"' : ""}>
      <span class="mbb-ico">${icone(r.icone)}</span><span class="mbb-lbl">${esc(ROTULO_CURTO[id] || r.label)}</span>
    </button>`;
  }).join("");
  // Redesign C13: rota fora das três (Mentor, Questões…) acende o «Mais» — a pessoa sabe onde está.
  const noMais = !AREAS.includes(rotaAtual);
  return `<nav class="mobile-bottombar" aria-label="Navegação principal">
    ${itens}
    <button class="mbb-item mbb-mais ${noMais ? "ativo" : ""}" data-mbb-mais${noMais ? ' aria-current="page"' : ""}><span class="mbb-ico">${icone("menu")}</span><span class="mbb-lbl">Mais</span></button>
  </nav>`;
}

// ===== Fase 8 (a11y): ARIA dos segmented (.seg) =====
// O markup dos .seg nasce em ~10 telas (todas já com role="tablist" no container, mas os
// botões sem semântica). Em vez de editar tela a tela, um pós-processo central aplica
// role="tab" + aria-selected (espelho da classe .on/.ativo). Um MutationObserver no body
// (childList + classe, debounce por frame) cobre re-renders internos das telas e segs
// dentro de modais — o custo por passada é um querySelectorAll barato.
function aplicarAriaSeg() {
  document.querySelectorAll(".seg").forEach((seg) => {
    if (!seg.hasAttribute("role")) seg.setAttribute("role", "tablist");
    if (seg.getAttribute("role") !== "tablist") return; // ex.: role="group" (não são abas)
    seg.querySelectorAll(":scope > button").forEach((b) => {
      if (b.getAttribute("role") !== "tab") b.setAttribute("role", "tab");
      const val = b.classList.contains("on") || b.classList.contains("ativo") ? "true" : "false";
      if (b.getAttribute("aria-selected") !== val) b.setAttribute("aria-selected", val);
    });
  });
}
// ===== Onda 9 (a11y): nome acessível de botões só com ícone, summaries e campos =====
// A auditoria (axe-core, 29/11/2026) achou 196 botões só com ícone sem nome (o leitor de tela
// dizia "botão"), summaries e campos de data/filtro sem rótulo. Todos já tinham a informação
// à vista: a dica (data-tip), o title, o placeholder ou o rótulo da pílula ao lado. Em vez de
// editar tela a tela, a mesma passada central do ARIA dos segmented copia esse texto para o
// aria-label de quem não tem nome nenhum. Não mexe em quem já tem texto, aria-label ou label.
function nomeDeDica(el) {
  const dica = el.getAttribute("data-tip") || el.getAttribute("title") || el.getAttribute("placeholder");
  if (dica) return dica;
  const vizinho = el.previousElementSibling;
  if (vizinho && /lbl|rot/.test(vizinho.className || "")) return vizinho.textContent.trim();
  return "";
}
function aplicarNomesAcessiveis() {
  document.querySelectorAll("button:not([aria-label]):not([aria-labelledby]), summary:not([aria-label]), [role=button]:not([aria-label]), a[href]:not([aria-label])").forEach((el) => {
    if (el.textContent.trim()) return;
    const n = nomeDeDica(el);
    if (n) el.setAttribute("aria-label", n);
  });
  document.querySelectorAll("select:not([aria-label]):not([aria-labelledby]), input:not([type=hidden]):not([aria-label]):not([aria-labelledby]), textarea:not([aria-label]):not([aria-labelledby])").forEach((el) => {
    if (el.closest("label") || (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`))) return;
    const n = nomeDeDica(el);
    if (n) el.setAttribute("aria-label", n);
  });
}
// ===== Onda 9: "Compartilhar" do celular (share_target do manifesto, vite.config.js) =====
// No Android, com o app instalado, o Mentor aparece no menu Compartilhar de outros apps. O
// texto/link chega como parâmetros na abertura (?compartilhado_texto=…); cai no "Mandar para o
// Mentor" da tela Hoje, já preenchido, para a pessoa conferir e mandar. O iPhone não tem esse
// recurso para apps da web (fica na tabela de limitações). A URL é limpa logo depois, para um
// recarregar não colar de novo.
let compartilhadoTratado = false;
function receberCompartilhado() {
  if (compartilhadoTratado || typeof location === "undefined") return;
  const q = new URLSearchParams(location.search);
  const partes = ["compartilhado_titulo", "compartilhado_texto", "compartilhado_link"].map((k) => (q.get(k) || "").trim()).filter(Boolean);
  if (!partes.length) { compartilhadoTratado = true; return; }
  if (!store.isOnboarded()) return; // espera o onboarding terminar
  compartilhadoTratado = true;
  // Título e texto às vezes chegam repetidos (o link vem dentro do texto no Android): sem duplicar.
  const texto = partes.filter((p, i) => !partes.some((o, j) => j !== i && o.length > p.length && o.includes(p))).join("\n");
  try { history.replaceState(null, "", location.pathname + location.hash); } catch (_) {}
  // Pelo rascunho da entrada única: sobrevive aos redesenhos do fim do carregamento.
  preencherEntradaUnica(texto);
  if (rotaAtual !== "hoje") app.navigate("hoje");
  setTimeout(() => toast("Recebido de outro aplicativo. Confira e toque em Adicionar.", "ok"), 150);
}
// Altura REAL da barra inferior do celular (muda com zoom, fonte maior e área segura do
// aparelho) em --altura-barra-inf: a rolagem automática desconta exatamente o que ela cobre.
let barraInfObserver = null;
function medirBarraInferior() {
  const barra = document.querySelector(".mobile-bottombar");
  if (!barra || barraInfObserver === barra) return;
  const aplicar = () => document.documentElement.style.setProperty("--altura-barra-inf", `${Math.ceil(barra.getBoundingClientRect().height)}px`);
  aplicar();
  if (typeof ResizeObserver === "function") { new ResizeObserver(aplicar).observe(barra); barraInfObserver = barra; }
}
let ariaSegObserver = null;
function iniciarAriaSeg() {
  if (ariaSegObserver) return;
  let agendado = false;
  const agendar = () => {
    if (agendado) return;
    agendado = true;
    requestAnimationFrame(() => { agendado = false; aplicarAriaSeg(); aplicarNomesAcessiveis(); });
  };
  ariaSegObserver = new MutationObserver(agendar);
  // Só childList/class: os setAttribute de role/aria-selected acima NÃO reentram no observer.
  ariaSegObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  agendar();
}

// ===== Celular: os 3 flutuantes (Assistente, cronômetro, lembretes) saem da frente =====
// Numa tela de ~390px os três círculos ficam permanentemente sobre a faixa de leitura. Aqui
// eles descem enquanto o dedo rola PARA BAIXO e voltam ao parar ou subir (body.fabs-ocultos
// faz o resto no CSS). Não se escondem com um popover/painel aberto — o painel some junto com
// o botão que o ancora. O listener é ligado no #content de cada render (nó novo a cada vez).
let ultimoScrollFab = 0;
function mostrarFabs() {
  document.body.classList.remove("fabs-ocultos");
}
// Enquanto se ESCREVE, os botoes saem da frente. O auto-ocultar por rolagem nao cobre este
// caso: digitar nao rola, entao numa resposta longa da Discursiva (ou no chat, ou num
// formulario) o botao fica parado POR CIMA do texto que se esta escrevendo. Mesma excecao da
// rolagem: cronometro em uso nao some, porque ali o botao e mostrador, nao atalho.
const CAMPOS_TEXTO = 'textarea, input:not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="range"]), [contenteditable=""], [contenteditable="true"]';
function ligarOcultarFabsAoDigitar() {
  document.addEventListener("focusin", (e) => {
    if (!e.target?.matches?.(CAMPOS_TEXTO)) return;
    if (document.querySelector("#crono-fab.ativo")) return;
    document.body.classList.add("fabs-digitando");
  });
  document.addEventListener("focusout", () => document.body.classList.remove("fabs-digitando"));
}

// O celular decide QUAL seletor abrir a partir do `accept`: havendo tipo de imagem na lista,
// iOS e varios Android abrem o seletor de MIDIA (camera/fotos/videos) e o navegador de arquivos
// — onde esta o PDF — nem aparece. Trocar "image/*" por tipos explicitos nao resolveu (testado
// no aparelho). Entao, em tela de TOQUE, tiramos o `accept` um instante antes de abrir: sem
// pista de tipo, o sistema mostra o navegador de arquivos inteiro e o PDF fica acessivel.
// Nao afrouxa validacao: quem decide o que fazer com o arquivo e o handler, pelo MIME real.
// So nos campos que aceitam DOCUMENTO — onde o campo e so de foto (a folha da discursiva),
// o seletor de midia e exatamente o certo e fica como esta.
function ligarSeletorDeArquivoNoToque() {
  if (!window.matchMedia || !matchMedia("(pointer: coarse)").matches) return;
  document.addEventListener("click", (e) => {
    const alvo = e.target;
    if (!alvo || !alvo.closest) return;
    const lbl = alvo.closest("label");
    const inp = alvo.matches && alvo.matches('input[type="file"]')
      ? alvo
      : lbl && (lbl.control && lbl.control.type === "file" ? lbl.control : lbl.querySelector('input[type="file"]'));
    if (!inp || !inp.getAttribute("accept")) return;
    if (!/pdf|text|json|csv|markdown/i.test(inp.getAttribute("accept"))) return; // campo so de imagem
    inp.dataset.acceptOriginal = inp.getAttribute("accept");
    inp.removeAttribute("accept");
  }, true);
}

function ligarAutoOcultarFabs(content) {
  if (!content) return;
  // TODO render (inclusive trocar de tela) começa com os botões à vista. Sem isto eles
  // ficavam escondidos "para sempre" depois de uma rolagem para baixo: a classe é do <body>,
  // que sobrevive à troca de tela, e a tela nova podia nem ter rolagem para revelá-los.
  mostrarFabs();
  ultimoScrollFab = content.scrollTop;
  content.addEventListener("scroll", () => {
    const y = content.scrollTop;
    const delta = y - ultimoScrollFab;
    if (Math.abs(delta) < 10) return; // ignora tremidas do dedo
    ultimoScrollFab = y;
    // Os popovers do cronômetro/lembretes usam o atributo `hidden` — sem o :not eles
    // contariam como "aberto" o tempo todo e os FABs nunca sumiriam.
    const abertoAlgum = document.querySelector("#chat-panel:not(.oculto), .cf-pop:not([hidden]), .lf-pop:not([hidden])");
    // Cronômetro RODANDO nunca some: ali o botão não é atalho, é mostrador — é onde o
    // usuário lê o tempo e pausa. Esconder o relógio em uso é perder informação.
    const cronoAtivo = !!document.querySelector("#crono-fab.ativo");
    // Some ao rolar PARA BAIXO; volta ao rolar PARA CIMA (delta < 0 zera a classe aqui
    // mesmo). Nada de voltar por tempo: rolar para baixo e parar quer dizer "estou lendo", e
    // reaparecer sozinho poria os botões de volta justamente sobre o trecho onde o usuário
    // parou. Quem decide é o gesto para cima — e a troca de tela também revela (mostrarFabs
    // no início desta função), então eles nunca ficam presos escondidos.
    document.body.classList.toggle("fabs-ocultos", delta > 0 && y > 90 && !abertoAlgum && !cronoAtivo);
  }, { passive: true });
}

function render(preservarScroll = true) {
  esconderTooltip(); // re-render/navegação destrói a âncora — sem isto o portal fica "preso" visível
  const root = document.getElementById("app");
  // E8 (F73): no Edital, o controle focado volta a ter o foco depois do redesenho (ver edital.js).
  const focoEdital = rotaAtual === "edital" && rotaRenderizada === "edital" ? anotarFocoEdital(document.getElementById("content") || root) : null;
  // Preserva a posição de rolagem entre re-renders (ex.: expandir uma disciplina),
  // para a tela não "pular" para o topo. Ao navegar, preservarScroll=false.
  const scrollAnterior = preservarScroll ? document.getElementById("content")?.scrollTop || 0 : 0;
  const navRolagem = root.querySelector(".sidebar .nav")?.scrollTop || 0; // o menu fica onde estava, também ao navegar
  if (cleanupAtual) {
    try { cleanupAtual(); } catch (_) {}
    cleanupAtual = null;
  }

  // Tema visual (claro/escuro): atributo no <html>, dirige todos os tokens de cor.
  const tema = store.get().config.tema === "escuro" ? "escuro" : "claro";
  document.documentElement.setAttribute("data-tema", tema);
  // Paleta de cores (02/12/2026): «floresta» é a do :root; as outras trocam os tokens.
  const pal = store.get().config.paletaCores;
  if (pal && pal !== "floresta") document.documentElement.setAttribute("data-paleta", pal);
  else document.documentElement.removeAttribute("data-paleta");

  // Paleta da marcação tricromática (acessibilidade/daltonismo): classe no body.
  const paleta = store.get().config.paletaMarcacao || "padrao";
  document.body.classList.toggle("paleta-daltonismo", paleta === "daltonismo");
  document.body.classList.toggle("paleta-contraste", paleta === "contraste");

  // Rail de ícones com hover-expand por padrão (a barra abre sobre o conteúdo ao passar o
  // mouse); "navFixa" fixa a barra aberta (botão «). Não afeta o cronômetro: o pill usa
  // --sidebar-w, então acompanha a largura automaticamente.
  document.body.classList.toggle("nav-rail", !store.get().config.navFixa);

  // No onboarding não há app ainda: esconde o cronômetro flutuante (o chat já some via JS).
  const noOnboarding = !store.isOnboarded() || onboardingEmCurso();
  document.body.classList.toggle("onboarding", noOnboarding);
  atualizarChatVisibilidade(!noOnboarding);
  if (noOnboarding) {
    cleanupAtual = renderOnboardingFull(root);
    return;
  }

  // Redesenho da MESMA tela (estado mudou): as animações de entrada (cartões que sobem, barras
  // que crescem, seções da barra lateral) não se repetem — repeti-las a cada gravação fazia a
  // tela piscar. Na troca de tela elas continuam.
  document.body.classList.toggle("redesenho", rotaAtual === rotaRenderizada);
  root.innerHTML = `
    <div class="shell">
      ${navHTML()}
      <div class="main-col">
        ${topbarHTML(store)}
        <main class="content" id="content"></main>
      </div>
    </div>
    <div class="nav-backdrop" id="nav-backdrop"></div>
    ${bottomBarHTML()}`;

  const nav = root.querySelector(".sidebar .nav");
  if (nav) {
    nav.scrollTop = navRolagem;
    // Na troca de tela (paleta, links), o item ativo aparece mesmo com o menu rolado.
    const ativo = rotaAtual !== rotaRenderizada && nav.querySelector(".nav-item.ativo");
    if (ativo) {
      const n = nav.getBoundingClientRect(), a = ativo.getBoundingClientRect();
      if (a.top < n.top) nav.scrollTop -= n.top - a.top;
      else if (a.bottom > n.bottom) nav.scrollTop += a.bottom - n.bottom;
    }
  }

  const fecharDrawer = () => document.body.classList.remove("nav-aberta");

  root.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      fecharDrawer(); // no mobile, navegar pela sidebar fecha o drawer
      const atl = btn.getAttribute("data-atalho");
      if (atl) {
        const a = (store.get().config.atalhos || []).find((x) => x.id === atl);
        navegarAtalho(a);
      } else {
        app.navigate(btn.getAttribute("data-rota"));
      }
    });
  });

  // Barra inferior (mobile): navegar pelas áreas + alternar o drawer "Mais".
  root.querySelectorAll(".mbb-item[data-rota]").forEach((b) => {
    b.addEventListener("click", () => { fecharDrawer(); app.navigate(b.getAttribute("data-rota")); });
  });
  root.querySelector("[data-toggle-sidebar]")?.addEventListener("click", () => {
    store.setConfig({ navFixa: !store.get().config.navFixa });
  });
  // Redesign C13: lembretes saíram do botão flutuante — o menu abre o mesmo painel do Hoje.
  root.querySelector("[data-lembretes-menu]")?.addEventListener("click", () => {
    document.body.classList.remove("nav-aberta");
    abrirLembretes(store, () => { if (rotaAtual === "hoje") render(); });
  });
  root.querySelector("[data-novidades]")?.addEventListener("click", () => {
    abrirNovidades(store);
    render(); // some o badge após ver
  });
  // Barra de comando no topo: abre a mesma paleta do atalho Ctrl/⌘+K.
  root.querySelector("[data-cmdk]")?.addEventListener("click", () => abrirPaleta(app));
  // Mentor ao lado do cronômetro (computador e celular): abre/fecha a conversa.
  root.querySelector("[data-tb-mentor]")?.addEventListener("click", () => {
    const painel = document.getElementById("chat-panel");
    if (painel && !painel.classList.contains("oculto")) document.getElementById("chat-fab")?.click();
    else if (typeof app.perguntarNoChat === "function") app.perguntarNoChat();
  });
  // Frente 66: o cronômetro ocupa a vaga logo depois do Mentor.
  encaixarCronoNoTopo();
  // Chips do topbar que navegam (ex.: ofensiva → constância).
  root.querySelectorAll("[data-nav]").forEach((b) => b.addEventListener("click", () => app.navigate(b.getAttribute("data-nav"))));
  // Toggle de tema no topbar (move a função que estava só em Configurações).
  root.querySelector("[data-toggle-tema]")?.addEventListener("click", () => store.setConfig({ tema: store.get().config.tema === "escuro" ? "claro" : "escuro" }));

  // ----- Seletor de perfil (concurso) -----
  // Trocar de perfil troca TODO o estudo à vista. Se houver cronômetro rodando, o tempo
  // seria contado para o concurso errado — então avisamos antes em vez de trocar calado.
  const trocarDePerfil = async (id) => {
    if (cronoSnapshot().running) {
      const ok = await confirmar(
        "O cronômetro está rodando. Trocando de concurso agora, o tempo em andamento não será registrado neste. Trocar mesmo assim?"
      );
      if (!ok) return;
    }
    const r = store.trocarPerfil(id);
    // A geração escreve no concurso ATIVO quando a resposta chega: trocar no meio faria o lote
    // inteiro cair no concurso novo. Aqui não há "trocar mesmo assim": é esperar.
    if (r === "gerando") {
      return void toast("Há uma geração em andamento. Espere ela terminar para trocar de concurso, senão as questões entram no concurso errado.", "erro");
    }
    if (r) {
      app.navigate("hoje");
      toast("Concurso trocado.");
    }
  };
  root.querySelectorAll("[data-perfil-ir]").forEach((b) =>
    b.addEventListener("click", () => trocarDePerfil(b.getAttribute("data-perfil-ir")))
  );
  root.querySelectorAll("[data-perfil-novo]").forEach((b) => b.addEventListener("click", () => {
    // Sem pedir nome aqui: quem pergunta "qual concurso você vai prestar?" é o onboarding,
    // logo em seguida. Perguntar nos dois lugares fazia o app guardar um nome de perfil e
    // um cargo diferentes, convivendo. O nome passa a ser derivado do concurso.
    // Criar concurso troca o ATIVO, e a geração escreve no ativo quando a resposta chega.
    if (store.criarPerfil() === "gerando") {
      return void toast("Há uma geração em andamento. Espere ela terminar para criar outro concurso, senão as questões entram no concurso novo.", "erro");
    }
    iniciarFluxoNovoConcurso(); // o fluxo do concurso novo tem começo e fim próprios
    app.navigate("hoje");
  }));
  // Frente 73, E9 (R2-19): nome, banca, cargo, órgão e ano num lugar só (antes, só «Renomear»).
  root.querySelectorAll("[data-perfil-dados]").forEach((b) => b.addEventListener("click", () => {
    b.closest("details")?.removeAttribute("open");
    abrirDadosConcurso(app);
  }));
  root.querySelectorAll("[data-perfil-remover]").forEach((b) => b.addEventListener("click", async () => {
    const atual = store.perfis().find((p) => p.ativo);
    if (!atual) return;
    const ok = await confirmar(
      `Remover "${atual.nome}" apaga o edital, os materiais, as questões, os flashcards e todo o histórico DESTE concurso. Os outros não são afetados, mas esta ação é irreversível.`
    );
    if (!ok) return;
    // Apagar o concurso ativo troca o ativo, e ainda destruiria o destino do lote em voo.
    if (store.removerPerfil(atual.id) === "gerando") {
      return void toast("Há uma geração em andamento. Espere ela terminar para remover o concurso.", "erro");
    }
    app.navigate("hoje");
    toast("Concurso removido.");
  }));

  // Gaveta do celular: o botão "Mais" declara o estado (aria-expanded) e o Esc fecha —
  // antes só o toque no fundo escuro ou num destino fechava, e leitor de tela não sabia
  // que aquele botão abria alguma coisa.
  const btnMais = root.querySelector("[data-mbb-mais]");
  const sincronizarMais = () => btnMais?.setAttribute("aria-expanded", document.body.classList.contains("nav-aberta") ? "true" : "false");
  btnMais?.setAttribute("aria-controls", "app-sidebar");
  root.querySelector(".sidebar")?.setAttribute("id", "app-sidebar");
  sincronizarMais();
  btnMais?.addEventListener("click", () => { document.body.classList.toggle("nav-aberta"); sincronizarMais(); });
  root.querySelector("#nav-backdrop")?.addEventListener("click", () => { fecharDrawer(); sincronizarMais(); });

  // Abre/fecha os grupos colapsáveis (Estudar/Praticar/Revisar) sem trocar de tela.
  root.querySelectorAll(".nav-sec-head").forEach((h) => {
    h.addEventListener("click", () => {
      const g = h.getAttribute("data-grupo");
      if (!gruposNavAbertos) gruposNavAbertos = new Set();
      if (gruposNavAbertos.has(g)) gruposNavAbertos.delete(g);
      else { gruposNavAbertos.add(g); navSecAbrindo = g; }
      render();
    });
  });

  const rota = ROTAS.find((r) => r.id === rotaAtual) || ROTAS[0];
  const content = root.querySelector("#content");
  // Movimento: fade suave SÓ quando a tela muda (não a cada re-render de estado), p/
  // tirar a sensação "seca" da troca instantânea sem piscar ao responder uma questão.
  if (rotaAtual !== rotaRenderizada) {
    content.classList.add("rota-enter");
    rotaRenderizada = rotaAtual;
  }
  content.setAttribute("data-rota", rota.id); // redesign C13: largura máxima por tela (CSS)
  cleanupAtual = rota.render(content, app) || null;
  if (focoEdital) devolverFocoEdital(content, focoEdital);
  ligarFaixasIA(content, app); // camada de IA contextual: ativa faixas de insight da tela
  ativarReveal(content); // FASE 0: revela seções [data-reveal] ao entrarem na viewport
  ativarCountUp(content); // FASE 0: anima números [data-count] (KPIs)
  iniciarAriaSeg(); // Fase 8 (a11y): role=tab/aria-selected nos .seg (liga o observer 1x)
  medirBarraInferior(); // --altura-barra-inf para a rolagem automática no celular
  receberCompartilhado(); // Onda 9: conteúdo vindo do "Compartilhar" do celular (uma vez por abertura)
  setOrbsOffline(!store.iaDisponivel()); // Fase 2: orb informa o estado (apagado sem IA)
  montarOrbs(document); // orb "vivo" (plasma canvas) em todo .orb novo; ignora os já montados
  ligarAutoOcultarFabs(content); // celular: os 3 flutuantes saem da frente ao rolar
  if (scrollAnterior) {
    // O #content é novo e nasce no topo: a posição volta já. Depois, reforça nos próximos
    // frames só se o navegador a cortou (conteúdo ainda sem medida; caso típico ao responder uma
    // questão, que redesenha a tela inteira) e só se o usuário não rolou desde o redesenho: antes
    // o reforço puxava de volta a rolagem que ele tinha acabado de fazer.
    const inicio = performance.now();
    content.scrollTop = scrollAnterior;
    const restaurar = () => {
      if (rolagemDoUsuarioEm > inicio || inerciaAte > inicio + 900 || arrastandoBarra) return;
      if (Math.abs(content.scrollTop - scrollAnterior) > 1) content.scrollTop = scrollAnterior;
    };
    requestAnimationFrame(() => { restaurar(); requestAnimationFrame(restaurar); });
    setTimeout(restaurar, 0);
  }
}

async function bootstrap() {
  // Janela flutuante do cronômetro (?crono=1): renderiza só o mini-relógio, sem
  // licença, store ou shell. Sincroniza com a janela principal via localStorage.
  // Detecta o modo "mini relógio" por HASH (#crono=1) ou query (?crono=1, legado). O hash é
  // usado porque, no app empacotado, uma query string em WebviewUrl::App quebra a resolução
  // do asset (procura "index.html?crono=1" literal) e a janela abre em branco.
  // 1) Marca SÍNCRONA injetada pelo Rust antes da página carregar (caminho mais confiável).
  let ehCrono = typeof window !== "undefined" && window.__MENTOR_CRONO__ === true;
  // 2) Por HASH (#crono=1) ou query (?crono=1, legado).
  if (!ehCrono) {
    ehCrono =
      typeof location !== "undefined" &&
      (new URLSearchParams(location.search).get("crono") === "1" || /(?:^|[#&])crono=1/.test(location.hash || ""));
  }
  // 3) Fallback: rótulo "crono" da janela Tauri (sync via metadata interna ou async pela API).
  if (!ehCrono && typeof window !== "undefined" && window.__TAURI_INTERNALS__) {
    try {
      const meta = window.__TAURI_INTERNALS__.metadata;
      const lbl = (meta && (meta.currentWindow || meta.currentWebview) || {}).label;
      if (lbl === "crono") ehCrono = true;
    } catch (_) {}
    if (!ehCrono) {
      try {
        const { getCurrentWebviewWindow } = await import("@tauri-apps/api/webviewWindow");
        ehCrono = getCurrentWebviewWindow().label === "crono";
      } catch (_) {}
    }
  }
  if (ehCrono) {
    montarCronoMini();
    return;
  }
  // Portão de licença (só atua no app empacotado com porteiro configurado).
  // Se barrar, a tela de ativação assume o #app e o boot do app não prossegue.
  const liberado = await checarLicenca();
  if (!liberado) return;
  // UMA ABA POR VEZ. Cada aba reescreve o estado inteiro a cada mudança: com duas abertas, a
  // segunda gravava por cima de tudo o que a primeira fez desde que carregou, calada. Verificado
  // ANTES do `init` para não montar meio app e depois pedir para fechar.
  // `mentor_ignorar_lock` é a escolha explícita de "estudar nesta janela" feita na tela abaixo.
  // Vive no sessionStorage: vale só para esta aba e some quando ela fecha, então a guarda volta
  // a valer na próxima abertura em vez de ficar desligada para sempre.
  const ignorarLock = (() => { try { return sessionStorage.getItem("mentor_ignorar_lock") === "1"; } catch (_) { return false; } })();
  if (!ignorarLock && !(await tentarSerAbaDona())) {
    mostrarTelaSegundaAba();
    return;
  }
  await store.init();
  // Espaço: sem isto o navegador trata a biblioteca inteira como cache descartável (o Safari
  // apaga o que não é tocado por alguns dias). Não pede nada ao usuário; o navegador concede
  // sozinho quando o app foi instalado ou tem uso frequente.
  pedirArmazenamentoPersistente();
  // A LEITURA do estado falhou: o store está travado para escrita e o app, em memória, tem o
  // estado padrão. Sem esta tela ele mostraria o ONBOARDING — e o primeiro clique gravaria o
  // vazio por cima de um banco que ele só não conseguiu LER. É verificação direta, e não
  // evento, porque o `init` acontece antes de qualquer listener existir.
  if (store.somenteLeitura()) {
    mostrarTelaRecuperacao(store.erroDeLeitura());
    return; // não monta o resto do app: nada de chat, sync ou agendador escrevendo por cima
  }
  // Reparo v0.22.1 (texto técnico do Planalto colado no fim de um artigo): avisa uma vez, por lei.
  const rep = store.reparoScriptLei ? store.reparoScriptLei() : null;
  if (rep && rep.artigos) {
    const porLei = Object.entries(rep.porNorma).map(([n, k]) => `${n}: ${plural(k, "artigo", "artigos")}`).join(" · ");
    setTimeout(() => toast(`Lei Seca corrigida (${porLei}): saiu um texto técnico do site do Planalto que tinha grudado no fim do artigo. Treino, respostas e anotações ficaram intactos.`, "ok"), 600);
  }
  montarChat(store, app); // widget flutuante persistente (fora do #app)
  // Etapa 3: um observador único desenha as fórmulas (KaTeX sob demanda) onde elas aparecerem.
  // Observa o <body>, e não só o #app: janelas e o Leitor vivem fora dele.
  iniciarMatematica(document.body);
  registrarDecisorFlashcards(store, app, toast); // fonte curta: perguntar antes de gravar flashcards
  // Paleta de comando ⌘K (launcher): de qualquer tela, navega rápido (offline) e repassa
  // pergunta/ação ao chat. Só liga depois do app pronto (não no onboarding/crono).
  document.addEventListener("keydown", (e) => {
    if (!e.defaultPrevented && (e.ctrlKey || e.metaKey) && !e.altKey && (e.key === "k" || e.key === "K")) {
      e.preventDefault();
      abrirPaleta(app);
    }
    // Nota rápida de qualquer tela (Onda 6). Alt+N: Ctrl+Shift+N é a janela anônima do navegador.
    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.code === "KeyN")) {
      e.preventDefault();
      import("./nota-rapida.js").then((m) => m.abrirNotaRapida(app));
    }
    // Esc fecha a gaveta do celular (teclado externo / tablet). Só age se ela estiver aberta
    // e não houver modal por cima — o modal tem o próprio Esc e vem primeiro.
    if (e.key === "Escape" && document.body.classList.contains("nav-aberta") && !document.querySelector(".mm-overlay, .modal-overlay, .paleta-overlay")) {
      document.body.classList.remove("nav-aberta");
      document.querySelector("[data-mbb-mais]")?.setAttribute("aria-expanded", "false");
    }
  });
  // ===== Menus de reticências (<details> com popover): fechar por fora e por Esc =====
  // Só a Lei Seca tinha isso; nas demais telas o menu contava com o re-render da ação para
  // sumir — e ações que abrem um modal (Renomear, Anexar link…) deixavam o menu aberto atrás.
  // No celular ficou evidente: o popover virou uma folha ancorada embaixo, longe do botão,
  // e tocar fora dele (o gesto natural para dispensar) não fazia nada.
  const menusAbertos = () =>
    [...document.querySelectorAll("details[open]")].filter((d) =>
      d.querySelector(":scope > .doc-mais-pop, :scope > .ls-mais-pop, :scope > .resumo-menu-pop")
    );
  document.addEventListener("pointerdown", (e) => {
    menusAbertos().forEach((d) => { if (!d.contains(e.target)) d.open = false; });
  }, true);
  // Escolher uma opção fecha o menu. Em fase de bolha, depois do handler da própria ação.
  document.addEventListener("click", (e) => {
    const pop = e.target.closest?.(".doc-mais-pop, .ls-mais-pop, .resumo-menu-pop");
    // `data-fica`: a lista de subitens (F73 E10) fica aberta enquanto o usuário marca; fecha por fora e pelo Esc.
    // F75: o grupo que expande dentro do ⋯ («Organizar», «Gerenciar arquivo e sumário») não é uma opção: o menu fica.
    if (pop && !pop.hasAttribute("data-fica") && !e.target.closest(".menu-grupo")) pop.closest("details")?.removeAttribute("open");
  });
  // Esc com o foco num item do menu (Tab entra nele): o foco volta ao ··· que o abriu, em vez de cair no <body>.
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const ae = document.activeElement;
    menusAbertos().forEach((d) => { const dentro = ae && d.contains(ae) && ae !== d.querySelector(":scope > summary"); d.open = false; if (dentro) d.querySelector(":scope > summary")?.focus({ preventScroll: true }); });
  });

  ligarOcultarFabsAoDigitar();
  ligarSeletorDeArquivoNoToque();
  montarCronometro(app); // cronômetro flutuante global (FAB único) que acompanha entre telas
  montarLembretesFab(store); // FAB de lembretes (acima do cronômetro), presente em todas as telas

  // Scroll-chaining: em alguns WebViews (app desktop), uma caixa com scroll próprio (overflow:auto,
  // ex.: o trecho de um tópico no sumário) "prende" a roda do mouse mesmo já no limite e a página
  // não continua. Este handler encaminha o scroll para a área de conteúdo quando a caixa interna já
  // chegou ao topo/fundo — mantendo o scroll interno da caixa enquanto houver o que rolar dentro.
  document.addEventListener(
    "wheel",
    (e) => {
      const box = e.target.closest && e.target.closest(".doc-corpo");
      if (!box) return;
      const podeRolarBox = box.scrollHeight > box.clientHeight + 1;
      const noLimite = !podeRolarBox || (e.deltaY > 0
        ? Math.ceil(box.scrollTop + box.clientHeight) >= box.scrollHeight
        : box.scrollTop <= 0);
      if (!noLimite) return; // a caixa ainda pode rolar nessa direção → deixa a caixa rolar
      const cont = box.closest(".content");
      if (cont && cont.scrollHeight > cont.clientHeight + 1) {
        cont.scrollTop += e.deltaY;
        e.preventDefault();
      }
    },
    { passive: false }
  );
  // O botão "Registrar" do flutuante abre a janela de registro (modo cronômetro).
  // Onda 3: parar o cronômetro abre a PROPOSTA de um toque; o formulário completo fica em "Ajustar".
  setAoPedirRegistro(() => abrirPropostaSessao(store, app));
  initTooltips(); // tooltips via portal (imunes a overflow:hidden dos ancestrais)
  iniciarListasProprias(); // v0.24c: lista própria nos <select> (nada da lista do sistema)
  setEstiloAlarme(store.get().config.somAlarme); // aplica a preferência de som do alarme
  // Re-render em qualquer mudança de estado — EXCETO com o Modo Foco aberto.
  // Com o overlay no ar, cada tela troca o miolo NO LUGAR (atualizarFocoFlash /
  // atualizarOverlayFoco / atualizarFocoRev / o `atualizar()` da leitura em foco). Um render
  // global aqui recriaria o `.fc-foco` e re-dispararia a animação de entrada (`fq-fade`), que
  // é exatamente o "parece que recarregou" ao passar de card — quase invisível no desktop e
  // muito evidente no celular, onde reconstruir o app inteiro custa caro. Quem fecha o foco
  // sempre chama `app.refresh()`, então a tela de trás volta atualizada.
  // Página do Caderno em edição ([data-sem-rerender], 01/12/2026): o salvamento automático grava a
  // cada pausa na digitação; redesenhar o app aí tiraria o cursor do lugar. O redesenho fica
  // PENDENTE e acontece quando o foco sai da página — depois do clique que tirou o foco (o
  // listener de clique no document roda depois dos da tela) ou, sem clique (Tab), logo em seguida.
  // A MOLDURA do app não rola: só o #content. Um «ir até o item» (scrollIntoView) consegue rolar
  // até ancestrais com overflow:hidden — a faixa do topo subia e ficava encoberta, enquanto a
  // pílula do cronômetro (fixa) continuava no lugar. Qualquer rolagem da moldura volta a zero.
  document.addEventListener("scroll", (e) => {
    const t = e.target === document ? document.scrollingElement : e.target;
    if (t && t.scrollTop && (t === document.scrollingElement || t === document.body || (t.matches && t.matches("#app, .shell, .main-col")))) t.scrollTop = 0;
  }, true);
  ligarLinksExternos(); // app de computador: links externos abrem no navegador padrão
  let renderPendente = false;
  let pendenteDoFundo = false; // o redesenho pendente veio da rodada de fundo do Mentor
  // Campo marcado com [data-manter-foco] (busca do Caderno) volta a ter foco e cursor depois do
  // redesenho — senão o clique que tirou o foco da página caía num campo que deixava de existir.
  const renderMantendoFoco = () => {
    renderPendente = false; pendenteDoFundo = false; // este desenho já leva o que estava pendente (L4 da auditoria F73)
    const ae = document.activeElement;
    const chave = ae && ae.getAttribute && ae.getAttribute("data-manter-foco");
    const pos = chave && typeof ae.selectionStart === "number" ? ae.selectionStart : null;
    render();
    if (!chave) return;
    const novo = document.querySelector(`[data-manter-foco="${chave}"]`);
    if (novo) { novo.focus(); if (pos !== null) try { novo.setSelectionRange(pos, pos); } catch (_) { /* tipo sem cursor */ } }
  };
  // v0.24l: uma janela aberta SOBRE a página em edição (o link do editor, por exemplo) também conta
  // como edição: redesenhar ali recriava o editor e a seleção guardada apontava para o antigo.
  // v0.27: o painel de expressão matemática do editor (.rt-mat) também (no teclado o foco anda nele).
  const editando = () => { const ae = document.activeElement; return !!(ae && ae.closest && (ae.closest("[data-sem-rerender]") || (ae.closest(".modal-overlay, .rt-mat") && document.querySelector("[data-sem-rerender]")))); };
  // Rodada de fundo do Mentor (F73, E9/E11; auditoria M1/M2): o que ela grava só aparece no Edital. Fora dele,
  // as gravações do fundo não redesenham nada; no Edital (e na fila do Hoje), o redesenho espera o usuário
  // terminar o que está fazendo: ··· ou janela aberta, campo com foco (o filtro perdia letras) ou o foco andando
  // pela lista no teclado (só o foco de teclado: o clique do mouse num ✓ deixa o foco na lista e prendia a faixa,
  // reauditoria F73, N1). Antes, cada gravação redesenhava a tela, fechava o menu e tirava o foco.
  const ocupadoNaTela = () => {
    const ae = document.activeElement;
    return !!document.querySelector(".mm-overlay, .modal-overlay, details[open].doc-mais")
      || !!(ae && ae.matches && (ae.matches("input, textarea, select, [contenteditable]") || (ae.closest(".ed-lista") && ae.matches(":focus-visible"))));
  };
  const segurandoFundo = ocupadoNaTela;
  const descarregar = () => { if (pendenteDoFundo && segurandoFundo()) return; if (renderPendente && !editando()) { pendenteDoFundo = false; renderPendente = false; if (!document.querySelector(".fc-foco")) renderMantendoFoco(); } };
  document.addEventListener("focusout", () => { if (renderPendente) setTimeout(descarregar, 900); });
  document.addEventListener("click", () => { if (renderPendente) setTimeout(descarregar, 0); });
  document.addEventListener("keyup", () => { if (renderPendente) setTimeout(descarregar, 0); });
  document.addEventListener("toggle", () => { if (renderPendente) setTimeout(descarregar, 0); }, true);
  // v0.27: gravação durante uma rolagem (sincronização, fila de conteúdo, autoanálise) espera a
  // rolagem parar; várias gravações nesse meio viram um redesenho só.
  ligarDeteccaoDeRolagem();
  let esperaRolagem = null;
  const redesenharQuandoParar = () => {
    if (esperaRolagem) return;
    const tentar = () => {
      if (usuarioRolando()) { esperaRolagem = setTimeout(tentar, 150); return; }
      esperaRolagem = null;
      if (document.querySelector(".fc-foco")) return;
      if (editando()) { renderPendente = true; return; }
      renderMantendoFoco();
    };
    esperaRolagem = setTimeout(tentar, 150);
  };
  store.subscribe((_st, info) => {
    // Só o status da sincronização mudou: nada visível fora de Configurações (redesenhar a
    // cada sincronização fazia a tela inteira piscar a cada poucos minutos).
    if (info && info.soMeta && rotaAtual !== "config") return;
    // N14 (Frente 73): a tela já trocou o que mudou (o ✓ do tópico no Edital); não refaz tudo.
    if (info && info.soLocal) return;
    if (document.querySelector(".fc-foco")) return;
    if (info && info.fundo) {
      if (rotaAtual !== "edital") return; // nada fora do Edital mostra o que a rodada grava
      if (segurandoFundo()) { renderPendente = true; pendenteDoFundo = true; return; }
    }
    if (editando()) { renderPendente = true; return; }
    if (usuarioRolando()) return redesenharQuandoParar();
    renderMantendoFoco();
  });
  render();
  // Virada do dia / da faixa horária com o app aberto: saudação e data do topo são
  // calculadas no render, então ficariam defasadas. Watcher registrado UMA vez no boot
  // (não por render): a cada 60s compara a chave exibida (data-hey) com a atual e, se
  // mudou, atualiza SÓ o chip do topo — sem re-render global.
  setInterval(() => {
    const el = document.querySelector(".topbar .tb-hey");
    if (!el) return;
    const hey = heyInfo(store);
    if (el.getAttribute("data-hey") !== hey.chave) {
      el.setAttribute("data-hey", hey.chave);
      el.innerHTML = hey.html;
    }
  }, 60000);
  // Accountability (dir.3): dispara as notificações devidas (só no desktop/Tauri).
  dispararNotificacoesDevidas(store);
  // Agendador do lembrete diário (toast no app + notificação do SO no desktop).
  iniciarAgendadorDiario(store);
  // Checagem silenciosa de atualização (só no app empacotado e com updater configurado).
  verificarAtualizacao({ silencioso: true });
  // Mentor IA: auto-análise SEMANAL (1×/semana, mesmo sem clique) — só roda se IA
  // conectada, houver atividade, ≥7 dias e o usuário não desligou em Config.
  // Fase 3: quando ela RODA, o aluno fica sabendo (toast + selo na barra) — antes o
  // resultado ficava mudo numa aba e o momento de maior mágica era desperdiçado.
  // Onda 6 (A17, decisão do usuário): a análise roda sozinha uma vez ao dia, na primeira entrada do dia (não só no boot
  // semanal). Com o app aberto de um dia para o outro, a volta à janela no dia seguinte conta como entrada.
  const analisarSeDevido = () => store.autoAnalisarMentorSeDevido().then((rodou) => {
    if (rodou) {
      // Se a autonomia aplicou algo sozinha, o aviso diz (o detalhe está na tela do Mentor).
      const aa = (store.get().config.mentorPlano || {}).autoAplicado;
      const n = aa ? Object.values(aa.porTipo || {}).reduce((s, k) => s + k, 0) : 0;
      toast(n ? `Preparei a proposta da semana; ${n === 1 ? "1 item já entrou" : `${n} itens já entraram`} sozinho${n === 1 ? "" : "s"} pelo seu nível de autonomia.` : "Analisei o seu estudo e atualizei a proposta da semana para você revisar.", "ok", {
        acaoLabel: "Ver plano",
        duracao: 9000,
        onAcao: () => app.navigate("mentor"),
      });
    }
  });
  analisarSeDevido();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") analisarSeDevido(); });
  // Sincronização: ao ABRIR, puxa o mais recente da nuvem do usuário (se conectado).
  // Dois canais independentes: por arquivo (Drive/OneDrive, desktop) e por senha (celular + PC).
  // A nuvem por senha (celular + PCs) fica AUTOMÁTICA: abre, volta ao foco, alterou, saiu.
  iniciarSyncNuvemAuto();
  // Busca nos materiais (Onda 2): o índice por página leva alguns segundos para montar com a
  // biblioteca inteira. Montado aqui, depois que a tela já abriu e em fatias, a primeira
  // pergunta ao Mentor não espera por ele.
  // Onda 8: as transcrições das aulas (blob deste aparelho) entram na memória ANTES, para o chat achá-las.
  setTimeout(() => { try { store.carregarTranscricoes().catch(() => {}).then(() => store.garantirIndiceLexico()).catch(() => {}); } catch (_) {} }, 8000);
  // Onda 3c (A2/C5): a busca por SIGNIFICADO se prepara sozinha, em segundo plano, no ritmo e no orçamento da cota
  // de embeddings (store.iniciarIndiceAuto). Os testes automáticos desligam (dev/e2e/perfil.mjs).
  try { if (localStorage.getItem("mentor_indice_auto") !== "desligado") store.iniciarIndiceAuto(); } catch (_) { store.iniciarIndiceAuto(); }
  // Onda 7: novidades oficiais. Quem estuda jurisprudência recebe o aviso «Saiu o Informativo N»
  // (consulta ao STF/STJ no máximo a cada 12 h; cada número é avisado uma vez só).
  setTimeout(async () => {
    try {
      if (!(store.get().indicacoes || []).some((i) => i.tipo === "juris")) return;
      const inf = await import("./informativos.js");
      const e = await inf.verificarNovidades();
      for (const nv of inf.novidadesPendentes(store.get())) {
        if ((e.avisados || {})[nv.trib] >= nv.n) continue;
        // F74 E9 (§9, D23): o aviso foi para a faixa do Mentor da Jurisprudência; aqui só registra que já foi visto.
        inf.marcarAvisado(nv.trib, nv.n);
      }
      if (app.rotaAtual === "jurisprudencia") app.refresh();
    } catch (_) { /* sem rede: tenta na próxima abertura */ }
  }, 15000);
  // Onda 3: "Classifiquei em X · mudar" em todo formulário conhecido (tela ou janela).
  observarClassificacao(store);
  // A fila "a confirmar" do Hoje ganha os vínculos suspeitos quando o cálculo de fundo termina.
  // Vem da rodada de fundo: espera o usuário terminar o que está fazendo, como no Edital.
  window.addEventListener("mentor:fila", () => {
    if (rotaAtual !== "hoje") return;
    if (ocupadoNaTela()) { renderPendente = true; pendenteDoFundo = true; return; }
    renderMantendoFoco();
  });
  // Frente 73, E9: o progresso e a proposta do Mentor aparecem na faixa do Edital. Redesenha só quando o
  // usuário não está no meio de algo (menu aberto, janela aberta, campo com foco); senão, fica pendente e sai
  // quando ele termina (descarregar), sem esperar outro desenho (reauditoria F73, N1).
  const edLivre = () => rotaAtual === "edital" && !ocupadoNaTela();
  let edRedesenho = null;
  const pedirRedesenhoEdital = () => { if (edRedesenho) return; edRedesenho = setTimeout(() => { edRedesenho = null; if (rotaAtual !== "edital" || !faixaEditalMudou(store)) return; if (edLivre()) render(); else { renderPendente = true; pendenteDoFundo = true; } }, 400); };
  // Só redesenha se a faixa mudou (progresso, proposta nova, vínculo confirmado): o fundo sem novidade
  // não troca as linhas embaixo do clique.
  const seFaixaMudou = () => { if (rotaAtual === "edital" && faixaEditalMudou(store)) pedirRedesenhoEdital(); };
  window.addEventListener("mentor:relevancia", seFaixaMudou);
  window.addEventListener("mentor:fila", seFaixaMudou);
  // Espera pelo limite por minuto do Google (src/ia-cota.js): o Mentor espera sozinho e diz isso,
  // uma vez a cada 2 minutos, para a pessoa não achar que travou.
  let avisouEsperaEm = 0;
  // Frente 72: a fonte tinha questões de prova (lista de exercícios, prova anterior). A geração não para: usa a teoria
  // e deixa as questões de prova de fora; o aviso diz isso uma vez por fonte.
  window.addEventListener("mentor:retirou-prova", (e) => {
    const nomes = (e.detail && e.detail.nomes) || [];
    toast(`${nomes.length === 1 ? `“${nomes[0]}” tem` : "A fonte tem"} questões de prova: gero pela teoria e deixo as questões de prova de fora, para você não treinar com a resposta já vista.`, "info", { grupo: "retirou-prova", duracao: 9000 });
  });
  window.addEventListener("mentor:ia-espera", (e) => {
    const s = Math.ceil(((e.detail && e.detail.ms) || 0) / 1000);
    const sobrecarga = e.detail && e.detail.motivo === "sobrecarga";
    if (s < 5 || (!sobrecarga && Date.now() - avisouEsperaEm < 120000)) return;
    avisouEsperaEm = Date.now();
    toast(sobrecarga
      ? `O Google está sobrecarregado agora. Tento de novo sozinho em ${s} s; não precisa fazer nada.`
      : `A IA chegou ao limite por minuto do Google. Continuo sozinho em ${s} s.`, "info", { grupo: "ia-espera" });
  });
  // E garante a sincronização ao FECHAR o app.
  ligarSyncAoFechar();

  // CONTEÚDO SOB DEMANDA: num aparelho que só tem o esqueleto, pedir "10 questões desta aula"
  // dispara um download antes da geração. Sem aviso, a espera parece travamento — e o pedido
  // pode ter vindo do chat, de um atalho ou de qualquer tela, então o aviso mora aqui, num
  // lugar só, ouvindo o evento que o store emite.
  let fecharAvisoConteudo = null;
  // Entrou num cofre que já existe usando uma senha curta (criada quando o mínimo era 6).
  // Não bloqueia: trocar a senha muda o ENDEREÇO do cofre, então é decisão do usuário, com
  // calma, e não algo para empurrar no meio de um login.
  window.addEventListener("mentor:senha-fraca", (ev) => {
    const min = ((ev && ev.detail) || {}).minimo || 12;
    toast(
      `A senha do seu cofre é curta (menos de ${min} caracteres). Ela é o endereço E a chave dos seus dados: ` +
      `considere trocá-la por uma frase de 3 ou 4 palavras em Configurações.`,
      "erro"
    );
  });

  // Gravação que falhou. Antes morria num `console.error`: o aluno estudava e o dia não tinha
  // sido salvo, sem nada na tela. O aviso é PERSISTENTE de propósito (não é toast de 3 s) —
  // continuar estudando por cima de um app que não grava é o pior dos dois mundos.
  let avisoGravacao = null;
  window.addEventListener("mentor:gravacao", (ev) => {
    const d = (ev && ev.detail) || {};
    if (avisoGravacao) { avisoGravacao.remove(); avisoGravacao = null; }
    if (d.ok) return void toast("Consegui salvar. Seus dados estão gravados.", "ok");
    const faixa = document.createElement("div");
    faixa.className = "aviso-gravacao";
    faixa.setAttribute("role", "alert");
    faixa.innerHTML = `<span>${d.espaco
      ? "<b>Acabou o espaço para salvar.</b> O que você fizer agora pode se perder. Libere espaço (ou apague um concurso que não usa) e tente de novo."
      : "<b>Não consegui salvar.</b> O que você fizer agora pode se perder. Não feche o app antes de tentar de novo."}</span>
      <button class="btn btn-sm" data-regravar>Tentar salvar de novo</button>`;
    faixa.querySelector("[data-regravar]").addEventListener("click", async (e) => {
      e.target.disabled = true;
      e.target.textContent = "Salvando…";
      if (!(await store.tentarGravarDeNovo())) {
        e.target.disabled = false;
        e.target.textContent = "Tentar salvar de novo";
      }
    });
    document.body.appendChild(faixa);
    avisoGravacao = faixa;
  });
  // Fila de gerações (Onda 2): a segunda geração não é recusada; espera a vez e começa sozinha.
  window.addEventListener("mentor:geracao-fila", (ev) => {
    const d = (ev && ev.detail) || {};
    const rot = String(d.rotulo || "").trim();
    toast(`Na fila${rot ? ` (${rot.slice(0, 50)})` : ""}: começa sozinha quando a geração em andamento terminar.`, "ok", { grupo: "fila-geracao" });
  });
  window.addEventListener("mentor:conteudo", (ev) => {
    const d = (ev && ev.detail) || {};
    if (d.fase === "baixando") {
      if (fecharAvisoConteudo) fecharAvisoConteudo();
      fecharAvisoConteudo = toastCarregando(`Baixando “${String(d.titulo || "material").slice(0, 46)}”…`);
    } else if (d.fase === "fim") {
      if (fecharAvisoConteudo) { fecharAvisoConteudo(); fecharAvisoConteudo = null; }
      // `silencioso`: quem pediu já mostra a própria mensagem (o leitor, Etapa 4 M9) — uma só.
      if (!d.ok && !d.silencioso) toast("Não consegui baixar o conteúdo deste material agora.", "erro");
    }
  });
}

// Segunda aba do mesmo app. Não é erro: é a situação normal de quem tem o PWA instalado e abre
// a mesma URL no navegador. O que não pode é as duas gravarem, porque cada uma reescreve o
// estado inteiro e a última a salvar apaga o trabalho da outra.
function mostrarTelaSegundaAba() {
  const tela = document.createElement("div");
  tela.className = "recuperacao-overlay";
  tela.setAttribute("role", "alertdialog");
  tela.setAttribute("aria-modal", "true");
  tela.innerHTML = `<div class="recuperacao-caixa">
    <h2>O Mentor já está aberto em outra janela</h2>
    <p>Para não perder nada, o app funciona numa janela por vez: se as duas gravassem, a última a
    salvar apagaria o que você fez na outra.</p>
    <p class="muted small">Volte para a janela onde já estava estudando. Se ela não existe mais
    (fechou sem querer, travou), use o botão abaixo.</p>
    <div class="recuperacao-acoes">
      <button class="btn btn-primary" data-recarregar>Tentar de novo</button>
      <button class="btn btn-ghost" data-assumir>Estudar nesta janela</button>
    </div>
  </div>`;
  tela.querySelector("[data-recarregar]").addEventListener("click", () => location.reload());
  tela.querySelector("[data-assumir]").addEventListener("click", async () => {
    const ok = await confirmar(
      "Assumir aqui só é seguro se a outra janela estiver realmente fechada. Se ela ainda estiver aberta e você mexer nas duas, uma vai apagar o trabalho da outra. Continuar?"
    );
    if (!ok) return;
    // Não há como "roubar" o lock: quem o tem é a outra aba. O que dá para fazer é seguir sem
    // ele, que é exatamente o comportamento de antes desta guarda, agora com o usuário ciente.
    // Não há como "roubar" um Web Lock: quem o tem é a outra aba. O que dá para fazer é seguir
    // sem ele — exatamente o comportamento de antes desta guarda, agora com o usuário ciente.
    try { sessionStorage.setItem("mentor_ignorar_lock", "1"); } catch (_) {}
    location.reload();
  });
  document.body.appendChild(tela);
}

// Tela de recuperação: o app não conseguiu LER os dados guardados.
//
// A promessa que ela faz é a que o código cumpre: enquanto estiver aqui, `store.persist()` está
// travado e nada é gravado. As duas saídas são explícitas e do usuário — não há caminho
// automático, de propósito, porque o automático era exatamente o defeito (abrir como aparelho
// novo e apagar o banco no primeiro clique).
function mostrarTelaRecuperacao(msg) {
  const tela = document.createElement("div");
  tela.className = "recuperacao-overlay";
  tela.setAttribute("role", "alertdialog");
  tela.setAttribute("aria-modal", "true");
  tela.innerHTML = `<div class="recuperacao-caixa">
    <h2>Não consegui abrir os seus dados</h2>
    <p>Os seus dados de estudo <b>não foram apagados</b>. Eu é que não consegui lê-los agora.
    Enquanto esta tela estiver aqui, o app <b>não grava nada</b>, para não escrever por cima do que está guardado.</p>
    <p class="muted small">Costuma ser passageiro: feche tudo e abra de novo. Se insistir, o seu cofre da
    nuvem continua lá: dá para começar do zero e restaurar com a sua senha.${msg ? ` <span class="recuperacao-erro">(${esc(msg)})</span>` : ""}</p>
    <div class="recuperacao-acoes">
      <button class="btn btn-primary" data-recarregar>Tentar abrir de novo</button>
      <button class="btn btn-ghost" data-zerar>Começar do zero mesmo assim</button>
    </div>
  </div>`;
  tela.querySelector("[data-recarregar]").addEventListener("click", () => location.reload());
  tela.querySelector("[data-zerar]").addEventListener("click", async () => {
    const ok = await confirmar(
      "Começar do zero destrava a gravação: assim que você mexer em qualquer coisa, o que estiver guardado neste aparelho é substituído. Se os seus dados estão no cofre da nuvem, dá para restaurá-los depois com a sua senha. Tem certeza?"
    );
    if (!ok) return;
    const btn = tela.querySelector("[data-zerar]");
    btn.disabled = true;
    btn.textContent = "Preparando…";
    // Só recarrega se a limpeza + gravação funcionaram. Recarregar sem isso devolveria esta
    // mesma tela na abertura seguinte — um laço, não uma saída.
    if (await store.destravarEscritaComecandoDoZero()) return void location.reload();
    btn.disabled = false;
    btn.textContent = "Começar do zero mesmo assim";
    toast("Também não consegui gravar neste aparelho. Verifique o espaço livre e as permissões do navegador.", "erro");
  });
  document.body.appendChild(tela);
}

// Antes de fechar a janela: as guardas de saída (saida.js). Devolve true para sair.
async function conferirAntesDeSair() {
  const perguntarFalha = async (e) => {
    const motivo = String((e && e.message) || e || "erro desconhecido").slice(0, 160);
    const v = await escolher(
      `Não consegui conferir se há uma nota sem guardar no leitor (${motivo}). Se sair agora, ela pode se perder. A falha ficou registrada no diagnóstico (Configurações › Relatar um problema).`,
      [
        { label: "Continuar no app", value: "ficar", cls: "btn-primary" },
        { label: "Sair mesmo assim", value: "sair" },
      ]
    );
    return v === "sair";
  };
  try {
    const { podeSairDoApp } = await import("./saida.js");
    return await podeSairDoApp({ aoFalhar: perguntarFalha });
  } catch (e) {
    // Nem o registro de guardas carregou: o mesmo aviso, com o registro feito aqui.
    try { registrarErro("saida", "Não consegui carregar a verificação antes de fechar: " + String((e && e.message) || e), e && e.stack); } catch (_) {}
    try { return await perguntarFalha(e); } catch (_) { return false; }
  }
}

// Ao fechar: no desktop intercepta o fechamento e só fecha depois de tentar sincronizar
// (com teto de tempo para nunca travar o fechamento); na web é best-effort ao sair.
async function ligarSyncAoFechar() {
  if (typeof window !== "undefined") window.__mentorFechamento = "chamado";
  const ehDesktop = typeof window !== "undefined" && (!!window.__TAURI_INTERNALS__ || !!window.__TAURI__);
  if (ehDesktop) {
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      const w = getCurrentWindow();
      let fechando = false;
      window.__mentorFechamento = "registrando";
      await w.onCloseRequested(async (event) => {
        event.preventDefault(); // evita o fechamento parcial padrão (que deixaria o cronômetro segurando o app)
        if (fechando) return; // já estamos saindo
        fechando = true;
        // Algo por guardar (nota escrita no leitor): pergunta antes; «Continuar» cancela o fechamento.
        // Se a verificação FALHAR, o app não sai calado: mostra o motivo, registra no diagnóstico
        // e o aluno escolhe ficar ou sair mesmo assim (fechar a pergunta = ficar).
        if (!(await conferirAntesDeSair())) { fechando = false; return; }
        // GRAVAR ANTES DE SINCRONIZAR. O fechamento esperava só pela nuvem e ia embora sem
        // esperar a escrita local: uma sessão registrada nos últimos 250 ms (o debounce do
        // `persist`) morria com a janela. E subir para o cofre um estado que não foi gravado
        // aqui é pior ainda — o aparelho volta a abrir com dados mais velhos do que o cofre.
        try { await Promise.race([store.gravarAgora(), new Promise((r) => setTimeout(r, 5000))]); } catch (_) {}
        try { await Promise.race([sincronizarNuvemAoFechar(), new Promise((r) => setTimeout(r, 3000))]); } catch (_) {}
        // Encerra o app INTEIRO (principal + cronômetro flutuante) de forma garantida.
        try {
          const { invoke } = await import("@tauri-apps/api/core");
          await invoke("sair_do_app");
        } catch (_) {
          try { await w.destroy(); } catch (_) { try { await w.close(); } catch (_) {} }
        }
      });
      window.__mentorFechamento = "ligado";
    } catch (e) {
      // Sem este ouvinte o X encerra o app sem gravar nem perguntar: o erro vai para o diagnóstico.
      window.__mentorFechamento = "erro: " + String((e && e.message) || e);
      try { registrarErro("fechamento", "Não consegui ligar o fechamento seguro da janela: " + String((e && e.message) || e), e && e.stack); } catch (_) {}
    }
  } else {
    // Na web não dá para esperar nada ao sair: o que vale é ter COMEÇADO a escrita antes de a
    // aba morrer. `visibilitychange → hidden` é o último momento confiável no celular (trocar
    // de app nem sempre dispara `pagehide`), por isso os dois.
    const gravarAoSair = () => { try { store.gravarAgora(); } catch (_) {} };
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") gravarAoSair(); });
    window.addEventListener("pagehide", () => {
      gravarAoSair();
      try { sincronizarNuvemAoFechar(); } catch (_) {}
    });
  }
}

bootstrap();

// PWA (só na WEB): registra o service worker para instalar no celular e funcionar offline.
// No desktop Tauri isso não se aplica (o app já é nativo). Também pula a janela do cronômetro.
(function registrarPWA() {
  const ehDesktop = typeof window !== "undefined" && (!!window.__TAURI_INTERNALS__ || !!window.__TAURI__);
  const ehCrono = typeof window !== "undefined" && window.__MENTOR_CRONO__ === true;
  if (ehDesktop || ehCrono) return;
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  import("virtual:pwa-register")
    .then(({ registerSW }) => {
      // `onNeedReload` é OBRIGATÓRIO aqui. O build usa registerType:"autoUpdate" e, nesse
      // modo, o cliente do vite-plugin-pwa chama window.location.reload() SOZINHO assim que o
      // service worker novo ativa (skipWaiting + clientsClaim) — a menos que este callback
      // exista. No celular esse reload caía no meio de uma geração de IA: o app voltava para a
      // rota inicial ("hoje") e o app.navigate("flashcards", …) que já tinha rodado era
      // apagado, dando exatamente o sintoma "gerou e não abriu a tela do resultado". No
      // desktop (Tauri) não há service worker, por isso o problema só aparecia no celular.
      // Com o callback, quem decide a hora de recarregar é o usuário.
      registerSW({
        immediate: true,
        onNeedReload: () => {
          toast("Nova versão do app disponível.", "ok", {
            acaoLabel: "Atualizar",
            duracao: 12000,
            onAcao: () => window.location.reload(),
          });
        },
      });
    })
    .catch(() => {});
})();

// v0.24 (G11): menus suspensos (<details> com um painel posicionado) que não cabem abaixo do botão
// abrem PARA CIMA; se não couberem em nenhum lado, ganham rolagem própria. Antes o menu do último
// item de uma lista (ex.: o «⋯» do segundo material) passava do fim da tela e não dava para ver
// as últimas opções. Vale para todos os menus do app, sem mexer em cada tela.
document.addEventListener("toggle", (e) => {
  const d = e.target;
  if (!(d instanceof HTMLDetailsElement) || !d.open) return;
  const estavaNoMeio = d.classList.contains("abre-meio");
  d.classList.remove("abre-cima", "abre-meio");
  // O conteúdo de alguns menus só é montado ao abrir (src/adiado.js): mede no quadro seguinte.
  requestAnimationFrame(() => {
    const pop = [...d.children].find((c) => c.tagName !== "SUMMARY" && getComputedStyle(c).position === "absolute");
    if (!pop || !d.open) return;
    pop.style.maxHeight = "";
    if (estavaNoMeio) { pop.style.removeProperty("top"); pop.style.removeProperty("bottom"); }
    const r = pop.getBoundingClientRect();
    const s = d.querySelector(":scope > summary").getBoundingClientRect();
    const margem = 8;
    // v0.30c: no celular, o limite de baixo é o topo da barra de navegação fixa (não o fim da
    // janela); senão o menu do último item abria para baixo e ficava atrás da barra.
    const barra = document.querySelector(".mobile-bottombar");
    const rb = barra && getComputedStyle(barra).display !== "none" ? barra.getBoundingClientRect() : null;
    const fundo = rb && rb.height ? Math.min(innerHeight, rb.top) : innerHeight;
    if (r.bottom <= fundo - margem) return;
    // Para cima, o limite é o começo da área de conteúdo (abaixo da faixa fixa do topo): o
    // #content rola e corta o que passa da borda dele. Menus fora dele (topo, gaveta) usam a janela.
    const cont = d.closest("#content");
    const teto = cont ? Math.max(0, cont.getBoundingClientRect().top) : 0;
    const acima = s.top - teto - margem, abaixo = fundo - s.bottom - margem;
    // F74 E2: o menu não cabe nem embaixo nem em cima do botão, mas cabe na área visível: desliza
    // na vertical até caber inteiro (antes ganhava rolagem e o fim ficava escondido, ex.: o ··· do
    // material em 1366 × 900, com o grupo Arquivo cortado).
    if (r.height > Math.max(acima, abaixo) && r.height <= fundo - teto - 2 * margem) {
      const alvo = Math.max(teto + margem, fundo - margem - r.height);
      pop.style.setProperty("top", `${Math.round(alvo - d.getBoundingClientRect().top)}px`, "important");
      pop.style.setProperty("bottom", "auto", "important");
      d.classList.add("abre-meio");
      return;
    }
    if (acima > abaixo) d.classList.add("abre-cima");
    const espaco = Math.max(acima, abaixo) - 6;
    if (r.height > espaco) { pop.style.maxHeight = espaco + "px"; pop.style.overflowY = "auto"; }
  });
}, true);

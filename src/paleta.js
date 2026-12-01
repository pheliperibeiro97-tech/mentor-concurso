// Paleta de comando ⌘K (launcher). Abre de qualquer tela com Ctrl/⌘+K. Faz duas coisas:
//  • NAVEGAÇÃO instantânea (telas + atalhos do usuário) — funciona OFFLINE;
//  • PERGUNTAR / FAZER à IA — repassa ao chat (app.perguntarNoChat), reusando 100% o motor
//    do chat (interpretar → propor → confirmar → executar). Não recria um chat paralelo.
import { NAV_ITENS } from "./main.js";
import { icone } from "./icones.js";
import { esc } from "./util.js";
import { fecharAnimado } from "./ui.js";

let aberta = false;

export function abrirPaleta(app) {
  if (aberta) return;
  aberta = true;
  const cfg = (app.store.get() && app.store.get().config) || {};

  // Itens navegáveis: telas (NAV_ITENS) + telas "sem barra" (Guia / Por onde começar) + atalhos.
  const EXTRAS = [
    { id: "ajuda", label: "Guia do sistema", icone: "circle-help", grupo: "Sistema" },
    { id: "comecar", label: "Por onde começar", icone: "rocket", grupo: "Sistema" },
    // Fase 1: telas que saíram da barra continuam alcançáveis pela paleta.
    { id: "revtopico", label: "Revisão de Tópicos", icone: "repeat-2", grupo: "Revisão" },
    { id: "pratica-ce", label: "Questões C/E", icone: "check-check", grupo: "Prática" },
  ];
  // Ações (Onda 6): a nota rápida também tem que ser alcançável no celular, que não tem Alt+N.
  // (02/12/2026, auditorias) Criar de qualquer tela, inclusive no celular: «Gerar com IA» abre o
  // Estúdio de geração (escolhendo a saída) e «Adicionar …» abre a janela de cada tipo. Os
  // imports são dinâmicos: a paleta não puxa as telas para o carregamento inicial.
  const estudio = (o) => import("./screens/seletor-escopo.js").then((m) => m.abrirSeletorEscopo(app, o));
  const acoes = [
    { kind: "nav", label: "Gerar com IA", sub: "resumo, questões, flashcards ou mapa", icone: "sparkles", run: () => estudio({ tipo: "resumo", titulo: "Gerar com IA", escolherTipo: true }) },
    { kind: "nav", label: "Nota rápida", sub: "Alt+N · vai para um caderno", icone: "notebook-pen", run: () => import("./nota-rapida.js").then((m) => m.abrirNotaRapida(app)) },
  ];
  const adicionar = [
    { label: "Adicionar questões", icone: "list-checks", run: () => import("./screens/questoes-add.js").then((m) => m.abrirAddQuestoes(app, {}, "mc")) },
    { label: "Adicionar material", icone: "library", run: () => import("./screens/documentos.js").then((m) => m.abrirImportarMaterial(app)) },
    { label: "Criar flashcards", icone: "layers", run: () => import("./screens/flashcards.js").then((m) => m.abrirCriarFlashcards(app)) },
    { label: "Adicionar erro ao caderno", icone: "bandage", run: () => import("./screens/erros.js").then((m) => m.abrirAdicionarErro(app)) },
    { label: "Adicionar tarefas", icone: "calendar-plus", run: () => import("./screens/planejamento.js").then((m) => m.abrirAdicionarTarefas(app)) },
    { label: "Importar lei", icone: "scroll-text", run: () => import("./screens/leiseca/importar.js").then((m) => m.abrirImportarLei(app)) },
  ].map((x) => ({ kind: "nav", sub: "Adicionar", ...x }));
  const telas = [...NAV_ITENS, ...EXTRAS].map((it) => ({ kind: "nav", label: it.label, sub: it.grupo, icone: it.icone, run: () => app.navigate(it.id) }));
  const atalhos = (cfg.atalhos || []).map((a) => ({ kind: "nav", label: a.nome, sub: "Atalho", icone: a.icone || "star", run: () => ativarAtalho(app, a) }));
  const navegaveis = [...acoes, ...telas, ...adicionar, ...atalhos];

  const ov = document.createElement("div");
  ov.className = "paleta-overlay";
  // No celular não existe Esc: o placeholder prometia uma tecla que o aparelho não tem, e a
  // paleta é justamente a navegação principal ali (a barra de comando é o único controle do
  // topo). No toque o texto some e entra um X de fechar de verdade. O rodapé de teclas já é
  // escondido pelo bloco @media (hover: none) do CSS.
  const ehToque = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(hover: none)").matches;
  ov.innerHTML = `
    <div class="paleta" role="dialog" aria-modal="true">
      <div class="paleta-campo">
        <input class="paleta-input" type="text" placeholder="Ir para uma tela ou perguntar à IA…${ehToque ? "" : "   (Esc fecha)"}" autocomplete="off" spellcheck="false" />
        ${ehToque ? `<button class="paleta-x" type="button" aria-label="Fechar">${icone("x")}</button>` : ""}
      </div>
      <div class="paleta-lista"></div>
      <div class="paleta-rodape muted">↑↓ navegar · Enter abrir · Esc fechar</div>
    </div>`;
  document.body.appendChild(ov);
  const input = ov.querySelector(".paleta-input");
  const lista = ov.querySelector(".paleta-lista");
  let sel = 0;
  let resultados = [];

  const fechar = () => { if (!aberta) return; aberta = false; fecharAnimado(ov); document.removeEventListener("keydown", onEscGlobal, true); };

  function filtrar(q) {
    const t = q.trim().toLowerCase();
    const nav = (t ? navegaveis.filter((it) => it.label.toLowerCase().includes(t) || (it.sub || "").toLowerCase().includes(t)) : navegaveis).slice(0, 8);
    resultados = nav.slice();
    // Redesign C13: sem o botão flutuante, a conversa com o Mentor começa aqui. Com a busca
    // vazia, o 1º item retoma a conversa (o mesmo #chat-panel, com o histórico).
    if (!t && typeof app.perguntarNoChat === "function") {
      let temHist = false;
      try { temHist = !!(app.store && app.store.chatHistorico && app.store.chatHistorico().length); } catch (_) {}
      resultados.unshift({ kind: "conversa", label: temHist ? "Continuar conversa com o Mentor" : "Conversar com o Mentor" });
    }
    if (t) resultados.push({ kind: "ia", texto: q.trim() });
    sel = 0;
    render();
  }

  function render() {
    lista.innerHTML =
      resultados
        .map((r, i) => {
          const on = i === sel ? "on" : "";
          if (r.kind === "conversa") {
            return `<button class="paleta-item ${on}" data-i="${i}">${icone("message-circle")}<span class="paleta-lbl">${esc(r.label)}</span><span class="paleta-sub">Mentor</span></button>`;
          }
          if (r.kind === "ia") {
            return `<button class="paleta-item ${on}" data-i="${i}">${icone("sparkles")}<span class="paleta-lbl">Perguntar / fazer: <b>“${esc(r.texto)}”</b></span><span class="paleta-sub">IA</span></button>`;
          }
          const ico = r.icone ? icone(r.icone) : icone("corner-down-right");
          return `<button class="paleta-item ${on}" data-i="${i}">${ico}<span class="paleta-lbl">${esc(r.label)}</span><span class="paleta-sub">${esc(r.sub || "")}</span></button>`;
        })
        .join("") || `<div class="paleta-vazio muted">Nada encontrado. Pressione Enter para perguntar à IA.</div>`;
  }

  function ativar(i) {
    const r = resultados[i];
    if (!r) return;
    fechar();
    if (r.kind === "conversa") {
      app.perguntarNoChat();
    } else if (r.kind === "ia") {
      if (typeof app.perguntarNoChat === "function") app.perguntarNoChat(r.texto);
    } else {
      try { r.run(); } catch (_) {}
    }
  }

  input.addEventListener("input", () => filtrar(input.value));
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); sel = Math.min(sel + 1, resultados.length - 1); render(); scrollSel(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); sel = Math.max(sel - 1, 0); render(); scrollSel(); }
    else if (e.key === "Enter") { e.preventDefault(); ativar(sel); }
    else if (e.key === "Escape") { e.preventDefault(); fechar(); }
  });
  lista.addEventListener("click", (e) => {
    const el = e.target.closest("[data-i]");
    if (el) ativar(+el.getAttribute("data-i"));
  });
  ov.addEventListener("mousedown", (e) => { if (e.target === ov) fechar(); });
  ov.querySelector(".paleta-x")?.addEventListener("click", fechar); // botão de fechar do toque
  function scrollSel() { const el = lista.querySelector(".paleta-item.on"); if (el) el.scrollIntoView({ block: "nearest" }); }
  function onEscGlobal(e) { if (e.key === "Escape") { e.preventDefault(); fechar(); } }
  document.addEventListener("keydown", onEscGlobal, true);

  filtrar("");
  input.focus();
}

// Mesma lógica de ativação de atalho da barra lateral (main.js).
function ativarAtalho(app, a) {
  if (a.tipo === "disciplina") app.navigate("edital", { focoDisciplinaId: a.alvo });
  else if (a.tipo === "topico") app.navigate("edital", { dossieTopicoId: a.alvo });
  else if (a.tipo === "questoes") app.navigate("pratica", { topicoId: a.alvo });
  else if (a.tipo === "simulado") app.navigate(a.alvo === "pratica-ce" ? "pratica-ce" : "pratica", { sub: "simulado" });
  else app.navigate(a.alvo);
}

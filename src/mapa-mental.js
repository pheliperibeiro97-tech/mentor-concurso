// Helpers de mapa mental: abrir um mapa salvo com TODAS as ações (observação, remover,
// gerar flashcards/questões a partir dele) e gerar+abrir a partir de uma fonte.
import { abrirMapaMental, toast, avisoIA, pedirNumero, plural, abrirJanela, skeletonDoc, comOcupado, escolher, md, iaNaJanela } from "./ui.js";
import { completarMapa, explicarRamo } from "./ia-provider.js";
import { acrescimosNoMapa } from "./mm-tree.js";
import { icone } from "./icones.js";
import { msgErro, esc } from "./util.js";

// Abre um mapa já salvo com as ações completas. opts.editar abre direto no modo de edição.
export async function abrirMapaCompleto(store, app, mapa, opts = {}) {
  // O original (imagem/PDF importado) vive fora do estado; busca sob demanda.
  const original = store.temOriginalMapa(mapa) ? await store.binarioMapa(mapa.id) : null;
  abrirMapaMental(mapa, {
    original,
    editar: opts.editar,
    onRemover: () => { store.removerMapaMental(mapa.id); toast("Mapa mental removido."); app.refresh(); },
    onSalvarObs: (txt) => store.setObservacaoMapa(mapa.id, txt),
    onSalvarArvore: (arvore) => {
      store.setArvoreMapa(mapa.id, arvore);
      mapa.arvore = arvore;
      if (arvore.titulo) mapa.titulo = arvore.titulo;
      toast("Mapa atualizado.", "ok");
      app.refresh();
    },
    // F74 E6: «Revisar» (a escada Esqueci / Lembrei / Fácil) é a ação principal; gerar é IA secundária, discreta (✦).
    acoes: [
      mapa.revisao ? {
        label: "Revisar", ico: "brain", principal: true,
        fn: async () => {
          const r = await escolher("Como foi lembrar deste mapa?", [
            { value: "esqueci", label: "Esqueci", desc: "Volta amanhã (a escada recomeça)" },
            { value: "ok", label: "Lembrei", desc: "Sobe um degrau" },
            { value: "facil", label: "Fácil", desc: "Sobe dois degraus" },
          ], { lista: true, semBusca: true });
          if (!r) return;
          const d = store.revisarMapa(mapa.id, r);
          if (d != null) toast(`Próxima revisão em ${plural(d, "dia", "dias")}.`, "ok");
          app.refresh();
        },
      } : {
        label: "Agendar revisão", ico: "calendar-check", principal: true,
        fn: async () => {
          const r = await pedirNumero("Revisar este mapa daqui a quantos dias?", { padrao: 1, min: 1, max: 365, presets: [1, 7, 15], rotuloOk: "Agendar" });
          if (!r) return;
          store.agendarRevisaoMapa(mapa.id, r.n);
          toast("Mapa adicionado à revisão espaçada.");
          app.refresh();
        },
      },
      {
        label: "Gerar flashcards", ia: true,
        fn: async () => {
          if (!store.iaDisponivel()) return avisoIA(app, "Gerar flashcards do mapa");
          const r = await pedirNumero("Quantos flashcards a IA deve gerar deste mapa?", { padrao: 8, min: 1, max: 30, nivel: true });
          if (!r) return;
          const rot = `do mapa “${(mapa.titulo || "mapa").slice(0, 40)}”`;
          await store.esperarVezDeGerar(rot); // fila: começa quando a geração em andamento terminar
          const lote = store.iniciarLoteGeracao(rot);
          const fc = await comOcupado(() => store.gerarFlashcardsDeMapa(mapa.id, r.n, r.dificuldade), { msg: "Gerando flashcards com a IA…" });
          store.encerrarLoteGeracao();
          if (fc == null) return;
          toast(fc.length ? `${plural(fc.length, "flashcard gerado", "flashcards gerados")}.` : "A IA não retornou nada.", fc.length ? "ok" : "erro");
          if (fc.length) app.navigate("flashcards", { lote, loteRotulo: rot });
        },
      },
      {
        label: "Gerar questões", ia: true,
        fn: async () => {
          if (!store.iaDisponivel()) return avisoIA(app, "Gerar questões do mapa");
          const r = await pedirNumero("Quantas questões a IA deve gerar deste mapa?", { padrao: 5, min: 1, max: 30, nivel: true, formato: true });
          if (!r) return;
          const ce = r.formato === "ce";
          const rot = `do mapa “${(mapa.titulo || "mapa").slice(0, 40)}”`;
          await store.esperarVezDeGerar(rot); // fila: começa quando a geração em andamento terminar
          const lote = store.iniciarLoteGeracao(rot);
          const qs = await comOcupado(() => (ce ? store.gerarQuestoesCEDeMapa(mapa.id, r.n, r.dificuldade) : store.gerarQuestoesDeMapa(mapa.id, r.n, r.dificuldade)), { msg: ce ? "Gerando itens Certo/Errado com a IA…" : "Gerando questões com a IA…" });
          store.encerrarLoteGeracao();
          if (qs == null) return;
          toast(qs.length ? (ce ? `${plural(qs.length, "item Certo/Errado gerado", "itens Certo/Errado gerados")}.` : `${plural(qs.length, "questão gerada", "questões geradas")}.`) : "A IA não retornou nada.", qs.length ? "ok" : "erro");
          if (qs.length) app.navigate(ce ? "pratica-ce" : "pratica", { lote, loteRotulo: rot });
        },
      },
      // F74 E9 (§10): completar o mapa, explicar um ramo (IA) e o modo de recordação. Ficam no ⋯ da janela.
      { label: "Modo de recordação", menuIco: "eye-off", soMenu: true, fn: (ctx) => ctx.recordar() },
      { label: "Explicar um ramo", menuIco: "message-square", ia: true, soMenu: true, fn: (ctx) => explicarUmRamo(store, app, mapa, ctx) },
      { label: "Completar o mapa", menuIco: "list-tree", ia: true, soMenu: true, fn: (ctx) => completarOMapa(store, app, mapa, ctx) },
    ],
  });
}

// Gera um mapa a partir de uma fonte (fn geradora assíncrona) com feedback e abre.
export async function gerarEAbrirMapa(store, app, gerar) {
  if (!store.iaDisponivel()) return avisoIA(app, "Gerar mapa mental");
  const carreg = abrirJanela({ titulo: "Gerando mapa mental…", corpoHTML: `<div class="ai-frame">${skeletonDoc(5)}</div>` });
  try {
    const m = await gerar();
    carreg.fechar();
    if (!m) return toast("Sem conteúdo suficiente para gerar o mapa.", "erro");
    toast("Mapa mental gerado.", "ok");
    app.refresh();
    abrirMapaCompleto(store, app, m);
  } catch (e) {
    carreg.fechar();
    console.error(e);
    toast(msgErro(e, "Não consegui gerar o mapa agora. Tente de novo."), "erro");
  }
}

// ---------- F74 E9: o Mentor no mapa ----------
// Todos os ramos com o caminho de títulos (para escolher e para pendurar os acréscimos).
function ramosComCaminho(arv) {
  const out = [];
  const anda = (n, cam) => (n.ramos || []).forEach((r) => { const c = cam ? `${cam} > ${r.titulo}` : r.titulo; out.push({ caminho: c, ramo: r }); anda(r, c); });
  anda(arv || {}, "");
  return out;
}
async function explicarUmRamo(store, app, mapa, ctx) {
  if (!store.iaDisponivel()) return avisoIA(app, "Explicar um ramo");
  const arv = ctx.arvore();
  const todos = ramosComCaminho(arv);
  if (!todos.length) return toast("Este mapa ainda não tem ramos.");
  const v = await escolher("Qual ramo o Mentor deve explicar?", todos.map((x, i) => ({ value: String(i), label: x.ramo.titulo, desc: x.caminho.includes(" > ") ? x.caminho.split(" > ").slice(0, -1).join(" › ") : "" })), { lista: true });
  if (v == null) return;
  const alvo = todos[+v];
  abrirJanela({
    titulo: `Explicar: ${alvo.ramo.titulo}`.slice(0, 90),
    tamanho: "md",
    corpoHTML: `<p class="muted small">${icone("sparkles")} O Mentor está explicando o ramo…</p>`,
    aoMontar: (ov) => {
      const corpo = ov.querySelector(".mm-corpo") || ov;
      const carregando = corpo.innerHTML;
      iaNaJanela(corpo, async () => {
        const t = await explicarRamo(store.get().config, { mapa: mapa.titulo || arv.titulo || "", caminho: alvo.caminho, ramo: alvo.ramo });
        if (corpo.isConnected) corpo.innerHTML = `<p class="muted small">${esc(alvo.caminho.split(" > ").join(" › "))}</p><div class="mapa-expl">${md(t)}</div>`;
      }, { carregando });
    },
  });
}
async function completarOMapa(store, app, mapa, ctx) {
  if (!store.iaDisponivel()) return avisoIA(app, "Completar o mapa");
  const arv = ctx.arvore();
  const t = mapa.topicoId ? store.get().topicos.find((x) => x.id === mapa.topicoId) : null;
  const ramoHTML = (r) => `<li>${esc(r.titulo)}${(r.ramos || []).length ? `<ul>${r.ramos.map(ramoHTML).join("")}</ul>` : ""}</li>`;
  abrirJanela({
    titulo: "Completar o mapa",
    tamanho: "md",
    corpoHTML: `<p class="muted small">${icone("sparkles")} O Mentor está procurando o que falta no mapa…</p>`,
    aoMontar: (ov, fecharJ) => {
      const corpo = ov.querySelector(".mm-corpo") || ov;
      const carregando = corpo.innerHTML;
      iaNaJanela(corpo, async () => {
      const acr = acrescimosNoMapa(arv, await completarMapa(store.get().config, { arvore: arv, topico: t ? t.nome : "" }));
      if (!corpo.isConnected) return;
      if (!acr.length) { corpo.innerHTML = `<p>O Mentor não achou nada importante faltando neste mapa.</p>`; return; }
      corpo.innerHTML = `<p class="small">O Mentor propõe ${plural(acr.length, "acréscimo", "acréscimos")}. Os seus ramos não mudam.</p>
        <ul class="mapa-acr">${acr.map((a) => `<li><span class="muted small">em ${esc(a.pai ? a.pai.split(" > ").join(" › ") : "raiz")}</span><ul>${ramoHTML(a)}</ul></li>`).join("")}</ul>
        <div class="rsx-rodape"><button class="btn btn-ghost" data-acr-nao>Agora não</button><button class="btn btn-primary" data-acr-sim>Acrescentar ao mapa</button></div>`;
      corpo.querySelector("[data-acr-nao]").addEventListener("click", fecharJ);
      corpo.querySelector("[data-acr-sim]").addEventListener("click", () => {
        const antes = JSON.parse(JSON.stringify(arv));
        const nova = JSON.parse(JSON.stringify(arv));
        // Os caminhos já vêm resolvidos (acrescimosNoMapa): casam exatamente com os títulos do mapa.
        const achar = (cam) => {
          let n = nova;
          for (const parte of (cam ? cam.split(" > ") : [])) { const f = (n.ramos || []).find((r) => r.titulo === parte); if (!f) return n; n = f; }
          return n;
        };
        for (const a of acr) { const pai = achar(a.pai || ""); pai.ramos = pai.ramos || []; pai.ramos.push({ titulo: a.titulo, ramos: a.ramos }); }
        store.setArvoreMapa(mapa.id, nova);
        mapa.arvore = nova;
        fecharJ(); ctx.fechar();
        toast(`${plural(acr.length, "ramo acrescentado", "ramos acrescentados")} ao mapa.`, "ok", { duracao: 8000, acaoLabel: "Desfazer", onAcao: () => {
          store.setArvoreMapa(mapa.id, antes); mapa.arvore = antes; toast("O mapa voltou ao que era.");
          // Auditoria externa (X8): a janela aberta mostrava ainda os ramos novos. Fecha e reabre com a árvore de antes.
          const titulo = mapa.titulo || (antes && antes.titulo) || "";
          const aberta = [...document.querySelectorAll(".mm-overlay .mm-modal")].find((m) => (m.querySelector(".mm-titulo")?.textContent || "").trim() === String(titulo).trim());
          if (aberta) { aberta.querySelector(".mm-close, [data-fechar]")?.click(); setTimeout(() => abrirMapaCompleto(store, app, mapa), 60); } app.refresh(); } });
        app.refresh();
        abrirMapaCompleto(store, app, mapa);
      });
      }, { carregando });
    },
  });
}

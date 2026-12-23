// Helpers de mapa mental: abrir um mapa salvo com TODAS as ações (observação, remover,
// gerar flashcards/questões a partir dele) e gerar+abrir a partir de uma fonte.
import { abrirMapaMental, toast, avisoIA, pedirNumero, plural, abrirJanela, skeletonDoc, comOcupado, escolher } from "./ui.js";
import { icone } from "./icones.js";
import { msgErro } from "./util.js";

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

// EXTRAIR LEIS E JULGADOS CITADOS num material (v0.24). Fluxo:
//   1. início: o material, onde a localização vem (páginas do PDF ou trechos) e, se houver IA,
//      a opção de procurar também citações indiretas;
//   2. procura: regras locais (sempre) + IA (opcional, com cancelar). Falha da IA não perde o que
//      a regra achou: avisa e segue;
//   3. revisão (kit src/revisao-lote.js): cada item com estado (explícita, incompleta, inferida,
//      não localizada), trecho de origem e localização, referência editável, e o que já existe no
//      app. Só a explícita começa marcada; inferida e não localizada começam DESMARCADAS;
//   4. só ao confirmar: store.salvarReferenciasCitadas (soma origem em citada igual; não altera o
//      que já foi importado). Fechar a janela em qualquer etapa não grava nada.
import { abrirJanelaFluxo, toast, plural } from "../ui.js";
import { esc } from "../util.js";
import { icone } from "../icones.js";
import { novoPv, pvHTML, pvAcoes, pvTexto } from "../revisao-lote.js";
import { extrairCitacoes, conferirSugestoesIA, incluirPorPadrao, acharExistente, ROTULO_EXISTENTE, chaveCitacao, siglaNorma } from "../citacoes.js";
import { sugerirCitacoesIA } from "../ia-provider.js";
import { humanizarErroIA } from "../util.js";

const ROT = { explicita: "Explícita", incompleta: "Incompleta", inferida: "Inferida pela IA", "nao-localizada": "Não localizada" };

// Páginas do material: com paginação do PDF, «p. N»; sem ela, o texto inteiro sem número inventado.
export function paginasDoMaterial(doc) {
  if (Array.isArray(doc.paginas) && doc.paginas.length && doc.paginas.some((p) => (p.texto || "").trim())) {
    return { paginas: doc.paginas.map((p) => ({ local: `p. ${p.n}`, texto: p.texto || "" })), paginado: true };
  }
  return { paginas: [{ local: "", texto: doc.texto || "" }], paginado: false };
}

function adCitacoes(st, estado) {
  return {
    singular: "referência", plural: "referências", verbo: "Adicionar",
    titulo: (c) => c.referencia,
    atencao: (c) => (c.estado === "explicita" ? "" : c.falta || ROT[c.estado]),
    alertaNaLinha: true,
    foraInicial: (c) => !incluirPorPadrao(c),
    // v0.24c: filtros pelos ESTADOS (antes «Atenção», «Fora» e «Incompletas» mostravam os mesmos itens).
    semFiltroAtencao: true,
    rotulos: { fora: "Não incluídas", pedemAtencao: (n) => `${n} para conferir` },
    filtrosExtra: [
      { f: "explicitas", rot: "Explícitas", teste: (c) => c.estado === "explicita" },
      { f: "incompletas", rot: "Incompletas", teste: (c) => c.estado === "incompleta" },
      { f: "ia", rot: "Pela IA", teste: (c) => c.origem === "ia" },
      { f: "existem", rot: "Já no app", teste: (c) => !!c.existe },
    ],
    linha: (c, i, { modo }) => {
      const oc = c.ocorrencias || [];
      return `${pvTexto(`<b>${esc(c.referencia)}</b> <span class="pv-chip ext-${esc(c.estado)}">${esc(ROT[c.estado])}</span> <span class="pv-muted">${c.tipo === "juris" ? "Jurisprudência" : "Lei seca"}</span>`, i, modo)}
        ${c.falta ? `<p class="pv-alerta-tag" role="note">${icone("triangle-alert")} ${esc(c.falta)}</p>` : ""}
        ${c.existe ? `<p class="pv-obs-linha">${icone("link")} ${esc(ROTULO_EXISTENTE[c.existe.como])}</p>` : ""}
        ${oc.slice(0, modo === "uma" ? 8 : 2).map((o) => `<blockquote class="ext-trecho"><span class="ext-local">${o.local ? esc(o.local) : "localização: o próprio trecho (material sem paginação)"}</span>${esc(o.trecho)}</blockquote>`).join("")}
        ${oc.length > 2 && modo !== "uma" ? `<p class="pv-muted small">e mais ${oc.length - 2} ${oc.length - 2 === 1 ? "ocorrência" : "ocorrências"} (veja uma a uma)</p>` : ""}
        ${c.vezes > 1 ? `<p class="pv-muted small">Citada ${c.vezes} vezes no material.</p>` : ""}`;
    },
    editor: (c) => `<label class="pv-campo"><span>Referência (como deve ficar)</span><input class="pv-inp" data-k="referencia" value="${esc(c.referencia)}" /></label>
      <label class="pv-campo"><span>Tipo</span><select class="pv-inp" data-k="tipo"><option value="lei"${c.tipo === "lei" ? " selected" : ""}>Lei seca</option><option value="juris"${c.tipo === "juris" ? " selected" : ""}>Jurisprudência</option></select></label>
      <p class="pv-muted small">Corrigir a referência não muda o trecho de origem, que continua guardado como prova.</p>`,
    lerEditor: (el, c) => {
      const ref = (el.querySelector('[data-k="referencia"]')?.value || "").trim();
      const tp = el.querySelector('[data-k="tipo"]')?.value;
      if (tp) c.tipo = tp === "juris" ? "juris" : "lei";
      if (ref && ref !== c.referencia) {
        // Referência corrigida à mão: relê com as regras para normalizar e rechecar duplicidade.
        const [lida] = extrairCitacoes([{ local: "", texto: ref }]);
        if (lida && lida.tipo === c.tipo) Object.assign(c, { referencia: lida.referencia, norma: lida.norma, dispositivo: lida.dispositivo, tribunal: lida.tribunal, identificador: lida.identificador, categoria: lida.categoria, processo: lida.processo, chave: lida.chave });
        else { c.referencia = ref; c.chave = chaveCitacao({ ...c, norma: siglaNorma(ref), dispositivo: ref, identificador: ref }) + "#manual"; }
        if (c.estado === "incompleta" && lida && lida.estado === "explicita") { c.estado = "explicita"; c.falta = ""; }
        c.existe = acharExistente(c, st.indicacoes);
      }
    },
    rotuloPe: (n) => `Adicionar ${n} ${n === 1 ? "referência citada" : "referências citadas"}`,
    legenda: () => "Entram em «Referências citadas» da Lei Seca ou da Jurisprudência, sem o texto da norma ou do julgado. Só as explícitas começam marcadas; nada é gravado antes de você confirmar.",
  };
}

export function abrirExtrairCitacoes(app, docId) {
  const { store } = app;
  const estado = { etapa: "inicio", usarIA: store.iaDisponivel(), itens: null, pv: null, aviso: "", gen: 0 };
  const doc0 = store.get().documentos.find((d) => d.id === docId);
  if (!doc0) return toast("Material não encontrado.", "erro");

  async function procurar(rerender, corpo) {
    const gen = ++estado.gen;
    estado.etapa = "procurando"; estado.aviso = ""; rerender();
    const vivo = () => corpo.isConnected && gen === estado.gen && estado.etapa === "procurando";
    try {
      if (store.conteudoPendente && store.conteudoPendente(doc0)) await store.garantirConteudoDoc(docId);
    } catch (_) { /* segue com o que houver */ }
    const doc = store.get().documentos.find((d) => d.id === docId) || doc0;
    const { paginas } = paginasDoMaterial(doc);
    if (!paginas.some((p) => (p.texto || "").trim())) { estado.etapa = "inicio"; estado.aviso = "Este material não tem texto para ler (o conteúdo pode estar no cofre, sem conexão, ou é imagem ainda não lida)."; return vivo() || corpo.isConnected ? rerender() : null; }
    let itens = extrairCitacoes(paginas);
    if (estado.usarIA && store.iaDisponivel()) {
      try {
        const sug = [];
        const texto = paginas.map((p) => p.texto).join("\n\n");
        for (let i = 0; i < Math.min(4, Math.ceil(texto.length / 60000)); i++) {
          if (!vivo()) return; // cancelado: nada é usado
          sug.push(...(await sugerirCitacoesIA(store.get().config, { texto: texto.slice(i * 60000, (i + 1) * 60000) })));
        }
        if (!vivo()) return;
        itens = itens.concat(conferirSugestoesIA(sug, paginas, itens));
        if (texto.length > 240000) estado.aviso = `A IA leu os primeiros 240 mil caracteres (de ${texto.length.toLocaleString("pt-BR")}). As regras leram o material inteiro.`;
      } catch (e) {
        if (!vivo()) return;
        estado.aviso = `A IA não respondeu (${humanizarErroIA(e)}). Abaixo, só o que as regras acharam no material inteiro.`;
      }
    }
    if (!vivo()) return;
    const st = store.get();
    for (const c of itens) c.existe = acharExistente(c, st.indicacoes);
    // Ordem: explícitas, incompletas, inferidas, não localizadas; dentro, ordem de aparição.
    const ordem = { explicita: 0, incompleta: 1, inferida: 2, "nao-localizada": 3 };
    itens.sort((a, b) => ordem[a.estado] - ordem[b.estado]);
    estado.itens = itens; estado.pv = novoPv(); estado.etapa = itens.length ? "revisao" : "vazio";
    rerender();
  }

  abrirJanelaFluxo({
    titulo: "Extrair leis e julgados citados",
    tamanho: "md",
    semTelaCheia: true,
    render: (corpo) => {
      const st = store.get();
      const doc = st.documentos.find((d) => d.id === docId) || doc0;
      corpo.closest(".mm-modal")?.classList.toggle("mm-modal--pv", estado.etapa === "revisao");
      if (estado.etapa === "revisao") { corpo.innerHTML = (estado.aviso ? `<p class="pv-alerta-tag" role="status">${icone("triangle-alert")} ${esc(estado.aviso)}</p>` : "") + pvHTML(estado.itens, estado.pv, adCitacoes(st, estado), { voltar: "ext-voltar", descartar: "ext-descartar", aceitar: "ext-aceitar" }); return; }
      const { paginado } = paginasDoMaterial(doc);
      const iaOn = store.iaDisponivel();
      corpo.innerHTML = `<div class="ext-inicio">
        <p><b>${esc(doc.titulo || "Material")}</b></p>
        <p class="muted small">O app procura artigos de lei, súmulas, temas, processos e informativos citados no texto. Você revisa cada um antes de qualquer coisa ser gravada. Localização: ${paginado ? "a página do PDF de cada ocorrência" : "o trecho onde aparece (este material não guarda a paginação)"}.</p>
        <label class="ext-ia${iaOn ? "" : " is-off"}"><input type="checkbox" data-ext-ia ${estado.usarIA && iaOn ? "checked" : ""} ${iaOn ? "" : "disabled"} /> <span>Também procurar com a IA citações escritas de outro jeito${iaOn ? " (o trecho que ela apontar é conferido no texto; o que não for achado fica marcado)" : ": precisa de uma IA conectada (Configurações)"}</span></label>
        ${estado.aviso ? `<p class="pv-alerta-tag" role="status">${icone("triangle-alert")} ${esc(estado.aviso)}</p>` : ""}
        ${estado.etapa === "vazio" ? `<p class="ext-vazio">${icone("search")} Nenhuma citação de lei ou julgado encontrada neste material.</p>` : ""}
        <div class="form-acoes">
          ${estado.etapa === "procurando" ? `<span class="muted small"><span class="mini-spin"></span> Procurando…</span><button class="btn btn-ghost" data-action="ext-cancelar">Cancelar</button>` : `<button class="btn btn-ghost" data-action="ext-descartar">Fechar</button><button class="btn btn-primary" data-action="ext-procurar">${estado.etapa === "vazio" ? "Procurar de novo" : "Procurar citações"}</button>`}
        </div>
      </div>`;
      corpo.querySelector("[data-ext-ia]")?.addEventListener("change", (e) => { estado.usarIA = e.target.checked; });
    },
    handlers: ({ rerender, fechar, corpo }) => ({
      ...pvAcoes({ get: () => (estado.etapa === "revisao" ? { itens: estado.itens, pv: estado.pv, ad: adCitacoes(store.get(), estado) } : null), rerender, corpo }),
      "ext-procurar": () => procurar(rerender, corpo),
      "ext-cancelar": () => { estado.gen++; estado.etapa = "inicio"; estado.aviso = "Procura cancelada. Nada foi gravado."; rerender(); },
      "ext-voltar": () => { estado.etapa = "inicio"; estado.itens = null; rerender(); },
      "ext-descartar": () => fechar(),
      "ext-aceitar": () => {
        const st = store.get();
        const doc = st.documentos.find((d) => d.id === docId) || doc0;
        const escolhidos = estado.itens.filter((_, i) => !estado.pv.fora.has(i));
        if (!escolhidos.length) return toast("Marque ao menos uma referência.", "erro");
        const topicoId = doc.topicoId || (doc.topicoIds || [])[0] || null;
        const r = store.salvarReferenciasCitadas(escolhidos, { docId, docTitulo: doc.titulo || "", topicoId }, acharExistente);
        const partes = [];
        if (r.criadas.length) partes.push(plural(r.criadas.length, "referência nova", "referências novas"));
        if (r.ligadas.length) partes.push(`${plural(r.ligadas.length, "ligada", "ligadas")} a texto que já estava no app`);
        if (r.somadas.length) partes.push(`${plural(r.somadas.length, "origem somada", "origens somadas")} a referência já citada`);
        fechar();
        const onde = [...new Set(escolhidos.map((c) => (c.tipo === "juris" ? "Jurisprudência" : "Lei Seca")))].join(" e ");
        toast(`${partes.join("; ") || "Nada novo"}. Veja em ${onde} › Ler › Referências citadas.`, "ok", { duracao: 9000 });
        app.refresh();
      },
    }),
  });
}

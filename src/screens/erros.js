// Caderno de Erros: erros de questões respondidas + erros incluídos/importados
// manualmente (vinculados a disciplina e/ou tópico). Permite classificar motivo,
// editar o comentário e (para manuais) editar/remover.
import { bindActions, toast, header, seloBadge, vazio, confirmar, imprimir, botaoImprimir, opcoesImpressao, avisoIA, focarItem, explicacaoIAHTML, abrirJanela, abrirJanelaFluxo, plural, comOcupado, escolher, campoEscolhaHTML, md, iaNaJanela } from "../ui.js";
import { analisarErros } from "../ia-provider.js";
import { esc, fmtData, MOTIVOS_ERRO as MOTIVOS, LEITURA_MOTIVO, textoComentario } from "../util.js";
import { icone } from "../icones.js";
import { botaoFoco } from "./pecas-comuns.js";
import { posRespostaHTML as pecaPosResposta, acoesPosResposta, ligarPosResposta } from "../pos-resposta.js";
import { chipsEscolha } from "../componentes.js";
import { novoPv, pvHTML, pvTexto, pvAcoes, pvIncluidos, pvSalvarEdicao, pvOpcoesHTML, pvValorOpcao } from "../revisao-lote.js";
import { filtroTopicosBotaoHTML, filtroTopicosPainelHTML, ligarFiltroTopicos, itemNoFiltro } from "./questoes-filtro.js";

let filtroMotivo = "todos";
let filtroFonte = "todas"; // "todas" | "lei" | "juris" | "outras" — achar erros por origem
const filtroTop = { sel: [], aberto: false }; // multi-tópico (disciplinas/tópicos)
let ordenar = "recente"; // recente | antigo | motivo | disciplina
let comentando = null; // { id, manual } comentário em edição
// F74 E5 (D-74l): cada erro é uma linha que abre o detalhe; o que está aberto sobrevive ao redesenho.
const abertos = new Set();
let agrupar = "lista"; // lista | topico | motivo
const FONTES = { todas: "Todas", lei: "Lei Seca", juris: "Jurisprudência", outras: "Outras" };
const ORDENS = { recente: "Mais recentes", antigo: "Mais antigos", motivo: "Por motivo", disciplina: "Por disciplina" };

export default function renderErros(root, app) {
  const { store } = app;
  const st = store.get();
  // Foco num erro específico (Dossiê): zera os filtros para garantir que ele apareça.
  let focoErro = null;
  if (app.params && app.params.focoErroId) {
    focoErro = app.params.focoErroId;
    app.params.focoErroId = null;
    abertos.add(focoErro);
    filtroMotivo = "todos";
    filtroTop.sel = [];
    ordenar = "recente";
  }
  // Escopo vindo do "Hoje" (Revisar → deste tópico): pré-filtra pelo tópico.
  if (app.params && app.params.topicoId) {
    filtroTop.sel = [app.params.topicoId];
    app.params.topicoId = null;
  }
  // Vindo do Acompanhamento («Onde você mais erra», v0.31): pré-filtra pela disciplina inteira.
  if (app.params && app.params.disciplinaId) {
    const tops = st.topicos.filter((t) => t.disciplinaId === app.params.disciplinaId).map((t) => t.id);
    if (tops.length) filtroTop.sel = tops;
    app.params.disciplinaId = null;
  }
  // Vindo do Estudar ("Abrir Caderno de Erros"): pré-filtra pela fonte (lei/juris).
  if (app.params && app.params.fonteFiltro) {
    filtroFonte = app.params.fonteFiltro;
    app.params.fonteFiltro = null;
  }
  storeErros = store; // a peça pós-resposta (Onda 3a) lê a conversa da questão na loja
  const todos = store.cadernoErros();
  let erros = todos;
  if (filtroMotivo !== "todos") {
    erros = erros.filter((e) => (filtroMotivo === "sem" ? !e.motivoErro : e.motivoErro === filtroMotivo));
  }
  if (filtroFonte !== "todas") {
    const ft = (e) => (e.questao && e.questao.fonte && e.questao.fonte.tipo) || "outras";
    erros = erros.filter((e) => (filtroFonte === "outras" ? !["lei", "juris"].includes(ft(e)) : ft(e) === filtroFonte));
  }
  erros = erros.filter((e) => itemNoFiltro(st, e, filtroTop.sel));
  erros = ordenarErros(st, [...erros], ordenar);
  // D13 (Onda 3a): a mesma questão errada várias vezes aparece UMA vez, com a tentativa mais recente e a conta.
  // Só nesta tela: as contagens do resto do app (diagnóstico, dossiê) continuam por tentativa.
  {
    const vistos = new Map();
    erros = erros.filter((e) => {
      if (e.manual) return true;
      const g = vistos.get(e.questaoId);
      if (g) { g.vezes++; g.idsGrupo.push(e.id); return false; }
      const novo = Object.assign(e, { vezes: 1, idsGrupo: [e.id] });
      vistos.set(e.questaoId, novo);
      return true;
    });
  }

  const porMotivo = {};
  for (const m of MOTIVOS) porMotivo[m] = todos.filter((e) => e.motivoErro === m).length;
  const semMotivo = todos.filter((e) => !e.motivoErro).length;
  const padroes = padroesPorDisciplina(st, todos);

  // Ids únicos das QUESTÕES erradas no filtro atual (para "Refazer em foco" — reaproveita
  // o Modo Foco de Questões, com correção item a item). Erros manuais/flashcard ficam fora.
  const refazerIds = [...new Set(erros.filter((e) => e.questao && e.questao.alternativas).map((e) => e.questao.id))];

  root.innerHTML = `
    ${header("Caderno de Erros", `${plural(todos.length, "erro", "erros")} em todas as disciplinas`, botaoImprimir())}

    <div class="erros-resumo muted small">
      <b class="num">${todos.length}</b> ${todos.length === 1 ? "erro" : "erros"}${MOTIVOS.map((m) => (porMotivo[m] ? ` · <span class="num">${porMotivo[m]}</span> ${esc(m).toLowerCase()}` : "")).join("")}${semMotivo ? ` · <button type="button" class="lnk erros-sem-motivo${filtroMotivo === "sem" ? " on" : ""}" data-action="erros-sem-motivo" aria-pressed="${filtroMotivo === "sem"}" data-tip="${filtroMotivo === "sem" ? "Mostrar todos de novo" : "Mostrar só os erros sem motivo escolhido"}"><span class="num">${semMotivo}</span> sem motivo</button>` : ""}
    </div>

    ${padroesHTML(padroes)}

    <div class="barra-acoes">
      <button class="btn btn-add btn-sm" data-action="toggle-add" data-tip-pos="cima-esq" data-tip="Digite um erro ou cole vários (um por linha).">Adicionar erro</button>
      ${botaoFoco({ rotulo: "Refazer em foco", acao: "refazer-erros-foco", principal: true, n: refazerIds.length, desligado: !refazerIds.length, tip: "Refaz as questões erradas (deste filtro) uma a uma, no modo foco, com correção item a item." })}
      ${erros.length >= 3 ? `<button class="btn btn-ghost btn-sm erros-analisar" data-action="erros-analisar" data-tip-pos="cima-dir" data-tip="O Mentor lê os seus erros e mostra os padrões e o que fazer.">Analisar meus erros <span class="menu-ia" aria-hidden="true">✦</span></button>` : ""}
    </div>

    <div class="barra-acoes filtro-bar">
      ${filtroTopicosBotaoHTML(st, filtroTop.sel, filtroTop.aberto)}
      ${campoEscolhaHTML({ acao: "erros-fonte", rotulo: "Fonte", texto: filtroFonte === "todas" ? "" : FONTES[filtroFonte], vazio: "Fonte: todas" })}
      ${campoEscolhaHTML({ acao: "erros-motivo", rotulo: "Motivo", texto: filtroMotivo === "todos" ? "" : filtroMotivo === "sem" ? "Sem motivo" : filtroMotivo, vazio: "Motivo: todos" })}
      ${campoEscolhaHTML({ acao: "erros-ordem", rotulo: "Ordenar", texto: ORDENS[ordenar], icone: "chevron-down" })}
      <span class="spacer"></span>
      <div class="seg seg-sm" role="group" aria-label="Agrupar">${[["lista", "Lista"], ["topico", "Por tópico"], ["motivo", "Por motivo"]].map(([v, l]) => `<button type="button" class="${agrupar === v ? "on" : ""}" data-action="erros-agrupar" data-v="${v}" aria-pressed="${agrupar === v}">${l}</button>`).join("")}</div>
    </div>
    ${filtroTopicosPainelHTML(st, filtroTop.sel, filtroTop.aberto)}

    <div class="lista-erros">
      ${
        erros.length
          ? listaAgrupada(st, erros)
          : todos.length
            ? vazio("Nenhum erro com esse filtro\nAjuste o motivo, a disciplina ou os tópicos para ver seus erros.", "", icone("search"))
            : vazio(
                "Sem erros por aqui: bom sinal!\nOs erros aparecem sozinhos quando você erra questões na aba Questões. Você também pode incluir um manualmente.",
                `<button class="btn btn-add btn-sm" data-action="toggle-add">Adicionar erro</button>`,
                icone("party-popper")
              )
      }
    </div>`;

  root.querySelectorAll("details.erro-linha").forEach((d) => d.addEventListener("toggle", () => { if (d.open) abertos.add(d.dataset.fid); else abertos.delete(d.dataset.fid); }));
  ligarFiltroTopicos(root, app, filtroTop);
  focarItem(root, focoErro);

  // selects de motivo (questão e manual)
  root.querySelectorAll('select[data-action="motivo"]').forEach((selEl) => {
    selEl.addEventListener("change", () => {
      const id = selEl.getAttribute("data-id");
      if (selEl.getAttribute("data-manual") === "true") store.setMotivoErroManual(id, selEl.value);
      else store.setMotivoErro(id, selEl.value);
      toast("Motivo classificado.");
    });
  });

  ligarPosResposta(root, store);
  bindActions(root, {
    ...acoesPosResposta(store, app),
    "motivo-manual": (el) => {
      const id = el.getAttribute("data-id");
      const valor = el.getAttribute("aria-pressed") === "true" ? "" : el.getAttribute("data-valor");
      store.setMotivoErroManual ? store.setMotivoErroManual(id, valor || null) : null;
      app.refresh();
    },
    imprimir: async () => {
      // Respeita os filtros da tela (motivo + tópico + ordem); oferece esconder a resposta/IA.
      if (!erros.length) return toast("Nenhum erro no filtro atual para imprimir.", "erro");
      const op = await opcoesImpressao("Imprimir caderno de erros", [
        { key: "resp", label: "Resposta certa", opcoes: [{ v: "com", rot: "Com a resposta certa" }, { v: "sem", rot: "Sem a resposta certa" }], def: "com" },
        { key: "ia", label: "Comentário da IA", opcoes: [{ v: "com", rot: "Incluir o comentário da IA" }, { v: "sem", rot: "Sem o comentário da IA" }], def: "com" },
      ]);
      if (!op) return;
      imprimir("Caderno de Erros: Mentor Concurso", printErros(st, erros, op));
    },
    "toggle-add": () => abrirAdicionarErro(app),
    "refazer-erros-foco": () => {
      if (!refazerIds.length) return;
      // Abre o Modo Foco de Questões já com a fila = questões erradas (MC e/ou C/E).
      app.navigate("pratica", { focoErrosIds: refazerIds });
    },
    "salvar-erro": (el) => salvarErro(root, store, el.getAttribute("data-id")),
    "editar-erro": (el) => {
      const e = store.get().errosManuais.find((x) => x.id === el.getAttribute("data-id"));
      if (!e) return;
      abrirJanela({
        titulo: "Editar erro",
        tamanho: "md",
        semTelaCheia: true,
        corpoHTML: formErroHTML(st, e),
        aoMontar: (jan, fechar) => {
          bindCascata(jan, st, "#err-disc", "#err-top");
          jan.querySelector('[data-action="cancelar-add"]').addEventListener("click", fechar);
          jan.querySelector('[data-action="salvar-erro"]').addEventListener("click", () => {
            if (salvarErro(jan, store, e.id)) { fechar(); app.refresh(); }
          });
        },
      });
    },
    "del-erro": async (el) => {
      if (await confirmar("Remover este erro do caderno?")) {
        store.removerErroManual(el.getAttribute("data-id"));
        toast("Erro removido.");
      }
    },
    "del-erro-questao": async (el) => {
      if (await confirmar("Tirar este erro do caderno? A questão e o histórico de acertos continuam (só sai daqui).")) {
        for (const id of String(el.getAttribute("data-ids") || el.getAttribute("data-id")).split(",")) store.removerErroQuestao(id);
        toast("Tirado do caderno.");
      }
    },
    "gerar-flashcard": (el) => {
      const fc = store.gerarFlashcardDeErro(el.getAttribute("data-id"), el.getAttribute("data-manual") === "true");
      toast(fc ? "Flashcard criado a partir do erro (na aba Flashcards)." : "Não foi possível gerar.", fc ? "ok" : "erro");
    },
    "editar-comentario": (el) => {
      comentando = { id: el.getAttribute("data-id"), manual: el.getAttribute("data-manual") === "true" };
      app.refresh();
    },
    "cancelar-comentario": () => {
      comentando = null;
      app.refresh();
    },
    "salvar-comentario": (el) => {
      const id = el.getAttribute("data-id");
      const manual = el.getAttribute("data-manual") === "true";
      const texto = root.querySelector(`#coment-${id}`).value;
      store.setComentarioErro(id, texto, manual);
      comentando = null;
      toast("Comentário salvo.");
    },
    // F74 E9 (§10): «Analisar meus erros» ✦ (padrões e ações), sobre os erros do filtro atual.
    "erros-analisar": () => abrirAnaliseErros(app, erros),
    "erros-sem-motivo": () => { filtroMotivo = filtroMotivo === "sem" ? "todos" : "sem"; app.refresh(); },
    "erros-agrupar": (el) => { agrupar = el.getAttribute("data-v"); app.refresh(); },
    "erros-fonte": async () => { const v = await escolher("Fonte do erro", Object.entries(FONTES).map(([value, label]) => ({ value, label })), { lista: true, semBusca: true }); if (v) { filtroFonte = v; app.refresh(); } },
    "erros-motivo": async () => { const v = await escolher("Motivo do erro", [{ value: "todos", label: "Todos" }, ...MOTIVOS.map((m) => ({ value: m, label: m })), { value: "sem", label: "Sem motivo" }], { lista: true, semBusca: true }); if (v) { filtroMotivo = v; app.refresh(); } },
    "erros-ordem": async () => { const v = await escolher("Ordenar os erros", Object.entries(ORDENS).map(([value, label]) => ({ value, label })), { lista: true, semBusca: true }); if (v) { ordenar = v; app.refresh(); } },
    "ir-dossie": (el) => app.navigate("edital", { dossieTopicoId: el.getAttribute("data-top") }),
  });
}

function salvarErro(root, store, editId) {
  let disciplinaId = root.querySelector("#err-disc").value || null;
  const topicoId = root.querySelector("#err-top").value || null;
  const descricao = root.querySelector("#err-desc").value.trim();
  const correto = root.querySelector("#err-correto").value.trim();
  const suaResposta = root.querySelector("#err-sua").value.trim();
  const motivoErro = root.querySelector("#err-motivo").value || null;
  if (!descricao) { toast("Descreva o erro/questão.", "erro"); return false; }
  // A disciplina deixou de ser obrigatória (Onda 3): se ninguém escolheu, o Mentor propõe pela
  // descrição; se nem assim, o erro entra sem disciplina ("Tópico não definido") em vez de travar.
  if (!disciplinaId && !topicoId) {
    const r = store.classificarConteudo ? store.classificarConteudo(descricao) : null;
    if (r) disciplinaId = r.disciplinaId;
  }
  if (editId) {
    store.editarErroManual(editId, { disciplinaId, topicoId, descricao, correto, suaResposta, motivoErro });
    toast("Erro atualizado.");
  } else {
    store.addErroManual({ disciplinaId, topicoId, descricao, correto, suaResposta, motivoErro });
    toast("Erro adicionado ao caderno.");
  }
  return true;
}

// Formulário de EDIÇÃO de um erro manual (campos estruturados).
function formErroHTML(st, e) {
  const sel = e || {};
  let discId = sel.disciplinaId || "";
  if (!discId && sel.topicoId) {
    const t = st.topicos.find((x) => x.id === sel.topicoId);
    discId = t ? t.disciplinaId : "";
  }
  const opcoesDisc = `<option value="">Selecione</option>` + st.disciplinas.map((d) => `<option value="${d.id}" ${d.id === discId ? "selected" : ""}>${esc(d.nome)}</option>`).join("");
  const opcoesTop = topicoOptions(st, discId, sel.topicoId);
  return `
    <div class="card form-erro">
      <h3>${icone("square-pen")} Editar erro</h3>
      <div class="form-row">
        <label>Disciplina <select id="err-disc">${opcoesDisc}</select></label>
        <label>Tópico (opcional) <select id="err-top">${opcoesTop}</select></label>
      </div>
      <label>Descrição do erro / questão <textarea id="err-desc" rows="2">${esc(sel.descricao || "")}</textarea></label>
      <div class="form-row">
        <label>Resposta correta <input id="err-correto" type="text" value="${esc(sel.correto || "")}" /></label>
        <label>Sua resposta (opcional) <input id="err-sua" type="text" value="${esc(sel.suaResposta || "")}" /></label>
      </div>
      <label class="inline">Motivo:
        <select id="err-motivo"><option value="">Sem motivo</option>${MOTIVOS.map((m) => `<option ${sel.motivoErro === m ? "selected" : ""}>${m}</option>`).join("")}</select>
      </label>
      <div class="form-acoes">
        <button class="btn btn-ghost" data-action="cancelar-add">Cancelar</button>
        <button class="btn btn-primary" data-action="salvar-erro" data-id="${esc(sel.id || "")}">Salvar</button>
      </div>
    </div>`;
}

// Painel ÚNICO de adicionar: digite um erro OU cole vários (um por linha). Os campos
// estruturados (sua resposta, motivo do seletor) ficam disponíveis ao EDITAR o erro.
// Abas (02/12/2026, auditorias): «Um erro» (campos próprios, salva direto) e «Vários de uma vez»
// (colar um por linha, com revisão). Antes só existia o formato em lote, com «|».
function abasErroHTML(aba) {
  const b = (v, rot) => `<button type="button" data-err-aba="${v}" class="${aba === v ? "on" : ""}" aria-pressed="${aba === v}">${rot}</button>`;
  return `<div class="seg mb-abas" role="group" aria-label="Quantos erros">${b("um", "Um erro")}${b("varios", "Vários de uma vez")}</div>`;
}
function addErroPanelHTML(st, texto = "") {
  const opcoesDisc = `<option value="">Selecione</option>` + st.disciplinas.map((d) => `<option value="${d.id}">${esc(d.nome)}</option>`).join("");
  return `
    <div class="card form-erro">
      <h3>Adicionar erro ao caderno</h3>
      <div class="form-row">
        <label>Disciplina <select id="err-disc">${opcoesDisc}</select></label>
        <label>Tópico (opcional) <select id="err-top"><option value="">Sem tópico específico</option></select></label>
      </div>
      <p class="muted small u-m-0 u-mb-8">Digite um erro ou cole vários (um por linha), campos separados por <b>|</b>: a <b>descrição</b>, a <b>resposta correta</b> e, opcional, o <b>motivo</b>. Usa a disciplina/tópico acima. Você revisa e edita cada erro antes de salvar.</p>
      <textarea id="imp-texto" rows="4" placeholder="${esc("Ex.:\nPrazo de apelação | 15 dias úteis | Esqueci\nDiferença entre dolo e culpa | dolo = vontade; culpa = imprudência")}">${esc(texto)}</textarea>
      <div class="form-acoes">
        <button class="btn btn-ghost" data-action="cancelar-add">Cancelar</button>
        <button class="btn btn-primary" data-action="importar-erros">Revisar</button>
      </div>
    </div>`;
}

// REVISÃO dos erros antes de adicionar (v0.21 — kit src/revisao-lote.js): descrição como texto,
// resposta correta logo abaixo, motivo como etiqueta que se troca com 1 clique. Incluir/fora,
// uma a uma, ✎ só no item. Disciplina/tópico vêm da entrada e valem para todos.
function adErros() {
  return {
    singular: "erro",
    plural: "erros",
    masc: true,
    titulo: (it) => it.descricao,
    verbo: "Adicionar",
    atencao: (it) => (!(it.descricao || "").trim() ? "Sem descrição" : ""),
    linha: (it, i, { modo }) => {
      const desc = (it.descricao || "").trim();
      const certo = (it.correto || "").trim();
      return `${pvTexto(desc ? esc(desc) : `<span class="pv-muted">(sem descrição)</span>`, i, modo)}
        ${certo ? `<p class="pv-correto">${icone("arrow-right")} <span>${esc(certo)}</span></p>` : ""}
        <div class="pv-meta"><button type="button" class="pv-chip pv-chip-acao${it.motivoErro ? "" : " is-vazio"}" data-action="err-motivo" data-i="${i}" data-tip="Trocar o motivo">${it.motivoErro ? esc(it.motivoErro) : "Motivo (opcional)"} ${icone("chevron-down")}</button></div>`;
    },
    editor: (it) => `<label class="pv-campo"><span>Descrição do erro / pegadinha</span><textarea class="pv-inp" data-k="descricao" rows="2">${esc(it.descricao || "")}</textarea></label>
      <label class="pv-campo"><span>Resposta correta (opcional)</span><textarea class="pv-inp" data-k="correto" rows="2">${esc(it.correto || "")}</textarea></label>
      <div class="pv-campo"><span>Motivo</span>${pvOpcoesHTML("motivo", [{ v: "", rot: "Nenhum" }, ...MOTIVOS.map((m) => ({ v: m, rot: m }))], it.motivoErro || "")}</div>`,
    lerEditor: (el, it) => {
      it.descricao = el.querySelector('[data-k="descricao"]')?.value ?? it.descricao;
      it.correto = el.querySelector('[data-k="correto"]')?.value ?? it.correto;
      const m = pvValorOpcao(el, "motivo");
      if (m !== null) it.motivoErro = m || null;
    },
  };
}

// Janela modal "Adicionar erro" — fluxo stateful (editar → preview → adicionar) com
// render-loop próprio (abrirJanelaFluxo). Substitui o painel inline antigo.
// `textoInicial`: o que veio da entrada única do Hoje (Onda 3), já no formulário.
export function abrirAdicionarErro(app, textoInicial = "") {
  const { store } = app;
  const multi = (textoInicial || "").trim().split(/\r?\n/).filter((l) => l.trim()).length > 1;
  const estado = { aba: multi ? "varios" : "um", preview: null, pv: null, texto: textoInicial || "", disc: "", top: "" };
  abrirJanelaFluxo({
    titulo: "Adicionar erro ao caderno",
    tamanho: "md",
    semTelaCheia: true,
    render: (corpo, { rerender }) => {
      const st = store.get();
      corpo.closest(".mm-modal")?.classList.toggle("mm-modal--pv", !!estado.preview);
      if (estado.preview) {
        if (!estado.pv) estado.pv = novoPv();
        corpo.innerHTML = pvHTML(estado.preview, estado.pv, adErros(), { voltar: "voltar-err", descartar: "descartar-err", aceitar: "aceitar-err" });
        return;
      }
      if (estado.aba === "um") {
        corpo.innerHTML = abasErroHTML("um") + formErroHTML(st, { descricao: estado.texto });
        bindCascata(corpo, st, "#err-disc", "#err-top");
      } else corpo.innerHTML = abasErroHTML("varios") + addErroPanelHTML(st, estado.texto);
      corpo.querySelectorAll("[data-err-aba]").forEach((b) => b.addEventListener("click", () => {
        const t = corpo.querySelector("#err-desc") || corpo.querySelector("#imp-texto");
        if (t) estado.texto = t.value;
        estado.aba = b.dataset.errAba;
        rerender();
      }));
      if (estado.aba === "um") return;
      // Restaura disciplina/tópico escolhidos (e popula a cascata) ao voltar do preview.
      const dEl = corpo.querySelector("#err-disc");
      const tEl = corpo.querySelector("#err-top");
      if (dEl && estado.disc) { dEl.value = estado.disc; if (tEl) tEl.innerHTML = topicoOptions(st, estado.disc, estado.top); }
      bindCascata(corpo, st, "#err-disc", "#err-top");
    },
    handlers: ({ rerender, fechar, corpo }) => ({
      ...pvAcoes({ get: () => (estado.preview && estado.pv ? { itens: estado.preview, pv: estado.pv, ad: adErros() } : null), rerender, corpo }),
      "err-motivo": async (el) => {
        const it = estado.preview && estado.preview[+el.dataset.i];
        if (!it) return;
        pvSalvarEdicao(corpo, estado.preview, estado.pv, adErros());
        const v = await escolher("Motivo do erro", [...MOTIVOS.map((m) => ({ label: m, value: m })), { label: "Sem motivo", value: "" }]);
        if (v === null || v === undefined) return;
        it.motivoErro = v || null;
        rerender();
      },
      "cancelar-add": () => fechar(),
      "salvar-erro": () => { if (salvarErro(corpo, store, null)) { fechar(); app.refresh(); } },
      "importar-erros": () => {
        const texto = corpo.querySelector("#imp-texto").value;
        let disc = corpo.querySelector("#err-disc").value || null;
        const top = corpo.querySelector("#err-top").value || null;
        if (!texto.trim()) return toast("Digite ou cole ao menos um erro.", "erro");
        // Sem disciplina escolhida, o Mentor propõe pelo texto (Onda 3); não trava mais.
        if (!disc && !top && store.classificarConteudo) { const r = store.classificarConteudo(texto); if (r) disc = r.disciplinaId; }
        const itens = store.prepararErros(texto);
        if (!itens.length) return toast("Nada reconhecido. Use 'descrição | resposta correta | motivo' por linha.", "erro");
        estado.disc = disc || "";
        estado.top = top || "";
        estado.texto = texto;
        estado.preview = itens;
        estado.pv = null; // revisão nova: tudo incluído, em lista
        rerender();
      },
      "voltar-err": () => { estado.preview = null; estado.pv = null; rerender(); },
      "descartar-err": () => fechar(),
      "aceitar-err": () => {
        pvSalvarEdicao(corpo, estado.preview, estado.pv, adErros());
        estado.pv.editando = -1;
        const itens = pvIncluidos(estado.preview || [], estado.pv).filter((it) => (it.descricao || "").trim());
        if (!itens.length) return toast("Nenhum erro incluído para adicionar.", "erro");
        const n = store.aceitarErros(itens, estado.disc || null, estado.top || null);
        toast(`${plural(n, "erro adicionado", "erros adicionados")}.`);
        fechar();
        app.refresh();
      },
    }),
  });
}

// PADRÕES POR DISCIPLINA — a parte que faltava do "caderno vira diagnóstico".
// A linha de resumo acima diz QUANTOS erros de cada motivo existem no total; isso não
// muda decisão nenhuma. O que muda é saber ONDE o motivo se concentra: "quase todo erro
// seu em Processo Civil é de leitura de enunciado" manda estudar outra coisa.
//
// Sem IA: é contagem. E com piso, porque percentual sobre 3 erros é ruído com cara de
// dado — a regra do plano é que número sem massa crítica vira frase, não estatística.
const MIN_ERROS_DISC = 6; // abaixo disso a disciplina não entra
const MIN_CONCENTRACAO = 0.5; // o motivo tem de responder por metade ou mais
// Exportada para o Acompanhamento: lá a lista "Onde você mais erra" mostra a DISCIPLINA,
// aqui se sabe a CAUSA. Eram duas metades da mesma pergunta em telas que se ignoravam.
// Reusar a função (em vez de recalcular) garante que os dois lugares nunca divirjam nos
// limites de amostra e de concentração.
export function padroesPorDisciplina(st, todos) {
  const discDe = (e) => {
    const t = st.topicos.find((x) => x.id === e.topicoId);
    return t ? t.disciplinaId : e.disciplinaId || null;
  };
  const porDisc = new Map();
  for (const e of todos) {
    if (!e.motivoErro) continue; // só erro classificado entra: o resto não é diagnosticável
    const d = discDe(e);
    if (!d) continue;
    if (!porDisc.has(d)) porDisc.set(d, { total: 0, motivos: {} });
    const reg = porDisc.get(d);
    reg.total++;
    reg.motivos[e.motivoErro] = (reg.motivos[e.motivoErro] || 0) + 1;
  }
  const achados = [];
  for (const [discId, reg] of porDisc) {
    if (reg.total < MIN_ERROS_DISC) continue;
    const [motivo, n] = Object.entries(reg.motivos).sort((a, b) => b[1] - a[1])[0];
    if (n / reg.total < MIN_CONCENTRACAO) continue; // sem concentração não há padrão
    const disc = st.disciplinas.find((d) => d.id === discId);
    if (!disc) continue;
    achados.push({ disc: disc.nome, motivo, n, total: reg.total, forca: n / reg.total });
  }
  // no máximo 3: uma lista longa vira tabela, e tabela ninguém lê
  return achados.sort((a, b) => b.forca - a.forca || b.total - a.total).slice(0, 3);
}

function padroesHTML(padroes) {
  if (!padroes.length) return ""; // sem padrão, o bloco não existe — nada de card vazio
  const linhas = padroes
    .map(
      (p) => `<li><b>${esc(p.disc)}</b>: <span class="num">${p.n}</span> dos
        <span class="num">${p.total}</span> erros classificados são de
        <b>${esc(p.motivo.toLowerCase())}</b>: ${esc(LEITURA_MOTIVO[p.motivo] || "")}.</li>`
    )
    .join("");
  return `<div class="erros-padroes">
    <div class="erros-padroes-tit">${icone("trending-up")} O que seus erros têm em comum</div>
    <ul>${linhas}</ul>
  </div>`;
}

let storeErros = null;
function linhaErro(st, e) {
  const topico = st.topicos.find((t) => t.id === e.topicoId);
  const disc = topico ? st.disciplinas.find((d) => d.id === topico.disciplinaId) : e.disciplinaId ? st.disciplinas.find((d) => d.id === e.disciplinaId) : null;
  const onde = topico ? nomeTopico(st, topico) : disc ? disc.nome : "Sem tópico";
  const enun = e.manual ? e.descricao : (e.questao && e.questao.enunciado) || "";
  const curto = String(enun || "").replace(/\s+/g, " ").trim();
  return `<details class="card erro-linha" data-fid="${esc(e.id)}"${abertos.has(e.id) ? " open" : ""}>
    <summary class="erro-linha-sum">
      <span class="erro-linha-chev" aria-hidden="true">${icone("chevron-right")}</span>
      <span class="erro-linha-txt"><span class="erro-linha-enun">${esc(curto.length > 150 ? curto.slice(0, 148) + "…" : curto)}</span>
        <span class="erro-linha-meta"><span>${esc(onde)}</span></span></span>
      <span class="erro-linha-selos">${e.manual ? `<span class="mini-tag">manual</span>` : ""}${e.vezes > 1 ? `<span class="mini-tag">errou ${e.vezes} vezes</span>` : ""}<span class="erro-linha-motivo${e.motivoErro ? "" : " is-sem"}">${esc(e.motivoErro || "sem motivo")}</span></span>
      <span class="erro-linha-data muted">${fmtData(e.data)}</span>
    </summary>
    <div class="erro-linha-corpo">${erroHTML(st, e)}</div>
  </details>`;
}
function listaAgrupada(st, erros) {
  if (agrupar === "lista") return erros.map((e) => linhaErro(st, e)).join("");
  const chave = (e) => {
    if (agrupar === "motivo") return e.motivoErro || "Sem motivo";
    const t = st.topicos.find((x) => x.id === e.topicoId);
    return t ? nomeTopico(st, t) : "Sem tópico";
  };
  const grupos = new Map();
  for (const e of erros) { const k = chave(e); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(e); }
  const ordem = [...grupos.entries()].sort((a, b) => (a[0].startsWith("Sem ") ? 1 : 0) - (b[0].startsWith("Sem ") ? 1 : 0) || b[1].length - a[1].length || a[0].localeCompare(b[0], "pt"));
  return ordem.map(([k, lista]) => `<h3 class="erros-grupo-h">${esc(k)} <span class="cnt">${lista.length}</span></h3>${lista.map((e) => linhaErro(st, e)).join("")}`).join("");
}
function erroHTML(st, e) {
  const topico = st.topicos.find((t) => t.id === e.topicoId);
  const disc = topico
    ? st.disciplinas.find((d) => d.id === topico.disciplinaId)
    : e.disciplinaId
    ? st.disciplinas.find((d) => d.id === e.disciplinaId)
    : null;
  const vinculo = topico
    ? `<button class="tag-topico lnk" data-action="ir-dossie" data-top="${topico.id}">${esc(nomeTopico(st, topico))}</button>`
    : disc
    ? `<span class="tag-topico">${esc(disc.nome)}</span>`
    : `<span class="tag-topico">Tópico não definido</span>`;

  let enun, respostas;
  if (e.manual) {
    enun = e.descricao;
    respostas = `
      ${e.suaResposta ? `<div class="erro-sua">Sua resposta: <b>${esc(e.suaResposta)}</b></div>` : ""}
      ${e.correto ? `<div class="erro-cert">Correto: <b>${esc(e.correto)}</b></div>` : ""}`;
  } else {
    const q = e.questao;
    enun = q.enunciado;
    respostas = `
      <div class="erro-sua">Você marcou: <b>${esc(q.alternativas[e.escolha] ?? "não registrada")}</b></div>
      <div class="erro-cert">Gabarito: <b>${esc(q.alternativas[q.gabarito] ?? "não registrada")}</b></div>`;
  }

  const emEdicaoComent = comentando && comentando.id === e.id;
  // Auditoria externa (X13): as vezes, a data e o enunciado curto já estão na linha de cima (o tópico fica: é o
  // link para o dossiê). O enunciado inteiro só quando a linha o cortou (ou quebrou parágrafos).
  const enunTxt = String(enun || "");
  const enunLongo = enunTxt.replace(/\s+/g, " ").trim().length > 150 || /\n/.test(enunTxt.trim());
  // Erro de QUESTÃO (Onda 3a): a mesma peça da prática. Motivo em chips (D9), Comentar com IA (Resumido |
  // Detalhado), Perguntar à IA, «Esta questão está errada?» e Sua anotação (o que era a «dúvida»).
  if (!e.manual) {
    const q = e.questao;
    const va = e.versaoAnterior;
    const respostasQ = va
      ? `<div class="erro-sua">Você marcou: <b>${esc(va.marcada ?? "não registrada")}</b></div>
         <div class="erro-cert">Gabarito da versão anterior: <b>${esc(va.correta ?? "não registrado")}</b></div>
         <div class="muted small">${icone("shield-check")} A questão foi corrigida depois desta resposta. Gabarito atual: <b>${esc(q.alternativas[q.gabarito] ?? "")}</b></div>`
      : respostas;
    return `
    <div class="erro-item" data-foco-id="${e.id}">
      <div class="erro-head">
        ${vinculo}
        <span class="spacer"></span>
        <button class="lnk lnk-danger" data-action="del-erro-questao" data-id="${e.id}" data-ids="${esc((e.idsGrupo || [e.id]).join(","))}" data-tip-pos="cima-dir" data-tip="Tirar do caderno (a questão e o histórico de acertos continuam).">${icone("x")}</button>
      </div>
      ${enunLongo ? `<div class="erro-enun">${esc(enun)}</div>` : ""}
      <div class="erro-respostas">${respostasQ}</div>
      ${q.justificativa ? `<div class="ce-justif"><b>Justificativa:</b> ${esc(q.justificativa)}</div>` : ""}
      ${pecaPosResposta(storeErros, q, e, { discreto: true })}
      <div class="erro-acoes-extra">
        <button class="btn btn-ghost btn-sm" data-action="gerar-flashcard" data-id="${e.id}" data-manual="false" data-tip="Cria um flashcard a partir deste erro, para revisar depois.">${icone("layers")} Flashcard deste erro</button>
      </div>
    </div>`;
  }
  const comentarioHTML = emEdicaoComent
    ? `<div class="erro-coment-edit">
        <textarea id="coment-${e.id}" rows="2" placeholder="Escreva seu comentário sobre o erro...">${esc(textoComentario(e.comentarioIA))}</textarea>
        <div class="form-acoes">
          <button class="btn btn-ghost btn-sm" data-action="cancelar-comentario">Cancelar</button>
          <button class="btn btn-primary btn-sm" data-action="salvar-comentario" data-id="${e.id}" data-manual="${e.manual}">Salvar comentário</button>
        </div>
      </div>`
    : typeof e.comentarioIA === "string" && e.comentarioIA.trim()
    // Texto escrito pelo aluno (G2): é a anotação dele, sem o selo da IA.
    ? `<div class="erro-nota-aluno"><span class="erro-nota-rot">Sua anotação</span><p>${esc(e.comentarioIA)}</p></div><button class="lnk" data-action="editar-comentario" data-id="${e.id}" data-manual="${e.manual}" data-tip="Editar a sua anotação.">${icone("square-pen")} editar anotação</button>`
    : e.comentarioIA
    ? `${explicacaoIAHTML(e.comentarioIA)}<button class="lnk" data-action="editar-comentario" data-id="${e.id}" data-manual="${e.manual}" data-tip="Editar este comentário.">${icone("square-pen")} editar comentário</button>`
    : `<button class="lnk add-coment" data-action="editar-comentario" data-id="${e.id}" data-manual="${e.manual}" data-tip="Anote por que errou e como não repetir.">${icone("square-pen")} adicionar comentário</button>`;

  // Erro MANUAL: classificação em chips (D9: antes era caixa nativa) + comentário. Aberta quando já há algo.
  const analiseAberta = !!e.motivoErro || !!e.comentarioIA || emEdicaoComent;

  return `
    <div class="erro-item erro-manual" data-foco-id="${e.id}">
      <div class="erro-head">
        ${vinculo}
        <span class="spacer"></span>
        <button class="lnk" data-action="editar-erro" data-id="${e.id}" data-tip-pos="cima-dir" data-tip="Editar este erro.">${icone("square-pen")}</button>
        <button class="lnk lnk-danger" data-action="del-erro" data-id="${e.id}" data-tip-pos="cima-dir" data-tip="Remover este erro do caderno.">${icone("x")}</button>
      </div>
      ${enunLongo ? `<div class="erro-enun">${esc(enun)}</div>` : ""}
      <div class="erro-respostas">${respostas}</div>
      <details class="erro-analise"${analiseAberta ? " open" : ""}>
        <summary>Análise${e.motivoErro ? ` · ${esc(e.motivoErro)}` : ""}</summary>
        ${chipsEscolha({ rotulo: "Por que errou?", opcoes: MOTIVOS, valor: e.motivoErro || "", acao: "motivo-manual", nome: "Motivo do erro", dados: { id: e.id } })}
        <div class="erro-acoes">
          <button class="btn btn-ghost btn-sm" data-action="gerar-flashcard" data-id="${e.id}" data-manual="true" data-tip="Cria um flashcard a partir deste erro, para revisar depois.">${icone("layers")} Flashcards</button>
        </div>
        ${comentarioHTML}
      </details>
    </div>`;
}

function printErros(st, erros, { resp = "com", ia = "com" } = {}) {
  if (!erros.length) return "<p>Nenhum erro registrado.</p>";
  return erros
    .map((e) => {
      const topico = st.topicos.find((t) => t.id === e.topicoId);
      const disc = topico ? st.disciplinas.find((d) => d.id === topico.disciplinaId) : e.disciplinaId ? st.disciplinas.find((d) => d.id === e.disciplinaId) : null;
      const vinc = topico ? nomeTopico(st, topico) : disc ? disc.nome : "Tópico não definido";
      let corpo;
      if (e.manual) {
        corpo = `<div><b>${esc(e.descricao)}</b></div>${e.suaResposta ? `<div>Sua resposta: ${esc(e.suaResposta)}</div>` : ""}${resp === "com" && e.correto ? `<div>Correto: <span class="gab">${esc(e.correto)}</span></div>` : ""}`;
      } else {
        const q = e.questao;
        corpo = `<div><b>${esc(q.enunciado)}</b></div><div>Sua resposta: ${esc(q.alternativas[e.escolha] ?? "não registrada")}</div>${resp === "com" ? `<div>Gabarito: <span class="gab">${esc(q.alternativas[q.gabarito] ?? "não registrada")}</span></div>` : ""}`;
      }
      return `<div class="print-item">${corpo}
        <div class="print-meta">${esc(vinc)}${e.motivoErro ? " · motivo: " + esc(e.motivoErro) : ""} · ${fmtData(e.data)}</div>
        ${!e.manual && e.questao && e.questao.anotacao ? `<div class="print-verso">Sua anotação: ${esc(e.questao.anotacao)}</div>` : ""}
        ${(() => { const c = (!e.manual && e.questao && e.questao.comentarioIA) || e.comentarioIA; return ia === "com" && c ? `<div class="print-verso">${icone("message-square")} ${esc(textoComentario(c))}</div>` : ""; })()}</div>`;
    })
    .join("");
}

// ---------- helpers ----------
// Disciplina de um erro (direta ou via tópico).
function discDoErro(st, e) {
  if (e.disciplinaId) return e.disciplinaId;
  const t = e.topicoId ? st.topicos.find((x) => x.id === e.topicoId) : null;
  return t ? t.disciplinaId : null;
}
function ordenarErros(st, lista, modo) {
  const nomeDisc = (e) => {
    const d = st.disciplinas.find((x) => x.id === discDoErro(st, e));
    return d ? d.nome : "~"; // sem disciplina vai para o fim
  };
  if (modo === "antigo") return lista.sort((a, b) => (a.data > b.data ? 1 : -1));
  if (modo === "motivo") return lista.sort((a, b) => (a.motivoErro || "~").localeCompare(b.motivoErro || "~", "pt"));
  if (modo === "disciplina") return lista.sort((a, b) => nomeDisc(a).localeCompare(nomeDisc(b), "pt"));
  return lista.sort((a, b) => (a.data < b.data ? 1 : -1)); // recente (padrão)
}
function topicoOptions(st, disciplinaId, selecionado) {
  const tops = st.topicos.filter((t) => !disciplinaId || t.disciplinaId === disciplinaId);
  return `<option value="">Sem tópico específico</option>` + tops.map((t) => `<option value="${t.id}" ${t.id === selecionado ? "selected" : ""}>${esc(t.nome)}</option>`).join("");
}
function bindCascata(root, st, discSel, topSel) {
  const dEl = root.querySelector(discSel);
  const tEl = root.querySelector(topSel);
  if (!dEl || !tEl) return;
  dEl.addEventListener("change", () => {
    tEl.innerHTML = topicoOptions(st, dEl.value || "", null);
  });
}
function nomeTopico(st, t) {
  const d = st.disciplinas.find((x) => x.id === t.disciplinaId);
  return `${d ? d.nome + " · " : ""}${t.nome}`;
}

// F74 E9 (§10): a análise do Mentor sobre o Caderno de Erros. Vai à IA o essencial de cada erro (até 80, os mais
// recentes), com o motivo e quantas vezes errou. A última análise fica na sessão para reabrir sem nova chamada.
let ultimaAnalise = null;
function abrirAnaliseErros(app, lista) {
  const { store } = app;
  if (!store.iaDisponivel()) return avisoIA(app, "Analisar meus erros");
  const st = store.get();
  const nomeTop = (id) => { const t = id ? st.topicos.find((x) => x.id === id) : null; const d = t ? st.disciplinas.find((x) => x.id === t.disciplinaId) : null; return { topico: t ? t.nome : "", disciplina: d ? d.nome : "" }; };
  const curto = (x, n) => { const t = String(x || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
  // Auditoria F74 (defeito 6): os mais recentes primeiro, qualquer que seja a ordem da tela.
  // D4 (usuário, 23/12/2026): os erros repetidos vêm antes (são o padrão que mais pesa) e com enunciado de até
  // 1.000 caracteres; os demais, 400. A lista inteira vai resumida em números (por disciplina, tópico e motivo).
  const recentes = [...lista].sort((a, b) => ((b.vezes || 1) > 1) - ((a.vezes || 1) > 1) || String(b.data || "").localeCompare(String(a.data || "")));
  const conta = (f) => { const m = new Map(); for (const e of lista) { const k = f(e); if (k) m.set(k, (m.get(k) || 0) + 1); } return Object.fromEntries([...m].sort((a, b) => b[1] - a[1]).slice(0, 30)); };
  const resumo = {
    totalErros: lista.length,
    repetidos: lista.filter((e) => (e.vezes || 1) > 1).length,
    porDisciplina: conta((e) => nomeTop(e.topicoId || (e.questao && e.questao.topicoId)).disciplina || "Sem disciplina"),
    porTopico: conta((e) => nomeTop(e.topicoId || (e.questao && e.questao.topicoId)).topico || "Sem tópico"),
    porMotivo: conta((e) => e.motivoErro || "sem motivo"),
  };
  const dados = recentes.slice(0, 80).map((e) => {
    const q = e.questao || null;
    // Auditoria externa (X1): a questão C/E guarda o gabarito como alternativas ["Certo","Errado"] + índice.
    const certo = q ? ((q.alternativas || [])[q.gabarito] || (q.formato === "ce" ? (q.gabarito === 0 ? "Certo" : "Errado") : "")) : e.correto || "";
    return { ...nomeTop(e.topicoId || (q && q.topicoId)), enunciado: curto(q ? q.enunciado : e.descricao, (e.vezes || 1) > 1 ? 1000 : 400), certo: curto(certo, 200), marcou: curto(e.suaResposta || (q && Number.isInteger(e.escolha) ? (q.alternativas || [])[e.escolha] : ""), 200), motivo: e.motivoErro || "", vezes: e.vezes || 1 };
  });
  // A análise guardada vale para o MESMO conjunto de erros (chave pelo conteúdo, não pelo tamanho do texto).
  const chave = (() => { const t = JSON.stringify({ resumo, dados }); let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16) + ":" + dados.length; })();
  const deQuantos = lista.length > dados.length ? `${lista.length} erros (os números de todos; o texto de ${dados.length}, os repetidos e os mais recentes)` : plural(dados.length, "erro", "erros");
  const corpoRes = (t) => `<div class="erros-analise">${md(t)}</div><div class="erros-analise-pe"><p class="muted small u-m-0">Análise de ${deQuantos} do filtro atual.</p><button type="button" class="btn btn-ghost btn-sm" data-ea-refazer>${icone("refresh-cw")} Refazer a análise</button></div>`;
  const carregando = `<p class="muted small" data-ea>${icone("sparkles")} O Mentor está lendo ${deQuantos}…</p>`;
  abrirJanela({
    titulo: "Análise dos seus erros",
    tamanho: "md",
    corpoHTML: ultimaAnalise && ultimaAnalise.chave === chave ? corpoRes(ultimaAnalise.texto) : carregando,
    aoMontar: (ov) => {
      const alvo = ov.querySelector(".mm-corpo") || ov;
      const rodar = () => iaNaJanela(alvo, async () => {
        const t = await analisarErros(st.config, { erros: dados, resumo });
        ultimaAnalise = { chave, texto: t };
        if (alvo.isConnected) alvo.innerHTML = corpoRes(t);
      }, { carregando });
      alvo.addEventListener("click", (ev) => { if (ev.target.closest("[data-ea-refazer]")) { ultimaAnalise = null; alvo.innerHTML = carregando; rodar(); } });
      if (!(ultimaAnalise && ultimaAnalise.chave === chave)) rodar();
    },
  });
}

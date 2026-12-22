// Frente 73, E9 (M1, seção 5 do PLANO): a janela ÚNICA «Relevância», no lugar de «Sugerir com IA» e
// «Importar temas que mais caem». Mostra de onde vem a relevância (as fontes usadas e as que faltam, com
// o que o usuário pode fazer), a proposta do Mentor por disciplina para aceitar em bloco ou ajustar, e o
// efeito de aceitar. O Mentor propõe; nada muda sem o clique, e a escolha do usuário sempre vence.
// Sem IA, as fontes locais (provas que já têm tópico, estatística do material, lista colada) funcionam,
// e uma linha diz o que a IA acrescentaria. Nada de mensagem de erro.
import { esc } from "../util.js";
import { icone } from "../icones.js";
import { abrirJanelaFluxo, toast, plural, dicaInfo, escolher, escolherMaterial, dicaArquivo, ligarDropZone } from "../ui.js";
import { itemMarcado, checkSelecao } from "./edital-pecas.js";
import { NIVEL_NOME, efeitoDasPropostas } from "../relevancia-mentor.js";
import { ligarImportArquivo, lerArquivoTexto } from "../pdf.js";
import { abrirDadosConcurso } from "./concurso-dados.js";
import { abrirAddQuestoes } from "./questoes-add.js";

const FINALIDADE = "A relevância decide o que o Hoje sugere primeiro, o que entra na reta final e nos simulados. O Mentor propõe a partir das fontes abaixo; nada muda sem o seu clique, e a sua escolha sempre vence.";
const DICA_LISTA = "Um tema por linha. Com o percentual, se tiver (“Atos administrativos: 30%”). Sem percentual, o tema entra como Alta.";
const FORMATO_ESTAT = "um título numerado por disciplina (“1. DIREITO CIVIL”) e, embaixo, os temas com o percentual (“Contratos: 30%”)";
const DICA_ESTAT = `O Mentor procura sozinho, nos seus materiais, a estatística de incidência do cursinho: por disciplina, os temas e o percentual de cada um. Se ele não achou, escolha o material na Biblioteca ou importe o arquivo. Sem a IA, ele lê ${FORMATO_ESTAT}; com a IA, lê também outros formatos.`;
const DICA_PESOS = "Quantas questões cada disciplina tem na prova. Disciplina com menos de 5% das questões não passa de Média; com menos de 10%, não passa de Alta.";
const FASE_TXT = { provas: (f, t) => `Classificando as provas: ${f} de ${plural(t, "questão", "questões")}`, web: (f, t) => `Pesquisando na internet: ${f} de ${plural(t, "disciplina", "disciplinas")}`, vinculos: (f, t) => `Conferindo vínculos da apostila: ${f} de ${t}`, repetidos: (f, t) => `Procurando tópicos repetidos entre disciplinas: ${f} de ${plural(t, "par", "pares")}`, retificacao: () => "Procurando retificação do edital" };

export function textoProgressoMentor(s) {
  return s && s.rodando && s.fase && FASE_TXT[s.fase] ? FASE_TXT[s.fase](s.feito, s.total) + "." : "";
}

export function abrirRelevancia(app) {
  const { store } = app;
  const estado = { nivel: {}, fora: new Set(), editando: "", pesos: null, lendoPesos: false, lendoEstat: "", estatMsg: "" };
  const ouvir = () => estado.rerender && estado.rerender();
  window.addEventListener("mentor:relevancia", ouvir);
  store.recalcularPropostasRelevancia().then(ouvir).catch(() => {});
  store.agendarMentorRelevancia();

  const linhaFonte = ({ ico, nome, detalhe, acao = "", dica = "", extra = "" }) => `<div class="rj-fonte">
      <span class="rj-fonte-ico" aria-hidden="true">${icone(ico)}</span>
      <span class="rj-fonte-txt"><span class="rj-fonte-nome">${esc(nome)}${dica ? " " + dicaInfo(dica, { assunto: nome.toLowerCase() }) : ""}</span><span class="rj-fonte-det">${detalhe}</span></span>
      ${acao ? `<span class="rj-fonte-acao">${acao}</span>` : ""}
      ${extra}
    </div>`;

  const fontesHTML = (f) => {
    const st = store.get();
    const c = st.concurso || {};
    const pv = f.provas;
    const provasDet = !pv.nProvas ? "Nenhuma prova importada ainda."
      : `${plural(pv.nProvas, "prova", "provas")} · ${plural(pv.nQuestoes, "questão", "questões")} · ${f.ia ? (pv.pendentes ? `${pv.comTopico} classificadas até agora` : "todas classificadas") : `${pv.comTopico} já com tópico`}`;
    const estats = store.estatisticasRelevancia();
    const aguardando = estats.filter((e) => e.pendente).length;
    const matDet = (f.materiais.length ? f.materiais.map((m) => `“${esc(m.titulo)}”`).join(", ") : "Nenhum material com estatística de incidência.") + (aguardando ? ` · ${aguardando === 1 ? "1 aguardando" : `${aguardando} aguardando`} a IA` : "");
    const estatItem = (e) => {
      const det = e.origem === "achada" ? (e.naoUsar ? "Não usado, por escolha sua" : `${plural(e.n, "disciplina", "disciplinas")} · achado pelo Mentor`)
        : e.pendente ? "A IA lê sozinha assim que puder"
        : e.semEstatistica ? "Não achei estatística de incidência"
        : `${plural(e.n, "disciplina", "disciplinas")} · ${e.origem === "arquivo" ? "arquivo importado" : "da Biblioteca"}${e.porIA ? " · lido pela IA" : ""}`;
      const btn = e.origem === "achada"
        ? `<button type="button" class="btn btn-ghost btn-sm" data-action="rj-estat-usar" data-doc="${esc(e.docId)}" data-v="${e.naoUsar ? 1 : 0}">${e.naoUsar ? "Usar" : "Não usar"}</button>`
        : `<button type="button" class="btn btn-ghost btn-sm" data-action="rj-estat-remover" data-id="${esc(e.id)}">Remover</button>`;
      return `<li class="rj-estat-item${e.usada ? "" : " is-off"}"><span class="rj-estat-txt"><span class="rj-estat-nome">“${esc(e.titulo)}”</span><span class="rj-estat-det">${esc(det)}</span></span>${btn}</li>`;
    };
    const estatEdit = estado.editando === "estat" ? `<div class="rj-edit">
        ${estats.length ? `<ul class="rj-estat-lista">${estats.map(estatItem).join("")}</ul>` : `<p class="rj-estat-vazio">Nenhuma estatística ainda. Escolha o material na Biblioteca ou importe o arquivo.</p>`}
        ${estado.lendoEstat ? `<p class="rj-prog"><span class="orb orb-sm" aria-hidden="true"></span>${esc(`Lendo “${estado.lendoEstat}”…`)}</p>` : ""}
        ${estado.estatMsg ? `<p class="rj-estat-msg" role="status">${esc(estado.estatMsg)}</p>` : ""}
        <div class="rj-edit-acoes">
          <button type="button" class="btn btn-ghost btn-sm" data-action="rj-estat-biblioteca"${estado.lendoEstat ? " disabled" : ""}>${icone("library")} Da Biblioteca</button>
          <label class="btn btn-ghost btn-sm btn-file${estado.lendoEstat ? " is-disabled" : ""}" data-tip="${dicaArquivo("O arquivo com a estatística de incidência.")}">${icone("paperclip")} Importar arquivo<input class="rj-estat-arq" type="file" accept=".pdf,.txt,.md,.docx,application/pdf,text/plain"${estado.lendoEstat ? " disabled" : ""} hidden /></label>
          <span class="spacer"></span>
          <button type="button" class="btn btn-ghost btn-sm" data-action="rj-fechar-edit">Fechar</button>
        </div>
      </div>` : "";
    const listaDet = f.lista.n ? plural(f.lista.n, "tema", "temas") : "Nenhuma lista.";
    let webDet, webAcao = "";
    if (!f.ia) webDet = "Precisa da IA ligada.";
    else if (f.web.falta.length) { webDet = `Falta ${f.web.falta.join(" e ")} do concurso.`; webAcao = `<button type="button" class="btn btn-ghost btn-sm" data-action="rj-concurso">Completar o concurso</button>`; }
    else if (f.web.indisponivel) webDet = "A pesquisa na internet não está disponível para a sua chave agora; com uma chave reserva em Configurações, ela costuma funcionar.";
    else { webDet = `${f.web.prontas} de ${plural(f.web.total, "disciplina pesquisada", "disciplinas pesquisadas")} · ${esc([c.banca, c.cargo].filter(Boolean).join(" · "))}`; webAcao = `<button type="button" class="btn btn-ghost btn-sm" data-action="rj-concurso">Dados do concurso</button>`; }
    const pesosDet = f.pesos.n ? `${f.pesos.n} de ${plural(f.pesos.total, "disciplina", "disciplinas")} com o número de questões` : "Não informado.";
    const listaEdit = estado.editando === "lista" ? `<div class="rj-edit">
        <textarea class="rj-lista-txt" rows="6" placeholder="Atos administrativos: 30%&#10;Tutela provisória: 25%&#10;Direitos e garantias fundamentais">${esc(f.lista.texto)}</textarea>
        <div class="rj-edit-acoes">
          <label class="btn btn-ghost btn-sm btn-file" data-tip="${dicaArquivo("Ler a lista de um PDF ou .txt.")}">${icone("paperclip")} Importar arquivo<input class="rj-lista-arq" type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" hidden /></label>
          <span class="spacer"></span>
          <button type="button" class="btn btn-ghost btn-sm" data-action="rj-fechar-edit">Cancelar</button>
          <button type="button" class="btn btn-primary btn-sm" data-action="rj-lista-usar">Usar a lista</button>
        </div>
      </div>` : "";
    const pesosEdit = estado.editando === "pesos" ? `<div class="rj-edit">
        <div class="rj-pesos" data-rolagem="pesos">${st.disciplinas.map((d) => `<label class="rj-peso"><span class="rj-peso-nome">${esc(d.nome)}</span><input type="text" class="rj-peso-in" inputmode="numeric" maxlength="3" data-disc="${esc(d.id)}" value="${esc(String((estado.pesos && estado.pesos[d.id]) ?? (d.pesoProva || "")))}" placeholder="—" aria-label="${esc(`Questões de ${d.nome}`)}" /></label>`).join("")}</div>
        <div class="rj-edit-acoes">
          ${f.ia ? `<button type="button" class="btn btn-ghost btn-sm" data-action="rj-pesos-ler"${estado.lendoPesos ? " disabled" : ""}>${icone("sparkles")} ${estado.lendoPesos ? "Lendo o edital…" : "Ler do edital"}</button>` : ""}
          <span class="spacer"></span>
          <button type="button" class="btn btn-ghost btn-sm" data-action="rj-fechar-edit">Cancelar</button>
          <button type="button" class="btn btn-primary btn-sm" data-action="rj-pesos-salvar">Salvar os pesos</button>
        </div>
      </div>` : "";
    return `<section class="rj-sec">
      <h4 class="rj-h">De onde vem</h4>
      <div class="rj-fontes">
        ${linhaFonte({ ico: "file-text", nome: "Provas anteriores", detalhe: provasDet, acao: `<button type="button" class="btn btn-ghost btn-sm" data-action="rj-importar-prova">${pv.nProvas ? "Importar outra" : "Importar prova"}</button>` })}
        ${linhaFonte({ ico: "bar-chart-3", nome: "Estatística do cursinho", detalhe: matDet, dica: DICA_ESTAT, acao: estado.editando === "estat" ? "" : `<button type="button" class="btn btn-ghost btn-sm" data-action="rj-estat">${estats.length ? "Editar" : "Escolher material"}</button>`, extra: estatEdit })}
        ${linhaFonte({ ico: "list", nome: "Lista colada", detalhe: listaDet, dica: DICA_LISTA, acao: estado.editando === "lista" ? "" : `<button type="button" class="btn btn-ghost btn-sm" data-action="rj-lista">${f.lista.n ? "Editar a lista" : "Colar lista"}</button>`, extra: listaEdit })}
        ${linhaFonte({ ico: "globe", nome: "Internet", detalhe: webDet, acao: webAcao })}
        ${linhaFonte({ ico: "scale", nome: "Peso das disciplinas", detalhe: pesosDet, dica: DICA_PESOS, acao: estado.editando === "pesos" ? "" : `<button type="button" class="btn btn-ghost btn-sm" data-action="rj-pesos">${f.pesos.n ? "Editar" : "Informar"}</button>`, extra: pesosEdit })}
      </div>
      ${f.ia ? "" : `<p class="rj-semia">Com a IA ligada, as provas e a internet também entram.</p>`}
    </section>`;
  };

  const propostaHTML = (props) => {
    const st = store.get();
    if (!props.length) return "";
    const porDisc = new Map();
    for (const p of props) {
      const k = p.topico.disciplinaId;
      if (!porDisc.has(k)) porDisc.set(k, []);
      porDisc.get(k).push(p);
    }
    const ordem = ["altissima", "alta", "media", "baixa"];
    const linha = (p) => {
      const nivel = estado.nivel[p.id] || p.nivel;
      const on = !estado.fora.has(p.id);
      const tip = `Por quê: ${p.motivo}. Confiança ${p.confianca === "media" ? "média" : p.confianca}.${nivel !== p.nivel ? " Nível trocado por você." : ""}`;
      const menu = `<div class="doc-mais-pop" role="menu">${ordem.map((v) => itemMarcado({ rotulo: NIVEL_NOME[v], on: v === nivel, acao: "rj-nivel", dados: { id: p.id, v } })).join("")}</div>`;
      return `<div class="rj-linha${on ? "" : " is-off"}" data-id="${esc(p.id)}">
        ${checkSelecao({ on, rotulo: p.topico.nome, id: p.id }).replace('data-action="sel-top"', 'data-action="rj-marca"')}
        <span class="rj-linha-txt"><span class="rj-nome">${esc(p.topico.nome)}</span>${p.divergencia ? `<span class="rj-diverg">${esc(p.motivo)}.</span>` : ""}</span>
        <span class="rj-de" data-tip="Hoje">${esc(NIVEL_NOME[p.atual] || "Sem classificação")}</span>
        <span class="rj-seta" aria-hidden="true">${icone("arrow-right")}</span>
        <details class="doc-mais ed-rel rj-prop"><summary class="rel-pill relp-${nivel}" data-tip="${esc(tip)}" aria-label="${esc(`Proposta para ${p.topico.nome}: ${NIVEL_NOME[nivel]}. ${tip}`)}">${esc(NIVEL_NOME[nivel])}</summary>${menu}</details>
      </div>`;
    };
    const blocos = [...porDisc].map(([discId, ps], i) => {
      const d = st.disciplinas.find((x) => x.id === discId);
      const marcadas = ps.filter((p) => !estado.fora.has(p.id)).length;
      return `<details class="rj-disc"${i === 0 || porDisc.size <= 3 ? " open" : ""}>
        <summary class="rj-disc-sum"><span class="rj-chev" aria-hidden="true">${icone("chevron-down")}</span><span class="rj-disc-nome">${esc(d ? d.nome : "Sem disciplina")}</span><span class="rj-disc-n">${plural(ps.length, "tópico", "tópicos")}</span><span class="spacer"></span><button type="button" class="btn btn-ghost btn-sm" data-action="rj-aceitar-disc" data-disc="${esc(discId)}"${marcadas ? "" : " disabled"}>Aceitar</button></summary>
        <div class="rj-lista">${ps.map(linha).join("")}</div>
      </details>`;
    }).join("");
    return `<section class="rj-sec"><h4 class="rj-h">Proposta do Mentor <span class="rj-h-n">${plural(props.length, "tópico", "tópicos")}</span></h4>${blocos}</section>`;
  };

  const marcadas = (props) => props.filter((p) => !estado.fora.has(p.id)).map((p) => ({ id: p.id, nivel: estado.nivel[p.id] || p.nivel, atual: p.atual }));

  abrirJanelaFluxo({
    titulo: "Relevância",
    tamanho: "lg",
    render: (corpo, { rerender }) => {
      estado.rerender = rerender;
      const f = store.fontesRelevancia();
      const s = store.statusMentorRelevancia();
      const props = store.propostasRelevancia();
      const temFonte = f.provas.comTopico || f.materiais.length || f.lista.n || f.web.prontas;
      const prog = textoProgressoMentor(s);
      const resumo = props.length ? `O Mentor tem uma proposta de relevância para ${plural(props.length, "tópico", "tópicos")}.`
        : prog ? "O Mentor está lendo as fontes; a proposta aparece aqui."
        : temFonte ? "Nenhuma proposta nova: a relevância de hoje já bate com o que as fontes mostram."
        : "Ainda não há de onde tirar a relevância. Importe provas anteriores, cole uma lista ou complete os dados do concurso.";
      const sel = marcadas(props);
      const ef = efeitoDasPropostas(sel);
      const efeito = ef.altissima ? `Com isso, o Hoje passa a priorizar mais ${plural(ef.altissima, "tópico Altíssimo", "tópicos Altíssimos")}${ef.alta ? ` e ${plural(ef.alta, "Alto", "Altos")}` : ""}.`
        : ef.alta ? `Com isso, o Hoje passa a priorizar mais ${plural(ef.alta, "tópico Alto", "tópicos Altos")}.` : "";
      const pausa = !s.rodando && s.pausaMotivo === "cota" && s.pausaAte > Date.now() ? `<p class="rj-pausa">A cota grátis do momento acabou; o Mentor continua sozinho mais tarde.</p>` : "";
      corpo.innerHTML = `<div class="rj">
        <div class="rj-topo"><p class="rj-resumo">${esc(resumo)}</p>${dicaInfo(FINALIDADE, { assunto: "a relevância" })}</div>
        ${prog ? `<p class="rj-prog"><span class="orb orb-sm" aria-hidden="true"></span>${esc(prog)}</p>` : ""}
        ${pausa}
        ${propostaHTML(props)}
        ${fontesHTML(f)}
        ${props.length ? `<div class="rj-rodape">
          <p class="rj-efeito">${esc(efeito)}</p>
          <div class="form-acoes">
            <button type="button" class="btn btn-ghost" data-action="rj-descartar"${sel.length ? "" : " disabled"}>Descartar os marcados</button>
            <button type="button" class="btn btn-primary" data-action="rj-aceitar"${sel.length ? "" : " disabled"}>${sel.length === props.length ? "Aceitar tudo" : `Aceitar ${plural(sel.length, "marcado", "marcados")}`}</button>
          </div>
        </div>` : ""}
      </div>`;
      const estArq = corpo.querySelector(".rj-estat-arq");
      if (estArq) {
        ligarDropZone(estArq);
        estArq.addEventListener("change", () => {
          const fl = estArq.files && estArq.files[0];
          if (fl) estado.lerEstat({ arquivo: fl, titulo: fl.name.replace(/\.[a-z0-9]{2,4}$/i, "") });
        });
      }
      const arq = corpo.querySelector(".rj-lista-arq");
      if (arq) {
        ligarDropZone(arq);
        ligarImportArquivo(arq, {
          getCfg: () => store.get().config,
          contexto: "uma lista de temas/assuntos que mais caem na prova, com o percentual de incidência de cada um quando houver",
          onTexto: (texto) => { const ta = corpo.querySelector(".rj-lista-txt"); if (ta) ta.value = texto; },
        });
      }
    },
    handlers: ({ rerender, fechar, corpo }) => {
      const props = () => store.propostasRelevancia();
      // Lê a estatística de um material da Biblioteca ou de um arquivo; o retorno fica no painel.
      estado.lerEstat = async ({ docId = "", arquivo = null, titulo = "" }) => {
        estado.lendoEstat = titulo || "material"; estado.estatMsg = ""; rerender();
        try {
          const texto = arquivo ? await lerArquivoTexto(arquivo, store.get().config, "a estatística de incidência da banca: por disciplina, os temas e o percentual ou o número de questões de cada um") : "";
          const r = await store.adicionarEstatistica({ docId, texto, titulo });
          const nome = `“${titulo || "o material"}”`;
          if (r.ok) toast(`Li a estatística de ${nome}: ${plural(r.disciplinas, "disciplina", "disciplinas")}, ${plural(r.temas, "tema", "temas")}.`);
          else if (r.motivo === "sem-ia") estado.estatMsg = `Não reconheci a estatística em ${nome}. Sem a IA, eu leio ${FORMATO_ESTAT}. Com a IA ligada, leio também outros formatos.`;
          else if (r.motivo === "sem-estatistica") estado.estatMsg = `Não achei estatística de incidência em ${nome}: nem temas com percentual nem com número de questões.`;
          else if (r.motivo === "pendente") estado.estatMsg = `A IA não respondeu agora. ${nome} fica na lista e eu leio sozinho assim que ela voltar.`;
        } catch (e) {
          console.warn(e);
          // Arquivo só na nuvem, PDF protegido, sem conexão para baixar o material: a mensagem do erro diz o que fazer.
          estado.estatMsg = e && e.name === "NotReadableError" ? `O arquivo está só na nuvem (OneDrive/Drive). Abra-o uma vez para baixar e escolha de novo.`
            : e && e.code === "PDF_PROTEGIDO" ? "O PDF está protegido por senha. Salve uma cópia sem senha para eu ler."
            : (e && e.message) || "Não consegui abrir este arquivo.";
        }
        estado.lendoEstat = ""; app.refresh(); rerender();
      };
      const aceitar = (lista) => {
        const n = store.aceitarPropostasRelevancia(lista);
        if (n) toast(`Relevância de ${plural(n, "tópico aceita", "tópicos aceita")}.`);
        app.refresh(); rerender();
      };
      return {
        "rj-marca": (el) => { const id = el.dataset.id; if (estado.fora.has(id)) estado.fora.delete(id); else estado.fora.add(id); rerender(); },
        "rj-nivel": (el) => { estado.nivel[el.dataset.id] = el.dataset.v; el.closest("details")?.removeAttribute("open"); rerender(); },
        "rj-aceitar": () => aceitar(marcadas(props())),
        "rj-aceitar-disc": (el, ev) => {
          ev && ev.preventDefault();
          const d = el.dataset.disc;
          aceitar(marcadas(props().filter((p) => p.topico.disciplinaId === d)));
        },
        "rj-descartar": () => {
          const ids = marcadas(props()).map((x) => x.id);
          const n = store.descartarPropostasRelevancia(ids);
          if (n) toast(`${plural(n, "proposta descartada", "propostas descartadas")}. ${n === 1 ? "Ela não volta" : "Elas não voltam"} enquanto as fontes não mudarem.`);
          app.refresh(); rerender();
        },
        "rj-importar-prova": () => { fechar(); abrirAddQuestoes(app, { provaAberto: true }, "mc"); },
        "rj-concurso": () => {
          const f = store.fontesRelevancia();
          abrirDadosConcurso(app, { motivo: "A pesquisa na internet usa a banca e o cargo.", foco: f.web.falta[0] || "", aoSalvar: () => { store.agendarMentorRelevancia(); app.refresh(); rerender(); } });
        },
        "rj-lista": () => { estado.editando = "lista"; rerender(); setTimeout(() => corpo.querySelector(".rj-lista-txt")?.focus(), 30); },
        "rj-pesos": () => { estado.editando = "pesos"; estado.pesos = null; rerender(); setTimeout(() => corpo.querySelector(".rj-peso-in")?.focus(), 30); },
        "rj-fechar-edit": () => { estado.editando = ""; estado.pesos = null; estado.estatMsg = ""; rerender(); },
        "rj-estat": () => { estado.editando = "estat"; estado.estatMsg = ""; rerender(); },
        "rj-estat-biblioteca": async () => {
          const id = await escolherMaterial(store.get(), "Qual material tem a estatística de incidência?");
          if (!id) return;
          const d = store.get().documentos.find((x) => x.id === id);
          estado.lerEstat({ docId: id, titulo: (d && d.titulo) || "" });
        },
        "rj-estat-remover": (el) => { store.removerEstatistica(el.dataset.id); estado.estatMsg = ""; app.refresh(); rerender(); },
        "rj-estat-usar": (el) => { store.usarEstatisticaAchada(el.dataset.doc, el.dataset.v === "1"); estado.estatMsg = ""; app.refresh(); rerender(); },
        "rj-lista-usar": async () => {
          const texto = corpo.querySelector(".rj-lista-txt").value;
          const r = await store.guardarListaRelevancia(texto);
          estado.editando = "";
          const nf = r.naoEncontrados.length;
          if (r.total) toast(`${plural(r.casados, "tema casou", "temas casaram")} com o seu edital${nf ? `; ${nf === 1 ? "1 não está" : `${nf} não estão`} nele: ${r.naoEncontrados.slice(0, 3).join(", ")}${nf > 3 ? "…" : ""}` : ""}.`);
          rerender();
        },
        "rj-pesos-ler": async () => {
          const docs = store.get().documentos.slice().sort((a, b) => (/edital/i.test(b.titulo || "") ? 1 : 0) - (/edital/i.test(a.titulo || "") ? 1 : 0));
          if (!docs.length) return toast("Importe o PDF do edital em Materiais para o Mentor ler o quadro de provas.");
          const id = await escolher("De qual material é o edital?", docs.slice(0, 40).map((d) => ({ value: d.id, label: d.titulo })), { lista: true });
          if (!id) return;
          estado.lendoPesos = true; rerender();
          try {
            const lidos = await store.lerPesosDoEdital(id);
            const n = Object.keys(lidos).length;
            estado.pesos = { ...(estado.pesos || {}), ...lidos };
            toast(n ? `Li o número de questões de ${plural(n, "disciplina", "disciplinas")}. Confira e salve.` : "Não achei o quadro de provas neste material. Você pode preencher à mão.");
          } catch (e) {
            console.warn(e);
            toast("Não foi possível ler o edital agora. Preencha os números à mão: o resto da relevância não depende deles.");
          }
          estado.lendoPesos = false; rerender();
        },
        "rj-pesos-salvar": async () => {
          const v = {};
          corpo.querySelectorAll(".rj-peso-in").forEach((i) => { v[i.dataset.disc] = i.value.replace(/\D/g, ""); });
          await store.definirPesosDisciplinas(v);
          estado.editando = ""; estado.pesos = null;
          toast("Pesos das disciplinas salvos.");
          app.refresh(); rerender();
        },
      };
    },
  });
  // A janela fecha pelo X, pelo Esc ou pelo fundo: o ouvinte sai junto.
  const obs = new MutationObserver(() => { if (!document.querySelector(".rj")) { window.removeEventListener("mentor:relevancia", ouvir); obs.disconnect(); } });
  setTimeout(() => obs.observe(document.body, { childList: true }), 0);
}

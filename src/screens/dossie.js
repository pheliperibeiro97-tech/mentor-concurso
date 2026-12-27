// Dossiê por Tópico = "pasta viva": reúne, em RESUMO e LINKADO, tudo de um assunto do
// edital. Cada item abre a respectiva tela já apontando para ele (deep-link via focarItem).
// NÃO é rota própria: vive embutido no Edital. Exporta renderDossieDetalhe (a pasta viva de
// um tópico) e renderDossieDisciplina (o painel da disciplina).
import { ligarAdiados } from "../adiado.js";
import { abrirSeletorEscopo } from "./seletor-escopo.js";
import { bindActions, toast, header, seloBadge, vazio, imprimir, botaoImprimir, confirmar, escolher, iconImprimir, skeletonDoc , plural, defMetrica, ligarArrastar, dicaInfo, campoEscolhaHTML, ICO_MET } from "../ui.js";
import { esc, fmtTempo, fmtData, todayISO, diaLocal, urlSegura } from "../util.js";
import { icone } from "../icones.js";
import { compararRelevancia, relLabel, relPillHTML, aplicarRelNamed, abrirAnexarLink, relNamedValor, relNamedNome, marcarSubitemNaTela, dividirTopicoNaTela, estudadosTxt } from "./edital.js";
import { indiceTopicos, lacunasTopicos, LACUNAS_ROTULO, linhaTopico as linhaTopicoComum, barraControles, anelMini, apSeloHTML, caminhoHTML, ligarTecladoLista, menuMais, PRINT_CHK, printTabela, printSecao, printRecorte, checkTopico, nomeNaLinha, tipNomeLinha, detalheComSubitens, listaSubitensHTML, TIP_TOPICO_PRONTO, sinalRevisao } from "./edital-pecas.js";
import { progressoSubitens } from "../subitens.js";
import { textoProjecao } from "../projecao.js";
import { FASES, ORDEM_FASES } from "../ciclo.js";
import { gerarEAbrirMapa, abrirMapaCompleto } from "../mapa-mental.js";
import { toastRetirados } from "./leiseca/leitor.js";
import { sanitize } from "./resumos.js"; // conteudoHTML pode vir de sync/import antigo sem passar pelo save
// (v0.24: a grade de estados saiu do Dossiê compacto; virou tabela.)
import { disciplinaDoDocumento, tituloCurtoDoc } from "../estrutura.js";
import { APROV_MIN_COR, pesoEfetivo } from "../store.js";
import { checkConcluido } from "../componentes.js";
// N1 (Frente 73): classe de cor do aproveitamento a partir do semáforo único do store.
const COR_CLS = { ruim: "r", regular: "y", bom: "g" };
function aprovTip(ap) {
  if (!ap || ap.pct === null) return "Sem questões respondidas neste tópico.";
  const base = `${ap.acertos} de ${ap.feitas} ${ap.feitas === 1 ? "questão certa" : "questões certas"}`;
  return ap.cor ? base : `${base}. Com ${APROV_MIN_COR} questões, a cor passa a valer`;
}

// Tipos da Central de Revisões, em português (Dossiê, Onda 6).
const ROTULO_REV = { topico: "Tópico", resumo: "Página do Caderno", mapa: "Mapa mental", lei: "Lei seca", juris: "Jurisprudência", flashcards: "Flashcards" };

// Ordenação/edição das SESSÕES do tópico (mesma lógica do Acompanhamento, sem as
// colunas de disciplina/tópico — aqui já está tudo vinculado a um tópico).
let sessSort = { col: "data", dir: "desc" };
let sessEditId = null;
let sessFiltroFase = "";
let aliasAberto = false; // editor de "também conhecido como" (sinônimos) do tópico aberto
let dossieRevelar = new Set(); // seções vazias que o usuário optou por revelar (para adicionar)
let dossieEscondido = new Set(); // seções que o usuário tirou do dossiê (voltam para "Adicionar")

// (Frente 73, E3: os cards e a lista do «Dossiê por tópico» saíram daqui: são as peças comuns do
// Edital, em `edital.js`, `dossieBodyHTML`.)

// ícone do selo de origem, compacto (só a bolinha; a fonte completa vai no tooltip).
function seloIcone(selo) {
  return selo === "verde" ? icone("book-open") : selo === "manual" || selo === "branco" ? icone("square-pen") : icone("bot");
}
function seloMini(selo, fonte) {
  const full =
    fonte && fonte.titulo
      ? `${selo === "verde" ? "Extraído do seu material" : "Gerado pela IA. Confira"} · Fonte: ${fonte.titulo}`
      : selo === "verde"
      ? "Extraído do seu material"
      : selo === "manual" || selo === "branco"
      ? "Criado por você"
      : "Gerado pela IA: confira";
  return `<span class="selo-mini selo-${selo}" data-tip-pos="cima-dir" data-tip="${esc(full)}">${seloIcone(selo)}</span>`;
}
function corta(txt, n) {
  const s = (txt || "").trim();
  return s.length > n ? s.slice(0, n) + "…" : s;
}

// Detalhe (pasta viva) de um tópico. Usado pelo Dossiê e EMBUTIDO no Edital.
// onVoltar: o que fazer ao clicar em "voltar" (ex.: limpar o tópico aberto no Edital).
export function renderDossieDetalhe(root, app, topicoId, onVoltar, { onIrEdital, onIrDisciplina } = {}) {
  const { store } = app;
  const st = store.get();
  const dos = store.dossie(topicoId);
  const t = dos.topico;
  const disc = st.disciplinas.find((d) => d.id === t.disciplinaId);
  const apTop = store.aproveitamentoTopico(topicoId); // N1: a mesma conta da Estrutura e do painel
  const aproveitamento = apTop.pct;

  // Caderno de Erros DESTE tópico (espelha a tela: respeita "fora do caderno").
  const meusErros = store
    .cadernoErros()
    .filter((e) => (e.manual ? e.topicoId : e.questao && e.questao.topicoId) === topicoId);
  // As METAS de leitura (a cumprir) já aparecem em Tarefas; aqui ficam só os trechos
  // marcados para DECORAR (revisão espaçada fica na tela de Lei Seca/Jurisprudência).
  const memLei = dos.indicacoes.filter((i) => i.tipo === "lei" && i.modo === "memoria");
  const memJuris = dos.indicacoes.filter((i) => i.tipo === "juris" && i.modo === "memoria");
  // Dossiê de marcações: grifos (por cor) + comentários de todas as fontes do tópico.
  const marc = store.marcacoesDoTopico(topicoId);
  // Revisão de tópico (curva do esquecimento) deste tópico, se agendada.
  const revTop = store.revisaoTopicoDe(topicoId);

  // ---- Cards do dossiê: cada um = um KPI clicável + a seção correspondente. A ordem e a
  // visibilidade são personalizáveis (store.ordemDossie/dossieOculta) e ficam SINCRONIZADAS
  // entre os KPIs e as seções, pois ambos saem desta mesma lista. (Sessões é fixa no fim.)
  const aprov = aproveitamento;
  const pqItens = dos.indicacoes.filter((i) => i.pq).sort((a, b) => (b.pqIncidencia || 0) - (a.pqIncidencia || 0));
  const corpoPq = pqItens.length
    ? pqItens
        .map((i) => {
          const acao = i.tipo === "juris" ? "abrir-ind-juris" : "abrir-ind-lei";
          return `<div class="mini-item ind-item"><label><span class="mini-tag pq-tag">${icone("star")} PQ${i.pqIncidencia ? ` ${i.pqIncidencia}` : ""}</span> <button class="lnk mini-link-inline" data-action="${acao}" data-id="${i.id}" data-tip-pos="cima-esq" data-tip="Abrir em ${i.tipo === "juris" ? "Jurisprudência" : "Lei Seca"}">${esc(i.referencia)}</button></label></div>`;
        })
        .join("")
    : vazioMini("Nenhum ponto provável (PQ) marcado. Marque artigos/súmulas de alta incidência em Lei Seca / Jurisprudência.");
  const pendTarefas = dos.missoes.filter((m) => !m.concluida);
  const concluidasTarefas = dos.missoes.length - pendTarefas.length;
  const corpoTarefas =
    (pendTarefas.length
      ? pendTarefas.map((m) => `<div class="mini-item"><span class="mini-chk-linha">${checkConcluido({ on: false, rotulo: m.titulo, acao: "toggle-miss", dados: { id: m.id } })} <button class="lnk mini-link-inline" data-action="abrir-tarefa" data-id="${m.id}" data-tip-pos="cima-esq" data-tip="Abrir no Planejamento">${esc(m.titulo)}</button></span></div>`).join("")
      : vazioMini("Nenhum registro nesta seção. Crie em Planejamento.")) +
    `<div class="mini-nota muted">Só tarefas pendentes aparecem aqui${concluidasTarefas ? ` (${plural(concluidasTarefas, "concluída ocultada", "concluídas ocultadas")})` : ""}.</div>`;

  // Registro de cards (ordem canônica). Cada um: KPI + corpo da seção.
  const CARDS = {
    material: { titulo: "Material", kpi: { val: dos.documentos.length, label: "materiais", tip: "Ver os materiais" }, print: "print-material",
      corpo: dos.documentos.length
        ? dos.documentos.map((d) => { const pg = d.topicoPaginas && d.topicoPaginas[topicoId]; const dd = disciplinaDoDocumento(st, d); return `<button class="mini-item mini-link" data-action="abrir-doc" data-id="${d.id}" data-tip-pos="cima-esq" data-tip="Abrir em Materiais: ${esc(d.titulo)}"><span class="mini-txt">${esc(tituloCurtoDoc(d.titulo, dd && dd.nome))}${pg ? ` <span class="mini-tag">págs. ${pg[0]} a ${pg[1]}</span>` : ""}</span> ${seloMini(d.selo, d.origem)}</button>`; }).join("")
        : vazioMini("Nenhum registro nesta seção. Importe em Materiais.") },
    resumos: { titulo: "Páginas do Caderno", kpi: { val: dos.resumos.length, label: dos.resumos.length === 1 ? "página" : "páginas", tip: "Páginas do Caderno deste tópico (resumos gerados e as que você escreveu)" }, print: "print-resumos",
      corpo: dos.resumos.length
        ? dos.resumos.map((r) => `<button class="mini-item mini-link" data-action="abrir-resumo" data-id="${r.id}" data-tip-pos="cima-esq" data-tip="Abrir em Resumos: ${esc(r.titulo)}"><span class="mini-txt">${esc(r.titulo)}</span> ${r.origem && r.origem.tipo === "ia" ? seloMini("amarelo", r.origem) : ""}</button>`).join("")
        : vazioMini("Nenhum registro nesta seção. Crie no Caderno.") },
    marcacoes: { titulo: "Marcações", kpi: { val: marc.total, label: "marcações", tip: "Ver as marcações (grifos e comentários)" }, print: marc.total ? "print-marcacoes" : "",
      corpo: marcacoesDossieHTML(marc) },
    lei: { titulo: "Lei Seca (decorar)", kpi: { val: memLei.length, label: "lei seca", tip: "Ver a lei seca para decorar" }, print: "print-lei",
      corpo: corpoIndicacoes(memLei, "lei") },
    juris: { titulo: "Jurisprudência (decorar)", kpi: { val: memJuris.length, label: "jurisprud.", tip: "Ver a jurisprudência para decorar" }, print: "print-juris",
      corpo: corpoIndicacoes(memJuris, "juris") },
    questoes: { titulo: "Questões e desempenho", kpi: { val: dos.questoes.length, label: "questões", tip: "Ver as questões" }, print: "print-questoes",
      corpo: dos.questoes.length
        ? `<div class="mini-resumo">${plural(apTop.feitas, "questão feita", "questões feitas")} · ${plural(apTop.acertos, "acerto", "acertos")}${aprov !== null ? ` · ${aprov}%` : ""}</div>` +
          dos.questoes.map((q) => `<button class="mini-item mini-link" data-action="abrir-questao" data-id="${q.id}" data-tip-pos="cima-esq" data-tip="${esc(q.enunciado)}"><span class="mini-txt">${esc(corta(q.enunciado, 90))}</span> ${seloMini(q.selo, q.fonte)}${q.anulada ? ` <span class="selo selo-manual" data-tip="Questão anulada: fora da prática e da pontuação.">anulada</span>` : ""}</button>`).join("")
        : vazioMini("Nenhum registro nesta seção. Adicione em Questões.") },
    pq: { titulo: "Pontos prováveis (PQ)", kpi: { val: pqItens.length, label: "pontos PQ", tip: "Ver os pontos prováveis (PQ)" }, print: "",
      corpo: corpoPq },
    erros: { titulo: "Caderno de Erros", kpi: { val: meusErros.length, label: "caderno de erros", tip: "Ver o caderno de erros" }, print: "print-erros",
      corpo: meusErros.length
        ? meusErros.map((e) => { const txt = e.manual ? e.descricao : (e.questao ? e.questao.enunciado : ""); return `<button class="mini-item mini-link" data-action="abrir-erro" data-id="${e.id}" data-tip-pos="cima-esq" data-tip="${esc(txt)}"><span class="mini-txt">${esc(corta(txt, 80))}</span>${e.motivoErro ? `<span class="mini-tag">${esc(e.motivoErro)}</span>` : ""}</button>`; }).join("")
        : vazioMini("Nenhum registro nesta seção. Crie em Caderno de Erros.") },
    flashcards: { titulo: "Flashcards", kpi: { val: dos.flashcards.length, label: "flashcards", tip: "Ver os flashcards" }, print: "print-flashcards",
      corpo: dos.flashcards.length
        ? dos.flashcards.map((f) => `<button class="mini-item mini-link" data-action="abrir-flashcard" data-id="${f.id}" data-tip-pos="cima-esq" data-tip="${esc(f.frente)}"><span class="mini-txt">${esc(corta(f.frente, 80))}</span><span class="muted mini-data">${f.sm2 && f.sm2.dueDate ? fmtData(f.sm2.dueDate) : ""}</span></button>`).join("")
        : vazioMini("Nenhum registro nesta seção. Crie em Flashcards.") },
    tarefas: { titulo: "Tarefas", kpi: { val: pendTarefas.length, label: "tarefas", tip: "Ver tarefas pendentes" }, print: "print-tarefas",
      corpo: corpoTarefas },
    // Onda 6: anotações de leitura (grifos e comentários sobre o texto do material).
    anotacoes: { titulo: "Anotações de leitura", kpi: { val: (dos.anotacoes || []).length, label: "anotações", tip: "Ver as anotações de leitura deste tópico" }, print: "",
      corpo: (dos.anotacoes || []).length
        ? dos.anotacoes.map((a) => { const doc = st.documentos.find((x) => x.id === a.docId); return `<button class="mini-item mini-link" data-action="abrir-anotacao" data-doc="${esc(a.docId)}" data-pag="${a.pagina}" data-tip-pos="cima-esq" data-tip="Abrir no leitor"><span class="mini-txt"><i class="ann-dot cor-${esc(a.cor)}"></i> “${esc(corta(a.citacao, 80))}”${a.nota ? `: ${esc(corta(a.nota, 60))}` : ""}</span><span class="mini-meta muted">${doc ? esc(corta(doc.titulo, 30)) + " · " : ""}pág. ${a.pagina}${a.estado === "revalidar" ? " · a revalidar" : ""}</span></button>`; }).join("")
        : vazioMini("Nenhuma anotação de leitura. Em Materiais, use Ler e anotar.") },
    // Onda 6: o resto do "conhecimento conectado" do tópico num lugar só.
    aulas: { titulo: "Aulas do cursinho", kpi: { val: (dos.aulas || []).length, label: "aulas", tip: "Ver as aulas que cobrem este tópico" }, print: "",
      corpo: (dos.aulas || []).length
        ? dos.aulas.map((a) => `<button class="mini-item mini-link" data-action="ir-aulas" data-tip-pos="cima-esq" data-tip="Abrir o plano do cursinho"><span class="mini-txt">${esc(a.nome || a.titulo || "Aula")}</span>${(a.topicoIds || []).length > 1 ? `<span class="mini-meta muted">cobre ${a.topicoIds.length} tópicos</span>` : ""}</button>`).join("")
        : vazioMini("Nenhuma aula do cursinho ligada a este tópico.") },
    revisoes: { titulo: "Revisões", kpi: { val: (dos.revisoes || []).length, label: "revisões", tip: "Ver as revisões deste tópico" }, print: "",
      corpo: (dos.revisoes || []).length
        ? dos.revisoes.map((it) => { const venc = String(it.proxima) <= todayISO(); return `<button class="mini-item mini-link" data-action="ir-revisao" data-rota="${esc(it.rota || "revisoes")}" data-tip-pos="cima-esq" data-tip="Abrir"><span class="mini-txt">${esc(ROTULO_REV[it.tipo] || it.tipo)}: ${esc(corta(it.titulo || "", 70))}</span><span class="mini-meta ${venc ? "ds-r" : "muted"}">${venc ? "vencida · " : ""}${fmtData(it.proxima)}</span></button>`; }).join("")
        : vazioMini("Nenhuma revisão programada para este tópico.") },
  };
  const ORDER_KEYS = ["material", "aulas", "anotacoes", "resumos", "marcacoes", "lei", "juris", "questoes", "pq", "erros", "flashcards", "revisoes", "tarefas"];
  const ordemDossie = store.ordemDossie(ORDER_KEYS);
  // "Ocultar" agora RETRAI o conteúdo no lugar (título + funções continuam); não some.
  const retraida = (k) => store.dossieOculta(k);

  // A10 (Frente 73): os MESMOS cartões do painel da disciplina (scorecard/sc-pilar), sem repetir o
  // número: aproveitamento com «8 de 12» embaixo, tempo estudado e último estudo. Cada cartão leva à
  // seção relacionada.
  const vezesTop = st.sessoes.filter((s) => s.topicoId === topicoId);
  const nVezes = vezesTop.length;
  const ultimaData = vezesTop.reduce((m, s) => (s.data > m ? s.data : m), "");
  const apClass = apTop.cor && apTop.feitas >= APROV_MIN_COR ? `perf-${apTop.cor}` : "";
  const cartao = ({ sec, ico, num, numCls = "", rot, sub, tip }) =>
    `<button type="button" class="sc-pilar sc-pilar-ir" data-action="ir-secao" data-sec="${sec}" data-tip="${esc(tip)}">
      <span class="kpi-ico">${icone(ico)}</span>
      <span class="sc-num ${numCls}">${num}</span>
      <span class="sc-rot">${rot}</span>
      <span class="sc-sub">${sub}</span>
    </button>`;
  const painelHTML = `<section class="scorecard ddx-cards3">
    ${cartao({ sec: "questoes", ico: ICO_MET.aproveitamento, num: aprov === null ? '<span class="sem-dado">Sem dado</span>' : aprov + "%", numCls: apClass, rot: "Aproveitamento", sub: apTop.feitas ? `${apTop.acertos} de ${plural(apTop.feitas, "questão", "questões")}` : "nenhuma questão respondida", tip: "Ver as questões deste tópico" })}
    ${cartao({ sec: "sessoes", ico: ICO_MET.estudado, num: fmtTempo(dos.tempoSeg), rot: "Estudado", sub: nVezes ? `em ${plural(nVezes, "sessão", "sessões")}` : "nenhuma sessão ainda", tip: "Ver o histórico de sessões" })}
    ${cartao({ sec: "sessoes", ico: "calendar", num: ultimaData ? fmtData(ultimaData) : '<span class="sem-dado">Nunca</span>', rot: "Último estudo", sub: revTop ? (revTop.proxima <= todayISO() ? "revisão do tópico vencida" : `próxima revisão em ${fmtData(revTop.proxima)}`) : "revisão não agendada", tip: "Ver o histórico de sessões" })}
  </section>`;

  // Só as seções COM conteúdo (ou reveladas) e NÃO escondidas viram cards. As demais ficam
  // dobradas num "Adicionar ao dossiê" — acaba o paredão de "Nenhum registro". "Histórico de
  // sessões" entra no mesmo sistema (chave "sessoes").
  const valDe = (k) => (k === "sessoes" ? dos.sessoes.length : CARDS[k].kpi.val || 0);
  const tituloDe = (k) => (k === "sessoes" ? "Histórico de sessões" : CARDS[k].titulo);
  const TODAS_KEYS = [...ordemDossie, "sessoes"];
  const mostra = (k) => (valDe(k) > 0 || dossieRevelar.has(k)) && !dossieEscondido.has(k);
  const cheias = ordemDossie.filter(mostra);
  const mostraSessoes = mostra("sessoes");
  const escondidas = TODAS_KEYS.filter((k) => !mostra(k));
  const secoesHTML = cheias
    .map((k, i) => secaoWrap(CARDS[k], k, retraida(k), cheias[i - 1], cheias[i + 1]))
    .join("");
  const addStripHTML = escondidas.length
    ? `<div class="dossie-add"><span class="dossie-add-lbl">Adicionar ao dossiê</span>${escondidas.map((k) => `<button class="dossie-add-chip" data-action="dossie-revelar" data-key="${k}">${icone("plus")} ${tituloDe(k)}</button>`).join("")}</div>`
    : "";

  // M7 (Frente 73): «Perguntar ao Mentor» com o resumo deste tópico indo junto, pela etiqueta
  // «Conversando sobre» do chat (o mesmo mecanismo da proposta do Mentor).
  const menuTopo = menuMais({ rotulo: `Mais ações do tópico ${t.nome}`, itens: `<button class="menu-item" data-action="dossie-perguntar"><span class="menu-ico">${icone("message-square")}</span> Perguntar ao Mentor</button>
      <button class="menu-item" data-action="add-link-top"><span class="menu-ico">${icone("link")}</span> Anexar link</button>
      ${Array.isArray(t.subitens) && t.subitens.some((x) => x.origem === "ia") ? `<button class="menu-item" data-action="sub-desfazer"><span class="menu-ico">${icone("undo-2")}</span> Desfazer a divisão</button>`
        : store.iaDisponivel() && !progressoSubitens(t) ? `<button class="menu-item" data-action="sub-dividir"><span class="menu-ico">${icone("sparkles")}</span> Dividir em subitens</button>` : ""}
      <button class="menu-item ddx-imprimir-menu" data-action="imprimir"><span class="menu-ico">${icone("printer")}</span> Imprimir</button>` });
  root.innerHTML = `
    <div class="ddx-topo">
      ${caminhoHTML([{ rotulo: "Edital", acao: "nav-edital", tip: "Voltar ao Edital" }, disc ? { rotulo: disc.nome, acao: "nav-disc", tip: "Abrir o painel da disciplina" } : null, { rotulo: t.nome }])}
      <div class="ddx-titulo-linha">
        ${(() => { const pr = progressoSubitens(t); const pronto = !t.concluido && pr && pr.feitos === pr.total; return checkConcluido({ on: !!t.concluido, rotulo: t.nome, acao: "concluir", classe: "ddx-titulo-chk", dados: { top: t.id }, estado: pronto ? "pronto" : "", tip: pronto ? TIP_TOPICO_PRONTO : "" }); })()}
        <h1 class="ddx-titulo">${esc(t.nome)} ${dicaInfo("Pasta viva do tópico: tudo o que você reuniu sobre o assunto. Toque ou clique em qualquer item para abri-lo; a relevância é a mesma do Edital.", { assunto: "o dossiê do tópico" })}</h1>
        <span class="spacer"></span>
        ${botaoImprimir()}
        ${menuTopo}
      </div>
    </div>

    <div class="dossie-acoes-topo">
      <span class="ed-nivel dossie-rel">
        <span class="muted">Relevância:</span>
        ${relPillHTML(t)}
      </span>
      <span class="spacer"></span>
      <button class="btn btn-ghost btn-sm" data-action="praticar" data-tip-pos="bottom" data-tip="Abre a tela de Questões já filtrada por este tópico, para treinar.">Praticar</button>
      <button class="btn btn-ghost btn-sm" data-action="estudar" data-tip-pos="bottom-dir" data-tip="Vai para o Hoje, onde você inicia o cronômetro ou registra uma sessão de estudo.">Estudar agora</button>
      <button class="btn btn-ia btn-sm" data-action="dossie-gerar" data-tip-pos="bottom-dir" data-tip="Resumo, questões, flashcards ou mapa deste tópico: com os materiais, resumos, aulas, lei e juris dele já marcados.">${icone("sparkles")} Gerar deste tópico</button>
    </div>

    ${
      aliasAberto
        ? `<div class="card alias-editor">
            <div class="muted small u-mb-8">${icone("tag")} <b>Também conhecido como</b>: nomes alternativos deste tópico (separados por vírgula). Servem para <b>casar</b> com o edital, as provas e a relevância quando o nome usado lá é diferente do seu.</div>
            <div class="form-row" style="gap:8px">
              <input id="alias-input" type="text" value="${esc((t.aliases || []).join(", "))}" placeholder="Ex.: Atos da administração, Ato administrativo" class="u-grow" />
              <button class="btn btn-primary btn-sm" data-action="alias-salvar">Salvar</button>
              <button class="btn btn-ghost btn-sm" data-action="alias-toggle">Fechar</button>
            </div>
          </div>`
        : ""
    }

    ${(() => {
      // E10 (M4): os subitens do tópico, com o mesmo ✓ da linha; o «3/9» acompanha.
      const pr = progressoSubitens(t);
      if (!pr) return "";
      return `<section class="card dossie-mapas ddx-subitens"><div class="muted small u-mb-8 ddx-subitens-h"><b>Subitens</b><span class="ddx-sub-cont" data-id="${esc(t.id)}"><span class="ed-num">${pr.feitos}/${pr.total}</span></span>${dicaInfo("As partes deste tópico no edital. Marque cada uma quando estudar; com todas marcadas, o ✓ do tópico fica pronto para concluir.", { assunto: "os subitens" })}</div><div class="ddx-subitens-lista">${listaSubitensHTML(t)}</div></section>`;
    })()}

    ${(() => {
      const maps = st.mapasMentais.filter((m) => m.topicoId === topicoId);
      if (!maps.length) return "";
      return `<div class="card dossie-mapas"><div class="muted small u-mb-8"><b>Mapas mentais</b></div><div class="aula-tops">${maps.map((m) => `<button class="mini-item mini-link" data-action="abrir-mapa" data-id="${m.id}" data-tip="Abrir mapa mental"><span class="mini-txt">${esc(m.titulo)}</span></button>`).join("")}</div></div>`;
    })()}

    ${(() => {
      // Links anexados ao tópico (videoaulas, PDFs…): moram AQUI (a tabela do Edital só
      // mostra um indicador). Abrir em nova aba; remover e anexar ficam neste card.
      const links = Array.isArray(t.links) ? t.links : [];
      if (!links.length) return "";
      return `<div class="card dossie-mapas"><div class="muted small u-mb-8"><b>Links anexados</b></div><div class="aula-tops">${links
        .map((l, i) => `<span class="mini-item ind-item"><a class="lnk mini-link-inline" href="${esc(urlSegura(l.url) || "#")}" target="_blank" rel="noopener" data-tip="${esc(l.url)}">${icone("link")} ${esc(l.titulo || l.url)}</a><button class="lnk lnk-danger" data-action="del-link-top" data-idx="${i}" data-tip-pos="cima-dir" data-tip="Remover link">${icone("x")}</button></span>`)
        .join("")}<button class="lnk" data-action="add-link-top">Anexar link</button></div></div>`;
    })()}

    ${painelHTML}

    <div class="dossie-secoes">
      ${secoesHTML}
    </div>

    ${mostraSessoes ? sessoesSecaoHTML(st, dos, store.dossieOculta("sessoes")) : ""}

    ${addStripHTML}`;

  ligarAdiados(root); // o menu da pílula de relevância é montado ao abrir
  bindActions(root, {
    "rel-set": (el) => { aplicarRelNamed(store, topicoId, el.getAttribute("data-v")); app.refresh(); },
    "dossie-mapa": () => gerarEAbrirMapa(store, app, () => store.gerarMapaMentalDeTopico(topicoId)),
    // Estúdio com as fontes do tópico já marcadas (e o resultado escolhido lá dentro).
    "dossie-gerar": () => {
      const tp = store.get().topicos.find((x) => x.id === topicoId);
      abrirSeletorEscopo(app, { tipo: "resumo", titulo: `Gerar de “${String((tp && tp.nome) || "tópico").slice(0, 50)}”`, escolherTipo: true, topicoId, varias: true });
    },
    "abrir-mapa": (el) => { const m = store.get().mapasMentais.find((x) => x.id === el.getAttribute("data-id")); if (m) abrirMapaCompleto(store, app, m); },
    imprimir: async () => {
      // Impressão SELETIVA: o usuário escolhe as seções; cada uma sai INTEGRAL (sem recolher).
      // Só oferece seções COM conteúdo (as vazias sairiam como "—" no papel).
      const secoes = secoesDossieImprimir(st, dos, meusErros, marc).filter((s) => !s.vazia);
      if (!secoes.length) return toast("Este tópico ainda não tem conteúdo para imprimir.", "erro");
      const sel = await escolherSecoesImpressao(secoes);
      if (!sel) return;
      if (!sel.length) return toast("Selecione ao menos uma seção.", "erro");
      imprimir(`Dossiê · ${t.nome}`, printDossieSelecionado(st, dos, secoes, sel, apTop.pct));
    },
    voltar: () => onVoltar && onVoltar(),
    "nav-edital": () => (onIrEdital ? onIrEdital() : onVoltar && onVoltar()),
    "nav-disc": () => (onIrDisciplina ? onIrDisciplina(t.disciplinaId) : onVoltar && onVoltar()),
    concluir: () => store.toggleTopicoConcluido(topicoId),
    "sub-marcar": (el) => marcarSubitemNaTela(root, store, app, el),
    "sub-dividir": () => dividirTopicoNaTela(store, topicoId),
    "sub-desfazer": () => { if (store.desfazerDivisaoTopico(topicoId)) toast("Divisão desfeita."); },
    "dossie-perguntar": () => perguntarSobreTopico(app, topicoId),
    "alias-toggle": () => {
      aliasAberto = !aliasAberto;
      app.refresh();
    },
    "alias-salvar": () => {
      const v = root.querySelector("#alias-input")?.value || "";
      store.setAliasesTopico(topicoId, v.split(",").map((s) => s.trim()).filter(Boolean));
      aliasAberto = false;
      toast("Sinônimos salvos.");
    },
    praticar: () => app.navigate("pratica", { topicoId }),
    estudar: () => app.navigate("hoje"),
    "ir-secao": (el) => {
      const sec = el.getAttribute("data-sec");
      // Se a seção está dobrada (esperando em "Adicionar ao dossiê"), revela antes de rolar.
      if (!root.querySelector(`.dossie-secao[data-sec="${sec}"]`)) {
        dossieRevelar.add(sec);
        dossieEscondido.delete(sec);
        app.refresh();
      }
      const alvo = root.querySelector(`.dossie-secao[data-sec="${sec}"]`);
      if (alvo) {
        alvo.scrollIntoView({ behavior: "smooth", block: "start" });
        alvo.classList.add("item-foco");
        setTimeout(() => alvo.classList.remove("item-foco"), 2200);
      }
    },
    // Retrair = recolhe a seção no lugar (só o título fica); reordenar por drag ou pelos botões de toque.
    "dossie-retrair": (el) => store.toggleDossieOculta(el.getAttribute("data-key")),
    // Reordenar seções por TOQUE: mesma operação do arrastar (reordenarDossieSecao = "inserir ANTES").
    "dossie-sobe": (el) => {
      const alvo = el.getAttribute("data-alvo");
      if (alvo) { store.reordenarDossieSecao(el.getAttribute("data-key"), alvo, ORDER_KEYS); app.refresh(); }
    },
    "dossie-desce": (el) => {
      const alvo = el.getAttribute("data-alvo");
      if (alvo) { store.reordenarDossieSecao(alvo, el.getAttribute("data-key"), ORDER_KEYS); app.refresh(); }
    },
    "dossie-revelar": (el) => { const k = el.getAttribute("data-key"); dossieRevelar.add(k); dossieEscondido.delete(k); app.refresh(); },
    // Tirar do dossiê = a seção sai da tela e volta para a faixa "Adicionar ao dossiê".
    "remover-do-dossie": (el) => { const k = el.getAttribute("data-key"); dossieEscondido.add(k); dossieRevelar.delete(k); app.refresh(); },
    "add-link-top": () => abrirAnexarLink(app, topicoId),
    "del-link-top": async (el) => {
      if (await confirmar("Remover este link?")) store.removerLinkTopico(topicoId, parseInt(el.getAttribute("data-idx"), 10));
    },
    "abrir-sessao": (el) => app.navigate("diagnostico", { focoSessaoId: el.getAttribute("data-id") }),
    "abrir-doc": (el) => app.navigate("documentos", { focoDocId: el.getAttribute("data-id") }),
    "ir-aulas": () => app.navigate("edital"),
    "abrir-anotacao": async (el) => { const { abrirLeitor } = await import("../leitor.js"); abrirLeitor(app, el.getAttribute("data-doc"), Number(el.getAttribute("data-pag")) || 1); },
    "ir-revisao": (el) => app.navigate(el.getAttribute("data-rota") || "revisoes"),
    "abrir-questao": (el) => {
      const id = el.getAttribute("data-id");
      const q = st.questoes.find((x) => x.id === id);
      app.navigate(q && q.formato === "ce" ? "pratica-ce" : "pratica", { focoQuestaoId: id });
    },
    "abrir-erro": (el) => app.navigate("erros", { focoErroId: el.getAttribute("data-id") }),
    "abrir-flashcard": (el) => app.navigate("flashcards", { focoFlashcardId: el.getAttribute("data-id") }),
    "abrir-resumo": (el) => app.navigate("resumos", { focoResumoId: el.getAttribute("data-id") }),
    "abrir-marcacao": (el) => {
      const tipo = el.getAttribute("data-tipo");
      const id = el.getAttribute("data-id");
      const fonte = el.getAttribute("data-fonte");
      if (tipo === "documento") app.navigate("documentos", { focoDocId: id }); // material não grifa mais
      else if (tipo === "resumo") app.navigate("resumos", { focoResumoId: id, marcarId: id });
      else app.navigate(fonte === "Jurisprudência" ? "jurisprudencia" : "leiseca", { focoIndicacaoId: id, marcarId: id });
    },
    "ir-revtopico": () => app.navigate("revtopico"),
    "abrir-ind-lei": (el) => app.navigate("leiseca", { focoIndicacaoId: el.getAttribute("data-id") }),
    "abrir-ind-juris": (el) => app.navigate("jurisprudencia", { focoIndicacaoId: el.getAttribute("data-id") }),
    "abrir-tarefa": (el) => app.navigate("planejamento", { focoMissaoId: el.getAttribute("data-id") }),
    "add-ind-lei": () => addIndicacaoDossie(root, store, topicoId, "lei"),
    "add-ind-juris": () => addIndicacaoDossie(root, store, topicoId, "juris"),
    "del-ind": (el) => { const d = store.removerIndicacao(el.getAttribute("data-id")); app.refresh(); if (d.n) toastRetirados(app, store, d, "Removido do tópico e do acervo."); },
    // Impressão POR SEÇÃO (cada uma imprime só o seu conteúdo).
    "print-material": () => imprimir(`Material · ${t.nome}`, printSecLista(dos.documentos, (d) => esc(d.titulo))),
    "print-resumos": () => imprimir(`Resumos · ${t.nome}`, dos.resumos.map((r) => `<h2>${esc(r.titulo)}</h2><div>${sanitize(r.conteudoHTML || "")}</div>`).join("")),
    "print-marcacoes": () => imprimir(`Marcações · ${t.nome}`, marcacoesDossieHTML(marc, true)),
    "print-erros": () => imprimir(`Caderno de Erros: ${t.nome}`, printSecLista(meusErros, (e) => {
      const txt = e.manual ? e.descricao : e.questao ? e.questao.enunciado : "";
      return `${esc(txt)}${e.motivoErro ? ` <i>(${esc(e.motivoErro)})</i>` : ""}`;
    })),
    "print-lei": () => imprimir(`Lei Seca (decorar): ${t.nome}`, printSecLista(memLei, (i) => esc(i.referencia))),
    "print-juris": () => imprimir(`Jurisprudência (decorar): ${t.nome}`, printSecLista(memJuris, (i) => esc(i.referencia))),
    "print-tarefas": () => imprimir(`Tarefas pendentes: ${t.nome}`, printSecLista(dos.missoes.filter((m) => !m.concluida), (m) => esc(m.titulo))),
    "print-sessoes": () => imprimir(`Sessões · ${t.nome}`, printSecSessoes(st, dos.sessoes)),
    "print-questoes": async () => {
      const v = await escolher("Imprimir questões:", [
        { label: "Sem o gabarito", value: "sem", cls: "btn-primary" },
        { label: "Com o gabarito", value: "com" },
      ]);
      if (v) imprimir(`Questões · ${t.nome}`, printSecQuestoes(dos.questoes, v === "com"));
    },
    "print-flashcards": async () => {
      const v = await escolher("Imprimir flashcards:", [
        { label: "Só a frente", value: "sem", cls: "btn-primary" },
        { label: "Frente e verso", value: "com" },
      ]);
      if (v) imprimir(`Flashcards · ${t.nome}`, printSecFlashcards(dos.flashcards, v === "com"));
    },
    "sess-fase": async () => {
      const v = await escolher("Mostrar as sessões de qual fase?", [{ value: "todas", label: "Todas", cls: !sessFiltroFase ? "btn-soft" : "btn-ghost" }, ...ORDEM_FASES.map((f) => ({ value: f, label: FASES[f].nome, cls: sessFiltroFase === f ? "btn-soft" : "btn-ghost" }))]);
      if (!v) return;
      sessFiltroFase = v === "todas" ? "" : v;
      app.refresh();
    },
    "sort-sess": (el) => {
      const col = el.getAttribute("data-col");
      if (sessSort.col === col) sessSort.dir = sessSort.dir === "asc" ? "desc" : "asc";
      else sessSort = { col, dir: col === "data" ? "desc" : "asc" };
      app.refresh();
    },
    "edit-sess": (el) => {
      sessEditId = el.getAttribute("data-id");
      app.refresh();
    },
    "cancelar-sess": () => {
      sessEditId = null;
      app.refresh();
    },
    "salvar-sess": (el) => {
      const id = el.getAttribute("data-id");
      const min = parseInt(root.querySelector(`.se-min[data-id="${id}"]`).value, 10) || 0;
      const certas = parseInt(root.querySelector(`.se-ac[data-id="${id}"]`).value, 10) || 0;
      const total = parseInt(root.querySelector(`.se-tot[data-id="${id}"]`).value, 10) || 0;
      store.editarSessao(id, {
        data: root.querySelector(`.se-data[data-id="${id}"]`).value,
        fase: root.querySelector(`.se-fase[data-id="${id}"]`).value,
        tempoSeg: min * 60,
        qAcertos: Math.min(certas, total),
        qErros: Math.max(0, total - certas),
        comentario: root.querySelector(`.se-obs[data-id="${id}"]`).value,
        missaoId: root.querySelector(`.se-missao[data-id="${id}"]`).value || null,
      });
      sessEditId = null;
      toast("Sessão atualizada.");
    },
    "del-sess": async (el) => {
      if (await confirmar("Apagar esta sessão? O tempo e as questões dela deixam de contar.")) {
        store.removerSessao(el.getAttribute("data-id"));
        toast("Sessão apagada.");
      }
    },
  });


  // Relevância: sincronizada com o Edital (mesmo store.setRelevancia).
  // (F73: a pílula é um menu; a ação «rel-set» fica no bindActions abaixo.)
  root.querySelectorAll('[data-action="toggle-ind"]').forEach((el) =>
    el.addEventListener("change", () => store.toggleIndicacaoLida(el.getAttribute("data-id")))
  );
  root.querySelectorAll('[data-action="toggle-miss"]').forEach((el) =>
    el.addEventListener("click", () => store.toggleMissao(el.getAttribute("data-id")))
  );
  // Arrastar-para-reordenar as seções do dossiê.
  ligarArrastar(root.querySelector(".dossie-secoes"), ".dossie-secao[data-drag-id]", (dragKey, alvoKey) => {
    store.reordenarDossieSecao(dragKey, alvoKey, ORDER_KEYS);
    app.refresh();
  });

  // Blocos altos do dossiê: recolhe à altura padrão com "ver mais/menos" na tela.
  // (A impressão usa printDossieSelecionado e ignora isso: conteúdo sempre integral.)
  ativarRecolhiveis(root);
}

// M7 (Frente 73): o chat abre com a etiqueta «Conversando sobre: o tópico X». Enquanto ela estiver
// ativa, o resumo do tópico (contas locais, sem IA) vai junto com cada mensagem; o × a tira.
const LIMITE_RESUMO_TOPICO = 900;
function resumoTopicoParaChat(store, topicoId) {
  const st = store.get();
  const dos = store.dossie(topicoId);
  if (!dos) return "";
  const t = dos.topico;
  const disc = st.disciplinas.find((d) => d.id === t.disciplinaId);
  const ap = store.aproveitamentoTopico(topicoId);
  const sess = st.sessoes.filter((x) => x.topicoId === topicoId);
  const ult = sess.reduce((m, x) => (x.data > m ? x.data : m), "");
  const erros = store.cadernoErros().filter((e) => (e.manual ? e.topicoId : e.questao && e.questao.topicoId) === topicoId).length;
  const rev = store.revisaoTopicoDe(topicoId);
  const partes = [
    `Tópico: ${t.nome}${disc ? ` (disciplina ${disc.nome})` : ""}.`,
    `Relevância: ${relLabel(t) || "sem classificação"}. ${t.concluido ? "Marcado como concluído." : "Ainda não concluído."}`,
    ap.feitas ? `Aproveitamento: ${ap.acertos} de ${ap.feitas} questões (${ap.pct}%).` : "Nenhuma questão respondida.",
    sess.length ? `Estudado ${fmtTempo(dos.tempoSeg)} em ${sess.length} ${sess.length === 1 ? "sessão" : "sessões"}, a última em ${fmtData(ult)}.` : "Nenhuma sessão de estudo registrada.",
    `Acervo: ${dos.documentos.length} materiais, ${dos.resumos.length} páginas do caderno, ${dos.questoes.length} questões, ${erros} no caderno de erros, ${dos.flashcards.length} flashcards.`,
    (dos.aulas || []).length ? `Aulas do cursinho: ${dos.aulas.map((a) => a.nome).slice(0, 4).join("; ")}.` : "",
    rev ? `Revisão do tópico: próxima em ${fmtData(rev.proxima)}.` : "",
  ].filter(Boolean);
  return partes.join(" ").slice(0, LIMITE_RESUMO_TOPICO);
}
function perguntarSobreTopico(app, topicoId) {
  const { store } = app;
  const t = store.get().topicos.find((x) => x.id === topicoId);
  if (!t) return;
  if (!app.conversarSobre) { if (app.perguntarNoChat) app.perguntarNoChat(); return; }
  const destino = store.get().config.iaProvider === "gemini" ? "ao Google" : "à IA";
  const chip = (q, rot, ico) => `<button class="chat-chip" data-q="${esc(q)}">${icone(ico)}<span>${esc(rot)}</span></button>`;
  app.conversarSobre({
    id: "dossie-topico",
    rotulo: `o tópico ${t.nome}`,
    envia: "o resumo do tópico",
    resumo: () => resumoTopicoParaChat(store, topicoId),
    limite: LIMITE_RESUMO_TOPICO,
    saudacao: () => `<div class="chat-boas chat-ctx">
      <p class="chat-ctx-t">Sobre ${esc(t.nome)}</p>
      <p class="chat-ctx-p">Vejo o dossiê deste tópico: o seu aproveitamento, o tempo estudado e o que você já reuniu. Pergunte o que quiser sobre ele.</p>
      <p class="chat-ctx-s">Perguntas comuns</p>
      <div class="chat-sugestoes">
        ${chip(`Por onde começo a estudar ${t.nome}?`, "Por onde começo?", "list-ordered")}
        ${chip(`O que mais cai em prova sobre ${t.nome}?`, "O que mais cai?", "target")}
        ${chip(`Monte uma revisão rápida de ${t.nome} com o que eu já tenho.`, "Revisão rápida", "repeat-2")}
      </div>
      <p class="chat-ctx-n">Enquanto a etiqueta estiver ativa, vão ${destino} com cada mensagem: a sua pergunta, as últimas mensagens, o panorama do seu estudo e este resumo do tópico (cerca de ${LIMITE_RESUMO_TOPICO} caracteres). Tire a etiqueta no × para parar de enviar o resumo.</p>
    </div>`,
  });
}

// Recolhe os corpos de seção muito altos a uma altura padrão, com botão "ver mais/menos".
// Medição após render (scrollHeight); estado é só visual (não persiste entre re-renders).
function ativarRecolhiveis(root) {
  const LIMITE = 300; // altura padrão (px) exibida quando recolhido
  root.querySelectorAll(".dossie-secao-corpo").forEach((corpo) => {
    if (corpo.scrollHeight <= LIMITE + 48) return; // já cabe: não recolhe
    corpo.classList.add("corpo-recolhivel");
    const btn = document.createElement("button");
    btn.className = "lnk dossie-vermais";
    btn.innerHTML = `ver mais ${icone("chevron-down")}`;
    btn.addEventListener("click", () => {
      const exp = corpo.classList.toggle("corpo-expandido");
      btn.innerHTML = exp ? `ver menos ${icone("chevron-up")}` : `ver mais ${icone("chevron-down")}`;
    });
    corpo.insertAdjacentElement("afterend", btn);
  });
}

// Corpo da seção DECORAR (lei OU jurisprudência): trechos marcados para decorar.
function corpoIndicacoes(itens, tipo) {
  const acao = tipo === "juris" ? "abrir-ind-juris" : "abrir-ind-lei";
  const addAcao = tipo === "juris" ? "add-ind-juris" : "add-ind-lei";
  const telaNome = tipo === "juris" ? "Jurisprudência" : "Lei Seca";
  const ph = tipo === "juris" ? "Ex.: Súmula 473 STF" : "Ex.: art. 37, caput, CF";
  const rotuloAdd = tipo === "juris" ? "Decorar este julgado" : "Decorar este artigo";
  return `
    <div class="form-inline-mini">
      <input id="ind-${tipo}-ref" type="text" placeholder="${ph}" />
      <button class="btn btn-ghost btn-sm" data-action="${addAcao}">${rotuloAdd}</button>
    </div>
    ${
      itens.length
        ? itens
            .map((i) => {
              const venc = i.revisao && i.revisao.proxima;
              const status = `<span class="mini-tag">${icone("brain")}</span>${i.pq ? `<span class="mini-tag pq-tag">${icone("star")} PQ</span>` : ""}${venc ? `<span class="muted mini-data">${icone("bell")} ${fmtData(i.revisao.proxima)}</span>` : ""}`;
              return `
            <div class="mini-item ind-item">
              <label>${status} <button class="lnk mini-link-inline" data-action="${acao}" data-id="${i.id}" data-tip-pos="cima-esq" data-tip="Abrir em ${telaNome} (decorar) para revisar/agendar">${esc(i.referencia)}</button></label>
              <button class="lnk lnk-danger" data-action="del-ind" data-id="${i.id}" data-tip-pos="cima-dir" data-tip="Remover dos itens a decorar.">${icone("x")}</button>
            </div>`;
            })
            .join("")
        : vazioMini(`Nada para decorar ainda. Marque em ${telaNome}.`)
    }`;
}

// Envolve um card como uma SEÇÃO: cabeçalho (título + controles) e o corpo. Quando RETRAÍDA,
// só o cabeçalho fica (o título e as funções permanecem no lugar); o chevron retrai/expande.
// Reordenar é SÓ pelo drag (grip); o menu tem Imprimir + Tirar do dossiê.
function secaoWrap(card, key, retraida, prevKey, nextKey) {
  const printItem = card.print ? `<button class="menu-item" data-action="${card.print}"><span class="menu-ico">${icone("printer")}</span> Imprimir seção</button><div class="menu-sep"></div>` : "";
  // A12 (Frente 73): subir e descer ficam no ··· da seção (servem no toque e no teclado); a seta só
  // recolhe. No computador, o arrastar pelo grip continua.
  const reord = (prevKey ? `<button class="menu-item" data-action="dossie-sobe" data-key="${key}" data-alvo="${prevKey}"><span class="menu-ico">${icone("arrow-up")}</span> Subir</button>` : "")
    + (nextKey ? `<button class="menu-item" data-action="dossie-desce" data-key="${key}" data-alvo="${nextKey}"><span class="menu-ico">${icone("arrow-down")}</span> Descer</button>` : "");
  return `<section class="dossie-secao ${retraida ? "dossie-retraida" : ""}" data-sec="${key}" data-drag-id="${key}">
    <div class="dossie-secao-head">
      <span class="drag-grip" data-tip="Arraste para reordenar" aria-hidden="true">${icone("grip-vertical")}</span>
      <button class="dossie-sec-chev" data-action="dossie-retrair" data-key="${key}" aria-label="${retraida ? "Expandir seção" : "Retrair seção"}">${icone("chevron-down")}</button>
      <h4>${card.titulo}</h4>
      <span class="spacer"></span>
      <details class="doc-mais dossie-sec-mais">
        <summary class="ed-top-mais-sum" data-tip-pos="cima-dir" data-tip="Mais ações desta seção." aria-label="Mais ações da seção ${esc(card.titulo)}">${icone("ellipsis")}</summary>
        <div class="doc-mais-pop" role="menu">
          ${printItem}
          ${reord ? reord + '<div class="menu-sep"></div>' : ""}
          <button class="menu-item" data-action="remover-do-dossie" data-key="${key}"><span class="menu-ico">${icone("minus")}</span> Tirar do dossiê</button>
        </div>
      </details>
    </div>
    ${retraida ? "" : `<div class="dossie-secao-corpo">${card.corpo}</div>`}
  </section>`;
}

function addIndicacaoDossie(root, store, topicoId, tipo) {
  const input = root.querySelector(`#ind-${tipo}-ref`);
  const ref = input ? input.value.trim() : "";
  if (!ref) return toast("Informe a referência (artigo/súmula).", "erro");
  store.addIndicacao({ topicoId, tipo, modo: "memoria", referencia: ref });
  toast("Marcado para decorar.");
}

// ---- Construtores de impressão POR SEÇÃO ----
function printSecLista(arr, fn) {
  return arr.length ? `<ul>${arr.map((x) => `<li>${fn(x)}</li>`).join("")}</ul>` : `<p class="print-meta">Nenhum registro.</p>`;
}
function letraAlt(i) {
  return String.fromCharCode(65 + i); // A, B, C...
}
function printSecQuestoes(questoes, comGabarito) {
  if (!questoes.length) return "<p>Nada para imprimir.</p>";
  return questoes
    .map((q, n) => {
      let corpo;
      if (q.formato === "ce") {
        corpo = `<div>( ) Certo ( ) Errado${comGabarito ? ` <b>(gabarito: ${q.gabarito === 0 ? "Certo" : "Errado"})</b>` : ""}</div>${comGabarito && q.justificativa ? `<div class="print-meta">${esc(q.justificativa)}</div>` : ""}`;
      } else {
        corpo = `<div>${(q.alternativas || [])
          .map((a, i) => `${letraAlt(i)}) ${esc(a)}${comGabarito && i === q.gabarito ? " <b>(gabarito)</b>" : ""}`)
          .join("<br>")}</div>`;
      }
      return `<div class="print-q"><p><b>${n + 1}.</b> ${esc(q.enunciado)}</p>${corpo}</div>`;
    })
    .join("");
}
function printSecFlashcards(flashcards, comVerso) {
  if (!flashcards.length) return "<p>Nada para imprimir.</p>";
  return `<ul>${flashcards
    .map((f) => `<li><b>${esc(f.frente)}</b>${comVerso ? `<br>${esc(f.verso)}` : ""}</li>`)
    .join("")}</ul>`;
}
function printSecSessoes(st, sessoes) {
  if (!sessoes.length) return "<p>Nenhuma sessão.</p>";
  const ordenadas = [...sessoes].sort((a, b) => (a.data < b.data ? 1 : -1));
  return `<table class="tabela"><thead><tr><th>Data</th><th>Fase</th><th>Tempo</th><th>Páginas</th><th>Questões</th><th>Observação</th></tr></thead><tbody>${ordenadas
    .map((s) => {
      const fi = FASES[s.fase];
      const tq = (s.qAcertos || 0) + (s.qErros || 0);
      const q = tq ? `${s.qAcertos}/${tq}` : "Sem dado";
      const pag = s.paginaInicial && s.paginaFinal ? `${s.paginaInicial} a ${s.paginaFinal}` : s.paginas || "Sem dado";
      return `<tr><td>${fmtData(s.data)}</td><td>${fi ? esc(fi.nome) : esc(s.fase)}</td><td>${fmtTempo(s.tempoSeg)}</td><td>${pag}</td><td>${q}</td><td>${esc(s.comentario || "")}</td></tr>`;
    })
    .join("")}</tbody></table>`;
}

// Seções disponíveis para a impressão do dossiê (ordem da tela). Cada uma é INTEGRAL.
function secoesDossieImprimir(st, dos, meusErros, marc) {
  const lista = (arr, fn) => (arr.length ? `<ul>${arr.map(fn).join("")}</ul>` : `<p class="print-meta">Nenhum registro.</p>`);
  const memLei = dos.indicacoes.filter((i) => i.tipo === "lei" && i.modo === "memoria");
  const memJuris = dos.indicacoes.filter((i) => i.tipo === "juris" && i.modo === "memoria");
  const pq = dos.indicacoes.filter((i) => i.pq).sort((a, b) => (b.pqIncidencia || 0) - (a.pqIncidencia || 0));
  const pendentes = dos.missoes.filter((m) => !m.concluida);
  // `vazia` marca as seções sem conteúdo neste tópico → a impressão as omite do seletor
  // (antes oferecia todas marcadas, imprimindo cabeçalhos com "—").
  return [
    { key: "material", titulo: "Material", vazia: !dos.documentos.length, html: lista(dos.documentos, (d) => `<li>${esc(d.titulo)}</li>`) },
    { key: "resumos", titulo: "Páginas do Caderno", vazia: !dos.resumos.length, html: lista(dos.resumos, (r) => `<li>${esc(r.titulo)}</li>`) },
    { key: "marcacoes", titulo: "Marcações", vazia: !marc.total, html: marcacoesDossieHTML(marc, true) },
    { key: "pq", titulo: "Pontos prováveis (PQ)", vazia: !pq.length, html: lista(pq, (i) => `<li>${esc(i.referencia)}${i.pqIncidencia ? ` (${i.pqIncidencia})` : ""}</li>`) },
    { key: "lei", titulo: "Lei Seca (decorar)", vazia: !memLei.length, html: lista(memLei, (i) => `<li>${esc(i.referencia)}</li>`) },
    { key: "juris", titulo: "Jurisprudência (decorar)", vazia: !memJuris.length, html: lista(memJuris, (i) => `<li>${esc(i.referencia)}</li>`) },
    { key: "questoes", titulo: "Questões", vazia: !dos.questoes.length, html: lista(dos.questoes, (q) => `<li>${esc(q.enunciado)}</li>`) },
    {
      key: "erros",
      titulo: "Caderno de Erros",
      vazia: !meusErros.length,
      html: lista(meusErros, (e) => {
        const txt = e.manual ? e.descricao : e.questao ? e.questao.enunciado : "";
        return `<li>${esc((txt || "").slice(0, 90))}${e.motivoErro ? ` (${esc(e.motivoErro)})` : ""}</li>`;
      }),
    },
    { key: "flashcards", titulo: "Flashcards", vazia: !dos.flashcards.length, html: lista(dos.flashcards, (f) => `<li><b>${esc(f.frente)}</b><br>${esc(f.verso)}</li>`) },
    { key: "tarefas", titulo: "Tarefas pendentes", vazia: !pendentes.length, html: lista(pendentes, (m) => `<li>${esc(m.titulo)}</li>`) },
    { key: "sessoes", titulo: "Sessões", vazia: !dos.sessoes.length, html: printSecSessoes(st, dos.sessoes) },
  ];
}
// Monta o HTML de impressão só com as seções selecionadas (sempre integrais), com o cabeçalho.
function printDossieSelecionado(st, dos, secoes, sel, aproveitamento = null) {
  const t = dos.topico;
  const disc = st.disciplinas.find((d) => d.id === t.disciplinaId);
  const meta = `<p class="print-meta">${disc ? esc(disc.nome) : ""} · ${dos.documentos.length} materiais · ${dos.questoes.length} questões · ${aproveitamento === null ? "sem dado de" : aproveitamento + "%"} aproveitamento · ${dos.flashcards.length} flashcards · ${fmtTempo(dos.tempoSeg)}</p>`;
  const corpo = secoes
    .filter((s) => sel.includes(s.key))
    .map((s) => `<h2>${esc(s.titulo)}</h2>${s.html}`)
    .join("");
  return meta + corpo;
}
// Modal de seleção das seções a imprimir. Resolve com a lista de keys, ou null se cancelar.
function escolherSecoesImpressao(secoes) {
  return new Promise((resolve) => {
    const ov = document.createElement("div");
    ov.className = "modal-overlay";
    ov.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <p class="modal-msg">Quais seções incluir na impressão?</p>
        <div class="print-sel-lista">
          ${secoes.map((s) => `<label class="print-sel-item"><input type="checkbox" value="${s.key}" checked /> ${esc(s.titulo)}</label>`).join("")}
        </div>
        <div class="print-sel-marcar">
          <button class="lnk" data-s="todas">marcar todas</button> ·
          <button class="lnk" data-s="nenhuma">desmarcar todas</button>
        </div>
        <div class="modal-acoes">
          <button class="btn btn-ghost" data-c="cancel">Cancelar</button>
          <button class="btn btn-primary" data-c="ok">Imprimir selecionadas</button>
        </div>
      </div>`;
    document.body.appendChild(ov);
    const chks = () => [...ov.querySelectorAll('input[type="checkbox"]')];
    ov.addEventListener("click", (e) => {
      const s = e.target.closest("[data-s]");
      if (s) {
        chks().forEach((c) => (c.checked = s.getAttribute("data-s") === "todas"));
        return;
      }
      const b = e.target.closest("[data-c]");
      if (!b && e.target !== ov) return;
      const ok = b && b.getAttribute("data-c") === "ok";
      const sel = ok ? chks().filter((c) => c.checked).map((c) => c.value) : null;
      ov.remove();
      resolve(sel);
    });
  });
}

// ---- Sessões do tópico (espelha o Acompanhamento; sem coluna de tópico/disciplina) ----
function ordenarSessoesDossie(lista) {
  const dir = sessSort.dir === "asc" ? 1 : -1;
  const chaves = {
    data: (s) => s.data,
    fase: (s) => ORDEM_FASES.indexOf(s.fase),
    tempo: (s) => s.tempoSeg || 0,
    questoes: (s) => {
      const tq = (s.qAcertos || 0) + (s.qErros || 0);
      return tq ? (s.qAcertos || 0) / tq : -1;
    },
  };
  const key = chaves[sessSort.col] || chaves.data;
  return [...lista].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    const cmp = typeof ka === "string" ? ka.localeCompare(kb, "pt-BR") : ka - kb;
    return cmp * dir;
  });
}
function thSess(col, label, extra = "") {
  const ativo = sessSort.col === col;
  const cls = `sortavel${extra}${ativo ? " ativo " + sessSort.dir : ""}`;
  return `<th class="${cls}" data-action="sort-sess" data-col="${col}" data-tip="Ordenar por ${label.toLowerCase()}">
    <span class="th-in"><span>${label}</span><span class="sort-ar"><b class="up">${icone("chevron-up")}</b><b class="down">${icone("chevron-down")}</b></span></span>
  </th>`;
}
function sessoesSecaoHTML(st, dos, retraida) {
  let sessoes = dos.sessoes;
  if (sessFiltroFase) sessoes = sessoes.filter((s) => s.fase === sessFiltroFase);
  sessoes = ordenarSessoesDossie(sessoes);
  const total = dos.sessoes.length;
  const corpo = !total
    ? vazioMini("Nenhum registro nesta seção. Registre no Hoje.")
    // .tab-scroll: no celular a tabela de 5 colunas rola na horizontal em vez de comprimir
    // as colunas até ficarem ilegíveis (mesmo tratamento do Acompanhamento).
    : `
      <div class="tab-scroll">
      <table class="tabela tabela-sessoes">
        <thead><tr>
          ${thSess("data", "Data")}
          ${thSess("fase", "Fase")}
          ${thSess("tempo", "Tempo", " num")}
          ${thSess("questoes", "Questões", " num")}
          <th class="th-acoes"></th>
        </tr></thead>
        <tbody>${sessoes.map((s) => linhaSessaoDossie(st, s)).join("")}</tbody>
      </table>
      </div>`;
  const contagem = total ? ` <span class="muted small">(${sessoes.length}${sessFiltroFase ? ` de ${total}` : ""})</span>` : "";
  // N19 (Frente 73): o campo de escolha do app no lugar do <select> nativo.
  const faseSel = total
    ? campoEscolhaHTML({ acao: "sess-fase", texto: `Fase: ${sessFiltroFase && FASES[sessFiltroFase] ? FASES[sessFiltroFase].nome : "Todas"}`, dados: {} }).replace('class="campo-escolha', 'class="campo-escolha sess-fase-campo')
    : "";
  const printBtn = `<button class="lnk dossie-print" data-action="print-sessoes" data-tip-pos="cima-dir" data-tip="Imprimir esta seção">${iconImprimir}</button>`;
  return `<section class="dossie-secao dossie-sessoes ${retraida ? "dossie-retraida" : ""}" data-sec="sessoes">
    <div class="dossie-secao-head">
      <button class="dossie-sec-chev" data-action="dossie-retrair" data-key="sessoes" aria-label="${retraida ? "Expandir seção" : "Retrair seção"}">${icone("chevron-down")}</button>
      <h4>Histórico de sessões${contagem}</h4>
      <span class="spacer"></span>
      ${retraida ? "" : faseSel}
      <details class="doc-mais dossie-sec-mais">
        <summary class="ed-top-mais-sum" data-tip-pos="cima-dir" data-tip="Mais ações desta seção.">${icone("ellipsis")}</summary>
        <div class="doc-mais-pop" role="menu">
          <button class="menu-item" data-action="print-sessoes"><span class="menu-ico">${icone("printer")}</span> Imprimir seção</button>
          <div class="menu-sep"></div>
          <button class="menu-item" data-action="remover-do-dossie" data-key="sessoes"><span class="menu-ico">${icone("minus")}</span> Tirar do dossiê</button>
        </div>
      </details>
    </div>
    ${retraida ? "" : `<div class="dossie-secao-corpo">${corpo}</div>`}</section>`;
}
// Opções de tarefa para vincular a uma sessão: pendentes + a já vinculada (mesmo concluída).
function opcoesMissaoSessao(st, sel) {
  const lista = st.missoes.filter((m) => !m.concluida || m.id === sel);
  return (
    `<option value="">Nenhuma</option>` +
    lista
      .map((m) => {
        const t = m.topicoId ? st.topicos.find((x) => x.id === m.topicoId) : null;
        const disc = t ? st.disciplinas.find((d) => d.id === t.disciplinaId) : null;
        const rot = (disc ? disc.nome + " · " : "") + m.titulo + (m.concluida ? " (concluída)" : "");
        return `<option value="${m.id}" ${m.id === sel ? "selected" : ""}>${esc(rot)}</option>`;
      })
      .join("")
  );
}
function linhaSessaoDossie(st, s) {
  const traco = `<span class="cel-vazia" aria-label="sem questões">—</span>`; // N2: célula vazia (era « a »)
  const tq = (s.qAcertos || 0) + (s.qErros || 0);
  const q = tq ? `${s.qAcertos}/${tq} (${Math.round((s.qAcertos / tq) * 100)}%)` : traco;
  const fi = FASES[s.fase];
  const cor = fi ? fi.cor : "var(--muted)";
  // Tabela enxuta (Data · Fase · Tempo · Questões): páginas e observação ficam na edição.
  const obsInd = s.comentario ? ` <span class="sess-obs" data-tip="${esc(s.comentario)}">${icone("message-square")}</span>` : "";
  const linha = `<tr class="sess-row" style="--cor:${cor}">
    <td><button class="lnk" data-action="abrir-sessao" data-id="${s.id}" data-tip="Abrir no Acompanhamento">${fmtData(s.data)}</button>${obsInd}</td>
    <td>${fi ? esc(fi.nome) : esc(s.fase)}</td>
    <td class="num">${fmtTempo(s.tempoSeg)}</td>
    <td class="num">${q}</td>
    <td class="sess-acoes">
      <button class="mover-btn" data-action="edit-sess" data-id="${s.id}" data-tip-pos="cima-dir" data-tip="Editar sessão">${icone("square-pen")}</button>
      <button class="mover-btn mover-del" data-action="del-sess" data-id="${s.id}" data-tip-pos="cima-dir" data-tip="Remover sessão">${icone("x")}</button>
    </td>
  </tr>`;
  if (sessEditId !== s.id) return linha;
  const faseOpts = ORDEM_FASES.map((f) => `<option value="${f}" ${f === s.fase ? "selected" : ""}>${FASES[f].nome}</option>`).join("");
  const paginas = s.paginaInicial && s.paginaFinal ? `${s.paginaInicial} a ${s.paginaFinal}${s.paginas ? ` (${s.paginas})` : ""}` : s.paginas ? `${s.paginas}` : "";
  const form = `<tr class="sess-edit-row"><td colspan="5">
    <div class="sess-edit">
      <label class="inline">Data <input type="date" class="se-data" data-id="${s.id}" value="${diaLocal(s.data)}" /></label>
      <label class="inline">Fase <select class="se-fase" data-id="${s.id}">${faseOpts}</select></label>
      <label class="inline">Minutos <input type="number" min="0" max="1440" class="se-min" data-id="${s.id}" value="${Math.round((s.tempoSeg || 0) / 60)}" /></label>
      <label class="inline">Certas <input type="number" min="0" max="9999" class="se-ac" data-id="${s.id}" value="${s.qAcertos || 0}" /></label>
      <label class="inline">Total <input type="number" min="0" max="9999" class="se-tot" data-id="${s.id}" value="${tq}" /></label>
      ${paginas ? `<span class="inline muted small">Páginas ${esc(paginas)}</span>` : ""}
      <label class="inline">Observação <input type="text" class="se-obs" data-id="${s.id}" value="${esc(s.comentario || "")}" /></label>
      <label class="inline">Tarefa <select class="se-missao" data-id="${s.id}">${opcoesMissaoSessao(st, s.missaoId)}</select></label>
      <button class="btn btn-ghost btn-sm" data-action="cancelar-sess" data-id="${s.id}">Cancelar</button>
      <button class="btn btn-primary btn-sm" data-action="salvar-sess" data-id="${s.id}">Salvar</button>
    </div>
  </td></tr>`;
  return linha + form;
}

function secao(titulo, conteudo, sec = "", printAcao = "") {
  return `<section class="dossie-secao"${sec ? ` data-sec="${sec}"` : ""}>
    <div class="dossie-secao-head"><h4>${titulo}</h4>${printAcao ? `<button class="lnk dossie-print" data-action="${printAcao}" data-tip-pos="cima-dir" data-tip="Imprimir esta seção">${iconImprimir}</button>` : ""}</div>
    <div class="dossie-secao-corpo">${conteudo}</div></section>`;
}

// Conteúdo da seção "Marcações" do dossiê: grifos agrupados por cor + comentários,
// cada item com a fonte (Lei Seca / Jurisprudência / Resumo / Material). `print`=versão simples.
const MK_ROTULOS = {
  // D-74c: os mesmos nomes de marcacao.js (o dossiê tinha ficado com os antigos).
  amarelo: { nome: "Importante" },
  azul: { nome: "prazos e valores" },
  vermelho: { nome: "Cai em prova" },
  verde: { nome: "Entendi / revisar" },
  roxo: { nome: "livre" },
  laranja: { nome: "restrições" },
};
function marcacoesDossieHTML(marc, print = false) {
  if (!marc.total) {
    return print ? "<p>Nenhuma marcação neste tópico.</p>" : vazioMini("Nenhuma marcação ainda. Grife em Lei Seca, Jurisprudência, Resumos ou Material.");
  }
  const ordem = ["amarelo", "azul", "vermelho", "verde", "roxo", "laranja"];
  // Botão clicável → abre a fonte (Lei Seca/Juris/Resumo/Material) com a marcação aberta.
  const abre = (i) => `data-action="abrir-marcacao" data-tipo="${i.alvoTipo}" data-id="${i.alvoId}" data-fonte="${esc(i.fonte.tipo)}" data-tip-pos="cima-esq" data-tip="Abrir em ${esc(i.fonte.tipo)}: ${esc(i.fonte.titulo)}"`;
  let html = "";
  for (const cor of ordem) {
    const itens = marc.porCor[cor];
    if (!itens || !itens.length) continue;
    const r = MK_ROTULOS[cor];
    html += print
      ? `<h3><i class="mk-dot mk-${cor}"></i> ${r.nome}</h3><ul>${itens.map((i) => `<li>${esc(i.texto)} <i>(${esc(i.fonte.tipo)}: ${esc(i.fonte.titulo)})</i></li>`).join("")}</ul>`
      : `<div class="mk-dossie-grupo">
          <div class="mk-dossie-cor"><i class="mk-dot mk-${cor}"></i>${r.nome} <span class="muted small">(${itens.length})</span></div>
          ${itens.map((i) => `<button class="mk-dossie-item mk-dossie-link mk-${cor}-borda" ${abre(i)}><span class="mk-dossie-txt">${esc(i.texto)}</span><span class="mk-dossie-fonte muted small">${esc(i.fonte.tipo)} · ${esc(i.fonte.titulo)} ›</span></button>`).join("")}
        </div>`;
  }
  if (marc.comentarios.length) {
    html += print
      ? `<h3>${icone("message-square")} comentários</h3>${marc.comentarios.map((c) => `<div><i>“${esc(c.texto)}”</i>${c.nota ? `<br>${esc(c.nota)}` : ""} <span>(${esc(c.fonte.tipo)}: ${esc(c.fonte.titulo)})</span></div>`).join("")}`
      : `<div class="mk-dossie-grupo">
          <div class="mk-dossie-cor">${icone("message-square")} comentários <span class="muted small">(${marc.comentarios.length})</span></div>
          ${marc.comentarios.map((c) => `<button class="mk-dossie-item mk-dossie-link mk-coment-borda" ${abre(c)}><div class="mk-dossie-trecho">“${esc(c.texto)}”</div>${c.nota ? `<div class="mk-dossie-nota">${esc(c.nota)}</div>` : ""}<span class="mk-dossie-fonte muted small">${esc(c.fonte.tipo)} · ${esc(c.fonte.titulo)} ›</span></button>`).join("")}
        </div>`;
  }
  return html;
}
function vazioMini(msg) {
  return `<div class="mini-vazio muted">${esc(msg)}</div>`;
}

// ===== Dossiê da DISCIPLINA (mini-dashboard, Item 2 do plano visual) =====
// Nível intermediário entre o Edital/Acompanhamento (geral) e a pasta viva do tópico:
// KPIs da disciplina, desempenho por tópico em semáforo (JUSTO: sem questões = neutro),
// histórico recente e a análise do Mentor sob demanda ("✨ Explicar meu desempenho").
import { revelarTexto } from "../ui.js";
import { iaDisponivel as _iaOn, responderChat as _responderChat } from "../ia-provider.js";
import { fmtTempoCurto as _fmtTC } from "../util.js";

let ddxOrd = "relevancia"; // relevancia | desempenho | tempo
let ddxKpiAnimou = false; // count-up dos KPIs da disciplina só na 1ª renderização (não re-anima ao reordenar)
// M6 (Frente 73, E11): a análise do Mentor no painel é feita sozinha na 1ª abertura do dia (com IA) e fica
// guardada neste aparelho até o dia seguinte, por perfil e por disciplina. Sem IA, nada aparece. Falha da
// IA não vira mensagem: tenta de novo sozinha, sem esqueleto, enquanto o painel está aberto; depois de três
// falhas, espera 10 minutos (um redesenho do painel não recomeça o ciclo).
const CHAVE_ANALISE = "mentor.analisePainel.v1";
const PAUSA_FALHAS_MS = 10 * 60 * 1000;
const analiseGerando = new Map(); // perfil:disciplina → { silencioso } do pedido em andamento
const analiseTentativas = new Map(); // perfil:disciplina → { n, ate }: falhas seguidas e, depois da 3ª, até quando esperar
function lerAnalise(perfil, discId) {
  try { const t = JSON.parse(localStorage.getItem(CHAVE_ANALISE) || "{}"); const a = t[perfil] && t[perfil][discId]; return a && a.dia === todayISO() ? a : null; } catch (_) { return null; }
}
function gravarAnalise(perfil, discId, texto) {
  try {
    const t = JSON.parse(localStorage.getItem(CHAVE_ANALISE) || "{}");
    // Só o dia de hoje fica guardado: as análises de outros dias saem.
    for (const p of Object.keys(t)) for (const d of Object.keys(t[p] || {})) if (t[p][d].dia !== todayISO()) delete t[p][d];
    (t[perfil] = t[perfil] || {})[discId] = { dia: todayISO(), texto };
    localStorage.setItem(CHAVE_ANALISE, JSON.stringify(t));
  } catch (_) {}
}

function ddxPerf(store, aprov, nTent) {
  if (aprov === null || nTent < APROV_MIN_COR) return { cls: "", banda: "ddx-neutro" }; // N1: a cor só com o mínimo, como em toda a tela
  const cor = store.corDesempenho(aprov);
  return { cls: cor ? `perf-${cor}` : "", banda: cor ? `ddx-${cor}` : "ddx-neutro" };
}
// Cabeçalho do frame de análise do Mentor: orb (voz da IA) + rótulo. Inline flex para
// alinhar o orb sem depender de CSS novo.
function ddxAnaliseHeadHTML() {
  return `<div class="ddx-analise-head u-flex u-mb-8"><span class="orb orb-sm" aria-hidden="true"></span><b class="txt-ia">Análise do Mentor</b></div>`;
}
function ddxAnaliseFrame(corpo, { carregando = false } = {}) {
  return `<div class="ai-frame ddx-analise"${carregando ? ' aria-busy="true"' : ""}>${ddxAnaliseHeadHTML()}${carregando ? corpo : `<p class="ddx-analise-txt">${corpo}</p><p class="muted small u-m-0 u-mt-8">Gerada hoje: confira sempre.</p>`}</div>`;
}

export function renderDossieDisciplina(root, app, discId, { onVoltar, onAbrirTopico } = {}) {
  const { store } = app;
  const st = store.get();
  const d = st.disciplinas.find((x) => x.id === discId);
  if (!d) {
    if (onVoltar) onVoltar();
    return;
  }
  const diag = store.diagnostico();
  const linha = diag.porDisciplina.find((l) => l.disciplina.id === discId) || {
    cobertura: 0, percentAcerto: null, tempoSeg: 0, totalTentativas: 0, acertos: 0, topicos: [],
  };
  const tops = st.topicos.filter((t) => t.disciplinaId === discId);

  const aprovIdx = store.aproveitamentoTopicos(); // N1: a mesma conta da Estrutura e do Dossiê
  const infoTop = tops.map((t) => {
    const ap = store.aproveitamentoTopico(t.id, aprovIdx);
    const nQ = st.questoes.filter((q) => q.topicoId === t.id).length;
    const det = (linha.topicos || []).find((x) => x.id === t.id) || {};
    return { t, ap, aprov: ap.pct, nTent: ap.feitas, nQ, tempoSeg: det.tempoSeg || 0, ultimo: det.ultimoEstudo || null };
  });
  const prio = ddxOrd === "prioridade" ? store.prioridadesMentor() : null; // M3 (E9)
  const ordenado = [...infoTop].sort((a, b) => {
    if (prio) return (prio.get(b.t.id)?.nota || 0) - (prio.get(a.t.id)?.nota || 0);
    if (ddxOrd === "desempenho") return (a.aprov === null ? 101 : a.aprov) - (b.aprov === null ? 101 : b.aprov); // piores primeiro
    if (ddxOrd === "tempo") return a.tempoSeg - b.tempoSeg; // menos estudados primeiro
    return compararRelevancia(a.t, b.t); // mais relevantes primeiro (a régua única da pílula)
  });

  const kpiPerf = ddxPerf(store, linha.percentAcerto, linha.totalTentativas);
  // M2 (Frente 73): as mesmas lacunas do filtro do Edital, contadas só nesta disciplina.
  const ixP = indiceTopicos(store);
  const lac = lacunasTopicos(st, ixP, (t) => ["alta", "altissima"].includes(relNamedValor(t)), tops);
  const chipsLacunas = ["altos", "semQuestoes", "semAula"].filter((k) => lac[k] && lac[k].size)
    .map((k) => `<span class="chip chip-lacuna" style="cursor:default" data-tip="Lacuna: ${LACUNAS_ROTULO[k].toLowerCase()}. No Edital, o filtro mostra quais são.">${lac[k].size} ${LACUNAS_ROTULO[k].toLowerCase()}</span>`).join("");
  const sessDisc = st.sessoes
    .filter((s) => tops.some((t) => t.id === s.topicoId))
    .sort((a, b) => (a.data < b.data ? 1 : -1))
    .slice(0, 6);
  const cob = store.coberturaDeTopicos(tops);
  const estDisc = store.estudadosDeTopicos(tops); // E10 (F1)

  // A14 (Frente 73): a LINHA COMUM do Edital (✓, nome que abre o dossiê, relevância editável e o
  // aproveitamento), com o anel de 20 px à direita só aqui, onde o desempenho é o assunto.
  const linhaTop = (i) => {
    const anel = i.aprov === null ? "" : anelMini(i.aprov, { tamanho: 20, traco: 3, cor: i.ap.cor || "na" });
    const detalhe = [`${fmtTempo(i.tempoSeg)} estudados`, i.ultimo ? `último estudo em ${fmtData(i.ultimo)}` : "ainda não estudado", i.aprov === null && i.nQ ? plural(i.nQ, "questão à espera", "questões à espera") : ""].filter(Boolean).join(" · ");
    return linhaTopicoComum({
      id: i.t.id, nome: nomeNaLinha(i.t), tipNome: tipNomeLinha(i.t, prio && prio.get(i.t.id) ? `Prioridade do Mentor: ${prio.get(i.t.id).motivo}.` : "Abrir o dossiê deste tópico"), acaoNome: "ddx-topico", dadosNome: { id: i.t.id }, abreDossie: true,
      detalhe: detalheComSubitens(i.t, esc(detalhe)), concluido: !!i.t.concluido,
      check: checkTopico(i.t),
      dados: `<span class="ed-d-rel">${relPillHTML(i.t)}</span><span class="ed-d-num ed-d-ap ddx-ap">${anel}${apSeloHTML(i.ap)}</span>`,
      sinal: sinalRevisao(ixP.revisao(i.t.id)),
    });
  };
  const ORD_PAINEL = [{ v: "relevancia", nome: "Relevância", tip: "Mais relevantes primeiro" }, { v: "desempenho", nome: "Desempenho", tip: "Piores aproveitamentos primeiro" }, { v: "tempo", nome: "Tempo", tip: "Menos estudados primeiro" }, { v: "prioridade", nome: "Prioridade do Mentor", tip: "Relevância, aproveitamento e dias sem estudar" }];
  const ordAtual = ORD_PAINEL.find((o) => o.v === ddxOrd) || ORD_PAINEL[0];

  // Guarda: os KPIs contam 0→N só ao ENTRAR na disciplina; ao reordenar/gerar análise
  // exibem o valor final estático (evita re-animar a cada re-render).
  const ddxAnima = !ddxKpiAnimou;
  ddxKpiAnimou = true;

  const iaOn = _iaOn(st.config);
  const perfilA = st.perfilAtivo || "";
  const cacheA = iaOn ? lerAnalise(perfilA, discId) : null;
  const chaveA = `${perfilA}:${discId}`;
  // O painel pode ser redesenhado no meio de um pedido (rodada de fundo, ✓ em outra tela): o redesenho
  // respeita o pedido em curso e a nova tentativa já marcada, sem esqueleto parado e sem pedido em dobro.
  const gerA = analiseGerando.get(chaveA);
  let tentA = analiseTentativas.get(chaveA);
  if (tentA && tentA.n >= 3 && Date.now() >= tentA.ate) { analiseTentativas.delete(chaveA); tentA = null; }
  const analiseHTML = !iaOn ? ""
    : cacheA ? ddxAnaliseFrame(esc(cacheA.texto))
    : (gerA ? !gerA.silencioso : !tentA) ? ddxAnaliseFrame(skeletonDoc(3), { carregando: true })
    : "";

  root.setAttribute("data-ddx-disc", discId); // M6: a análise que chega tarde só entra se o painel ainda for este
  root.innerHTML = `
    <div class="ddx-topo">
      ${caminhoHTML([{ rotulo: "Edital", acao: "ddx-voltar", tip: "Voltar ao Edital" }, { rotulo: d.nome }])}
      <div class="ddx-titulo-linha">
        <h1 class="ddx-titulo">${esc(d.nome)}</h1>
        <span class="spacer"></span>
        <button class="btn btn-ghost btn-sm no-print ed-imprimir ddx-imprimir-painel" data-action="imprimir" aria-label="Imprimir" data-tip-pos="bottom" data-tip="Imprimir ou salvar em PDF (Ctrl+P).">${iconImprimir}<span class="ed-imprimir-txt">Imprimir</span></button>
        ${iaOn ? menuMais({ rotulo: `Mais ações do painel de ${d.nome}`, itens: `<button class="menu-item" data-action="ddx-reanalisar"><span class="menu-ico">${icone("refresh-cw")}</span> Reanalisar</button>` }) : ""}
      </div>
      ${chipsLacunas ? `<div class="ddx-head-chips">${chipsLacunas}</div>` : ""}
    </div>

    <section class="scorecard ddx-cards3 stagger">
      <div class="sc-pilar">
        <span class="kpi-ico">${icone(ICO_MET.aproveitamento)}</span>
        <span class="sc-num ${kpiPerf.cls}" ${linha.percentAcerto === null || !ddxAnima ? "" : `data-count="${linha.percentAcerto}" data-suf="%"`}>${linha.percentAcerto === null ? '<span class="sem-dado">Sem dado</span>' : linha.percentAcerto + "%"}</span>
        <span class="sc-rot">Aproveitamento ${defMetrica("aproveitamento")}</span>
        <span class="sc-sub">${linha.totalTentativas ? `${linha.acertos || 0} de ${plural(linha.totalTentativas, "questão", "questões")}` : "nenhuma questão respondida"}</span>
      </div>
      <div class="sc-pilar">
        <span class="kpi-ico">${icone(ICO_MET.concluidos)}</span>
        <span class="sc-num">${cob.concluidos}/${cob.total}</span>
        <span class="sc-rot">Concluídos ${defMetrica("concluidos")}</span>
        <span class="sc-sub" data-tip="${esc([estudadosTxt(estDisc), textoProjecao(store.projecaoAteProva(tops))].filter(Boolean).join("\n"))}">${cob.total ? Math.round((cob.concluidos / cob.total) * 100) : 0}% dos tópicos · ${estDisc.estudados} ${estDisc.estudados === 1 ? "estudado" : "estudados"}${cob.foraNaoCai ? ` · ${cob.foraNaoCai} Não cai fora da conta` : ""}</span>
      </div>
      <div class="sc-pilar">
        <span class="kpi-ico">${icone(ICO_MET.estudado)}</span>
        <span class="sc-num">${_fmtTC(linha.tempoSeg || 0)}</span>
        <span class="sc-rot">Estudado ${defMetrica("estudado")}</span>
        <span class="sc-sub">${sessDisc.length ? `última sessão em ${fmtData(sessDisc[0].data)}` : "nenhuma sessão ainda"}</span>
      </div>
    </section>

    <div id="ddx-analise-slot">${analiseHTML}</div>

    <section class="card ddx-painel-tops" data-reveal>
      <div class="plano-h ddx-sec-h">
        <h2>${icone(ICO_MET.aproveitamento)} Desempenho por tópico ${dicaInfo("Sem questões suficientes o tópico fica neutro: a cor do aproveitamento só vale com prática. O nome abre o dossiê do tópico.", { assunto: "o desempenho por tópico" })}</h2>
      </div>
      ${barraControles({ classe: "ddx-barra-painel", esquerda: campoEscolhaHTML({ acao: "ddx-ordenar", texto: `Ordenar: ${ordAtual.nome}` }) })}
      <div class="ed-lista ddx-painel-lista">
        ${ordenado.length ? ordenado.map(linhaTop).join("") : `<p class="muted">Sem tópicos nesta disciplina.</p>`}
      </div>
    </section>

    <section class="card" data-reveal>
      <div class="plano-h"><h2>${icone("clock-3")} Histórico recente</h2></div>
      ${
        sessDisc.length
          ? `<div class="ddx-hist">${sessDisc
              .map((s) => {
                const t = st.topicos.find((x) => x.id === s.topicoId);
                const f = FASES[s.fase];
                return `<div class="ddx-hist-linha"><span class="ddx-hist-data muted small">${fmtData(s.data)}</span><span class="ddx-hist-fase" style="--cor:${f ? f.cor : "var(--muted)"}">${f ? f.nome : "Sem fase"}</span><span class="ddx-hist-top">${esc(t ? t.nome : s.material || "Sem tópico")}</span><span class="muted small">${fmtTempo(s.tempoSeg || 0)}</span></div>`;
              })
              .join("")}</div>`
          : `<p class="muted small u-m-0">Nenhuma sessão registrada nesta disciplina ainda.</p>`
      }
    </section>`;

  ligarAdiados(root); // menus da pílula e do ··· montados ao abrir
  ligarTecladoLista(root);
    // M6: a análise do Mentor. Sozinha na 1ª abertura do dia; «Reanalisar» no ··· refaz. Sem mensagem de erro:
  // falhou, tenta de novo em 90 s enquanto o painel está aberto (até três vezes por sessão).
  // O espaço do painel que está na tela (não o deste desenho, que um redesenho pode ter trocado).
  const slotAnalise = () => document.querySelector(`[data-ddx-disc="${CSS.escape(discId)}"] #ddx-analise-slot`);
  // `silencioso`: a nova tentativa depois de uma falha roda sem esqueleto; a análise só aparece se chegar.
  const gerarAnalise = async ({ forcar = false, silencioso = false } = {}) => {
    if (!_iaOn(store.get().config) || analiseGerando.has(chaveA)) return;
    if (forcar && !silencioso) analiseTentativas.delete(chaveA); // «Reanalisar»: pedido do usuário, ciclo novo
    if (!forcar && lerAnalise(perfilA, discId)) return;
    const sl0 = slotAnalise();
    if (sl0 && forcar && !silencioso) sl0.innerHTML = ddxAnaliseFrame(skeletonDoc(3), { carregando: true });
    analiseGerando.set(chaveA, { silencioso });
    try {
      const r = await _responderChat(store.get().config, { pergunta: perguntaAnalise(), fontes: [], web: false, perfil: store.contextoAlunoCurto() });
      const texto = String((r && r.texto) || "").trim();
      if (!texto) throw new Error("vazio");
      gravarAnalise(perfilA, discId, texto);
      analiseTentativas.delete(chaveA);
      const sl = slotAnalise();
      if (sl) { sl.innerHTML = ddxAnaliseFrame(""); revelarTexto(sl.querySelector(".ddx-analise-txt"), texto); }
    } catch (e) {
      console.warn("[painel] análise do Mentor", e);
      const n = ((analiseTentativas.get(chaveA) || {}).n || 0) + 1;
      analiseTentativas.set(chaveA, { n, ate: n >= 3 ? Date.now() + PAUSA_FALHAS_MS : 0 });
      const sl = slotAnalise();
      if (sl && !lerAnalise(perfilA, discId)) sl.innerHTML = ""; // nada de esqueleto parado nem de erro na tela
      // Nova tentativa marcada; se o painel já fechou, o ciclo recomeça na próxima abertura.
      if (n < 3) setTimeout(() => { if (slotAnalise()) gerarAnalise({ forcar: true, silencioso: true }); else analiseTentativas.delete(chaveA); }, typeof globalThis.__MENTOR_RITMO_MS === "number" ? globalThis.__MENTOR_RITMO_MS : 90000);
    } finally { analiseGerando.delete(chaveA); }
  };
  // Os números que a IA lê (todos locais): os mesmos do painel e do balão do cabeçalho.
  const perguntaAnalise = () => {
    const piores = infoTop.filter((i) => i.aprov !== null && i.nTent >= 3).sort((a, b) => a.aprov - b.aprov).slice(0, 4);
    const semPratica = infoTop.filter((i) => !i.nTent).slice(0, 5);
    const altos = tops.filter((t) => !t.naoCai && !t.concluido && pesoEfetivo(t) >= 50).slice(0, 6);
    const vencidas = tops.map((t) => ({ t, r: ixP.revisao(t.id) })).filter((x) => x.r);
    const proj = textoProjecao(store.projecaoAteProva(tops));
    return `Você é meu mentor de estudos para concurso. Analise MEU desempenho na disciplina "${d.nome}" e responda em 3 a 5 frases diretas (sem markdown): onde estou bem, onde focar e o próximo passo prático.\n` +
      `Dados reais: ${cob.concluidos} de ${cob.total} tópicos concluídos; ${estDisc.estudados} estudados; aproveitamento ${linha.percentAcerto === null ? "sem questões" : linha.percentAcerto + "%"} em ${linha.totalTentativas} questões; tempo total ${_fmtTC(linha.tempoSeg || 0)}.\n` +
      (piores.length ? `Piores tópicos: ${piores.map((i) => `${i.t.nome} (${i.aprov}% em ${i.nTent})`).join("; ")}.\n` : "") +
      (semPratica.length ? `Sem prática ainda: ${semPratica.map((i) => i.t.nome).join("; ")}.\n` : "") +
      (altos.length ? `Relevância Alta ou Altíssima ainda por concluir: ${altos.map((t) => t.nome).join("; ")}.\n` : "") +
      (vencidas.length ? `Revisões vencidas: ${vencidas.map((x) => `${x.t.nome} (há ${x.r.dias} dias)`).join("; ")}.\n` : "") +
      (proj ? `Projeção: ${proj}` : "");
  };
  bindActions(root, {
    "ddx-voltar": () => onVoltar && onVoltar(),
    "ddx-topico": (el) => onAbrirTopico && onAbrirTopico(el.getAttribute("data-id")),
    // E7 (A23): o painel imprime os cartões e a tabela por tópico, na ordem da tela.
    imprimir: () => {
      const cartoes = [
        ["Aproveitamento", linha.percentAcerto === null ? "—" : `${linha.percentAcerto}%`, linha.totalTentativas ? `${linha.acertos || 0} de ${plural(linha.totalTentativas, "questão", "questões")}` : "nenhuma questão respondida"],
        ["Concluídos", `${cob.concluidos}/${cob.total}`, `${cob.total ? Math.round((cob.concluidos / cob.total) * 100) : 0}% dos tópicos`],
        ["Estudado", _fmtTC(linha.tempoSeg || 0), sessDisc.length ? `última sessão em ${fmtData(sessDisc[0].data)}` : "nenhuma sessão ainda"],
      ];
      const cartoesHTML = `<div class="print-cartoes">${cartoes.map(([r, n, sub]) => `<div class="print-cartao"><b>${esc(n)}</b><span>${esc(r)}</span><span class="print-meta">${esc(sub)}</span></div>`).join("")}</div>`;
      const linhas = ordenado.map((i) => [PRINT_CHK(i.t.concluido), esc(i.t.nome), relNamedValor(i.t) === "sem" ? "—" : esc(relNamedNome(i.t)), i.aprov === null ? "—" : `${i.aprov}% <span class="print-meta">(${i.ap.acertos} de ${i.ap.feitas})</span>`, fmtTempo(i.tempoSeg), i.ultimo ? fmtData(i.ultimo) : "—"]);
      const tabela = printTabela({ colunas: [{ rot: "", w: "18px" }, { rot: "Tópico" }, { rot: "Relevância", w: "78px" }, { rot: "Aproveitamento", n: true, w: "108px" }, { rot: "Tempo", n: true, w: "64px" }, { rot: "Último estudo", n: true, w: "86px" }], linhas });
      imprimir(`${d.nome}: painel da disciplina`, cartoesHTML + printRecorte([`Ordem: ${ordAtual.nome}`]) + printSecao("Desempenho por tópico", "", tabela));
    },
    "ddx-ordenar": async () => {
      const v = await escolher("Ordenar os tópicos", ORD_PAINEL.map((o) => ({ value: o.v, label: o.nome, cls: o.v === ddxOrd ? "btn-soft" : "btn-ghost" })));
      if (v && v !== ddxOrd) { ddxOrd = v; app.refresh(); }
    },
    "done-top": (el) => { store.toggleTopicoConcluido(el.getAttribute("data-id")); },
    "sub-marcar": (el) => marcarSubitemNaTela(root, store, app, el),
    "rel-set": (el) => { el.closest("details")?.removeAttribute("open"); aplicarRelNamed(store, el.getAttribute("data-id"), el.getAttribute("data-v")); },
    "ddx-reanalisar": () => gerarAnalise({ forcar: true }),
  });
  if (iaOn && !cacheA && !gerA && !tentA) gerarAnalise();
}

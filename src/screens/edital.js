// Tela Edital: gerenciar disciplinas, tópicos e destaques a qualquer momento
// (o onboarding monta a estrutura inicial; aqui você acrescenta/edita depois).
import { ligarFila, avisoClassificacoes } from "../fila-confirmar.js";
import { abrirRelevancia, textoProgressoMentor } from "./relevancia-janela.js";
import { ICO_MET, bindActions, toast, toastCarregando, comOcupado, header, seloBadge, vazio, confirmar, botaoImprimir, imprimir, ligarDropZone, escolher, avisoIA, pedirTexto, escolherTopico, abrirJanela, abrirJanelaFluxo, plural, dicaArquivo, dicaInfo, campoEscolhaHTML, iconImprimir, skeletonDoc } from "../ui.js";
import { pvFocoVisivel, pvHTML, novoPv, pvAcoes, pvTexto } from "../revisao-lote.js";
import { progressRing } from "../viz.js";
import { esc, fmtData, fmtTempo, diaLocal, urlSegura, msgErro } from "../util.js";
import { adiar, limparAdiados, ligarAdiados } from "../adiado.js";
import { icone } from "../icones.js";
import { estadoRelevancia, APROV_MIN_COR } from "../store.js";
import { checkConcluido } from "../componentes.js";
import { alternarAula, rotuloAula } from "./aula-concluir.js";
import { estadoAula, contagemAulas } from "../aula-concluida.js";
import { textoProjecao } from "../projecao.js";
import { subitensDe, progressoSubitens } from "../subitens.js";
import { ORAL_INFO } from "./concurso-dados.js";
import { cabecalhoDisciplina, grupo, linhaTopico, barraControles, menuMais, itemMarcado, ligarGrupos, alternarGrupo, faixaMentor, indiceTopicos, atributosConta, checkSelecao, anelMini, tipCobertura, atualizarAposConcluir, apSeloHTML, normBusca, lacunasTopicos, LACUNAS_ROTULO, ligarTecladoLista, PRINT_CHK, printTabela, printSecao, printRecorte, checkTopico, nomeNaLinha, tipNomeLinha, detalheComSubitens, atualizarSubitens, sinalRevisao, tipDisciplina } from "./edital-pecas.js";
import { separarEdital, contarItensNumerados } from "../ia.js";
import { lerArquivoTexto, ligarImportArquivo, arquivoParaBase64, extrairPdfPaginas } from "../pdf.js";
import { aulasDoSumario, disciplinaDoNomeDeArquivo, recortarConteudoProgramatico } from "../estrutura.js";
import { renderDossieDetalhe, renderDossieDisciplina } from "./dossie.js";
import { filtroTopicosPainelHTML, ligarFiltroTopicos, resumoTopicos } from "./questoes-filtro.js";

let aulasPreview = null; // proposta de aulas do cursinho (preview editável)
// A mesma revisão em árvore serve à tela (primeira vez) e à janela: a da tela lê/grava aulasPreview.
const aulasEstInline = { get preview() { return aulasPreview; }, set preview(v) { aulasPreview = v; }, ev: null, inline: true };
let aulasTextoSalvo = "";
let aulaTopAberto = null; // aulaId com o editor de tópicos da aula aberto (Fase 4)
let aulasImportAberto = false; // mostrar a caixa de importar aulas mesmo já tendo aulas
let topSort = "custom"; // ordem dos tópicos DENTRO da disciplina: "custom" | "relevancia"
let cursinhoView = "aula"; // Plano do cursinho: ver "aula" (aula→tópicos) ou "topico" (tópico→aula)
let curAcFechada = new Set(); // grupos do plano do cursinho RECOLHIDOS (padrão: todos abertos)
let desfazerVinculos = null; // fotografia da última revisão de vínculos, para desfazer na sessão
let curIniciado = false; // Onda 4: com muitas aulas, os grupos começam recolhidos (uma vez por sessão)
const MUITAS_AULAS = 40;
let curSoltosAberto = false; // F73 D21: «Fora de qualquer aula» (começa recolhido)
let curTopsAbertos = new Set(); // aulas com os tópicos do edital EXPANDIDOS (padrão: recolhidos)
let dossieAcAberta = new Set(); // Dossiê por tópico: disciplinas com o accordion ABERTO
let dossieAcInit = false; // 1ª vez na sessão: preserva o padrão de cada densidade (ver resumoBody)
let topSel = new Set(); // tópicos selecionados para ações em lote (mover/unificar/nova disciplina)
let selMode = false; // modo de seleção (mostra as caixas de seleção; fora dele só aparece o ✓ Concluído)
let discAcAberta = new Set(); // disciplinas com o accordion ABERTO (persiste na sessão)
let discAcInit = false; // na 1ª vez, abre só a primeira disciplina (fim do "paredão")
let edModo = "estrutura"; // "estrutura" (editar) | "resumo" (dossiê) | "cursinho" (plano de aulas)
// Filtro do Edital (E4): tópicos/disciplinas escolhidos (sel), a busca pelo nome (busca) e uma lacuna
// pronta (pronto: «altos», «semQuestoes» ou «semAula»). Vale nas três vistas, menos em «Ver por aula».
const filtroEd = { sel: [], aberto: false, busca: "", pronto: null };
let lacunasEd = { altos: new Set(), semQuestoes: new Set(), semAula: null }; // recalculadas a cada render
const filtroAtivo = () => !!(filtroEd.sel.length || filtroEd.pronto || normBusca(filtroEd.busca));
// N31 (E7): filtro sem resultado, nas três vistas: o vazio do app, com «Limpar filtro».
const filtroVazioHTML = () => `<div class="ed-vazio-wrap">${vazio("Nenhum tópico no filtro\nTroque a busca ou o filtro, ou limpe para ver todos.", `<button type="button" class="btn btn-soft btn-sm" data-ft="limpar">Limpar filtro</button>`, icone("search"))}</div>`;
function filtrarTopicos(tops) {
  let r = tops;
  if (filtroEd.sel.length) r = r.filter((t) => filtroEd.sel.includes(t.id));
  if (filtroEd.pronto && lacunasEd[filtroEd.pronto]) r = r.filter((t) => lacunasEd[filtroEd.pronto].has(t.id));
  const q = normBusca(filtroEd.busca);
  if (q) r = r.filter((t) => normBusca(t.nome).includes(q));
  return r;
}
const ehAltoRel = (t) => { const v = relNamedValor(t); return v === "alta" || v === "altissima"; };
let edModoIniciado = false; // ao abrir pela 1ª vez na sessão, respeita config.baseEstudo
let dossieTopicoId = null; // quando setado, o Edital mostra o DOSSIÊ do tópico (desdobramento)
let dossieDiscId = null; // quando setado (e sem tópico aberto), mostra o PAINEL da disciplina
let aprovIdx = null; // N1 (Frente 73): índice do aproveitamento, refeito a cada render
let ixEd = null; // o índice de tópicos da render atual (o cursinho o usa para o sinal F4 da linha)
let provaOralEd = false; // M11: «Sortear ponto» só com a prova oral ligada e com itens numerados no edital
let _lastParams = null; // identidade do objeto de params: distingue navegação de re-render
let faixaEdital = ""; // F73: a faixa do Mentor da render atual (as três vistas a mostram abaixo da barra)
let edCountAnimou = false; // count-up do anel de cobertura só na 1ª renderização da sessão (não re-anima a cada refresh)

// Rótulo curto da relevância para exibição (chip): o NOME do nível da escala única
// (Baixa · Média · Alta · Altíssima) ou "". O % de incidência fica só em tooltip.
export function relLabel(t) {
  if ((t.peso || 0) > 0 || t.maisCai) return relNamedNome(t);
  return "";
}
// ---- Relevância NOMEADA (Sem classificação · Não cai · Baixa · Média · Alta · Altíssima) ----
// O sistema interpreta o % de incidência (peso) da banca e mostra um nível nomeado,
// como pílula colorida. A edição grava um peso representativo do nível escolhido.
// v0.29: «Não cai» é escolha explícita (`naoCai`); sem marca nenhuma, o tópico está «Sem
// classificação» (é o caso de todo registro antigo com peso 0, que nunca foi uma escolha).
const REL_NIVEIS = [
  { v: "sem", nome: "Sem classificação", peso: 0 },
  { v: "nd", nome: "Não cai", peso: 0 },
  { v: "baixa", nome: "Baixa", peso: 15 },
  { v: "media", nome: "Média", peso: 40 },
  { v: "alta", nome: "Alta", peso: 70 },
  { v: "altissima", nome: "Altíssima", peso: 95 },
];
// Valor nomeado atual de um tópico a partir do peso (maisCai sem % conta como Alta).
export function relNamedValor(t) {
  const p = t.peso || 0;
  if (p <= 0) return t.maisCai ? "alta" : estadoRelevancia(t) === "naoCai" ? "nd" : "sem";
  if (p <= 20) return "baixa";
  if (p < 50) return "media"; // 50+ é Alta: a mesma fronteira da regra da reta final (pesoEfetivo >= 50)
  if (p <= 80) return "alta";
  return "altissima";
}
// A2 + A3 (Frente 73): ordenar por relevância usa a MESMA régua da pílula (REL_NIVEIS). Antes havia
// duas (faixas de % e níveis nomeados), e o «mais cai» sem % dava NaN na conta. Ordem (decisão do
// usuário, 21/12): Altíssima > Alta > Média > Baixa > Sem classificação > Não cai; dentro do nível, o
// maior peso primeiro.
const REL_ORDEM = { altissima: 5, alta: 4, media: 3, baixa: 2, sem: 1, nd: 0 };
export function compararRelevancia(a, b) {
  return REL_ORDEM[relNamedValor(b)] - REL_ORDEM[relNamedValor(a)] || (b.peso || 0) - (a.peso || 0);
}
export function relNamedNome(t) {
  return (REL_NIVEIS.find((n) => n.v === relNamedValor(t)) || REL_NIVEIS[0]).nome;
}
// Frente 73 (D18, N16): a pílula da relevância é um botão com menu de itens marcados (sem <select>
// nativo). «Sem classificação» aparece como «—» discreto, com a explicação no tooltip. A ordem do menu
// é a da régua (A2). Ação «rel-set» (data-id, data-v), tratada no Edital e no dossiê do tópico.
const REL_MENU = ["altissima", "alta", "media", "baixa", "sem", "nd"];
export function relPillHTML(t) {
  const cur = relNamedValor(t);
  const nome = relNamedNome(t);
  const tip = cur === "sem" ? "Sem classificação: diga o quanto o tema cai na sua banca." : `Relevância: ${nome}. O quanto o tema cai na sua banca.`;
  const pop = () => `<div class="doc-mais-pop" role="menu">${REL_MENU.map((v) => itemMarcado({ rotulo: REL_NIVEIS.find((n) => n.v === v).nome, on: v === cur, acao: "rel-set", dados: { id: t.id, v } })).join("")}</div>`;
  return `<details class="doc-mais ed-rel" data-id="${esc(t.id)}" data-rel="${cur}" data-adiado="${adiar(pop)}"><summary class="rel-pill relp-${cur}" aria-label="${esc(`Relevância de ${t.nome}: ${nome}`)}" data-tip="${esc(tip)}">${cur === "sem" ? "—" : esc(nome)}</summary></details>`;
}
export function aplicarRelNamed(store, id, val) {
  const n = REL_NIVEIS.find((x) => x.v === val);
  if (!n || n.v === "sem") store.setRelevancia(id, { peso: 0, maisCai: false });
  else if (n.v === "nd") store.setRelevancia(id, { peso: 0, maisCai: false, naoCai: true });
  else store.setRelevancia(id, { peso: n.peso, maisCai: true });
}

// Painel "Conferir contra o edital oficial" (Fase 3): cola o edital da banca → checklist +
// relatório de lacunas/extras + cobertura dupla. Não altera a estrutura de estudo.
function oficialHTML(store, recolar = false, diff = null) {
  const st = store.get();
  const r = store.coberturaOficial();
  // Fase 5: re-reconciliação (diff) — quando há checklist e o usuário re-colou um novo edital.
  if (r && recolar) {
    return `<div class="card oficial-card">
      <p class="muted small u-m-0 u-mb-8 oficial-desc">Traga o edital novo (uma retificação, por exemplo) para ver o que mudou. ${dicaInfo("O app mostra os itens novos, os que saíram e as possíveis renomeações, e você confirma cada um. As renomeações viram sinônimos, então a cobertura que você já tem é preservada.", { assunto: "o edital novo" })}</p>
      <label class="btn btn-ghost btn-sm btn-file u-mb-8" data-tip="${dicaArquivo("PDF ou .txt. Pode arrastar aqui.")}">${icone("paperclip")} Importar arquivo<input id="oficial-file" type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" hidden /></label>
      <textarea id="oficial-texto" rows="6" placeholder="novo edital da banca…"></textarea>
      <div class="form-acoes"><button class="btn btn-ghost" data-action="oficial-recolar-cancelar">Cancelar</button><button class="btn btn-primary" data-action="oficial-conferir-mudancas">Conferir o que mudou</button></div>
    </div>`;
  }
  if (!r) {
    return `<div class="card oficial-card oficial-card-mini">
      <p class="muted small u-m-0 u-mb-8 oficial-desc">Traga o edital da banca para ver o que o seu edital já cobre e o que ficou de fora. ${dicaInfo(OFICIAL_INFO, { assunto: "a comparação" })}</p>
      <label class="btn btn-ghost btn-sm btn-file u-mb-8" data-tip="${dicaArquivo("PDF ou .txt. Pode arrastar aqui.")}">${icone("paperclip")} Importar arquivo<input id="oficial-file" type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" hidden /></label>
      <textarea id="oficial-texto" rows="5" placeholder="${esc("Ex.:\nDIREITO CONSTITUCIONAL\nPrincípios fundamentais; Direitos e garantias fundamentais\nOrganização do Estado")}"></textarea>
      <div class="form-acoes"><button class="btn btn-ghost" data-action="toggle-oficial">Cancelar</button><button class="btn btn-primary" data-action="conferir-oficial">Comparar</button></div>
    </div>`;
  }
  const corPct = r.pct >= 70 ? "var(--success)" : r.pct >= 40 ? "var(--warn)" : "var(--danger)";
  const lacunas = r.lacunas
    .map((l) => `<li class="oficial-lac">
        <span class="oficial-ref">${esc(l.ref)}${l.disciplina ? ` <span class="muted small">· ${esc(l.disciplina)}</span>` : ""}</span>
        <span class="oficial-lac-acoes">
          <button type="button" class="btn btn-ghost btn-sm" data-action="oficial-vincular" data-item="${l.id}" data-ref="${esc(l.ref)}" data-tip="Escolher o tópico seu que cobre este item. O nome do item vira sinônimo do tópico.">Vincular a um tópico</button>
          <button type="button" class="btn btn-ghost btn-sm" data-action="oficial-dispensar" data-item="${l.id}" data-tip="Não se aplica a você: o item sai das lacunas.">Dispensar</button>
        </span>
      </li>`)
    .join("");
  const extras = r.extras.length
    ? `<div class="muted small u-mt-12"><b>Extras:</b> seus tópicos que não casam com nenhum item oficial (aprofundamento, ou nome diferente; se for o caso, adicione um sinônimo): ${r.extras.map((t) => esc(t.nome)).join(" · ")}</div>`
    : "";
  return `<div class="card oficial-card">
    <p class="muted small u-m-0 oficial-desc">Cobertura do seu edital contra o edital da banca. ${dicaInfo("Você estuda pelo seu edital; aqui o app confere a cobertura contra o edital da banca. Resolva uma lacuna vinculando o item a um tópico seu (o nome vira sinônimo) ou criando os tópicos que faltam. Extras são tópicos seus que não casam com nenhum item oficial: aprofundamento ou nome diferente.", { assunto: "a comparação" })}</p>
    <div class="oficial-kpis">
      <span class="painel-num"><b class="num" style="color:${corPct}">${r.pct}%</b><span>cobertura</span></span>
      <span class="painel-num"><b class="num">${r.cobertos}</b><span>cobertos</span></span>
      <span class="painel-num"><b class="num">${r.lacunas.length}</b><span>lacunas</span></span>
      <span class="painel-num"><b class="num">${r.extras.length}</b><span>extras</span></span>
    </div>
    ${r.multi ? `<p class="muted small u-m-0 u-mb-8">${icone("shuffle")} <b>${r.multi} ${r.multi === 1 ? "item" : "itens"}</b> do edital ${r.multi === 1 ? "está dividido" : "estão divididos"} em <b>vários tópicos</b> seus. A relevância/incidência desse item é <b>compartilhada</b> entre eles (não some nem é contada em dobro). Ao aplicar relevância, dá para <b>dividir</b> entre os tópicos do mesmo item.</p>` : ""}
    ${
      r.lacunas.length
        ? `<div class="oficial-acoes"><button class="btn btn-primary btn-sm" data-action="oficial-criar-lacunas">Criar tópicos para as ${plural(r.lacunas.length, "lacuna", "lacunas")}</button></div>
           <ul class="oficial-lista">${lacunas}</ul>`
        : `<p class="muted small u-m-0 u-mt-8">${icone("check")} Nenhuma lacuna: todos os itens oficiais têm um tópico seu.</p>`
    }
    ${extras}
    ${r.ignorados ? `<p class="muted small u-mt-8">${plural(r.ignorados, "item dispensado", "itens dispensados")}.</p>` : ""}
    <div class="form-acoes"><button class="btn btn-ghost btn-sm" data-action="oficial-recolar" data-tip="Colar um edital novo/retificado e ver o que mudou (preserva o que você já mapeou).">${icone("repeat-2")} Revalidar (edital novo)</button><button class="btn btn-ghost btn-sm lnk-danger" data-action="limpar-oficial">Limpar a comparação</button></div>
  </div>`;
}
// COMPARAÇÃO DO EDITAL (v0.23): o que mudou entre o checklist atual e o edital novo, na revisão
// em lote — cada mudança decidida por si, com o efeito escrito na linha. Grupos: Renomeados
// (o mesmo item com nome novo), Novos e Saíram. Renomeado recusado = o novo entra e o antigo sai.
function itensDiffOficial(d) {
  const ren = d.renomeacoes || [];
  const deRen = new Set(ren.map((r) => r.de)), paraRen = new Set(ren.map((r) => r.para));
  return [
    ...ren.map((r) => ({ grp: "ren", ...r })),
    ...d.novos.filter((x) => !paraRen.has(x.ref)).map((x) => ({ grp: "novo", ref: x.ref, disciplina: x.disciplina || "" })),
    ...d.removidos.filter((x) => !deRen.has(x.ref)).map((x) => ({ grp: "rem", ref: x.ref, disciplina: x.disciplina || "" })),
  ];
}
// Efeito real das escolhas, para o rodapé: renomeação recusada conta como 1 novo + 1 saída.
function efeitoDiffOficial(itens, pv) {
  const c = { ren: 0, novo: 0, rem: 0 };
  itens.forEach((x, i) => {
    const dentro = !pv.fora.has(i);
    if (x.grp === "ren") { if (dentro) c.ren++; else { c.novo++; c.rem++; } }
    else if (dentro) c[x.grp]++;
  });
  return c;
}
function adDiffOficial(store, d, itens) {
  const ROT = { ren: "Renomeados", novo: "Novos no edital", rem: "Saíram do edital" };
  const ORD = { ren: 0, novo: 1, rem: 2 };
  const topicoDe = (ref) => { const t = store.acharTopicoPorNome(ref); return t ? t.nome : ""; };
  let pvAtual = null;
  return {
    singular: "mudança", plural: "mudanças", verbo: "Aplicar",
    titulo: (x) => (x.grp === "ren" ? `${x.de} → ${x.para}` : x.ref),
    alertaNaLinha: false,
    atencao: () => "",
    grupo: (x) => ({ chave: x.grp, rotulo: ROT[x.grp], ordem: ORD[x.grp] }),
    resumoGrupo: (incl, todos) => `${todos.length}${incl.length !== todos.length ? ` · ${incl.length} ${incl.length === 1 ? "marcado" : "marcados"}` : ""}`,
    legenda: () => `${plural(d.mantidos, "item segue igual", "itens seguem iguais")} (com o que você dispensou). Tudo vem marcado como no edital novo: desmarque o que não quiser aplicar.`,
    podeAceitar: (incl, its, pv) => { pvAtual = pv; const c = efeitoDiffOficial(its, pv); return c.ren + c.novo + c.rem > 0; },
    rotuloPe: () => {
      const c = pvAtual ? efeitoDiffOficial(itens, pvAtual) : { ren: 0, novo: 0, rem: 0 };
      const p = [c.ren ? plural(c.ren, "renomeação", "renomeações") : "", c.novo ? plural(c.novo, "novo", "novos") : "", c.rem ? plural(c.rem, "saída", "saídas") : ""].filter(Boolean);
      return p.length ? `Aplicar ${p.join(" · ")}` : "Aplicar";
    },
    linha: (x, i, { modo, pv }) => {
      const dentro = !pv.fora.has(i);
      const disc = x.disciplina ? `<div class="pv-meta"><span class="pv-chip">${esc(x.disciplina)}</span></div>` : "";
      if (x.grp === "ren") {
        const t = x.topicoId ? (store.get().topicos.find((y) => y.id === x.topicoId) || {}).nome : "";
        return `${pvTexto(`<s>${esc(x.de)}</s> → <b>${esc(x.para)}</b>`, i, modo)}
          <p class="pv-ju-efeito">${dentro
            ? `É o mesmo item com nome novo: continua como estava no checklist${t ? `, e o seu tópico “${esc(t)}” ganha o nome novo como sinônimo (a cobertura continua)` : ""}.`
            : `Desmarcado: o nome novo entra como item novo e o antigo sai do checklist${t ? ` (o tópico “${esc(t)}” passa a extra)` : ""}.`}</p>`;
      }
      if (x.grp === "novo") {
        const t = topicoDe(x.ref);
        return `${pvTexto(`<b>${esc(x.ref)}</b>`, i, modo)}${disc}
          <p class="pv-ju-efeito">${dentro ? (t ? `Entra no checklist, já coberto pelo seu tópico “${esc(t)}”.` : "Entra no checklist como lacuna (ainda sem tópico seu).") : "Desmarcado: não entra no checklist."}</p>`;
      }
      const t = topicoDe(x.ref);
      return `${pvTexto(`<s>${esc(x.ref)}</s>`, i, modo)}${disc}
        <p class="pv-ju-efeito">${dentro ? `Sai do checklist${t ? `; o seu tópico “${esc(t)}” continua, como extra` : ""}.` : "Desmarcado: fica no checklist, mesmo fora do edital novo."}</p>`;
    },
    editor: null,
  };
}
// Decisões da revisão → o que o store aplica.
function decisaoDiffOficial(d, itens, pv) {
  const novosIncluidos = [], removerRefs = [], renomeacoes = [];
  itens.forEach((x, i) => {
    const dentro = !pv.fora.has(i);
    if (x.grp === "ren") { if (dentro) renomeacoes.push({ de: x.de, para: x.para, topicoId: x.topicoId || null }); else { novosIncluidos.push(x.para); removerRefs.push(x.de); } }
    else if (x.grp === "novo") { if (dentro) novosIncluidos.push(x.ref); }
    else if (dentro) removerRefs.push(x.ref);
  });
  return { novosItens: d.novosItens, novosIncluidos, removerRefs, renomeacoes };
}

// ---- Fase 4: Plano do cursinho (aulas) ----
// Parser dedicado das aulas: "Nome da aula: t1; t2; t3" por linha (nome antes do 1º ":",
// assuntos depois, separados por ;). Aceita também "Nome:" sozinho + assuntos nas linhas
// seguintes. Linha sem ":" e sem aula atual vira o nome de uma aula.
function parseAulas(texto, disciplinas) {
  const linhas = String(texto || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const aulas = [];
  let atual = null;
  let disciplinaAtual = null;
  // Separa assuntos por ". " (frase, seguida de Maiúscula — evita decimais/abreviações), ';',
  // bullets e numeração. Subtópicos com ':' e vírgulas ("Classes de palavras: a, b") ficam juntos.
  const split = (s) =>
    String(s)
      .split(/\.\s+(?=[A-ZÀ-Ý])|[;•·]|(?:\s\d+[).]\s)/)
      .map((x) => x.replace(/^[-•·\s]+/, "").replace(/[.;:\s]+$/, "").trim())
      .filter(Boolean);
  // Rótulo + descrição na MESMA linha, sem ':' — ex.: "Aula 00 - Ortografia oficial. Acentuação
  // gráfica. Fonemas" (formato de grade do Estratégia/Gran). Rótulo antes do traço = nome; o
  // restante = assuntos (assim liga ao edital e o título exibido reconstrói a linha original).
  const mTracoRe = /^(aula\s*\d+\p{L}*)\s*[-–—]\s+(.+)$/iu;
  // Muitas grades NÃO escrevem a palavra "Disciplina:" — só soltam o nome da matéria em maiúsculas
  // como linha própria ("DIREITO CONSTITUCIONAL") separando os blocos de aula. Sem reconhecer isso,
  // "Aula 00" (e todas as outras da seção) ficavam sem disciplina — mesmo já tendo tópicos —, porque
  // aquela linha "solta" virava uma aula fantasma e nunca atualizava `disciplinaAtual`.
  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
  const discNomes = (disciplinas || []).map((d) => d.nome).filter(Boolean);
  const achaCabecalhoDisciplina = (l) => {
    if (!l || l.length > 60 || l.includes(":") || mTracoRe.test(l) || /^aula\s*\d+/i.test(l)) return null;
    const ln = norm(l);
    if (!ln) return null;
    return discNomes.find((dn) => { const dnl = norm(dn); return dnl.length >= 4 && (dnl === ln || ln.startsWith(dnl) || dnl.startsWith(ln)); }) || null;
  };
  for (const l of linhas) {
    // Cabeçalho de disciplina: "DISCIPLINA: Nome" / "Disciplina - Nome" → muda o contexto, não vira aula.
    const mDisc = l.match(/^disciplina\s*[:\-–]\s*(.+)$/i);
    if (mDisc) { disciplinaAtual = mDisc[1].trim(); continue; }
    const bateuDisc = achaCabecalhoDisciplina(l);
    if (bateuDisc) { disciplinaAtual = bateuDisc; continue; }
    const i = l.indexOf(":");
    const mTraco = i < 0 ? l.match(mTracoRe) : null;
    if (i > 0) {
      const resto = l.slice(i + 1).trim();
      atual = { nome: l.slice(0, i).trim(), topicos: resto ? split(resto) : [], disciplina: disciplinaAtual };
      aulas.push(atual);
    } else if (mTraco) {
      atual = { nome: mTraco[1].trim(), topicos: split(mTraco[2]), disciplina: disciplinaAtual };
      aulas.push(atual);
    } else if (atual && !/^aula\s*\d+/i.test(l)) {
      atual.topicos.push(...split(l));
    } else {
      atual = { nome: l, topicos: [], disciplina: disciplinaAtual };
      aulas.push(atual);
    }
  }
  return aulas.filter((a) => a.nome);
}
// Título EXIBIDO da aula = rótulo cadastrado ("Aula 00") + a descrição de assuntos como veio do
// cursinho, reconstruindo "Aula 00 - Ortografia oficial. Acentuação gráfica. Fonemas". O rótulo
// fica em a.nome (usado para casar/rebater grades); os assuntos originais em a.assuntos. Sem
// assuntos (ex.: aula criada à mão), mostra só o rótulo.
function tituloAula(a) {
  const ass = (a.assuntos || []).map((s) => (s || "").trim()).filter(Boolean);
  return ass.length ? `${a.nome} - ${ass.join(". ")}` : (a.nome || "");
}
// Dentro do grupo da própria disciplina, o prefixo "Direito Constitucional - " no nome da aula é
// repetição do cabeçalho logo acima: some da linha (o dado continua intacto no nome da aula).
function nomeCurtoAula(a, grupoNome) {
  const nome = a.nome || "";
  if (!grupoNome) return nome;
  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
  const m = nome.match(/^(.+?)\s[-–—]\s*(.+)$/);
  if (m && norm(m[1]) === norm(grupoNome)) return m[2].trim();
  // F73 (D8): «Aula 00 - Direito Civil: assunto» → «Aula 00 - assunto» (a disciplina já está no grupo).
  const m2 = nome.match(/^(aula\s*\d+[a-z]?\s*[-–—:.]\s*)(.+?)\s*(?::|\s[-–—])\s*(.+)$/i);
  return m2 && norm(m2[2]) === norm(grupoNome) ? m2[1] + m2[3].trim() : nome;
}
function tituloAulaNoGrupo(a, grupoNome) {
  const curto = nomeCurtoAula(a, grupoNome);
  const ass = (a.assuntos || []).map((s) => (s || "").trim()).filter(Boolean);
  return ass.length ? `${curto} - ${ass.join(". ")}` : curto;
}
// Convite compacto quando AINDA não há aulas: o plano do cursinho é opcional.
// N31 (E7): o estado vazio do app, com uma ação. A ação "importar-aulas-mais" abre «Trazer a grade do cursinho».
function aulasConviteHTML() {
  return `<div class="ed-vazio-wrap">${vazio("Plano do cursinho (opcional)\nTraga a grade de aulas do seu cursinho e o app liga cada aula aos tópicos do edital. Não muda a sua estrutura; sem isso, você segue pelo seu edital.", `<button type="button" class="btn btn-primary" data-action="importar-aulas-mais">${icone("download")} Trazer a grade do cursinho</button>`, icone("library"))}</div>`;
}
// Exemplo e ajuda do formato do texto — UM lugar só. Existem duas portas para a mesma
// importação (a caixa embutida e o modal "Adicionar aulas"), e a ajuda tinha divergido entre
// elas: a do modal falava de várias disciplinas, a embutida ainda descrevia o formato antigo.
const EXEMPLO_AULAS = "Ex.:\nDIREITO CONSTITUCIONAL\nAula 00: Apresentação do curso\nAula 01: Princípios fundamentais; Direitos e garantias\n\nDIREITO ADMINISTRATIVO\nAula 00: Apresentação\nAula 01: Atos administrativos";
// E7 (N11): a explicação do formato vai no «i», no lugar do bloco «Como o app monta o mapa».
const AJUDA_MAPA = "Cada aula é uma linha, como “Aula 01: assunto; assunto” ou “Aula 01 - assunto. assunto”. Linha sem dois-pontos e sem traço continua a aula anterior. Com mais de uma disciplina, comece cada bloco pelo nome dela (DIREITO PENAL, ou Disciplina: Direito Penal); uma aula de Penal só se liga a tópicos de Penal. Cada assunto é ligado aos seus tópicos pelo nome e pelos sinônimos. Nada disso muda a sua estrutura: o que não casar fica pendente na aula.";
function ajudaMapaHTML() {
  return dicaInfo(AJUDA_MAPA, { assunto: "como o app monta o mapa" });
}
function aulasImportHTML(texto = "") {
  return `<div class="card cursinho-card">
    <h3>${icone("library")} Trazer a divisão do cursinho</h3>
    <p class="muted small">Traga a divisão de aulas do seu cursinho: uma aula por bloco, com os assuntos que ela cobre. ${ajudaMapaHTML()}</p>
    <label class="btn btn-ghost btn-sm btn-file u-mb-8" data-tip="${dicaArquivo("PDF ou .txt. Pode arrastar aqui.")}">${icone("paperclip")} Importar arquivo<input id="aulas-file" type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" hidden /></label>
    <textarea id="aulas-texto" rows="7" placeholder="${esc(EXEMPLO_AULAS)}">${esc(texto)}</textarea>
    <div class="form-acoes"><button class="btn btn-ghost" data-action="importar-aulas-fechar">Cancelar</button><button class="btn btn-primary" data-action="importar-aulas">Revisar</button></div>
  </div>`;
}

// Preview EDITÁVEL do edital colado: cada disciplina é um card com nome editável + lista de
// tópicos editáveis/removíveis (＋ tópico) + remover disciplina. Voltar / descartar / aplicar.
// Painel de adicionar ao edital (digitar/colar/importar). `texto` preserva o que foi
// colado ao voltar do preview. Usado dentro da janela modal (abrirAddEdital).
// E7 (N11, A18): sem o título repetido; a explicação do formato vai no «i»; a escolha «por frase · por
// item numerado» saiu daqui: o app detecta os itens numerados e a escolha aparece na revisão, com as
// contagens à vista.
const ADD_EDITAL_INFO = "Uma disciplina por linha (em MAIÚSCULAS ou terminada em dois-pontos) e os tópicos nas linhas seguintes. Também vale digitar só o nome de uma disciplina. Se o edital for numerado, cada item vira um tópico, com o número; se for texto corrido, cada frase vira um tópico. Você confere tudo antes de adicionar.";
function addDiscPanelHTML(texto = "") {
  return `<div class="card add-edital">
    <p class="muted small u-m-0 u-mb-8 add-edital-desc">Traga o conteúdo programático: disciplinas e tópicos. ${dicaInfo(ADD_EDITAL_INFO, { assunto: "como o app separa" })}</p>
    <label class="btn btn-ghost btn-sm btn-file u-mb-8" data-tip="${dicaArquivo("PDF ou .txt do edital. Pode arrastar aqui.")}">${icone("paperclip")} Importar arquivo<input id="ed-file" type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" hidden /></label>
    <textarea id="ed-texto" rows="7" placeholder="Ex.: uma disciplina (uma linha):&#10;Direito Previdenciário&#10;&#10;Ou o edital completo:&#10;DIREITO CONSTITUCIONAL&#10;Princípios fundamentais; Direitos e garantias fundamentais&#10;Organização do Estado&#10;&#10;DIREITO ADMINISTRATIVO:&#10;Atos administrativos; Licitações; Servidores públicos">${esc(texto)}</textarea>
    <div class="form-acoes">
      <button class="btn btn-ghost" data-action="cancelar-add-disc">Fechar</button>
      <button class="btn btn-primary" data-action="separar">Revisar</button>
    </div>
  </div>`;
}

// REVISÃO DO EDITAL EM ÁRVORE (v0.22 — piloto). Disciplina → tópicos, leitura primeiro:
//   • incluir por tópico; a caixa da disciplina marca/desmarca TODOS os tópicos dela, menos os
//     que já estão no edital (estado «misto» quando só parte entra) — dito na própria tela;
//   • duplicado (já no edital, ou repetido nesta lista) vem DE FORA, com etiqueta; incluir é
//     escolha explícita item a item (sem o diálogo «pular repetidos?» no fim);
//   • edital grande (> 40 tópicos) abre recolhido; abrir/fechar é botão com aria-expanded;
//   • filtro «Atenção» (tópico vazio, muito longo — talvez vários juntos —, disciplina sem nome);
//   • ✎ edita só o nome escolhido; rodapé fixo «Adicionar 8 disciplinas e 42 tópicos».
// Estado em memória: estado.preview (dado) + estado.ev (seleção/visão), índices estáveis.
const ED_LONGO = 180;
const MODO_INFO = "O app viu itens numerados no texto e propõe um tópico por item, com o número preservado (em concurso de magistratura, o item numerado é o ponto sorteado na prova oral). Por frase, cada frase vira um tópico: bom para edital em texto corrido. Trocar refaz a lista.";
const edChave = (d, t) => `${d}:${t}`;

function novoEv(discs, st) {
  const ev = { fora: new Set(), foraDisc: new Set(), abertos: new Set(), editando: null, novo: null, filtro: "todos", foco: null };
  const info = edInfo(discs, st);
  discs.forEach((d, di) => (d.topicos || []).forEach((_, ti) => { if (info.dup(di, ti)) ev.fora.add(edChave(di, ti)); }));
  const total = discs.reduce((n, d) => n + (d.topicos || []).length, 0);
  if (total <= 40) discs.forEach((_, di) => ev.abertos.add(di));
  return ev;
}

// O que já existe no edital (por nome de disciplina) e o que se repete nesta lista.
function edInfo(discs, st) {
  const existentes = new Map();
  for (const d of st.disciplinas) existentes.set(d.nome.trim().toLowerCase(), new Set(st.topicos.filter((t) => t.disciplinaId === d.id).map((t) => t.nome.trim().toLowerCase())));
  const norm = (x) => String(x || "").trim().toLowerCase();
  const discExiste = (di) => existentes.has(norm(discs[di].nome));
  const dupMotivo = (di, ti) => {
    const n = norm(discs[di].topicos[ti]);
    if (!n) return "";
    if (existentes.get(norm(discs[di].nome))?.has(n)) return "Já no edital";
    if (discs[di].topicos.slice(0, ti).some((x) => norm(x) === n)) return "Repetido nesta lista";
    return "";
  };
  const alertaTop = (di, ti) => {
    const t = String(discs[di].topicos[ti] || "").trim();
    if (!t) return "Tópico vazio";
    if (t.length > ED_LONGO) return "Muito longo: talvez sejam vários tópicos";
    return "";
  };
  const alertaDisc = (di) => (!String(discs[di].nome || "").trim() ? "Disciplina sem nome" : "");
  return { discExiste, dup: dupMotivo, alertaTop, alertaDisc };
}

function edEstadoDisc(discs, ev, info, di) {
  const tops = discs[di].topicos || [];
  if (!tops.length) return ev.foraDisc.has(di) ? "nao" : "sim";
  const dentro = tops.filter((_, ti) => !ev.fora.has(edChave(di, ti))).length;
  const elegiveis = tops.filter((_, ti) => !info.dup(di, ti)).length;
  if (!dentro) return "nao";
  return dentro >= elegiveis && tops.every((_, ti) => info.dup(di, ti) || !ev.fora.has(edChave(di, ti))) ? "sim" : "misto";
}

function edContagem(discs, ev, info) {
  let nd = 0, nt = 0;
  discs.forEach((d, di) => {
    const nTop = (d.topicos || []).filter((_, ti) => !ev.fora.has(edChave(di, ti))).length;
    nt += nTop;
    if (nTop || (!(d.topicos || []).length && !ev.foraDisc.has(di))) nd++;
  });
  return { nd, nt };
}

function editalArvoreHTML(estado, st) {
  const discs = estado.preview;
  const ev = estado.ev;
  const info = edInfo(discs, st);
  const total = discs.reduce((n, d) => n + (d.topicos || []).length, 0);
  const { nd, nt } = edContagem(discs, ev, info);
  let nAtencao = 0, nDup = 0;
  discs.forEach((d, di) => { if (info.alertaDisc(di)) nAtencao++; (d.topicos || []).forEach((_, ti) => { if (info.alertaTop(di, ti)) nAtencao++; if (info.dup(di, ti)) nDup++; }); });
  if (ev.filtro === "atencao" && !nAtencao) ev.filtro = "todos";
  if (ev.filtro === "dup" && !nDup) ev.filtro = "todos";
  const filtrando = ev.filtro !== "todos";
  const topVisivel = (di, ti) => ev.filtro === "atencao" ? !!info.alertaTop(di, ti) : ev.filtro === "dup" ? !!info.dup(di, ti) : true;
  const discVisivel = (di) => !filtrando || (ev.filtro === "atencao" && info.alertaDisc(di)) || (discs[di].topicos || []).some((_, ti) => topVisivel(di, ti));
  const ed = ev.editando;

  const filtro = (f, rot, qtd, cls = "") => `<button type="button" class="pv-filtro${ev.filtro === f ? " on" : ""} ${cls}" data-action="ed-filtro" data-f="${f}" aria-pressed="${ev.filtro === f}">${rot} <span class="pv-mono">${qtd}</span></button>`;
  const check = (estadoSel, action, attrs, rotulo) => `<button type="button" class="pv-check${estadoSel === "sim" ? " on" : estadoSel === "misto" ? " on is-misto" : ""}" role="checkbox" aria-checked="${estadoSel === "sim" ? "true" : estadoSel === "misto" ? "mixed" : "false"}" aria-label="${esc(rotulo)}" data-action="${action}" ${attrs}>${estadoSel === "sim" ? icone("check") : estadoSel === "misto" ? icone("minus") : ""}</button>`;
  const editorLinha = (valor, rotulo, multi) => `<div class="pv-arv-editor">
      ${multi ? `<textarea class="pv-inp" data-ed-campo rows="2" aria-label="${esc(rotulo)}">${esc(valor)}</textarea>` : `<input class="pv-inp" data-ed-campo value="${esc(valor)}" aria-label="${esc(rotulo)}" />`}
      <div class="pv-editor-acoes"><button type="button" class="btn btn-ghost btn-sm" data-action="ed-cancelar">Cancelar</button><button type="button" class="btn btn-soft btn-sm" data-action="ed-concluir">${icone("check")} Concluir</button></div>
    </div>`;

  const discHTML = (d, di) => {
    if (!discVisivel(di)) return "";
    const tops = d.topicos || [];
    const sel = edEstadoDisc(discs, ev, info, di);
    const aberto = filtrando || ev.abertos.has(di);
    const nome = String(d.nome || "").trim();
    const alerta = info.alertaDisc(di);
    const dentro = tops.filter((_, ti) => !ev.fora.has(edChave(di, ti))).length;
    const editandoNome = ed && ed.d === di && ed.t === -1;
    const topHTML = (t, ti) => {
      if (!topVisivel(di, ti)) return "";
      const k = edChave(di, ti);
      const inc = !ev.fora.has(k);
      const dup = info.dup(di, ti);
      const al = info.alertaTop(di, ti);
      const txt = String(t || "").trim();
      if (ed && ed.d === di && ed.t === ti) {
        return `<li class="pv-arv-top is-editando">${check(inc ? "sim" : "nao", "ed-inc-top", `data-d="${di}" data-t="${ti}"`, `Incluir tópico: ${txt || "(vazio)"}`)}<div class="pv-arv-top-corpo">${editorLinha(txt, "Nome do tópico", true)}</div></li>`;
      }
      return `<li class="pv-arv-top${inc ? "" : " is-fora"}${al ? " is-alerta" : ""}">
          ${check(inc ? "sim" : "nao", "ed-inc-top", `data-d="${di}" data-t="${ti}"`, `Incluir tópico: ${txt || "(vazio)"}${dup ? ` (${dup.toLowerCase()})` : ""}`)}
          <div class="pv-arv-top-corpo">
            <span class="pv-arv-top-txt">${txt ? esc(txt) : '<span class="pv-muted">(tópico vazio)</span>'}</span>
            ${dup ? `<span class="pv-chip is-dup">${icone("copy")} ${esc(dup)}${inc ? " · vai duplicar" : ""}</span>` : ""}
            ${al ? `<span class="pv-alerta-tag">${icone("triangle-alert")} ${esc(al)}</span>` : ""}
          </div>
          <button type="button" class="pv-ico" data-action="ed-editar" data-d="${di}" data-t="${ti}" aria-label="Editar tópico: ${esc(txt || "(vazio)")}" data-tip="Editar">${icone("pencil-line")}</button>
        </li>`;
    };
    return `<section class="pv-arv-disc${sel === "nao" ? " is-fora" : ""}${alerta ? " is-alerta" : ""}">
        <div class="pv-arv-cab">
          ${check(sel, "ed-inc-disc", `data-d="${di}"`, `Incluir a disciplina ${nome || "(sem nome)"} e todos os seus tópicos, menos os que já estão no edital`)}
          ${editandoNome
            ? `<div class="pv-arv-top-corpo">${editorLinha(nome, "Nome da disciplina", false)}</div>`
            : `<button type="button" class="pv-arv-toggle" data-action="ed-abrir" data-d="${di}" aria-expanded="${aberto}" aria-controls="ed-tops-${di}"${filtrando ? " disabled" : ""}>
                ${icone("chevron-right")}
                <span class="pv-arv-nome">${nome ? esc(nome) : '<span class="pv-muted">(disciplina sem nome)</span>'}</span>
                <span class="pv-arv-conta">${tops.length ? `${dentro} de ${plural(tops.length, "tópico", "tópicos")}` : "sem tópicos"}</span>
              </button>
              ${info.discExiste(di) ? `<span class="pv-chip" data-tip="Os tópicos marcados entram nesta disciplina que você já tem.">já existe</span>` : ""}
              ${alerta ? `<span class="pv-alerta-tag">${icone("triangle-alert")} ${esc(alerta)}</span>` : ""}
              <button type="button" class="pv-ico" data-action="ed-editar" data-d="${di}" data-t="-1" aria-label="Renomear disciplina ${esc(nome || "(sem nome)")}" data-tip="Renomear">${icone("pencil-line")}</button>`}
        </div>
        <ul class="pv-arv-tops" id="ed-tops-${di}"${aberto ? "" : " hidden"}>
          ${tops.map(topHTML).join("")}
          ${filtrando ? "" : `<li class="pv-arv-add"><button type="button" class="lnk pv-lnk" data-action="ed-add-top" data-d="${di}">Adicionar tópico</button></li>`}
        </ul>
      </section>`;
  };

  // A18: como separar, com as duas contagens à vista (só quando as duas formas dão resultados diferentes).
  const modo = (v, rot, qtd) => `<button type="button" class="${(v === "item") === !!estado.porItem ? "on" : ""}" aria-pressed="${(v === "item") === !!estado.porItem}" data-action="ed-modo" data-modo="${v}">${rot} <span class="pv-mono">(${qtd})</span></button>`;
  const modoHTML = estado.modos ? `<div class="pv-modo">
      <span class="seg seg-sm" role="group" aria-label="Como separar os tópicos">${modo("frase", "Um tópico por frase", estado.modos.frase)}${modo("item", "Um tópico por item numerado", estado.modos.item)}</span>
      ${dicaInfo(MODO_INFO, { assunto: "como separar os tópicos" })}
    </div>` : "";
  const cab = `<div class="pv-cab">
      ${modoHTML}
      <div class="pv-resumo">
        <span class="pv-total"><b class="pv-mono">${discs.length}</b> ${discs.length === 1 ? "disciplina" : "disciplinas"} · <b class="pv-mono">${total}</b> ${total === 1 ? "tópico" : "tópicos"}</span>
        <span class="pv-sep">·</span><span><b class="pv-mono">${nt}</b> ${nt === 1 ? "tópico incluído" : "tópicos incluídos"}</span>
        ${nAtencao ? `<span class="pv-sep">·</span><span class="pv-atencao-txt">${icone("triangle-alert")} ${nAtencao} ${nAtencao === 1 ? "pede" : "pedem"} atenção</span>` : ""}
        <span class="pv-sp"></span>
        <button type="button" class="btn btn-ghost btn-sm" data-action="estruturar-edital-ia" data-tip="Reorganiza o edital com a IA: útil quando o texto veio bagunçado (PDF escaneado, 2 colunas, numeração). Não inventa tópicos.">${icone("sparkles")} Estruturar com IA</button>
      </div>
      <div class="pv-barra">
        ${filtro("todos", "Todas", discs.length)}
        ${nAtencao ? filtro("atencao", "Atenção", nAtencao, "is-alerta") : ""}
        ${nDup ? filtro("dup", "Já no edital", nDup) : ""}
        <span class="pv-sp"></span>
        ${filtrando ? "" : `<button type="button" class="lnk pv-lnk" data-action="ed-expandir">Expandir tudo</button><button type="button" class="lnk pv-lnk" data-action="ed-recolher">Recolher tudo</button>`}
        <button type="button" class="lnk pv-lnk" data-action="ed-todas">Marcar todas</button>
        <button type="button" class="lnk pv-lnk" data-action="ed-nenhuma">Nenhuma</button>
      </div>
      <p class="pv-legenda">${icone("info")}<span>Marcar uma disciplina inclui todos os tópicos dela, menos os que já estão no edital: esses vêm de fora e só entram se você marcar um a um.</span></p>
    </div>`;

  // O botão diz o que acontece: tópicos EM disciplinas, e quantas delas são novas (a existente
  // é reaproveitada — «Adicionar 2 disciplinas» soaria como duas novas).
  const novas = discs.filter((d, di) => !info.discExiste(di) && edEstadoDisc(discs, ev, info, di) !== "nao" && String(d.nome || "").trim()).length;
  const qualDisc = novas === nd ? (nd === 1 ? " nova" : " novas") : novas ? ` (${novas} ${novas === 1 ? "nova" : "novas"})` : (nd === 1 ? " existente" : " existentes");
  const rotulo = nt ? `Adicionar ${plural(nt, "tópico", "tópicos")} em ${plural(nd, "disciplina", "disciplinas")}${qualDisc}` : nd ? `Adicionar ${plural(novas || nd, "disciplina", "disciplinas")}${novas ? (novas === 1 ? " nova" : " novas") : ""}` : "Adicionar";
  const pe = `<div class="pv-pe">
      <button type="button" class="btn btn-ghost" data-action="voltar-ed" data-tip-pos="cima-esq" data-tip="Volta ao texto colado para corrigir e revisar de novo.">${icone("arrow-left")} Voltar</button>
      <button type="button" class="lnk pv-lnk" data-action="ed-add-disc">Adicionar disciplina</button>
      <span class="pv-sp"></span>
      <button type="button" class="btn btn-ghost pv-descartar" data-action="descartar-ed">Descartar</button>
      <button type="button" class="btn btn-primary" data-action="aceitar-ed" ${nd || nt ? "" : "disabled"}>${esc(rotulo)}</button>
    </div>`;
  const corpo = discs.map(discHTML).join("") || `<p class="pv-vazio">Nada neste filtro.</p>`;
  return `<div class="pv-shell pv-arv">${cab}${nd || nt ? "" : `<p class="pv-aviso-vazio">Nada incluído. Marque ao menos uma disciplina ou tópico, ou volte para corrigir o texto.</p>`}<div class="pv-arv-lista">${corpo}</div>${pe}</div>`;
}

// Copia o campo em edição (se houver) para o dado. Tópico novo deixado vazio some.
function edSalvarEdicao(corpo, estado, cancelar = false) {
  const ev = estado.ev;
  const ed = ev && ev.editando;
  if (!ed) return;
  const campo = corpo.querySelector("[data-ed-campo]");
  const disc = estado.preview[ed.d];
  if (!cancelar && campo && disc) {
    const v = campo.value.replace(/\s+/g, " ").trim();
    if (ed.t === -1) disc.nome = v; else disc.topicos[ed.t] = v;
  }
  if (ev.novo && ev.novo.d === ed.d && ev.novo.t === ed.t && disc && !String(ed.t === -1 ? disc.nome : disc.topicos[ed.t] || "").trim()) {
    if (ed.t === -1 && !disc.topicos.length) estado.preview.splice(ed.d, 1);
    else if (ed.t >= 0 && ed.t === disc.topicos.length - 1) disc.topicos.pop();
  }
  ev.novo = null;
  ev.editando = null;
}

// A18: «por item» vale para as disciplinas NUMERADAS (2 ou mais itens com número); a disciplina em texto
// corrido do mesmo edital continua por frase. Sem isso, num texto misto a disciplina sem numeração virava um
// tópico só por linha.
function separarParaRevisao(texto, porItem) {
  const limpar = (ds) => ds.map((d) => ({ nome: d.nome || "", topicos: [...(d.topicos || [])] }));
  const porFrase = limpar(separarEdital(texto, { porItem: false }));
  if (!porItem) return porFrase;
  const porNum = limpar(separarEdital(texto, { porItem: true }));
  const alinhado = porNum.length === porFrase.length && porNum.every((d, i) => d.nome === porFrase[i].nome);
  if (!alinhado) return porNum;
  return porNum.map((d, i) => (d.topicos.filter((t) => /^\(\d/.test(t)).length >= 2 ? d : porFrase[i]));
}
// Janela modal "Adicionar ao edital" — fluxo stateful (digitar/colar/importar → preview
// editável → aplicar) com render-loop próprio (abrirJanelaFluxo).
function abrirAddEdital(app) {
  const { store } = app;
  const estado = { preview: null, ev: null, texto: "", porItem: false, modos: null };
  abrirJanelaFluxo({
    titulo: "Adicionar ao edital",
    tamanho: "md",
    semTelaCheia: true,
    render: (corpo, { rerender }) => {
      corpo.closest(".mm-modal")?.classList.toggle("mm-modal--pv", !!estado.preview);
      if (estado.preview) {
        if (!estado.ev) estado.ev = novoEv(estado.preview, store.get());
        corpo.innerHTML = editalArvoreHTML(estado, store.get());
        pvFocoVisivel(corpo);
        // Campo em edição: Enter conclui, Esc cancela (sem fechar a janela).
        const campo = corpo.querySelector("[data-ed-campo]");
        if (campo) {
          campo.addEventListener("keydown", (e) => {
            if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); corpo.querySelector('[data-action="ed-concluir"]')?.click(); }
            else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); corpo.querySelector('[data-action="ed-cancelar"]')?.click(); }
          });
          campo.focus();
          if (campo.setSelectionRange) campo.setSelectionRange(campo.value.length, campo.value.length);
        } else if (estado.ev.foco) {
          // O redesenho troca o DOM: devolve o foco ao mesmo controle (navegação por teclado).
          corpo.querySelector(estado.ev.foco)?.focus({ preventScroll: true });
        }
        estado.ev.foco = null;
        return;
      }
      corpo.innerHTML = addDiscPanelHTML(estado.texto);
      const fileInput = corpo.querySelector("#ed-file");
      if (!fileInput) return;
      ligarDropZone(fileInput);
      // O usuário traz o PDF do edital INTEIRO — vagas, inscrição, recursos, cronograma. Só o
      // conteúdo programático interessa aqui: sem recortar, o edital do 192º produzia 96
      // "disciplinas", das quais 73 eram seções administrativas. Recorta e avisa.
      const preencheCaixa = (texto, { recortar = false } = {}) => {
        let t = texto || "";
        if (recortar) {
          const r = recortarConteudoProgramatico(t);
          if (r.recortado) { t = r.texto; toast("Fiquei só com o conteúdo programático do edital.", "ok"); }
        }
        const ta = corpo.querySelector("#ed-texto");
        if (ta) ta.value = t;
        estado.texto = t;
      };
      fileInput.addEventListener("change", async (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const cfg = store.get().config;
        const ehPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name || "");
        const comIA = store.iaDisponivel() && cfg.iaProvider === "gemini" && ehPdf && f.size <= 14 * 1024 * 1024;
        if (comIA) {
          const fim = toastCarregando("Lendo e organizando o edital com a IA… (PDF grande pode levar 1 a 2 min)");
          try {
            const dataB64 = await arquivoParaBase64(f);
            const ds = await store.estruturarEditalDePDF(dataB64, f.type || "application/pdf");
            if (ds && ds.length) {
              estado.preview = ds;
              estado.ev = null;
              estado.modos = null; // a IA já organizou: a escolha frase/item não se aplica
              const tot = ds.reduce((a, d) => a + d.topicos.length, 0);
              toast(`${plural(ds.length, "disciplina", "disciplinas")} e ${plural(tot, "tópico", "tópicos")} organizados pela IA. Revise e aplique.`, "ok");
              rerender();
              return;
            }
            toast("A IA não retornou estrutura. Tentando extrair o texto para você revisar…", "erro");
          } catch (err) { try { console.error(err); } catch (_) {} toast("Vou ler o texto do PDF sem a IA, para você revisar."); }
          finally { fim(); }
          const fim2 = toastCarregando("Extraindo o texto do PDF…");
          try {
            const texto = await lerArquivoTexto(f, null, "");
            preencheCaixa(texto, { recortar: ehPdf });
            if (texto && texto.trim()) toast("Texto extraído. Use Revisar para conferir.", "ok");
            else toast("Este PDF não tem texto que eu consiga ler. Cole o conteúdo programático na caixa.", "erro");
          } catch (_) { toast("Não consegui ler o arquivo. Cole o texto.", "erro"); }
          finally { fim2(); }
          return;
        }
        const fim = toastCarregando("Lendo o arquivo…");
        try {
          const texto = await lerArquivoTexto(f, cfg, "");
          preencheCaixa(texto, { recortar: ehPdf });
          if (texto && texto.trim()) toast("Texto carregado. Use Revisar para conferir.");
          else toast(ehPdf ? msgPdfImagem(cfg) : "Sem texto reconhecido. Cole manualmente.", "erro");
        } catch (err) { try { console.error(err); } catch (_) {} toast("Não consegui ler o arquivo. Cole o texto.", "erro"); }
        finally { fim(); }
      });
    },
    handlers: ({ rerender, fechar, corpo }) => ({
      "cancelar-add-disc": () => fechar(),
      // A18: a escolha «um tópico por frase · por item numerado» fica na revisão, com as contagens. Trocar
      // refaz a lista; se o usuário já mexeu nela, pergunta antes.
      "ed-modo": async (el) => {
        const porItem = el.getAttribute("data-modo") === "item";
        if (porItem === estado.porItem) return;
        const mexeu = JSON.stringify(estado.preview) !== JSON.stringify(separarParaRevisao(estado.texto, estado.porItem)) || (estado.ev && (estado.ev.fora.size || estado.ev.foraDisc.size));
        if (mexeu && !(await confirmar("Trocar a forma de separar refaz a lista e desfaz o que você mudou nela.", { titulo: "Trocar a forma de separar", ok: "Trocar" }))) return;
        estado.porItem = porItem;
        estado.preview = separarParaRevisao(estado.texto, porItem);
        estado.ev = null;
        rerender();
      },
      // "Revisar": separa o edital e abre o PREVIEW editável (não grava ainda).
      separar: () => {
        const texto = corpo.querySelector("#ed-texto").value;
        if (!texto.trim()) return toast("Digite uma disciplina ou cole o texto do edital.", "erro");
        const linhas = texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        const soDisciplina = linhas.length === 1 && !/[;:]/.test(linhas[0]);
        // A18: com itens numerados no texto, um tópico por item (o número é preservado); senão, por frase.
        estado.porItem = !soDisciplina && contarItensNumerados(texto) >= 3;
        const estrutura = soDisciplina ? [{ nome: linhas[0], topicos: [] }] : separarParaRevisao(texto, estado.porItem);
        const conta = (ds) => ds.reduce((a, d) => a + d.topicos.length, 0);
        const outra = soDisciplina ? null : conta(separarParaRevisao(texto, !estado.porItem));
        estado.modos = outra === null || outra === conta(estrutura) || !contarItensNumerados(texto) ? null : estado.porItem ? { item: conta(estrutura), frase: outra } : { frase: conta(estrutura), item: outra };
        const total = estrutura.reduce((a, d) => a + d.topicos.length, 0);
        if (!estrutura.length || (!total && estrutura.every((d) => !d.nome))) return toast("Não consegui identificar disciplinas nem tópicos. Confira o texto.", "erro");
        estado.texto = texto;
        estado.preview = estrutura;
        estado.ev = null;
        rerender();
      },
      // Reestrutura o edital com IA (formatos bagunçados: OCR, 2 colunas, numerado).
      "estruturar-edital-ia": async (el) => {
        if (!store.iaDisponivel()) return avisoIA(app, "Estruturar edital com IA");
        const texto = estado.texto || corpo.querySelector("#ed-texto")?.value || "";
        if (!texto.trim()) return toast("Não há texto do edital para estruturar.", "erro");
        const ds = await comOcupado(() => store.estruturarEditalIA(texto), { botao: el, msg: "Estruturando o edital com a IA…" });
        if (ds == null) return;
        if (ds.length) { estado.texto = texto; estado.preview = ds; estado.ev = null; estado.modos = null; toast(`${plural(ds.length, "disciplina estruturada", "disciplinas estruturadas")} pela IA. Revise e aplique.`, "ok"); rerender(); }
        else toast("A IA não retornou uma estrutura. Mantive a versão atual.", "erro");
      },
      ...(() => {
        const ev = () => estado.ev;
        const dd = (el) => +el.getAttribute("data-d");
        const tt = (el) => +el.getAttribute("data-t");
        const sel = (acao, d, t) => `[data-action="${acao}"][data-d="${d}"]${t === undefined ? "" : `[data-t="${t}"]`}`;
        const info = () => edInfo(estado.preview, store.get());
        const incluirDisc = (di, sim) => {
          const i = info();
          (estado.preview[di].topicos || []).forEach((_, ti) => {
            const k = edChave(di, ti);
            if (sim && !i.dup(di, ti)) ev().fora.delete(k);
            else if (!sim) ev().fora.add(k);
          });
          if (sim) ev().foraDisc.delete(di); else ev().foraDisc.add(di);
        };
        return {
          "ed-inc-top": (el) => {
            edSalvarEdicao(corpo, estado);
            const k = edChave(dd(el), tt(el));
            if (ev().fora.has(k)) ev().fora.delete(k); else ev().fora.add(k);
            ev().foco = sel("ed-inc-top", dd(el), tt(el));
            rerender();
          },
          "ed-inc-disc": (el) => {
            edSalvarEdicao(corpo, estado);
            const di = dd(el);
            incluirDisc(di, edEstadoDisc(estado.preview, ev(), info(), di) !== "sim");
            ev().foco = sel("ed-inc-disc", di);
            rerender();
          },
          "ed-abrir": (el) => {
            const di = dd(el);
            if (ev().abertos.has(di)) ev().abertos.delete(di); else ev().abertos.add(di);
            ev().foco = sel("ed-abrir", di);
            rerender();
          },
          "ed-expandir": () => { estado.preview.forEach((_, di) => ev().abertos.add(di)); ev().foco = '[data-action="ed-expandir"]'; rerender(); },
          "ed-recolher": () => { ev().abertos.clear(); ev().foco = '[data-action="ed-recolher"]'; rerender(); },
          "ed-todas": () => { edSalvarEdicao(corpo, estado); estado.preview.forEach((_, di) => incluirDisc(di, true)); ev().foco = '[data-action="ed-todas"]'; rerender(); },
          "ed-nenhuma": () => { edSalvarEdicao(corpo, estado); estado.preview.forEach((_, di) => incluirDisc(di, false)); ev().foco = '[data-action="ed-nenhuma"]'; rerender(); },
          "ed-filtro": (el) => { edSalvarEdicao(corpo, estado); ev().filtro = el.dataset.f; ev().foco = `[data-action="ed-filtro"][data-f="${el.dataset.f}"]`; rerender(); },
          "ed-editar": (el) => {
            edSalvarEdicao(corpo, estado);
            ev().editando = { d: dd(el), t: tt(el) };
            if (tt(el) >= 0) ev().abertos.add(dd(el));
            rerender();
          },
          "ed-concluir": () => {
            const ed = ev().editando;
            edSalvarEdicao(corpo, estado);
            if (ed && estado.preview[ed.d]) ev().foco = sel("ed-editar", ed.d, ed.t);
            rerender();
          },
          "ed-cancelar": () => {
            const ed = ev().editando;
            edSalvarEdicao(corpo, estado, true);
            if (ed && estado.preview[ed.d]) ev().foco = sel("ed-editar", ed.d, ed.t);
            rerender();
          },
          "ed-add-top": (el) => {
            edSalvarEdicao(corpo, estado);
            const di = dd(el);
            estado.preview[di].topicos.push("");
            const ti = estado.preview[di].topicos.length - 1;
            ev().abertos.add(di);
            ev().editando = { d: di, t: ti };
            ev().novo = { d: di, t: ti };
            rerender();
          },
          "ed-add-disc": () => {
            edSalvarEdicao(corpo, estado);
            estado.preview.push({ nome: "", topicos: [] });
            const di = estado.preview.length - 1;
            ev().abertos.add(di);
            ev().filtro = "todos";
            ev().editando = { d: di, t: -1 };
            ev().novo = { d: di, t: -1 };
            rerender();
          },
        };
      })(),
      "voltar-ed": () => { estado.preview = null; estado.ev = null; rerender(); },
      "descartar-ed": () => fechar(),
      "aceitar-ed": () => {
        edSalvarEdicao(corpo, estado);
        const ev = estado.ev;
        const semNome = estado.preview.some((d, di) => !String(d.nome || "").trim() && edEstadoDisc(estado.preview, ev, edInfo(estado.preview, store.get()), di) !== "nao");
        if (semNome) {
          ev.filtro = "atencao";
          rerender();
          return toast("Há disciplina incluída sem nome. Dê um nome ou deixe-a de fora.", "erro");
        }
        const estrutura = estado.preview
          .map((d, di) => ({
            nome: String(d.nome || "").trim(),
            topicos: (d.topicos || []).map((t, ti) => (ev.fora.has(edChave(di, ti)) ? "" : String(t || "").trim())).filter(Boolean),
            soDisc: !(d.topicos || []).length && !ev.foraDisc.has(di),
          }))
          .filter((d) => d.nome && (d.topicos.length || d.soDisc))
          .map(({ nome, topicos }) => ({ nome, topicos }));
        if (!estrutura.length) return toast("Nada incluído para acrescentar.", "erro");
        // Os repetidos que ficaram incluídos foram marcados um a um: entram ("duplicar").
        const r = store.aplicarEdital(estrutura, "duplicar");
        toast(`${plural(r.disciplinas, "disciplina", "disciplinas")} e ${plural(r.topicos, "tópico", "tópicos")} acrescentados.`);
        fechar();
        app.refresh();
      },
    }),
  });
}


// REVISÃO DAS AULAS DO CURSINHO EM ÁRVORE (v0.22) — mesma linguagem do Edital, semântica própria:
//   • aula → assuntos; a DISCIPLINA só organiza (cabeçalho de grupo com «Trocar»), não é um nível
//     que se marca;
//   • marcar a aula inclui ela e os assuntos dela (menos os repetidos); desmarcar tira tudo;
//   • VINCULAR assunto → tópico é outra ação: a etiqueta mostra o vínculo (exato / incerto / sem
//     tópico), e clicar escolhe um tópico EXISTENTE ou «sem vínculo» — nunca cria tópico;
//   • incerto e sem tópico pedem atenção, mas não impedem importar;
//   • aula que já está no plano ou repetida na lista vem de fora; assunto repetido na aula também;
//   • contagens separadas: aulas, assuntos, ligados a tópicos, sem tópico.
// Estado: est.preview (dado) + est.ev (seleção, vínculos à mão, visão). Serve à janela e à tela.
const auChave = (a, t) => `${a}:${t}`;
const auNorm = (x) => String(x || "").replace(/\s+/g, " ").trim().toLowerCase();

function auInfo(aulas, st, store) {
  const previa = store.previsaoVinculosAulas(aulas.map((a) => ({ nome: a.nome, topicos: a.topicos || [], disciplina: a.disciplina || null })));
  // Repetida = mesma DISCIPLINA + mesmo nome: «Aula 01» de Civil e de Penal são aulas diferentes.
  const chaveDe = (discId, discNome, nome) => `${discId || `n:${auNorm(discNome)}`}|${auNorm(nome)}`;
  const existentes = new Set((st.aulas || []).map((a) => chaveDe(a.disciplinaId, a.disciplinaNome, a.nome)));
  const chave = (ai) => chaveDe(previa[ai]?.disciplinaId, aulas[ai].disciplina, aulas[ai].nome);
  const aulaDup = (ai) => {
    if (!auNorm(aulas[ai].nome)) return "";
    if (existentes.has(chave(ai))) return "Já no seu plano";
    if (aulas.slice(0, ai).some((_, k) => chave(k) === chave(ai))) return "Repetida nesta lista";
    return "";
  };
  const assuntoDup = (ai, ti) => {
    const n = auNorm(aulas[ai].topicos[ti]);
    return n && aulas[ai].topicos.slice(0, ti).some((x) => auNorm(x) === n) ? "Repetido nesta aula" : "";
  };
  return { previa, aulaDup, assuntoDup };
}

function auGrupoChave(info, aulas, ai) {
  const p = info.previa[ai] || {};
  return p.disciplinaId || (p.foraDoEdital ? `fora:${auNorm(aulas[ai].disciplina)}` : "sem");
}

function novoAuEv(aulas, st, store) {
  const ev = { ref: aulas, foraAula: new Set(), fora: new Set(), vinc: new Map(), abertos: new Set(), editando: null, novo: null, filtro: "todos", foco: null };
  const info = auInfo(aulas, st, store);
  aulas.forEach((a, ai) => {
    if (info.aulaDup(ai)) ev.foraAula.add(ai);
    (a.topicos || []).forEach((_, ti) => { if (info.assuntoDup(ai, ti)) ev.fora.add(auChave(ai, ti)); });
  });
  const total = aulas.reduce((n, a) => n + (a.topicos || []).length, 0);
  if (total <= 40) aulas.forEach((_, ai) => ev.abertos.add(ai));
  return ev;
}

// Vínculo efetivo de um assunto: o escolhido à mão vence o automático.
function auVinculo(ev, info, ai, ti) {
  const k = auChave(ai, ti);
  if (ev.vinc.has(k)) { const id = ev.vinc.get(k); return { topicoId: id || null, tipo: id ? "manual" : "nenhum" }; }
  return info.previa[ai]?.assuntos[ti] || { topicoId: null, tipo: "sem" };
}

function auEstadoAula(aulas, ev, info, ai) {
  if (ev.foraAula.has(ai)) return "nao";
  const tops = aulas[ai].topicos || [];
  const algumElegivelFora = tops.some((_, ti) => !info.assuntoDup(ai, ti) && ev.fora.has(auChave(ai, ti)));
  return algumElegivelFora ? "misto" : "sim";
}

function auContagem(aulas, ev, info) {
  let na = 0, ns = 0, nl = 0, nsem = 0;
  aulas.forEach((a, ai) => {
    if (ev.foraAula.has(ai) || !auNorm(a.nome)) return;
    na++;
    (a.topicos || []).forEach((t, ti) => {
      if (ev.fora.has(auChave(ai, ti)) || !auNorm(t)) return;
      ns++;
      const v = auVinculo(ev, info, ai, ti);
      if (v.topicoId) nl++; else if (v.tipo !== "fora") nsem++;
    });
  });
  return { na, ns, nl, nsem };
}

function aulasArvoreHTML(est, st, store) {
  const aulas = est.preview;
  const ev = est.ev;
  const info = auInfo(aulas, st, store);
  const nomeTop = (id) => { const t = id && st.topicos.find((x) => x.id === id); return t ? t.nome : ""; };
  const nomeDisc = (id) => (st.disciplinas.find((d) => d.id === id) || {}).nome || "";
  const { na, ns, nl, nsem } = auContagem(aulas, ev, info);
  const alertaAssunto = (ai, ti) => {
    if (!auNorm(aulas[ai].topicos[ti])) return "Assunto vazio";
    const v = auVinculo(ev, info, ai, ti);
    return v.tipo === "parcial" ? "Vínculo incerto" : v.tipo === "sem" ? "Sem tópico" : "";
  };
  const alertaAula = (ai) => (!auNorm(aulas[ai].nome) ? "Aula sem nome" : !(aulas[ai].topicos || []).length ? "Sem assuntos" : "");
  let nAtencao = 0;
  aulas.forEach((a, ai) => { if (ev.foraAula.has(ai)) return; if (alertaAula(ai)) nAtencao++; (a.topicos || []).forEach((_, ti) => { if (!ev.fora.has(auChave(ai, ti)) && alertaAssunto(ai, ti)) nAtencao++; }); });
  const nDup = aulas.filter((_, ai) => info.aulaDup(ai)).length;
  if (ev.filtro === "atencao" && !nAtencao) ev.filtro = "todos";
  if (ev.filtro === "dup" && !nDup) ev.filtro = "todos";
  const filtrando = ev.filtro !== "todos";
  const assuntoVisivel = (ai, ti) => ev.filtro !== "atencao" || (!ev.fora.has(auChave(ai, ti)) && !!alertaAssunto(ai, ti));
  const aulaVisivel = (ai) => ev.filtro === "dup" ? !!info.aulaDup(ai)
    : ev.filtro === "atencao" ? !ev.foraAula.has(ai) && (!!alertaAula(ai) || (aulas[ai].topicos || []).some((_, ti) => assuntoVisivel(ai, ti)))
    : true;
  const ed = ev.editando;

  const filtro = (f, rot, qtd, cls = "") => `<button type="button" class="pv-filtro${ev.filtro === f ? " on" : ""} ${cls}" data-action="au-filtro" data-f="${f}" aria-pressed="${ev.filtro === f}">${rot} <span class="pv-mono">${qtd}</span></button>`;
  const check = (sel, action, attrs, rotulo) => `<button type="button" class="pv-check${sel === "sim" ? " on" : sel === "misto" ? " on is-misto" : ""}" role="checkbox" aria-checked="${sel === "sim" ? "true" : sel === "misto" ? "mixed" : "false"}" aria-label="${esc(rotulo)}" data-action="${action}" ${attrs}>${sel === "sim" ? icone("check") : sel === "misto" ? icone("minus") : ""}</button>`;
  const editor = (valor, rotulo) => `<div class="pv-arv-editor"><input class="pv-inp" data-ed-campo value="${esc(valor)}" aria-label="${esc(rotulo)}" />
      <div class="pv-editor-acoes"><button type="button" class="btn btn-ghost btn-sm" data-action="au-cancelar">Cancelar</button><button type="button" class="btn btn-soft btn-sm" data-action="au-concluir">${icone("check")} Concluir</button></div></div>`;
  const vinculoHTML = (ai, ti, assunto) => {
    const v = auVinculo(ev, info, ai, ti);
    if (v.tipo === "fora") return `<span class="pv-chip" data-tip="A disciplina destas aulas está fora do seu edital: nada é vinculado.">fora do edital</span>`;
    const rot = v.topicoId ? `${icone("link")} ${esc(nomeTop(v.topicoId))}` : v.tipo === "nenhum" ? "sem vínculo (escolhido)" : "sem tópico";
    const cls = v.tipo === "exato" || v.tipo === "manual" ? " is-ligado" : v.tipo === "parcial" ? " is-incerto" : v.tipo === "nenhum" ? "" : " is-sem";
    const dica = v.tipo === "parcial" ? "Casou por parte do nome: confira ou escolha outro tópico." : v.tipo === "sem" ? "Nenhum tópico do edital com esse nome. Escolha um existente, ou deixe sem vínculo." : "Trocar o tópico ligado a este assunto";
    // O nome acessível COMEÇA pelo texto visível (quem usa comando de voz diz o que vê).
    const visivel = v.topicoId ? `${nomeTop(v.topicoId)}${v.tipo === "parcial" ? " · incerto" : ""}` : v.tipo === "nenhum" ? "sem vínculo (escolhido)" : "sem tópico";
    return `<button type="button" class="pv-chip pv-chip-acao${cls}" data-action="au-vinc" data-a="${ai}" data-t="${ti}" aria-label="${esc(visivel)}: tópico ligado ao assunto ${esc(assunto)}; trocar" data-tip="${esc(dica)}">${rot}${v.tipo === "parcial" ? " · incerto" : ""} ${icone("chevron-down")}</button>`;
  };

  const aulaHTML = (a, ai, multiDisc) => {
    if (!aulaVisivel(ai)) return "";
    const tops = a.topicos || [];
    const sel = auEstadoAula(aulas, ev, info, ai);
    const aberto = filtrando || ev.abertos.has(ai);
    const nome = String(a.nome || "").trim();
    const dup = info.aulaDup(ai);
    const alerta = alertaAula(ai);
    const dentro = sel === "nao" ? 0 : tops.filter((_, ti) => !ev.fora.has(auChave(ai, ti))).length;
    const ligados = sel === "nao" ? 0 : tops.filter((_, ti) => !ev.fora.has(auChave(ai, ti)) && auVinculo(ev, info, ai, ti).topicoId).length;
    const assuntoHTML = (t, ti) => {
      if (!assuntoVisivel(ai, ti)) return "";
      const k = auChave(ai, ti);
      const inc = sel !== "nao" && !ev.fora.has(k);
      const txt = String(t || "").trim();
      const rep = info.assuntoDup(ai, ti);
      if (ed && ed.a === ai && ed.t === ti) return `<li class="pv-arv-top is-editando">${check(inc ? "sim" : "nao", "au-inc-assunto", `data-a="${ai}" data-t="${ti}"`, `Incluir assunto: ${txt || "(vazio)"}`)}<div class="pv-arv-top-corpo">${editor(txt, "Assunto")}</div></li>`;
      const al = inc ? alertaAssunto(ai, ti) : "";
      return `<li class="pv-arv-top${inc ? "" : " is-fora"}${al && al !== "Vínculo incerto" && al !== "Sem tópico" ? " is-alerta" : ""}">
          ${check(inc ? "sim" : "nao", "au-inc-assunto", `data-a="${ai}" data-t="${ti}"`, `Incluir assunto: ${txt || "(vazio)"}`)}
          <div class="pv-arv-top-corpo">
            <span class="pv-arv-top-txt">${txt ? esc(txt) : '<span class="pv-muted">(assunto vazio)</span>'}</span>
            ${txt ? vinculoHTML(ai, ti, txt) : ""}
            ${rep ? `<span class="pv-chip is-dup">${icone("copy")} ${esc(rep)}</span>` : ""}
          </div>
          <button type="button" class="pv-ico" data-action="au-editar" data-a="${ai}" data-t="${ti}" aria-label="Editar assunto: ${esc(txt || "(vazio)")}" data-tip="Editar">${icone("pencil-line")}</button>
        </li>`;
    };
    const discAula = info.previa[ai]?.disciplinaId;
    return `<section class="pv-arv-disc pv-arv-aula${sel === "nao" ? " is-fora" : ""}${alerta && alerta !== "Sem assuntos" ? " is-alerta" : ""}">
        <div class="pv-arv-cab">
          ${check(sel, "au-inc-aula", `data-a="${ai}"`, `Incluir a aula ${nome || "(sem nome)"} e os assuntos dela`)}
          ${ed && ed.a === ai && ed.t === -1
            ? `<div class="pv-arv-top-corpo">${editor(nome, "Nome da aula")}</div>`
            : `<button type="button" class="pv-arv-toggle" data-action="au-abrir" data-a="${ai}" aria-expanded="${aberto}" aria-controls="au-tops-${ai}"${filtrando ? " disabled" : ""}>
                ${icone("chevron-right")}
                <span class="pv-arv-nome">${nome ? esc(nome) : '<span class="pv-muted">(aula sem nome)</span>'}</span>
                <span class="pv-arv-conta">${tops.length ? `${plural(dentro, "assunto", "assuntos")} · ${ligados} ${ligados === 1 ? "ligado" : "ligados"}` : "sem assuntos"}</span>
              </button>
              ${dup ? `<span class="pv-chip is-dup">${icone("copy")} ${esc(dup)}</span>` : ""}
              ${alerta ? `<span class="pv-alerta-tag">${icone("triangle-alert")} ${esc(alerta)}</span>` : ""}
              ${multiDisc ? `<button type="button" class="pv-chip pv-chip-acao" data-action="au-disc-aula" data-a="${ai}" aria-label="${esc(nomeDisc(discAula) || a.disciplina || "Sem disciplina")}: disciplina da aula ${esc(nome)}; trocar">${esc(nomeDisc(discAula) || a.disciplina || "Sem disciplina")} ${icone("chevron-down")}</button>` : ""}
              <button type="button" class="pv-ico" data-action="au-editar" data-a="${ai}" data-t="-1" aria-label="Renomear aula ${esc(nome || "(sem nome)")}" data-tip="Renomear">${icone("pencil-line")}</button>`}
        </div>
        <ul class="pv-arv-tops" id="au-tops-${ai}"${aberto ? "" : " hidden"}>
          ${tops.map(assuntoHTML).join("")}
          ${filtrando ? "" : `<li class="pv-arv-add"><button type="button" class="lnk pv-lnk" data-action="au-add-assunto" data-a="${ai}">Adicionar assunto</button></li>`}
        </ul>
      </section>`;
  };

  // Agrupa pela disciplina (organiza; não se marca). Um grupo = um cabeçalho com «Trocar».
  const grupos = new Map();
  aulas.forEach((a, ai) => {
    const p = info.previa[ai] || {};
    const chave = auGrupoChave(info, aulas, ai);
    if (!grupos.has(chave)) grupos.set(chave, { rotulo: p.disciplinaId ? nomeDisc(p.disciplinaId) : p.foraDoEdital ? `${a.disciplina} (fora do edital)` : "Sem disciplina", fora: !!p.foraDoEdital, sem: !p.disciplinaId && !p.foraDoEdital, idx: [] });
    grupos.get(chave).idx.push(ai);
  });
  const multiDisc = grupos.size > 1;
  const corpo = [...grupos.values()].map((g) => {
    const html = g.idx.map((ai) => aulaHTML(aulas[ai], ai, multiDisc)).join("");
    if (!html) return "";
    return `<div class="pv-arv-grupo">
        <div class="pv-grupo-cab"><span>${icone("book-open")} ${esc(g.rotulo)}</span><span class="pv-grupo-resumo">${plural(g.idx.length, "aula", "aulas")}</span>
          <button type="button" class="lnk pv-lnk" data-action="au-disc-grupo" data-a="${g.idx[0]}" data-tip="A disciplina limita com quais tópicos os assuntos podem ser ligados.">Trocar disciplina</button></div>
        ${g.sem ? `<p class="pv-legenda is-aviso">${icone("triangle-alert")}<span>Sem disciplina, os assuntos são procurados no edital inteiro.</span></p>` : g.fora ? `<p class="pv-legenda">${icone("info")}<span>Fora do edital: as aulas entram no plano, sem vínculo com tópico.</span></p>` : ""}
        ${html}
      </div>`;
  }).join("") || `<p class="pv-vazio">Nada neste filtro.</p>`;

  const cab = `<div class="pv-cab">
      <div class="pv-resumo">
        <span class="pv-total"><b class="pv-mono">${aulas.length}</b> ${aulas.length === 1 ? "aula" : "aulas"}</span>
        <span class="pv-sep">·</span><span><b class="pv-mono">${ns}</b> ${ns === 1 ? "assunto" : "assuntos"}</span>
        <span class="pv-sep">·</span><span><b class="pv-mono">${nl}</b> ligados a tópicos</span>
        ${nsem ? `<span class="pv-sep">·</span><span class="pv-atencao-txt">${nsem} sem tópico</span>` : ""}
      </div>
      <div class="pv-barra">
        ${filtro("todos", "Todas", aulas.length)}
        ${nAtencao ? filtro("atencao", "Atenção", nAtencao, "is-alerta") : ""}
        ${nDup ? filtro("dup", "Já no plano", nDup) : ""}
        <span class="pv-sp"></span>
        ${filtrando ? "" : `<button type="button" class="lnk pv-lnk" data-action="au-expandir">Expandir tudo</button><button type="button" class="lnk pv-lnk" data-action="au-recolher">Recolher tudo</button>`}
        <button type="button" class="lnk pv-lnk" data-action="au-todas">Marcar todas</button>
        <button type="button" class="lnk pv-lnk" data-action="au-nenhuma">Nenhuma</button>
      </div>
      <p class="pv-legenda">${icone("info")}<span>Marcar a aula inclui os assuntos dela. Ligar um assunto a um tópico é à parte: só liga ao que já existe no edital. Nenhum tópico é criado.</span></p>
    </div>`;
  const rotulo = na ? `Adicionar ${plural(na, "aula", "aulas")}${ns ? ` e ${plural(ns, "assunto", "assuntos")} (${nl} ${nl === 1 ? "ligado" : "ligados"})` : ""}` : "Adicionar";
  const pe = `<div class="pv-pe">
      <button type="button" class="btn btn-ghost" data-action="voltar-aulas" data-tip-pos="cima-esq" data-tip="Volta ao texto para corrigir e revisar de novo.">${icone("arrow-left")} Voltar</button>
      <span class="pv-sp"></span>
      <button type="button" class="btn btn-ghost pv-descartar" data-action="descartar-aulas">Descartar</button>
      <button type="button" class="btn btn-primary" data-action="aceitar-aulas" ${na ? "" : "disabled"}>${esc(rotulo)}</button>
    </div>`;
  return `<div class="pv-shell pv-arv${est.inline ? " pv-shell--inline" : ""}">${cab}${na ? "" : `<p class="pv-aviso-vazio">Nenhuma aula incluída.</p>`}<div class="pv-arv-lista">${corpo}</div>${pe}</div>`;
}

function auSalvarEdicao(corpo, est, cancelar = false) {
  const ev = est.ev;
  const ed = ev && ev.editando;
  if (!ed) return;
  const campo = corpo.querySelector("[data-ed-campo]");
  const aula = est.preview[ed.a];
  if (!cancelar && campo && aula) {
    const v = campo.value.replace(/\s+/g, " ").trim();
    if (ed.t === -1) aula.nome = v; else aula.topicos[ed.t] = v;
  }
  if (ev.novo && ev.novo.a === ed.a && ev.novo.t === ed.t && aula && ed.t >= 0 && !String(aula.topicos[ed.t] || "").trim() && ed.t === aula.topicos.length - 1) aula.topicos.pop();
  ev.novo = null;
  ev.editando = null;
}

// Estrutura para gravar: só o incluído, com os vínculos escolhidos alinhados aos assuntos.
function aulasEstruturaIncluida(est) {
  const ev = est.ev;
  return est.preview
    .map((a, ai) => {
      if (ev.foraAula.has(ai)) return null;
      const topicos = [], vinculos = [];
      (a.topicos || []).forEach((t, ti) => {
        const k = auChave(ai, ti);
        if (ev.fora.has(k) || !String(t || "").trim()) return;
        topicos.push(String(t).trim());
        vinculos.push(ev.vinc.has(k) ? ev.vinc.get(k) || "" : undefined);
      });
      return { nome: String(a.nome || "").trim(), topicos, vinculos, disciplina: a.disciplina || null };
    })
    .filter((a) => a && a.nome);
}

// Ações da árvore (janela ou tela). `est` = { preview, ev, inline? }.
function aulasArvoreAcoes({ est, corpo, rerender, store }) {
  const ev = () => est.ev;
  const aa = (el) => +el.getAttribute("data-a");
  const tt = (el) => +el.getAttribute("data-t");
  const sel = (acao, a, t) => `[data-action="${acao}"][data-a="${a}"]${t === undefined ? "" : `[data-t="${t}"]`}`;
  const info = () => auInfo(est.preview, store.get(), store);
  const salvar = () => auSalvarEdicao(corpo, est);
  const incluirAula = (ai, sim) => {
    const i = info();
    if (sim) {
      ev().foraAula.delete(ai);
      (est.preview[ai].topicos || []).forEach((_, ti) => { if (!i.assuntoDup(ai, ti)) ev().fora.delete(auChave(ai, ti)); });
    } else ev().foraAula.add(ai);
  };
  const escolherDisciplina = async (titulo, atual) => {
    const st = store.get();
    const v = await escolher(titulo, [...st.disciplinas.map((d) => ({ label: d.nome, value: d.nome })), { label: "Outra (fora do meu edital)…", value: "__outra" }]);
    if (v === null || v === undefined) return null;
    if (v === "__outra") { const n = await pedirTexto("Nome da disciplina (fora do edital: as aulas entram sem vínculo)", { valor: atual || "", rotuloOk: "Usar" }); return n && n.trim() ? n.trim() : null; }
    return v;
  };
  return {
    "au-inc-aula": (el) => { salvar(); const ai = aa(el); incluirAula(ai, auEstadoAula(est.preview, ev(), info(), ai) === "nao"); ev().foco = sel("au-inc-aula", ai); rerender(); },
    "au-inc-assunto": (el) => {
      salvar();
      const ai = aa(el), k = auChave(ai, tt(el));
      if (ev().foraAula.has(ai)) { ev().foraAula.delete(ai); (est.preview[ai].topicos || []).forEach((_, ti) => ev().fora.add(auChave(ai, ti))); ev().fora.delete(k); }
      else if (ev().fora.has(k)) ev().fora.delete(k); else ev().fora.add(k);
      ev().foco = sel("au-inc-assunto", ai, tt(el));
      rerender();
    },
    "au-abrir": (el) => { const ai = aa(el); if (ev().abertos.has(ai)) ev().abertos.delete(ai); else ev().abertos.add(ai); ev().foco = sel("au-abrir", ai); rerender(); },
    "au-expandir": () => { est.preview.forEach((_, ai) => ev().abertos.add(ai)); ev().foco = '[data-action="au-expandir"]'; rerender(); },
    "au-recolher": () => { ev().abertos.clear(); ev().foco = '[data-action="au-recolher"]'; rerender(); },
    "au-todas": () => { salvar(); const i = info(); est.preview.forEach((_, ai) => { if (!i.aulaDup(ai)) incluirAula(ai, true); }); ev().foco = '[data-action="au-todas"]'; rerender(); },
    "au-nenhuma": () => { salvar(); est.preview.forEach((_, ai) => incluirAula(ai, false)); ev().foco = '[data-action="au-nenhuma"]'; rerender(); },
    "au-filtro": (el) => { salvar(); ev().filtro = el.dataset.f; ev().foco = `[data-action="au-filtro"][data-f="${el.dataset.f}"]`; rerender(); },
    "au-editar": (el) => { salvar(); ev().editando = { a: aa(el), t: tt(el) }; if (tt(el) >= 0) ev().abertos.add(aa(el)); rerender(); },
    "au-concluir": () => { const ed = ev().editando; salvar(); if (ed) ev().foco = sel("au-editar", ed.a, ed.t); rerender(); },
    "au-cancelar": () => { const ed = ev().editando; auSalvarEdicao(corpo, est, true); if (ed) ev().foco = sel("au-editar", ed.a, ed.t); rerender(); },
    "au-add-assunto": (el) => {
      salvar();
      const ai = aa(el);
      est.preview[ai].topicos = est.preview[ai].topicos || [];
      est.preview[ai].topicos.push("");
      const ti = est.preview[ai].topicos.length - 1;
      ev().abertos.add(ai); ev().editando = { a: ai, t: ti }; ev().novo = { a: ai, t: ti };
      rerender();
    },
    // Vincular é escolher um tópico EXISTENTE (ou nenhum) — não cria tópico.
    "au-vinc": async (el) => {
      salvar();
      const ai = aa(el), ti = tt(el), st = store.get();
      const atual = auVinculo(ev(), info(), ai, ti).topicoId || "";
      const v = await escolherTopico(st, `Ligar “${String(est.preview[ai].topicos[ti] || "").slice(0, 60)}” a qual tópico?`, { atual });
      if (v === null || v === undefined) return;
      ev().vinc.set(auChave(ai, ti), v || "");
      ev().foco = sel("au-vinc", ai, ti);
      rerender();
    },
    "au-disc-aula": async (el) => {
      salvar();
      const ai = aa(el);
      const v = await escolherDisciplina("Disciplina desta aula", est.preview[ai].disciplina);
      if (v === null) return;
      est.preview[ai].disciplina = v;
      ev().foco = sel("au-disc-aula", ai);
      rerender();
    },
    "au-disc-grupo": async (el) => {
      salvar();
      const ai = aa(el), i = info();
      const chave = auGrupoChave(i, est.preview, ai);
      const v = await escolherDisciplina("Disciplina destas aulas", est.preview[ai].disciplina);
      if (v === null) return;
      est.preview.forEach((a, k) => { if (auGrupoChave(i, est.preview, k) === chave) a.disciplina = v; });
      rerender();
    },
  };
}

// Liga o campo em edição (Enter conclui, Esc cancela) e devolve o foco depois do redesenho.
function ligarAulasArvore(corpo, est) {
  const campo = corpo.querySelector("[data-ed-campo]");
  if (campo) {
    campo.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); corpo.querySelector('[data-action="au-concluir"]')?.click(); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); corpo.querySelector('[data-action="au-cancelar"]')?.click(); }
    });
    campo.focus();
  } else if (est.ev && est.ev.foco) corpo.querySelector(est.ev.foco)?.focus({ preventScroll: true });
  if (est.ev) est.ev.foco = null;
}

// Campo unificado de "Adicionar aulas": toggle Acrescentar × Atualizar + campo (colar/importar).
// E7: sem título repetido; sem plano ainda, «Atualizar grade» não existe (a opção indisponível some) e a
// janela se chama «Trazer a grade do cursinho», como o botão que a abre. Lendo um PDF, a caixa vira um
// esqueleto (N31).
function aulasAddInputHTML(estado, semAulas = false) {
  const atualizar = !semAulas && estado.modo === "atualizar";
  return `<div class="card cursinho-card">
    ${semAulas ? "" : `<div class="seg seg-sm u-mb-12" role="group" aria-label="Como trazer as aulas">
      <button type="button" class="${!atualizar ? "on" : ""}" aria-pressed="${!atualizar}" data-action="aulas-modo" data-modo="acrescentar" data-tip="Acrescenta as aulas trazidas às que já existem.">Acrescentar</button>
      <button type="button" class="${atualizar ? "on" : ""}" aria-pressed="${atualizar}" data-action="aulas-modo" data-modo="atualizar" data-tip="Compara a grade nova com a atual (o que entrou, saiu, renomeou) e preserva os seus ajustes.">Atualizar grade</button>
    </div>`}
    <p class="muted small u-m-0 u-mb-8">${atualizar ? "Traga a nova grade: o app compara com a atual e mostra o que entrou, saiu e mudou de nome, preservando os seus ajustes." : "Traga a divisão de aulas: uma aula por bloco, com os assuntos que ela cobre."} ${ajudaMapaHTML()}</p>
    <label class="btn btn-ghost btn-sm btn-file u-mb-8" data-tip="${dicaArquivo("PDF ou .txt. Pode arrastar aqui.")}"${estado.lendo ? " hidden" : ""}>${icone("paperclip")} Importar arquivo<input id="aulas-file" type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" hidden /></label>
    ${estado.lendo ? `<div class="aulas-lendo">${skeletonDoc(5, { titulo: false })}<p class="muted small u-m-0">${esc(estado.lendo)}</p></div>` : `<textarea id="aulas-texto" rows="7" placeholder="${esc(atualizar ? "nova grade do cursinho…" : EXEMPLO_AULAS)}">${esc(estado.texto || "")}</textarea>`}
    <div class="form-acoes"><button class="btn btn-ghost" data-action="aulas-add-cancelar">Cancelar</button><button class="btn btn-primary" data-action="aulas-add-continuar"${estado.lendo ? " disabled" : ""}>${atualizar ? "Conferir o que mudou" : "Revisar"}</button></div>
  </div>`;
}

// Cursos do cursinho que não são disciplina do edital: uma linha por curso, com a distribuição
// real dos vínculos à vista, para a escolha ser informada e não palpite.
function abrirMapearCursos(app) {
  const { store } = app;
  const escolha = new Map(); // curso → disciplinaId ("" = transversal); começa na disciplina com mais vínculos
  const render = () => {
    const cursos = store.cursosDoPlanoNaoMapeados();
    const st = store.get();
    if (!cursos.length) return `<p class="muted">Nenhum curso pendente: todos já correspondem a uma disciplina do seu edital ou foram marcados como transversais.</p>`;
    return `<p class="muted small u-mt-0">Estes cursos do seu cursinho <b>não são disciplinas do seu edital</b>, então o app não tem régua para conferir os vínculos deles: é por aí que sobra vínculo cruzado depois de "Revisar vínculos". Ligue cada um à disciplina correspondente, ou marque como <b>transversal</b> se ele cobre várias de verdade.</p>
      ${cursos.map((c) => `<div class="card cursinho-card mapa-curso">
        <div class="plano-h"><h3 class="u-m-0">${esc(c.curso)}</h3><span class="muted small">${plural(c.aulas, "aula", "aulas")} · ${plural(c.vinculos, "vínculo", "vínculos")}</span></div>
        <p class="muted small u-m-0 u-mb-8">${c.porDisciplina.length ? `Hoje os vínculos apontam para: ${c.porDisciplina.map((d) => `<b>${esc(d.nome)}</b> (${d.n})`).join(" · ")}` : "Ainda sem vínculo nenhum."}</p>
        ${(() => {
          if (!escolha.has(c.curso)) escolha.set(c.curso, c.porDisciplina.length ? c.porDisciplina[0].id : "");
          const v = escolha.get(c.curso), dsel = st.disciplinas.find((d) => d.id === v);
          return campoEscolhaHTML({ acao: "mapa-curso-escolher", texto: `Ligar a: ${dsel ? dsel.nome : "Transversal"}`, dados: { curso: c.curso } });
        })()}
        <div class="form-acoes"><button class="btn btn-soft btn-sm" data-action="mapa-curso-aplicar" data-curso="${esc(c.curso)}">Aplicar a estas ${plural(c.aulas, "aula", "aulas")}</button></div>
      </div>`).join("")}`;
  };
  const j = abrirJanela({ titulo: "Mapear cursos fora do edital", corpoHTML: render() });
  const corpo = j.overlay.querySelector(".mm-corpo");
  bindActions(corpo, {
    "mapa-curso-escolher": async (el) => {
      const curso = el.getAttribute("data-curso");
      const v = await escolher(`Ligar “${curso}” a qual disciplina?`, [...store.get().disciplinas.map((d) => ({ value: d.id, label: d.nome, cls: escolha.get(curso) === d.id ? "btn-soft" : "btn-ghost" })), { value: "__transversal", label: "Transversal (não conferir os vínculos)", cls: escolha.get(curso) === "" ? "btn-soft" : "btn-ghost" }]);
      if (v == null) return;
      escolha.set(curso, v === "__transversal" ? "" : v);
      corpo.innerHTML = render();
    },
    "mapa-curso-aplicar": (el) => {
      const curso = el.getAttribute("data-curso");
      const discId = escolha.get(curso) || "";
      const n = store.mapearCursoDoPlano(curso, discId || null);
      const dn = (store.get().disciplinas.find((d) => d.id === discId) || {}).nome;
      toast(discId ? `${plural(n, "aula ligada", "aulas ligadas")} a ${dn}.` : `“${curso}” marcado como transversal.`);
      corpo.innerHTML = render();
      app.refresh();
    },
  });
}


// Adicionar aulas UNIFICADO: um modal com toggle Acrescentar (parse→preview→cria) ou Atualizar
// (parse→diff→aplica). Substitui os antigos "Colar mais aulas" e "Atualizar grade".
function abrirAdicionarAulas(app, modoInicial = "acrescentar") {
  const { store } = app;
  const semAulas = !(store.get().aulas || []).length;
  const estado = { modo: semAulas ? "acrescentar" : modoInicial, texto: "", preview: null, diff: null, lendo: "" };
  abrirJanelaFluxo({
    titulo: semAulas ? "Trazer a grade do cursinho" : "Adicionar aulas",
    tamanho: "md",
    semTelaCheia: true,
    render: (corpo, { rerender }) => {
      corpo.closest(".mm-modal")?.classList.toggle("mm-modal--pv", !!estado.preview);
      if (estado.preview) {
        if (!estado.ev || estado.ev.ref !== estado.preview) estado.ev = novoAuEv(estado.preview, store.get(), store);
        corpo.innerHTML = aulasArvoreHTML(estado, store.get(), store);
        ligarAulasArvore(corpo, estado);
        return;
      }
      if (estado.diff) {
        corpo.closest(".mm-modal")?.classList.add("mm-modal--pv");
        if (!estado.dItens) { estado.dItens = itensDiffAulas(estado.diff, store.get()); estado.dPv = novoPv(); }
        corpo.innerHTML = pvHTML(estado.dItens, estado.dPv, adDiffAulas(estado.dItens), { voltar: "aulas-cancelar-diff", descartar: "descartar-aulas", aceitar: "aulas-aplicar-diff" });
        return;
      }
      corpo.innerHTML = aulasAddInputHTML(estado, semAulas);
      const aulasFile = corpo.querySelector("#aulas-file");
      if (!aulasFile) return;
      ligarDropZone(aulasFile);
      aulasFile.addEventListener("change", async (e) => {
        const f = e.target.files && e.target.files[0]; if (!f) return;
        estado.texto = corpo.querySelector("#aulas-texto")?.value ?? estado.texto;
        estado.lendo = `Lendo ${f.name}…`; rerender();
        try { await lerAulas(f); } finally { if (estado.lendo) { estado.lendo = ""; rerender(); } }
      });
      async function lerAulas(f) {
        const cfg = store.get().config;
        const ehPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name || "");
        // Acrescentar lê a apostila direto: primeiro o sumário por pdf.js (offline, sem cota,
        // sem teto de tamanho), e só depois a IA. Atualizar continua sendo por texto.
        if (estado.modo === "acrescentar" && ehPdf) {
          const fim = toastCarregando("Lendo o sumário da apostila…");
          let aulas = [];
          try {
            const { paginas, numPaginas } = await extrairPdfPaginas(f, { ate: 20 });
            const disciplina = disciplinaDoNomeDeArquivo(f.name);
            aulas = aulasDoSumario(paginas, { disciplina, numPaginas });
            if (aulas.length < 2 && store.iaDisponivel()) aulas = await store.aulasDoSumarioVisao(f, { disciplina, paginas, numPaginas });
          } catch (err) { try { console.error(err); } catch (_) {} }
          finally { fim(); }
          if (aulas.length >= 2) { estado.preview = aulas; estado.lendo = ""; toast(`${plural(aulas.length, "aula lida", "aulas lidas")} do sumário. Revise e monte o plano.`, "ok"); rerender(); return; }
        }
        // Acrescentar aceita a leitura rica por IA do PDF (aulas + assuntos direto); atualizar só texto.
        if (estado.modo === "acrescentar" && store.iaDisponivel() && cfg.iaProvider === "gemini" && ehPdf && f.size <= 14 * 1024 * 1024) {
          const fim = toastCarregando("Lendo o plano do cursinho com a IA… (pode levar 1 a 2 min)");
          try {
            const aulas = await store.estruturarAulasDePDF(await arquivoParaBase64(f), f.type || "application/pdf");
            if (aulas && aulas.length) { estado.preview = aulas; estado.lendo = ""; toast(`${plural(aulas.length, "aula lida", "aulas lidas")} pela IA. Revise e monte o plano.`, "ok"); rerender(); return; }
          } catch (_) { /* segue para a leitura do texto, sem IA */ }
          finally { fim(); }
        }
        const fim = toastCarregando("Lendo o arquivo…");
        try { const texto = await lerArquivoTexto(f, cfg, ""); estado.texto = texto || ""; toast(texto && texto.trim() ? "Texto carregado." : (ehPdf ? msgPdfImagem(cfg) : "Sem texto reconhecido. Cole manualmente."), texto && texto.trim() ? "ok" : "erro"); }
        catch (_) { toast("Não consegui ler o arquivo. Cole o texto.", "erro"); }
        finally { fim(); }
      }
    },
    handlers: ({ rerender, fechar, corpo }) => ({
      ...aulasArvoreAcoes({ est: estado, corpo, rerender, store }),
      ...pvAcoes({ get: () => (estado.diff && estado.dItens ? { itens: estado.dItens, pv: estado.dPv, ad: adDiffAulas(estado.dItens) } : null), rerender, corpo }),
      "aulas-modo": (el) => { const ta = corpo.querySelector("#aulas-texto"); if (ta) estado.texto = ta.value; estado.modo = el.getAttribute("data-modo"); rerender(); },
      "aulas-add-cancelar": () => fechar(),
      "aulas-add-continuar": () => {
        const texto = corpo.querySelector("#aulas-texto").value;
        if (!texto.trim()) return toast("Traga a divisão de aulas.", "erro");
        estado.texto = texto;
        if (estado.modo === "atualizar") {
          const diff = store.diffAulasCursinho(parseAulas(texto, store.get().disciplinas));
          if (!diff.novas.length && !diff.removidas.length) { fechar(); return toast("Nenhuma diferença em relação à grade atual.", "ok"); }
          estado.diff = diff; estado.dItens = null; rerender();
        } else {
          const estrutura = parseAulas(texto, store.get().disciplinas).map((a) => ({ nome: a.nome || "", topicos: [...(a.topicos || [])], disciplina: a.disciplina || null }));
          if (!estrutura.length) return toast("Não reconheci aulas no texto.", "erro");
          estado.preview = estrutura; rerender();
        }
      },
      // Preview (acrescentar)
      "voltar-aulas": () => { estado.preview = null; rerender(); },
      "descartar-aulas": () => fechar(),
      "aceitar-aulas": () => {
        auSalvarEdicao(corpo, estado);
        const estrutura = aulasEstruturaIncluida(estado); // só o incluído, com os vínculos escolhidos
        if (!estrutura.length) return toast("Nenhuma aula incluída para criar.", "erro");
        const r = store.importarAulasCursinho(estrutura);
        toast(r.criadas ? `${plural(r.criadas, "aula criada", "aulas criadas")}.${r.naoCasados.length ? ` ${plural(r.naoCasados.length, "assunto não casou", "assuntos não casaram")} com seus tópicos.` : ""}` : "Não reconheci aulas.", r.criadas ? "ok" : "erro");
        fechar(); app.refresh();
      },
      // Diff (atualizar)
      "aulas-cancelar-diff": () => { estado.diff = null; estado.dItens = null; estado.dPv = null; corpo.closest(".mm-modal")?.classList.remove("mm-modal--pv"); rerender(); },
      "aulas-aplicar-diff": () => {
        if (!estado.diff || !estado.dItens) return;
        const dec = decisaoDiffAulas(estado.dItens, estado.dPv);
        const r = store.aplicarAulasDiff(estado.diff, dec.renomearIds, dec.removerIds, dec.novasIncluidas);
        toast(`Grade atualizada: ${plural(r.add, "nova", "novas")}, ${plural(r.rem, "removida", "removidas")}${r.ren ? `, ${plural(r.ren, "renomeação", "renomeações")}` : ""}.`);
        fechar(); app.refresh();
      },
    }),
  });
}

// ===== Sub-fluxos SECUNDÁRIOS do Edital em janela modal =====

export function abrirAnexarLink(app, topicoId) {
  const { store } = app;
  abrirJanela({
    titulo: "Anexar link",
    tamanho: "sm",
    corpoHTML: `
      <p class="muted small u-m-0 u-mb-8">Videoaula, PDF, caderno de questões… O link fica guardado no <b>dossiê</b> do tópico. O título é opcional: sem ele, usamos o nome do site.</p>
      <div class="form-inline-mini"><input id="lnk-url" type="url" placeholder="https://… (obrigatório)" /></div>
      <div class="form-inline-mini"><input id="lnk-titulo" type="text" placeholder="Título (opcional)" /></div>
      <div class="form-acoes">
        <button class="btn btn-ghost" data-action="lnk-cancelar">Cancelar</button>
        <button class="btn btn-primary" data-action="lnk-anexar">Anexar</button>
      </div>`,
    aoMontar: (overlay, fechar) => {
      const corpo = overlay.querySelector(".mm-corpo");
      bindActions(corpo, {
        "lnk-cancelar": () => fechar(),
        "lnk-anexar": () => {
          const url = (corpo.querySelector("#lnk-url")?.value || "").trim();
          if (!url) return toast("Informe a URL do link.", "erro");
          let titulo = (corpo.querySelector("#lnk-titulo")?.value || "").trim();
          if (!titulo) {
            try { titulo = new URL(url).hostname.replace(/^www\./, ""); } catch { titulo = ""; }
          }
          store.addLinkTopico(topicoId, { titulo, url });
          toast("Link anexado ao tópico.");
          fechar();
          app.refresh();
        },
      });
    },
  });
}

// ---- Tópicos SEM CLASSIFICAÇÃO (v0.29) ----
// A4 (Frente 73): o texto de cada botão vai num <span>. No celular o botão vira inline-flex, e
// «Marcar», o <b> e «por disciplina» viravam itens soltos, sem os espaços («MarcarNão caipor»).
// Linha discreta acima da estrutura: quantos estão sem relevância e dois caminhos, os dois
// opcionais e revisáveis: sugerir (proposta que você confere e aplica) e marcar «Não cai» em
// lote. Nada é classificado sozinho.
// Revisão em lote OPCIONAL: os sem classificação, por disciplina (grupos recolhidos), todos
// DESMARCADOS no início. Só o que você marcar vira «Não cai»; o resto continua sem classificação.
function abrirRevisarSemClass(app) {
  const { store } = app;
  const st = store.get();
  const discNome = new Map(st.disciplinas.map((d, i) => [d.id, { nome: d.nome, ordem: String(i).padStart(4, "0") }]));
  const itens = store.topicosSemClassificacao().map((t) => ({ id: t.id, nome: t.nome, disc: discNome.get(t.disciplinaId) || { nome: "Sem disciplina", ordem: "9999" } }));
  if (!itens.length) return toast("Nenhum tópico sem classificação.");
  const pv = novoPv();
  const ad = {
    singular: "tópico", plural: "tópicos", verbo: "Marcar", masc: true,
    titulo: (x) => x.nome,
    atencao: () => "",
    alertaNaLinha: false,
    semFiltroAtencao: true,
    foraInicial: () => true, // nada vem marcado: «Não cai» é decisão sua
    grupo: (x) => ({ chave: x.disc.nome, rotulo: x.disc.nome, ordem: x.disc.ordem }),
    grupoRecolhivel: true,
    semAvisoVazio: true,
    semMarcarTodas: true, // com centenas de tópicos, marcar tudo como «Não cai» seria fácil demais
    rotuloDescartar: "Fechar",
    resumoGrupo: (incl, todos) => (incl.length ? `${incl.length} de ${todos.length}` : `${todos.length}`),
    legenda: () => "Marque só o que você sabe que não cai na sua prova. O que ficar desmarcado continua sem classificação, e você pode mudar qualquer tópico depois, na pílula de relevância.",
    rotuloPe: (n) => (n ? `Marcar ${plural(n, "tópico", "tópicos")} como Não cai` : "Marcar como Não cai"),
    linha: (x, i, { modo }) => pvTexto(esc(x.nome), i, modo),
    editor: null,
  };
  abrirJanelaFluxo({
    titulo: "Classificar por disciplina",
    tamanho: "md",
    semTelaCheia: true,
    render: (corpo) => {
      corpo.closest(".mm-modal")?.classList.add("mm-modal--pv");
      corpo.innerHTML = pvHTML(itens, pv, ad, { descartar: "semclass-fechar", aceitar: "semclass-aplicar" });
    },
    handlers: ({ rerender, fechar, corpo }) => ({
      ...pvAcoes({ get: () => ({ itens, pv, ad }), rerender, corpo }),
      "semclass-fechar": () => fechar(),
      "semclass-aplicar": () => {
        const ids = itens.filter((_, i) => !pv.fora.has(i)).map((x) => x.id);
        if (!ids.length) return toast("Marque ao menos um tópico.", "erro");
        const n = store.marcarNaoCaiEmLote(ids);
        toast(`${plural(n, "tópico marcado", "tópicos marcados")} como Não cai.`);
        fechar();
        app.refresh();
      },
    }),
  });
}

// «Comparar com o edital oficial» (o nome do menu, N11): colar edital → cobertura/lacunas → revalidar/diff.
const OFICIAL_INFO = "É só uma conferência: não muda a sua estrutura. O casamento é pelo nome e pelos sinônimos de cada tópico. Depois, a faixa do Edital avisa quando houver itens oficiais sem tópico.";
function abrirOficial(app) {
  const { store } = app;
  const estado = { recolar: false, diff: null };
  abrirJanelaFluxo({
    titulo: "Comparar com o edital oficial",
    tamanho: "md",
    semTelaCheia: true,
    render: (corpo, { rerender }) => {
      corpo.closest(".mm-modal")?.classList.toggle("mm-modal--pv", !!estado.diff);
      if (estado.diff) {
        if (!estado.dItens) { estado.dItens = itensDiffOficial(estado.diff); estado.dPv = novoPv(); }
        corpo.innerHTML = pvHTML(estado.dItens, estado.dPv, adDiffOficial(store, estado.diff, estado.dItens), { voltar: "oficial-cancelar-diff", descartar: "oficial-descartar-diff", aceitar: "oficial-aplicar-diff" });
        return;
      }
      corpo.innerHTML = oficialHTML(store, estado.recolar, null);
      // arquivo (cola na textarea) + vínculo de lacuna a tópico (select change).
      const oficialFile = corpo.querySelector("#oficial-file");
      if (oficialFile) {
        ligarDropZone(oficialFile);
        ligarImportArquivo(oficialFile, {
          getCfg: () => store.get().config,
          contexto: "o conteúdo programático OFICIAL do edital da banca: disciplinas e seus tópicos/assuntos, para conferência de cobertura (ignore partes administrativas)",
          onTexto: (texto) => { const ta = corpo.querySelector("#oficial-texto"); if (ta) ta.value = texto; if (texto.trim()) toast("Texto carregado. Use Validar cobertura para conferir."); },
        });
      }
    },
    handlers: ({ rerender, fechar, corpo }) => ({
      ...pvAcoes({ get: () => (estado.diff && estado.dItens ? { itens: estado.dItens, pv: estado.dPv, ad: adDiffOficial(store, estado.diff, estado.dItens) } : null), rerender, corpo }),
      "toggle-oficial": () => fechar(), // botão "Cancelar" no estado inicial (sem checklist)
      "conferir-oficial": () => {
        const texto = corpo.querySelector("#oficial-texto").value;
        if (!texto.trim()) return toast("Cole o edital da banca.", "erro");
        const n = store.definirEditalOficial(separarEdital(texto));
        toast(n ? `${plural(n, "item", "itens")} do edital oficial ${n === 1 ? "comparado" : "comparados"}.` : "Não reconheci itens no texto colado. Confira se ele tem as disciplinas e os assuntos.", n ? "ok" : "erro");
        if (n) rerender();
      },
      // Vincular pelo escolhedor de tópico do app (no lugar do <select> nativo, N11).
      "oficial-vincular": async (el) => {
        const id = await escolherTopico(store.get(), `Qual tópico seu cobre “${el.getAttribute("data-ref")}”?`, { semTopico: false });
        if (!id) return;
        store.vincularItemOficialATopico(el.getAttribute("data-item"), id);
        toast("Vinculado: o item virou sinônimo do tópico.");
        rerender();
      },
      "oficial-dispensar": (el) => { store.ignorarItemOficial(el.getAttribute("data-item"), true); rerender(); },
      "oficial-criar-lacunas": () => {
        const r = store.coberturaOficial();
        if (!r || !r.lacunas.length) return toast("Sem lacunas.", "erro");
        const res = store.criarTopicosParaLacunas(r.lacunas);
        toast(`${plural(res.topicos || 0, "tópico criado", "tópicos criados")} para as lacunas.`);
        rerender();
      },
      "oficial-recolar": () => { estado.recolar = true; estado.diff = null; rerender(); },
      "oficial-recolar-cancelar": () => { estado.recolar = false; rerender(); },
      "oficial-conferir-mudancas": () => {
        const texto = corpo.querySelector("#oficial-texto").value;
        if (!texto.trim()) return toast("Cole o novo edital.", "erro");
        const diff = store.diffEditalOficial(separarEdital(texto));
        if (!diff.novos.length && !diff.removidos.length) { estado.diff = null; estado.recolar = false; rerender(); return toast("Nenhuma diferença em relação ao edital atual.", "ok"); }
        estado.diff = diff; estado.dItens = null; rerender();
      },
      // Voltar: ao edital colado, para corrigir. Descartar: fica tudo como estava.
      "oficial-cancelar-diff": () => { estado.diff = null; estado.dItens = null; estado.dPv = null; rerender(); },
      "oficial-descartar-diff": () => { estado.diff = null; estado.dItens = null; estado.dPv = null; estado.recolar = false; rerender(); },
      "oficial-aplicar-diff": () => {
        if (!estado.diff || !estado.dItens) return;
        const r = store.aplicarEditalOficialDiff(decisaoDiffOficial(estado.diff, estado.dItens, estado.dPv));
        const p = [r.renomeados ? plural(r.renomeados, "renomeação", "renomeações") : "", r.novos ? plural(r.novos, "novo", "novos") : "", r.removidos ? plural(r.removidos, "saída", "saídas") : ""].filter(Boolean);
        toast(`Checklist atualizado (${plural(r.itens, "item", "itens")})${p.length ? `: ${p.join(", ")}` : ""}.`);
        estado.diff = null; estado.dItens = null; estado.dPv = null; estado.recolar = false; rerender();
      },
      "limpar-oficial": async () => {
        if (await confirmar("Limpar a comparação com o edital oficial? Os seus tópicos ficam como estão.")) { store.limparEditalOficial(); rerender(); }
      },
    }),
  });
}

// COMPARAÇÃO DA GRADE (v0.23), no mesmo molde da do edital: Renomeadas, Novas e Removidas.
// Renomeação recusada = a aula nova entra separada e a antiga FICA (aula guarda vínculos).
export function itensDiffAulas(d, st) { // exportada para o e2e da E5
  const ren = d.renomeacoes || [];
  const deRen = new Set(ren.map((r) => r.aulaId)), paraRen = new Set(ren.map((r) => r.paraChave));
  const discDe = (a) => { const x = (st.disciplinas || []).find((y) => y.id === a.disciplinaId); return x ? x.nome : (a.disciplinaNome || ""); };
  return [
    ...ren.map((r) => ({ grp: "ren", ...r })),
    ...d.novas.filter((e) => !paraRen.has(e._n)).map((e) => ({ grp: "nova", nome: e.nome, disciplina: e.disciplina || "", assuntos: e.topicos || [], _n: e._n })),
    ...d.removidas.filter((a) => !deRen.has(a.id)).map((a) => ({ grp: "rem", id: a.id, nome: a.nome, disciplina: discDe(a), nTopicos: (a.topicoIds || []).length, concluida: !!a.concluida })),
  ];
}
function efeitoDiffAulas(itens, pv) {
  const c = { ren: 0, nova: 0, rem: 0 };
  itens.forEach((x, i) => {
    const dentro = !pv.fora.has(i);
    if (x.grp === "ren") { if (dentro) c.ren++; else c.nova++; }
    else if (dentro) c[x.grp]++;
  });
  return c;
}
export function adDiffAulas(itens) {
  const ROT = { ren: "Renomeadas", nova: "Novas na grade", rem: "Saíram da grade" };
  const ORD = { ren: 0, nova: 1, rem: 2 };
  let pvAtual = null;
  return {
    singular: "mudança", plural: "mudanças", verbo: "Aplicar",
    titulo: (x) => (x.grp === "ren" ? `${x.de} → ${x.para}` : x.nome),
    alertaNaLinha: false,
    atencao: () => "",
    grupo: (x) => ({ chave: x.grp, rotulo: ROT[x.grp], ordem: ORD[x.grp] }),
    resumoGrupo: (incl, todos) => `${todos.length}${incl.length !== todos.length ? ` · ${incl.length} ${incl.length === 1 ? "marcada" : "marcadas"}` : ""}`,
    legenda: () => "Tudo vem marcado como na grade nova: desmarque o que não quiser aplicar. Tópicos do edital e o seu progresso nunca são apagados.",
    podeAceitar: (incl, its, pv) => { pvAtual = pv; const c = efeitoDiffAulas(its, pv); return c.ren + c.nova + c.rem > 0; },
    rotuloPe: () => {
      const c = pvAtual ? efeitoDiffAulas(itens, pvAtual) : { ren: 0, nova: 0, rem: 0 };
      const p = [c.ren ? plural(c.ren, "renomeação", "renomeações") : "", c.nova ? plural(c.nova, "nova", "novas") : "", c.rem ? plural(c.rem, "remoção", "remoções") : ""].filter(Boolean);
      return p.length ? `Aplicar ${p.join(" · ")}` : "Aplicar";
    },
    linha: (x, i, { modo, pv }) => {
      const dentro = !pv.fora.has(i);
      const disc = x.disciplina ? `<span class="pv-chip">${esc(x.disciplina)}</span>` : "";
      if (x.grp === "ren") return `${pvTexto(`<s>${esc(x.de)}</s> → <b>${esc(x.para)}</b>`, i, modo)}
        <p class="pv-ju-efeito">${dentro ? "A aula troca só de nome e mantém os tópicos vinculados." : "Desmarcado: a aula nova entra separada e a antiga fica na grade."}</p>`;
      if (x.grp === "nova") {
        const mostra = x.assuntos.slice(0, 4).map((a) => `<span class="pv-chip">${esc(a)}</span>`).join("");
        return `${pvTexto(`<b>${esc(x.nome)}</b>`, i, modo)}<div class="pv-meta">${disc}${mostra}${x.assuntos.length > 4 ? `<span class="pv-muted">+${x.assuntos.length - 4}</span>` : ""}</div>
          <p class="pv-ju-efeito">${dentro ? `Entra na grade com ${plural(x.assuntos.length, "assunto", "assuntos")}, casados com os seus tópicos ao aplicar.` : "Desmarcada: não entra na grade."}</p>`;
      }
      // E5 (N13): a aula concluída que sai da grade leva a marca junto; o aviso diz isso antes de aplicar.
      const concl = x.concluida ? `<span class="pv-chip">${icone("check")} aula concluída</span>` : "";
      return `${pvTexto(`<s>${esc(x.nome)}</s>`, i, modo)}${disc || concl ? `<div class="pv-meta">${disc}${concl}</div>` : ""}
        <p class="pv-ju-efeito">${dentro ? `Sai da grade${x.nTopicos ? `, com o vínculo a ${plural(x.nTopicos, "tópico", "tópicos")}` : ""}.${x.concluida ? " A marca de aula concluída sai junto." : ""} Os tópicos do edital e o seu progresso ficam.` : "Desmarcada: fica na grade."}</p>`;
    },
    editor: null,
  };
}
function decisaoDiffAulas(itens, pv) {
  const renomearIds = [], removerIds = [], novasIncluidas = [];
  itens.forEach((x, i) => {
    const dentro = !pv.fora.has(i);
    if (x.grp === "ren") { if (dentro) renomearIds.push(x.aulaId); else novasIncluidas.push(x.paraChave); }
    else if (x.grp === "nova") { if (dentro) novasIncluidas.push(x._n); }
    else if (dentro) removerIds.push(x.id);
  });
  return { renomearIds, removerIds, novasIncluidas };
}
function aulaTopEditorHTML(st, a, discDaAula) {
  const sel = new Set(a.topicoIds || []);
  // Cada disciplina é um <details> recolhido — mostrar as 400+ tópicos de TODAS as
  // disciplinas de uma vez era a poluição visual que o usuário reclamou (só a disciplina da
  // própria aula, quando conhecida, já abre sozinha; as outras o usuário abre se precisar).
  // A disciplina da AULA vem primeiro e sinalizada: as outras aparecem marcadas como fora dela,
  // porque marcar ali cria exatamente o vínculo cruzado que a revisão de vínculos vai apontar.
  const discId = discDaAula && discDaAula.id ? discDaAula.id : a.disciplinaId;
  const ordenadas = discId ? [...st.disciplinas].sort((x, y) => (x.id === discId ? -1 : y.id === discId ? 1 : 0)) : st.disciplinas;
  const grupos = ordenadas
    .map((disc) => {
      const tops = st.topicos.filter((t) => t.disciplinaId === disc.id);
      if (!tops.length) return "";
      const daAula = discId && disc.id === discId;
      const marcados = tops.filter((t) => sel.has(t.id)).length;
      const aberta = daAula || marcados > 0;
      const etiqueta = daAula
        ? ` <span class="mini-tag" data-tip="Disciplina desta aula.">${icone("check")} desta aula</span>`
        : discId ? ` <span class="muted small">fora da disciplina desta aula</span>` : "";
      return `<details class="ft-grupo${daAula ? " ft-grupo-daaula" : ""}"${aberta ? " open" : ""}><summary class="ft-disc-h"><b>${esc(disc.nome)}</b>${etiqueta}${marcados ? ` <span class="muted small">(${marcados} marcado${marcados > 1 ? "s" : ""})</span>` : ""}</summary>${tops.map((t) => `<label class="ft-top"><input type="checkbox" class="aula-top-chk ed-vinc-chk" data-aula="${a.id}" value="${t.id}" ${sel.has(t.id) ? "checked" : ""} /> ${esc(t.nome)}</label>`).join("")}</details>`;
    })
    .join("");
  // A17 (F73): a frase vai para o «i»; «Pronto» é o botão do padrão.
  return `<div class="aula-top-editor"><div class="aula-top-editor-cab"><b>Tópicos desta aula</b> ${dicaInfo("Marque todos os tópicos que a aula cobre: uma aula pode cobrir vários. Salva na hora.", { assunto: "os tópicos da aula" })}</div>${grupos || `<p class="muted small">Sem tópicos cadastrados.</p>`}<div class="form-acoes"><button class="btn btn-primary btn-sm" data-action="aula-topicos" data-id="${a.id}">Pronto</button></div></div>`;
}
// Frente 73, E1: o Plano do cursinho montado com as PEÇAS COMUNS (edital-pecas.js): cabeçalho de
// disciplina, linha comum (aula e tópico), barra única e o ✓ quadrado. Referência visual da tela.
const TIP_AULA_PRONTA = "Todos os tópicos concluídos: concluir a aula?";
const CUR_INFO = "As aulas agrupam os seus tópicos na ordem do cursinho e não criam estrutura nova. O conteúdo, o progresso e a cobertura continuam os do seu edital.";
const ORDEM_INFO = "Muda a ordem em que o Hoje sugere o estudo. O que já foi estudado não muda.";
// Expandir/Recolher tudo (D7): o que está aberto agora e o que o próximo clique faz.
function curEstadoTudo(st, store) {
  const grupos = cursinhoView === "aula"
    ? [...new Set(store.aulasEmOrdem().map((a) => { const d = store.disciplinaDePlano().get(a.id); return d && d.nome ? d.nome : "Sem disciplina"; }))]
    : st.disciplinas.filter((d) => st.topicos.some((t) => t.disciplinaId === d.id)).map((d) => d.nome);
  const aulasExp = cursinhoView === "aula" ? st.aulas.filter((a) => (a.topicoIds || []).length || (a.assuntos || []).length).map((a) => a.id) : [];
  const discsAbertas = grupos.every((g) => !curAcFechada.has(g));
  const aulasAbertas = aulasExp.every((id) => curTopsAbertos.has(id));
  const tudoAberto = grupos.length > 0 && discsAbertas && aulasAbertas;
  return { grupos, aulasExp, discsAbertas, tudoAberto };
}
function curBotaoTudoHTML(e) {
  if (!e.grupos.length) return "";
  return `<button type="button" class="btn btn-ghost btn-sm" data-action="cur-tudo">${e.tudoAberto ? "Recolher tudo" : "Expandir tudo"}</button>`;
}
function curTipAula(a, discNome, tops, naoCasados) {
  const ass = (a.assuntos || []).map((x) => (x || "").trim()).filter(Boolean);
  return [a.nome, ass.length ? `Assuntos: ${ass.join(". ")}` : "", discNome && discNome !== "Sem disciplina" ? `Disciplina: ${discNome}` : "",
    tops.length ? `${plural(tops.length, "tópico do edital", "tópicos do edital")}` : "", naoCasados.length ? `${naoCasados.length} ${naoCasados.length === 1 ? "assunto sem tópico" : "assuntos sem tópico"}` : ""].filter(Boolean).join("\n");
}
function aulasListaHTML(store, st) {
  const aulas = st.aulas;
  if (!aulas.length) return "";
  const soltos = store.topicosSoltos();
  const base = st.config.baseEstudo || "edital";
  const display = store.aulasEmOrdem().map((a) => ({ a }));
  const discPorAula = store.disciplinaDePlano();
  const discDeAula = (a) => { const d = discPorAula.get(a.id); return d && d.nome ? d.nome : "Sem disciplina"; };
  const discNomeDe = (t) => { const d = st.disciplinas.find((x) => x.id === t.disciplinaId); return d ? d.nome : ""; };
  const check = (t) => checkTopico(t);
  // Linha de TÓPICO (dentro da aula, em «Ver por tópico» e em «Fora de qualquer aula»).
  const linhaTop = (t, { detalhe = "", dados = "" } = {}) => linhaTopico({ id: t.id, nome: nomeNaLinha(t), tipNome: tipPrioridade(t, t.nome), acaoNome: "ir-dossie", dadosNome: { id: t.id }, abreDossie: true, detalhe: detalheComSubitens(t, detalhe), dados, sinal: sinalRevisao(ixEd && ixEd.revisao(t.id)), check: check(t), concluido: !!t.concluido, classe: "ed-hover-top" });

  const aulaGrupo = ({ a }, grupoNome) => {
    const tops = (a.topicoIds || []).map((id) => st.topicos.find((t) => t.id === id)).filter(Boolean);
    const discIds = [...new Set(tops.map((t) => t.disciplinaId).filter(Boolean))];
    const multi = discIds.length > 1;
    const concl = tops.filter((t) => t.concluido).length;
    const naoCasados = (a.assuntos || []).map((x) => (x || "").trim()).filter(Boolean).filter((asn) => !store.acharTopicoPorNome(asn, { disciplinaId: a.disciplinaId, restrito: !!a.disciplinaId }));
    const ass = (a.assuntos || []).map((x) => (x || "").trim()).filter(Boolean);
    const abre = tops.length || naoCasados.length;
    const rotulo = [tops.length ? plural(tops.length, "tópico do edital", "tópicos do edital") : "", naoCasados.length ? `${naoCasados.length} sem tópico` : ""].filter(Boolean).join(" · ");
    const partesDet = [
      abre ? `<button type="button" class="ed-det-btn" data-ed-tog aria-expanded="${curTopsAbertos.has(a.id)}">${esc(rotulo)} ${icone("chevron-down")}</button>` : "sem tópico do edital",
      multi ? `${discIds.length} disciplinas` : "",
      ass.length ? esc(ass.join(". ")) : "",
    ].filter(Boolean);
    const acoes = `<button class="menu-item" data-action="aula-topicos" data-id="${a.id}"><span class="menu-ico">${icone("list-checks")}</span> Definir tópicos</button>
      <button class="menu-item" data-action="aula-renomear" data-id="${a.id}"><span class="menu-ico">${icone("square-pen")}</span> Renomear</button>
      <button class="menu-item" data-action="aula-disciplina" data-id="${a.id}"><span class="menu-ico">${icone("library")}</span> Definir disciplina</button>
      <div class="menu-sep"></div>
      <button class="menu-item menu-item-danger" data-action="aula-remover" data-id="${a.id}"><span class="menu-ico">${icone("x")}</span> Remover aula</button>`;
    // E5 (D2–D4): o ✓ da aula. «Pronto» quando todos os tópicos já foram concluídos em outro lugar.
    const ea = estadoAula(st, a);
    const chkAula = checkConcluido({ on: ea.concluida, rotulo: nomeCurtoAula(a, grupoNome), acao: "done-aula", dados: { id: a.id }, estado: ea.pronta ? "pronto" : "", tip: ea.pronta ? TIP_AULA_PRONTA : "" });
    const cab = linhaTopico({ id: a.id, tipo: "aula", nome: nomeCurtoAula(a, grupoNome), tipNome: curTipAula(a, grupoNome, tops, naoCasados), check: chkAula, concluido: ea.concluida,
      detalhe: partesDet.join(" · "), dados: tops.length ? `<span class="ed-d-num" data-tip="${concl} de ${tops.length} tópicos desta aula concluídos"${atributosConta(tops, "bruta")}>${concl}/${tops.length}</span>` : "",
      acoes, rotuloAcoes: `Ações da aula ${nomeCurtoAula(a, grupoNome)}`, attrs: `data-aula-id="${a.id}"` });
    const editor = aulaTopAberto === a.id ? aulaTopEditorHTML(st, a, discPorAula.get(a.id)) : "";
    const corpo = () => `${tops.map((t) => linhaTop(t, { detalhe: multi || (discNomeDe(t) && discNomeDe(t) !== grupoNome && grupoNome !== "Sem disciplina") ? esc(discNomeDe(t)) : "" })).join("")}
      ${naoCasados.length ? `<div class="ed-aula-pend">${icone("link")} Assuntos da aula sem tópico do edital: ${naoCasados.map((asn) => `<span class="cur-assunto-chip">${esc(asn)}</span>`).join(" ")} <button class="lnk" data-action="compatibilizar-aulas-ia">casar com IA</button></div>` : ""}
      <div class="ed-aula-fim"><button type="button" class="btn btn-ghost btn-sm" data-action="aula-topicos" data-id="${a.id}">Editar tópicos</button></div>`;
    if (!abre) return `<div class="ed-grupo-aula-solta">${cab}${editor}</div>`;
    return grupo({ chave: "a:" + a.id, classe: "ed-grupo-aula", aberta: curTopsAbertos.has(a.id) || aulaTopAberto === a.id, cabecalho: cab, corpo: () => corpo() + editor });
  };
  const grupos = [];
  const idxGrupo = new Map();
  for (const item of display) {
    const dnome = discDeAula(item.a);
    if (!idxGrupo.has(dnome)) { idxGrupo.set(dnome, grupos.length); grupos.push({ disc: dnome, itens: [] }); }
    grupos[idxGrupo.get(dnome)].itens.push(item);
  }
  if (!curIniciado && display.length) {
    curIniciado = true;
    if (display.length > MUITAS_AULAS) for (const g of grupos) curAcFechada.add(g.disc);
  }
  const acoesDisc = (d) => (d ? itemAbrirPainel(d) : "");
  // Com filtro em «Ver por tópico», as disciplinas que têm resultado abrem.
  const abreDisc = (nome) => (cursinhoView === "topico" && filtroAtivo()) || !curAcFechada.has(nome);
  const grupoDisc = (nome, cor, d, tps, corpo) => { const cg = store.coberturaDeTopicos(tps); return grupo({
    chave: "d:" + nome, aberta: abreDisc(nome),
    cabecalho: cabecalhoDisciplina({ nome, cor, feitos: cg.concluidos, total: cg.total, unidade: "tópicos", aberta: abreDisc(nome), acoes: acoesDisc(d), rotuloAcoes: `Ações da disciplina ${nome}`, contaAttrs: atributosConta(tps), foraNaoCai: cg.foraNaoCai, tipDisc: !!ixEd, tipContagem: ixEd ? tipDisciplina(store, tps, ixEd) : "" }),
    corpo,
  }); };
  const porAula = grupos.map((g) => {
    const d = st.disciplinas.find((x) => x.nome === g.disc);
    const cor = d ? store.corDisciplina(d.id) : "var(--muted)";
    // D20 (E5): a barra mede as AULAS concluídas; os tópicos delas ficam no balão.
    const ids = new Set(g.itens.flatMap((it) => it.a.topicoIds || []));
    const tps = st.topicos.filter((t) => ids.has(t.id));
    const ca = contagemAulas(g.itens.map((it) => it.a)); const ct = store.coberturaDeTopicos(tps);
    const pa = ca.total ? Math.round((ca.concluidas / ca.total) * 100) : 0, pt = ct.total ? Math.round((ct.concluidos / ct.total) * 100) : 0;
    const tip = `${ca.concluidas} de ${ca.total} ${ca.total === 1 ? "aula concluída" : "aulas concluídas"} (${pa}%). Tópicos: ${ct.concluidos} de ${ct.total} concluídos (${pt}%)`;
    return grupo({
      chave: "d:" + g.disc, aberta: abreDisc(g.disc),
      cabecalho: cabecalhoDisciplina({ nome: g.disc, cor, feitos: ca.concluidas, total: ca.total, unidade: ca.total === 1 ? "aula" : "aulas", unidadeVisivel: true, aberta: abreDisc(g.disc), acoes: acoesDisc(d), rotuloAcoes: `Ações da disciplina ${g.disc}`, tipContagem: tip, contaAttrs: atributosConta(tps) + " data-conta-so-tip" }),
      corpo: () => g.itens.map((it) => aulaGrupo(it, g.disc)).join(""),
    });
  }).join("");
  // «Ver por tópico» (D9): a linha comum (✓, nome, relevância) com as aulas no detalhe (D15: clicáveis).
  const ordemGrupo = new Map(grupos.map((g, i) => [g.disc, i]));
  const discsOrdenadas = [...st.disciplinas].sort((a, b) => (ordemGrupo.has(a.nome) ? ordemGrupo.get(a.nome) : 9999) - (ordemGrupo.has(b.nome) ? ordemGrupo.get(b.nome) : 9999));
  const aulasDoTop = new Map();
  for (const a of st.aulas) for (const id of a.topicoIds || []) { if (!aulasDoTop.has(id)) aulasDoTop.set(id, []); aulasDoTop.get(id).push(a); }
  const porTopico = discsOrdenadas.map((d) => {
    let tps = st.topicos.filter((t) => t.disciplinaId === d.id);
    if (filtroAtivo()) tps = filtrarTopicos(tps);
    // N31: sem filtro, a disciplina sem tópicos aparece com o aviso (antes o grupo sumia sem dizer nada).
    if (!tps.length) return filtroAtivo() ? "" : grupoDisc(d.nome, store.corDisciplina(d.id), d, [], () => `<p class="ed-vazio-disc">Sem tópicos ainda. Para incluir, use o menu ··· da disciplina na Estrutura.</p>`);
    tps = ordenarTopicos(tps);
    const linhas = () => tps.map((t) => {
      const aulasT = aulasDoTop.get(t.id) || [];
      const chips = aulasT.map((a) => {
        const da = discPorAula.get(a.id);
        const outra = da && da.nome && da.nome !== d.nome;
        const tip = curTipAula(a, da && da.nome, [], []) + (outra ? "\nAula de outra disciplina: vínculo fora da disciplina." : "");
        return `<button type="button" class="ed-chip-aula${outra ? " is-fora" : ""}" data-action="cur-ir-aula" data-id="${a.id}" data-tip="${esc(tip)}">${esc((outra ? da.nome + ": " : "") + nomeCurtoAula(a, da && da.nome))}</button>`;
      }).join(" · ");
      // F73 (E2): a mesma pílula editável da Estrutura (mesma função, mesmo componente).
      return linhaTop(t, { detalhe: chips || "sem aula do cursinho", dados: `<span class="ed-d-rel">${relPillHTML(t)}</span>` });
    }).join("");
    return grupoDisc(d.nome, store.corDisciplina(d.id), d, tps, linhas);
  }).join("");
  // «Fora de qualquer aula» (D21): o cabeçalho comum e as linhas comuns.
  const foraHTML = cursinhoView === "aula" && soltos.length ? grupo({
    chave: "solto", aberta: curSoltosAberto, classe: "ed-grupo-solto",
    cabecalho: cabecalhoDisciplina({ nome: "Fora de qualquer aula", cor: "var(--border-strong)", feitos: store.coberturaDeTopicos(soltos).concluidos, total: store.coberturaDeTopicos(soltos).total, unidade: "tópicos", unidadeVisivel: true, aberta: curSoltosAberto, contaAttrs: atributosConta(soltos), tipContagem: "Tópicos do edital sem aula do cursinho. Nem todo tópico precisa de uma." }),
    corpo: () => soltos.map((t) => linhaTop(t, { detalhe: esc(discNomeDe(t)) })).join(""),
  }) : "";
  const vinculosFora = store.vinculosForaDaDisciplina();
  const cursosPendentes = store.cursosDoPlanoNaoMapeados();
  const menu = `<div class="menu-grupo-rotulo">${icone("list-ordered")} Ordem do estudo ${dicaInfo(ORDEM_INFO, { assunto: "a ordem do estudo" })}</div>
    ${itemMarcado({ rotulo: "Pelo edital", on: base !== "cursinho", acao: "cur-ordem", dados: { v: "edital" } })}
    ${itemMarcado({ rotulo: "Pelas aulas do cursinho", on: base === "cursinho", acao: "cur-ordem", dados: { v: "cursinho" } })}
    <div class="menu-sep"></div>
    <button class="menu-item" data-action="compatibilizar-aulas-ia"><span class="menu-ico">${icone("bot")}</span> Compatibilizar com IA</button>
    ${cursosPendentes.length ? `<button class="menu-item" data-action="mapear-cursos"><span class="menu-ico">${icone("shuffle")}</span> Mapear cursos fora do edital (${cursosPendentes.length})</button>` : ""}
    ${vinculosFora.length ? `<button class="menu-item" data-action="corrigir-vinculos"><span class="menu-ico">${icone("link")}</span> Revisar vínculos (${vinculosFora.length} fora da disciplina)</button>` : ""}
    ${desfazerVinculos ? `<button class="menu-item" data-action="desfazer-vinculos"><span class="menu-ico">${icone("repeat-2")}</span> Desfazer revisão de vínculos</button>` : ""}
    <div class="menu-sep"></div>
    <button class="menu-item menu-item-danger" data-action="limpar-aulas"><span class="menu-ico">${icone("x")}</span> Limpar plano</button>`;
  const barra = barraControles({
    classe: "cursinho-barra",
    esquerda: `<span class="seg seg-sm" role="tablist" aria-label="Ver o plano por">
        <button class="${cursinhoView === "aula" ? "on" : ""}" data-action="cur-view" data-v="aula" role="tab" aria-selected="${cursinhoView === "aula"}">Aula</button>
        <button class="${cursinhoView === "topico" ? "on" : ""}" data-action="cur-view" data-v="topico" role="tab" aria-selected="${cursinhoView === "topico"}">Tópico</button>
      </span>${dicaInfo(CUR_INFO, { assunto: "o plano do cursinho" })}${cursinhoView === "topico" ? filtroBarraHTML(st) : ""}`,
    direita: `<span class="cur-tudo-slot">${curBotaoTudoHTML(curEstadoTudo(st, store))}</span>
      <button class="btn btn-soft btn-sm" data-action="aulas-adicionar">${icone("download")} Adicionar aulas</button>
      ${menuMais({ rotulo: "Mais ações do plano do cursinho", itens: menu })}`,
  });
  // D13: filtro e Ordenar em «Ver por tópico»; «Ver por aula» segue a ordem das aulas, sem filtro.
  const corpoTop = porTopico || `${filtroVazioHTML()}`;
  return `${barra}${cursinhoView === "topico" ? filtroPainelHTML(st) : ""}${faixaEdital}<div class="ed-lista cur-lista">${cursinhoView === "aula" ? porAula + foraHTML : corpoTop}</div>`;
}

// Faixa do Mentor (uma voz por vez): classificações a revisar (A24), proposta de relevância (E9), tópicos
// sem classificação de relevância (A7, N25), lacunas do checklist da banca (R2-15) e o progresso do Mentor.
function faixaDoEdital(store, st) {
  const nSemClass = st.disciplinas.length ? store.topicosSemClassificacao().length : 0;
  const nProps = st.disciplinas.length ? store.propostasRelevancia().length : 0;
  const progMentor = textoProgressoMentor(store.statusMentorRelevancia());
  const cobOf = store.coberturaOficial();
  return faixaMentor([
    avisoClassificacoes(store),
    // E9 (R2-8): o Mentor guarda a proposta e não aplica; a faixa só avisa. Com proposta, o aviso dos
    // tópicos sem classificação sai (a proposta é a resposta a ele).
    nProps ? { tipo: "proposta", html: `O Mentor tem uma proposta de relevância para <b>${nProps}</b> ${nProps === 1 ? "tópico" : "tópicos"}.`, acoes: `<button type="button" class="btn btn-ghost btn-sm" data-action="abrir-relevancia">Revisar</button>` } : null,
    !nProps && nSemClass ? { tipo: "relevancia", html: `<b>${nSemClass}</b> ${nSemClass === 1 ? "tópico sem classificação" : "tópicos sem classificação"} de relevância.`, acoes: `<button type="button" class="btn btn-ghost btn-sm" data-action="abrir-relevancia">Relevância</button><button type="button" class="btn btn-ghost btn-sm" data-action="semclass-revisar">Classificar por disciplina</button>` } : null,
    cobOf && cobOf.lacunas.length ? { tipo: "lacunas", html: `O edital oficial tem <b>${cobOf.lacunas.length}</b> ${cobOf.lacunas.length === 1 ? "item sem tópico" : "itens sem tópico"} no seu edital.`, acoes: `<button type="button" class="btn btn-ghost btn-sm" data-action="toggle-oficial">Ver as lacunas</button>` } : null,
    avisoRepetidosFaixa(store),
    avisoRetificacaoFaixa(store),
    // M11: o Mentor sugere ligar o sorteio de ponto uma vez, quando o edital é por itens numerados.
    st.disciplinas.length && store.provaOral() === undefined && store.editalPorItemNumerado() ? { tipo: "oral", html: `O edital é por itens numerados, como os pontos de uma prova oral. Ligar o sorteio de ponto? ${dicaInfo(ORAL_INFO, { assunto: "o sorteio de ponto" })}`, acoes: `<button type="button" class="btn btn-ghost btn-sm" data-action="oral-ligar">Ligar</button><button type="button" class="btn btn-ghost btn-sm" data-action="oral-nao">Agora não</button>` } : null,
    progMentor ? { tipo: "progresso", html: esc(progMentor) } : null,
  ]);
}
// PDF que é só imagem, sem texto (auditoria F73, L5: sem «OCR»). Com a IA ligada a leitura já foi tentada.
function msgPdfImagem(cfg) {
  return cfg && String(cfg.iaKey || "").trim() ? "Este PDF é uma imagem e não deu para ler o texto dele. Cole o texto." : "Este PDF é uma imagem. Com a IA ligada, eu leio; sem ela, cole o texto.";
}
// M9 (E11): um par por vez, confirmado pela IA, até o usuário responder.
function avisoRepetidosFaixa(store) {
  const rp = store.avisoRepetidos();
  if (!rp) return null;
  const disc = (t) => (store.get().disciplinas.find((d) => d.id === t.disciplinaId) || {}).nome || "";
  return {
    tipo: "repetidos",
    html: `“${esc(nomeNaLinha(rp.a))}” (${esc(disc(rp.a))}) e “${esc(nomeNaLinha(rp.b))}” (${esc(disc(rp.b))}) parecem o mesmo assunto.${rp.total > 1 ? ` <span class="ed-faixa-n">${rp.total} pares</span>` : ""}`,
    acoes: `<button type="button" class="btn btn-ghost btn-sm" data-action="rep-unificar" data-id="${esc(rp.id)}">Unificar</button><button type="button" class="btn btn-ghost btn-sm" data-action="rep-nao" data-id="${esc(rp.id)}">Não são iguais</button>`,
  };
}
// M8 (E11): a retificação achada pelo Mentor, até o usuário comparar ou dispensar.
function avisoRetificacaoFaixa(store) {
  const rt = store.avisoRetificacao();
  if (!rt) return null;
  const url = rt.url ? urlSegura(rt.url) : "";
  return {
    tipo: "retificacao",
    html: `Saiu uma retificação do edital${rt.data ? ` (${fmtData(rt.data)})` : ""}${rt.titulo ? `: ${esc(rt.titulo)}` : ""}.`,
    acoes: `${url ? `<a class="btn btn-ghost btn-sm" href="${esc(url)}" target="_blank" rel="noopener">Abrir</a>` : ""}<button type="button" class="btn btn-ghost btn-sm" data-action="ret-comparar">Comparar</button><button type="button" class="btn btn-ghost btn-sm" data-action="ret-dispensar">Dispensar</button>`,
  };
}
// M11 (E11): o ponto sorteado. Com IA, o chat abre em arguição (a etiqueta «Conversando sobre», o mesmo
// mecanismo do «Perguntar ao Mentor»); sem IA, abre o dossiê do ponto. Não repete os últimos cinco.
const pontosRecentes = [];
const LIMITE_ARGUICAO = 1800;
function sortearPontoNaTela(app) {
  const { store } = app;
  const t = store.sortearPonto(pontosRecentes);
  if (!t) return;
  pontosRecentes.unshift(t.id); pontosRecentes.length = Math.min(pontosRecentes.length, 5);
  if (!store.iaDisponivel() || !app.conversarSobre) {
    toast(`Ponto sorteado: ${nomeNaLinha(t)}.`, "ok");
    dossieTopicoId = t.id; app.refresh();
    return;
  }
  const st = store.get();
  const disc = (st.disciplinas.find((d) => d.id === t.disciplinaId) || {}).nome || "";
  const c = st.concurso || {};
  const subs = progressoSubitens(t) ? subitensDe(t).map((x) => x.nome) : [];
  const ponto = nomeNaLinha(t);
  const resumo = () => [
    `Arguição de prova oral. Ponto sorteado: ${t.nome}${disc ? ` (disciplina ${disc})` : ""}.`,
    subs.length ? `Subitens do ponto: ${subs.join("; ")}.` : "",
    `Faça o papel de examinador${c.banca ? ` da banca ${c.banca}` : ""}${c.cargo ? ` para o cargo de ${c.cargo}` : ""}: uma pergunta por vez sobre o ponto, como numa prova oral, do geral para o específico. Espere a minha resposta, avalie em poucas linhas o que estava certo e o que faltou, com o fundamento na lei, na doutrina ou na jurisprudência, e então faça a próxima pergunta, aprofundando.`,
  ].filter(Boolean).join(" ").slice(0, LIMITE_ARGUICAO);
  const destino = st.config.iaProvider === "gemini" ? "ao Google" : "à IA";
  const chip = (q, rot, ico) => `<button class="chat-chip" data-q="${esc(q)}">${icone(ico)}<span>${esc(rot)}</span></button>`;
  app.conversarSobre({
    id: "arguicao",
    rotulo: `a arguição do ponto ${ponto}`,
    envia: "o ponto sorteado e o pedido de arguição",
    resumo,
    limite: LIMITE_ARGUICAO,
    saudacao: () => `<div class="chat-boas chat-ctx">
      <p class="chat-ctx-t">Ponto sorteado: ${esc(ponto)}</p>
      <p class="chat-ctx-p">Sou o examinador. Faço uma pergunta por vez sobre o ponto; você responde como na prova oral, e eu avalio antes da próxima.</p>
      <div class="chat-sugestoes">${chip(`Comece a arguição do ponto ${ponto}.`, "Começar a arguição", "mic")}</div>
      <p class="chat-ctx-n">Enquanto a etiqueta estiver ativa, vão ${destino} com cada mensagem: a sua resposta, as últimas mensagens, o panorama do seu estudo e o ponto sorteado com o pedido de arguição. Tire a etiqueta no × para encerrar a arguição.</p>
    </div>`,
  });
}
// E9: o trabalho de fundo (rodada do Mentor, vínculos suspeitos) avisa a tela; ela só redesenha se a faixa
// que sairia agora é outra. Sem isso, cada rodada sem novidade trocava as linhas embaixo do clique.
export function faixaEditalMudou(store) {
  return faixaDoEdital(store, store.get()) !== faixaEdital;
}

// E8 (teclado): `app.refresh()` redesenha o app inteiro e o foco caía no <body> (Enter numa aba, num
// «Expandir tudo», num item que fica): quem usa teclado recomeçava do topo. O `render()` do app (main.js)
// anota, antes de redesenhar, o controle focado pelos dados que o identificam e, depois, devolve o foco ao
// equivalente, sem rolar. Com o mouse nada muda na tela (o anel só aparece no foco por teclado).
const ATRIBS_FOCO = ["data-action", "data-id", "data-v", "data-modo", "data-ed-tog", "data-aula", "data-disc"];
export function anotarFoco(root) {
  const a = document.activeElement;
  if (!a || a === document.body || !root.contains(a) || a.closest(".ed-lista")) return null; // a lista tem o próprio foco móvel
  // `data-foco`: o mesmo lugar com outra ação depois do clique (Recolher tudo ⇄ Expandir tudo).
  if (a.hasAttribute("data-foco")) return `[data-foco="${CSS.escape(a.getAttribute("data-foco"))}"]`;
  const sel = ATRIBS_FOCO.filter((k) => a.hasAttribute(k)).map((k) => `[${k}="${CSS.escape(a.getAttribute(k))}"]`).join("");
  return sel ? a.tagName.toLowerCase() + sel : null;
}
export function devolverFoco(root, sel) {
  if (!sel || (document.activeElement && document.activeElement !== document.body && root.contains(document.activeElement))) return;
  const el = root.querySelector(sel);
  if (el && el.offsetParent !== null) el.focus({ preventScroll: true });
}
export default function renderEdital(root, app) {
  limparAdiados();
  const { store } = app;
  const st = store.get();
  // D14: a vista do cursinho guardada neste aparelho (config-local).
  if (st.config && (st.config.edCursinhoView === "aula" || st.config.edCursinhoView === "topico")) cursinhoView = st.config.edCursinhoView;
  aprovIdx = store.aproveitamentoTopicos(); // N1: um índice por render, usado por todas as linhas
  iaLigadaEd = store.iaDisponivel(); // E10: «Dividir em subitens» só com a IA

  // Refino: na 1ª abertura da sessão, se a base de estudo é o cursinho e há aulas, abre direto
  // no "Plano do cursinho" (propaga config.baseEstudo). Depois disso respeita o que o usuário escolher.
  if (!edModoIniciado) {
    edModoIniciado = true;
    if (st.config.baseEstudo === "cursinho" && st.aulas.length) edModo = "cursinho";
  }

  // Dossiê embutido: se um tópico foi aberto (clique no nome, ou vindo de outra tela),
  // mostra a "pasta viva" dele aqui mesmo, com voltar para o Edital.
  // Em CADA navegação (objeto de params novo) reavalia o tópico aberto; num simples
  // re-render (mesmo objeto), preserva o estado — assim a barra lateral volta à lista,
  // mas mexer dentro do dossiê não fecha a tela.
  if (app.params !== _lastParams) {
    _lastParams = app.params;
    dossieTopicoId = app.params && app.params.dossieTopicoId ? app.params.dossieTopicoId : null;
    // A1 (Frente 73): navegação nova sai do painel da disciplina (a barra lateral voltava a ele),
    // salvo quando a própria navegação pede o painel.
    dossieDiscId = app.params && app.params.dossieDiscId ? app.params.dossieDiscId : null;
  }
  if (dossieTopicoId && st.topicos.find((t) => t.id === dossieTopicoId)) {
    return renderDossieDetalhe(root, app, dossieTopicoId, () => {
      dossieTopicoId = null;
      app.refresh();
    }, {
      // A8 (Frente 73): o caminho «Edital › Disciplina › Tópico». «Edital» volta à vista em que o
      // usuário estava (Estrutura, Dossiê ou cursinho); a disciplina abre o painel dela.
      onIrEdital: () => { dossieTopicoId = null; dossieDiscId = null; app.refresh(); },
      onIrDisciplina: (did) => { dossieTopicoId = null; dossieDiscId = did; app.refresh(); },
    });
  }

  // Painel da DISCIPLINA (nível intermediário): KPIs + semáforo por tópico + histórico.
  if (dossieDiscId && st.disciplinas.find((x) => x.id === dossieDiscId)) {
    return renderDossieDisciplina(root, app, dossieDiscId, {
      onVoltar: () => {
        dossieDiscId = null;
        app.refresh();
      },
      onAbrirTopico: (tid) => {
        dossieTopicoId = tid; // voltar do tópico cai de volta no painel da disciplina
        app.refresh();
      },
    });
  }

  // Atalho que aponta para uma disciplina: garante o modo estrutura e rola até ela.
  const focoDisc = app.params ? app.params.focoDisciplinaId : null;
  if (focoDisc) {
    edModo = "estrutura";
    app.params.focoDisciplinaId = null;
  }

  const totalTopicos = st.topicos.length;
  const cob = store.coberturaEdital();
  const cobOf = store.coberturaOficial();
  // Accordion: na 1ª visita, abre só a primeira disciplina (as demais recolhidas = fim do paredão).
  if (!discAcInit && st.disciplinas.length) { discAcInit = true; discAcAberta.add(st.disciplinas[0].id); }

  prioIdx = topSort === "prioridade" ? store.prioridadesMentor() : null;
  if (st.disciplinas.length) store.agendarMentorRelevancia();
  faixaEdital = faixaDoEdital(store, st);
  const ixTop = indiceTopicos(store); // um índice por render: aproveitamento, estudo e acervo
  ixEd = ixTop;
  provaOralEd = store.provaOral() === true && store.pontosDoEdital().length > 0;
  lacunasEd = lacunasTopicos(st, ixTop, ehAltoRel);
  if (filtroEd.pronto && !lacunasEd[filtroEd.pronto]) filtroEd.pronto = null; // «Sem aula» sem plano do cursinho
  const estruturaBody = `
    ${estruturaBarraHTML(st)}
    ${filtroPainelHTML(st)}
    ${faixaEdital}
    <div class="edital-estrutura ed-lista">
      ${st.disciplinas.length ? selBarHTML(store, st) : ""}
      ${
        st.disciplinas.length
          ? (st.disciplinas.map((d) => discHTML(store, st, d, ixTop)).filter(Boolean).join("") || `${filtroVazioHTML()}`)
          : vazio(
              "Monte seu edital\nAdicione as disciplinas e tópicos que você vai estudar.",
              `<button class="btn btn-add" data-action="toggle-add-disc">Adicionar ao edital</button>`,
              ""
            )
      }
    </div>`;

  // Dossiê por tópico (E3): as mesmas peças, em cards ou em lista, com as mesmas informações.
  const densidade = dossieDensidade(st);
  // 1ª visita da sessão: abre só a primeira disciplina, como a Estrutura e o cursinho (as três vistas
  // abrem igual). A lista antiga abria tudo: com 400 tópicos o desenho passava de 400 ms no celular.
  if (!dossieAcInit && st.disciplinas.length) {
    dossieAcInit = true;
    dossieAcAberta.add(st.disciplinas[0].id);
  }
  const resumoBody = dossieBodyHTML(store, st, ixTop, densidade);

  let cursinhoBody;
  if (aulasPreview) {
    if (!aulasEstInline.ev || aulasEstInline.ev.ref !== aulasPreview) aulasEstInline.ev = novoAuEv(aulasPreview, st, store);
    cursinhoBody = `<section class="card pv-card-pagina">${aulasArvoreHTML(aulasEstInline, st, store)}</section>` + (st.aulas.length ? aulasListaHTML(store, st) : "");
  }
  else if (aulasImportAberto) cursinhoBody = aulasImportHTML(aulasTextoSalvo) + (st.aulas.length ? aulasListaHTML(store, st) : "");
  else if (st.aulas.length === 0) cursinhoBody = aulasConviteHTML();
  else cursinhoBody = aulasListaHTML(store, st);
  // Modos do Edital = segmented control único (mesmo componente da Lei Seca), com estado
  // ATIVO visível (antes eram botões soltos que sumiam no modo atual, sem indicar onde você está).
  const modo = (v, acao, ico, longo, curto) => `<button class="${edModo === v ? "on" : ""}" data-action="${acao}" role="tab" aria-selected="${edModo === v}">${icone(ico)}<span class="seg-txt"><span class="seg-longo">${longo}</span><span class="seg-curto" aria-hidden="true">${curto}</span></span></button>`;
  const edModosSeg = `
    <div class="seg ed-modos u-mb-16" role="tablist" aria-label="Vistas do edital">
      ${modo("estrutura", "modo-estrutura", "list-checks", "Estrutura", "Estrutura")}${modo("resumo", "modo-resumo", "table", "Dossiê por tópico", "Dossiê")}${modo("cursinho", "modo-cursinho", "library", "Plano do cursinho", "Cursinho")}
    </div>`;

  root.innerHTML = `
    ${header("Edital", `${esc(plural(st.disciplinas.length, "disciplina", "disciplinas"))} · ${esc(plural(totalTopicos, "tópico", "tópicos"))}${st.topicos.length ? `<span class="ed-cob" tabindex="0" data-tip="${esc(tipAnelEdital(store))}" aria-label="${esc(`${cob.pct}% concluído. ${cob.cobertos} de ${cob.total} tópicos`)}">${anelMini(cob.pct)}<span class="ed-cob-txt"><b class="ed-num">${cob.pct}%</b> concluído</span></span>` : ""}`, botaoImprimirEdital(), { subHtml: true })}

    ${edModosSeg}


    ${edModo === "resumo" ? resumoBody : edModo === "cursinho" ? cursinhoBody : estruturaBody}`;

  // Atalho de disciplina: rola até o card e destaca rapidamente.
  if (focoDisc) {
    const alvo = root.querySelector(`[data-ed-grupo="e:${CSS.escape(focoDisc)}"]`);
    if (alvo) {
      alvo.scrollIntoView({ behavior: "smooth", block: "start" });
      alvo.classList.add("disc-foco");
      setTimeout(() => alvo.classList.remove("disc-foco"), 1600);
    }
  }

  // Plano do cursinho (Fase 4): importar arquivo, base de estudo, tópicos da aula.
  const aulasFile = root.querySelector("#aulas-file");
  if (aulasFile) {
    ligarDropZone(aulasFile);
    // Importar plano do cursinho de ARQUIVO. Mesma regra dos demais: IA (Gemini) lê e organiza —
    // UMA chamada de Visão que devolve aula→assuntos direto do PDF (print de cursinho costuma ser
    // escaneado). Sem IA → extração offline (pdf.js) p/ a caixa e o usuário clica "Montar plano".
    aulasFile.addEventListener("change", async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const cfg = store.get().config;
      const ehPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name || "");
      const comIA = store.iaDisponivel() && cfg.iaProvider === "gemini" && ehPdf && f.size <= 14 * 1024 * 1024;
      const preenche = (texto) => { const ta = root.querySelector("#aulas-texto"); if (ta) ta.value = texto || ""; aulasTextoSalvo = texto || ""; };

      // PDF: tenta PRIMEIRO o caminho determinístico (lê o sumário da apostila com pdf.js).
      // Vem antes da IA de propósito: funciona offline, sem chave, sem cota, e sem o teto de
      // 14 MB que justamente barrava as apostilas de cursinho (13 a 33 MB). A IA fica como
      // reserva para quando o PDF é escaneado (sem camada de texto) ou o sumário não é lido.
      if (ehPdf) {
        const fim = toastCarregando("Lendo o sumário da apostila…");
        let aulas = [];
        try {
          // 20 páginas bastam: o índice de apostila fica logo depois da capa.
          const { paginas, numPaginas } = await extrairPdfPaginas(f, { ate: 20 });
          const disciplina = disciplinaDoNomeDeArquivo(f.name);
          aulas = aulasDoSumario(paginas, { disciplina, numPaginas });
          // Apostila escaneada (sem camada de texto): a IA lê a IMAGEM do índice.
          if (aulas.length < 2 && store.iaDisponivel()) aulas = await store.aulasDoSumarioVisao(f, { disciplina, paginas, numPaginas });
        } catch (err) { try { console.error(err); } catch (_) {} }
        finally { fim(); }
        if (aulas.length >= 2) {
          aulasPreview = aulas;
          aulasImportAberto = false;
          toast(`${plural(aulas.length, "aula lida", "aulas lidas")} do sumário. Revise e monte o plano.`, "ok");
          app.refresh();
          return;
        }
      }

      if (comIA) {
        const fim = toastCarregando("Lendo o plano do cursinho com a IA… (pode levar 1 a 2 min)");
        try {
          const dataB64 = await arquivoParaBase64(f);
          const aulas = await store.estruturarAulasDePDF(dataB64, f.type || "application/pdf");
          if (aulas && aulas.length) {
            aulasPreview = aulas;
            aulasImportAberto = false;
            const tot = aulas.reduce((a, x) => a + x.topicos.length, 0);
            toast(`${plural(aulas.length, "aula", "aulas")} e ${plural(tot, "assunto", "assuntos")} lidos pela IA. Revise e monte o plano.`, "ok");
            app.refresh();
            return;
          }
          toast("A IA não reconheceu aulas. Tentando extrair o texto…", "erro");
        } catch (err) { try { console.error(err); } catch (_) {} toast("A IA não conseguiu ler agora (instável?). Extraindo o texto…", "erro"); }
        finally { fim(); }
        // Fallback local, sem nova chamada.
        const fim2 = toastCarregando("Extraindo o texto do PDF…");
        try {
          const texto = await lerArquivoTexto(f, null, "");
          preenche(texto);
          toast(texto && texto.trim() ? "Texto extraído. Use Montar plano." : "Não deu para ler o texto deste arquivo. Cole o texto.", texto && texto.trim() ? "ok" : "erro");
        } catch (_) { toast("Não consegui ler o arquivo. Cole o texto.", "erro"); }
        finally { fim2(); }
        return;
      }
      const fim = toastCarregando("Lendo o arquivo…");
      try {
        const texto = await lerArquivoTexto(f, cfg, "");
        preenche(texto);
        if (texto && texto.trim()) toast("Texto carregado. Use Montar plano.");
        else toast(ehPdf ? msgPdfImagem(cfg) : "Sem texto reconhecido. Cole manualmente.", "erro");
      } catch (err) { try { console.error(err); } catch (_) {} toast("Não consegui ler o arquivo. Cole o texto.", "erro"); }
      finally { fim(); }
    });
  }
  // Conteúdo adiado dos <details> fechados (grupos, tópicos e menu de cada aula): entra ao abrir.
  // O callback lembra o estado também dos <details> que só entraram depois (aula de um grupo
  // aberto agora não tem os ouvintes presos abaixo, que só pegam o que já estava no DOM).
  // F73: grupos das peças (disciplina, aula, «Fora de qualquer aula») abrem e fecham sem refazer a
  // tela; o estado fica lembrado, e o rótulo do «Expandir / Recolher tudo» acompanha.
  ligarGrupos(root, (chave, aberta) => {
    if (chave.startsWith("d:")) { const n = chave.slice(2); if (aberta) curAcFechada.delete(n); else curAcFechada.add(n); }
    else if (chave.startsWith("a:")) { const id = chave.slice(2); if (aberta) curTopsAbertos.add(id); else curTopsAbertos.delete(id); }
    else if (chave === "solto") curSoltosAberto = aberta;
    else if (chave.startsWith("e:")) { const id = chave.slice(2); if (aberta) discAcAberta.add(id); else discAcAberta.delete(id); atualizarBotaoTudoEst(root, store); }
    else if (chave.startsWith("x:")) { const id = chave.slice(2); if (aberta) dossieAcAberta.add(id); else dossieAcAberta.delete(id); atualizarBotaoTudoDossie(root, store); }
    const slot = root.querySelector(".cur-tudo-slot");
    if (slot) slot.innerHTML = curBotaoTudoHTML(curEstadoTudo(store.get(), store));
  });
  ligarAdiados(root, (det) => {
    const aula = det.getAttribute("data-aula-acc");
    if (aula) { if (det.open) curTopsAbertos.add(aula); else curTopsAbertos.delete(aula); }
    const grupo = det.getAttribute("data-cur-grupo");
    if (grupo) { if (det.open) curAcFechada.delete(grupo); else curAcFechada.add(grupo); }
  });
  // Tópicos de cada aula: persiste (sem re-render) quais estão expandidos.
  root.querySelectorAll("details.cur-aula-acc[data-aula-acc]").forEach((det) =>
    det.addEventListener("toggle", () => {
      const id = det.getAttribute("data-aula-acc");
      if (det.open) curTopsAbertos.add(id); else curTopsAbertos.delete(id);
    })
  );
  // Plano do cursinho: persiste (sem re-render) qual grupo está recolhido.
  root.querySelectorAll("details.cur-disc[data-cur-grupo]").forEach((det) =>
    det.addEventListener("toggle", () => {
      const nome = det.getAttribute("data-cur-grupo");
      if (det.open) curAcFechada.delete(nome); else curAcFechada.add(nome);
    })
  );
  ligarHoverPreview(root, store);
  // Filtro multi-tópico do Edital (disciplina inteira / tópicos avulsos).
  ligarFiltroTopicos(root, app, filtroEd);
  root.querySelectorAll('[data-ft="limpar"]').forEach((b) => b.addEventListener("click", () => {
    filtroEd.sel = []; filtroEd.pronto = null; filtroEd.busca = "";
    app.refresh();
  }));
  ligarBuscaEdital(root, app);
  ligarTecladoLista(root);
  root.querySelectorAll(".aula-top-chk").forEach((chk) =>
    chk.addEventListener("change", () => {
      const aulaId = chk.getAttribute("data-aula");
      const ids = [...root.querySelectorAll(`.aula-top-chk[data-aula="${aulaId}"]:checked`)].map((c) => c.value);
      store.setAulaTopicos(aulaId, ids);
    })
  );


  if (aulasPreview) { ligarAulasArvore(root, aulasEstInline); pvFocoVisivel(root); }

  // Questões sem tópico e vínculos de apostila a confirmar (vieram do Hoje em 02/12/2026).
  ligarFila(root, app, { abrirProposta: () => {} });
  bindActions(root, {
    ...aulasArvoreAcoes({ est: aulasEstInline, corpo: root, rerender: () => app.refresh(), store }),
    "compatibilizar-aulas-ia": async () => {
      if (!store.iaDisponivel()) return avisoIA(app, "Compatibilizar o plano do cursinho com o edital");
      if (!st.topicos.length) return toast("Crie ou importe os tópicos do edital primeiro.", "erro");
      toast("IA compatibilizando o cursinho com o edital… aguarde.");
      try {
        const r = await store.compatibilizarCursinhoComEdital();
        toast(r.total === 0 ? "Tudo já estava casado com o edital. " : `Compatibilizado: ${r.casados}/${r.total} ${r.total === 1 ? "assunto vinculado" : "assuntos vinculados"}.`, "ok");
        app.refresh();
      } catch (e) {
        console.error(e);
        toast(msgErro(e, "Não consegui compatibilizar agora. Os vínculos que já existem continuam valendo."), "erro");
      }
    },
    "limpar-edital": async () => {
      if (await confirmar("Apagar o edital? Seus materiais, questões e flashcards continuam salvos: só ficam sem tópico.")) {
        avisarDesfazer(store, store.limparEdital(), "Estrutura do edital apagada.");
      }
    },
    // A23 (Frente 73, provisório até a E7): cada vista imprime o que mostra; o Dossiê imprimia a Estrutura.
    imprimir: () => edModo === "cursinho"
      ? imprimir("Plano do cursinho: Mentor Concurso", cursinhoView === "topico" ? printCursinhoTopico(st, store) : printCursinho(st, store))
      : edModo === "resumo"
        ? imprimir("Dossiê por tópico: Mentor Concurso", printDossie(st, store))
        : imprimir("Edital: Mentor Concurso", printEdital(st, store)),
    "modo-estrutura": () => {
      edModo = "estrutura";
      app.refresh();
    },
    "modo-resumo": () => {
      edModo = "resumo";
      app.refresh();
    },
    // Alterna cards × lista compacta. A partir do 1º clique a escolha é do usuário e o
    // automático pelo tamanho do edital não volta a mandar.
    // D14: cards ou lista, guardado por aparelho (config-local). A escolha manual vence o automático.
    "ed-densidade": (el) => {
      const v = el.getAttribute("data-v") === "lista" ? "lista" : "cards";
      if (v !== dossieDensidade(st)) store.setConfig({ edDensidade: v }); else app.refresh();
    },
    "modo-cursinho": () => {
      edModo = "cursinho";
      app.refresh();
    },
    // "Revisar": parseia as aulas e abre o PREVIEW editável (não grava ainda).
    "importar-aulas": () => {
      const texto = root.querySelector("#aulas-texto").value;
      if (!texto.trim()) return toast("Cole a divisão do cursinho.", "erro");
      const estrutura = parseAulas(texto, store.get().disciplinas).map((a) => ({ nome: a.nome || "", topicos: [...(a.topicos || [])], disciplina: a.disciplina || null }));
      if (!estrutura.length) return toast("Não reconheci aulas no texto.", "erro");
      aulasTextoSalvo = texto;
      aulasPreview = estrutura;
      aulasImportAberto = false;
      app.refresh();
    },
    "voltar-aulas": () => {
      aulasPreview = null;
      aulasImportAberto = true;
      app.refresh();
    },
    "descartar-aulas": () => {
      aulasPreview = null;
      aulasTextoSalvo = "";
      app.refresh();
    },
    "aceitar-aulas": () => {
      if (!aulasPreview) return;
      auSalvarEdicao(root, aulasEstInline);
      const estrutura = aulasEstruturaIncluida(aulasEstInline); // só o incluído, com os vínculos escolhidos
      if (!estrutura.length) return toast("Nenhuma aula incluída para criar.", "erro");
      const r = store.importarAulasCursinho(estrutura);
      aulasPreview = null;
      aulasTextoSalvo = "";
      toast(
        r.criadas
          ? `${plural(r.criadas, "aula criada", "aulas criadas")}.${r.deduzida ? ` Disciplina assumida: ${r.deduzida}. Os assuntos casaram só com tópicos dela.` : ""}${r.naoCasados.length ? ` ${plural(r.naoCasados.length, "assunto não casou", "assuntos não casaram")} com seus tópicos (use sinônimos ou crie os tópicos).` : ""}`
          : "Não reconheci aulas no texto.",
        r.criadas ? "ok" : "erro"
      );
      if (r.naoCasados.length) console.info("Assuntos do cursinho não casados:", r.naoCasados);
    },
    "aulas-adicionar": () => abrirAdicionarAulas(app),
    "importar-aulas-mais": () => abrirAdicionarAulas(app, "acrescentar"), // compat: convite "Trazer a divisão do cursinho"
    "aulas-recolar": () => abrirAdicionarAulas(app, "atualizar"),
    "importar-aulas-fechar": () => {
      aulasImportAberto = false;
      aulasPreview = null;
      aulasTextoSalvo = "";
      app.refresh();
    },
    "aula-renomear": async (el) => {
      const a = store.get().aulas.find((x) => x.id === el.getAttribute("data-id"));
      const nome = await pedirTexto("Renomear aula:", { valor: a ? a.nome : "" });
      if (nome) store.renomearAula(el.getAttribute("data-id"), nome);
    },
    "aula-disciplina": async (el) => {
      const id = el.getAttribute("data-id");
      const a = st.aulas.find((x) => x.id === id);
      if (!a) return;
      if (!st.disciplinas.length) return toast("Cadastre as disciplinas do edital primeiro.", "erro");
      const opcoes = [...st.disciplinas.map((d) => ({ label: d.nome, value: d.id })), { label: "sem disciplina", value: "" }];
      const escolhida = await escolher(`Disciplina de "${a.nome}":`, opcoes, { lista: true });
      if (escolhida === null) return;
      store.setAulaDisciplina(id, escolhida || null);
      const fora = store.vinculosForaDaDisciplina().filter((f) => f.aulaId === id).length;
      toast(fora ? `Disciplina definida. ${plural(fora, "vínculo ficou", "vínculos ficaram")} fora dela: use "Revisar vínculos" em Mais.` : "Disciplina definida.");
    },
    "aula-topicos": (el) => {
      const id = el.getAttribute("data-id");
      aulaTopAberto = aulaTopAberto === id ? null : id;
      app.refresh();
    },
    "cur-view": (el) => { definirCursinhoView(store, el.getAttribute("data-v")); app.refresh(); },
    "aula-remover": async (el) => {
      if (await confirmar("Remover esta aula? (não apaga os tópicos, só a aula)")) store.removerAula(el.getAttribute("data-id"));
    },
    "mapear-cursos": () => abrirMapearCursos(app),
    "corrigir-vinculos": async () => {
      const fora = store.vinculosForaDaDisciplina();
      if (!fora.length) return toast("Nenhum vínculo fora da disciplina.");
      const amostra = fora.slice(0, 8).map((f) => `• ${f.aulaNome} (${f.disciplina}) → ${f.topicoNome} [${f.topicoDisciplina}]`).join("\n");
      const resto = fora.length > 8 ? `\n… e mais ${fora.length - 8}.` : "";
      const ok = await confirmar(
        `Remover ${plural(fora.length, "vínculo que aponta", "vínculos que apontam")} para tópico de OUTRA disciplina e recasar os assuntos dentro da disciplina da aula?\n\n${amostra}${resto}\n\nOs vínculos que já estão na disciplina certa não são tocados.`
      );
      if (!ok) return;
      const r = store.corrigirVinculosDoPlano();
      desfazerVinculos = r.antes && r.antes.length ? r.antes : null;
      toast(`${plural(r.removidos, "vínculo removido", "vínculos removidos")} em ${plural(r.aulas, "aula", "aulas")}${r.recasados ? `; ${plural(r.recasados, "assunto recasado", "assuntos recasados")} na disciplina certa` : ""}. Dá para desfazer em "Mais".`);
    },
    "desfazer-vinculos": async () => {
      if (!desfazerVinculos) return;
      if (!(await confirmar("Desfazer a revisão de vínculos? As aulas voltam exatamente como estavam antes dela."))) return;
      const n = store.restaurarVinculosDoPlano(desfazerVinculos);
      desfazerVinculos = null;
      toast(`${plural(n, "aula restaurada", "aulas restauradas")}.`);
    },
    "limpar-aulas": async () => {
      if (await confirmar("Limpar todo o plano do cursinho? (não apaga os tópicos)")) store.limparAulas();
    },
    "toggle-add-disc": () => abrirAddEdital(app),
    "abrir-relevancia": () => abrirRelevancia(app),
    "semclass-revisar": () => abrirRevisarSemClass(app),
    "toggle-oficial": () => abrirOficial(app),
    "add-top": async (el) => {
      const nome = await pedirTexto("Nome do tópico:", { rotuloOk: "Adicionar" });
      if (nome && nome.trim()) store.addTopico(el.getAttribute("data-disc"), nome);
    },
    "ren-disc": async (el) => {
      const id = el.getAttribute("data-id");
      const d = store.get().disciplinas.find((x) => x.id === id);
      const nome = await pedirTexto("Renomear disciplina:", { valor: d ? d.nome : "" });
      if (nome) store.renomearDisciplina(id, nome);
    },
    "del-disc": async (el) => {
      if (await confirmar("Remover a disciplina e seus tópicos? (o conteúdo vinculado fica 'sem tópico')")) {
        avisarDesfazer(store, store.removerDisciplina(el.getAttribute("data-id")), "Disciplina removida.");
      }
    },
    "ren-top": async (el) => {
      const id = el.getAttribute("data-id");
      const t = store.get().topicos.find((x) => x.id === id);
      const nome = await pedirTexto("Renomear tópico:", { valor: t ? t.nome : "" });
      if (nome) store.renomearTopico(id, nome);
    },
    "del-top": async (el) => {
      if (await confirmar("Remover este tópico?")) avisarDesfazer(store, store.removerTopico(el.getAttribute("data-id")), "Tópico removido.");
    },
    // N14: o ✓ troca a linha e as contagens na hora e grava, sem refazer a tela inteira.
    "done-top": (el) => {
      const id = el.getAttribute("data-id");
      store.toggleTopicoConcluido(id, { soLocal: true });
      atualizarAposConcluir(root, store, id);
      atualizarCoberturaCab(root, store);
      if (edModo === "cursinho") atualizarAulasDoTopico(root, store, app, id);
    },
    // E10 (M4): o subitem muda no lugar; a lista fica aberta. O último feito deixa o ✓ do tópico em
    // «pronto» e um aviso discreto oferece concluir o tópico (padrão D4, sem janela).
    "sub-marcar": (el) => marcarSubitemNaTela(root, store, app, el),
    "sub-dividir": (el) => dividirTopicoNaTela(store, el.getAttribute("data-id")),
    "sub-desfazer": (el) => { if (store.desfazerDivisaoTopico(el.getAttribute("data-id"))) toast("Divisão desfeita."); },
    "done-aula": (el) => alternarAula(store, el.getAttribute("data-id"), { aoMudar: () => app.refresh() }),
    "rel-set": (el) => { el.closest("details")?.removeAttribute("open"); aplicarRelNamed(store, el.getAttribute("data-id"), el.getAttribute("data-v")); },
    "sel-top": (el) => {
      const id = el.getAttribute("data-id");
      if (topSel.has(id)) topSel.delete(id); else topSel.add(id);
      app.refresh();
    },
    "ed-pronto": (el) => {
      const v = el.getAttribute("data-v");
      filtroEd.pronto = filtroEd.pronto === v ? null : v;
      app.refresh();
    },
    "ed-ordenar": async () => {
      const v = await escolher("Ordenar os tópicos", ORDENAR_OPCOES.map((o) => ({ value: o.v, label: o.nome, cls: o.v === topSort ? "btn-soft" : "btn-ghost" })));
      if (v && v !== topSort) { topSort = v; app.refresh(); }
    },
    "sel-mover": async () => {
      if (!topSel.size) return;
      const disc = await escolher("Mover para qual disciplina?", st.disciplinas.map((d) => ({ value: d.id, label: d.nome })), { lista: true });
      if (!disc) return;
      const nMov = topSel.size;
      store.moverTopicos([...topSel], disc);
      topSel.clear();
      toast(`${plural(nMov, "tópico movido", "tópicos movidos")} de disciplina.`);
      app.refresh();
    },
    "sel-nova-disc": async () => {
      if (!topSel.size) return;
      const nome = await pedirTexto("Nome da nova disciplina:", { rotuloOk: "Criar" });
      if (!nome) return;
      store.criarDisciplinaDeTopicos([...topSel], nome);
      topSel.clear();
      toast("Nova disciplina criada com os tópicos selecionados.");
      app.refresh();
    },
    "sel-unificar": async () => {
      const dest = await escolher("Unificar em qual tópico? Os outros são removidos e o conteúdo deles vai junto.", [...topSel].map((id) => st.topicos.find((t) => t.id === id)).filter(Boolean).map((t) => ({ value: t.id, label: t.nome })), { lista: true });
      if (!dest) return;
      if (!(await confirmar("Unificar os selecionados no tópico de destino? O conteúdo vinculado vai junto para o destino e os outros tópicos são removidos."))) return;
      for (const id of [...topSel]) if (id !== dest) store.mesclarTopicos(id, dest);
      topSel.clear();
      toast("Tópicos unificados.");
      app.refresh();
    },
    "sel-limpar": () => { topSel.clear(); app.refresh(); },
    "toggle-selmode": () => { selMode = !selMode; if (!selMode) topSel.clear(); app.refresh(); },
    "ed-expandir": () => { st.disciplinas.forEach((d) => discAcAberta.add(d.id)); app.refresh(); },
    "ed-recolher": () => { discAcAberta.clear(); app.refresh(); },
    "cur-recolher": () => {
      root.querySelectorAll(".cur-disc[data-cur-grupo]").forEach((el) => curAcFechada.add(el.getAttribute("data-cur-grupo")));
      app.refresh();
    },
    "cur-expandir": () => { curAcFechada.clear(); app.refresh(); },
    "cur-tops-expandir": () => {
      const ids = cursinhoView === "aula"
        ? st.aulas.filter((a) => (a.topicoIds || []).length || (a.assuntos || []).length).map((a) => a.id)
        : st.topicos.filter((t) => st.aulas.some((a) => (a.topicoIds || []).includes(t.id))).map((t) => "top:" + t.id);
      ids.forEach((id) => curTopsAbertos.add(id));
      app.refresh();
    },
    "cur-tops-recolher": () => { curTopsAbertos.clear(); app.refresh(); },
    // D7: um só «Expandir / Recolher tudo». Com mais de MUITAS_AULAS aulas, o 1º clique abre as
    // disciplinas e o 2º, as aulas (60 aulas abertas de uma vez viram paredão).
    "cur-tudo": () => {
      const e = curEstadoTudo(st, store);
      if (e.tudoAberto) { e.grupos.forEach((g) => curAcFechada.add(g)); curTopsAbertos.clear(); curSoltosAberto = false; }
      else if (!e.discsAbertas && e.aulasExp.length > MUITAS_AULAS) e.grupos.forEach((g) => curAcFechada.delete(g));
      else { e.grupos.forEach((g) => curAcFechada.delete(g)); e.aulasExp.forEach((id) => curTopsAbertos.add(id)); }
      app.refresh();
    },
    // A22: «Ordem do estudo» no ··· do cursinho (a mesma escolha de Configurações › Estudo).
    "cur-ordem": (el) => { store.setBaseEstudo(el.getAttribute("data-v")); toast(el.getAttribute("data-v") === "cursinho" ? "O Hoje passa a sugerir pela ordem das aulas." : "O Hoje passa a sugerir pela ordem do edital."); app.refresh(); },
    // D15: a aula no detalhe do tópico leva a ela em «Ver por aula», aberta e destacada.
    "cur-ir-aula": (el) => {
      const id = el.getAttribute("data-id");
      const a = st.aulas.find((x) => x.id === id); if (!a) return;
      const d = store.disciplinaDePlano().get(id);
      definirCursinhoView(store, "aula"); curAcFechada.delete(d && d.nome ? d.nome : "Sem disciplina"); curTopsAbertos.add(id);
      app.refresh();
      requestAnimationFrame(() => {
        const alvo = document.querySelector(`[data-ed-grupo="a:${CSS.escape(id)}"], .ed-linha[data-aula-id="${CSS.escape(id)}"]`);
        if (!alvo) return;
        alvo.scrollIntoView({ block: "center", behavior: "smooth" });
        alvo.classList.add("disc-foco"); setTimeout(() => alvo.classList.remove("disc-foco"), 1600);
      });
    },
    "dossie-expandir": () => { st.disciplinas.forEach((d) => dossieAcAberta.add(d.id)); app.refresh(); },
    "dossie-recolher": () => { dossieAcAberta.clear(); app.refresh(); },
    "ir-config-base": () => app.navigate("config"),
    "add-link-top": (el) => abrirAnexarLink(app, el.getAttribute("data-id")),
    "ir-dossie": (el) => {
      dossieTopicoId = el.getAttribute("data-id");
      app.refresh();
    },
    // E11: M9 (repetidos), M8 (retificação) e M11 (prova oral), pela faixa e pelo ··· da barra.
    "rep-unificar": (el) => {
      const r = (store.get().mentorRepetidos || []).find((x) => x.id === el.getAttribute("data-id"));
      if (!r) return;
      edModo = "estrutura"; dossieTopicoId = null; dossieDiscId = null;
      selMode = true; topSel.clear(); topSel.add(r.a); topSel.add(r.b);
      // Auditoria externa (X12): abre as disciplinas dos dois tópicos (fechadas, as linhas nem estão na tela).
      for (const tid of [r.a, r.b]) { const t = store.get().topicos.find((x) => x.id === tid); if (t) discAcAberta.add(t.disciplinaId); }
      app.refresh();
      requestAnimationFrame(() => root.querySelector(`.ed-linha[data-id="${CSS.escape(r.a)}"]`)?.scrollIntoView({ block: "center" }));
      toast("Os dois tópicos estão marcados. Use “Unificar” na barra de seleção para escolher qual fica.", "ok");
    },
    "rep-nao": (el) => { store.responderRepetido(el.getAttribute("data-id"), "nao"); },
    "ret-comparar": () => abrirOficial(app),
    "ret-dispensar": () => { store.dispensarRetificacao(); },
    "oral-ligar": () => { store.definirProvaOral(true); toast("Sorteio de ponto ligado: fica no ··· da barra.", "ok"); },
    "oral-nao": () => { store.definirProvaOral(false); },
    "sortear-ponto": () => sortearPontoNaTela(app),
    "ir-dossie-disc": (el) => {
      dossieDiscId = el.getAttribute("data-id");
      dossieTopicoId = null;
      app.refresh();
    },
  });

}

// F2: toda remoção da estrutura oferece «Desfazer» (repõe com o mesmo id e os vínculos de volta).
// E10: marca o subitem, atualiza a lista, o «3/9» e o ✓ do tópico no lugar e, ao completar, oferece
// concluir o tópico. Também usado pelo painel e pelo dossiê do tópico.
export function marcarSubitemNaTela(raiz, store, app, el) {
  const topId = el.getAttribute("data-top");
  const r = store.marcarSubitem(topId, el.getAttribute("data-sub"));
  if (!r) return;
  atualizarSubitens(raiz, store, topId);
  const t = store.get().topicos.find((x) => x.id === topId);
  if (r.todos && t && !t.concluido) {
    toast(`Todos os subitens de “${nomeNaLinha(t)}” concluídos.`, "ok", { duracao: 8000, grupo: "topico-subitens", acaoLabel: "Concluir o tópico", onAcao: () => { const x = store.get().topicos.find((y) => y.id === topId); if (x && !x.concluido) store.toggleTopicoConcluido(topId); app.refresh(); } });
  }
}
// E10: o Mentor divide o tópico (a chamada já insiste sozinha; se nem assim, o tópico segue inteiro).
export async function dividirTopicoNaTela(store, id) {
  const t = store.get().topicos.find((x) => x.id === id);
  const fim = toastCarregando("O Mentor está dividindo o tópico…");
  try {
    const n = await store.dividirTopicoComIA(id);
    fim();
    toast(n ? `“${t ? t.nome : "Tópico"}” dividido em ${n} subitens.` : "O nome deste tópico é um assunto só: não há o que dividir.");
  } catch (e) {
    fim(); console.warn(e);
    toast(e && e.code === "IA_OFFLINE" ? "Conecte a IA em Configurações para o Mentor dividir o tópico." : "A IA não respondeu agora, mesmo depois de insistir. O tópico segue inteiro, como estava.", "erro");
  }
}
function avisarDesfazer(store, desfazer, msg) {
  if (!desfazer) return;
  toast(msg, "ok", { duracao: 8000, acaoLabel: "Desfazer", onAcao: () => { if (store.desfazerRemocao(desfazer)) toast("Desfeito."); } });
}
// N14: o anel do cabeçalho acompanha o ✓.
// E5 (D4): o ✓ do tópico no cursinho não redesenha a tela; o ✓ das aulas que têm o tópico passa a
// «pronto» (ou deixa de estar) aqui. Se o tópico acabou de completar uma aula, um aviso discreto
// oferece «Concluir a aula» (sem janela).
function atualizarAulasDoTopico(root, store, app, topicoId) {
  const st = store.get();
  const t = st.topicos.find((x) => x.id === topicoId);
  let completou = null;
  for (const a of st.aulas || []) {
    if (!(a.topicoIds || []).includes(topicoId)) continue;
    const e = estadoAula(st, a);
    root.querySelectorAll(`.chk-concluir[data-action="done-aula"][data-id="${CSS.escape(a.id)}"]`).forEach((b) => {
      b.classList.toggle("is-pronto", e.pronta);
      if (e.pronta) b.setAttribute("data-tip", TIP_AULA_PRONTA); else b.removeAttribute("data-tip");
    });
    if (e.pronta && t && t.concluido && !completou) completou = a;
  }
  if (completou) {
    const a = completou;
    toast(`Todos os tópicos da ${rotuloAula(a)} concluídos.`, "ok", { duracao: 8000, grupo: "aula-concluida", acaoLabel: "Concluir a aula", onAcao: () => { store.concluirAula(a.id); app.refresh(); } });
  }
}
// O balão do anel (D10, R2-15, F1, M10): montado por uma função só, no desenho e depois do ✓.
function tipAnelEdital(store) {
  const st = store.get();
  const cob = store.coberturaEdital();
  const cobOf = store.coberturaOficial();
  return tipCobertura({ cobertos: cob.cobertos, total: cob.total, linhas: [estudadosTxt(store.estudadosDeTopicos(st.topicos)), textoProjecao(store.projecaoAteProva()), cob.foraNaoCai ? `${plural(cob.foraNaoCai, "tópico marcado como Não cai fica", "tópicos marcados como Não cai ficam")} fora` : "", cobOf && !cobOf.lacunas.length ? `Todos os ${cobOf.total} itens do edital oficial têm tópico` : cobOf ? `${cobOf.cobertos} de ${cobOf.total} itens do edital oficial têm tópico` : ""] });
}
function atualizarCoberturaCab(root, store) {
  const el = root.querySelector(".ed-cob");
  if (!el) return;
  const cob = store.coberturaEdital();
  const txt = el.querySelector(".ed-cob-txt .ed-num"); if (txt) txt.textContent = `${cob.pct}%`;
  const anel = el.querySelector(".ed-anel"); if (anel) anel.outerHTML = anelMini(cob.pct);
  el.setAttribute("aria-label", `${cob.pct}% concluído. ${cob.cobertos} de ${cob.total} tópicos`);
  el.setAttribute("data-tip", tipAnelEdital(store));
}
// «Expandir / Recolher tudo» da Estrutura acompanha os grupos abertos à mão (sem refazer a tela).
function atualizarBotaoTudoEst(root, store) {
  const b = root.querySelector('.ed-barra-est [data-action="ed-expandir"], .ed-barra-est [data-action="ed-recolher"]');
  if (!b) return;
  const algum = store.get().disciplinas.some((d) => discAcAberta.has(d.id));
  b.setAttribute("data-action", algum ? "ed-recolher" : "ed-expandir");
  b.setAttribute("aria-label", algum ? "Recolher tudo" : "Expandir tudo");
  b.innerHTML = algum ? `<span class="rot-longo">Recolher tudo</span><span class="rot-curto" aria-hidden="true">Recolher</span>` : `<span class="rot-longo">Expandir tudo</span><span class="rot-curto" aria-hidden="true">Expandir</span>`;
}
// N21: no celular, só o ícone, alinhado ao título.
function botaoImprimirEdital() {
  return `<button class="btn btn-ghost btn-sm no-print ed-imprimir" data-action="imprimir" aria-label="Imprimir" data-tip-pos="bottom" data-tip="Imprimir ou salvar em PDF (Ctrl+P).">${iconImprimir}<span class="ed-imprimir-txt">Imprimir</span></button>`;
}

// Barra de ações em lote para os tópicos selecionados (corrigir erros de importação).
// ---- Estrutura (Frente 73, E2): as MESMAS peças do Plano do cursinho ----------------------------
// Barra única (filtro, Ordenar, Expandir/Recolher tudo, Selecionar, Adicionar ao edital, ···); cada
// disciplina é um `grupo` com o cabeçalho comum; cada tópico, uma `linhaTopico`: ✓ (ou a caixa de
// seleção, A16) · nome e detalhe («Estudado 1× · ontem · 6 questões · 1 link») · pílula (104 px) e
// aproveitamento (48 px) · sinal · ···. Sem tabela, sem cabeçalho em caixa-alta, sem rótulos no celular.
const ORDENAR_OPCOES = [{ v: "custom", nome: "Como cadastrei" }, { v: "relevancia", nome: "Mais relevantes" }, { v: "prioridade", nome: "Prioridade do Mentor" }];
// M3 (Frente 73, E9): «Prioridade do Mentor» = relevância × falta de domínio × dias sem estudar, conta
// local (relevancia-mentor.js). Só ordena; não muda o Hoje. O motivo vai no balão do nome.
let prioIdx = null;
function ordenarTopicos(tps) {
  if (topSort === "relevancia") return [...tps].sort(compararRelevancia);
  if (topSort === "prioridade" && prioIdx) return [...tps].sort((a, b) => (prioIdx.get(b.id)?.nota || 0) - (prioIdx.get(a.id)?.nota || 0) || compararRelevancia(a, b));
  return tps;
}
const tipPrioridade = (t, base) => (topSort === "prioridade" && prioIdx && prioIdx.get(t.id) ? `Prioridade do Mentor: ${prioIdx.get(t.id).motivo}.` : base);
// ---- Filtro comum (E4): a busca é o próprio campo do filtro (F3). Digitar filtra na hora; o ▾ abre a
// escolha de tópicos e disciplinas e as lacunas prontas (M2). Depois, o «Ordenar».
function filtroBarraHTML(st) {
  if (!st.disciplinas.length) return "";
  const ord = ORDENAR_OPCOES.find((o) => o.v === topSort) || ORDENAR_OPCOES[0];
  const escolha = filtroEd.pronto ? `${LACUNAS_ROTULO[filtroEd.pronto]} (${lacunasEd[filtroEd.pronto].size})` : filtroEd.sel.length ? resumoTopicos(st, filtroEd.sel) : "";
  return `<div class="ed-filtro${filtroAtivo() ? " is-ativo" : ""}" role="search">
      <span class="ed-filtro-ico" aria-hidden="true">${icone("search")}</span>
      <input type="search" class="ed-busca" value="${esc(filtroEd.busca)}" placeholder="Filtrar tópicos" aria-label="Filtrar tópicos pelo nome" autocomplete="off" spellcheck="false" />
      <button type="button" class="ed-filtro-mais" data-ft="toggle" aria-expanded="${filtroEd.aberto}" aria-label="${esc(escolha ? `Filtro: ${escolha}. Mudar a escolha` : "Escolher tópicos, disciplinas ou lacunas")}" data-tip="Escolher tópicos, disciplinas inteiras ou uma lacuna.">${escolha ? `<span class="ed-filtro-escolha">${esc(escolha)}</span>` : ""}${icone(filtroEd.aberto ? "chevron-up" : "chevron-down")}</button>
    </div>${filtroAtivo() ? `<button type="button" class="btn btn-ghost btn-sm" data-ft="limpar">Limpar filtro</button>` : ""}
    ${campoEscolhaHTML({ acao: "ed-ordenar", texto: `Ordenar: ${ord.nome}` })}`;
}
// O ▾ aberto: as lacunas prontas (com as contagens) e a escolha de tópicos e disciplinas.
function filtroPainelHTML(st) {
  if (!st.disciplinas.length || !filtroEd.aberto) return "";
  const chip = (k) => lacunasEd[k] ? `<button type="button" class="ed-pronto${filtroEd.pronto === k ? " on" : ""}" data-action="ed-pronto" data-v="${k}" aria-pressed="${filtroEd.pronto === k}"${!lacunasEd[k].size && filtroEd.pronto !== k ? " disabled" : ""}>${LACUNAS_ROTULO[k]} <span class="ed-num">${lacunasEd[k].size}</span></button>` : "";
  return `<div class="ed-prontos" role="group" aria-label="Lacunas do edital">
      <span class="ed-prontos-rot">Lacunas ${dicaInfo("Filtros prontos com o que falta no seu edital. Altos sem material: relevância Alta ou Altíssima e nenhum material vinculado. Sem questões: nenhuma questão cadastrada. Sem aula do cursinho: fora de todas as aulas. Tópicos marcados como Não cai ficam fora.", { assunto: "as lacunas" })}</span>
      ${chip("altos")}${chip("semQuestoes")}${chip("semAula")}
    </div>
    ${filtroTopicosPainelHTML(st, filtroEd.sel, filtroEd.aberto)}`;
}
// F3: digitar filtra na hora (com uma pausa curta); o campo volta com o foco e o cursor no lugar.
let buscaTimer = null;
function ligarBuscaEdital(root, app) {
  const inp = root.querySelector(".ed-busca");
  if (!inp) return;
  if (buscaFoco) { buscaFoco = false; inp.focus(); const n = inp.value.length; try { inp.setSelectionRange(n, n); } catch (_) {} }
  inp.addEventListener("input", () => {
    clearTimeout(buscaTimer);
    buscaTimer = setTimeout(() => { filtroEd.busca = inp.value; buscaFoco = document.activeElement === inp; app.refresh(); }, 180);
  });
  inp.addEventListener("keydown", (e) => { if (e.key === "Escape" && inp.value) { e.preventDefault(); e.stopPropagation(); clearTimeout(buscaTimer); filtroEd.busca = ""; buscaFoco = true; app.refresh(); } });
}
let buscaFoco = false;

function estruturaBarraHTML(st) {
  const tem = st.disciplinas.length > 0;
  const algumAberto = st.disciplinas.some((d) => discAcAberta.has(d.id));
  const esquerda = tem ? filtroBarraHTML(st) : "";
  const mais = () => `
    <div class="menu-grupo-rotulo" aria-hidden="true">${icone("target")} Relevância</div>
    <button class="menu-item" data-action="abrir-relevancia"><span class="menu-ico">${icone("sparkles")}</span> Relevância</button>
    ${tem ? `<button class="menu-item" data-action="semclass-revisar"><span class="menu-ico">${icone("list-checks")}</span> Classificar por disciplina</button>` : ""}
    <div class="menu-sep"></div>
    <button class="menu-item" data-action="toggle-oficial"><span class="menu-ico">${icone("clipboard-list")}</span> Comparar com o edital oficial</button>
    ${tem && provaOralEd ? `<button class="menu-item" data-action="sortear-ponto"><span class="menu-ico">${icone("dices")}</span> Sortear ponto</button>` : ""}
    ${tem ? `<div class="menu-sep"></div>
    <button class="menu-item menu-item-danger" data-action="limpar-edital"><span class="menu-ico">${icone("trash-2")}</span> Limpar edital (estrutura)</button>` : ""}`;
  const rot = (longo, curto) => `<span class="rot-longo">${longo}</span><span class="rot-curto" aria-hidden="true">${curto}</span>`;
  const direita = `${tem ? `<button type="button" class="btn btn-ghost btn-sm" data-foco="ed-tudo" data-action="${algumAberto ? "ed-recolher" : "ed-expandir"}" aria-label="${algumAberto ? "Recolher tudo" : "Expandir tudo"}">${algumAberto ? rot("Recolher tudo", "Recolher") : rot("Expandir tudo", "Expandir")}</button>
      <button type="button" class="btn btn-ghost btn-sm${selMode ? " on" : ""}" data-action="toggle-selmode">${selMode ? rot("Sair da seleção", "Sair") : "Selecionar"}</button>` : ""}
    <button type="button" class="btn btn-add btn-sm" data-action="toggle-add-disc" aria-label="Adicionar ao edital">${rot("Adicionar ao edital", "Adicionar")}</button>
    ${menuMais({ rotulo: "Mais ações do edital", itens: mais, adiado: true })}`;
  return barraControles({ esquerda, direita, classe: "ed-barra-est" });
}

// A5: modo Selecionar com UM botão de saída («Sair da seleção», na barra). Aqui só o que fazer com os
// marcados; os destinos são escolhidos numa janela (sem <select> nativo na barra).
function selBarHTML(store, st) {
  for (const id of [...topSel]) if (!st.topicos.some((t) => t.id === id)) topSel.delete(id);
  if (!selMode) return "";
  const n = topSel.size;
  return `<div class="ed-sel-73" role="toolbar" aria-label="Tópicos selecionados">
    <span class="ed-sel-conta">${n ? plural(n, "tópico selecionado", "tópicos selecionados") : "Marque os tópicos na primeira coluna"}</span>
    ${n ? `<button type="button" class="btn btn-ghost btn-sm" data-action="sel-mover">Mover para outra disciplina</button>
    <button type="button" class="btn btn-ghost btn-sm" data-action="sel-nova-disc">Nova disciplina com estes</button>
    ${n >= 2 ? `<button type="button" class="btn btn-ghost btn-sm" data-action="sel-unificar">Unificar</button>` : ""}
    <button type="button" class="btn btn-ghost btn-sm" data-action="sel-limpar">Desmarcar</button>` : ""}
  </div>`;
}

// N22: o painel é da disciplina e se abre do ··· nas três vistas.
function itemAbrirPainel(d) {
  return `<button class="menu-item" data-action="ir-dossie-disc" data-id="${d.id}"><span class="menu-ico">${icone("layout-panel-top")}</span> Abrir painel</button>`;
}
// D14: as escolhas de vista ficam no aparelho (config-local); sem escolha, o automático.
function dossieDensidade(st) {
  const v = st.config && st.config.edDensidade;
  return v === "lista" || v === "cards" ? v : st.topicos.length > 60 ? "lista" : "cards";
}
function definirCursinhoView(store, v) {
  cursinhoView = v === "topico" ? "topico" : "aula";
  const cfg = store.get().config || {};
  if (cfg.edCursinhoView !== cursinhoView) store.setConfig({ edCursinhoView: cursinhoView });
}

// ---- Dossiê por tópico (Frente 73, E3) -------------------------------------------------------
// Barra comum (Cards | Lista e Expandir/Recolher tudo); cada disciplina, o grupo comum com
// «Painel» no cabeçalho; cada tópico, as MESMAS informações em card e em linha: ✓, nome (abre o
// dossiê), pílula, aproveitamento e os números do acervo, cada um com o seu tooltip.
function dossieBodyHTML(store, st, ix, densidade) {
  garantirIconesNumeros();
  if (!st.disciplinas.length) return vazio(
    "Monte seu edital\nAdicione as disciplinas e tópicos para ver o dossiê de cada um.",
    `<button class="btn btn-add" data-action="toggle-add-disc">Adicionar ao edital</button>`,
    icone("library")
  );
  const algum = st.disciplinas.some((d) => dossieAcAberta.has(d.id));
  const barra = barraControles({
    classe: "ed-barra-dossie",
    esquerda: `<span class="seg seg-sm" role="tablist" aria-label="Ver o dossiê em">
        <button class="${densidade === "cards" ? "on" : ""}" data-action="ed-densidade" data-v="cards" role="tab" aria-selected="${densidade === "cards"}">Cards</button>
        <button class="${densidade === "lista" ? "on" : ""}" data-action="ed-densidade" data-v="lista" role="tab" aria-selected="${densidade === "lista"}">Lista</button>
      </span>${filtroBarraHTML(st)}`,
    direita: `<button type="button" class="btn btn-ghost btn-sm" data-action="${algum ? "dossie-recolher" : "dossie-expandir"}" aria-label="${algum ? "Recolher tudo" : "Expandir tudo"}">${algum ? rot("Recolher tudo", "Recolher") : rot("Expandir tudo", "Expandir")}</button>`,
  });
  const corpo = st.disciplinas.map((d) => dossieDiscHTML(store, st, d, ix, densidade)).join("") || `${filtroVazioHTML()}`;
  return `${barra}${filtroPainelHTML(st)}${faixaEdital}<div class="ed-lista dossie-lista dossie-${densidade}">${corpo}</div>`;
}
function rot(longo, curto) { return `<span class="rot-longo">${longo}</span><span class="rot-curto" aria-hidden="true">${curto}</span>`; }
function dossieDiscHTML(store, st, d, ix, densidade) {
  let tops = st.topicos.filter((t) => t.disciplinaId === d.id);
  if (filtroAtivo()) { tops = filtrarTopicos(tops); if (!tops.length) return ""; }
  tops = ordenarTopicos(tops);
  const cob = store.coberturaDeTopicos(tops);
  const aberta = filtroAtivo() || dossieAcAberta.has(d.id);
  return grupo({
    chave: "x:" + d.id, aberta, classe: "ed-grupo-dossie",
    cabecalho: cabecalhoDisciplina({
      nome: d.nome, cor: store.corDisciplina(d.id), feitos: cob.concluidos, total: cob.total, unidade: "tópicos", aberta,
      meta: `<button type="button" class="btn btn-ghost btn-sm ed-cab-painel" data-action="ir-dossie-disc" data-id="${d.id}" data-tip="Abrir o painel da disciplina: números, semáforo por tópico e histórico.">Painel</button>`,
      acoes: itemAbrirPainel(d), rotuloAcoes: `Ações da disciplina ${d.nome}`, contaAttrs: atributosConta(tops), foraNaoCai: cob.foraNaoCai,
      tipDisc: true, tipContagem: tipDisciplina(store, tops, ix),
    }),
    corpo: () => (!tops.length ? `<p class="ed-vazio-disc">Sem tópicos ainda.</p>`
      : densidade === "lista" ? tops.map((t) => dossieLinhaHTML(t, ix)).join("")
      : `<div class="ddx-cards">${tops.map((t) => dossieCardHTML(t, ix)).join("")}</div>`),
  });
}
// Aproveitamento: o mesmo selo da Estrutura («—» sem questão, D18), com o tooltip.
// Os números do acervo, cada um com o seu ícone e o seu tooltip (zero fica apagado).
// O ícone é uma máscara CSS dos MESMOS SVGs do Lucide (montada uma vez), não um <svg> por número:
// com 400 tópicos em lista eram 2.000 SVGs e o desenho subia de ~120 para ~500 ms no celular.
const ICO_NUMS = ["file-text", ICO_MET.questoes, "circle-x", "layers", ICO_MET.estudado];
function garantirIconesNumeros() {
  if (document.getElementById("ddx-ico-css")) return;
  const css = ICO_NUMS.map((n) => {
    const svg = icone(n).replace(/class="[^"]*"/, "").replace(/stroke="currentColor"/g, 'stroke="black"');
    return `.ddx-i-${n}{-webkit-mask-image:url("data:image/svg+xml,${encodeURIComponent(svg)}");mask-image:url("data:image/svg+xml,${encodeURIComponent(svg)}")}`;
  }).join("");
  const el = document.createElement("style"); el.id = "ddx-ico-css"; el.textContent = css; document.head.appendChild(el);
}
function dossieNumerosHTML(t, ix) {
  const a = ix.acervo(t.id), e = ix.estudo(t.id);
  // Tudo zerado: uma frase só, em vez de cinco zeros (o edital grande é quase todo assim no começo).
  if (!a.materiais && !a.questoes && !a.erros && !a.flashcards && !e.tempoSeg)
    return `<span class="ddx-nums ddx-nums-vazio" data-tip="Sem materiais, questões, erros, flashcards nem estudo registrado.">Nada vinculado ainda</span>`;
  const it = (ico, n, tip, txt = String(n)) => `<span class="ddx-n${n ? "" : " is-zero"}" data-tip="${esc(tip)}"><i class="ddx-i ddx-i-${ico}" aria-hidden="true"></i><span class="ed-num">${txt}</span></span>`;
  return `<span class="ddx-nums">${[
    it("file-text", a.materiais, plural(a.materiais, "material vinculado", "materiais vinculados")),
    it(ICO_MET.questoes, a.questoes, plural(a.questoes, "questão cadastrada", "questões cadastradas")),
    it("circle-x", a.erros, a.erros ? plural(a.erros, "erro no caderno", "erros no caderno") : "Nenhum erro no caderno"),
    it("layers", a.flashcards, plural(a.flashcards, "flashcard", "flashcards")),
    it(ICO_MET.estudado, e.tempoSeg, e.tempoSeg ? `${fmtTempo(e.tempoSeg)} de estudo registrado` : "Nenhum estudo registrado", e.tempoSeg ? fmtTempo(e.tempoSeg) : "0"),
  ].join("")}</span>`;
}
const TIP_ABRIR_DOSSIE = "Abrir o dossiê deste tópico";
function dossieLinhaHTML(t, ix) {
  return linhaTopico({
    id: t.id, nome: nomeNaLinha(t), tipNome: tipNomeLinha(t, tipPrioridade(t, TIP_ABRIR_DOSSIE)), acaoNome: "ir-dossie", dadosNome: { id: t.id }, abreDossie: true,
    detalhe: detalheComSubitens(t, dossieNumerosHTML(t, ix)),
    dados: `<span class="ed-d-rel">${relPillHTML(t)}</span><span class="ed-d-num ed-d-ap">${apSeloHTML(ix.aprov(t.id))}</span>`,
    sinal: sinalRevisao(ix.revisao(t.id)),
    check: checkTopico(t),
    concluido: !!t.concluido, classe: "ddx-linha-73",
  });
}
function dossieCardHTML(t, ix) {
  const ap = ix.aprov(t.id);
  return `<div class="ddx-card${t.concluido ? " is-done" : ""}" data-id="${esc(t.id)}">
    <div class="ddx-card-top">
      <span class="ed-l-chk">${checkTopico(t)}</span>
      <button type="button" class="ed-l-nome ddx-card-nome" data-action="ir-dossie" data-id="${esc(t.id)}" data-tip="${esc(tipNomeLinha(t, TIP_ABRIR_DOSSIE))}"><span class="ed-l-nome-txt">${esc(nomeNaLinha(t))}</span><span class="ed-l-abrir" aria-hidden="true">${icone("external-link")}</span></button>
      <span class="ed-l-sinal">${sinalRevisao(ix.revisao(t.id))}</span>
    </div>
    <div class="ddx-card-dados">
      <span class="ed-d-rel">${relPillHTML(t)}</span>
      <span class="ddx-card-ap">${apSeloHTML(ap)}<span class="ddx-leg">aproveitamento</span></span>
    </div>
    <div class="ddx-card-nums">${detalheComSubitens(t, dossieNumerosHTML(t, ix))}</div>
  </div>`;
}
// «Expandir / Recolher tudo» do Dossiê acompanha os grupos abertos à mão.
function atualizarBotaoTudoDossie(root, store) {
  const b = root.querySelector('.ed-barra-dossie [data-action="dossie-expandir"], .ed-barra-dossie [data-action="dossie-recolher"]');
  if (!b) return;
  const algum = store.get().disciplinas.some((d) => dossieAcAberta.has(d.id));
  b.setAttribute("data-action", algum ? "dossie-recolher" : "dossie-expandir");
  b.setAttribute("aria-label", algum ? "Recolher tudo" : "Expandir tudo");
  b.innerHTML = algum ? rot("Recolher tudo", "Recolher") : rot("Expandir tudo", "Expandir");
}

function discHTML(store, st, d, ix) {
  let tops = st.topicos.filter((t) => t.disciplinaId === d.id);
  // Filtro (tópicos, busca, lacuna): só os que casam; disciplina sem nenhum some.
  if (filtroAtivo()) {
    tops = filtrarTopicos(tops);
    if (!tops.length) return "";
  }
  tops = ordenarTopicos(tops);
  const cob = store.coberturaDeTopicos(tops); // R2-16: «Não cai» fora da conta
  const aberta = selMode || filtroAtivo() || discAcAberta.has(d.id);
  const cor = store.corDisciplina(d.id);
  const acoes = `${itemAbrirPainel(d)}
    <button class="menu-item" data-action="add-top" data-disc="${d.id}"><span class="menu-ico">${icone("plus")}</span> Adicionar tópico</button>
    <button class="menu-item" data-action="ren-disc" data-id="${d.id}"><span class="menu-ico">${icone("square-pen")}</span> Renomear disciplina</button>
    <div class="menu-sep"></div>
    <button class="menu-item menu-item-danger" data-action="del-disc" data-id="${d.id}"><span class="menu-ico">${icone("x")}</span> Remover disciplina</button>`;
  return grupo({
    chave: "e:" + d.id, aberta, classe: "ed-grupo-est",
    cabecalho: cabecalhoDisciplina({ nome: d.nome, cor, feitos: cob.concluidos, total: cob.total, unidade: "tópicos", aberta, acoes, rotuloAcoes: `Ações da disciplina ${d.nome}`, contaAttrs: atributosConta(tops), foraNaoCai: cob.foraNaoCai, tipDisc: true, tipContagem: tipDisciplina(store, tops, ix) }),
    corpo: () => (tops.length ? tops.map((t) => topLinhaHTML(t, ix)).join("") : `<p class="ed-vazio-disc">Sem tópicos ainda. Para incluir, use o menu ··· da disciplina.</p>`),
  });
}

// E10 (F1): os estudados (sessão de estudo ou questão respondida, pelo índice N1) no balão do anel.
export function estudadosTxt(e) {
  return `${e.estudados} de ${e.total} ${e.total === 1 ? "tópico estudado" : "tópicos estudados"} (com sessão de estudo ou questão respondida)`;
}
// E10 (M4): o Mentor divide o tópico cujo nome não traz as partes (com IA; sem ela, a opção some) e
// desfaz a divisão que ele mesmo fez. A divisão que vem do nome não tem item: ela é o próprio edital.
let iaLigadaEd = false;
function itemDividir(t) {
  if (Array.isArray(t.subitens) && t.subitens.some((x) => x.origem === "ia"))
    return `<button class="menu-item" data-action="sub-desfazer" data-id="${t.id}"><span class="menu-ico">${icone("undo-2")}</span> Desfazer a divisão</button>`;
  if (!iaLigadaEd || nomeNaLinha(t) !== t.nome || (Array.isArray(t.subitens) && t.subitens.length)) return "";
  return `<button class="menu-item" data-action="sub-dividir" data-id="${t.id}"><span class="menu-ico">${icone("sparkles")}</span> Dividir em subitens</button>`;
}
// Linha do tópico na Estrutura. O aproveitamento é o do índice único (N1); «—» quando ainda não há
// questão (D18), com a explicação no tooltip.
function topLinhaHTML(t, ix) {
  const ap = ix.aprov(t.id);
  const est = ix.estudo(t.id);
  const nLinks = Array.isArray(t.links) ? t.links.length : 0;
  const partes = [];
  if (est.vezes) partes.push(`Estudado ${est.vezes}×`, haQuantoTempo(est.ultima));
  if (ap.feitas) partes.push(plural(ap.feitas, "questão", "questões"));
  if (nLinks) partes.push(plural(nLinks, "link", "links"));
  const erradas = ap.feitas - ap.acertos;
  const apTip = ap.pct === null ? "Sem questões respondidas neste tópico." : `${ap.acertos} certas · ${erradas} erradas · ${ap.feitas} no total${ap.cor ? "" : `. Com ${APROV_MIN_COR} questões, a cor passa a valer`}`;
  const apHTML = `<span class="ed-ap ed-sem ed-sem-${ap.cor || "na"}" data-tip="${esc(apTip)}">${ap.pct === null ? "—" : ap.pct + "%"}</span>`;
  const sel = topSel.has(t.id);
  return linhaTopico({
    id: t.id, nome: nomeNaLinha(t), tipNome: tipPrioridade(t, t.nome),
    acaoNome: selMode ? "sel-top" : "ir-dossie", dadosNome: { id: t.id }, abreDossie: !selMode,
    // Cada parte fica inteira (espaço inseparável): no celular a quebra cai só entre as partes. O «3/9»
    // dos subitens vem na frente (E10); no modo Selecionar ele não aparece (o clique seleciona).
    detalhe: selMode ? partes.map((x) => esc(x).replace(/ /g, "&nbsp;")).join(" · ") : detalheComSubitens(t, partes.map((x) => esc(x).replace(/ /g, "&nbsp;")).join(" · ")),
    dados: `<span class="ed-d-rel">${relPillHTML(t)}</span><span class="ed-d-num ed-d-ap">${apHTML}</span>`,
    sinal: sinalRevisao(ix.revisao(t.id)),
    check: selMode ? checkSelecao({ on: sel, rotulo: t.nome, id: t.id }) : checkTopico(t),
    concluido: !!t.concluido, selecionado: selMode && sel, classe: selMode ? "" : "ed-hover-top",
    acoes: `<button class="menu-item" data-action="ren-top" data-id="${t.id}"><span class="menu-ico">${icone("square-pen")}</span> Renomear</button>
      <button class="menu-item" data-action="add-link-top" data-id="${t.id}"><span class="menu-ico">${icone("link")}</span> Anexar link</button>
      ${itemDividir(t)}
      <div class="menu-sep"></div>
      <button class="menu-item menu-item-danger" data-action="del-top" data-id="${t.id}"><span class="menu-ico">${icone("x")}</span> Remover tópico</button>`,
    rotuloAcoes: `Ações do tópico ${t.nome}`,
  });
}

// Métricas inline de um tópico a partir das sessões: total de questões feitas,
// % de aproveitamento (null se nenhuma questão) e a última data estudada.
// Hover-preview de tópico (desktop): mini-card flutuante com os números, sem clicar/navegar.
let hoverCardEl = null, hoverTimerEd = null, hoverGlobaisLigados = false;
// O cartão vive FORA do #content (filho do body), então nenhum re-render o alcança: quem o
// abriu tem de fechá-lo. Clicar no tópico navega e apaga a linha do DOM — o `mouseleave`
// nunca chega, e o cartão ficava ligado por cima de todas as telas seguintes até recarregar.
function fecharHoverPreview() {
  clearTimeout(hoverTimerEd);
  if (hoverCardEl) hoverCardEl.classList.remove("on");
}
// F73 (D16): por DELEGAÇÃO na raiz, para valer também nas linhas que entram depois (corpo adiado
// dos grupos) e no cursinho (`.ed-hover-top .ed-l-nome`).
const SEL_HOVER = ".ed-top-link[data-id], .ed-hover-top .ed-l-nome[data-id]";
function ligarHoverPreview(root, store) {
  if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) return; // só desktop/mouse
  root.__hoverStore = store;
  if (!root.__hoverLigado) {
    root.__hoverLigado = true;
    root.addEventListener("mouseover", (e) => {
      const el = e.target.closest?.(SEL_HOVER);
      if (!el || (e.relatedTarget && el.contains(e.relatedTarget))) return;
      clearTimeout(hoverTimerEd);
      hoverTimerEd = setTimeout(() => mostrarHoverTopico(el, root.__hoverStore), 350);
    });
    root.addEventListener("mouseout", (e) => {
      const el = e.target.closest?.(SEL_HOVER);
      if (!el || (e.relatedTarget && el.contains(e.relatedTarget))) return;
      fecharHoverPreview();
    });
    root.addEventListener("click", (e) => { if (e.target.closest?.(SEL_HOVER)) fecharHoverPreview(); }); // navega e destrói a âncora
  }
  // Globais UMA vez só: `ligarHoverPreview` roda a cada render do Edital, e o listener de
  // scroll era reempilhado em todos eles (vazamento).
  if (hoverGlobaisLigados) return;
  hoverGlobaisLigados = true;
  window.addEventListener("scroll", fecharHoverPreview, { passive: true });
  document.addEventListener("pointerdown", fecharHoverPreview, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") fecharHoverPreview(); });
}
function mostrarHoverTopico(el, store) {
  // A espera de 350ms pode terminar DEPOIS de o clique já ter trocado de tela. Numa âncora
  // solta do DOM o getBoundingClientRect() devolve tudo zero e o cartão ia parar no canto
  // (8,8), tapando o menu — sem nunca mais receber um mouseleave que o fechasse.
  if (!el.isConnected) return;
  const st = store.get();
  const id = el.getAttribute("data-id");
  const t = st.topicos.find((x) => x.id === id);
  if (!t) return;
  aprovIdx = store.aproveitamentoTopicos(); // a prévia abre fora do render: índice do momento
  const s = statsTopico(store, st, id);
  const nivel = s.cor || "na";
  const rel = relLabel(t);
  const nMat = (st.documentos || []).filter((d) => d.topicoId === id || (d.topicoIds || []).includes(id)).length;
  const nFc = (st.flashcards || []).filter((f) => f.topicoId === id).length;
  const nQ = (st.questoes || []).filter((q) => q.topicoId === id).length;
  if (!hoverCardEl) { hoverCardEl = document.createElement("div"); hoverCardEl.className = "ed-hovercard"; document.body.appendChild(hoverCardEl); }
  hoverCardEl.innerHTML = `
    <div class="ed-hc-nome">${esc(nomeCurtoHc(t.nome))}${t.concluido ? ` ${icone("check")}` : ""}</div>
    <div class="ed-hc-row"><span class="ed-sem ed-sem-${nivel}"><i class="ed-sem-dot"></i>${s.pct === null ? "sem questões" : s.pct + "%"}</span>${rel ? `<span class="ed-hc-rel">${esc(rel)}</span>` : ""}</div>
    <div class="ed-hc-stats">${plural(nMat, "material", "materiais")} · ${plural(nQ, "questão", "questões")} · ${plural(nFc, "flashcard", "flashcards")}</div>
    <div class="ed-hc-stats">${s.ultima ? `Última vez: ${fmtData(s.ultima)}` : "Ainda não estudado"}</div>`;
  const r = el.getBoundingClientRect();
  const w = 280;
  hoverCardEl.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + "px";
  const th = hoverCardEl.offsetHeight || 96;
  const abaixo = r.bottom + th + 10 < window.innerHeight;
  hoverCardEl.style.top = (abaixo ? r.bottom + 8 : r.top - th - 8) + "px";
  hoverCardEl.classList.add("on");
}

// v0.24i: a prévia mostra só o começo do nome (o trecho antes do primeiro «·», até 90 caracteres).
// Com os nomes reais do edital (centenas de caracteres), o nome inteiro em negrito virava um bloco
// que cobria a própria tabela, que já mostra o nome por extenso.
function nomeCurtoHc(nome) { const n = String(nome || "").split(" · ")[0]; return n.length > 90 ? n.slice(0, 88).replace(/[\s,;:]+\S*$/, "") + "…" : n; }
// N1 (Frente 73): o aproveitamento vem do índice único do store (tentativas + questões da sessão);
// antes só contava as da sessão, e quem resolvia no app via «Sem dado».
function statsTopico(store, st, topicoId) {
  let ultima = "";
  for (const s of st.sessoes) if (s.topicoId === topicoId && s.data > ultima) ultima = s.data;
  const ap = store.aproveitamentoTopico(topicoId, aprovIdx);
  return { questoes: ap.feitas, acertos: ap.acertos, pct: ap.pct, cor: ap.cor, ultima };
}
function haQuantoTempo(iso) {
  if (!iso) return "nunca";
  const hoje = new Date();
  const hojeISO = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
  const [ay, am, ad] = diaLocal(iso).split("-").map(Number);
  const [by, bm, bd] = hojeISO.split("-").map(Number);
  const n = Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
  if (n <= 0) return "hoje";
  if (n === 1) return "ontem";
  return `há ${n} dias`;
}

// ---- Impressão por vista (F73 E7: A23, D22, N15, N28) ----------------------------------------------
// Cada vista imprime o que mostra: o mesmo filtro, a mesma ordem, uma seção por disciplina (peças em
// edital-pecas.js). Disciplina sem tópico no filtro não sai; sem filtro, sai com «Sem tópicos».
function recorteTela({ comOrdem = true } = {}) {
  const partes = [];
  const q = String(filtroEd.busca || "").trim();
  if (q) partes.push(`Busca: “${q}”`);
  if (filtroEd.sel.length) partes.push(plural(filtroEd.sel.length, "tópico escolhido", "tópicos escolhidos"));
  if (filtroEd.pronto && LACUNAS_ROTULO[filtroEd.pronto]) partes.push(`Lacuna: ${LACUNAS_ROTULO[filtroEd.pronto]}`);
  const o = ORDENAR_OPCOES.find((x) => x.v === topSort);
  if (comOrdem && o && o.v !== "custom") partes.push(`Ordem: ${o.nome}`);
  return printRecorte(partes);
}
function topicosDaVista(st, d) {
  const todos = st.topicos.filter((t) => t.disciplinaId === d.id);
  const tops = filtroAtivo() ? filtrarTopicos(todos) : todos;
  return { todos, tops: ordenarTopicos(tops), some: filtroAtivo() && !tops.length };
}
const relPrint = (t) => (relNamedValor(t) === "sem" ? "—" : esc(relNamedNome(t)));
const apPrint = (ap) => (ap.pct === null ? "—" : `${ap.pct}% <span class="print-meta">(${ap.acertos} de ${ap.feitas})</span>`);
const nadaNoFiltro = `<p class="print-meta">Nenhum tópico no filtro.</p>`;
// ESTRUTURA: a lista com ✓, relevância e aproveitamento.
function printEdital(st, store) {
  if (!st.disciplinas.length) return "<p>Nenhuma disciplina.</p>";
  const idx = store.aproveitamentoTopicos();
  const secoes = st.disciplinas.map((d) => {
    const { todos, tops, some } = topicosDaVista(st, d);
    if (some) return "";
    const cob = store.coberturaDeTopicos(todos);
    const linhas = tops.map((t) => [PRINT_CHK(t.concluido), esc(t.nome) + (t.previsaoAula ? ` <span class="print-meta">(aula prevista)</span>` : ""), relPrint(t), apPrint(store.aproveitamentoTopico(t.id, idx))]);
    return printSecao(d.nome, `${cob.concluidos} de ${plural(cob.total, "tópico concluído", "tópicos concluídos")}`, printTabela({ colunas: [{ rot: "", w: "18px" }, { rot: "Tópico" }, { rot: "Relevância", w: "84px" }, { rot: "Aproveitamento", n: true, w: "120px" }], linhas }));
  }).filter(Boolean);
  return recorteTela() + (secoes.join("") || nadaNoFiltro);
}
// DOSSIÊ POR TÓPICO: a tabela com os números de cada tópico (o aproveitamento pela conta da tela, N1).
function printDossie(st, store) {
  if (!st.disciplinas.length) return "<p>Nenhuma disciplina.</p>";
  const idx = store.aproveitamentoTopicos();
  const conta = (arr, chave) => { const m = new Map(); for (const it of arr) for (const k of [].concat(chave(it) || [])) if (k) m.set(k, (m.get(k) || 0) + 1); return m; };
  const mat = conta(st.documentos || [], (d) => (Array.isArray(d.topicoIds) && d.topicoIds.length ? d.topicoIds : d.topicoId));
  const qs = conta(st.questoes || [], (x) => x.topicoId);
  const fcs = conta(st.flashcards || [], (x) => x.topicoId);
  const tempo = new Map();
  for (const x of st.sessoes) if (x.topicoId) tempo.set(x.topicoId, (tempo.get(x.topicoId) || 0) + (x.tempoSeg || 0));
  const secoes = st.disciplinas.map((d) => {
    const { todos, tops, some } = topicosDaVista(st, d);
    if (some) return "";
    const cob = store.coberturaDeTopicos(todos);
    const linhas = tops.map((t) => [PRINT_CHK(t.concluido), esc(t.nome), relPrint(t), apPrint(store.aproveitamentoTopico(t.id, idx)), mat.get(t.id) || 0, qs.get(t.id) || 0, fcs.get(t.id) || 0, tempo.get(t.id) ? fmtTempo(tempo.get(t.id)) : "0"]);
    return printSecao(d.nome, `${cob.concluidos} de ${plural(cob.total, "tópico concluído", "tópicos concluídos")}`, printTabela({ colunas: [{ rot: "", w: "18px" }, { rot: "Tópico" }, { rot: "Relevância", w: "78px" }, { rot: "Aproveitamento", n: true, w: "108px" }, { rot: "Materiais", n: true, w: "60px" }, { rot: "Questões", n: true, w: "58px" }, { rot: "Flashcards", n: true, w: "66px" }, { rot: "Tempo", n: true, w: "58px" }], linhas }));
  }).filter(Boolean);
  return recorteTela() + (secoes.join("") || nadaNoFiltro);
}
// PLANO DO CURSINHO, «Ver por aula»: as aulas na ordem, por disciplina, com o ✓ da aula e o dos tópicos.
// Como na tela, o filtro não vale aqui.
function printCursinho(st, store) {
  const aulas = st.aulas || [];
  if (!aulas.length) return "<p>Nenhuma aula no plano do cursinho.</p>";
  const regua = store.disciplinaDePlano();
  const grupos = [];
  const idx = new Map();
  for (const a of aulas) {
    const d = regua.get(a.id);
    const nome = (d && d.nome) || "Sem disciplina";
    if (!idx.has(nome)) { idx.set(nome, grupos.length); grupos.push({ nome, itens: [] }); }
    grupos[idx.get(nome)].itens.push(a);
  }
  return grupos.map((g) => {
    const ca = contagemAulas(g.itens);
    const linhas = g.itens.map((a) => {
      const ea = estadoAula(st, a);
      const tops = ea.tops.map((t) => `${t.concluido ? "✓ " : ""}${esc(t.nome)}`);
      return [PRINT_CHK(ea.concluida), `<b>${esc(nomeCurtoAula(a, g.nome))}</b>${tops.length ? `<div class="print-meta">No edital: ${tops.join(" · ")}</div>` : ""}`, `${ea.feitos}/${ea.tops.length}`];
    });
    return printSecao(g.nome, `${ca.concluidas} de ${plural(ca.total, "aula concluída", "aulas concluídas")}`, printTabela({ colunas: [{ rot: "", w: "18px" }, { rot: "Aula" }, { rot: "Tópicos", n: true, w: "60px" }], linhas }));
  }).join("");
}
// PLANO DO CURSINHO, «Ver por tópico»: os tópicos (filtro e ordem da tela) com as aulas de cada um.
function printCursinhoTopico(st, store) {
  if (!st.disciplinas.length) return "<p>Nenhuma disciplina.</p>";
  const regua = store.disciplinaDePlano();
  const aulasDoTop = new Map();
  for (const a of st.aulas || []) for (const id of a.topicoIds || []) { if (!aulasDoTop.has(id)) aulasDoTop.set(id, []); aulasDoTop.get(id).push(a); }
  const secoes = st.disciplinas.map((d) => {
    const { todos, tops, some } = topicosDaVista(st, d);
    if (some) return "";
    const cob = store.coberturaDeTopicos(todos);
    const linhas = tops.map((t) => {
      const as = (aulasDoTop.get(t.id) || []).map((a) => { const da = regua.get(a.id); return esc(nomeCurtoAula(a, da && da.nome)); });
      return [PRINT_CHK(t.concluido), esc(t.nome), relPrint(t), as.length ? as.join(" · ") : `<span class="print-meta">sem aula do cursinho</span>`];
    });
    return printSecao(d.nome, `${cob.concluidos} de ${plural(cob.total, "tópico concluído", "tópicos concluídos")}`, printTabela({ colunas: [{ rot: "", w: "18px" }, { rot: "Tópico" }, { rot: "Relevância", w: "84px" }, { rot: "Aulas" }], linhas }));
  }).filter(Boolean);
  return recorteTela() + (secoes.join("") || nadaNoFiltro);
}

// REVISÃO EM LOTE — a etapa de conferir antes de adicionar (v0.21, auditorias de 01/12/2026).
//
// Substitui o preview-formulário (todo item aberto em <input>/<textarea>, «✕» que apagava na
// hora) por uma leitura limpa:
//   • cada item tem «incluir» (marcado por padrão) — aceitar uma parte e deixar outra de fora,
//     sem apagar nada; «Marcar todas» / «Nenhuma» no topo;
//   • dois modos: LISTA (1 linha por item, para bater o olho) e UMA A UMA (um item inteiro por
//     vez, com Anterior/Próxima e as setas ← →);
//   • editar é sob demanda e só no item aberto (✎); o resto continua texto;
//   • filtro «Atenção (N)» quando algum item tem problema (sem gabarito, verso vazio…);
//   • rodapé fixo com o verbo e a contagem real («Adicionar 18 de 24 questões»).
//
// O ESTADO mora em memória (não no DOM): `itens` é o array do fluxo e `pv` guarda modo, filtro,
// cursor, item em edição e o conjunto dos que ficaram de fora (por índice — nada é removido do
// array, então os índices não mudam). Quem usa fornece um ADAPTADOR com o desenho do conteúdo:
//
//   { singular, plural, verbo,                      // «questão», «questões», «Adicionar»
//     atencao(item) → "" | "motivo curto",           // item que pede conferência
//     linha(item, i, ctx) → HTML do item em leitura  // ctx = { pv, modo: "lista"|"uma", espiado }
//     editor(item, i) → HTML dos campos | null       // null = item não se edita aqui
//     lerEditor(el, item)                            // copia os campos do editor para o item
//     editavel?(item) → false para itens que não se editam (padrão: todos, se houver editor)
//     numero?(item, i) → número exibido (padrão i + 1; a prova usa a numeração oficial)
//     titulo?(item) → texto curto do item, para os rótulos acessíveis («Incluir tarefa: …»)
//     legenda?() → linha curta no topo explicando o efeito (ex.: «cada meta vira tarefa…»)
//     foraInicial?(item, i, itens) → true para começar DE FORA (ex.: já existe / repetido)
//     alertaNaLinha?: true quando a própria linha já mostra a correção (ex.: «Qual é a correta?»);
//       senão o kit escreve o motivo da atenção na linha (fundo colorido sem motivo não diz nada)
//     filtrosExtra?: [{ f, rot, teste(item, i) }] — filtros próprios (ex.: «Já no sistema»)
//     rotulos?: { fora, pedemAtencao(n) } — nomes próprios do fluxo; semFiltroAtencao: true quando
//       os filtros próprios já separam os casos (evita «Atenção» e «Incompletas» com os mesmos itens)
//     rotuloPe?(n, total, incluidos) → texto do botão principal
//     travado?(item) → texto: o item não pode ser incluído (ex.: «já no acervo»); a caixa fica
//       desabilitada com o motivo no nome acessível
//     limite?: n — lista longa mostra n itens e «Mostrar mais» (pv.limite cresce)
//     masc?: true quando o substantivo é masculino («itens» → «incluídos», «Todos»)
//     ferramentas?() → HTML extra no topo (ex.: «Tópico para todas»)
//     grupo?(item) → { chave, rotulo, ordem }   // agrupa a LISTA (ex.: cronograma por dia)
//     resumoGrupo?(incluidos, todos) → texto ao lado do rótulo do grupo (ex.: «2h10»)
//     grupoRecolhivel?: true — grupos começam recolhidos, com «Marcar todos» por grupo (v0.29)
//     semMarcarTodas?: true — sem «Marcar todos» geral (ação ampla demais; a escolha é por grupo)
//     semAvisoVazio?: true — nada incluído é o estado inicial normal, sem o aviso de lista vazia
//     rotuloDescartar?: texto do botão de descartar (padrão «Descartar»)
//     rotuloPe?(n, total) → texto do botão principal
//     podeAceitar?(incluidos, itens, pv) → false desliga o botão principal (padrão: ao menos 1
//       incluído). Comparações usam: desmarcar uma renomeação também tem efeito }
//
// Ações (data-action) tratadas aqui: pv-incluir, pv-todas, pv-nenhuma, pv-filtro, pv-modo,
// pv-ant, pv-prox, pv-ir, pv-editar, pv-concluir, pv-cancelar, pv-espiar. As do rodapé
// (voltar/descartar/aceitar) são do chamador, com os nomes que ele passar em `acoesPe`.
import { esc } from "./util.js";
import { icone } from "./icones.js";

export function novoPv() {
  return { modo: "lista", filtro: "todos", cursor: 0, editando: -1, fora: new Set(), espiar: new Set() };
}

// Índices visíveis no filtro atual (sempre em ordem).
function visiveis(itens, pv, ad) {
  const idx = itens.map((_, i) => i);
  if (pv.filtro === "atencao") return idx.filter((i) => ad.atencao(itens[i]));
  if (pv.filtro === "fora") return idx.filter((i) => pv.fora.has(i));
  const extra = (ad.filtrosExtra || []).find((x) => x.f === pv.filtro);
  if (extra) return idx.filter((i) => extra.teste(itens[i], i));
  return idx;
}

// Texto principal do item. Na LISTA fica em 2 linhas e abre o item no modo «uma por vez» ao
// clicar (ou Enter); no «uma por vez» aparece inteiro.
export function pvTexto(html, i, modo) {
  return modo === "lista"
    ? `<div class="pv-texto is-curto" id="pv-txt-${i}" data-action="pv-ir" data-i="${i}" role="button" tabindex="0" data-tip="Abrir para ler inteiro">${html}</div>`
    : `<div class="pv-texto" id="pv-txt-${i}">${html}</div>`;
}

// Escolha única dentro do editor (ex.: motivo do erro): botões com data-pv-opcao="grupo" e
// data-v="valor". Só alternam a marca (pvAcoes liga o clique); lerEditor lê com pvValorOpcao.
export function pvOpcoesHTML(grupo, opcoes, atual) {
  return `<div class="seg pv-seg" role="group">${opcoes.map((o) => `<button type="button" class="${o.v === atual ? "on" : ""}" data-pv-opcao="${esc(grupo)}" data-v="${esc(o.v)}" aria-pressed="${o.v === atual}">${esc(o.rot)}</button>`).join("")}</div>`;
}
export function pvValorOpcao(el, grupo) {
  const on = el.querySelector(`[data-pv-opcao="${grupo}"].on`);
  return on ? on.dataset.v : null;
}

export function pvIncluidos(itens, pv) {
  return itens.filter((_, i) => !pv.fora.has(i));
}

function contar(n, ad) {
  return `${n} ${n === 1 ? ad.singular : ad.plural}`;
}

const flex = (ad, f, m) => (ad.masc ? m : f);

// Nome acessível com contexto: «questão 3: São atributos do ato…» — ao percorrer vários
// controles iguais com o leitor de tela, a pessoa sabe de qual item é cada um.
// Título curto vai inteiro no nome; título longo (enunciado) NÃO é cortado: o nome fica
// «questão 3» e o texto completo chega como descrição (aria-describedby → pvTexto).
function nomeItem(ad, it, n) {
  const t = String((ad.titulo ? ad.titulo(it) : "") || "").replace(/\s+/g, " ").trim();
  return `${ad.singular} ${n}${t && t.length <= 60 ? `: ${t}` : ""}`;
}

function checkHTML(i, dentro, rotulo, travado) {
  if (travado) return `<button type="button" class="pv-check is-travado" role="checkbox" aria-checked="false" aria-disabled="true" aria-label="${esc(rotulo)}: ${esc(travado)}" data-tip="${esc(travado)}" disabled></button>`;
  return `<button type="button" class="pv-check${dentro ? " on" : ""}" role="checkbox" aria-checked="${dentro}" aria-label="Incluir ${esc(rotulo)}" aria-describedby="pv-txt-${i}" data-action="pv-incluir" data-i="${i}" data-tip="${dentro ? "Incluído, clique para deixar de fora" : "Fora, clique para incluir"}">${dentro ? icone("check") : ""}</button>`;
}

function editorHTML(itens, i, ad) {
  return `<div class="pv-editor" data-pv-editor="${i}">
      ${ad.editor(itens[i], i)}
      <div class="pv-editor-acoes">
        <button type="button" class="btn btn-ghost btn-sm" data-action="pv-cancelar">Cancelar</button>
        <button type="button" class="btn btn-soft btn-sm" data-action="pv-concluir">${icone("check")} Concluir</button>
      </div>
    </div>`;
}

function itemListaHTML(itens, i, pv, ad) {
  const it = itens[i];
  const dentro = !pv.fora.has(i);
  const alerta = ad.atencao(it);
  const editando = pv.editando === i;
  const podeEditar = !!ad.editor && (ad.editavel ? ad.editavel(it) : true);
  return `<li class="pv-item${dentro ? "" : " is-fora"}${alerta ? " is-alerta" : ""}${editando ? " is-editando" : ""}" data-i="${i}">
      ${checkHTML(i, dentro, nomeItem(ad, it, ad.numero ? ad.numero(it, i) : i + 1), ad.travado ? ad.travado(it) : "")}
      <span class="pv-num">${ad.numero ? ad.numero(it, i) : i + 1}</span>
      <div class="pv-conteudo">
        ${editando ? editorHTML(itens, i, ad) : ad.linha(it, i, { pv, modo: "lista", espiado: pv.espiar.has(i) })}
        ${!editando && alerta && !(typeof ad.alertaNaLinha === "function" ? ad.alertaNaLinha(it) : ad.alertaNaLinha) ? `<span class="pv-alerta-tag pv-alerta-linha">${icone("triangle-alert")} ${esc(alerta)}</span>` : ""}
      </div>
      ${!editando && podeEditar ? `<button type="button" class="pv-ico" data-action="pv-editar" data-i="${i}" aria-label="Editar ${esc(nomeItem(ad, it, ad.numero ? ad.numero(it, i) : i + 1))}" data-tip="Editar">${icone("pencil-line")}</button>` : ""}
    </li>`;
}

function umaHTML(itens, vis, pv, ad) {
  if (!vis.length) return `<p class="pv-vazio">Nenhum item neste filtro.</p>`;
  const pos = Math.min(Math.max(pv.cursor, 0), vis.length - 1);
  pv.cursor = pos;
  const i = vis[pos];
  const it = itens[i];
  const dentro = !pv.fora.has(i);
  const alerta = ad.atencao(it);
  const editando = pv.editando === i;
  const podeEditar = !!ad.editor && (ad.editavel ? ad.editavel(it) : true);
  return `<div class="pv-uma${dentro ? "" : " is-fora"}${alerta ? " is-alerta" : ""}" data-i="${i}">
      <div class="pv-uma-topo">
        <span class="pv-uma-pos"><b class="pv-mono">${pos + 1}</b> de ${vis.length}${ad.numero ? ` <span class="pv-muted">· nº ${esc(String(ad.numero(it, i)))}</span>` : ""}</span>
        ${alerta ? `<span class="pv-alerta-tag">${icone("triangle-alert")} ${esc(alerta)}</span>` : ""}
        <span class="pv-sp"></span>
        ${!editando && podeEditar ? `<button type="button" class="btn btn-ghost btn-sm" data-action="pv-editar" data-i="${i}">${icone("pencil-line")} Editar</button>` : ""}
      </div>
      <div class="pv-uma-corpo">
        ${editando ? editorHTML(itens, i, ad) : ad.linha(it, i, { pv, modo: "uma", espiado: pv.espiar.has(i) })}
      </div>
      <div class="pv-uma-nav">
        <button type="button" class="btn btn-ghost" data-action="pv-ant" ${pos === 0 ? "disabled" : ""} aria-label="Anterior">${icone("chevron-left")} Anterior</button>
        <button type="button" class="pv-decisao${dentro ? " on" : ""}" data-action="pv-incluir" data-i="${i}" data-avancar="1" aria-pressed="${dentro}">
          ${dentro ? `${icone("check")} ${flex(ad, "Incluída", "Incluído")}` : `${icone("x")} Fora`}
        </button>
        <button type="button" class="btn btn-ghost" data-action="pv-prox" ${pos >= vis.length - 1 ? "disabled" : ""} aria-label="Próxima">Próxima ${icone("chevron-right")}</button>
      </div>
      <p class="pv-dica">Setas <kbd>←</kbd> <kbd>→</kbd> para navegar. Clique em «${flex(ad, "Incluída", "Incluído")}» para deixar de fora e já ir para a próxima.</p>
    </div>`;
}

function listaHTML(itens, vis, pv, ad) {
  if (!ad.grupo) return `<ul class="pv-lista">${vis.map((i) => itemListaHTML(itens, i, pv, ad)).join("")}</ul>`;
  const grupos = new Map();
  for (const i of vis) {
    const g = ad.grupo(itens[i]);
    if (!grupos.has(g.chave)) grupos.set(g.chave, { ...g, idx: [] });
    grupos.get(g.chave).idx.push(i);
  }
  return [...grupos.values()]
    .sort((a, b) => String(a.ordem).localeCompare(String(b.ordem)))
    .map((g) => {
      const dentro = g.idx.filter((i) => !pv.fora.has(i)).map((i) => itens[i]);
      const resumo = ad.resumoGrupo ? ad.resumoGrupo(dentro, g.idx.map((i) => itens[i])) : "";
      if (ad.grupoRecolhivel) {
        // Grupo recolhido por padrão (lista longa): o cabeçalho abre/fecha, e «Marcar todos»
        // inclui ou tira o grupo inteiro de uma vez.
        const aberto = !!(pv.abertos && pv.abertos.has(g.chave));
        const todosDentro = dentro.length === g.idx.length;
        const gid = "pvg-" + String(g.chave).replace(/[^\w-]/g, "_");
        return `<section class="pv-grupo pv-grupo-rec${aberto ? " is-aberto" : ""}">
          <div class="pv-grupo-cab">
            <button type="button" class="pv-grupo-abrir" data-action="pv-grupo-abrir" data-g="${esc(g.chave)}" aria-expanded="${aberto}" aria-controls="${gid}">${icone(aberto ? "chevron-down" : "chevron-right")}<span title="${esc(g.rotulo)}">${esc(g.rotulo)}</span>${resumo ? `<span class="pv-grupo-resumo">${esc(resumo)}</span>` : ""}</button>
            <button type="button" class="lnk small pv-grupo-todos" data-action="pv-grupo" data-g="${esc(g.chave)}" aria-label="${todosDentro ? "Desmarcar" : "Marcar"} todos de ${esc(g.rotulo)}">${todosDentro ? "Desmarcar todos" : "Marcar todos"}</button>
          </div>
          ${aberto ? `<ul class="pv-lista" id="${gid}">${g.idx.map((i) => itemListaHTML(itens, i, pv, ad)).join("")}</ul>` : ""}
        </section>`;
      }
      return `<section class="pv-grupo">
          <h4 class="pv-grupo-cab"><span>${esc(g.rotulo)}</span>${resumo ? `<span class="pv-grupo-resumo">${esc(resumo)}</span>` : ""}</h4>
          <ul class="pv-lista">${g.idx.map((i) => itemListaHTML(itens, i, pv, ad)).join("")}</ul>
        </section>`;
    })
    .join("");
}

// Markup completo da revisão. `acoesPe` = { voltar, descartar, aceitar } (nomes de data-action).
// `opts.inline`: a revisão mora na própria página (não numa janela) — sem margens de janela.
export function pvHTML(itens, pv, ad, acoesPe, opts = {}) {
  // 1ª renderização: o que já existe (ou se repete) começa de fora — incluir é escolha explícita.
  if (!pv.iniciado) {
    pv.iniciado = true;
    if (ad.foraInicial) itens.forEach((it, i) => { if (ad.foraInicial(it, i, itens)) pv.fora.add(i); });
  }
  const total = itens.length;
  const nFora = [...pv.fora].filter((i) => i < total).length;
  const n = total - nFora;
  const nAtencao = itens.filter((it) => ad.atencao(it)).length;
  if (pv.filtro === "atencao" && !nAtencao) pv.filtro = "todos";
  if (pv.filtro === "fora" && !nFora) pv.filtro = "todos";
  const fx = (ad.filtrosExtra || []).find((x) => x.f === pv.filtro);
  if (fx && !itens.some((it, i) => fx.teste(it, i))) pv.filtro = "todos";
  const vis = visiveis(itens, pv, ad);

  const filtro = (f, rot, qtd, cls = "") => `<button type="button" class="pv-filtro${pv.filtro === f ? " on" : ""} ${cls}" data-action="pv-filtro" data-f="${f}" aria-pressed="${pv.filtro === f}">${rot} <span class="pv-mono">${qtd}</span></button>`;
  const modo = (m, ico, rot) => `<button type="button" class="${pv.modo === m ? "on" : ""}" data-action="pv-modo" data-m="${m}" aria-pressed="${pv.modo === m}">${icone(ico)} ${rot}</button>`;

  const cab = `<div class="pv-cab">
      <div class="pv-resumo">
        <span class="pv-total"><b class="pv-mono">${total}</b> ${total === 1 ? ad.singular : ad.plural}</span>
        <span class="pv-sep">·</span>
        <span><b class="pv-mono">${n}</b> ${n === 1 ? flex(ad, "incluída", "incluído") : flex(ad, "incluídas", "incluídos")}</span>
        ${nAtencao ? `<span class="pv-sep">·</span><span class="pv-atencao-txt">${icone("triangle-alert")} ${ad.rotulos && ad.rotulos.pedemAtencao ? ad.rotulos.pedemAtencao(nAtencao) : `${nAtencao} ${nAtencao === 1 ? "pede" : "pedem"} atenção`}</span>` : ""}
        <span class="pv-sp"></span>
        <div class="seg pv-modos" role="group" aria-label="Como ver">${modo("lista", "list", "Lista")}${modo("uma", "layout-panel-top", flex(ad, "Uma por vez", "Um por vez"))}</div>
      </div>
      <div class="pv-barra">
        <div class="pv-filtros" role="group" aria-label="Filtrar">
        ${filtro("todos", flex(ad, "Todas", "Todos"), total)}
        ${nAtencao && !ad.semFiltroAtencao ? filtro("atencao", "Atenção", nAtencao, "is-alerta") : ""}
        ${nFora ? filtro("fora", (ad.rotulos && ad.rotulos.fora) || "Fora", nFora) : ""}
        ${(ad.filtrosExtra || []).map((x) => { const q = itens.filter((it, i) => x.teste(it, i)).length; return q ? filtro(x.f, x.rot, q) : ""; }).join("")}
        </div>
        <div class="pv-sel-acoes" role="group" aria-label="Seleção">
        ${ad.ferramentas ? ad.ferramentas(pv) : ""}
        ${ad.semMarcarTodas ? "" : `<button type="button" class="lnk pv-lnk" data-action="pv-todas" ${nFora ? "" : "disabled"}>${flex(ad, "Marcar todas", "Marcar todos")}</button>`}
        ${ad.semMarcarTodas
          ? (n ? `<button type="button" class="lnk pv-lnk" data-action="pv-nenhuma">Desmarcar todos</button>` : "")
          : `<button type="button" class="lnk pv-lnk" data-action="pv-nenhuma" ${n ? "" : "disabled"}>${flex(ad, "Nenhuma", "Nenhum")}</button>`}
        </div>
      </div>
      ${ad.legenda ? `<p class="pv-legenda">${icone("info")}<span>${ad.legenda()}</span></p>` : ""}
    </div>`;

  // Lista longa (ex.: Código Civil, 2.000 artigos): mostra em blocos, para o redesenho de cada
  // clique não refazer milhares de linhas.
  const lim = ad.limite ? (pv.limite || ad.limite) : Infinity;
  const visLista = vis.slice(0, lim);
  const mais = vis.length - visLista.length;
  const corpo = pv.modo === "uma"
    ? umaHTML(itens, vis, pv, ad)
    : vis.length
      ? listaHTML(itens, visLista, pv, ad) + (mais > 0 ? `<button type="button" class="btn btn-ghost pv-mais" data-action="pv-mais">Mostrar mais ${Math.min(mais, ad.limite)} <span class="pv-muted">(faltam ${mais})</span></button>` : "")
      : `<p class="pv-vazio">Nenhum item neste filtro.</p>`;

  const pode = ad.podeAceitar ? !!ad.podeAceitar(pvIncluidos(itens, pv), itens, pv) : n > 0;
  const rotulo = ad.rotuloPe ? ad.rotuloPe(n, total, pvIncluidos(itens, pv)) : `${ad.verbo} ${n === total ? contar(n, ad) : `${n} de ${contar(total, ad)}`}`;
  const pe = `<div class="pv-pe">
      ${acoesPe.voltar ? `<button type="button" class="btn btn-ghost" data-action="${acoesPe.voltar}" data-tip-pos="cima-esq" data-tip="Volta à entrada para corrigir e revisar de novo.">${icone("arrow-left")} Voltar</button>` : ""}
      <span class="pv-sp"></span>
      <button type="button" class="btn btn-ghost pv-descartar" data-action="${acoesPe.descartar}">${esc(ad.rotuloDescartar || "Descartar")}</button>
      <button type="button" class="btn btn-primary" data-action="${acoesPe.aceitar}" ${pode ? "" : "disabled"}>${esc(rotulo)}</button>
    </div>`;
  // Fluxo em que NADA vem marcado de propósito (semAvisoVazio): começar vazio não é erro.
  const vazio = !pode && !ad.semAvisoVazio ? `<p class="pv-aviso-vazio">Nenhum item incluído. Marque ao menos um, ou volte para corrigir a entrada.</p>` : "";

  return `<div class="pv-shell${opts.inline ? " pv-shell--inline" : ""}" data-pv-modo="${pv.modo}">${cab}${vazio}${corpo}${pe}</div>`;
}

// Copia o editor aberto (se houver) para o item. Chamar antes de QUALQUER ação que mude de
// tela, para não perder o que foi digitado.
export function pvSalvarEdicao(corpo, itens, pv, ad) {
  if (pv.editando < 0) return;
  const el = corpo.querySelector(`[data-pv-editor="${pv.editando}"]`);
  if (el && itens[pv.editando]) ad.lerEditor(el, itens[pv.editando]);
}

// Mapa de ações do kit. `get()` devolve { itens, pv, ad } atuais (o preview pode ser trocado
// entre renders). Liga também as setas ← → do modo «uma por vez» (uma vez, no corpo).
const LIGADOS = new WeakMap();
const FOCO_LIGADO = new WeakSet();

// Foco de teclado nunca atrás dos fixos (cabeçalho/rodapé da revisão e barra inferior do
// celular). Exportada: as árvores (Edital, Aulas) usam a mesma regra. Liga 1x por contêiner.
export function pvFocoVisivel(corpo) {
  if (!corpo || FOCO_LIGADO.has(corpo)) return;
  FOCO_LIGADO.add(corpo);
  corpo.addEventListener("focusin", (e) => {
    const alvo = e.target;
    const shell = alvo.closest?.(".pv-shell");
    if (!shell || alvo.closest(".pv-cab, .pv-pe")) return;
    requestAnimationFrame(() => {
      const b = alvo.getBoundingClientRect();
      const cab = shell.querySelector(".pv-cab");
      const pe = shell.querySelector(".pv-pe");
      const nav = [...document.querySelectorAll(".mobile-bottombar")].find((x) => x.getBoundingClientRect().height > 0);
      const topo = cab && getComputedStyle(cab).position === "sticky" ? cab.getBoundingClientRect().bottom : corpo.getBoundingClientRect().top;
      const baixo = Math.min(pe ? pe.getBoundingClientRect().top : innerHeight, nav ? nav.getBoundingClientRect().top : innerHeight);
      const folga = 12;
      if (b.bottom > baixo - folga) corpo.scrollTop += b.bottom - (baixo - folga);
      else if (b.top < topo + folga) corpo.scrollTop -= topo + folga - b.top;
    });
  });
}


export function pvAcoes({ get: get0, rerender: rerender0, corpo }) {
  // A tela inteira pode chamar isto a cada render (Planejamento): os ouvintes do contêiner
  // são ligados UMA vez e sempre usam o get/rerender mais recente.
  let reg = LIGADOS.get(corpo);
  const primeiraVez = !reg;
  if (!reg) { reg = {}; LIGADOS.set(corpo, reg); }
  reg.get = get0;
  reg.rerender = rerender0;
  const get = () => reg.get();
  // Leitor de tela: marcar/desmarcar anuncia o novo efeito do lote (o rótulo do botão principal,
  // ex.: «Aplicar 1 renomeação · 2 novos»). A região mora FORA da revisão, porque a revisão é
  // redesenhada a cada clique e uma região recriada não é anunciada.
  const anunciar = () => {
    const rot = (corpo.querySelector(".pv-pe .btn-primary")?.textContent || "").trim();
    if (!rot || rot === reg.ultimoAnuncio) return;
    reg.ultimoAnuncio = rot;
    let viva = document.getElementById("pv-anuncio");
    if (!viva) { viva = document.createElement("div"); viva.id = "pv-anuncio"; viva.className = "sr-only"; viva.setAttribute("aria-live", "polite"); viva.setAttribute("role", "status"); document.body.appendChild(viva); }
    viva.textContent = rot;
  };
  const rerender = () => { reg.rerender(); anunciar(); };
  const com = (fn) => (el, ev) => {
    const ctx = get();
    if (!ctx || !ctx.itens) return;
    fn(ctx, el, ev);
  };
  const salvar = (ctx) => pvSalvarEdicao(corpo, ctx.itens, ctx.pv, ctx.ad);
  // O redesenho troca o DOM: o foco volta ao MESMO controle (quem navega por teclado não é
  // jogado para o começo da janela a cada clique). Se ele não existir mais, nada acontece.
  const focar = (seletor) => { const el = corpo.querySelector(seletor); if (el && !el.disabled) el.focus({ preventScroll: true }); else if (el) el.closest(".pv-barra")?.querySelector("button:not([disabled])")?.focus({ preventScroll: true }); };
  const focarEditar = (i) => focar(`[data-action="pv-editar"][data-i="${i}"]`);
  const mover = (ctx, d) => {
    const vis = visiveis(ctx.itens, ctx.pv, ctx.ad);
    salvar(ctx);
    ctx.pv.editando = -1;
    ctx.pv.cursor = Math.min(Math.max(ctx.pv.cursor + d, 0), Math.max(vis.length - 1, 0));
    rerender();
    corpo.querySelector(".pv-decisao")?.focus({ preventScroll: true });
  };
  if (primeiraVez) corpo.addEventListener("click", (e) => {
    const b = e.target.closest("[data-pv-opcao]");
    if (!b) return;
    const g = b.dataset.pvOpcao;
    b.closest(".pv-editor")?.querySelectorAll(`[data-pv-opcao="${g}"]`).forEach((x) => { x.classList.remove("on"); x.setAttribute("aria-pressed", "false"); });
    b.classList.add("on");
    b.setAttribute("aria-pressed", "true");
  });
  if (primeiraVez) pvFocoVisivel(corpo);
  if (primeiraVez) corpo.addEventListener("keydown", (e) => {
    const ctx = get();
    if (!ctx || !ctx.itens) return;
    if (e.key === "Enter" && e.target.matches?.('[data-action="pv-ir"]')) { e.preventDefault(); e.target.click(); return; }
    if (ctx.pv.modo !== "uma" || ctx.pv.editando >= 0) return;
    if (e.target.closest("input, textarea, select, [contenteditable]")) return;
    if (e.key === "ArrowRight") { e.preventDefault(); mover(ctx, 1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); mover(ctx, -1); }
  });
  return {
    "pv-incluir": com((ctx, el) => {
      const i = +el.dataset.i;
      const { pv } = ctx;
      salvar(ctx);
      if (pv.fora.has(i)) pv.fora.delete(i); else pv.fora.add(i);
      // No «uma por vez», decidir já leva à próxima (revisão em sequência, sem 2 cliques).
      if (el.dataset.avancar && pv.fora.has(i)) {
        const vis = visiveis(ctx.itens, pv, ctx.ad);
        if (pv.cursor < vis.length - 1 && pv.filtro !== "fora") pv.cursor++;
      }
      rerender();
      if (pv.modo === "uma") corpo.querySelector(".pv-decisao")?.focus({ preventScroll: true });
      else focar(`.pv-item[data-i="${i}"] .pv-check`);
    }),
    "pv-todas": com((ctx) => { if (ctx.ad.semMarcarTodas) return; salvar(ctx); ctx.pv.fora.clear(); if (ctx.ad.travado) ctx.itens.forEach((it, i) => { if (ctx.ad.travado(it)) ctx.pv.fora.add(i); }); rerender(); focar('[data-action="pv-nenhuma"]'); }),
    "pv-mais": com((ctx) => {
      const antes = ctx.pv.limite || ctx.ad.limite || 0;
      ctx.pv.limite = antes + (ctx.ad.limite || 50);
      rerender();
      // o foco vai para o 1º item novo (quem usa teclado continua de onde parou)
      const vis = visiveis(ctx.itens, ctx.pv, ctx.ad);
      if (vis[antes] !== undefined) focar(`.pv-item[data-i="${vis[antes]}"] .pv-check, .pv-item[data-i="${vis[antes]}"] .pv-texto`);
    }),
    "pv-grupo-abrir": com((ctx, el) => {
      const g = el.dataset.g;
      ctx.pv.abertos = ctx.pv.abertos || new Set();
      if (ctx.pv.abertos.has(g)) ctx.pv.abertos.delete(g); else ctx.pv.abertos.add(g);
      rerender();
      focar(`[data-action="pv-grupo-abrir"][data-g="${CSS.escape(g)}"]`);
    }),
    "pv-grupo": com((ctx, el) => {
      const g = el.dataset.g;
      const idx = ctx.itens.map((it, i) => i).filter((i) => ctx.ad.grupo(ctx.itens[i]).chave === g && !(ctx.ad.travado && ctx.ad.travado(ctx.itens[i])));
      const todos = idx.every((i) => !ctx.pv.fora.has(i));
      salvar(ctx);
      idx.forEach((i) => (todos ? ctx.pv.fora.add(i) : ctx.pv.fora.delete(i)));
      rerender();
      focar(`[data-action="pv-grupo"][data-g="${CSS.escape(g)}"]`);
    }),
    "pv-nenhuma": com((ctx) => { salvar(ctx); ctx.itens.forEach((_, i) => ctx.pv.fora.add(i)); rerender(); focar('[data-action="pv-todas"]'); }),
    "pv-filtro": com((ctx, el) => { salvar(ctx); ctx.pv.filtro = el.dataset.f; ctx.pv.cursor = 0; ctx.pv.editando = -1; rerender(); focar(`[data-action="pv-filtro"][data-f="${el.dataset.f}"]`); }),
    "pv-modo": com((ctx, el) => {
      salvar(ctx);
      ctx.pv.modo = el.dataset.m;
      ctx.pv.editando = -1;
      rerender();
      if (ctx.pv.modo === "uma") corpo.querySelector(".pv-decisao")?.focus({ preventScroll: true });
    }),
    "pv-ir": com((ctx, el) => {
      salvar(ctx);
      const i = +el.dataset.i;
      const pos = visiveis(ctx.itens, ctx.pv, ctx.ad).indexOf(i);
      ctx.pv.modo = "uma";
      ctx.pv.editando = -1;
      ctx.pv.cursor = Math.max(pos, 0);
      rerender();
      corpo.querySelector(".pv-decisao")?.focus({ preventScroll: true });
    }),
    "pv-ant": com((ctx) => mover(ctx, -1)),
    "pv-prox": com((ctx) => mover(ctx, 1)),
    "pv-editar": com((ctx, el) => {
      salvar(ctx);
      ctx.pv.editando = +el.dataset.i;
      rerender();
      corpo.querySelector(`[data-pv-editor="${ctx.pv.editando}"] textarea, [data-pv-editor="${ctx.pv.editando}"] input`)?.focus();
    }),
    "pv-concluir": com((ctx) => { const i = ctx.pv.editando; salvar(ctx); ctx.pv.editando = -1; rerender(); focarEditar(i); }),
    "pv-cancelar": com((ctx) => { const i = ctx.pv.editando; ctx.pv.editando = -1; rerender(); focarEditar(i); }),
    "pv-espiar": com((ctx, el) => {
      const i = +el.dataset.i;
      if (ctx.pv.espiar.has(i)) ctx.pv.espiar.delete(i); else ctx.pv.espiar.add(i);
      rerender();
      focar(`[data-action="pv-espiar"][data-i="${i}"]`);
    }),
  };
}

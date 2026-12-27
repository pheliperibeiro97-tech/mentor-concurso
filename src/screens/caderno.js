// CADERNO DIGITAL (01/12/2026): visão de página dentro de Resumos, no espírito dos apps de notas.
//  - à esquerda, a árvore: cadernos › subcadernos › páginas (cada página é um resumo/nota), com
//    busca no título e no conteúdo;
//  - à direita, a página aberta: caminho, título grande, editor rico (src/editor-rico.js) e
//    salvamento automático — sem janela, sem botão «Salvar».
// Enquanto o cursor está no editor, o app não redesenha a tela a cada gravação (main.js respeita
// [data-sem-rerender]); o redesenho pendente acontece quando o foco sai da página.
import { ehDocx, docxParaHTML } from "../docx.js";
import { indiceHTML, ligarIndice } from "../indice-resumo.js";
import { lerArquivoTexto, extrairPdfPaginas } from "../pdf.js";
import { anexarPdf, tetosEfetivos, tamanhoTexto } from "../importar-material.js";
import { avisarCompatibilidade } from "../matematica.js";
import { bindActions, toast, toastCarregando, escolher, escolherMaterial, pedirTexto, pedirNumero, confirmar, imprimir, avisoIA, comOcupado, plural, escolherTopico } from "../ui.js";
import { esc } from "../util.js";
import { icone } from "../icones.js";
import { ehImagem } from "../imagem-pagina.js";
import { toolbarHTML, ligarEditor, htmlDoEditor } from "../editor-rico.js";
import { sanitize, previaTexto } from "./resumos.js";
import { materiaisComBloco } from "../grifos-caderno.js";

const CHAVE_ABERTOS = "mentor_caderno_abertos_v1";
let paginaSel = null; // id do resumo aberto
let busca = "";
let abertos = new Set((() => { try { return JSON.parse(localStorage.getItem(CHAVE_ABERTOS) || "[]"); } catch { return []; } })());
const salvarAbertos = () => { try { localStorage.setItem(CHAVE_ABERTOS, JSON.stringify([...abertos])); } catch { /* cheio */ } };

export function abrirPaginaNoCaderno(id) { paginaSel = id; }

// Etapa 2: barra lateral recolhível (só no desktop e só com página aberta). Lido a cada desenho.
const CHAVE_LADO = "mentor_caderno_lado_v1";
const ladoRecolhido = () => { try { return localStorage.getItem(CHAVE_LADO) === "1"; } catch { return false; } };
// Etapa 2: gravação pendente da página aberta. As ações da árvore («⋯») gravam o que foi digitado
// ANTES de agir (descarregar) ou descartam a gravação quando a própria página é excluída (cancelar).
let pendentePagina = { descarregar() {}, cancelar() {} };

// «✓ Salvo às 14:32» (hoje) ou «✓ Salvo em 28/11 às 09:10». Tudo que se escreve grava sozinho
// após uma pausa curta; o aviso deixa claro que dá para sair da página.
function salvoHTML(iso) {
  const d = new Date(iso || Date.now());
  const hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const hoje = new Date().toDateString() === d.toDateString();
  const quando = hoje ? `às ${hora}` : `em ${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} às ${hora}`;
  return `${icone("check")} Salvo ${quando}`;
}

const caminhoCaderno = (cads, id) => { const p = []; let x = cads.find((c) => c.id === id); while (x) { p.unshift(x); x = cads.find((c) => c.id === x.paiId); } return p; };
const titulo = (r) => (r.titulo || "").trim() || "Sem título";

function arvoreHTML(st) {
  const cads = st.cadernos || [];
  const filhos = (pai) => cads.filter((c) => (c.paiId || null) === pai).sort((a, b) => (a.entrada ? -1 : b.entrada ? 1 : a.nome.localeCompare(b.nome, "pt-BR")));
  const paginas = (cadId) => st.resumos.filter((r) => (r.cadernoId || null) === cadId).sort((a, b) => titulo(a).localeCompare(titulo(b), "pt-BR"));
  // Etapa 2: cada página tem o seu «⋯» (botão irmão, nunca dentro do botão que abre a página).
  const pag = (r, nivel) => `<div class="cad-no cad-no-linha"><button type="button" class="cad-no cad-no-pag${r.id === paginaSel ? " on" : ""}" data-action="cad-abrir" data-id="${esc(r.id)}" style="--nivel:${nivel}" ${r.id === paginaSel ? 'aria-current="page"' : ""}>${icone("file-text")}<span class="cad-no-txt" data-tit-pag="${esc(r.id)}">${esc(titulo(r))}</span></button><button type="button" class="cad-mini cad-mini-pag" data-action="cad-pag-arvore" data-id="${esc(r.id)}" data-tip="Imprimir, gerar, mover ou excluir" aria-label="Ações da página “${esc(titulo(r))}”">${icone("ellipsis")}</button></div>`;
  const no = (c, nivel) => {
    const aberto = !!(abertos.has(c.id) || (paginaSel && caminhoCaderno(cads, (st.resumos.find((r) => r.id === paginaSel) || {}).cadernoId).some((x) => x.id === c.id)));
    const ps = paginas(c.id);
    const fs = filhos(c.id);
    const n = ps.length;
    return `<div class="cad-grupo">
      <div class="cad-no cad-no-cad" style="--nivel:${nivel}">
        <button type="button" class="cad-seta" data-action="cad-alternar" data-cad="${esc(c.id)}" aria-expanded="${aberto}" aria-label="${aberto ? "Recolher" : "Abrir"} ${esc(c.nome)}">${icone(aberto ? "chevron-down" : "chevron-right")}</button>
        <button type="button" class="cad-no-nome" data-action="cad-alternar" data-cad="${esc(c.id)}">${icone(c.entrada ? "inbox" : "notebook")}<span class="cad-no-txt">${esc(c.nome)}</span>${n ? `<span class="cad-no-n">${n}</span>` : ""}</button>
        <button type="button" class="cad-mini" data-action="cad-nova-pag" data-cad="${esc(c.id)}" data-tip="Nova página neste caderno" aria-label="Nova página em ${esc(c.nome)}">${icone("plus")}</button>
        <button type="button" class="cad-mini" data-action="cad-menu" data-cad="${esc(c.id)}" data-tip="Subcaderno, renomear, apagar" aria-label="Opções de ${esc(c.nome)}">${icone("ellipsis")}</button>
      </div>
      ${aberto ? `${fs.map((f) => no(f, nivel + 1)).join("")}${ps.map((r) => pag(r, nivel + 1)).join("")}${!fs.length && !ps.length ? `<p class="cad-vazio muted small" style="--nivel:${nivel + 1}">Vazio. Toque em + para criar uma página.</p>` : ""}` : ""}
    </div>`;
  };
  const soltas = st.resumos.filter((r) => !r.cadernoId || !cads.some((c) => c.id === r.cadernoId)).sort((a, b) => titulo(a).localeCompare(titulo(b), "pt-BR"));
  const semAberto = abertos.has("__sem") || soltas.some((r) => r.id === paginaSel);
  return `${filhos(null).map((c) => no(c, 0)).join("")}
    ${soltas.length ? `<div class="cad-grupo"><div class="cad-no cad-no-cad cad-no-sem" style="--nivel:0">
        <button type="button" class="cad-seta" data-action="cad-alternar" data-cad="__sem" aria-expanded="${semAberto}" aria-label="${semAberto ? "Recolher" : "Abrir"} páginas sem caderno">${icone(semAberto ? "chevron-down" : "chevron-right")}</button>
        <button type="button" class="cad-no-nome" data-action="cad-alternar" data-cad="__sem">${icone("files")}<span class="cad-no-txt">Sem caderno</span><span class="cad-no-n">${soltas.length}</span></button>
      </div>${semAberto ? soltas.map((r) => pag(r, 1)).join("") : ""}</div>` : ""}`;
}

// B5: materiais (ainda existentes) com atalho na página, na ordem em que aparecem, sem repetir.
export function docsDaPagina(st, r) {
  const ids = [...String((r && r.conteudoHTML) || "").matchAll(/data-doc-id="([^"]+)"/g)].map((m) => m[1]);
  return [...new Set(ids)].filter((id) => (st.documentos || []).some((d) => d.id === id));
}

function resultadosHTML(st) {
  const q = busca.trim().toLowerCase();
  const achados = st.resumos.map((r) => {
    const t = previaTexto(r.conteudoHTML);
    const i = t.toLowerCase().indexOf(q);
    const noTitulo = titulo(r).toLowerCase().includes(q);
    if (!noTitulo && i < 0) return null;
    const trecho = i >= 0 ? (i > 40 ? "…" : "") + t.slice(Math.max(0, i - 40), i + q.length + 70) + "…" : t.slice(0, 100);
    return { r, trecho, peso: noTitulo ? 0 : 1 };
  }).filter(Boolean).sort((a, b) => a.peso - b.peso);
  // Frente 68 (B1): a busca também acha o CADERNO pelo nome; ele aparece com as páginas dele (e dos
  // subcadernos). Clicar no nome abre o caderno na árvore. Página já listada no caderno não se repete.
  const cads = st.cadernos || [];
  const cadsAchados = cads.filter((c) => String(c.nome || "").toLowerCase().includes(q));
  if (!achados.length && !cadsAchados.length) return `<p class="cad-vazio muted small">Nada encontrado para “${esc(busca)}”.</p>`;
  const marca = (s) => esc(s).replace(new RegExp(esc(q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), (m) => `<mark>${m}</mark>`);
  const res = (r, trecho) => `<button type="button" class="cad-res${r.id === paginaSel ? " on" : ""}" data-action="cad-abrir" data-id="${esc(r.id)}"><b>${marca(titulo(r))}</b><span class="muted small">${marca(trecho)}</span></button>`;
  const jaListadas = new Set();
  const blocosCad = cadsAchados.map((c) => {
    const pags = st.resumos.filter((r) => r.cadernoId && caminhoCaderno(cads, r.cadernoId).some((x) => x.id === c.id)).sort((a, b) => titulo(a).localeCompare(titulo(b), "pt-BR"));
    pags.forEach((r) => jaListadas.add(r.id));
    return `<div class="cad-res-grupo">
      <button type="button" class="cad-res cad-res-cad" data-action="cad-busca-cad" data-cad="${esc(c.id)}" data-tip="Abrir este caderno na lista">${icone(c.entrada ? "inbox" : "notebook")}<b>${marca(c.nome)}</b><span class="muted small">Caderno · ${pags.length === 1 ? "1 página" : `${pags.length} páginas`}</span></button>
      ${pags.map((r) => res(r, previaTexto(r.conteudoHTML).slice(0, 100))).join("")}
    </div>`;
  }).join("");
  return blocosCad + achados.filter(({ r }) => !jaListadas.has(r.id)).map(({ r, trecho }) => res(r, trecho)).join("");
}

// v0.24j: etiqueta do tópico curta (o nome do edital pode ter centenas de caracteres e
// atravessava o cartão); o nome inteiro fica na dica.
export function nomeTopicoCurto(nome) { const n = String(nome || "").split(" · ")[0]; return n.length > 60 ? n.slice(0, 58).replace(/[\s,;:]+\S*$/, "") + "…" : n; }
// v0.24j: «Como este resumo foi feito» fora do texto: expansível discreto, fechado, fora da
// impressão e do PDF (que usam só o conteúdo da página).
function comoFoiFeitoHTML(r) {
  const rel = r.origem && r.origem.relatorio;
  if (!rel || !(rel.linhas || []).length) return "";
  return `<details class="cad-como-feito">
    <summary>${icone("info")} ${esc(rel.titulo || "Como este resumo foi feito")}</summary>
    <ul>${rel.linhas.map((l) => `<li>${sanitize(l)}</li>`).join("")}</ul>
  </details>`;
}

// F74 E3 (item 8 do §1): página que recebeu grifos de um material. O Mentor sugere organizar em
// resumo (só abre o Estúdio com esta página como fonte; nada roda sem o clique) e leva aos grifos.
function faixaGrifosHTML(st, r) {
  const ids = materiaisComBloco(r && r.conteudoHTML).filter((id) => (st.documentos || []).some((d) => d.id === id));
  if (!ids.length) return "";
  const d = st.documentos.find((x) => x.id === ids[0]);
  const nome = ids.length === 1 ? `“${esc(d.titulo.length > 70 ? d.titulo.slice(0, 68) + "…" : d.titulo)}”` : `${ids.length} materiais`;
  return `<div class="cad-faixa-grifos" role="note">
      <span class="cad-faixa-grifos-txt">${icone("highlighter")} Esta página tem os grifos e as notas de ${nome}. Quer que eu organize em um resumo?</span>
      <button type="button" class="btn btn-ghost btn-sm" data-action="cad-grifos-organizar">${icone("sparkles")} Organizar em resumo</button>
      <button type="button" class="lnk small" data-action="cad-grifos-abrir" data-doc="${esc(ids[0])}">Ver no material</button>
    </div>`;
}

function paginaHTML(st, r, podeCompletar = false) {
  if (!r) {
    return `<div class="cad-pag-vazia">
      <div class="cad-pag-vazia-ico">${icone("notebook-pen")}</div>
      <h2>Seu caderno</h2>
      <p class="muted">O caderno reúne páginas: as que você escreve e os resumos que você gera. Crie cadernos por disciplina ou material e separe em subcadernos. Digite <kbd>/</kbd> numa página para inserir títulos, listas de tarefas, destaques, tabelas e mais.</p>
      <div class="cad-pag-vazia-acoes"><button class="btn btn-primary" data-action="cad-nova-pag">Adicionar página</button><button class="btn btn-ghost" data-action="cad-novo">Adicionar caderno</button></div>
    </div>`;
  }
  const cads = st.cadernos || [];
  const caminho = caminhoCaderno(cads, r.cadernoId);
  const top = r.topicoId ? st.topicos.find((t) => t.id === r.topicoId) : null;
  const disc = top ? st.disciplinas.find((d) => d.id === top.disciplinaId) : r.disciplinaId ? st.disciplinas.find((d) => d.id === r.disciplinaId) : null;
  // v0.24: selo pela ORIGEM real (antes «compilado», feito sem IA, aparecia como «gerado pela IA»).
  const ot = (r.origem && r.origem.tipo) || "";
  const nFontes = r.origem && Array.isArray(r.origem.fontes) ? r.origem.fontes.length : 0;
  const inc = r.origem && r.origem.incompleto;
  const selo = /^ia/.test(ot) && inc
    ? `<span class="selo selo-vermelho">${icone("triangle-alert")} Resumo INCOMPLETO gerado pela IA · ${(inc.partes || [inc.parte]).length > 1 ? `as partes ${inc.partes.join(", ")}` : `a parte ${inc.parte}`} de ${inc.de} não ${(inc.partes || []).length > 1 ? "foram resumidas" : "foi resumida"}</span>${podeCompletar ? ` <button type="button" class="btn btn-ia btn-sm cad-completar" data-action="cad-completar">${icone("sparkles")} Completar ${(inc.partes || []).length > 1 ? "as partes que faltaram" : "a parte que faltou"}</button>` : ""}`
    : /^ia/.test(ot)
    ? `<span class="selo selo-amarelo">${icone("bot")} Resumo gerado pela IA · revise e ajuste</span>`
    : ot === "organizado"
    ? `<span class="selo selo-verde">${icone("list-tree")} Resumo organizado sem IA${r.origem.partes ? ` · parte ${r.origem.parte} de ${r.origem.partes}` : ""}</span>${nFontes ? ` <button type="button" class="lnk small" data-action="cad-fontes">${nFontes === 1 ? "Ver a fonte" : `Ver as ${nFontes} fontes`}</button>` : ""}`
    : ot === "compilado"
    ? `<span class="selo selo-verde">${icone("list-tree")} Resumo compilado sem IA</span>`
    : "";
  return `<div class="cad-pag-topo">
      <button type="button" class="btn btn-ghost btn-sm cad-lado-btn cad-lado-mostrar" data-action="cad-lado" aria-controls="cad-lado" aria-expanded="false" aria-label="Mostrar cadernos" data-tip="Mostrar cadernos">${icone("panel-left")}</button>
      <button type="button" class="cad-voltar lnk" data-action="cad-fechar">${icone("chevron-left")} Cadernos</button>
      <nav class="cad-caminho small muted" aria-label="Caminho">${caminho.length ? caminho.map((c) => esc(c.nome)).join(` <span aria-hidden="true">›</span> `) : "Sem caderno"}</nav>
      <span class="cad-salvo small muted" data-cad-salvo aria-live="polite">${salvoHTML(r.editadoEm || r.data)}</span>
      <button type="button" class="btn btn-ia btn-sm cad-gerar-topo" data-action="cad-gerar" aria-label="Gerar com IA">${icone("sparkles")} Gerar</button>
      <button type="button" class="btn btn-ghost btn-sm cad-imprimir" data-action="cad-pdf" aria-label="Imprimir ou salvar em PDF" data-tip="Imprimir ou salvar em PDF">${icone("printer")}<span class="cad-imprimir-txt">Imprimir</span></button>
      <button type="button" class="btn btn-ghost btn-sm cad-mais" data-action="cad-pag-menu" aria-label="Mais ações da página">${icone("ellipsis")}</button>
    </div>
    <textarea class="cad-titulo" data-cad-titulo rows="1" placeholder="Sem título" aria-label="Título da página">${esc(/^(Resumo sem título|Sem título)$/.test(r.titulo || "") ? "" : r.titulo || "")}</textarea>
    <div class="cad-meta small">
      <button type="button" class="cad-chip-vinc${top || disc ? "" : " vazio"}" data-action="cad-vincular" ${top ? `data-tip="${esc((disc ? disc.nome + " · " : "") + top.nome)}"` : ""}>${icone("tag")} <span class="cad-chip-txt">${top ? esc((disc ? disc.nome + " · " : "") + nomeTopicoCurto(top.nome)) : disc ? esc(disc.nome) : "Vincular a um tópico"}</span></button>
      ${selo}
    </div>
    ${faixaGrifosHTML(st, r)}
    <div class="cad-aux">${indiceHTML()}${comoFoiFeitoHTML(r)}</div>
    ${toolbarHTML({ arquivo: true })}
    <div class="cad-editor rt-editor" contenteditable="true" data-cad-editor data-resumo-id="${esc(r.id)}" spellcheck="true" aria-label="Conteúdo da página">${sanitize(r.conteudoHTML || "")}</div>`;
}

const ROT_FONTE = { doc: "Material", res: "Página do Caderno", aula: "Aula gravada", fc: "Flashcards", err: "Caderno de erros", lei: "Lei seca", jur: "Jurisprudência", arq: "Arquivo do computador (não guardado)" };

export function renderCaderno(cont, app) {
  const { store } = app;
  // Redesenho com a busca focada (ex.: clicou na busca saindo da página, e o salvamento
  // redesenhou): devolve o foco e o cursor à caixa nova, sem perder o que foi digitado.
  const ae = document.activeElement;
  const buscaFoco = ae && ae.matches && ae.matches("[data-cad-busca]") ? { v: ae.value, i: ae.selectionStart } : null;
  if (buscaFoco) busca = buscaFoco.v;
  const st = store.get();
  if (paginaSel && !st.resumos.some((r) => r.id === paginaSel)) paginaSel = null;
  const r = paginaSel ? st.resumos.find((x) => x.id === paginaSel) : null;
  const recolhido = !!r && ladoRecolhido();
  cont.innerHTML = `<div class="cad-app${r ? " com-pagina" : ""}${recolhido ? " lado-recolhido" : ""}">
    <aside class="cad-lado" id="cad-lado" aria-label="Cadernos e páginas">
      <div class="cad-lado-topo">
        ${r ? `<button type="button" class="btn btn-ghost btn-sm cad-lado-btn cad-lado-ocultar" data-action="cad-lado" aria-controls="cad-lado" aria-expanded="true" aria-label="Ocultar cadernos" data-tip="Ocultar cadernos">${icone("panel-left")}</button>` : ""}
        <input type="search" class="cad-busca" data-cad-busca data-manter-foco="cad-busca" value="${esc(busca)}" placeholder="Buscar páginas e cadernos…" aria-label="Buscar nas páginas e nos nomes dos cadernos" />
      </div>
      <div class="cad-arvore">${busca.trim() ? resultadosHTML(st) : arvoreHTML(st) || `<p class="cad-vazio muted small">Nenhum caderno ainda.</p>`}</div>
      <div class="cad-lado-acoes">
        <button type="button" class="btn btn-ghost btn-sm" data-action="cad-nova-pag">Adicionar página</button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="cad-novo">Adicionar caderno</button>
        <button type="button" class="btn btn-ia btn-sm cad-gerar" data-action="cad-gerar" data-tip="Criar um resumo: sintetizado pela IA ou organizado sem IA (trechos das fontes, com a localização). Ele vira uma página deste caderno.">${icone("sparkles")} Gerar com IA</button>
      </div>
    </aside>
    <section class="cad-pagina" ${r ? "data-sem-rerender" : ""}>${paginaHTML(st, r, !!(r && store.podeCompletarResumo && store.podeCompletarResumo(r.id)))}</section>
  </div>`;

  // ---- busca (sem redesenhar a página) ----
  const inpBusca = cont.querySelector("[data-cad-busca]");
  if (buscaFoco) { inpBusca.focus(); try { inpBusca.setSelectionRange(buscaFoco.i, buscaFoco.i); } catch (_) { /* search */ } }
  inpBusca.addEventListener("input", () => {
    busca = inpBusca.value;
    cont.querySelector(".cad-arvore").innerHTML = busca.trim() ? resultadosHTML(store.get()) : arvoreHTML(store.get());
  });

  // ---- página: título e conteúdo com salvamento automático ----
  if (r) {
    const ed = cont.querySelector("[data-cad-editor]");
    const tit = cont.querySelector("[data-cad-titulo]");
    const salvoEl = cont.querySelector("[data-cad-salvo]");
    let tm = null;
    let indice = { atualizar() {} };
    // F74 E3: o que este editor sabe da página. Uma janela por cima (o leitor com «Levar ao Caderno», a
    // nota rápida com «Página do material») pode gravar na MESMA página enquanto o redesenho espera: ao
    // voltar o foco, o editor recarrega antes de o aluno digitar, senão gravaria a versão antiga por cima.
    const daLoja = () => ((store.get().resumos || []).find((x) => x.id === r.id) || {}).conteudoHTML || "";
    let conhecido = daLoja();
    const salvar = () => {
      clearTimeout(tm);
      tm = setTimeout(() => {
        indice.atualizar(); // o índice acompanha o texto (títulos e blocos novos ou apagados)
        store.editarResumo(r.id, { titulo: tit.value.trim() || "Sem título", conteudoHTML: sanitize(htmlDoEditor(ed)) });
        conhecido = daLoja();
        if (salvoEl) salvoEl.innerHTML = salvoHTML(new Date().toISOString());
      }, 600);
      if (salvoEl) salvoEl.innerHTML = `<span class="cad-salvando">Salvando…</span>`;
    };
    // Etapa 4 (M5): o chip abre o leitor do material; excluído, avisa e a página continua aberta.
    const abrirMaterial = (docId, pagina = null) => {
      if (!store.get().documentos.some((d) => d.id === docId)) return toast("Este material foi excluído.", "erro");
      pendentePagina.descarregar();
      import("../leitor.js").then(({ abrirLeitor }) => abrirLeitor(app, docId, pagina || null));
    };
    const tituloDoc = (docId) => { const d = store.get().documentos.find((x) => x.id === docId); return d ? d.titulo : null; };
    // B4: clicar no atalho do material abre um menu: ler e anotar, ou gerar a partir dele (o seletor já vem com
    // esse material escolhido). O Alt+Enter continua abrindo o leitor direto.
    const menuMaterial = async (docId) => {
      const d = store.get().documentos.find((x) => x.id === docId);
      if (!d) return toast("Este material foi excluído.", "erro");
      const op = await escolher(d.titulo, [
        { value: "ler", label: "Ler e anotar", desc: "Abre o material no leitor, com os seus grifos e anotações.", ico: "book-open" },
        { value: "gerar", label: "Gerar a partir deste material", desc: "Resumo, flashcards ou questões; o material já vem escolhido.", ico: "sparkles" },
      ], { lista: true, semBusca: true });
      if (op === "ler") return abrirMaterial(docId);
      if (op === "gerar") { pendentePagina.descarregar(); const { abrirSeletorEscopo } = await import("./seletor-escopo.js"); abrirSeletorEscopo(app, { tipo: "resumo", titulo: "Gerar com IA", escolherTipo: true, docId, cadernoId: cadAtual() || "" }); }
    };
    // B3 (D-68c): o botão «Importar arquivo» pergunta a origem: um material que já está no app (põe o atalho
    // no ponto do cursor) ou um arquivo do computador (a janela de arquivos de sempre).
    const aoImportar = async (abrirArquivo) => {
      const rg = ed._rtImport.selecao();
      const origem = await escolher("Importar para a página", [
        { value: "materiais", label: "Dos Materiais", desc: "Põe na página um atalho para um material que já está no app.", ico: "book-marked" },
        { value: "computador", label: "Do computador", desc: "Word (.docx), PDF ou .txt.", ico: "folder-open" },
      ], { lista: true, semBusca: true });
      // O ponto do cursor volta ao editor: a janela de origem tirou o foco e ele tinha sido descartado (o arquivo
      // entrava no fim da página).
      if (origem === "computador") { ed._rtImport.guardar(rg); return abrirArquivo(); }
      if (origem !== "materiais") return;
      const id = await escolherMaterial(store.get(), "Qual material?");
      const doc = id && store.get().documentos.find((x) => x.id === id);
      if (doc) inserirChip(doc, rg, `Atalho para “${doc.titulo}” inserido.`);
    };
    ligarEditor(ed, cont.querySelector(".cad-pagina .rt-toolbar"), { aoMudar: salvar, docs: { titulo: tituloDoc, abrir: abrirMaterial, menu: menuMaterial }, aoImportar });
    indice = ligarIndice(cont.querySelector(".cad-pagina .cad-indice"), ed);
    // v0.24 (G12) + Etapa 4: importar Word (.docx, com títulos, listas e tabelas), PDF ou .txt para a
    // página, NO PONTO DO CURSOR (M2) ou onde o arquivo foi solto (M1); sem ponto válido, no fim.
    const onde = (noPonto) => (noPonto ? "Inserido no ponto do cursor" : "Adicionado ao fim da página");
    const ehPdf = (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name || "");
    const inserirChip = (doc, rg, msg) => {
      const res = ed._rtImport.inserirChip(doc.id, doc.titulo, rg);
      avisarCompatibilidade(store.get().config, "material");
      toast(`${msg} ${onde(res && res.noPonto)}.`, "ok", { duracao: 6000 });
    };
    const anexar = async (f, rg) => {
      const fechar = toastCarregando(`Anexando “${f.name}” aos Materiais…`);
      let res;
      try {
        res = await anexarPdf({
          file: f, store, topicoId: r.topicoId || null, tetos: tetosEfetivos(),
          confirmarSugestao: (d) => { fechar(); return confirmar(`Já existe “${d.titulo}” nos Materiais (sem como conferir se é o mesmo arquivo neste aparelho). Usar esse material?`, { perigo: false, ok: "Usar esse" }); },
          extrair: async (bytes) => { const { paginas, numPaginas } = await extrairPdfPaginas(bytes); return { paginas, numPaginas }; },
        });
      } finally { fechar(); }
      let msg;
      if (res.acao === "vinculou") msg = res.motivo === "sugestao" ? `Atalho para “${res.doc.titulo}” inserido.` : `Esse PDF já está nos Materiais: inseri o atalho para “${res.doc.titulo}”.`;
      else msg = res.semCopia ? `Material criado só com o texto (o PDF original não foi guardado neste aparelho), com atalho na página: “${res.doc.titulo}”.` : `Material “${res.doc.titulo}” criado nos Materiais, com atalho na página.`;
      if (res.semHash) msg += " Sem verificação de duplicado (arquivo grande demais).";
      inserirChip(res.doc, rg, msg);
    };
    const escolherAcaoPdf = (f) => {
      const tetos = tetosEfetivos();
      const grande = f.size > tetos.copia;
      return escolher(`O que fazer com “${f.name}”?`, [
        { value: "extrair", label: "Extrair o texto para a página", desc: "O texto do PDF entra na página.", ico: "file-text" },
        { value: "anexar", label: "Anexar aos Materiais", desc: grande ? `Este PDF tem ${tamanhoTexto(f.size)}: neste aparelho o Mentor guarda só o texto, não o arquivo original.` : "Cria o material (ou usa o que já existe) e põe na página um atalho para ler e anotar.", ico: "paperclip" },
      ], { lista: true, semBusca: true });
    };
    const importar = async (f, rg) => {
      try {
        if (ehPdf(f)) {
          const acao = await escolherAcaoPdf(f);
          if (!acao) return;
          // Frente 68 (D-68c): «Vincular material já existente» saiu daqui; ele DESCARTAVA o PDF trazido. O
          // atalho para um material que já está no app é a opção «Dos Materiais» do botão Importar.
          if (acao === "anexar") return await anexar(f, rg);
        }
        const texto = ehDocx(f) ? null : await lerArquivoTexto(f, store.get().config, "um material de estudo: extraia o conteúdo na íntegra, na ordem de leitura");
        const html = ehDocx(f) ? await docxParaHTML(f) : String(texto || "").trim() ? String(texto).trim().split(/\n\s*\n/).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("") : "";
        // D26: PDF sem texto (escaneado, sem IA ou com a IA falhando) não vira «sucesso» com a página vazia.
        if (!html.trim()) return toast(ehPdf(f) ? `Não achei texto em “${f.name}”. Se for escaneado, anexe aos Materiais.` : `Não achei texto em “${f.name}”.`, "erro");
        const res = ed._rtImport.inserirBlocos(sanitize(html), rg);
        toast(`${onde(res && res.noPonto)}: conteúdo de “${f.name}”.`, "ok");
      } catch (err) { toast(`Não consegui ler “${f.name}”: ${err && err.message ? err.message : err}`, "erro"); }
    };
    cont.querySelector(".cad-pagina [data-rt-arquivo]")?.addEventListener("change", async (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!f) return; // seletor cancelado: a página não muda
      const rg = ed._rtImport.selecao();
      await importar(f, rg);
    });
    // M1: soltar ARQUIVO na página entra no ponto do soltar. Arrastar texto dentro da página segue o
    // comportamento do navegador (só `Files` é interceptado).
    const temArquivo = (e) => !!(e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files"));
    const pontoDoSoltar = (x, y) => {
      if (document.caretRangeFromPoint) return document.caretRangeFromPoint(x, y);
      const p = document.caretPositionFromPoint && document.caretPositionFromPoint(x, y);
      if (!p) return null;
      const rg = document.createRange(); rg.setStart(p.offsetNode, p.offset); rg.collapse(true); return rg;
    };
    const sairSoltar = () => ed.classList.remove("rt-soltar");
    ed.addEventListener("dragenter", (e) => { if (temArquivo(e)) { e.preventDefault(); ed.classList.add("rt-soltar"); } });
    ed.addEventListener("dragover", (e) => { if (!temArquivo(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; ed.classList.add("rt-soltar"); });
    ed.addEventListener("dragleave", (e) => { if (!ed.contains(e.relatedTarget)) sairSoltar(); });
    ed.addEventListener("drop", (e) => {
      if (!temArquivo(e)) return;
      e.preventDefault();
      sairSoltar();
      const f = e.dataTransfer.files && e.dataTransfer.files[0];
      if (!f) return;
      const rg = pontoDoSoltar(e.clientX, e.clientY);
      if ([...e.dataTransfer.files].every(ehImagem)) { ed._rtImport.inserirImagens(e.dataTransfer.files, rg && ed.contains(rg.startContainer) ? rg : null); return; }
      importar(f, rg && ed.contains(rg.startContainer) ? rg : null);
    });
    // Frente 60 (P1): o título é um <textarea> de várias linhas que cresce com o texto (o título
    // inteiro fica visível), mas continua sendo uma linha só: quebra colada vira espaço na hora.
    const ajustarTitulo = () => { tit.style.height = "auto"; tit.style.height = tit.scrollHeight + "px"; };
    let larguraTitulo = 0;
    // A largura muda com a janela E ao recolher/mostrar a lateral (cad-lado, que não dispara resize).
    if (typeof ResizeObserver === "function") new ResizeObserver(() => { const w = tit.clientWidth; if (w && w !== larguraTitulo) { larguraTitulo = w; ajustarTitulo(); } }).observe(tit);
    ajustarTitulo();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (tit.isConnected) ajustarTitulo(); });
    // Colar ou inserir texto com quebra: entra já limpo, ANTES da inserção (o cursor fica logo depois
    // do texto e o desfazer continua funcionando). Medido: depois da inserção, o Chromium conta o
    // «\r\n» colado como 2 posições no cursor e 1 no valor, e o cursor ficaria um caractere adiante.
    tit.addEventListener("beforeinput", (e) => {
      const txt = e.data ?? (e.dataTransfer ? e.dataTransfer.getData("text/plain") : null);
      if (txt == null || !/[\r\n]/.test(txt)) return;
      e.preventDefault();
      const limpo = txt.replace(/[\r\n]+/g, " ");
      if (!document.execCommand("insertText", false, limpo)) { tit.setRangeText(limpo, tit.selectionStart, tit.selectionEnd, "end"); tit.dispatchEvent(new Event("input", { bubbles: true })); }
    });
    tit.addEventListener("input", () => {
      // Reserva (caminhos sem beforeinput, como arrastar texto): limpa o valor e põe o cursor no fim do trecho.
      if (/[\r\n]/.test(tit.value)) {
        const resto = tit.value.length - tit.selectionEnd;
        tit.value = tit.value.replace(/[\r\n]+/g, " ");
        const fim = Math.max(0, Math.min(tit.value.length, tit.value.length - resto));
        tit.setSelectionRange(fim, fim);
      }
      ajustarTitulo();
      cont.querySelectorAll(`[data-tit-pag="${CSS.escape(r.id)}"]`).forEach((x) => { x.textContent = tit.value.trim() || "Sem título"; });
      salvar();
    });
    // Enter ou Tab no título: vai direto para o texto (o título é uma linha só; recuo é no texto).
    tit.addEventListener("keydown", (e) => { if (e.key === "Enter" || (e.key === "Tab" && !e.shiftKey)) { e.preventDefault(); ed.focus(); const rg = document.createRange(); rg.selectNodeContents(ed); rg.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(rg); } });
    // Sair da página com gravação pendente: grava já.
    // (Depois que o foco pousar no destino: gravar no meio da troca redesenhava o app com o foco
    // «no ar», e o campo clicado — a busca, por exemplo — deixava de existir.)
    let aGravar = null;
    // Gravação fora do temporizador (focusout ou ação do menu): o indicador também volta a
    // «Salvo às…»; senão ficava em «Salvando…» (ex.: abrir o menu e cancelar).
    const gravarAgora = () => { if (!aGravar) return; const g = aGravar; aGravar = null; store.editarResumo(r.id, g); conhecido = daLoja(); if (salvoEl && salvoEl.isConnected) salvoEl.innerHTML = salvoHTML(new Date().toISOString()); };
    cont.querySelector(".cad-pagina").addEventListener("focusout", () => {
      if (!tm) return;
      clearTimeout(tm); tm = null;
      aGravar = { titulo: tit.value.trim() || "Sem título", conteudoHTML: sanitize(htmlDoEditor(ed)) };
      setTimeout(gravarAgora, 0);
    });
    cont.querySelector(".cad-pagina").addEventListener("focusin", () => {
      if (tm || aGravar || daLoja() === conhecido) return;
      setTimeout(() => { app.refresh(); document.querySelector("[data-cad-editor]")?.focus({ preventScroll: true }); }, 0);
    });
    // F74: a nota rápida «Nesta página» insere no editor e pede a gravação imediata (o redesenho que vem
    // depois lê a loja, e o salvamento de 600 ms ainda não teria rodado).
    ed.addEventListener("cad-gravar-agora", () => pendentePagina.descarregar());
    pendentePagina = {
      descarregar() { if (tm) { clearTimeout(tm); tm = null; aGravar = { titulo: tit.value.trim() || "Sem título", conteudoHTML: sanitize(htmlDoEditor(ed)) }; } gravarAgora(); },
      cancelar() { clearTimeout(tm); tm = null; aGravar = null; },
    };
    if (!tit.value) setTimeout(() => tit.focus(), 50);
  } else pendentePagina = { descarregar() {}, cancelar() {} };

  const novaPagina = (cadId) => {
    const p = store.addResumo({ titulo: "Sem título", conteudoHTML: "", cadernoId: cadId || null });
    if (cadId) abertos.add(cadId), salvarAbertos();
    paginaSel = p.id;
    app.refresh();
  };
  const cadAtual = () => (r && r.cadernoId) || null;

  // Etapa 2: ações de uma página qualquer (a aberta, pelo «⋯» do topo, ou outra, pelo «⋯» da
  // árvore). A página aberta continua aberta, exceto quando é ela que se exclui.
  const acaoPagina = async (id, op) => {
    const pg = store.get().resumos.find((x) => x.id === id);
    if (!pg || !op) return;
    if (op === "imprimir") return imprimir(pg.titulo, `<div class="resumo-corpo">${sanitize(pg.conteudoHTML || "")}</div>`);
    if (op === "mover") {
      const cads = store.cadernos();
      const rot = (c) => caminhoCaderno(cads, c.id).map((x) => x.nome).join(" › ");
      const dest = await escolher(`Mover “${titulo(pg)}” para:`, [{ value: "__sem", label: "Sem caderno" }, ...cads.map((c) => ({ value: c.id, label: rot(c) })).sort((a, b) => a.label.localeCompare(b.label, "pt-BR"))], { lista: true });
      if (dest) { store.moverResumoParaCaderno(pg.id, dest === "__sem" ? null : dest); if (dest !== "__sem") abertos.add(dest); salvarAbertos(); app.refresh(); }
      return;
    }
    if (op === "flash" || op === "quest") {
      if (!store.iaDisponivel()) return avisoIA(app, "Gerar da página");
      const q = await pedirNumero(op === "flash" ? "Quantos flashcards?" : "Quantas questões?", { padrao: op === "flash" ? 6 : 5, min: 1, max: 30, nivel: true, formato: op === "quest" });
      const ce = q && q.formato === "ce";
      if (!q) return;
      if (pg.id === paginaSel) pendentePagina.descarregar(); // gera do texto mais recente
      const rot = `da página “${titulo(pg).slice(0, 40)}”`;
      await store.esperarVezDeGerar(rot); // fila: começa quando a geração em andamento terminar
      const lote = store.iniciarLoteGeracao(rot);
      const itens = await comOcupado(() => (op === "flash" ? store.gerarFlashcardsDeResumo(pg.id, q.n, q.dificuldade) : ce ? store.gerarQuestoesCEDeResumo(pg.id, q.n, q.dificuldade) : store.gerarQuestoesDeResumo(pg.id, q.n, q.dificuldade)), { msg: "Gerando com a IA…" });
      store.encerrarLoteGeracao();
      if (itens && itens.length) { toast(op === "flash" ? `${plural(itens.length, "flashcard gerado", "flashcards gerados")}.` : `${plural(itens.length, "questão gerada", "questões geradas")}.`); app.navigate(op === "flash" ? "flashcards" : ce ? "pratica-ce" : "pratica", { lote, loteRotulo: rot }); }
      return;
    }
    if (op === "apagar" && (await confirmar(`Excluir a página “${titulo(pg)}”?`))) {
      if (pg.id === paginaSel) { pendentePagina.cancelar(); paginaSel = null; }
      store.removerResumo(pg.id);
      app.refresh();
    }
  };

  bindActions(cont, {
    "cad-abrir": (el) => { paginaSel = el.dataset.id; app.refresh(); },
    // B1: caderno achado pela busca → limpa a busca e abre o caderno (e os de cima dele) na árvore.
    "cad-busca-cad": (el) => {
      const id = el.dataset.cad;
      for (const c of caminhoCaderno(store.get().cadernos || [], id)) abertos.add(c.id);
      abertos.add(id); salvarAbertos();
      busca = "";
      const inp = cont.querySelector("[data-cad-busca]"); if (inp) inp.value = "";
      cont.querySelector(".cad-arvore").innerHTML = arvoreHTML(store.get());
      const no = cont.querySelector(`.cad-no-nome[data-cad="${CSS.escape(id)}"]`); if (no) { no.scrollIntoView({ block: "nearest" }); no.focus(); }
    },
    // Estúdio de geração com o resumo como padrão e este caderno como destino (dá para trocar a
    // saída — questões, flashcards, mapa — dentro dele).
    "cad-gerar": async () => {
      const { abrirSeletorEscopo } = await import("./seletor-escopo.js");
      // B5 (D-68h): com uma página aberta, os materiais que têm atalho nela já vêm escolhidos (dá para
      // desmarcar). O texto da própria página NÃO entra sozinho.
      const docsPag = r ? docsDaPagina(store.get(), r) : [];
      const pre = docsPag.length === 1 ? { docId: docsPag[0] } : docsPag.length > 1 ? { varias: true, preSel: docsPag.map((id) => "doc:" + id) } : {};
      abrirSeletorEscopo(app, { tipo: "resumo", titulo: "Gerar com IA", escolherTipo: true, cadernoId: cadAtual() || "", ...pre });
    },
    // F74 E3: «Organizar em resumo» a página que recebeu os grifos (o Estúdio já com ela como fonte).
    "cad-grifos-organizar": async () => {
      if (!r) return;
      pendentePagina.descarregar();
      const { abrirSeletorEscopo } = await import("./seletor-escopo.js");
      abrirSeletorEscopo(app, { tipo: "resumo", titulo: "Organizar os grifos em resumo", varias: true, preSel: ["res:" + r.id], cadernoId: r.cadernoId || cadAtual() || "" });
    },
    "cad-grifos-abrir": async (el) => {
      const id = el.getAttribute("data-doc");
      if (!store.get().documentos.some((d) => d.id === id)) return toast("Este material foi excluído.", "erro");
      pendentePagina.descarregar();
      const { abrirLeitor } = await import("../leitor.js");
      abrirLeitor(app, id, null, { grifos: true });
    },
    // Onda 4 (A12): refaz só as partes que faltaram, no MESMO resumo (as prontas não são pedidas de novo).
    "cad-completar": async (el) => {
      if (!r) return;
      pendentePagina.descarregar();
      if (store.resumoEditadoDesdeGeracao(r.id) && !(await confirmar("Você editou esta página depois que ela foi gerada. Completar troca o texto pelo resumo completo (as partes já prontas mais as que faltaram). Continuar?", { ok: "Completar", perigo: false }))) return;
      const faltavam = ((r.origem && r.origem.incompleto && r.origem.incompleto.partes) || [1]).length;
      const out = await comOcupado(() => store.completarResumo(r.id, { onProgresso: (i, n) => toast(`Resumindo a parte ${i} de ${n}…`, "ok", { grupo: "gerando" }) }), { botao: el, msg: "Completando o resumo…" });
      if (!out) return;
      const inc2 = out.incompleto;
      toast(out.completo ? (faltavam > 1 ? "Resumo completo: as partes que faltavam foram resumidas." : "Resumo completo: a parte que faltava foi resumida.") : `Ainda faltam ${(inc2.partes || [inc2.parte]).length > 1 ? `as partes ${inc2.partes.join(", ")}` : `a parte ${inc2.parte}`}: a IA não respondeu. As prontas continuam guardadas; dá para completar depois.`, out.completo ? "ok" : "erro", { grupo: "gerando", duracao: 9000 });
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      app.refresh();
    },
    "cad-fechar": () => { paginaSel = null; app.refresh(); },
    // Etapa 2: recolher/mostrar a lateral sem redesenhar (o editor e o cursor ficam como estão).
    // O foco vai para o botão equivalente que continua visível.
    "cad-lado": (el) => {
      const appEl = cont.querySelector(".cad-app");
      if (!appEl || !appEl.classList.contains("com-pagina")) return;
      const recolher = !appEl.classList.contains("lado-recolhido");
      appEl.classList.toggle("lado-recolhido", recolher);
      try { localStorage.setItem(CHAVE_LADO, recolher ? "1" : "0"); } catch { /* cheio */ }
      cont.querySelectorAll('[data-action="cad-lado"]').forEach((b) => b.setAttribute("aria-expanded", String(!recolher)));
      const alvo = cont.querySelector(recolher ? ".cad-lado-mostrar" : ".cad-lado-ocultar");
      if (alvo && alvo !== el) alvo.focus();
    },
    "cad-pag-arvore": async (el) => {
      pendentePagina.descarregar();
      const pg = store.get().resumos.find((x) => x.id === el.dataset.id);
      if (!pg) return;
      const op = await escolher(`Página “${titulo(pg)}”`, [
        { value: "imprimir", label: "Imprimir ou salvar em PDF", ico: "printer" },
        { value: "flash", label: "Gerar flashcards desta página (IA)", ico: "layers" },
        { value: "quest", label: "Gerar questões desta página (IA)", ico: "notebook-pen" },
        { value: "mover", label: "Mover para outro caderno", ico: "folder-open" },
        { value: "apagar", label: "Excluir página", ico: "trash-2", cls: "btn-danger" },
      ], { lista: true });
      await acaoPagina(pg.id, op);
    },
    // Conferir a origem de um resumo organizado: cada fonte abre na tela dela.
    "cad-fontes": async () => {
      const pg = store.get().resumos.find((x) => x.id === paginaSel);
      const fs = (pg && pg.origem && pg.origem.fontes) || [];
      if (!fs.length) return;
      // Etapa 2 (D12): página de origem excluída aparece como tal e não fecha a página aberta.
      const resExiste = (fid) => store.get().resumos.some((x) => x.id === fid);
      const v = await escolher("Fontes deste resumo", fs.map((f) => { const [t0, i0] = [f.id.slice(0, f.id.indexOf(":")), f.id.slice(f.id.indexOf(":") + 1)]; const rot = ROT_FONTE[t0] || ""; return { value: f.id, label: f.titulo, desc: t0 === "res" && !resExiste(i0) ? `${rot} · excluída` : rot }; }), { lista: true, semBusca: true });
      if (!v) return;
      const [tp, id] = [v.slice(0, v.indexOf(":")), v.slice(v.indexOf(":") + 1)];
      if (tp === "doc") app.navigate("documentos", { focoDocId: id });
      else if (tp === "res") { if (!resExiste(id)) return toast("A página de origem foi excluída.", "erro"); paginaSel = id; app.refresh(); }
      else if (tp === "aula") app.navigate("gravacoes");
      else if (tp === "fc") app.navigate("flashcards");
      else if (tp === "err") app.navigate("erros");
      else if (tp === "lei") app.navigate("leiseca");
      else if (tp === "jur") app.navigate("jurisprudencia");
      else toast("Esta fonte era um arquivo do computador: ela não fica guardada no app.");
    },
    "cad-alternar": (el) => { const id = el.dataset.cad; if (abertos.has(id)) abertos.delete(id); else abertos.add(id); salvarAbertos(); cont.querySelector(".cad-arvore").innerHTML = arvoreHTML(store.get()); },
    "cad-nova-pag": (el) => novaPagina(el.dataset.cad || cadAtual()),
    "cad-novo": async () => {
      const nome = await pedirTexto("Nome do caderno:", { placeholder: "Ex.: Direito Civil" });
      if (!nome) return;
      const c = store.addCaderno(nome, null);
      if (c) { abertos.add(c.id); salvarAbertos(); toast(`Caderno “${c.nome}” criado.`); }
      app.refresh();
    },
    "cad-menu": async (el) => {
      const c = store.cadernos().find((x) => x.id === el.dataset.cad);
      if (!c) return;
      const op = await escolher(`Caderno “${c.nome}”`, [
        { value: "pag", label: "Nova página aqui", ico: "file-plus" },
        { value: "sub", label: "Novo subcaderno (seção)", ico: "folder-plus" },
        ...(c.entrada ? [] : [{ value: "ren", label: "Renomear", ico: "square-pen" }, { value: "apagar", label: "Apagar caderno", ico: "trash-2", cls: "btn-danger" }]),
      ], { lista: true });
      if (op === "pag") return novaPagina(c.id);
      if (op === "sub") { const nome = await pedirTexto("Nome do subcaderno:", { placeholder: "Ex.: Prescrição e decadência" }); if (nome) { const s = store.addCaderno(nome, c.id); abertos.add(c.id); if (s) abertos.add(s.id); salvarAbertos(); app.refresh(); } return; }
      if (op === "ren") { const nome = await pedirTexto("Novo nome:", { valor: c.nome }); if (nome && store.renomearCaderno(c.id, nome)) app.refresh(); return; }
      if (op === "apagar" && (await confirmar(`Apagar o caderno “${c.nome}”? As páginas NÃO são apagadas: vão para o caderno de cima (ou ficam sem caderno).`))) { store.removerCaderno(c.id); app.refresh(); }
    },
    "cad-pdf": () => { pendentePagina.descarregar(); return acaoPagina(paginaSel, "imprimir"); },
    "cad-vincular": async () => {
      const id = await escolherTopico(store.get(), "Vincular esta página a qual tópico?", { atual: r && r.topicoId });
      if (id === null || id === undefined) return; // cancelou ("" = sem tópico)
      store.editarResumo(paginaSel, { topicoId: id || null });
      app.refresh();
    },
    "cad-pag-menu": async () => {
      if (!r) return;
      pendentePagina.descarregar(); // grava o que foi digitado antes de abrir o menu
      const op = await escolher(`Página “${titulo(r)}”`, [
        { value: "mover", label: "Mover para outro caderno", ico: "folder-open" },
        { value: "flash", label: "Gerar flashcards desta página (IA)", ico: "layers" },
        { value: "quest", label: "Gerar questões desta página (IA)", ico: "notebook-pen" },
        { value: "apagar", label: "Excluir página", ico: "trash-2", cls: "btn-danger" },
      ], { lista: true });
      await acaoPagina(r.id, op);
    },
  });
}

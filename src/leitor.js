// LEITOR COM ANOTAÇÕES — painel duplo (Onda 6, 29/11/2026; v0.26: vista PDF).
//
// Abre um material na página escolhida: à esquerda a PÁGINA, à direita as anotações e notas
// daquela página. A página tem duas vistas, num seletor no topo: «Texto» (a transcrição) e
// «PDF» (a página como ela é, desenhada pelo pdf.js com a camada de texto por cima). As duas
// vistas mostram e criam AS MESMAS anotações: selecionar um trecho, no texto ou sobre o PDF,
// mostra a barrinha (grifar em 3 cores, comentar ou gerar). A anotação fica ancorada no texto da
// página (página + citação + contexto, src/ancoras.js); no PDF ela é reencontrada pelo
// «esqueleto» das letras (sem espaços e hifenização de linha). O que não for reencontrado com
// segurança não é pintado em outro lugar.
// No celular, página e notas viram abas («Página» e «Notas»).
// v0.27: o número da página no topo é um campo (digita-se a página e Enter); «Ler» nos Materiais
// abre onde o aluno parou neste aparelho; «Imprimir grifos e notas» imprime só o que foi grifado,
// com os comentários e as notas de cada página, agrupado por página.
// A nota da página não se perde: o rascunho sobrevive a redesenhos e, ao trocar de página ou
// fechar com uma nota escrita e não guardada, o leitor pergunta se quer guardar.

import { contextoDoTrecho } from "./contexto-trecho.js";
import { registrarGuardaDeSaida } from "./saida.js";
import { esc } from "./util.js";
import { icone } from "./icones.js";
import { toast, confirmar, escolher, prenderFoco, fecharAnimado } from "./ui.js";
import { segmentos, compactar, selecaoPdfNaPagina, trechoNaCamada, ancoraPdfNaCamada } from "./ancoras.js";
import { textoVisivelDaPagina } from "./pdf-invisivel.js";
import { marcarLeitorAberto } from "./leitor-estado.js";

const CORES = { amarelo: "Importante", verde: "Entendi / revisar", vermelho: "Cai em prova" };
const CHAVE_MODO = "mentor_leitor_modo_v1";
const CHAVE_ZOOM = "mentor_leitor_zoom_v1";
// Tela cheia do leitor (pedido do usuário em 21/12/2026): o MESMO leitor, com todas as funções, ocupando a tela
// inteira em vez da janela com margem. Lembrado neste aparelho. No celular o leitor já ocupa a tela toda.
const CHAVE_CHEIA = "mentor_leitor_cheia_v1";
// Passos de zoom (100% = tamanho real do PDF na tela), como nos leitores de PDF dos navegadores.
const PASSOS_ZOOM = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];
// Última página lida de cada material, NESTE aparelho (não sincroniza: é posição de leitura).
const CHAVE_ULTIMA = "mentor_leitor_ultima_v1";
function lerUltimas() { try { return JSON.parse(localStorage.getItem(CHAVE_ULTIMA) || "{}") || {}; } catch (_) { return {}; } }
export function ultimaPaginaLida(docId) { const u = lerUltimas()[docId]; return u && Number(u.n) > 0 ? Number(u.n) : null; }
function guardarUltimaPagina(docId, n) {
  const u = lerUltimas();
  u[docId] = { n, em: Date.now() };
  const ids = Object.keys(u);
  if (ids.length > 400) ids.sort((a, b) => (u[a].em || 0) - (u[b].em || 0)).slice(0, ids.length - 400).forEach((k) => delete u[k]);
  try { localStorage.setItem(CHAVE_ULTIMA, JSON.stringify(u)); } catch (_) { /* sem armazenamento */ }
}
let aberto = null;

// Etapa 4 (M9): as quatro situações do leitor.
export const MSG_LEITOR = {
  pendente: "O conteúdo deste material ainda não foi baixado neste aparelho. Conecte a sincronização e tente de novo.",
  excluido: "Este material foi excluído.",
  semTexto: "Este material não tem texto por página para ler aqui (PDF escaneado sem transcrição?).",
  pdfOutroAparelho: "O PDF original fica no aparelho onde foi importado.",
};
const CHAVE_AVISO_PDF = "mentor_leitor_aviso_pdf_v1";
function avisarPdfNoOutroAparelho(docId) {
  let vistos = [];
  try { vistos = JSON.parse(localStorage.getItem(CHAVE_AVISO_PDF) || "[]") || []; } catch (_) { vistos = []; }
  if (!Array.isArray(vistos)) vistos = [];
  if (vistos.includes(docId)) return;
  vistos.push(docId);
  try { localStorage.setItem(CHAVE_AVISO_PDF, JSON.stringify(vistos.slice(-500))); } catch (_) { /* sem armazenamento */ }
  setTimeout(() => toast(MSG_LEITOR.pdfOutroAparelho, "ok", { duracao: 5000 }), 300);
}

// `pagina` omitida (botão «Ler» dos Materiais): abre na última página lida neste aparelho.
// `grifos` (F74 E2, «Grifos e notas» do cartão do material): abre já na camada dos grifos.
export async function abrirLeitor(app, docId, pagina = null, { grifos = false } = {}) {
  const { store } = app;
  // Outro material por cima do atual (Dossiê, gravação, Materiais): a nota não guardada do
  // leitor aberto passa pela mesma pergunta; «Continuar escrevendo» mantém o atual e não abre o novo.
  if (aberto && !(await aberto.fechar())) return null;
  // Etapa 4 (M9): uma mensagem por situação, uma de cada vez.
  const d0 = store.get().documentos.find((x) => x.id === docId);
  if (!d0) return toast(MSG_LEITOR.excluido, "erro");
  if (store.conteudoPendente(d0)) {
    let r = null;
    try { r = await store.garantirConteudoDoc(docId, { silencioso: true }); } catch (_) { r = null; }
    if (!r || !r.ok) return toast(MSG_LEITOR.pendente, "erro");
  } else {
    try { await store.garantirConteudoDoc(docId); } catch (_) {} // desatualizado: lê o que há e tenta atualizar
  }
  const d = store.get().documentos.find((x) => x.id === docId);
  if (!d) return toast(MSG_LEITOR.excluido, "erro");
  const paginas = d && Array.isArray(d.paginas) ? d.paginas.filter((p) => p && p.n) : [];
  if (!paginas.length) return toast(MSG_LEITOR.semTexto, "erro");
  const retomada = pagina == null ? ultimaPaginaLida(docId) : null;
  let idx = Math.max(0, paginas.findIndex((p) => p.n === (pagina == null ? retomada || paginas[0].n : pagina)));
  if (retomada && idx > 0 && !grifos) setTimeout(() => toast(`Abri na pág. ${paginas[idx].n}, onde você parou.`, "ok"), 300);
  let aba = "texto"; // celular: "texto" (a página, em qualquer vista) | "notas"
  let reancorandoId = null;
  const temPdf = store.podeTerPdf(d);
  // Etapa 4 (M9): material vindo do sync com as páginas, mas sem o PDF neste aparelho: lê em texto e
  // avisa uma vez por material. O PDF que não foi guardado por tamanho (M4) tem a dica própria.
  if (!temPdf && d.origem === "pdf" && d.conteudo && !d.pdfNaoGuardado) avisarPdfNoOutroAparelho(docId);
  let modo = "texto";
  try { if (temPdf && localStorage.getItem(CHAVE_MODO) === "pdf") modo = "pdf"; } catch (_) { /* sem armazenamento */ }
  let rascunho = ""; // nota da página em edição (sobrevive aos redesenhos)
  let editandoNota = null; // F74 E3: id da nota do material sendo corrigida no campo (null = nota nova)
  // Zoom da vista PDF: «largura» (ajusta à janela), «pagina» (página inteira) ou «livre» (fator
  // sobre o tamanho real). Lembrado entre aberturas.
  let zoomModo = "largura", zoomFator = 1, zoomAtual = 1, rolagemRel = null;
  try { const z = JSON.parse(localStorage.getItem(CHAVE_ZOOM) || "null"); if (z && ["largura", "pagina", "livre"].includes(z.modo)) { zoomModo = z.modo; zoomFator = Math.min(4, Math.max(0.5, Number(z.fator) || 1)); } } catch (_) { /* sem armazenamento */ }

  // PDF: carregado uma vez, só quando a vista PDF é aberta.
  let pdfjs = null, pdfDoc = null, pdfErro = "", pdfCarregando = null, pdfFaltaNoPc = false;
  let cachePag = null; // { n, larg, el } da última página desenhada (evita redesenhar ao grifar)
  let renderToken = 0;

  const ov = document.createElement("div");
  let cheia = false;
  try { cheia = localStorage.getItem(CHAVE_CHEIA) === "1"; } catch (_) { /* sem armazenamento */ }
  ov.className = "modal-overlay leitor-ov" + (cheia ? " leitor-cheia" : "");
  ov.innerHTML = `<div class="leitor" role="dialog" aria-modal="true" aria-label="Leitor de ${esc(d.titulo)}"></div>`;
  document.body.appendChild(ov);
  const caixa = ov.querySelector(".leitor");
  const soltarFoco = prenderFoco(ov);
  const barra = document.createElement("div");
  barra.className = "leitor-barra";
  barra.hidden = true;
  barra.innerHTML = Object.entries(CORES).map(([c, rot]) => `<button type="button" class="leitor-cor cor-${c}" data-cor="${c}" title="Grifar: ${esc(rot)}" aria-label="Grifar: ${esc(rot)}"></button>`).join("") + `<button type="button" class="leitor-comentar" data-comentar title="Grifar e anotar" aria-label="Grifar e anotar">${icone("message-square")}</button>`
    + `<span class="leitor-barra-sep" aria-hidden="true"></span><button type="button" class="leitor-gerar" data-gerar title="Gerar questões ou flashcards deste trecho" aria-label="Gerar questões ou flashcards deste trecho">${icone("sparkles")} Gerar</button>`
    + `<button type="button" class="leitor-gerar leitor-ia" data-perguntar title="Perguntar à IA o que significa este trecho" aria-label="Perguntar à IA sobre este trecho">${icone("message-circle-question")} Perguntar à IA</button>`;
  ov.appendChild(barra);
  // Menu de um grifo JÁ FEITO (clique sobre ele, no PDF ou no texto, ou «⋯» na lista): cor,
  // comentar, ajustar o trecho, gerar, perguntar à IA e apagar. Padrão de menu (WAI-ARIA):
  // setas, Home/End, Esc e Tab fecham e devolvem o foco a quem abriu.
  const menuG = document.createElement("div");
  menuG.className = "leitor-barra leitor-grifo-menu";
  menuG.hidden = true;
  menuG.setAttribute("role", "menu");
  menuG.setAttribute("aria-orientation", "horizontal");
  ov.appendChild(menuG);
  let atalhosAbertos = false;

  const pg = () => paginas[idx];
  const anots = () => store.anotacoesDoDoc(docId);
  // Auditoria externa (X7): o botão conta grifos e notas (da página e as antigas ainda soltas).
  const nMarcacoes = () => anots().length + store.notasDoMaterial(docId).length + store.notasAntigasDoMaterial(docId).length;

  function desenhar() {
    // Página nova (ou redesenho): a barra da seleção anterior some — nunca se gera/grifa de uma
    // seleção que já não está na tela.
    barra.hidden = true; barra._sel = null;
    fecharMenuGrifo(false);
    const p = pg();
    guardarUltimaPagina(docId, p.n);
    const loc = store.conferirAnotacoesDaPagina(docId, p.n);
    const daPagina = anots().filter((a) => a.pagina === p.n);
    const porId = new Map(daPagina.map((a) => [a.id, a]));
    const seg = segmentos(p.texto || "", loc);
    const textoHTML = seg.map((s) => (s.id ? `<mark class="ann cor-${esc(porId.get(s.id)?.cor || "amarelo")}" data-ann="${esc(s.id)}">${esc(s.texto)}</mark>` : esc(s.texto))).join("");
    const outras = anots().filter((a) => a.pagina !== p.n).sort((a, b) => a.pagina - b.pagina);
    // F74 E3 (D-74a): as notas desta página ficam com o material (e as antigas, que estão em páginas
    // do Caderno, aparecem aqui também, com a oferta de juntá-las ao material).
    const notasPag = notasDoMaterial().filter((x) => x.pagina === p.n);
    const nAntigas = store.notasAntigasDoMaterial(docId).length;
    // Lista enxuta: a citação (com a cor), o comentário discreto (cresce conforme se escreve) e
    // o «⋯», que abre o mesmo menu do clique no grifo.
    const item = (a) => `<li class="ann-item${a.estado === "revalidar" ? " ann-revalidar" : ""}" data-ann-item="${esc(a.id)}">
        <div class="ann-cab"><span class="ann-cit cor-${esc(a.cor)}">“${esc(a.citacao.length > 160 ? a.citacao.slice(0, 158) + "…" : a.citacao)}”${a.soPdf ? ` <span class="small muted ann-so-pdf" data-tip="Grifado sobre o PDF: o texto extraído desta página não tem esse trecho (figura, tabela ou ordem diferente). Aparece pintado na vista PDF.">só no PDF</span>` : ""}</span><button type="button" class="ann-mais" data-menu-ann="${esc(a.id)}" aria-haspopup="menu" aria-expanded="false" aria-label="Ações deste grifo" title="Cor, comentar, ajustar, gerar, perguntar à IA ou apagar">${icone("ellipsis")}</button></div>
        ${a.estado === "revalidar" ? `<span class="small ann-aviso">${icone("triangle-alert")} O texto desta página mudou e o trecho não foi reencontrado com segurança. ${reancorandoId === a.id ? "<b>Selecione o trecho certo no texto.</b>" : `<button type="button" class="lnk" data-reancorar="${esc(a.id)}">escolher de novo</button>`}</span>` : ""}
        <textarea class="ann-nota" rows="1" data-nota="${esc(a.id)}" placeholder="Comentar…" aria-label="Comentário deste grifo">${esc(a.nota || "")}</textarea>
      </li>`;
    const ultima = paginas[paginas.length - 1].n;
    const vistaPdf = modo === "pdf";
    // Grifar/comentar redesenha o painel inteiro: sem isto a rolagem voltava ao topo da página.
    // Só se guarda quando é a MESMA página e a mesma vista; página nova começa no topo.
    const rolAnt = rolagemDoPainel(p.n, vistaPdf);
    caixa.innerHTML = `
      <header class="leitor-topo">
        <b class="leitor-titulo" title="${esc(d.titulo)}">${esc(d.titulo)}</b>
        <span class="seg leitor-modo" role="group" aria-label="Ver a página como">
          <button type="button" data-modo="texto" class="${!vistaPdf ? "on" : ""}" aria-pressed="${!vistaPdf}">${icone("file-text")} Texto</button>
          <button type="button" data-modo="pdf" class="${vistaPdf ? "on" : ""}" aria-pressed="${vistaPdf}" ${temPdf ? "" : `disabled data-tip="${esc(d.pdfNaoGuardado ? "O PDF original não foi guardado (arquivo grande demais)" : "Este material não tem o PDF neste aparelho (só o texto). Vincule o arquivo original no menu do material.")}" data-tip-pos="bottom"`}>${icone("book-open")} PDF</button>
        </span>
        ${vistaPdf ? `<span class="leitor-zoom" role="group" aria-label="Zoom e impressão do PDF">
          <button type="button" data-zoom="-" title="Diminuir (Ctrl −)" aria-label="Diminuir">${icone("zoom-out")}</button>
          <button type="button" data-zoom="largura" class="leitor-zoom-pct" title="Tamanho do zoom. Clique para ajustar à largura (Ctrl 0)" aria-label="Zoom atual; ajustar à largura">${Math.round(zoomAtual * 100)}%</button>
          <button type="button" data-zoom="+" title="Aumentar (Ctrl +)" aria-label="Aumentar">${icone("zoom-in")}</button>
          <button type="button" data-zoom="largura" class="leitor-zoom-aj${zoomModo === "largura" ? " on" : ""}" title="Ajustar à largura da janela" aria-label="Ajustar à largura" aria-pressed="${zoomModo === "largura"}">${icone("move-horizontal")}</button>
          <button type="button" data-zoom="pagina" class="leitor-zoom-aj${zoomModo === "pagina" ? " on" : ""}" title="Página inteira na janela" aria-label="Página inteira" aria-pressed="${zoomModo === "pagina"}">${icone("proportions")}</button>
          <button type="button" data-imprimir title="Imprimir o PDF inteiro (os grifos e notas se imprimem no painel ao lado)" aria-label="Imprimir o PDF inteiro">${icone("printer")}</button>
        </span>` : ""}
        <span class="leitor-pag">
          <button type="button" class="btn btn-ghost btn-sm" data-pag="-1" ${idx === 0 ? "disabled" : ""} aria-label="Página anterior">${icone("chevron-left")}</button>
          <label class="leitor-pag-ir" title="Digite o número da página e aperte Enter">pág. <input class="leitor-pag-num" type="text" inputmode="numeric" autocomplete="off" enterkeyhint="go" value="${p.n}" style="--digitos:${String(ultima).length}" aria-label="Página atual (${p.n} de ${ultima}). Digite outra e aperte Enter para ir até ela"> <span class="muted">de ${ultima}</span></label>
          <button type="button" class="btn btn-ghost btn-sm" data-pag="1" ${idx === paginas.length - 1 ? "disabled" : ""} aria-label="Próxima página">${icone("chevron-right")}</button>
        </span>
        <span class="leitor-abas" role="tablist">
          <button type="button" role="tab" aria-selected="${aba === "texto"}" class="${aba === "texto" ? "on" : ""}" data-aba="texto">Página</button>
          <button type="button" role="tab" aria-selected="${aba === "notas"}" class="${aba === "notas" ? "on" : ""}" data-aba="notas">Notas (${daPagina.length + notasPag.length})</button>
        </span>
        <button type="button" class="btn btn-ghost btn-sm leitor-cheia-btn" data-cheia aria-pressed="${cheia}" aria-label="${cheia ? "Sair da tela cheia" : "Tela cheia"}" data-tip="${cheia ? "Voltar à janela (Esc)" : "Tela cheia: o mesmo leitor, ocupando a tela toda"}" data-tip-pos="bottom">${icone(cheia ? "minimize" : "maximize")}</button>
        <button type="button" class="btn btn-ghost btn-sm" data-fechar aria-label="Fechar">${icone("x")}</button>
      </header>
      <div class="leitor-corpo aba-${aba}">
        ${vistaPdf
          ? `<div class="leitor-pdf" tabindex="0" aria-label="Página ${p.n} em PDF"><div class="leitor-pdf-msg"><span class="mini-spin"></span> <span class="leitor-pdf-prog">Abrindo o PDF…</span></div></div>`
          : `<article class="leitor-texto" tabindex="0">${textoHTML || '<span class="muted">(página sem texto)</span>'}</article>`}
        <aside class="leitor-notas">
          <p class="small muted u-m-0">Selecione um trecho ${vistaPdf ? "sobre o PDF" : "do texto"} para grifar, anotar, gerar ou perguntar à IA. Clique num grifo para mudar ou apagar.</p>
          <button type="button" class="btn btn-ghost btn-sm leitor-imp-grifos" data-ver-grifos data-tip="Só o que você grifou, página a página, com os comentários e as notas. Dá para filtrar por cor e imprimir." data-tip-pos="bottom">${icone("highlighter")} Grifos e notas${nMarcacoes() ? ` <span class="leitor-imp-n">${nMarcacoes()}</span>` : ""}</button>
          <details class="leitor-atalhos"${atalhosAbertos ? " open" : ""}><summary class="small muted">${icone("keyboard")} Atalhos do teclado</summary>
            <dl class="small">
              <dt><kbd>←</kbd> <kbd>→</kbd></dt><dd>Página anterior / próxima</dd>
              <dt><kbd>F7</kbd></dt><dd>Liga o cursor no texto, para selecionar pelo teclado</dd>
              <dt><kbd>Shift</kbd> + setas</dt><dd>Seleciona o trecho</dd>
              <dt><kbd>Tab</kbd></dt><dd>Da seleção para as ações (grifar, gerar, perguntar)</dd>
              <dt>setas</dt><dd>Andam entre as opções do menu de um grifo</dd>
              <dt><kbd>Esc</kbd></dt><dd>Fecha a barra ou o menu; sem eles, sai da tela cheia e, de novo, fecha o leitor</dd>
              ${vistaPdf ? `<dt><kbd>Ctrl</kbd> + roda</dt><dd>Zoom do PDF</dd>
              <dt><kbd>Ctrl</kbd> <kbd>+</kbd> / <kbd>−</kbd></dt><dd>Aumenta / diminui o PDF</dd>
              <dt><kbd>Ctrl</kbd> <kbd>0</kbd></dt><dd>Ajusta à largura</dd>
              <dt><kbd>Ctrl</kbd> <kbd>P</kbd></dt><dd>Imprime o PDF</dd>` : ""}
            </dl>
          </details>
          <ul class="ann-lista">${daPagina.map(item).join("") || ""}</ul>
          ${notasPag.length ? `<ul class="nota-pag-lista" aria-label="Notas desta página">${notasPag.map((x) => `<li class="nota-pag-item${editandoNota === x.id ? " is-editando" : ""}"><div class="nota-pag-txt">${corpoNota(x)}</div>
              <div class="nota-pag-acoes">${x.antiga ? `<span class="small muted">numa página do Caderno</span>` : `<button type="button" class="lnk" data-nota-editar="${esc(x.id)}">Corrigir</button><button type="button" class="lnk lnk-danger" data-nota-apagar="${esc(x.id)}">Apagar</button>`}</div></li>`).join("")}</ul>` : ""}
          ${nAntigas ? `<div class="leitor-antigas small">${icone("info")}<span>${nAntigas === 1 ? "1 nota antiga deste material está numa página solta" : `${nAntigas} notas antigas deste material estão em páginas soltas`} do Caderno.</span> <button type="button" class="lnk" data-juntar-notas>Juntar ao material</button></div>` : ""}
          <label class="small u-mt-8 leitor-nota-rot"><b>${editandoNota ? "Corrigir a nota" : "Nota"}</b> sobre esta página <span class="muted">(fica com o material, em <b>Grifos e notas</b>; dá para levar ao Caderno)</span>
            <textarea class="input leitor-nota-pag" rows="3" placeholder="Ex.: o prazo da apelação conta em dias úteis">${esc(rascunho)}</textarea></label>
          <div class="leitor-nota-bts"><button type="button" class="btn btn-soft btn-sm u-mt-4" data-nota-pagina>${editandoNota ? "Guardar a correção" : "Guardar nota"}</button>${editandoNota ? `<button type="button" class="btn btn-ghost btn-sm u-mt-4" data-nota-cancelar>Cancelar</button>` : ""}</div>
          ${outras.length ? `<details class="u-mt-8 ann-outras"><summary class="small">Anotações em outras páginas (${outras.length})<span class="est-chev" aria-hidden="true">${icone("chevron-down")}</span></summary><ul class="ann-lista">${outras.map((a) => `<li class="small"><button type="button" class="lnk" data-ir-pag="${a.pagina}">pág. ${a.pagina}</button> “${esc(a.citacao.slice(0, 90))}”${a.nota ? ` · ${esc(a.nota.slice(0, 80))}` : ""}</li>`).join("")}</ul></details>` : ""}
        </aside>
      </div>`;
    // O redesenho tira do DOM o que tinha o foco (o foco cai no <body>): devolve à página. Sem isso
    // o próximo arraste sobre o PDF trocava o foco no próprio mousedown, e no WebView2 a seleção
    // às vezes não se estendia (ficava vazia).
    if (!document.activeElement || document.activeElement === document.body) caixa.querySelector(vistaPdf ? ".leitor-pdf" : ".leitor-texto")?.focus({ preventScroll: true });
    caixa.querySelectorAll("textarea.ann-nota").forEach(crescer);
    caixa.querySelector(".leitor-atalhos")?.addEventListener("toggle", (e) => { atalhosAbertos = e.target.open; });
    if (!vistaPdf) restaurarRolagemDoPainel(rolAnt);
    else { pdfRolPx = rolAnt && rolAnt.pdf; }
    const notasEl = caixa.querySelector(".leitor-notas");
    if (notasEl && rolAnt && rolAnt.notas) notasEl.scrollTop = rolAnt.notas;
    if (vistaPdf) montarPdf();
  }
  // Rolagem (px) da página em tela, para sobreviver ao redesenho do painel.
  let pdfRolPx = null, ultimoDesenho = null;
  function rolagemDoPainel(n, vistaPdf) {
    const mesma = ultimoDesenho && ultimoDesenho.n === n && ultimoDesenho.pdf === vistaPdf && caixa.isConnected;
    ultimoDesenho = { n, pdf: vistaPdf };
    if (!mesma) return null;
    const el = caixa.querySelector(vistaPdf ? ".leitor-pdf" : ".leitor-texto");
    const nt = caixa.querySelector(".leitor-notas");
    return { pdf: vistaPdf && el ? { top: el.scrollTop, left: el.scrollLeft } : null, texto: !vistaPdf && el ? el.scrollTop : 0, notas: nt ? nt.scrollTop : 0 };
  }
  function restaurarRolagemDoPainel(r) {
    const el = caixa.querySelector(".leitor-texto");
    if (el && r && r.texto) el.scrollTop = r.texto;
  }
  // Comentário do grifo: uma linha discreta que cresce conforme o texto.
  function crescer(ta) { ta.style.height = "auto"; ta.style.height = ta.scrollHeight + 2 + "px"; }

  // ---------------------------------------------------------------- vista PDF
  async function carregarPdf() {
    if (pdfDoc || pdfErro) return;
    if (!pdfCarregando) {
      pdfCarregando = (async () => {
        // Original grande (lido em pedaços): o aviso mostra quanto já veio.
        const r = await store.pdfParaLer(docId, { aoProgresso: (f) => { const el = caixa.querySelector(".leitor-pdf-prog"); if (el && f < 1) el.textContent = `Abrindo o PDF… ${Math.round(f * 100)}%`; } });
        if (!r) {
          // Vinculado em outro computador: o arquivo existe, só não está onde este aparelho procurou.
          pdfFaltaNoPc = !!(store.podeVincularArquivo() && d.caminhoOriginal);
          pdfErro = pdfFaltaNoPc
            ? "O PDF deste material não foi encontrado neste computador (só o texto). Se os PDFs estão numa pasta daqui (OneDrive, por exemplo), indique essa pasta uma vez e o Mentor procura todos. Se o arquivo tem outro nome, vincule-o no menu do material."
            : "O PDF deste material não está neste aparelho (só o texto). Vincule o arquivo original no menu do material, ou leia pela vista Texto.";
          return;
        }
        pdfjs = await import("pdfjs-dist");
        const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
        pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
        const aberto = await pdfjs.getDocument({ data: r.bytes }).promise;
        // Arquivo achado SOZINHO (pelas pastas ou pelo nome) com outro nº de páginas: provavelmente é outro
        // arquivo. Não mostra (o grifo cairia sobre texto alheio) e esquece o achado, para não repetir o erro.
        const nTexto = paginas.length ? Math.max(...paginas.map((x) => x.n)) : 0;
        if (r.origem === "original" && !r.manual && nTexto && aberto.numPages !== nTexto) {
          try { aberto.destroy(); } catch (_) { /* já solto */ }
          store.esquecerAchadoLocal(docId);
          pdfFaltaNoPc = true;
          pdfErro = `O arquivo achado tem ${aberto.numPages} páginas e este material tem ${nTexto}: parece ser outro arquivo, e por segurança não foi aberto. Se for o arquivo certo, vincule-o à mão no menu do material.`;
          return;
        }
        pdfDoc = aberto;
      })().catch((e) => {
        const m = String(e && e.message ? e.message : e).replace(/\.\s*$/, "");
        // Recusa explicada pelo app («Este PDF tem 120 MB…») vai como está; o resto é falha.
        pdfErro = `${/^Este PDF /.test(m) ? m : `Não consegui abrir o PDF: ${m}`}. Leia pela vista Texto, ou use Abrir no programa do computador no menu do material.`;
      });
    }
    await pdfCarregando;
  }

  async function montarPdf() {
    const cont = caixa.querySelector(".leitor-pdf");
    if (!cont) return;
    const token = ++renderToken;
    const n = pg().n;
    await carregarPdf();
    if (token !== renderToken || !cont.isConnected) return;
    // Celular na aba Notas: a página está escondida (largura 0) — medir agora daria um zoom
    // falso (35%). Desenha quando a aba Página voltar.
    if (!cont.clientWidth) return;
    const msg = (t) => { cont.innerHTML = `<div class="leitor-pdf-msg">${icone("file-text")}<p>${esc(t)}</p>${pdfFaltaNoPc && !pdfDoc ? `<button type="button" class="btn btn-primary btn-sm" data-indicar-pasta>${icone("folder-open")} Indicar a pasta dos materiais</button>` : ""}<button type="button" class="btn btn-soft btn-sm" data-modo="texto">Ver o texto da página</button></div>`; };
    if (!pdfDoc) return msg(pdfErro || "Não consegui abrir o PDF.");
    if (n > pdfDoc.numPages) return msg(`O PDF tem ${pdfDoc.numPages} páginas; esta é a página ${n} do texto.`);
    let page;
    try { page = await pdfDoc.getPage(n); } catch (e) { return msg(`Não consegui desenhar esta página do PDF: ${e && e.message ? e.message : e}`); }
    if (token !== renderToken || !cont.isConnected) return;
    const base1 = page.getViewport({ scale: 1 });
    const larg = larguraDaPagina(cont, base1);
    zoomAtual = larg / (base1.width * 96 / 72);
    const pct = caixa.querySelector(".leitor-zoom-pct");
    if (pct) pct.textContent = Math.round(zoomAtual * 100) + "%";
    if (cachePag && cachePag.n === n && cachePag.larg === larg) {
      // Reaproveita o canvas já desenhado, mas a camada de texto é NOVA: reanexar a camada antiga
      // deixava a seleção vazia no WebView2 depois do primeiro grifo (arrastar não selecionava).
      const wrap = cachePag.el;
      const velha = wrap.querySelector(".textLayer");
      const camada = document.createElement("div");
      camada.className = "textLayer";
      try {
        await new pdfjs.TextLayer({ textContentSource: cachePag.tc, container: camada, viewport: cachePag.vp }).render();
      } catch (_) { /* sem camada nova, fica a antiga */ }
      if (token !== renderToken || !cont.isConnected) return;
      if (camada.childNodes.length && velha) { velha.replaceWith(camada); ligarSelecaoDaCamada(camada); }
      cont.innerHTML = "";
      cont.appendChild(wrap);
      avisarSemTexto(cont, wrap);
      restaurarRolagem(cont);
      return pintarGrifosPdf();
    }
    try {
      // NITIDEZ: o canvas tem de ocupar um número INTEIRO de pixels da tela, 1:1 com o buffer.
      // Com o Windows em 125%/150%, largura «larg» em CSS vira fração de pixel físico e o
      // navegador reamostra a página inteira (texto borrado). Parte-se dos pixels físicos.
      const dprReal = window.devicePixelRatio || 1;
      // Teto de memória (~24 Mpx por página); acima dele aceita-se resolução menor.
      const dpr = Math.min(dprReal, Math.sqrt(24e6 / ((larg * larg * base1.height) / base1.width)));
      const bufW = Math.round(larg * dpr);
      const cssW = bufW / dpr;
      const escala = cssW / base1.width;
      const vp = page.getViewport({ scale: escala });
      const bufH = Math.round(vp.height * dpr);
      const cssH = bufH / dpr;
      const wrap = document.createElement("div");
      wrap.className = "pdf-page leitor-pdf-pag";
      wrap.style.width = cssW + "px";
      wrap.style.height = cssH + "px";
      wrap.style.setProperty("--scale-factor", String(escala));
      const canvas = document.createElement("canvas");
      canvas.width = bufW;
      canvas.height = bufH;
      canvas.style.width = cssW + "px";
      canvas.style.height = cssH + "px";
      const grifos = document.createElement("div");
      grifos.className = "leitor-pdf-grifos";
      const camada = document.createElement("div");
      camada.className = "textLayer";
      wrap.append(canvas, grifos, camada);
      const sx = bufW / vp.width, sy = bufH / vp.height;
      await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp, transform: sx !== 1 || sy !== 1 ? [sx, 0, 0, sy, 0, 0] : null }).promise;
      if (token !== renderToken) return;
      // Sem o texto invisível (apostila com «lorem ipsum» escondido em toda página). Se havia, o
      // texto guardado do material (importado antes da correção) também o tem: conserta uma vez.
      const bruto = await page.getTextContent();
      const tc = await textoVisivelDaPagina(page, pdfjs, bruto);
      if (tc !== bruto) {
        store.repararTextoInvisivel(docId, { forcar: true })
          .then((r) => { if (r && r.reparado) toast("Removi do material um texto escondido que vinha no PDF.", "ok"); })
          .catch(() => {});
      }
      const tl = new pdfjs.TextLayer({ textContentSource: tc, container: camada, viewport: vp });
      await tl.render();
      ligarSelecaoDaCamada(camada);
      if (token !== renderToken || !cont.isConnected) return;
      if (cachePag && cachePag.el !== wrap) { const c = cachePag.el.querySelector("canvas"); if (c) { c.width = 0; c.height = 0; } }
      cachePag = { n, larg, el: wrap, tc, vp };
      cont.innerHTML = "";
      cont.appendChild(wrap);
      avisarSemTexto(cont, wrap);
      restaurarRolagem(cont);
      pintarGrifosPdf();
    } catch (e) {
      if (token === renderToken) msg(`Não consegui desenhar esta página do PDF: ${e && e.message ? e.message : e}`);
    }
  }

  // Largura da página (px CSS) conforme o zoom escolhido.
  function larguraDaPagina(cont, base1) {
    const disp = Math.max(200, cont.clientWidth - 32);
    const real = base1.width * 96 / 72;
    if (zoomModo === "largura") return Math.max(280, Math.min(1100, disp));
    if (zoomModo === "pagina") return Math.max(160, Math.min(disp, (Math.max(200, cont.clientHeight - 32) * base1.width) / base1.height));
    return Math.max(160, Math.min(real * 4, real * zoomFator));
  }
  function restaurarRolagem(cont) {
    if (pdfRolPx) { const r = pdfRolPx; pdfRolPx = null; cont.scrollTop = r.top; cont.scrollLeft = r.left; return; }
    if (!rolagemRel) return;
    const r = rolagemRel; rolagemRel = null;
    cont.scrollTop = r.y * cont.scrollHeight - cont.clientHeight / 2;
    cont.scrollLeft = r.x * cont.scrollWidth - cont.clientWidth / 2;
  }
  function mudarZoom(acao) {
    if (modo !== "pdf") return;
    if (acao === "largura" || acao === "pagina") zoomModo = acao;
    else {
      // Saindo de um AJUSTE (largura/página), o zoom é um valor solto (73%): o passo vizinho
      // (75%) quase não muda a página. Exige-se ao menos 8% de diferença; já num passo, o vizinho.
      const k = zoomModo === "livre" ? 1.005 : 1.08;
      const f = acao === "+" ? PASSOS_ZOOM.find((x) => x >= zoomAtual * k) || 4 : [...PASSOS_ZOOM].reverse().find((x) => x <= zoomAtual / k) || 0.5;
      zoomModo = "livre"; zoomFator = f;
    }
    try { localStorage.setItem(CHAVE_ZOOM, JSON.stringify({ modo: zoomModo, fator: zoomFator })); } catch (_) { /* sem armazenamento */ }
    for (const b of caixa.querySelectorAll(".leitor-zoom-aj")) { const on = b.dataset.zoom === zoomModo; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); }
    // mantém no centro da tela o mesmo ponto da página
    const cont = caixa.querySelector(".leitor-pdf");
    if (cont && cont.scrollHeight) rolagemRel = { y: (cont.scrollTop + cont.clientHeight / 2) / cont.scrollHeight, x: (cont.scrollLeft + cont.clientWidth / 2) / cont.scrollWidth };
    fecharMenuGrifo(false); barra.hidden = true;
    montarPdf();
  }
  // Imprimir: o PDF inteiro, pelo diálogo de impressão do sistema (o leitor de PDF embutido).
  async function imprimirPdf() {
    let r;
    try { r = await store.pdfParaLer(docId); } catch (e) { return toast(String((e && e.message) || e), "erro"); }
    if (!r || !r.bytes) return toast("O PDF deste material não está neste aparelho para imprimir.", "erro");
    const url = URL.createObjectURL(new Blob([r.bytes], { type: "application/pdf" }));
    const f = document.createElement("iframe");
    f.className = "leitor-impressao";
    f.setAttribute("aria-hidden", "true");
    f.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none;";
    const limpar = () => setTimeout(() => { f.remove(); URL.revokeObjectURL(url); }, 120000);
    let feito = false;
    // O «load» só vale o do PDF (o src vai antes de anexar: sem passar pelo about:blank).
    f.addEventListener("load", () => {
      if (feito) return;
      feito = true;
      setTimeout(() => {
        try { f.contentWindow.focus(); f.contentWindow.print(); }
        catch (_) { toast("Não consegui abrir a impressão aqui. Use Abrir PDF no menu do material e imprima por lá.", "erro", { duracao: 7000 }); }
        limpar();
      }, 400);
    });
    f.src = url;
    document.body.appendChild(f);
  }
  // Notas de página escritas neste leitor (ficam no Caderno). As novas levam o material e a página;
  // as antigas são reconhecidas pelo título «<material> (pág. N)», que é como sempre foram gravadas.
  // F74 E3: as notas do material (store.notasMaterial) e as antigas, que ainda estão em páginas do
  // Caderno (store.notasAntigasDoMaterial), numa lista só: { id, pagina, texto } ou { id, pagina, html, antiga }.
  function notasDoMaterial() {
    return [
      ...store.notasDoMaterial(docId).map((n) => ({ id: n.id, pagina: n.pagina, texto: n.texto })),
      ...store.notasAntigasDoMaterial(docId).map(({ r, pagina }) => ({ id: r.id, pagina, html: r.conteudoHTML || "", antiga: true })),
    ];
  }
  const corpoNota = (x, san = sanitizar) => (x.antiga ? (san ? san(x.html) : esc(String(x.html).replace(/<[^>]+>/g, " "))) : String(x.texto || "").split(/\n{2,}/).map((t) => `<p>${esc(t).replace(/\n/g, "<br>")}</p>`).join(""));
  // GRIFOS E NOTAS (v0.27b; pedido do usuário: «há como visualizar apenas grifos e comentários e
  // notas?»). Uma camada sobre o leitor com só o que o aluno marcou, página a página: o trecho na cor
  // do grifo, o comentário e a nota da página. Filtra por cor, mostra ou esconde comentários e notas,
  // leva à página de um grifo e imprime EXATAMENTE o que está à vista (quadro isolado, regra C15).
  // Substitui o diálogo de impressão da v0.27, que tinha rótulos entre aspas.
  const FILTRO_COR = { amarelo: "Importantes", verde: "Entendi / revisar", vermelho: "Cai em prova" };
  // Complemento de «Imprimir» com o filtro escolhido; no celular só «Imprimir» cabe ao lado do título.
  const IMPRIMIR_SO = { amarelo: "só os importantes", verde: "só entendi / revisar", vermelho: "só os que caem em prova" };
  let vistaGrifos = null; // { cor: "todas" | cor, notas: boolean, opener }
  let sanitizar = null;
  const camadaG = document.createElement("div");
  camadaG.className = "leitor-resumo";
  camadaG.setAttribute("role", "dialog");
  camadaG.setAttribute("aria-modal", "true");
  camadaG.setAttribute("aria-label", "Grifos e notas");
  const ordemNaPagina = (a, b) => (a.soPdf ? 1e9 : a.inicio || 0) - (b.soPdf ? 1e9 : b.inicio || 0);
  function dadosGrifos(cor, comNotas) {
    const grifos = anots().filter((a) => cor === "todas" || a.cor === cor);
    const porPagina = new Map();
    const da = (n) => { if (!porPagina.has(n)) porPagina.set(n, { grifos: [], notas: [] }); return porPagina.get(n); };
    for (const a of grifos) da(a.pagina).grifos.push(a);
    // Com uma cor escolhida, a nota de página só vem junto dos grifos daquela cor: uma página sem
    // grifo «cai em prova» não entra num filtro «só os que caem em prova».
    if (comNotas) for (const x of notasDoMaterial()) if (cor === "todas" || porPagina.has(x.pagina || 0)) da(x.pagina || 0).notas.push(x);
    const paginasG = [...porPagina.entries()].sort((a, b) => (a[0] || 1e9) - (b[0] || 1e9));
    paginasG.forEach(([, g]) => g.grifos.sort(ordemNaPagina));
    return paginasG;
  }
  async function abrirGrifos(opener) {
    if (!sanitizar) { try { sanitizar = (await import("./screens/resumos.js")).sanitize; } catch (_) { sanitizar = (h) => esc(String(h || "").replace(/<[^>]+>/g, " ")); } }
    salvarComentarios();
    // Um aviso na base da tela («Abri na pág. 8…») não pode cobrir os controles daqui.
    document.querySelectorAll(".toast").forEach((t) => { t.classList.remove("show"); setTimeout(() => t.remove(), 250); });
    vistaGrifos = { cor: vistaGrifos ? vistaGrifos.cor : "todas", notas: vistaGrifos ? vistaGrifos.notas : true, opener: opener || null };
    pintarGrifos();
    ov.appendChild(camadaG);
    // Janela modal de verdade: o leitor atrás fica inerte (sem foco, clique nem leitor de tela).
    caixa.inert = true;
    camadaG.querySelector("[data-lr-fechar]")?.focus({ preventScroll: true });
  }
  function fecharGrifos(devolver = true) {
    if (!vistaGrifos) return;
    const opener = vistaGrifos.opener;
    vistaGrifos = { cor: vistaGrifos.cor, notas: vistaGrifos.notas, fechada: true };
    camadaG.remove();
    caixa.inert = false;
    if (devolver) (opener && opener.isConnected ? opener : caixa.querySelector("[data-ver-grifos]"))?.focus({ preventScroll: true });
  }
  const grifosAbertos = () => !!(vistaGrifos && !vistaGrifos.fechada && camadaG.isConnected);
  function pintarGrifos() {
    const { cor, notas: comNotas } = vistaGrifos;
    const todas = anots();
    const nNotas = notasDoMaterial().length;
    const conta = (c) => todas.filter((a) => a.cor === c).length;
    const paginasG = dadosGrifos(cor, comNotas);
    const vazio = !paginasG.length;
    const chip = (v, rot, n, ponto) => `<button type="button" class="lr-chip${cor === v ? " on" : ""}" role="radio" aria-checked="${cor === v}" data-lr-cor="${v}"${!n && v !== "todas" ? " disabled" : ""}>${ponto ? `<i class="lr-ponto cor-${v}" aria-hidden="true"></i>` : ""}${esc(rot)}<span class="lr-n">${n}</span></button>`;
    const lista = vazio
      ? `<p class="lr-vazio">${todas.length || nNotas ? "Nada com este filtro. Escolha outra cor ou mostre os comentários e as notas." : "Você ainda não grifou nem anotou este material. Selecione um trecho do texto para grifar."}</p>`
      : paginasG.map(([n, g]) => `<section class="lr-pag">
          <h3 class="lr-pag-tit">${n ? `Página ${n}` : "Notas sem página"}${n ? (n === pg().n ? `<button type="button" class="lnk lr-ir" data-lr-ir="${n}" aria-label="Você está na página ${n}: voltar à leitura dela, na mesma vista (Texto ou PDF)">${icone("corner-down-right")} Voltar à página</button>` : `<button type="button" class="lnk lr-ir" data-lr-ir="${n}">${icone("corner-down-right")} Ir para a página</button>`) : ""}</h3>
          ${g.grifos.map((a) => `<article class="lr-grifo cor-${esc(a.cor)}">
              <span class="lr-rot">${esc(CORES[a.cor] || a.cor)}${a.soPdf ? " · só no PDF" : ""}</span>
              <p class="lr-cit">${esc(a.citacao)}</p>
              ${comNotas && (a.nota || "").trim() ? `<p class="lr-com"><b>Comentário:</b> ${esc(a.nota.trim())}</p>` : ""}
            </article>`).join("")}
          ${g.notas.map((x) => `<article class="lr-nota"><span class="lr-rot">Nota da página</span><div class="lr-nota-corpo">${corpoNota(x)}</div></article>`).join("")}
        </section>`).join("");
    camadaG.innerHTML = `
      <header class="lr-topo">
        <div class="lr-tit"><h2>Grifos e notas</h2><span class="small muted">${todas.length} ${todas.length === 1 ? "grifo" : "grifos"} · ${nNotas} ${nNotas === 1 ? "nota" : "notas"} de página</span></div>
        <button type="button" class="btn btn-soft btn-sm lr-levar" data-lr-levar aria-label="Levar ao Caderno" ${vazio ? "disabled" : ""} data-tip="${store.paginaCadernoDoMaterial(docId) ? "Atualiza o bloco de grifos na página deste material no Caderno (ou escolha outra)." : "Põe o que está à vista numa página do Caderno: a deste material, outra que já existe ou uma nova."}" data-tip-pos="bottom">${icone("notebook-pen")} <span>Levar ao Caderno</span></button>
        <button type="button" class="btn btn-primary btn-sm lr-imprimir" data-lr-imprimir ${vazio ? "disabled" : ""}${cor === "todas" ? "" : ` aria-label="Imprimir ${IMPRIMIR_SO[cor]}" title="Imprimir ${IMPRIMIR_SO[cor]}"`}>${icone("printer")} <span>Imprimir${cor === "todas" ? "" : `<span class="lr-imprimir-so"> ${IMPRIMIR_SO[cor]}</span>`}</span></button>
        <button type="button" class="btn btn-ghost btn-sm" data-lr-fechar aria-label="Voltar à leitura" title="Voltar à leitura (Esc)">${icone("x")}</button>
      </header>
      <div class="lr-filtros">
        <div class="lr-chips" role="radiogroup" aria-label="Cor do grifo">
          ${chip("todas", "Todos", todas.length, false)}
          ${Object.keys(CORES).map((c) => chip(c, FILTRO_COR[c], conta(c), true)).join("")}
        </div>
        <button type="button" class="lr-chave" role="switch" aria-checked="${comNotas}" data-lr-notas><span class="lr-trilho" aria-hidden="true"><i></i></span>Comentários e notas</button>
      </div>
      ${store.notasAntigasDoMaterial(docId).length ? `<div class="leitor-antigas lr-antigas small">${icone("info")}<span>${store.notasAntigasDoMaterial(docId).length === 1 ? "1 nota antiga deste material está numa página solta" : `${store.notasAntigasDoMaterial(docId).length} notas antigas deste material estão em páginas soltas`} do Caderno. Elas já aparecem aqui.</span> <button type="button" class="lnk" data-juntar-notas>Juntar ao material</button></div>` : ""}
      <div class="lr-lista" tabindex="0" aria-label="Grifos por página">${lista}</div>`;
  }
  camadaG.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t || t.disabled) return;
    if (t.hasAttribute("data-lr-fechar")) return fecharGrifos(true);
    if (t.hasAttribute("data-lr-imprimir")) return imprimirGrifos();
    if (t.hasAttribute("data-lr-levar")) return levarAoCaderno(t);
    if (t.hasAttribute("data-juntar-notas")) return juntarAntigas();
    if (t.dataset.lrCor) { vistaGrifos.cor = t.dataset.lrCor; pintarGrifos(); camadaG.querySelector(`[data-lr-cor="${t.dataset.lrCor}"]`)?.focus({ preventScroll: true }); return; }
    if (t.hasAttribute("data-lr-notas")) { vistaGrifos.notas = !vistaGrifos.notas; pintarGrifos(); camadaG.querySelector("[data-lr-notas]")?.focus({ preventScroll: true }); return; }
    if (t.dataset.lrIr) {
      // v0.27d (auditoria do #139): na página ATUAL, irParaIndice não faz nada (já está nela) e o
      // foco ficava perdido (no celular, na aba «Notas»). Agora volta à aba da página (no celular)
      // e põe o foco na leitura, na página atual ou em outra.
      // v0.27e (auditoria do #140): a VISTA (Texto ou PDF) é preservada — por isso o rótulo da
      // página atual é «Voltar à página», não «Voltar ao texto».
      const i = paginas.findIndex((p) => p.n === Number(t.dataset.lrIr));
      fecharGrifos(false);
      (async () => {
        if (i >= 0 && i !== idx) await irParaIndice(i, "texto");
        else if (aba !== "texto") { aba = "texto"; desenhar(); }
        caixa.querySelector(".leitor-texto, .leitor-pdf")?.focus({ preventScroll: true });
      })();
    }
  });
  // Tab e Shift+Tab circulam só dentro da janela (auditoria do PR #138): do último controle volta
  // ao primeiro e vice-versa; o foco nunca vai para o leitor nem para o app atrás.
  const focaveisG = () => [...camadaG.querySelectorAll("button:not(:disabled), [tabindex='0']")].filter((el) => el.offsetParent !== null || el === document.activeElement);
  camadaG.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || e.ctrlKey || e.altKey || e.metaKey) return;
    const f = focaveisG();
    if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && (i === -1 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
  });
  // Se o foco escapar mesmo assim (clique fora, programa externo), volta para a janela.
  const prenderFocoG = (e) => {
    if (!grifosAbertos() || camadaG.contains(e.target)) return;
    // Uma janela do app por cima («Levar ao Caderno» pergunta o destino) não é foco fugindo.
    const outra = e.target.closest && e.target.closest(".modal-overlay");
    if (outra && outra !== ov) return;
    (focaveisG()[0] || camadaG).focus({ preventScroll: true });
  };
  document.addEventListener("focusin", prenderFocoG);
  // Setas dentro do grupo de cores (padrão de botões de opção).
  camadaG.addEventListener("keydown", (e) => {
    const b = e.target.closest && e.target.closest(".lr-chip");
    if (!b || !/^Arrow(Left|Right)$/.test(e.key)) return;
    const chips = [...camadaG.querySelectorAll(".lr-chip:not(:disabled)")];
    const i = chips.indexOf(b);
    const prox = chips[(i + (e.key === "ArrowRight" ? 1 : -1) + chips.length) % chips.length];
    if (prox) { e.preventDefault(); prox.click(); }
  });
  // F74 E3 (D-74b, D-74d): «Levar ao Caderno» o que está à vista (o filtro da janela vale). Destinos: a
  // página deste material (atualiza só o bloco), uma página que já existe ou uma página nova.
  async function levarAoCaderno(botao) {
    if (!vistaGrifos) return;
    const st = store.get();
    const vinc = store.paginaCadernoDoMaterial(docId);
    const rVinc = vinc && st.resumos.find((r) => r.id === vinc);
    const nomeCad = (id) => (store.cadernos().find((c) => c.id === id) || {}).nome || "Sem caderno";
    const opcoes = [
      ...(rVinc ? [{ value: "vinc", label: `A página deste material: “${rVinc.titulo}”`, desc: `Em ${nomeCad(rVinc.cadernoId)}. O bloco de grifos é refeito; o resto da página fica como está.`, ico: "refresh-cw", cls: "btn-soft" }] : []),
      { value: "existente", label: "Uma página que já existe…", desc: "Escolha a página; o bloco entra no fim dela (ou é refeito, se já estiver lá).", ico: "file-text" },
      { value: "nova", label: "Uma página nova…", desc: "Escolha o caderno; a página nasce com o bloco e fica sendo a página deste material.", ico: "file-plus" },
    ];
    const op = await escolher("Levar ao Caderno: para onde?", opcoes, { lista: true, semBusca: true });
    if (!op) return;
    let destino = null;
    if (op === "vinc") destino = { resumoId: vinc };
    else if (op === "existente") {
      const paginasCad = [...st.resumos].sort((a, b) => String(b.editadoEm || b.data || "").localeCompare(String(a.editadoEm || a.data || "")));
      if (!paginasCad.length) return toast("O Caderno ainda não tem páginas. Escolha “Uma página nova”.", "erro");
      const id = await escolher("Em qual página?", paginasCad.map((r) => ({ value: r.id, label: r.titulo, desc: nomeCad(r.cadernoId) })), { lista: true });
      if (!id) return;
      destino = { resumoId: id };
    } else {
      // Padrão: o caderno onde o aluno mais guardou páginas dos tópicos deste material; senão, a Caixa de entrada.
      const tops = new Set([d.topicoId, ...(d.topicoIds || [])].filter(Boolean));
      const conta = new Map();
      for (const r of st.resumos) if (r.cadernoId && tops.has(r.topicoId)) conta.set(r.cadernoId, (conta.get(r.cadernoId) || 0) + 1);
      const sugerido = [...conta.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || store.garantirCaixaEntrada().id;
      const cads = [...store.cadernos()].sort((a, b) => (a.id === sugerido ? -1 : b.id === sugerido ? 1 : a.entrada ? -1 : b.entrada ? 1 : a.nome.localeCompare(b.nome, "pt")));
      const id = await escolher("Página nova em qual caderno?", cads.map((c) => ({ value: c.id, label: c.nome, desc: c.id === sugerido ? (conta.size ? "Onde você mais guardou páginas destes tópicos" : "Padrão") : "", cls: c.id === sugerido ? "btn-soft" : "" })), { lista: true });
      if (!id) return;
      destino = { cadernoId: id };
    }
    salvarComentarios();
    const quando = new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
    const r = store.levarGrifosAoCaderno(docId, { destino, filtro: { cor: vistaGrifos.cor, comNotas: vistaGrifos.notas }, quando });
    if (!r) return toast("Não consegui pôr os grifos na página.", "erro");
    const pagina = store.get().resumos.find((x) => x.id === r.resumoId);
    const oQue = [r.grifos ? `${r.grifos} ${r.grifos === 1 ? "grifo" : "grifos"}` : "", r.notas ? `${r.notas} ${r.notas === 1 ? "nota" : "notas"}` : ""].filter(Boolean).join(" e ") || "O bloco";
    pintarGrifos();
    camadaG.querySelector("[data-lr-levar]")?.focus({ preventScroll: true });
    const plural = (r.grifos || 0) + (r.notas || 0) > 1;
    toast(`${oQue} ${r.trocou ? (plural ? "atualizados no" : "atualizado no") : (plural ? "levados ao" : "levado ao")} Caderno, em “${pagina ? pagina.titulo : "página"}”.`, "ok", {
      acaoLabel: "Abrir a página",
      onAcao: async () => { if (await fechar()) app.navigate("resumos", { abrirPagina: r.resumoId }); },
    });
  }
  // Migração opcional (F74 E3): as notas antigas viram notas do material. Nada se apaga sem pergunta.
  async function juntarAntigas() {
    const antigas = store.notasAntigasDoMaterial(docId);
    if (!antigas.length) return;
    const n = antigas.length;
    const ok = await confirmar(`Juntar ${n === 1 ? "a nota antiga" : `as ${n} notas antigas`} de “${d.titulo}” ao material? ${n === 1 ? "Ela passa" : "Elas passam"} a ficar com o material, em Grifos e notas, e dá para levar ao Caderno numa página só. ${n === 1 ? "A página antiga continua" : "As páginas antigas continuam"} no Caderno até você decidir.`, { perigo: false, ok: "Juntar" });
    if (!ok) return;
    const r = store.juntarNotasAntigas(docId);
    if (caixa.isConnected && !grifosAbertos()) desenhar();
    if (grifosAbertos()) pintarGrifos();
    // Auditoria F74 (defeito 4): só oferece apagar as páginas intactas, com Desfazer; as editadas, grifadas ou
    // formatadas ficam no Caderno (só o texto puro foi para a nota), e a pergunta diz isso.
    const apagaveis = r.paginas.filter((id) => store.paginaAntigaApagavel(id));
    const ficam = r.paginas.length - apagaveis.length;
    const juntou = r.n === 1 ? "Nota juntada ao material." : `${r.n} notas juntadas ao material.`;
    if (!apagaveis.length) {
      toast(`${juntou} ${r.n === 1 ? "A página antiga continua" : "As páginas antigas continuam"} no Caderno${ficam ? " (têm edição, grifo ou formatação que a nota não leva)" : ""}.`, "ok");
      return;
    }
    const aviso = ficam ? ` ${ficam === 1 ? "Uma página fica" : `${ficam} páginas ficam`}, porque ${ficam === 1 ? "tem" : "têm"} edição, grifo ou formatação que a nota não leva.` : "";
    const apagar = await confirmar(`${juntou} Apagar ${apagaveis.length === 1 ? "a página solta" : `as ${apagaveis.length} páginas soltas`} do Caderno? O texto já está no material.${aviso}`, { perigo: true, ok: apagaveis.length === 1 ? "Apagar a página" : "Apagar as páginas" });
    if (apagar) {
      const desfazer = store.removerPaginasAntigas(apagaveis);
      toast(apagaveis.length === 1 ? "Página solta apagada." : `${apagaveis.length} páginas soltas apagadas.`, "ok", { duracao: 10000, acaoLabel: "Desfazer", onAcao: () => { store.restaurarPaginasAntigas(desfazer); toast(apagaveis.length === 1 ? "A página voltou ao Caderno." : "As páginas voltaram ao Caderno."); } });
    } else toast(r.n === 1 ? "A página antiga continua no Caderno." : "As páginas antigas continuam no Caderno.", "ok");
  }
  async function imprimirGrifos() {
    if (!vistaGrifos) return;
    const comNotas = vistaGrifos.notas;
    const paginasG = dadosGrifos(vistaGrifos.cor, comNotas);
    if (!paginasG.length) return toast("Nada para imprimir com este filtro.", "erro");
    const sanitize = sanitizar || ((h) => h);
    const paginasHTML = paginasG.map(([n, g]) => `
      <section class="pag"><h2>${n ? `Página ${n}` : "Notas sem página"}</h2>
        ${g.grifos.map((a) => `<div class="grifo ${esc(a.cor)}"><span class="rot">${esc(CORES[a.cor] || a.cor)}</span><p class="cit">${esc(a.citacao)}</p>${comNotas && (a.nota || "").trim() ? `<p class="com"><b>Comentário:</b> ${esc(a.nota.trim())}</p>` : ""}</div>`).join("")}
        ${g.notas.map((x) => `<div class="nota"><span class="rot">Nota da página</span>${corpoNota(x, sanitize)}</div>`).join("")}
      </section>`).join("");
    const filtroTxt = vistaGrifos.cor === "todas" ? "" : ` · só ${FILTRO_COR[vistaGrifos.cor].toLowerCase()}`;
    const quando = new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
    const t = esc(d.titulo);
    const doc = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${t}: grifos e notas</title><style>
      @page { margin: 16mm 15mm; }
      html, body { margin: 0; background: #fff; color: #1b1f1d; }
      body { font: 11pt/1.5 "Inter Variable", Inter, "Segoe UI", system-ui, sans-serif; }
      h1 { font-size: 16pt; margin: 0 0 2px; letter-spacing: -.01em; }
      .sub { font-size: 9pt; color: #5b625e; margin: 0 0 6px; }
      .leg { display: flex; gap: 14px; font-size: 8.5pt; color: #5b625e; margin: 0 0 14px; padding-bottom: 10px; border-bottom: 1px solid #d9ddd9; }
      .leg i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 5px; vertical-align: -1px; }
      .pag { break-inside: auto; margin: 0 0 14px; }
      h2 { font-size: 11.5pt; margin: 0 0 6px; color: #2f3632; break-after: avoid; }
      .grifo, .nota { break-inside: avoid; margin: 0 0 8px; padding: 6px 10px 6px 12px; border-left: 4px solid; border-radius: 3px; }
      .grifo.amarelo { border-color: #d4a514; background: #fff7d6; } .grifo.verde { border-color: #2f9e57; background: #e6f6ea; } .grifo.vermelho { border-color: #cf3b3b; background: #fde8e8; }
      .nota { border-color: #8a948e; background: #f3f5f3; }
      .rot { display: block; font-size: 7.5pt; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #5b625e; margin-bottom: 2px; }
      .cit { margin: 0; } .com { margin: 4px 0 0; font-size: 10pt; color: #2f3632; }
      .nota p { margin: 0 0 4px; } .nota :last-child { margin-bottom: 0; }
      .leg .amarelo { background: #f5d75e; } .leg .verde { background: #7fcf96; } .leg .vermelho { background: #ec8b8b; }
      * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    </style></head><body>
      <h1>${t}</h1>
      <p class="sub">Grifos${comNotas ? ", comentários e notas" : ""}${filtroTxt} · Mentor Concurso · impresso em ${esc(quando)}</p>
      <div class="leg">${Object.entries(CORES).map(([c, rot]) => `<span><i class="${c}"></i>${esc(rot)}</span>`).join("")}</div>
      ${paginasHTML}
    </body></html>`;
    const f = document.createElement("iframe");
    f.className = "leitor-impressao";
    f.setAttribute("aria-hidden", "true");
    f.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none;";
    document.body.appendChild(f);
    const idoc = f.contentDocument || f.contentWindow.document;
    idoc.open(); idoc.write(doc); idoc.close();
    setTimeout(() => {
      try { f.contentWindow.focus(); f.contentWindow.print(); }
      catch (_) { toast("Não consegui abrir a impressão aqui.", "erro"); }
      setTimeout(() => f.remove(), 120000);
    }, 300);
  }
  // Grifo sob o ponto (vista PDF): os retângulos pintados ficam sob a camada de texto.
  function grifoNoPonto(x, y) {
    let id = null;
    for (const g of caixa.querySelectorAll(".leitor-pdf-grifo")) { const r = g.getBoundingClientRect(); if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) id = g.dataset.ann; }
    return id;
  }
  // Abre o menu do grifo junto do ponto (x, y) ou, vindo do «⋯» da lista, logo abaixo dele.
  function abrirMenuGrifo(id, x, y, opener = null) {
    const a = anots().find((z) => z.id === id);
    if (!a) return;
    barra.hidden = true;
    fecharMenuGrifo(false);
    const it = (role, extra, conteudo) => `<button type="button" role="${role}" tabindex="-1" ${extra}>${conteudo}</button>`;
    menuG.innerHTML = Object.entries(CORES).map(([c, rot]) => it("menuitemradio", `aria-checked="${a.cor === c}" class="leitor-cor cor-${c}${a.cor === c ? " on" : ""}" data-cor="${c}" title="Cor: ${esc(rot)}" aria-label="Cor: ${esc(rot)}"`, "")).join("")
      + `<span class="leitor-barra-sep" role="separator" aria-hidden="true"></span>`
      + it("menuitem", `class="leitor-menu-acao" data-g="comentar" title="Escrever um comentário neste grifo"`, `${icone("message-square")} Comentar`)
      + it("menuitem", `class="leitor-menu-acao" data-g="ajustar" title="Selecionar de novo o trecho, maior ou menor"`, `${icone("pencil-line")} Ajustar`)
      + it("menuitem", `class="leitor-gerar" data-g="gerar" title="Gerar questões ou flashcards deste trecho"`, `${icone("sparkles")} Gerar`)
      + it("menuitem", `class="leitor-gerar leitor-ia" data-g="perguntar" title="Perguntar à IA o que significa este trecho"`, `${icone("message-circle-question")} Perguntar à IA`)
      + it("menuitem", `class="leitor-menu-acao leitor-menu-apagar" data-g="apagar" title="Apagar este grifo"`, `${icone("trash-2")} Apagar`);
    menuG.setAttribute("aria-label", `Grifo “${a.citacao.length > 60 ? a.citacao.slice(0, 58) + "…" : a.citacao}”`);
    menuG._id = id;
    menuG._opener = opener;
    if (opener) opener.setAttribute("aria-expanded", "true");
    // Mede na largura natural: medido onde ficou da última vez (encostado na borda), o menu se
    // espremia numa coluna estreita no celular.
    menuG.style.left = "0px"; menuG.style.top = "0px";
    menuG.hidden = false;
    const w = menuG.offsetWidth || 360, h = menuG.offsetHeight || 44;
    if (opener) {
      const r = opener.getBoundingClientRect();
      const abaixo = r.bottom + 6 + h <= window.innerHeight - 8;
      menuG.style.top = (abaixo ? r.bottom + 6 : Math.max(8, r.top - h - 6)) + "px";
      menuG.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w)) + "px";
    } else {
      menuG.style.top = Math.max(8, y - 54) + "px";
      menuG.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, x - 20)) + "px";
    }
    focarItemMenu(menuG.querySelector(".leitor-cor.on") || menuG.querySelector("[role^=menuitem]"));
  }
  function focarItemMenu(b) {
    if (!b) return;
    menuG.querySelectorAll("[role^=menuitem]").forEach((x) => { x.tabIndex = x === b ? 0 : -1; });
    b.focus({ preventScroll: true });
  }
  // Tab / Shift+Tab no menu: fecha e o foco SEGUE a ordem normal a partir de quem abriu (o «⋯»
  // ou a página), como se o menu não estivesse lá. Esc é que devolve o foco a quem abriu.
  function sairDoMenuPorTab(voltar) {
    const origem = menuG._opener && menuG._opener.isConnected ? menuG._opener : caixa.querySelector(".leitor-texto, .leitor-pdf");
    fecharMenuGrifo(false);
    const focaveis = [...caixa.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), summary, [tabindex]:not([tabindex="-1"])')]
      .filter((el) => el.offsetParent !== null || el === origem);
    const i = focaveis.indexOf(origem);
    const alvo = i < 0 ? focaveis[0] : focaveis[(i + (voltar ? -1 : 1) + focaveis.length) % focaveis.length];
    alvo?.focus();
  }
  // Fecha o menu; com «devolver», o foco volta a quem abriu (o «⋯») ou à página.
  function fecharMenuGrifo(devolver) {
    if (menuG.hidden) return;
    menuG.hidden = true;
    const op = menuG._opener;
    menuG._opener = null;
    if (op) op.setAttribute("aria-expanded", "false");
    if (!devolver) return;
    if (op && op.isConnected) op.focus({ preventScroll: true });
    else caixa.querySelector(".leitor-texto, .leitor-pdf")?.focus({ preventScroll: true });
  }
  function gerarDoTrecho(texto) {
    window.getSelection().removeAllRanges();
    import("./screens/seletor-escopo.js").then(({ abrirSeletorEscopo }) => abrirSeletorEscopo(app, {
      titulo: "Gerar do trecho", tipo: "questoes", escolherTipo: true,
      trecho: { texto, fonteId: docId, fonteTipo: "documento", titulo: d.titulo, pagina: pg().n, topicoId: store.topicoDaPagina(d, pg().n) || null },
      // O resultado já está gravado; sair do leitor para vê-lo também passa pela pergunta da nota.
      aoAbrirResultado: () => fechar(),
    }));
  }
  // Perguntar à IA sobre o trecho (o que significa, ou uma dúvida): a mesma janela da Lei seca.
  // Vai junto o CONTEXTO: a página com o trecho marcado, as bordas das vizinhas, tópico e
  // disciplina (antes só o trecho, que sozinho pode ser meia frase ou uma alternativa sem enunciado).
  function perguntarDoTrecho(texto, pos = {}) {
    const t = String(texto || "").replace(/\s+/g, " ").trim();
    if (!t) return;
    const st = store.get();
    const top = st.topicos.find((x) => x.id === store.topicoDaPagina(d, pg().n));
    const disc = top && st.disciplinas.find((x) => x.id === top.disciplinaId);
    const tema = top ? `${top.nome}${disc ? ` (${disc.nome})` : ""}` : "";
    const { fontes, achado, delimitado } = contextoDoTrecho({ paginas, idx, trecho: t, inicio: pos.inicio, fim: pos.fim, titulo: d.titulo });
    import("./screens/leiseca/grifo.js").then(({ perguntarIASobreTrecho }) => perguntarIASobreTrecho({ store, app }, null, t, { oQue: "trecho do material de estudo", referencia: `${d.titulo}, pág. ${pg().n}`, fontes, achado, delimitado, tema }));
  }
  function ajustarGrifo(id) {
    salvarComentarios();
    reancorandoId = id;
    aba = "texto";
    desenhar();
    toast(`Selecione o trecho novo desta anotação (maior ou menor) ${modo === "pdf" ? "no PDF" : "no texto"}. Esc cancela.`, "ok", { duracao: 6000 });
  }
  async function apagarGrifo(id) {
    if (!(await confirmar("Apagar esta anotação?"))) return;
    salvarComentarios(); store.removerAnotacao(id); desenhar();
  }
  menuG.addEventListener("mousedown", (e) => e.preventDefault()); // não perde o foco/seleção
  menuG.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const id = menuG._id;
    fecharMenuGrifo(false);
    if (!anots().some((z) => z.id === id)) return;
    if (b.dataset.cor) { salvarComentarios(); store.editarAnotacao(id, { cor: b.dataset.cor }); return desenhar(); }
    const g = b.dataset.g;
    if (g === "comentar") { salvarComentarios(); aba = "notas"; desenhar(); caixa.querySelector(`[data-nota="${id}"]`)?.focus(); return; }
    if (g === "ajustar") return ajustarGrifo(id);
    if (g === "gerar") return gerarDoTrecho(anots().find((z) => z.id === id).citacao);
    if (g === "perguntar") { const a = anots().find((z) => z.id === id); return perguntarDoTrecho(a.citacao, a.soPdf ? {} : { inicio: a.inicio, fim: a.fim }); }
    if (g === "apagar") return apagarGrifo(id);
  });
  menuG.addEventListener("keydown", (e) => {
    const itens = [...menuG.querySelectorAll("[role^=menuitem]")];
    const i = itens.indexOf(document.activeElement);
    const k = e.key;
    if (k === "Escape") { e.preventDefault(); e.stopPropagation(); return fecharMenuGrifo(true); }
    if (k === "Tab") { e.preventDefault(); return sairDoMenuPorTab(e.shiftKey); }
    let n = null;
    if (k === "ArrowRight" || k === "ArrowDown") n = (i + 1) % itens.length;
    else if (k === "ArrowLeft" || k === "ArrowUp") n = (i - 1 + itens.length) % itens.length;
    else if (k === "Home") n = 0;
    else if (k === "End") n = itens.length - 1;
    if (n === null) return;
    e.preventDefault();
    focarItemMenu(itens[n]);
  });
  // Clique fora do menu fecha o menu (o «⋯» que o abriu trata o próprio clique).
  ov.addEventListener("mousedown", (e) => { if (!menuG.hidden && !menuG.contains(e.target) && !(menuG._opener && menuG._opener.contains(e.target))) fecharMenuGrifo(false); }, true);
  // Sobre um grifo do PDF o cursor vira «mão» (o grifo é clicável).
  let quadroCursor = 0;
  caixa.addEventListener("mousemove", (e) => {
    if (modo !== "pdf" || mouseApertado) return;
    cancelAnimationFrame(quadroCursor);
    const { clientX: x, clientY: y } = e;
    quadroCursor = requestAnimationFrame(() => { const w = caixa.querySelector(".leitor-pdf-pag"); if (w) w.classList.toggle("sobre-grifo", !!grifoNoPonto(x, y)); });
  });
  // Ctrl + roda do mouse: zoom do PDF (e não da janela inteira).
  let rodaEm = 0;
  caixa.addEventListener("wheel", (e) => {
    if (!(e.ctrlKey || e.metaKey) || modo !== "pdf" || !e.target.closest(".leitor-pdf")) return;
    e.preventDefault();
    const agora = Date.now();
    if (agora - rodaEm < 120) return;
    rodaEm = agora;
    mudarZoom(e.deltaY < 0 ? "+" : "-");
  }, { passive: false });

  // SELEÇÃO ESTÁVEL sobre a camada de texto (o mesmo mecanismo do visualizador do pdf.js,
  // TextLayerBuilder): no Chromium/WebView2, arrastar sobre spans posicionados fazia a seleção
  // «pular» ou ficar vazia ao passar pelos vãos entre eles. Um bloco «endOfContent» cobre a
  // camada durante a seleção (classe «selecting») e é levado para junto da ponta da seleção.
  let camadaSel = null; // { div, end }
  let rangeAnterior = null;
  function ligarSelecaoDaCamada(div) {
    const end = document.createElement("div");
    end.className = "endOfContent";
    div.append(end);
    div.addEventListener("mousedown", () => div.classList.add("selecting"));
    camadaSel = { div, end };
  }
  function soltarCamada() {
    if (!camadaSel) return;
    const { div, end } = camadaSel;
    div.append(end);
    end.style.width = ""; end.style.height = "";
    div.classList.remove("selecting");
  }
  const ctlSelecao = new AbortController();
  let ponteiroApertado = false;
  document.addEventListener("pointerdown", () => { ponteiroApertado = true; }, { signal: ctlSelecao.signal });
  document.addEventListener("pointerup", () => { ponteiroApertado = false; soltarCamada(); }, { signal: ctlSelecao.signal });
  window.addEventListener("blur", () => { ponteiroApertado = false; soltarCamada(); }, { signal: ctlSelecao.signal });
  document.addEventListener("keyup", () => { if (!ponteiroApertado) soltarCamada(); }, { signal: ctlSelecao.signal });
  document.addEventListener("selectionchange", () => {
    if (!camadaSel || !camadaSel.div.isConnected) return;
    const sel = document.getSelection();
    if (!sel.rangeCount) { soltarCamada(); return; }
    const range = sel.getRangeAt(0);
    const { div, end } = camadaSel;
    if (!range.intersectsNode(div)) { soltarCamada(); return; }
    div.classList.add("selecting");
    const mudaInicio = rangeAnterior && (range.compareBoundaryPoints(Range.END_TO_END, rangeAnterior) === 0 || range.compareBoundaryPoints(Range.START_TO_END, rangeAnterior) === 0);
    let ancora = mudaInicio ? range.startContainer : range.endContainer;
    if (ancora.nodeType === Node.TEXT_NODE) ancora = ancora.parentNode;
    if (ancora && ancora.parentElement && ancora.parentElement.closest(".textLayer") === div) {
      end.style.width = div.style.width; end.style.height = div.style.height;
      ancora.parentElement.insertBefore(end, mudaInicio ? ancora : ancora.nextSibling);
    }
    rangeAnterior = range.cloneRange();
  }, { signal: ctlSelecao.signal });

  // Página só de imagem (escaneada, foto): o PDF não tem texto para selecionar. Sem aviso, o
  // aluno arrastaria o mouse e nada aconteceria.
  function avisarSemTexto(cont, wrap) {
    const camada = wrap.querySelector(".textLayer");
    if (camada && camada.textContent.trim()) return;
    const av = document.createElement("p");
    av.className = "leitor-pdf-aviso small";
    av.innerHTML = `${icone("info")} Esta página do PDF é imagem (escaneada): dá para ler, mas não há texto para selecionar e grifar.`;
    cont.insertBefore(av, wrap);
  }

  // Esqueleto da camada de texto do PDF com o mapa de volta para (nó, posição).
  function esqueletoCamada(camada) {
    const pos = [];
    let s = "";
    const w = document.createTreeWalker(camada, NodeFilter.SHOW_TEXT);
    let no;
    while ((no = w.nextNode())) {
      const t = no.data;
      for (let i = 0; i < t.length; i++) {
        const c = compactar(t[i]).s;
        for (const x of c) { s += x; pos.push([no, i]); }
      }
    }
    return { s, pos };
  }

  // Pinta os grifos da página sobre o PDF (retângulos sob a camada de texto, que segue
  // selecionável). Anotação «a revalidar» ou não reencontrada no PDF não é pintada.
  function pintarGrifosPdf() {
    const wrap = caixa.querySelector(".leitor-pdf-pag");
    if (!wrap) return;
    const camada = wrap.querySelector(".textLayer");
    const grifos = wrap.querySelector(".leitor-pdf-grifos");
    grifos.innerHTML = "";
    const p = pg();
    const loc = store.conferirAnotacoesDaPagina(docId, p.n);
    const porId = new Map(anots().filter((a) => a.pagina === p.n).map((a) => [a.id, a]));
    const esq = esqueletoCamada(camada);
    const base = wrap.getBoundingClientRect();
    let naoAchadas = 0;
    // Grifos «só no PDF» (o trecho não existe no texto da página): ancorados na própria camada.
    const soPdf = anots().filter((a) => a.pagina === p.n && a.soPdf).map((a) => ({ id: a.id, pdf: a }));
    for (const l of [...loc, ...soPdf]) {
      if (!l.pdf && (l.estado === "revalidar" || !(l.fim > l.inicio))) continue;
      const tr = l.pdf ? ancoraPdfNaCamada(l.pdf, esq.s) : trechoNaCamada(p.texto || "", l.inicio, l.fim, esq.s);
      if (!tr) { naoAchadas++; continue; }
      const [a, b] = [esq.pos[tr[0]], esq.pos[tr[1] - 1]];
      const rg = document.createRange();
      rg.setStart(a[0], a[1]);
      rg.setEnd(b[0], b[1] + 1);
      const cor = (porId.get(l.id) && porId.get(l.id).cor) || "amarelo";
      for (const r of rg.getClientRects()) {
        if (r.width < 1 || r.height < 1) continue;
        const m = document.createElement("span");
        m.className = `leitor-pdf-grifo cor-${cor}`;
        m.dataset.ann = l.id;
        m.style.left = r.left - base.left + "px";
        m.style.top = r.top - base.top + "px";
        m.style.width = r.width + "px";
        m.style.height = r.height + "px";
        grifos.appendChild(m);
      }
    }
    wrap.dataset.naoAchadas = String(naoAchadas);
  }

  // ---------------------------------------------------------------- seleção
  // Seleção → offsets no texto da página (o <article> tem exatamente o texto da página).
  function selecaoNoTexto() {
    const sel = window.getSelection();
    const art = caixa.querySelector(".leitor-texto");
    if (!sel || sel.isCollapsed || !art || !art.contains(sel.anchorNode) || !art.contains(sel.focusNode)) return null;
    const r = sel.getRangeAt(0);
    const pre = document.createRange();
    pre.selectNodeContents(art);
    pre.setEnd(r.startContainer, r.startOffset);
    const inicio = pre.toString().length;
    const fim = inicio + r.toString().length;
    return fim > inicio ? { inicio, fim, rect: r.getBoundingClientRect() } : null;
  }
  // Seleção sobre o PDF → offsets no texto da página, pelo esqueleto das letras.
  function selecaoNoPdf() {
    const sel = window.getSelection();
    const camada = caixa.querySelector(".leitor-pdf-pag .textLayer");
    if (!sel || sel.isCollapsed || !camada || !camada.contains(sel.anchorNode) || !camada.contains(sel.focusNode)) return null;
    const r = sel.getRangeAt(0);
    const pre = document.createRange();
    pre.selectNodeContents(camada);
    pre.setEnd(r.startContainer, r.startOffset);
    const antesTxt = pre.toString();
    const pos = compactar(antesTxt).s.length;
    const pos2 = document.createRange();
    pos2.selectNodeContents(camada);
    pos2.setStart(r.endContainer, r.endOffset);
    const achado = selecaoPdfNaPagina(pg().texto || "", r.toString(), pos, { antes: antesTxt.slice(-300), depois: pos2.toString().slice(0, 300) });
    // Trecho que o texto extraído não tem (figura, tabela, escaneado, ordem diferente): grifa no PDF.
    if (!achado) return { soPdf: true, selecionado: r.toString(), posCamada: pos, contexto: { antes: antesTxt.slice(-300), depois: pos2.toString().slice(0, 300) }, rect: r.getBoundingClientRect() };
    return { ...achado, rect: r.getBoundingClientRect() };
  }
  const selecaoAtual = () => (modo === "pdf" ? selecaoNoPdf() : selecaoNoTexto());

  function mostrarBarra() {
    const s = selecaoAtual();
    if (!s) { barra.hidden = true; return; }
    if (reancorandoId) {
      const okA = s.soPdf
        ? store.reancorarAnotacaoPdf(reancorandoId, { selecionado: s.selecionado, posCamada: s.posCamada, contexto: s.contexto })
        : store.reancorarAnotacao(reancorandoId, s.inicio, s.fim);
      reancorandoId = null;
      window.getSelection().removeAllRanges();
      toast(okA ? "Trecho da anotação ajustado." : "Não consegui ajustar o trecho.", okA ? "ok" : "erro");
      return desenhar();
    }
    barra.hidden = false;
    barra.style.top = Math.max(8, s.rect.top - 44) + "px";
    barra.style.left = Math.max(8, Math.min(window.innerWidth - (barra.offsetWidth || 200) - 8, s.rect.left)) + "px";
    barra._sel = s;
  }
  let mouseApertado = false;
  caixa.addEventListener("mousedown", () => { mouseApertado = true; });
  caixa.addEventListener("mouseup", () => { mouseApertado = false; setTimeout(mostrarBarra, 0); });
  caixa.addEventListener("keyup", (e) => { if (e.shiftKey) setTimeout(mostrarBarra, 0); });
  document.addEventListener("selectionchange", aoMudarSelecao);
  // TOQUE (celular): a seleção por toque longo não dá mouseup — a barra aparece quando a seleção
  // assenta. Com o mouse apertado (arrastando) espera o mouseup; reposicionar anotação só por gesto.
  let assentar = null;
  function aoMudarSelecao() {
    const s = selecaoAtual();
    if (!s) {
      if (!barra.matches(":hover") && !barra.contains(document.activeElement)) barra.hidden = true;
      return;
    }
    clearTimeout(assentar);
    if (mouseApertado || reancorandoId) return;
    assentar = setTimeout(() => { if (selecaoAtual()) mostrarBarra(); }, 350);
  }
  // TECLADO: com a barra aberta, Tab na página leva às ações dela; Escape na barra volta à página
  // (a seleção fica guardada na barra — focar um botão não a perde).
  caixa.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || e.shiftKey || barra.hidden || !e.target.closest(".leitor-texto, .leitor-pdf")) return;
    const b = barra.querySelector("button");
    if (b) { e.preventDefault(); b.focus(); }
  });
  barra.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); barra.hidden = true; caixa.querySelector(".leitor-texto, .leitor-pdf")?.focus(); }
  });

  barra.addEventListener("mousedown", (e) => e.preventDefault()); // não perde a seleção
  barra.addEventListener("click", (e) => {
    const s = barra._sel;
    if (!s) { barra.hidden = true; return; }
    const b = e.target.closest("button");
    if (!b) return;
    // GERAR: captura o texto e a origem ANTES de soltar a seleção; não grifa nada.
    if (b.hasAttribute("data-gerar") || b.hasAttribute("data-perguntar")) {
      const texto = s.soPdf ? String(s.selecionado || "").replace(/\s+/g, " ").trim() : (pg().texto || "").slice(s.inicio, s.fim);
      barra.hidden = true;
      if (b.hasAttribute("data-gerar")) gerarDoTrecho(texto);
      else { window.getSelection().removeAllRanges(); perguntarDoTrecho(texto, s.soPdf ? {} : { inicio: s.inicio, fim: s.fim }); }
      return;
    }
    salvarComentarios();
    const cor = b.dataset.cor || "amarelo";
    const a = s.soPdf
      ? store.addAnotacaoPdf({ docId, pagina: pg().n, selecionado: s.selecionado, posCamada: s.posCamada, contexto: s.contexto, cor })
      : store.addAnotacao({ docId, pagina: pg().n, inicio: s.inicio, fim: s.fim, cor });
    barra.hidden = true;
    window.getSelection().removeAllRanges();
    if (!a) return toast("Não consegui guardar a anotação.", "erro");
    if (b.hasAttribute("data-comentar")) aba = "notas";
    desenhar();
    if (b.hasAttribute("data-comentar")) caixa.querySelector(`[data-nota="${a.id}"]`)?.focus();
  });

  // ---------------------------------------------------------------- notas
  // Comentários das anotações: gravam ao sair do campo (change) e, por garantia, antes de trocar
  // de página, de vista ou fechar (Esc fecha sem tirar o foco do campo, e o change não viria).
  function salvarComentarios() {
    const porId = new Map(anots().map((a) => [a.id, a]));
    caixa.querySelectorAll("textarea[data-nota]").forEach((ta) => {
      const a = porId.get(ta.dataset.nota);
      if (a && (a.nota || "") !== ta.value) store.editarAnotacao(a.id, { nota: ta.value });
    });
  }
  function guardarNota() {
    const texto = rascunho.trim();
    if (!texto) { toast("Escreva a nota.", "erro"); return false; }
    // F74 E3 (D-74a): a nota é do material (não cria página no Caderno).
    if (editandoNota) store.editarNotaMaterial(editandoNota, texto);
    else store.addNotaMaterial({ docId, pagina: pg().n, texto });
    const corrigiu = !!editandoNota;
    rascunho = ""; editandoNota = null;
    toast(corrigiu ? "Nota corrigida." : "Nota guardada com o material. Ela aparece em Grifos e notas.", "ok");
    if (caixa.isConnected) desenhar();
    return true;
  }
  // Antes de sair da página (ou fechar): nota escrita e não guardada → pergunta.
  // Pergunta já aberta (Esc e, em seguida, o X da janela): a segunda chamada espera a mesma
  // resposta em vez de empilhar outro aviso.
  let perguntaAberta = null;
  function podeSairDaPagina() {
    if (!perguntaAberta) perguntaAberta = perguntarSobreNota().finally(() => { perguntaAberta = null; });
    return perguntaAberta;
  }
  async function perguntarSobreNota() {
    salvarComentarios();
    if (!rascunho.trim()) return true;
    const v = await escolher(`Você escreveu uma nota na pág. ${pg().n} e ainda não guardou. Quer guardar a nota?`, [
      { label: "Guardar nota", value: "guardar", cls: "btn-primary" },
      { label: "Descartar", value: "descartar" },
      { label: "Continuar escrevendo", value: "voltar" },
    ]);
    if (v === "guardar") return guardarNota();
    if (v === "descartar") { rascunho = ""; return true; }
    const ta = caixa.querySelector(".leitor-nota-pag");
    if (ta) { mostrarAba("notas"); ta.focus(); }
    return false;
  }
  // Celular: troca a aba sem redesenhar (preserva o foco e o texto do campo). Corpo, botões e
  // aria-selected mudam juntos.
  function mostrarAba(nova) {
    aba = nova;
    const corpo = caixa.querySelector(".leitor-corpo");
    if (corpo) { corpo.classList.remove("aba-texto", "aba-notas"); corpo.classList.add(`aba-${nova}`); }
    caixa.querySelectorAll(".leitor-abas [data-aba]").forEach((b) => {
      const on = b.dataset.aba === nova;
      b.classList.toggle("on", on);
      b.setAttribute("aria-selected", String(on));
    });
    if (nova === "texto" && modo === "pdf") montarPdf();
  }
  async function irParaIndice(novo, abaDepois) {
    if (novo === idx || novo < 0 || novo > paginas.length - 1) return;
    if (!(await podeSairDaPagina())) return;
    idx = novo; reancorandoId = null;
    if (abaDepois) aba = abaDepois;
    desenhar();
  }

  caixa.addEventListener("input", (e) => {
    if (!e.target.classList) return;
    if (e.target.classList.contains("leitor-nota-pag")) rascunho = e.target.value;
    if (e.target.classList.contains("ann-nota")) crescer(e.target);
  });
  caixa.addEventListener("click", async (e) => {
    // Clique (sem arrastar) sobre um grifo do PDF: abre o menu do grifo.
    if (modo === "pdf" && !reancorandoId && e.target.closest(".leitor-pdf-pag") && window.getSelection().isCollapsed) {
      const idG = grifoNoPonto(e.clientX, e.clientY);
      if (idG) { abrirMenuGrifo(idG, e.clientX, e.clientY); return; }
    }
    const t = e.target.closest("button, mark");
    if (!t || t.disabled) return;
    if (t.dataset.zoom) return mudarZoom(t.dataset.zoom);
    if (t.hasAttribute("data-imprimir")) return imprimirPdf();
    if (t.hasAttribute("data-indicar-pasta")) {
      return (async () => {
        const pasta = await store.adicionarRaizMateriais();
        if (!pasta) return;
        // Tenta de novo com a pasta nova; se ainda não achar, a mensagem continua e explica.
        pdfErro = ""; pdfFaltaNoPc = false; pdfCarregando = null;
        await montarPdf();
        if (pdfDoc) toast("Achei o PDF. Os outros materiais desta pasta também abrem.", "ok");
        else toast("Adicionei a pasta, mas este PDF não foi encontrado nela. Se o arquivo tem outro nome, vincule-o no menu do material.");
      })();
    }
    if (t.hasAttribute("data-ver-grifos")) return abrirGrifos(t);
    if (t.dataset.menuAnn) {
      if (!menuG.hidden && menuG._opener === t) return fecharMenuGrifo(true);
      return abrirMenuGrifo(t.dataset.menuAnn, 0, 0, t);
    }
    if (t.matches("[data-fechar]")) return fechar();
    if (t.hasAttribute("data-cheia")) return alternarCheia();
    if (t.dataset.modo) {
      if (t.dataset.modo === modo) return;
      salvarComentarios();
      modo = t.dataset.modo;
      try { localStorage.setItem(CHAVE_MODO, modo); } catch (_) { /* sem armazenamento */ }
      aba = "texto";
      return desenhar();
    }
    if (t.dataset.pag) return irParaIndice(Math.min(paginas.length - 1, Math.max(0, idx + Number(t.dataset.pag))));
    if (t.dataset.aba) { salvarComentarios(); aba = t.dataset.aba; return desenhar(); }
    if (t.dataset.irPag) { const i = paginas.findIndex((p) => p.n === Number(t.dataset.irPag)); if (i >= 0) irParaIndice(i, "notas"); return; }
    if (t.dataset.reancorar) { reancorandoId = t.dataset.reancorar; aba = "texto"; if (modo !== "texto") modo = "texto"; desenhar(); return toast("Selecione no texto o trecho certo desta anotação."); }
    // Clique num grifo do texto: o mesmo menu do grifo (sem atrapalhar quem está selecionando).
    if (t.matches("mark[data-ann]")) { if (window.getSelection().isCollapsed && !reancorandoId) abrirMenuGrifo(t.dataset.ann, e.clientX, e.clientY); return; }
    if (t.matches("[data-nota-pagina]")) guardarNota();
    if (t.matches("[data-nota-cancelar]")) { editandoNota = null; rascunho = ""; return desenhar(); }
    if (t.dataset.notaEditar) {
      const n = store.notasDoMaterial(docId).find((x) => x.id === t.dataset.notaEditar);
      if (!n) return;
      if (rascunho.trim() && rascunho.trim() !== n.texto && !(await confirmar("Trocar o texto que está no campo pela nota a corrigir? O que está escrito no campo se perde.", { ok: "Trocar" }))) return;
      editandoNota = n.id; rascunho = n.texto; desenhar();
      const ta = caixa.querySelector(".leitor-nota-pag"); if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
      return;
    }
    if (t.dataset.notaApagar) {
      if (!(await confirmar("Apagar esta nota da página?", { ok: "Apagar" }))) return;
      const n = store.removerNotaMaterial(t.dataset.notaApagar);
      if (editandoNota === t.dataset.notaApagar) { editandoNota = null; rascunho = ""; }
      desenhar();
      if (n) toast("Nota apagada.", "ok", { acaoLabel: "Desfazer", onAcao: () => { store.restaurarNotaMaterial(n); if (caixa.isConnected) desenhar(); } });
      return;
    }
    if (t.hasAttribute("data-juntar-notas")) return juntarAntigas();
  });
  // Comentário: grava ao sair do campo.
  caixa.addEventListener("change", (e) => { const id = e.target.dataset && e.target.dataset.nota; if (id) store.editarAnotacao(id, { nota: e.target.value }); });
  // Campo da página: Enter (ou sair do campo depois de mudar) vai até a página digitada.
  // Ao entrar no campo, o número fica selecionado: digitar já troca. Seleciona NA HORA (com atraso,
  // quem digita rápido escrevia «17» em vez de «7») e segura o mouseup do mesmo clique, que
  // desfaria a seleção pondo o cursor no ponto clicado.
  let segurarMouseup = false;
  caixa.addEventListener("mousedown", (e) => { const c = e.target.classList && e.target.classList.contains("leitor-pag-num") ? e.target : null; segurarMouseup = !!c && document.activeElement !== c; });
  caixa.addEventListener("mouseup", (e) => { if (segurarMouseup && e.target.classList && e.target.classList.contains("leitor-pag-num")) e.preventDefault(); segurarMouseup = false; });
  caixa.addEventListener("focusin", (e) => { if (e.target.classList && e.target.classList.contains("leitor-pag-num")) e.target.select(); });
  caixa.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || !e.target.classList || !e.target.classList.contains("leitor-pag-num")) return;
    e.preventDefault();
    irParaPaginaDigitada(e.target);
  });
  caixa.addEventListener("change", (e) => { if (e.target.classList && e.target.classList.contains("leitor-pag-num")) irParaPaginaDigitada(e.target); });
  let indoPara = false;
  async function irParaPaginaDigitada(campo) {
    if (indoPara) return;
    const atual = pg().n;
    const v = parseInt(String(campo.value).replace(/\D+/g, ""), 10);
    if (!v || v === atual) { campo.value = atual; return; }
    const primeira = paginas[0].n, ultima = paginas[paginas.length - 1].n;
    let i = paginas.findIndex((x) => x.n === v);
    if (i < 0) {
      if (v < primeira || v > ultima) { campo.value = atual; campo.select(); return toast(`Este material vai da pág. ${primeira} à ${ultima}.`, "erro"); }
      // Página sem texto (pulada na extração): vai para a mais próxima que existe.
      i = paginas.reduce((m, x, k) => (Math.abs(x.n - v) < Math.abs(paginas[m].n - v) ? k : m), 0);
      toast(`A pág. ${v} não tem texto; abri a ${paginas[i].n}.`);
    }
    indoPara = true;
    try { await irParaIndice(i); } finally { indoPara = false; }
    const novo = caixa.querySelector(".leitor-pag-num");
    if (novo && pg().n === atual) novo.value = atual; // ficou (nota não guardada → «Continuar escrevendo»)
  }
  // Tela cheia: alterna a classe, lembra a escolha e atualiza o botão (sem redesenhar a página nem perder a rolagem).
  const cheiaVisivel = () => { const b = caixa.querySelector("[data-cheia]"); return !!b && getComputedStyle(b).display !== "none"; };
  function alternarCheia() {
    cheia = !cheia;
    try { localStorage.setItem(CHAVE_CHEIA, cheia ? "1" : "0"); } catch (_) { /* sem armazenamento */ }
    ov.classList.toggle("leitor-cheia", cheia);
    const t = caixa.querySelector("[data-cheia]");
    if (t) {
      t.setAttribute("aria-pressed", String(cheia));
      t.setAttribute("aria-label", cheia ? "Sair da tela cheia" : "Tela cheia");
      t.setAttribute("data-tip", cheia ? "Voltar à janela (Esc)" : "Tela cheia: o mesmo leitor, ocupando a tela toda");
      t.innerHTML = icone(cheia ? "minimize" : "maximize");
    }
    aoRedimensionar(); // o PDF se redesenha na largura nova (a janela do navegador não muda de tamanho)
  }
  // Redimensionar a janela: a página do PDF é redesenhada na largura nova.
  let redim = null;
  const aoRedimensionar = () => { clearTimeout(redim); redim = setTimeout(() => { if (modo === "pdf") montarPdf(); }, 200); };
  window.addEventListener("resize", aoRedimensionar);
  const teclas = (e) => {
    // Outra janela por cima (ex.: o Estúdio aberto pelo «Gerar», a pergunta da nota): as teclas são dela.
    if (e.target && e.target !== document.body && !ov.contains(e.target)) return;
    if (e.target && (barra.contains(e.target) || menuG.contains(e.target))) return; // barra e menu tratam as próprias teclas (Escape fecha só eles)
    // Camada «Grifos e notas» aberta: Esc volta à leitura; setas e atalhos do leitor não valem.
    if (grifosAbertos()) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fecharGrifos(true); }
      return;
    }
    // Campo da página: Esc desiste do número digitado (não fecha o leitor); o resto é do campo.
    if (e.target && e.target.classList && e.target.classList.contains("leitor-pag-num")) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); e.target.value = pg().n; caixa.querySelector(".leitor-texto, .leitor-pdf")?.focus({ preventScroll: true }); }
      return;
    }
    // Esc: a pergunta da nota (se houver) abre DEPOIS deste evento; aberta durante ele, o mesmo
    // Esc chegava a ela e a fechava na hora.
    if (e.key === "Escape" && !menuG.hidden) { e.preventDefault(); e.stopPropagation(); fecharMenuGrifo(true); return; }
    if (e.key === "Escape" && reancorandoId) { e.preventDefault(); e.stopPropagation(); reancorandoId = null; desenhar(); toast("Ajuste do trecho cancelado."); return; }
    // Auditoria R2 (L-N5): na tela cheia, o Esc sai dela primeiro (como em leitores e vídeos); o segundo fecha.
    if (e.key === "Escape" && cheia && cheiaVisivel()) { e.preventDefault(); e.stopPropagation(); alternarCheia(); return; }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setTimeout(() => fechar(), 0); return; }
    if (modo === "pdf" && (e.ctrlKey || e.metaKey) && !e.altKey) {
      const k = e.key;
      if (k === "+" || k === "=" || k === "Add") { e.preventDefault(); return mudarZoom("+"); }
      if (k === "-" || k === "_" || k === "Subtract") { e.preventDefault(); return mudarZoom("-"); }
      if (k === "0") { e.preventDefault(); return mudarZoom("largura"); }
      if (k === "p" || k === "P") { e.preventDefault(); return imprimirPdf(); }
    }
    if (e.target && /TEXTAREA|INPUT/.test(e.target.tagName)) return;
    if (e.key === "ArrowRight" && idx < paginas.length - 1) { e.preventDefault(); irParaIndice(idx + 1); }
    if (e.key === "ArrowLeft" && idx > 0) { e.preventDefault(); irParaIndice(idx - 1); }
  };
  document.addEventListener("keydown", teclas, true);
  let fechando = false;
  // Devolve true se fechou (ou já estava fechando) e false se o aluno escolheu continuar escrevendo.
  async function fechar(forcar = false) {
    if (fechando) return true;
    if (!forcar && !(await podeSairDaPagina())) return false;
    fechando = true;
    salvarComentarios();
    document.removeEventListener("keydown", teclas, true);
    document.removeEventListener("focusin", prenderFocoG);
    document.removeEventListener("selectionchange", aoMudarSelecao);
    ctlSelecao.abort();
    window.removeEventListener("resize", aoRedimensionar);
    renderToken++;
    if (cachePag) { const c = cachePag.el.querySelector("canvas"); if (c) { c.width = 0; c.height = 0; } cachePag = null; }
    if (pdfDoc) { try { pdfDoc.destroy(); } catch (_) { /* já fechado */ } pdfDoc = null; }
    barra.remove();
    soltarFoco();
    fecharAnimado(ov);
    window.removeEventListener("beforeunload", aoSairDaJanela);
    tirarGuardaDeSaida();
    if (aberto && aberto.fechar === fechar) { aberto = null; marcarLeitorAberto(null); }
    return true;
  }
  // Fechar a janela ou recarregar a página com nota escrita: o navegador pede confirmação.
  function aoSairDaJanela(e) { if (rascunho.trim()) { e.preventDefault(); e.returnValue = ""; } }
  window.addEventListener("beforeunload", aoSairDaJanela);
  // App de computador: o X da janela passa por aqui antes de gravar e encerrar (ver saida.js).
  const tirarGuardaDeSaida = registrarGuardaDeSaida(() => podeSairDaPagina());
  aberto = { fechar };
  marcarLeitorAberto(() => ({ docId, pagina: pg().n, titulo: d.titulo, guardarNota: (texto) => { const n = store.addNotaMaterial({ docId, pagina: pg().n, texto }); if (n && caixa.isConnected && !grifosAbertos()) desenhar(); return n; } }));
  desenhar();
  if (grifos) abrirGrifos(null);
  return aberto;
}

// Frente 74, E1: peças comuns das telas de estudo, revisão e prática (README da frente, §9).
// Irmão de edital-pecas.js (F73): o que vale para várias telas fica aqui, uma vez.
//   numerosCompactos  faixa de números de ~56 px (ícone pequeno à esquerda, número, rótulo), que pode filtrar
//   botaoFoco         «Modo foco» no estilo do app (sem o degradê marinho): forte quando é a ação da tela
//   ajudaTitulo       ajuda no «i» colado ao título, com «Ver no Guia» quando houver seção
//   indiceLateral     índice ao lado da lista, recolhível (lembrado por aparelho); no celular, folha de baixo
import { esc } from "../util.js";
import { icone } from "../icones.js";
import { dicaInfo } from "../ui.js";

const attrs = (dados = {}) => Object.entries(dados).map(([k, v]) => ` data-${k}="${esc(String(v))}"`).join("");

// itens: [{ ico, num, rot, tip?, alerta?, tom? ("ok" | "baixo"), acao?, dados?, on?, semDado? }]. Com `acao`, cada número é um botão
// que filtra (aria-pressed); sem ela, só informa.
export function numerosCompactos(itens, { rotulo = "Resumo", classe = "" } = {}) {
  const item = (it) => {
    const num = it.semDado ? `<span class="nc-num nc-sem">Sem dado</span>` : `<span class="nc-num${it.tom ? " nc-" + it.tom : ""}">${esc(String(it.num))}</span>`;
    const corpo = `<span class="nc-ico" aria-hidden="true">${icone(it.ico)}</span>${num}<span class="nc-rot">${esc(it.rot)}</span>`;
    const cls = `nc-item${it.alerta ? " is-alerta" : ""}${it.on ? " is-on" : ""}`;
    const tip = it.tip ? ` data-tip="${esc(it.tip)}"` : "";
    return it.acao
      ? `<button type="button" class="${cls}" data-action="${esc(it.acao)}"${attrs(it.dados)} aria-pressed="${it.on ? "true" : "false"}"${tip}>${corpo}</button>`
      : `<div class="${cls}"${tip}${it.tip ? ' tabindex="0"' : ""}>${corpo}</div>`;
  };
  return `<div class="nc-faixa${classe ? " " + classe : ""}" role="group" aria-label="${esc(rotulo)}">${itens.map(item).join("")}</div>`;
}

// O botão de entrar no modo foco. `principal`: é a ação forte da tela (uma por tela, PADROES_VISUAIS);
// senão, verde claro. `n`: quantos itens vão para o foco (aparece dentro do botão).
export function botaoFoco({ rotulo = "Modo foco", acao, principal = false, n = null, tip = "", desligado = false, dados = {}, grande = false } = {}) {
  const cls = `btn ${principal ? "btn-primary" : "btn-soft"}${grande ? "" : " btn-sm"} btn-foco`;
  return `<button type="button" class="${cls}" data-action="${esc(acao)}"${attrs(dados)}${desligado ? " disabled" : ""}${tip ? ` data-tip="${esc(tip)}"` : ""}>${icone("expand")} ${esc(rotulo)}${n != null ? ` <span class="btn-foco-n">${esc(String(n))}</span>` : ""}</button>`;
}

// Ajuda que antes ficava num <details> fixo («Como funciona…»): o «i» ao lado do título, com o texto curto,
// e «Ver no Guia» abrindo a seção certa. O texto aceita quebras de linha (\n), que o balão respeita.
export function ajudaTitulo(texto, { assunto = "", guia = "" } = {}) {
  return `<span class="ajuda-tit">${dicaInfo(texto, { assunto, pos: "baixo" })}${guia ? `<button type="button" class="ajuda-guia" data-ajuda-guia="${esc(guia)}" data-tip="Abrir esta parte do Guia do sistema">${icone("book-open")}<span>Guia</span></button>` : ""}</span>`;
}

// ---------- Índice lateral recolhível ----------
// Estado lembrado por aparelho (config local, não sincroniza): `idxRecolhido` = { [chave]: true }.
export function indiceRecolhido(store, chave) {
  const m = (store.get().config || {}).idxRecolhido || {};
  return !!m[chave];
}
export function alternarIndice(store, chave) {
  const m = { ...((store.get().config || {}).idxRecolhido || {}) };
  if (m[chave]) delete m[chave]; else m[chave] = true;
  store.setConfig({ idxRecolhido: m }, { soLocal: true });
  return !!m[chave];
}
// `corpo`: o HTML do índice. `contagem`: texto curto ao lado do título («8 súmulas»). O botão de recolher usa o
// mesmo ícone do painel do Caderno. No celular, o índice não ocupa a tela: o botão «Índice» abre a folha de baixo.
export function indiceLateral({ chave, titulo = "Índice", corpo, rodape = "", contagem = "", recolhido = false, extraTitulo = "" }) {
  return `<aside class="idx-lat${recolhido ? " is-recolhido" : ""}" data-idx="${esc(chave)}" aria-label="${esc(titulo)}">
    <div class="idx-lat-topo">
      <span class="idx-lat-tit">${icone("list-tree")} ${esc(titulo)}${contagem ? ` <span class="idx-lat-n">${esc(contagem)}</span>` : ""}</span>${extraTitulo}
      <button type="button" class="idx-lat-recolher" data-idx-recolher="${esc(chave)}" aria-label="Recolher o índice" data-tip="Recolher o índice">${icone("panel-left")}</button>
      <button type="button" class="idx-lat-fechar" data-idx-fechar aria-label="Fechar o índice">${icone("x")}</button>
    </div>
    <div class="idx-lat-corpo">${corpo}</div>
    ${rodape ? `<div class="idx-lat-pe">${rodape}</div>` : ""}
  </aside>`;
}
// O botão que reabre o índice recolhido (computador) e abre a folha (celular). Vai na barra da lista.
export function botaoIndice(chave, { recolhido = false } = {}) {
  return `<button type="button" class="btn btn-ghost btn-sm idx-lat-abrir${recolhido ? " is-recolhido" : ""}" data-idx-abrir="${esc(chave)}" aria-label="Mostrar o índice" data-tip="Mostrar o índice">${icone("panel-left")}<span>Índice</span></button>`;
}
// Liga os botões do índice numa tela (uma vez por render). `aoAlternar`: redesenho, quando a tela precisa.
export function ligarIndiceLateral(raiz, store) {
  const celular = () => window.matchMedia("(max-width: 900px)").matches;
  const fecharFolha = () => { document.body.classList.remove("idx-folha-aberta"); raiz.querySelectorAll(".idx-lat.is-folha").forEach((a) => a.classList.remove("is-folha")); document.querySelector(".idx-folha-fundo")?.remove(); };
  raiz.addEventListener("click", (e) => {
    const rec = e.target.closest("[data-idx-recolher]");
    const abr = e.target.closest("[data-idx-abrir]");
    const fch = e.target.closest("[data-idx-fechar]");
    if (!rec && !abr && !fch) return;
    e.preventDefault();
    if (fch) return fecharFolha();
    const chave = (rec || abr).getAttribute(rec ? "data-idx-recolher" : "data-idx-abrir");
    const aside = raiz.querySelector(`.idx-lat[data-idx="${CSS.escape(chave)}"]`);
    if (!aside) return;
    if (celular()) {
      if (rec) return fecharFolha();
      aside.classList.add("is-folha"); document.body.classList.add("idx-folha-aberta");
      const fundo = document.createElement("div"); fundo.className = "idx-folha-fundo"; fundo.addEventListener("click", fecharFolha);
      // O fundo vai ao lado do índice, no mesmo contexto de empilhamento (o #app tem z-index): no <body>,
      // ficava por cima da própria folha e a escurecia (achado na F74 E4).
      aside.before(fundo);
      aside.querySelector(".idx-lat-fechar")?.focus();
      return;
    }
    // Computador: recolher/mostrar sem redesenhar a tela (a lista e a rolagem ficam onde estão).
    const recolhido = alternarIndice(store, chave);
    aside.classList.toggle("is-recolhido", recolhido);
    raiz.querySelectorAll(`[data-idx-abrir="${CSS.escape(chave)}"]`).forEach((b) => { b.classList.toggle("is-recolhido", recolhido); if (b.hasAttribute("data-idx-sempre")) b.setAttribute("aria-pressed", String(!recolhido)); });
    aside.closest(".idx-lat-layout")?.classList.toggle("is-recolhido", recolhido);
    (recolhido ? raiz.querySelector(`[data-idx-abrir="${CSS.escape(chave)}"]`) : aside.querySelector(".idx-lat-recolher"))?.focus();
  });
  // Na folha, Esc fecha; clicar num item do índice fecha a folha (o filtro já foi aplicado).
  raiz.addEventListener("keydown", (e) => { if (e.key === "Escape" && document.body.classList.contains("idx-folha-aberta")) { e.stopPropagation(); fecharFolha(); } });
  return fecharFolha;
}

// «Guia» ao lado de um «i»: abre o Guia do sistema na seção certa. Um ouvinte só para o app inteiro.
if (typeof document !== "undefined" && !globalThis.__mentorAjudaGuia) {
  globalThis.__mentorAjudaGuia = true;
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-ajuda-guia]");
    if (!b) return;
    e.preventDefault();
    import("./ajuda.js").then((m) => m.abrirGuia(b.getAttribute("data-ajuda-guia")));
  });
}

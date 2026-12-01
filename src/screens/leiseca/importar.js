// Lei Seca / Jurisprudência — fluxos de IMPORTAÇÃO: lei oficial (Planalto/colar),
// conferir atualização (diff), adicionar indicações (colar/PDF/material, com preview
// editável) e marcar "o que mais cai" (IA/estatística).
// (Extraído mecanicamente de leiseca.js — comportamento idêntico.)
import { abrirJanelaFluxo, toast, toastCarregando, avisoIA, comOcupado, ligarDropZone, plural, dicaArquivo, campoMaterialHTML, ligarCampoMaterial } from "../../ui.js";
import { ligarImportArquivo } from "../../pdf.js";
import { esc } from "../../util.js";
import { novoPv, pvHTML, pvTexto, pvAcoes, pvIncluidos, pvSalvarEdicao, pvOpcoesHTML, pvValorOpcao } from "../../revisao-lote.js";
import { icone } from "../../icones.js";
import { CATALOGO_LEIS } from "../../legis.js";
import { rotulos } from "./estado.js";
import { normaDeRef, comDivisoriasEstrutura } from "./leitor.js";
import { CATEGORIAS_JURIS, datalistTribunais, tribunalPickerHTML, categoriaPickerHTML, topicoOptions, bindCascata, ligarTribunalPicker, ligarCategoriaPicker, sincronizarTribPicker } from "./pickers.js";

// Caixa ÚNICA de adição: digitar 1, colar várias (uma por linha) ou importar arquivo.
function addPanelHTML(st, tipo, modo, r, texto = "", processando = false) {
  const opcoesDisc = `<option value="">— Geral (sem vínculo) —</option>` + st.disciplinas.map((d) => `<option value="${d.id}">${esc(d.nome)}</option>`).join("");
  const exemplo = tipo === "juris"
    ? `Súmula 473, STF | A administração pode anular seus próprios atos... | cai muito em concurso
Tema 1234, STJ | Tese firmada em recurso repetitivo...`
    : `art. 37, caput, CF | A administração obedecerá aos princípios de legalidade, impessoalidade... | decorar os 5 princípios
art. 312, CP | Apropriar-se o funcionário público de dinheiro...`;
  const instrHTML = tipo === "juris"
    ? `<details class="ed-ajuda"><summary>Como o app separa</summary>
        <div class="ed-ajuda-corpo">
          <p>Uma por linha (ex.: <i>Súmula 473 STF</i>). Para já incluir a tese e uma observação, separe com <b>|</b>: <i>referência | tese | observação</i> (os dois últimos são opcionais).</p>
          <p>Também aceita uma lista ou tabela solta: o app separa tudo sozinho e ainda deduz o <b>tribunal</b> e a <b>categoria</b>. Você confere e edita antes de salvar.</p>
        </div></details>`
    : `<details class="ed-ajuda"><summary>Como o app separa</summary>
        <div class="ed-ajuda-corpo">
          <p>Uma por linha (ex.: <i>art. 37, CF</i>). Para já incluir o trecho e uma observação, separe com <b>|</b>: <i>referência | trecho | observação</i> (os dois últimos são opcionais).</p>
          <p>Também aceita uma lista ou tabela solta: o app separa tudo sozinho. Você confere e edita antes de salvar.</p>
        </div></details>`;
  return `
    <div class="card form-leiseca">
      <h3>${tipo === "juris" ? "Adicionar súmulas / teses" : "Adicionar artigos"}</h3>
      <div class="form-row">
        <label>Disciplina <select id="add-disc">${opcoesDisc}</select></label>
        <label>Tópico (opcional) <select id="add-top"><option value="">— sem tópico —</option></select></label>
        ${
          tipo === "juris"
            ? `<label>Tribunal ${tribunalPickerHTML("", "add-trib")}</label>`
            : ""
        }
      </div>
      ${tipo === "juris" ? `<label class="u-block u-mb-8">Categoria ${categoriaPickerHTML("", "add-cat")}</label>` : ""}
      <label class="btn btn-ghost btn-file u-mb-8" data-tip-pos="cima-esq" data-tip="${dicaArquivo("Importar de um PDF ou arquivo .txt.")}">${icone("paperclip")} Importar de arquivo
        <input id="add-file" type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" hidden />
      </label>
      ${instrHTML}
      <textarea id="add-texto" rows="4" placeholder="${esc("Ex.:\n" + exemplo)}">${esc(texto)}</textarea>
      <div class="form-acoes">
        <button class="btn btn-ghost" data-action="cancelar-add">Cancelar</button>
        <button class="btn btn-primary" data-action="adicionar" ${processando ? "disabled" : ""}>${processando ? "Processando…" : "Revisar"}</button>
      </div>
      ${
        st.documentos.length
          ? `<div class="add-sep">Ou extrair de um material já cadastrado (IA):</div>
             <div class="form-row" style="align-items:flex-end; gap:10px; flex-wrap:wrap">
               <div class="inline">Material: ${campoMaterialHTML(st, { id: "add-doc", incluirVazio: false, vazio: "— escolher material —" })}</div>
               <button class="btn btn-ghost btn-sm" data-action="extrair-material" data-tip="A IA lê o material e extrai as ${tipo === "juris" ? "súmulas/temas/precedentes" : "referências de lei"} citadas (não inventa).">Extrair do material</button>
             </div>`
          : ""
      }
    </div>`;
}

// REVISÃO de jurisprudência / lei seca (v0.22 — kit src/revisao-lote.js). Leitura primeiro:
// referência como título, a TESE INTEIRA em texto (nunca mais o campo de 1 linha) e os dados do
// julgado em etiquetas; ✎ edita só o item. Na juris, o julgado que JÁ ESTÁ no sistema mostra o
// registro existente e uma decisão — Pular (padrão seguro, = de fora) | Enriquecer | Substituir —
// dizendo exatamente o que cada uma faz: enriquecer lista os campos que serão PREENCHIDOS e a fonte
// somada (a tese do existente fica); substituir apaga o existente e grava o novo. Tese igual: um
// resumo «mesma tese»; diferente: os dois lado a lado (empilhados no celular).
const juNorm = (x) => String(x || "").replace(/\s+/g, " ").trim().toLowerCase();
const CAMPOS_ENRIQ = [["ramo", "ramo", "ramo"], ["assunto", "assunto", "assunto"], ["orgao", "orgao", "órgão julgador"], ["processo", "processo", "processo"], ["tema", "temaNum", "tema"], ["dataJulgamento", "dataJulgamento", "data do julgamento"], ["dataDivulgacao", "dataDivulgacao", "data de divulgação"], ["nInformativo", "nInformativo", "nº do informativo"]];

// O que «enriquecer» faria com o existente — mesma regra de store._enriquecerIndicacao.
function juEnriquece(ex, it, opts) {
  const muda = [];
  for (const [de, para, rot] of CAMPOS_ENRIQ) if (it[de] && !ex[para]) muda.push(rot);
  const fonte = it.nInformativo ? `${String(it.tribunal || opts.tribunal || "").toUpperCase()} Inf. ${it.nInformativo}` : opts.fonteRotulo || "esta importação";
  if (!(ex.fontes || []).includes(fonte)) muda.push(`fonte «${fonte}»`);
  if (it.observacao && !String(ex.observacao || "").includes(it.observacao)) muda.push("observação");
  if (it.status === "superado" && !ex.revogado) muda.push("marca como superado");
  return muda;
}

function adJuris({ store, tipo, opts, r, fonte }) {
  const linkFonte = fonte && fonte.url ? ` <a class="lnk" href="${esc(fonte.url)}" target="_blank" rel="noopener">${icone("scale")} ${esc(fonte.rotulo || "Fonte oficial")}: abrir o original ↗</a>` : "";
  const ehJuris = tipo === "juris";
  const dupDe = (it) => (ehJuris ? store.dupIndicacao({ ...it, tribunal: it.tribunal || opts.tribunal }) : null);
  const decisao = (it, i, pv) => (pv.fora.has(i) ? "pular" : it._acao === "substituir" ? "substituir" : "enriquecer");
  const chips = (it) => {
    if (!ehJuris) return "";
    const c = (txt, cls = "") => (txt ? `<span class="pv-chip ${cls}">${esc(txt)}</span>` : "");
    const trib = it.tribunal || opts.tribunal;
    const st = it.status === "superado" ? c("superado", "is-errado") : it.status === "importante" ? c("importante", "is-anulada") : it.status ? c("vigente", "is-certo") : "";
    return `<div class="pv-meta">${c(trib)}${c(it.categoria || opts.categoria)}${c(it.ramo)}${c(it.assunto)}${c(it.orgao)}${c(it.processo, "pv-mono")}${it.tema ? c("Tema " + it.tema) : ""}${c(it.dataJulgamento, "pv-mono")}${st}</div>`;
  };
  return {
    singular: "item",
    plural: "itens",
    masc: true,
    verbo: "Adicionar",
    titulo: (it) => it.referencia,
    alertaNaLinha: false,
    legenda: () => (ehJuris
      ? "Julgado <b>já no sistema</b> começa em <b>Pular</b>. <b>Enriquecer</b> só preenche o que falta no existente e soma a fonte (a tese dele fica); <b>Substituir</b> apaga o existente e grava o novo."
      : "Cada item entra como referência de lei seca, com o vínculo escolhido na entrada.") + linkFonte,
    foraInicial: (it) => !!dupDe(it),
    filtrosExtra: ehJuris ? [{ f: "dup", rot: "Já no sistema", teste: (it) => !!dupDe(it) }] : [],
    atencao: (it) => {
      if (!juNorm(it.referencia)) return "Sem referência";
      if (ehJuris && !(it.tribunal || opts.tribunal)) return "Sem tribunal";
      return "";
    },
    rotuloPe: (n, total, incluidos) => {
      if (!ehJuris) return `Adicionar ${n === total ? plural(n, "item", "itens") : `${n} de ${plural(total, "item", "itens")}`}`;
      let novos = 0, enr = 0, sub = 0;
      for (const it of incluidos) { if (!juNorm(it.referencia)) continue; if (!dupDe(it)) novos++; else if (it._acao === "substituir") sub++; else enr++; } // sem referência não entra
      const partes = [novos ? `adicionar ${novos}` : "", enr ? `enriquecer ${enr}` : "", sub ? `substituir ${sub}` : ""].filter(Boolean);
      const t = partes.join(" · ") || "Adicionar";
      return t.charAt(0).toUpperCase() + t.slice(1);
    },
    linha: (it, i, { pv, modo, espiado }) => {
      const ref = String(it.referencia || "").trim();
      const tese = String(it.texto || "").trim();
      const ex = dupDe(it);
      let dupHTML = "";
      if (ex) {
        const dec = decisao(it, i, pv);
        const mesmaTese = juNorm(ex.texto) === juNorm(tese);
        const enriq = juEnriquece(ex, it, opts);
        const efeito = dec === "pular" ? "Nada muda: o registro existente fica como está."
          : dec === "substituir" ? `Apaga o registro existente (com as anotações dele) e grava este${mesmaTese ? "" : " — a tese passa a ser a nova"}.`
          : enriq.length ? `Acrescenta ao existente: ${enriq.join(", ")}. A tese dele não muda.` : "Nada novo a acrescentar — só fica registrado que veio desta fonte.";
        const seg = (v, rot) => `<button type="button" class="${dec === v ? "on" : ""}" data-action="ju-acao" data-i="${i}" data-v="${v}" aria-pressed="${dec === v}">${rot}</button>`;
        const registro = (rot, x) => `<div class="pv-ju-reg"><span class="pv-ju-rot">${rot}</span><b>${esc(x.referencia || "")}</b>${x.texto ? `<p>${esc(x.texto)}</p>` : '<p class="pv-muted">(sem tese)</p>'}${(x.fontes || []).length ? `<span class="pv-muted">Fontes: ${esc(x.fontes.join(", "))}</span>` : ""}</div>`;
        const comparar = !mesmaTese || espiado;
        dupHTML = `<div class="pv-ju-dup">
            <p class="pv-ju-dup-tit">${icone("copy")} Já no sistema${ex.nInformativo ? ` (Inf. ${esc(ex.nInformativo)})` : ex.tribunal ? ` (${esc(ex.tribunal)})` : ""} · ${mesmaTese ? "mesma tese" : "<b>tese diferente</b>"}</p>
            <div class="seg pv-seg pv-ju-seg" role="group" aria-label="O que fazer com ${esc(ref)}, que já está no sistema">${seg("pular", "Pular")}${seg("enriquecer", "Enriquecer")}${seg("substituir", "Substituir")}</div>
            <p class="pv-ju-efeito">${esc(efeito)}</p>
            ${comparar ? `<div class="pv-ju-comp">${registro("No sistema", ex)}${registro("Nesta importação", { referencia: ref, texto: tese, fontes: [] })}</div>` : ""}
            ${mesmaTese ? `<button type="button" class="pv-espiar" data-action="pv-espiar" data-i="${i}" aria-expanded="${espiado}">${icone(espiado ? "eye-off" : "eye")} ${espiado ? "Ocultar os dois registros" : "Ver os dois registros"}</button>` : ""}
          </div>`;
      }
      // A tese é o conteúdo: em leitura, inteira (no «uma a uma» e na lista).
      return `${pvTexto(ref ? `<b>${esc(ref)}</b>` : '<span class="pv-muted">(sem referência)</span>', i, modo)}
        ${tese && !(ex && (juNorm(ex.texto) !== juNorm(tese) || espiado)) ? `<p class="pv-tese" id="pv-tese-${i}">${esc(tese)}</p>` : ""}
        ${String(it.observacao || "").trim() ? `<p class="pv-obs-linha">${esc(it.observacao)}</p>` : ""}
        ${chips(it)}
        ${dupHTML}`;
    },
    editor: (it) => `<label class="pv-campo"><span>${esc(r.ph || "Referência")}</span><input class="pv-inp" data-k="referencia" value="${esc(it.referencia || "")}" /></label>
      <label class="pv-campo"><span>${ehJuris ? "Tese / trecho" : "Trecho / conteúdo"} (opcional)</span><textarea class="pv-inp" data-k="texto" rows="5">${esc(it.texto || "")}</textarea></label>
      <label class="pv-campo"><span>Observação (opcional)</span><textarea class="pv-inp" data-k="observacao" rows="2">${esc(it.observacao || "")}</textarea></label>
      ${ehJuris ? `<label class="pv-campo pv-campo-curto"><span>Tribunal</span><input class="pv-inp" data-k="tribunal" value="${esc(it.tribunal || "")}" /></label>
      <div class="pv-campo"><span>Categoria</span>${pvOpcoesHTML("cat", [{ v: "", rot: "—" }, ...CATEGORIAS_JURIS.map((c) => ({ v: c, rot: c }))], it.categoria || "").replace('class="seg pv-seg"', 'class="seg pv-seg is-quebra"')}</div>` : ""}`,
    lerEditor: (el, it) => {
      const v = (k) => el.querySelector(`[data-k="${k}"]`)?.value;
      for (const k of ["referencia", "texto", "observacao"]) if (v(k) !== undefined) it[k] = v(k);
      if (v("tribunal") !== undefined) it.tribunal = v("tribunal").trim() || null;
      const cat = pvValorOpcao(el, "cat");
      if (cat !== null) it.categoria = cat || null;
    },
  };
}

// Janela "Importar lei oficial": traz a LETRA EXATA da lei do site do Planalto (app desktop) ou
// de um HTML/texto colado. O usuário escolhe a lei do catálogo (ou informa URL/cola), pode limitar
// a um intervalo de artigos, e decide o que fazer com os REVOGADOS (excluir/manter riscado/vigente).
// Nada de OCR nem IA adivinhando a letra — só parsing do texto oficial.
export function abrirImportarLei(app, { buscaInicial = "" } = {}) {
  const { store } = app;
  // Abas (02/12/2026, auditorias): «Do Planalto» (catálogo ou link; busca automática em todo
  // aparelho — desktop pelo Tauri, web pela função /v1/fontes) e «Colar o texto».
  // `buscaInicial` (entrada única do Hoje): pré-escolhe a lei do catálogo que casar com o texto.
  const norm = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  // Pontua cada lei: sigla como palavra (CPC, CP) vale mais; depois a fração das palavras do
  // título presentes no texto. Exige o título inteiro (ou a sigla), para «processo civil» não
  // cair no Código Penal só por ter «código».
  const achada = (() => {
    if (!buscaInicial) return null;
    const b = norm(buscaInicial);
    const toks = new Set(b.split(/[^a-z0-9.\/]+/).filter(Boolean));
    let melhor = null, nota = 0;
    for (const l of CATALOGO_LEIS) {
      const palavras = norm(l.titulo).split(/\s+/).filter((w) => w.length > 2);
      const casou = palavras.filter((w) => b.includes(w)).length;
      const sigla = norm(l.nome), num = sigla.replace(/^lei\s+/, "");
      const n = (toks.has(sigla) || (/\d/.test(num) && b.includes(num)) ? 10 : 0) + (casou === palavras.length ? casou : 0);
      if (n > nota) { nota = n; melhor = l; }
    }
    return melhor;
  })();
  const estado = {
    etapa: "form", processando: false, msg: "", aba: "planalto",
    norma: "", artigos: [], revogados: 0, decis: {},
    form: { catalogo: "", url: achada ? achada.url : "", norma: achada ? achada.nome : "", html: "", intervalo: "", disciplinaId: "", comMeta: false },
  };

  const formHTML = (st) => {
    const opcCat = `<option value="">— escolha uma lei —</option>` +
      CATALOGO_LEIS.map((l) => `<option value="${esc(l.url)}" data-nome="${esc(l.nome)}" ${estado.form.url === l.url ? "selected" : ""}>${esc(l.titulo)} (${esc(l.nome)})</option>`).join("");
    const opcDisc = `<option value="">— Geral (sem vínculo) —</option>` +
      st.disciplinas.map((d) => `<option value="${d.id}" ${estado.form.disciplinaId === d.id ? "selected" : ""}>${esc(d.nome)}</option>`).join("");
    const b = (v, rot) => `<button type="button" data-imp-aba="${v}" class="${estado.aba === v ? "on" : ""}" aria-pressed="${estado.aba === v}">${rot}</button>`;
    const abas = `<div class="seg mb-abas" role="group" aria-label="De onde vem a lei">${b("planalto", "Do Planalto")}${b("colar", "Colar o texto")}</div>`;
    const corpoAba = estado.aba === "colar"
      ? `<label class="mb-campo">Texto ou HTML da página oficial (Ctrl+A, Ctrl+C na página do Planalto)
          <textarea id="imp-html" rows="7" placeholder="Art. 1º …">${esc(estado.form.html)}</textarea></label>`
      : `<label class="mb-campo">Lei mais cobrada (catálogo)<select id="imp-cat">${opcCat}</select></label>
        <label class="mb-campo">Ou o link da página oficial<input id="imp-url" value="${esc(estado.form.url)}" placeholder="https://www.planalto.gov.br/…" /></label>`;
    return `<div class="card form-leiseca">
      ${abas}
      ${corpoAba}
      <div class="form-row">
        <label style="flex:1 1 160px">Artigos (opcional)
          <input id="imp-intervalo" value="${esc(estado.form.intervalo)}" placeholder="ex.: 1-5, 37, 121-127" data-tip="Deixe vazio para trazer a lei inteira. Ou informe artigos/intervalos: 1-5, 37, 213-217." /></label>
        <label style="flex:1 1 200px">Disciplina <select id="imp-disc">${opcDisc}</select></label>
      </div>
      <p class="muted small u-m-0">Traz a <b>letra exata</b> do texto oficial; o que está revogado é detectado sozinho.</p>
      ${estado.processando ? `<div class="prova-status lendo u-flex u-mt-8"><span class="mini-spin"></span> ${estado.aba === "colar" ? "Extraindo os artigos do texto…" : "Buscando a lei no site oficial e extraindo os artigos… (leis grandes, como a CF, podem levar alguns segundos)"}</div>` : ""}
      ${!estado.processando && estado.msg ? `<p class="erro-msg small u-m-0 u-mt-8">${esc(estado.msg)}</p>` : ""}
      <div class="form-acoes">
        <button class="btn btn-ghost" data-action="imp-cancelar" ${estado.processando ? "disabled" : ""}>Cancelar</button>
        <button class="btn btn-primary ${estado.processando ? "carregando" : ""}" data-action="imp-preparar" ${estado.processando ? "disabled" : ""}>${estado.processando ? "Buscando…" : estado.aba === "colar" ? "Preparar" : "Buscar"}</button>
      </div>
      <p class="muted small u-mt-12 u-m-0">Tem só uma lista de artigos, um PDF ou um material? <button type="button" class="lnk" data-action="imp-lista">Importar referências</button></p>
    </div>`;
  };

  const trunc = (s, n = 220) => { s = String(s || ""); return s.length > n ? s.slice(0, n) + "…" : s; };
  const previewHTML = () => {
    const vig = estado.artigos.filter((a) => !a.revogado);
    const rev = estado.artigos.map((a, i) => ({ a, i })).filter((x) => x.a.revogado);
    return `<div class="card form-leiseca">
      <h3>${icone("scroll-text")} ${esc(estado.norma || "Lei")} — ${estado.artigos.length} ${estado.artigos.length === 1 ? "artigo" : "artigos"}</h3>
      <p class="muted small u-m-0 u-mb-8">Confira antes de gravar. ${rev.length ? `Há <b>${rev.length}</b> ${rev.length === 1 ? "artigo revogado" : "artigos revogados"} (o Planalto marca tachado); por padrão ficam de fora.` : "Nenhum artigo revogado detectado."}</p>
      ${rev.length ? `<div class="imp-rev-bloco">
        <div class="imp-rev-tit">${icone("eye")} Revogados — decida o que fazer:</div>
        ${rev.length > 1 ? `<div class="imp-rev-todos">
          <span class="muted small">Aplicar a todos os ${rev.length}:</span>
          <button class="btn btn-ghost btn-sm" data-action="imp-todos" data-v="excluir">Excluir todos</button>
          <button class="btn btn-ghost btn-sm" data-action="imp-todos" data-v="riscar">Manter riscado todos</button>
          <button class="btn btn-ghost btn-sm" data-action="imp-todos" data-v="vigente">Está vigente todos</button>
        </div>` : ""}
        ${rev.map(({ a, i }) => `<div class="imp-rev-item">
          <div class="imp-rev-ref"><s>${esc(a.referencia)}</s></div>
          <div class="imp-rev-opts">
            <label><input type="radio" class="imp-rev-radio" name="rev-${i}" value="excluir" ${(estado.decis[i] || "excluir") === "excluir" ? "checked" : ""} data-i="${i}" /> Excluir</label>
            <label><input type="radio" class="imp-rev-radio" name="rev-${i}" value="riscar" ${estado.decis[i] === "riscar" ? "checked" : ""} data-i="${i}" /> Manter riscado</label>
            <label><input type="radio" class="imp-rev-radio" name="rev-${i}" value="vigente" ${estado.decis[i] === "vigente" ? "checked" : ""} data-i="${i}" /> Está vigente (foi engano)</label>
          </div>
        </div>`).join("")}
      </div>` : ""}
      <div class="imp-vig-lista">
        ${comDivisoriasEstrutura(vig.slice(0, 60), (a) => `<div class="imp-vig-item"><b>${esc(a.referencia)}</b><span class="muted small"> ${esc(trunc(a.texto))}</span></div>`)}
        ${vig.length > 60 ? `<div class="muted small">…e mais ${vig.length - 60} artigos.</div>` : ""}
      </div>
      <div class="form-acoes">
        <button class="btn btn-ghost" data-action="imp-voltar">${icone("arrow-left")} Voltar</button>
        <span class="spacer"></span>
        <button class="btn btn-primary" data-action="imp-gravar">Importar</button>
      </div>
    </div>`;
  };

  // Lê os campos do formulário para o estado (antes de preparar/rerender).
  const lerForm = (corpo) => {
    const u = corpo.querySelector("#imp-url"), h = corpo.querySelector("#imp-html");
    if (u) estado.form.url = u.value.trim();
    if (h) estado.form.html = h.value;
    estado.form.intervalo = corpo.querySelector("#imp-intervalo")?.value.trim() || "";
    estado.form.disciplinaId = corpo.querySelector("#imp-disc")?.value || "";
  };

  abrirJanelaFluxo({
    titulo: "Importar lei oficial",
    tamanho: "md",
    semTelaCheia: true,
    render: (corpo, { rerender }) => {
      const st = store.get();
      corpo.innerHTML = estado.etapa === "preview" ? previewHTML() : formHTML(st);
      corpo.querySelectorAll("[data-imp-aba]").forEach((b) => b.addEventListener("click", () => { lerForm(corpo); estado.aba = b.dataset.impAba; estado.msg = ""; rerender(); }));
      // Catálogo → preenche URL (o listener é recriado a cada render, no elemento novo).
      corpo.querySelector("#imp-cat")?.addEventListener("change", (e) => {
        estado.form.url = e.target.value || "";
        estado.form.norma = e.target.selectedOptions[0]?.getAttribute("data-nome") || "";
        const inpUrl = corpo.querySelector("#imp-url");
        if (inpUrl) inpUrl.value = estado.form.url;
      });
      // Rádios dos revogados por 'change' (não 'data-action': o bindActions dá preventDefault e
      // travaria a marcação do rádio). Cada mudança grava a decisão do artigo.
      corpo.querySelectorAll(".imp-rev-radio").forEach((el) =>
        el.addEventListener("change", () => { estado.decis[+el.getAttribute("data-i")] = el.value; }));
    },
    handlers: ({ rerender, fechar, corpo }) => ({
      "imp-preparar": async () => {
        lerForm(corpo);
        const colar = estado.aba === "colar";
        if (colar ? !estado.form.html.trim() : !estado.form.url) { estado.msg = colar ? "Cole o texto da lei." : "Escolha uma lei do catálogo ou informe o link."; toast(estado.msg, "erro"); return rerender(); }
        estado.processando = true; estado.msg = ""; rerender();
        try {
          const r = await store.prepararLei({
            html: colar ? estado.form.html.trim() : undefined,
            url: colar ? undefined : estado.form.url,
            norma: estado.form.norma || undefined,
            intervalo: estado.form.intervalo,
          });
          estado.processando = false;
          if (!r.artigos.length) { estado.msg = "Não encontrei artigos nesse conteúdo. Confira o link/texto ou o intervalo informado."; toast(estado.msg, "erro"); return rerender(); }
          estado.norma = r.norma; estado.artigos = r.artigos; estado.revogados = r.revogados;
          estado.decis = {}; estado.etapa = "preview"; rerender();
          toast(`${r.artigos.length} ${r.artigos.length === 1 ? "artigo encontrado" : "artigos encontrados"}. Confira e importe.`, "ok");
        } catch (e) {
          console.error("[importar-lei]", e);
          estado.processando = false;
          estado.msg = e && e.code === "SEM_DESKTOP"
            ? "A busca automática só funciona no aplicativo instalado. Abra a página oficial da lei, selecione todo o texto e copie; depois cole no campo acima."
            : (e && e.message) || "Não consegui buscar a página. Confira o link ou traga o texto.";
          toast(estado.msg, "erro");
          rerender();
        }
      },
      // Aplicar uma decisão a TODOS os revogados de uma vez (o usuário ainda pode ajustar 1 a 1).
      "imp-todos": (el) => {
        const v = el.getAttribute("data-v");
        estado.artigos.forEach((a, i) => { if (a.revogado) estado.decis[i] = v; });
        rerender();
        toast(v === "excluir" ? "Todos os revogados marcados para excluir." : v === "riscar" ? "Todos os revogados serão mantidos riscados." : "Todos os revogados marcados como vigentes.", "ok");
      },
      "imp-voltar": () => { estado.etapa = "form"; estado.msg = ""; rerender(); },
      "imp-cancelar": () => fechar(),
      "imp-lista": () => { fechar(); abrirAdicionarIndicacao(app, "lei", "meta"); },
      "imp-gravar": () => {
        const final = estado.artigos.map((a, i) => {
          if (!a.revogado) return a;
          const d = estado.decis[i] || "excluir";
          if (d === "excluir") return null;
          if (d === "vigente") return { ...a, revogado: false };
          return a; // "riscar" → mantém revogado (renderiza tachado)
        }).filter(Boolean);
        const res = store.aceitarLei(final, {
          incluirRevogados: true,
          disciplinaId: estado.form.disciplinaId || null,
          fonteUrl: estado.form.url || null, // guarda a origem p/ "Conferir atualização" depois
        });
        toast(`${res.n} ${res.n === 1 ? "artigo importado" : "artigos importados"}.`, "ok");
        fechar();
        app.refresh();
      },
    }),
  });
}

// Janela "Conferir atualização" (NOVIDADE LEGISLATIVA): reconsulta a fonte oficial e compara
// com o que está guardado (diff MECÂNICO por hash). Mostra alterados/novos/revogados; o usuário
// escolhe o que aplicar. Nada de IA interpretando a mudança — só o diff determinístico.
export function abrirConferirAtualizacao(app) {
  const { store } = app;
  const normas = store.normasComFonte("lei");
  // Busca automática na fonte oficial em todo aparelho (desktop pelo Tauri; web e celular pela
  // função /v1/fontes do site).
  const estado = { etapa: "form", processando: false, msg: "", diff: null, form: { norma: normas[0]?.norma || "", url: normas[0]?.url || "", html: "", intervalo: "" } };
  const trunc = (s, n = 160) => { s = String(s || ""); return s.length > n ? s.slice(0, n) + "…" : s; };

  const formHTML = () => {
    const opc = normas.length
      ? normas.map((x) => `<option value="${esc(x.norma)}" data-url="${esc(x.url || "")}" ${estado.form.norma === x.norma ? "selected" : ""}>${esc(x.norma)} (${x.n})</option>`).join("")
      : "";
    return `<div class="card form-leiseca">
      <details class="ed-ajuda"><summary>Como funciona a conferência</summary>
        <div class="ed-ajuda-corpo">
          <p>Reconsulta a <b>fonte oficial</b> e compara com o texto guardado: mostra o que <b>mudou</b>, foi <b>adicionado</b> ou <b>revogado</b> (diff mecânico, sem IA).</p>
          <p>A busca na fonte oficial é automática.</p>
        </div></details>
      ${normas.length ? `<div class="form-row">
        <label style="flex:1 1 260px">Norma (importada com origem oficial)
          <select id="ca-norma">${opc}</select></label>
        <label style="flex:0 1 160px">Artigos (opcional)
          <input id="ca-intervalo" value="${esc(estado.form.intervalo)}" placeholder="ex.: 1-30" /></label>
      </div>
      <label class="u-block u-mt-4 u-mb-8">Link da fonte (edite se mudou)
        <input id="ca-url" value="${esc(estado.form.url)}" placeholder="https://www.planalto.gov.br/…" /></label>` : `<p class="muted small">Nenhuma lei foi importada com <b>origem oficial</b> ainda. Traga abaixo o texto atualizado e informe a norma no campo.</p>
      <label class="u-block u-mt-4 u-mb-8">Norma <input id="ca-norma-txt" placeholder="Ex.: Lei 8.112/1990" value="${esc(estado.form.norma)}" /></label>`}
      <label class="u-block u-mt-4 u-mb-8">Ou cole o texto atualizado da lei
        <textarea id="ca-html" rows="5" placeholder="texto atualizado da página oficial">${esc(estado.form.html)}</textarea></label>
      ${estado.processando ? `<div class="prova-status lendo u-flex u-mt-8"><span class="mini-spin"></span> Consultando a fonte oficial e comparando com o texto guardado…</div>` : ""}
      ${!estado.processando && estado.msg ? `<p class="${/desktop|traga|adicione/i.test(estado.msg) ? "muted" : "erro-msg"} small u-m-0 u-mt-8">${esc(estado.msg)}</p>` : ""}
      <div class="form-acoes">
        <button class="btn btn-ghost" data-action="ca-cancelar" ${estado.processando ? "disabled" : ""}>Cancelar</button>
        <button class="btn btn-primary ${estado.processando ? "carregando" : ""}" data-action="ca-conferir" ${estado.processando ? "disabled" : ""}>${estado.processando ? "Conferindo…" : "Conferir agora"}</button>
      </div>
    </div>`;
  };

  const previewHTML = () => {
    const d = estado.diff;
    const nMud = d.alterados.length + d.novos.length + d.revogados.length;
    if (!nMud) return `<div class="card form-leiseca">
      <h3>${icone("check")} ${esc(d.norma || "Lei")} — sem novidades</h3>
      <p class="muted small">Nenhuma diferença entre o texto guardado e a fonte. ${d.semMudanca} ${d.semMudanca === 1 ? "artigo conferido" : "artigos conferidos"}.</p>
      <div class="form-acoes"><span class="spacer"></span><button class="btn btn-primary" data-action="ca-cancelar">Fechar</button></div>
    </div>`;
    const sec = (titulo, ico, itens, render) => itens.length ? `<div class="ca-sec"><div class="ca-sec-tit">${icone(ico)} ${titulo} (${itens.length})</div>${itens.map(render).join("")}</div>` : "";
    return `<div class="card form-leiseca">
      <h3>${icone("sparkles")} ${esc(d.norma || "Lei")} — ${nMud} ${nMud === 1 ? "novidade" : "novidades"}</h3>
      <p class="muted small u-m-0 u-mb-8">Marque o que aplicar. Alterados atualizam o texto (a redação anterior fica guardada); novos entram no acervo; revogados saem do estudo. Tudo recebe o selo <span class="mini-tag nov-tag">novidade</span> para você treinar.</p>
      ${sec("Alterados", "square-pen", d.alterados, (a, i) => `<label class="ca-item"><input type="checkbox" class="ca-chk" data-grp="alterados" data-i="${i}" checked />
        <span><b>${esc(a.referencia)}</b><div class="ca-diff"><span class="ls-diff-red">${esc(trunc(a.textoAntigo))}</span> <span class="muted">→</span> <span class="ls-diff-green">${esc(trunc(a.textoNovo))}</span></div></span></label>`)}
      ${sec("Novos", "download", d.novos, (a, i) => `<label class="ca-item"><input type="checkbox" class="ca-chk" data-grp="novos" data-i="${i}" checked />
        <span><b>${esc(a.referencia)}</b><div class="muted small">${esc(trunc(a.texto))}</div></span></label>`)}
      ${sec("Revogados", "eye", d.revogados, (a, i) => `<label class="ca-item"><input type="checkbox" class="ca-chk" data-grp="revogados" data-i="${i}" checked />
        <span><s>${esc(a.referencia)}</s> <span class="muted small">— sai do estudo</span></span></label>`)}
      <div class="form-acoes">
        <button class="btn btn-ghost" data-action="ca-voltar">${icone("arrow-left")} Voltar</button>
        <span class="spacer"></span>
        <button class="btn btn-primary" data-action="ca-aplicar">Aplicar selecionados</button>
      </div>
    </div>`;
  };

  abrirJanelaFluxo({
    titulo: "Conferir atualização (novidade legislativa)",
    tamanho: "md",
    semTelaCheia: true,
    render: (corpo) => {
      corpo.innerHTML = estado.etapa === "preview" ? previewHTML() : formHTML();
      corpo.querySelector("#ca-norma")?.addEventListener("change", (e) => {
        estado.form.norma = e.target.value;
        estado.form.url = e.target.selectedOptions[0]?.getAttribute("data-url") || "";
        const u = corpo.querySelector("#ca-url"); if (u) u.value = estado.form.url;
      });
    },
    handlers: ({ rerender, fechar, corpo }) => ({
      "ca-cancelar": () => fechar(),
      "ca-voltar": () => { estado.etapa = "form"; estado.msg = ""; rerender(); },
      "ca-conferir": async () => {
        estado.form.norma = corpo.querySelector("#ca-norma")?.value || corpo.querySelector("#ca-norma-txt")?.value?.trim() || estado.form.norma;
        estado.form.url = corpo.querySelector("#ca-url")?.value?.trim() || "";
        estado.form.html = corpo.querySelector("#ca-html")?.value || "";
        estado.form.intervalo = corpo.querySelector("#ca-intervalo")?.value?.trim() || "";
        if (!estado.form.norma) { estado.msg = "Informe a norma."; return rerender(); }
        if (!estado.form.html.trim() && !estado.form.url) { estado.msg = "Traga o texto atualizado ou informe o link da fonte."; return rerender(); }
        estado.processando = true; estado.msg = ""; rerender();
        const fimConf = toastCarregando("Consultando a fonte oficial…");
        try {
          const d = await store.compararLeiComFonte({
            norma: estado.form.norma,
            html: estado.form.html.trim() || undefined,
            url: estado.form.html.trim() ? undefined : estado.form.url,
            intervalo: estado.form.intervalo,
          });
          estado.processando = false; estado.diff = d; estado.etapa = "preview"; rerender();
          // Conferir atualização já é, na prática, conferir vigência: carimba a data de hoje
          // em todos os artigos da norma (o usuário reconsultou a fonte oficial agora).
          try { const any = store.get().indicacoes.find((x) => x.tipo === "lei" && normaDeRef(x.referencia) === estado.form.norma); if (any) store.marcarVigenciaConferida(any.id); } catch {}
        } catch (e) {
          console.error("[conferir-atualizacao]", e);
          estado.processando = false;
          estado.msg = e && e.code === "SEM_DESKTOP"
            ? "A busca automática só funciona no aplicativo instalado. Abra a página oficial da lei, selecione todo o texto e copie; depois cole no campo acima."
            : (e && e.message) || "Não consegui conferir. Confira o link ou traga o texto.";
          toast(estado.msg, "erro");
          rerender();
        } finally { fimConf(); }
      },
      "ca-aplicar": () => {
        const d = estado.diff;
        const marc = (grp) => [...corpo.querySelectorAll(`.ca-chk[data-grp="${grp}"]`)].filter((c) => c.checked).map((c) => +c.getAttribute("data-i"));
        const decisoes = {
          alterados: marc("alterados").map((i) => ({ indId: d.alterados[i].indId, texto: d.alterados[i].textoNovo })),
          novos: marc("novos").map((i) => ({ referencia: d.novos[i].referencia, texto: d.novos[i].texto })),
          revogados: marc("revogados").map((i) => ({ indId: d.revogados[i].indId, acao: "revogar" })),
        };
        const res = store.aplicarNovidadesLei(decisoes);
        const total = res.alterados + res.novos + res.revogados;
        toast(total ? `${total} ${total === 1 ? "novidade aplicada" : "novidades aplicadas"} (${res.alterados} alterado, ${res.novos} novo, ${res.revogados} revogado).` : "Nada selecionado.", total ? "ok" : "erro");
        fechar();
        app.refresh();
      },
    }),
  });
}

// Janela modal "Adicionar meta / Gravar na memória" (lei seca/jurisprudência) — fluxo
// stateful (editar → preview → aplicar) com render-loop próprio (abrirJanelaFluxo).
export function abrirAdicionarIndicacao(app, tipo, modo, entrada = {}) {
  const { store } = app;
  const r = rotulos(tipo);
  // entrada.itens: julgados já montados (Informativo oficial do STF/STJ) → abre direto na revisão.
  const estado = {
    preview: Array.isArray(entrada.itens) && entrada.itens.length ? entrada.itens : null,
    texto: entrada.textoInicial || "",
    processando: false,
    opts: { tipo, modo, disciplinaId: null, topicoId: null, tribunal: entrada.tribunal || null, categoria: null },
  };
  // Lê o vínculo escolhido (disciplina/tópico/tribunal/categoria) dos campos do painel.
  const lerOpts = (corpo) => ({
    tipo,
    modo,
    disciplinaId: corpo.querySelector("#add-disc")?.value || null,
    topicoId: corpo.querySelector("#add-top")?.value || null,
    tribunal: (corpo.querySelector("#add-trib")?.value || "").trim() || null,
    categoria: corpo.querySelector("#add-cat")?.value || null,
  });
  // Edição oficial (Informativo/Teses): o original fica a um clique, na legenda da revisão.
  const adJurisDo = () => adJuris({ store, tipo, opts: estado.opts || { tipo, modo }, r, fonte: entrada.fonte });
  abrirJanelaFluxo({
    titulo: tipo === "juris" ? "Adicionar jurisprudência" : "Adicionar lei seca",
    render: (corpo, { rerender }) => {
      const st = store.get();
      corpo.closest(".mm-modal")?.classList.toggle("mm-modal--pv", !!estado.preview);
      if (estado.preview) {
        if (!estado.pv || estado.pv.ref !== estado.preview) { estado.pv = novoPv(); estado.pv.ref = estado.preview; }
        corpo.innerHTML = pvHTML(estado.preview, estado.pv, adJurisDo(), { voltar: "voltar-ind", descartar: "descartar-ind", aceitar: "aceitar-ind" });
        return;
      }
      corpo.innerHTML = addPanelHTML(st, tipo, modo, r, estado.texto, estado.processando);
      // Restaura o vínculo escolhido (e popula a cascata de tópicos) ao voltar do preview.
      const dEl = corpo.querySelector("#add-disc");
      const tEl = corpo.querySelector("#add-top");
      if (dEl && estado.opts.disciplinaId) { dEl.value = estado.opts.disciplinaId; if (tEl) tEl.innerHTML = topicoOptions(st, estado.opts.disciplinaId, estado.opts.topicoId); }
      if (tEl && estado.opts.topicoId) tEl.value = estado.opts.topicoId;
      const tribEl = corpo.querySelector("#add-trib");
      if (tribEl && estado.opts.tribunal) sincronizarTribPicker(tribEl, estado.opts.tribunal);
      const catEl = corpo.querySelector("#add-cat");
      if (catEl && estado.opts.categoria) {
        catEl.value = estado.opts.categoria;
        const chip = corpo.querySelector(`[data-cat-pick="${estado.opts.categoria}"]`);
        if (chip) chip.classList.add("on");
      }
      bindCascata(corpo, st, "#add-disc", "#add-top");
      ligarTribunalPicker(corpo);
      ligarCategoriaPicker(corpo);
      const addFile = corpo.querySelector("#add-file");
      if (addFile) {
        ligarDropZone(addFile);
        ligarImportArquivo(addFile, {
          getCfg: () => store.get().config,
          contexto:
            tipo === "juris"
              ? "jurisprudência: súmulas, enunciados e precedentes judiciais, com o tribunal e a referência/número de cada um, preservando essa referência"
              : "legislação (lei seca): os artigos da norma com seus parágrafos, incisos e alíneas, preservando integralmente a numeração e o texto dos dispositivos",
          onTexto: (texto) => { const a = corpo.querySelector("#add-texto"); if (a) a.value = texto; if (texto.trim()) toast("Texto carregado. Revise e adicione."); },
        });
      }
    },
    handlers: ({ rerender, fechar, corpo }) => ({
      ...pvAcoes({ get: () => (estado.preview && estado.pv ? { itens: estado.preview, pv: estado.pv, ad: adJurisDo() } : null), rerender, corpo }),
      // Decisão do julgado que já está no sistema: Pular (= de fora) | Enriquecer | Substituir.
      "ju-acao": (el) => {
        const i = +el.dataset.i, v = el.dataset.v, it = estado.preview && estado.preview[i];
        if (!it) return;
        pvSalvarEdicao(corpo, estado.preview, estado.pv, adJurisDo());
        if (v === "pular") { estado.pv.fora.add(i); it._acao = "pular"; } else { estado.pv.fora.delete(i); it._acao = v; }
        rerender();
        corpo.querySelector(`[data-action="ju-acao"][data-i="${i}"][data-v="${v}"]`)?.focus({ preventScroll: true });
      },
      "cancelar-add": () => fechar(),
      adicionar: async () => {
        const texto = corpo.querySelector("#add-texto").value;
        if (!texto.trim()) return toast("Informe ao menos uma referência (ex.: art. 37, CF).", "erro");
        estado.opts = lerOpts(corpo);
        estado.texto = texto;
        estado.processando = true;
        rerender();
        let itens = [];
        try {
          itens = await store.prepararIndicacoesAuto(texto, tipo);
        } catch (e) {
          console.error(e);
          estado.processando = false;
          rerender();
          return toast(`A IA está indisponível no momento (tente de novo em instantes). Sem IA, separe cada item com "|".`, "erro");
        }
        estado.processando = false;
        if (!itens.length) { rerender(); return toast("Não consegui reconhecer referências. Confira o texto.", "erro"); }
        estado.preview = itens;
        rerender();
      },
      "voltar-ind": () => { estado.preview = null; estado.pv = null; rerender(); },
      "descartar-ind": () => fechar(),
      "aceitar-ind": () => {
        pvSalvarEdicao(corpo, estado.preview || [], estado.pv, adJurisDo());
        if (estado.pv) estado.pv.editando = -1;
        // Só os incluídos. O julgado já no sistema que ficou incluído vai com a decisão explícita
        // (enriquecer, a menos que tenha escolhido substituir); o que ficou de fora = pulado.
        const ad = adJurisDo();
        const itens = pvIncluidos(estado.preview || [], estado.pv || novoPv())
          .filter((it) => (it.referencia || "").trim())
          .map((it) => (ad.foraInicial(it) ? { ...it, _acao: it._acao === "substituir" ? "substituir" : "enriquecer" } : it));
        if (!itens.length) return toast("Nenhum item incluído para adicionar.", "erro");
        const n = store.aceitarIndicacoes(itens, estado.opts || { tipo, modo });
        toast(`${plural(n, "item adicionado", "itens adicionados")}.`);
        fechar();
        app.refresh();
      },
      "extrair-material": async (el) => {
        if (!store.iaDisponivel()) return avisoIA(app, "Extrair do material");
        const docId = corpo.querySelector("#add-doc").value;
        const itens = await comOcupado(() => store.prepararIndicacoesDeDoc(docId, tipo), { botao: el, msg: "Lendo o material e extraindo…" });
        if (itens == null) return;
        if (!itens.length) return toast("Não encontrei referências neste material.", "erro");
        estado.opts = lerOpts(corpo);
        estado.preview = itens;
        toast(`${plural(itens.length, "referência extraída", "referências extraídas")} (confira e ajuste).`);
        rerender();
      },
    }),
  });
}

// Janela modal "Marcar Prováveis Questões (PQ)" — IA sugere OU importa estatística →
// lista com checkboxes → aplicar. Render-loop próprio (abrirJanelaFluxo).
export function abrirMarcarPQ(app, tipo) {
  const { store } = app;
  // Abas (02/12/2026, auditorias): «Sugerir com IA» | «Estatística» (arquivo ou colar).
  const estado = { analise: null, corte: 30, sugerindo: false, aba: store.iaDisponivel() ? "ia" : "est" };
  abrirJanelaFluxo({
    titulo: "O que mais cai",
    tamanho: "md",
    semTelaCheia: true,
    render: (corpo, { rerender }) => {
      corpo.innerHTML = pqImportHTML(tipo, estado.corte, estado.sugerindo, estado.analise, estado.aba);
      corpo.querySelectorAll("[data-pq-aba]").forEach((b) => b.addEventListener("click", () => { estado.aba = b.dataset.pqAba; estado.analise = null; rerender(); }));
      corpo.querySelector("#pq-corte")?.addEventListener("change", (e) => {
        estado.corte = parseInt(e.target.value, 10) || 0;
        if (estado.analise) rerender();
      });
      // Importar estatística de ARQUIVO (.txt/.csv/.pdf) — antes só dava p/ colar.
      const pqFile = corpo.querySelector("#pq-file");
      if (pqFile) ligarImportArquivo(pqFile, {
        getCfg: () => store.get().config,
        contexto: "estatística de incidência (o que mais cai)",
        onTexto: (texto) => {
          if (!texto || !texto.trim()) return toast("Não consegui ler texto desse arquivo.", "erro");
          // Joga o texto extraído no quadro p/ você conferir/editar antes de "Analisar".
          const ta = corpo.querySelector("#pq-texto");
          if (ta) { ta.value = texto.trim(); ta.focus(); }
          toast("Texto importado — confira e clique em Analisar.");
        },
      });
    },
    handlers: ({ rerender, fechar, corpo }) => ({
      "pq-ia-sugere": async () => {
        if (!store.iaDisponivel()) return avisoIA(app, "Sugerir 'o que mais cai' com IA");
        estado.sugerindo = true; rerender();
        try {
          estado.analise = await store.sugerirPQIA(tipo);
          toast(estado.analise.length ? `${plural(estado.analise.length, "referência sugerida", "referências sugeridas")} pela IA.` : "A IA não destacou nenhuma como alta incidência.");
        } catch (e) { console.error(e); toast("A IA não conseguiu concluir agora. Tente de novo em instantes.", "erro"); }
        estado.sugerindo = false; rerender();
      },
      "pq-analisar": () => {
        const texto = corpo.querySelector("#pq-texto")?.value || "";
        estado.corte = parseInt(corpo.querySelector("#pq-corte")?.value, 10) || 0;
        if (!texto.trim()) return toast("Cole a estatística de incidência.", "erro");
        estado.analise = store.analisarEstatisticaPQ(texto);
        rerender();
      },
      "pq-aplicar": () => {
        const itens = [];
        corpo.querySelectorAll(".pq-cb:checked").forEach((cb) => {
          const r = estado.analise[parseInt(cb.getAttribute("data-i"), 10)];
          if (r) r.ids.forEach((id) => itens.push({ id, incidencia: r.incidencia }));
        });
        const n = store.aplicarPQ(itens);
        toast(n ? `${plural(n, "item marcado", "itens marcados")} como 'o que mais cai'.` : "Nenhum item selecionado.", n ? "ok" : "erro");
        if (n) { fechar(); app.refresh(); }
      },
    }),
  });
}

// Painel para marcar Prováveis Questões (PQ): dois caminhos (IA sugere OU importar
// estatística), ambos casados com as referências CADASTRADAS NESTA ABA. O usuário confirma.
function pqImportHTML(tipo, corte = 30, sugerindo = false, analise = null, aba = "ia") {
  const ondeBase = tipo === "juris" ? "Jurisprudência" : "Lei Seca";
  const b = (v, rot) => `<button type="button" data-pq-aba="${v}" class="${aba === v ? "on" : ""}" aria-pressed="${aba === v}">${rot}</button>`;
  const corpoAba = aba === "ia"
    ? `<p class="muted small u-m-0 u-mb-12">A IA estima a incidência pelas suas referências de ${ondeBase}. Você confirma antes de marcar.</p>
      <button class="btn btn-ia" data-action="pq-ia-sugere" ${sugerindo ? "disabled" : ""}>${icone("sparkles")} ${sugerindo ? "Analisando…" : "Sugerir com IA"}</button>`
    : `<label class="drop-zona u-mb-12" data-tip="Arquivo (.txt/.csv/.pdf) com 'referência ; número' por linha.">${icone("paperclip")}<span><b>Arquivo da estatística</b> — clique ou arraste</span><input type="file" id="pq-file" accept=".txt,.csv,.md,.pdf" hidden /></label>
      <label class="mb-campo">Ou cole: uma por linha, <b>referência ; número</b>
        <textarea id="pq-texto" rows="4" placeholder="art. 37, CF ; 45&#10;Súmula 473 STF ; 30"></textarea></label>
      <button class="btn btn-ghost btn-sm" data-action="pq-analisar">Analisar</button>`;
  return `<div class="card pq-import">
    <div class="seg mb-abas" role="group" aria-label="Como descobrir">${b("ia", "Sugerir com IA")}${b("est", "Estatística (arquivo ou colar)")}</div>
    ${corpoAba}

    ${analise ? `<div class="pq-corte-linha"><label class="inline small">Já marcar quando a incidência ≥ <input id="pq-corte" type="number" min="0" max="100" value="${corte}" style="width:64px; margin:0 6px" /></label> <span class="muted small">(opcional · abaixo vêm desmarcadas)</span></div>` : ""}
    ${analise ? pqResultadoHTML(corte, analise) : ""}
  </div>`;
}

// Lista de sugestões de PQ (vinda da IA ou da estatística), para o usuário confirmar.
function pqResultadoHTML(corte, analise) {
  if (!analise.length) {
    return `<p class="muted small u-mt-12">Nenhuma referência foi reconhecida ou casada com seus itens. Na importação, use o formato "referência ; número"; na IA, cadastre algumas referências antes.</p>`;
  }
  const casadas = analise.filter((r) => r.ids.length).length;
  return `<div class="pq-resultado">
      <div class="muted small u-mt-12 u-mb-8">${plural(casadas, "referência casada", "referências casadas")} com seus itens. Confira e ajuste o que será marcado como 'o que mais cai':</div>
      <ul class="pq-lista">
        ${analise
          .map((r, i) => {
            const casou = r.ids.length > 0;
            const acima = r.incidencia >= corte;
            return `<li class="pq-res-item ${casou ? "" : "pq-nao-casou"}">
              <input type="checkbox" class="pq-cb" data-i="${i}" ${casou && acima ? "checked" : ""} ${casou ? "" : "disabled"} />
              <span class="pq-res-ref"><b>${esc(r.ref)}</b> · incidência ${r.incidencia}</span>
              <span class="pq-res-match muted small">${casou ? "→ " + esc(r.nomes.join(", ")) : "(nenhum item correspondente)"}</span>
            </li>`;
          })
          .join("")}
      </ul>
      <button class="btn btn-primary btn-sm" data-action="pq-aplicar">Marcar os selecionados</button>
    </div>`;
}

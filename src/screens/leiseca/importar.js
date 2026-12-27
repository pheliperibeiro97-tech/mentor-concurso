// Lei Seca / Jurisprudência — fluxos de IMPORTAÇÃO: lei oficial (Planalto/colar),
// conferir atualização (diff), adicionar indicações (colar/PDF/material, com preview
// editável) e marcar "o que mais cai" (IA/estatística).
// (Extraído mecanicamente de leiseca.js — comportamento idêntico.)
import { abrirJanelaFluxo, toast, toastCarregando, avisoIA, comOcupado, ligarDropZone, plural, dicaArquivo, campoMaterialHTML, ligarCampoMaterial, escolher } from "../../ui.js";
import { ligarImportArquivo } from "../../pdf.js";
import { esc } from "../../util.js";
import { novoPv, pvHTML, pvTexto, pvAcoes, pvIncluidos, pvSalvarEdicao, pvOpcoesHTML, pvValorOpcao } from "../../revisao-lote.js";
import { icone } from "../../icones.js";
import { CATALOGO_LEIS, EDITAIS_LEIS } from "../../legis.js";
import { resumoPartes, leisDoEdital, enderecosDaLei, tituloDaLei } from "../../leis-edital.js";
import { rotulos } from "./estado.js";
import { normaDeRef, corLei } from "./leitor.js";
import { CATEGORIAS_JURIS, datalistTribunais, tribunalPickerHTML, categoriaPickerHTML, topicoOptions, bindCascata, ligarTribunalPicker, ligarCategoriaPicker, sincronizarTribPicker } from "./pickers.js";
import { msgErro } from "../../util.js";

// Caixa ÚNICA de adição: digitar 1, colar várias (uma por linha) ou importar arquivo.
function addPanelHTML(st, tipo, modo, r, texto = "", processando = false) {
  const opcoesDisc = `<option value="">Geral (sem vínculo)</option>` + st.disciplinas.map((d) => `<option value="${d.id}">${esc(d.nome)}</option>`).join("");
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
        <label>Tópico (opcional) <select id="add-top"><option value="">Sem tópico</option></select></label>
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
               <div class="inline">Material: ${campoMaterialHTML(st, { id: "add-doc", incluirVazio: false, vazio: "escolher material" })}</div>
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
  if (!(ex.fontes || []).includes(fonte)) muda.push(`fonte “${fonte}”`);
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
          : dec === "substituir" ? `Apaga o registro existente (com as anotações dele) e grava este${mesmaTese ? "" : ". A tese passa a ser a nova"}.`
          : enriq.length ? `Acrescenta ao existente: ${enriq.join(", ")}. A tese dele não muda.` : "Nada novo a acrescentar: só fica registrado que veio desta fonte.";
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
      <div class="pv-campo"><span>Categoria</span>${pvOpcoesHTML("cat", [{ v: "", rot: "Sem categoria" }, ...CATEGORIAS_JURIS.map((c) => ({ v: c, rot: c }))], it.categoria || "").replace('class="seg pv-seg"', 'class="seg pv-seg is-quebra"')}</div>` : ""}`,
    lerEditor: (el, it) => {
      const v = (k) => el.querySelector(`[data-k="${k}"]`)?.value;
      for (const k of ["referencia", "texto", "observacao"]) if (v(k) !== undefined) it[k] = v(k);
      if (v("tribunal") !== undefined) it.tribunal = v("tribunal").trim() || null;
      const cat = pvValorOpcao(el, "cat");
      if (cat !== null) it.categoria = cat || null;
    },
  };
}

// LEI OFICIAL (v0.22 — kit src/revisao-lote.js). Importar: filtros-abas Vigentes | Revogados |
// Já no acervo (a seleção vive em memória: trocar de filtro não apaga nada); artigos agrupados
// pela estrutura da lei (Título/Capítulo), em blocos; texto em 3 linhas com «Ver inteiro».
// REVOGADO é estado jurídico normal (riscado, etiqueta neutra), nunca parece vigente nem alerta:
// decisão Excluir (padrão = fora) | Manter riscado | Está vigente. Artigo já no acervo fica TRAVADO
// (não duplica nem sobrescreve anotações) — mudanças nele vêm por «Conferir atualização».
const leiNorm = (x) => String(x || "").replace(/\s+/g, " ").trim().toLowerCase();
const rotEstr = (est) => (est || []).slice(-2).map((e) => `${e.rotulo || ""}${e.titulo ? `: ${e.titulo}` : ""}`.trim()).filter(Boolean).join(" › ");

function adLeiOficial(st, norma, artigos) {
  // Pela referência COMPLETA (já traz a norma: «Art. 5º, CF» ≠ «Art. 5º, ADCT»). Filtrar pela norma
  // principal deixava o ADCT, já guardado, de fora — e reimportar a CF o duplicaria.
  const existentes = new Set(st.indicacoes.filter((i) => (i.tipo || "lei") === "lei" && !i.metaLeitura && !i.citada).map((i) => leiNorm(i.referencia)));
  const ja = (a) => (existentes.has(leiNorm(a.referencia)) ? "já está no seu acervo: fica como está; para trazer mudanças, use Conferir atualização" : "");
  const temEstrutura = artigos.some((a) => Array.isArray(a.estrutura) && a.estrutura.length);
  // Grupo exibido: a estrutura da lei; os artigos do ADCT (a página da CF traz os dois) formam o
  // grupo «ADCT — Ato das…», em vez de «Sem divisão». Só o RÓTULO: referência e estrutura ficam.
  const ADCT = "ADCT: Ato das Disposições Constitucionais Transitórias";
  const ehAdct = (a) => /,\s*ADCT$/.test(String(a.referencia || ""));
  const chaveGrupo = (a) => { const e = rotEstr(a.estrutura); return ehAdct(a) ? (e ? `${ADCT} › ${e}` : ADCT) : e || "Sem divisão"; };
  const ordemGrupo = new Map();
  artigos.forEach((a, i) => { const k = chaveGrupo(a); if (!ordemGrupo.has(k)) ordemGrupo.set(k, String(i).padStart(6, "0")); });
  const dec = (a, i, pv) => (pv.fora.has(i) ? "excluir" : a._dec === "vigente" ? "vigente" : "riscar");
  const nRev = artigos.filter((a) => a.revogado && !ja(a)).length;
  return {
    singular: "artigo",
    plural: "artigos",
    masc: true,
    verbo: "Importar",
    titulo: (a) => a.referencia,
    alertaNaLinha: false,
    limite: 80,
    travado: (a) => (ja(a) ? "Já no seu acervo" : ""),
    // Revogado entra RISCADO por padrão, como o Planalto mostra: se sumisse, a pessoa não saberia
    // se foi revogado ou se o sistema perdeu o artigo. «Não importar» é a escolha explícita.
    foraInicial: (a) => !!ja(a),
    filtrosExtra: [
      { f: "vig", rot: "Vigentes", teste: (a) => !a.revogado },
      { f: "rev", rot: "Revogados", teste: (a) => !!a.revogado },
      { f: "ja", rot: "Já no acervo", teste: (a) => !!ja(a) },
    ],
    grupo: temEstrutura ? (a) => { const k = chaveGrupo(a); return { chave: k, rotulo: k === "—" ? "Sem divisão" : k, ordem: ordemGrupo.get(k) }; } : undefined,
    // total do grupo (no filtro atual) e, se diferente, quantos estão incluídos — «0 artigos» com
    // dois na tela confundia.
    resumoGrupo: (incl, todos) => `${plural(todos.length, "artigo", "artigos")}${incl.length !== todos.length ? ` · ${incl.length} ${incl.length === 1 ? "incluído" : "incluídos"}` : ""}`,
    atencao: (a) => (!leiNorm(a.texto) ? "Artigo sem texto" : ""),
    legenda: () => `A letra exata da fonte oficial. <b>Revogados</b> entram <b>riscados</b>, como no Planalto: ficam no acervo, à vista, fora do estudo. Você pode não importá-los ou marcar como vigentes se o texto oficial errou.${existentes.size ? " Artigos que <b>já estão no seu acervo</b> ficam como estão: as suas anotações não são tocadas." : ""}`,
    // Lote dos revogados: UM botão «Para todos…» (só no filtro Revogados), e a escolha diz a
    // quantidade e o efeito — «Vigentes todos» não deixava claro que muda o estado jurídico.
    ferramentas: (pv) => (nRev && pv && pv.filtro === "rev" ? `<button type="button" class="lnk pv-lnk" data-action="lei-dec-todos" aria-haspopup="dialog">${icone("list-checks")} Para todos os ${nRev} revogados…</button>` : ""),
    rotuloPe: (n, total, incl) => {
      const validos = incl.filter((a) => !ja(a));
      const risc = validos.filter((a) => a.revogado && a._dec !== "vigente").length;
      // Com artigo já no acervo na lista, o botão diz «novos»: o travado não conta nem é atualizado.
      const algumJa = artigos.some((a) => ja(a));
      return validos.length ? `Importar ${plural(validos.length, algumJa ? "artigo novo" : "artigo", algumJa ? "artigos novos" : "artigos")}${risc ? ` (${risc} ${risc === 1 ? "riscado" : "riscados"})` : ""}` : "Importar";
    },
    linha: (a, i, { pv, modo, espiado }) => {
      const d = a.revogado ? dec(a, i, pv) : "";
      const riscado = a.revogado && d !== "vigente";
      const ref = `${riscado ? `<s>${esc(a.referencia)}</s>` : `<b>${esc(a.referencia)}</b>`}${a.nomeJuridico ? ` <span class="pv-muted">: ${esc(a.nomeJuridico)}</span>` : ""}`;
      const txt = String(a.texto || "").trim();
      const longo = txt.length > 260;
      const inteiro = modo === "uma" || espiado || !longo;
      const texto = txt ? `<p class="pv-art-txt${inteiro ? "" : " is-curto"}${riscado ? " is-riscado" : ""}" id="pv-tese-${i}">${esc(txt)}</p>${longo && modo !== "uma" ? `<button type="button" class="pv-espiar" data-action="pv-espiar" data-i="${i}" aria-expanded="${espiado}">${icone(espiado ? "chevron-up" : "chevron-down")} ${espiado ? "Recolher" : "Ver inteiro"}</button>` : ""}` : "";
      let decisao = "";
      if (a.revogado && !ja(a)) {
        const seg = (v, rot) => `<button type="button" class="${d === v ? "on" : ""}" data-action="lei-dec" data-i="${i}" data-v="${v}" aria-pressed="${d === v}">${rot}</button>`;
        const efeito = d === "excluir" ? "Não entra no acervo: você não o verá na Lei Seca." : d === "riscar" ? "Entra riscado, como no Planalto: fica no acervo à vista, marcado como revogado e fora do estudo." : "Entra como vigente (o texto oficial marcou por engano).";
        decisao = `<div class="pv-ju-dup pv-lei-rev"><div class="seg pv-seg pv-ju-seg" role="group" aria-label="O que fazer com ${esc(a.referencia)}, revogado">${seg("riscar", "Riscado")}${seg("excluir", "Não importar")}${seg("vigente", "Está vigente")}</div><p class="pv-ju-efeito">${efeito}</p></div>`;
      }
      return `${pvTexto(ref, i, modo)}
        ${texto}
        ${a.revogado || ja(a) ? `<div class="pv-meta">${a.revogado ? `<span class="pv-chip is-revogado">revogado</span>` : ""}${ja(a) ? `<span class="pv-chip is-dup">${icone("copy")} já no seu acervo</span>` : ""}</div>` : ""}
        ${decisao}`;
    },
    editor: null,
  };
}

// Destaque do que MUDOU entre duas redações: corta o começo e o fim iguais (por palavra) e marca
// só o miolo — barato e certeiro quando a alteração é localizada (o caso comum).
// `contexto`: em artigo longo (o Art. 5º da CF tem 13 mil caracteres), mostra só esse tanto de
// texto igual em volta da mudança, com «…» — a palavra alterada não se perde no meio.
function leiDiffHTML(antes, depois, contexto = Infinity) {
  const a = String(antes || "").split(/(\s+)/), b = String(depois || "").split(/(\s+)/);
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const parte = (arr, ini, fim) => esc(arr.slice(ini, fim).join(""));
  const pre = a.slice(0, i).join(""), pos = a.slice(a.length - j).join("");
  const cortaPre = pre.length > contexto ? "… " + esc(pre.slice(-contexto).replace(/^\S*\s/, "")) : esc(pre);
  const cortaPos = pos.length > contexto ? esc(pos.slice(0, contexto).replace(/\s\S*$/, "")) + " …" : esc(pos);
  return {
    antes: `${cortaPre}<mark class="pv-diff-sai">${parte(a, i, a.length - j)}</mark>${cortaPos}`,
    depois: `${cortaPre}<mark class="pv-diff-entra">${parte(b, i, b.length - j)}</mark>${cortaPos}`,
    cortado: pre.length > contexto || pos.length > contexto,
  };
}

// CONFERIR ATUALIZAÇÃO: Alterados | Novos | Revogados, tudo marcado; cada alterado mostra a
// redação guardada × a nova com o trecho que mudou e diz o que acontece com o que é SEU:
// anotações/marcações/vínculos ficam (é o mesmo artigo), a redação guardada vai para o histórico,
// e o treino gerado da redação antiga (itens e respostas) é apagado — com a contagem.
function adNovidades(store) {
  const ORD = { alterados: "0", novos: "1", revogados: "2" };
  const ROT = { alterados: "Alterados", novos: "Novos", revogados: "Revogados" };
  return {
    singular: "novidade",
    plural: "novidades",
    verbo: "Aplicar",
    titulo: (x) => x.referencia,
    alertaNaLinha: false,
    grupo: (x) => ({ chave: x.grp, rotulo: ROT[x.grp], ordem: ORD[x.grp] }),
    resumoGrupo: (incl, todos) => `${todos.length}${incl.length !== todos.length ? ` · ${incl.length} ${incl.length === 1 ? "marcado" : "marcados"}` : ""}`,
    atencao: () => "",
    legenda: () => "Tudo vem marcado: desmarque o que não quiser aplicar. Nada é aplicado sem o seu clique.",
    rotuloPe: (n, total, incl) => {
      const c = { alterados: 0, novos: 0, revogados: 0 };
      incl.forEach((x) => c[x.grp]++);
      const p = [c.alterados ? plural(c.alterados, "alteração", "alterações") : "", c.novos ? plural(c.novos, "novo", "novos") : "", c.revogados ? plural(c.revogados, "revogação", "revogações") : ""].filter(Boolean);
      // A consequência que não se desfaz fica NO BOTÃO: aplicar alterações apaga o treino feito
      // sobre a redação antiga. Total dos marcados, para ninguém aplicar em lote sem ver.
      let itensTr = 0, respTr = 0;
      for (const x of incl) {
        if (x.grp !== "alterados" || !store.contarTreinoDeIndicacao) continue;
        const tr = store.contarTreinoDeIndicacao(x.indId);
        itensTr += tr.itens; respTr += tr.respostas;
      }
      const apaga = itensTr ? `: apaga ${plural(itensTr, "item", "itens")} de treino${respTr ? ` e ${plural(respTr, "resposta", "respostas")}` : ""}` : "";
      return p.length ? `Aplicar ${p.join(" · ")}${apaga}` : "Aplicar";
    },
    linha: (x, i, { modo, espiado }) => {
      if (x.grp === "alterados") {
        const df = leiDiffHTML(x.textoAntigo, x.textoNovo, espiado ? Infinity : 180);
        const tr = store.contarTreinoDeIndicacao ? store.contarTreinoDeIndicacao(x.indId) : { itens: 0, respostas: 0 };
        const treino = tr.itens ? ` <b>Apaga ${plural(tr.itens, "item", "itens")} de treino deste artigo${tr.respostas ? ` (e ${plural(tr.respostas, "resposta", "respostas")})` : ""}</b>, feitos sobre a redação antiga.` : "";
        return `${pvTexto(`<b>${esc(x.referencia)}</b>`, i, modo)}
          <div class="pv-ju-comp pv-lei-comp"><div class="pv-ju-reg"><span class="pv-ju-rot">Redação guardada</span><p>${df.antes}</p></div><div class="pv-ju-reg"><span class="pv-ju-rot">Nova redação</span><p>${df.depois}</p></div></div>
          ${df.cortado || espiado ? `<button type="button" class="pv-espiar" data-action="pv-espiar" data-i="${i}" aria-expanded="${!!espiado}">${icone(espiado ? "chevron-up" : "chevron-down")} ${espiado ? "Mostrar só o trecho que mudou" : "Ver os textos inteiros"}</button>` : ""}
          <p class="pv-ju-efeito">Mantém as suas anotações, marcações e vínculos (é o mesmo artigo); a redação guardada vai para o histórico.${treino}</p>`;
      }
      if (x.grp === "novos") return `${pvTexto(`<b>${esc(x.referencia)}</b>`, i, modo)}<p class="pv-art-txt" id="pv-tese-${i}">${esc(x.texto || "")}</p><p class="pv-ju-efeito">Entra no acervo com o selo <b>novidade</b>.</p>`;
      return `${pvTexto(`<s>${esc(x.referencia)}</s>`, i, modo)}<div class="pv-meta"><span class="pv-chip is-revogado">revogado na fonte</span></div><p class="pv-ju-efeito">Fica riscado no seu acervo, fora do estudo: com as suas anotações.</p>`;
    },
    editor: null,
  };
}

// Janela "Importar lei oficial": traz a LETRA EXATA da lei do site do Planalto (app desktop) ou
// de um HTML/texto colado. O usuário escolhe a lei do catálogo (ou informa URL/cola), pode limitar
// a um intervalo de artigos, e decide o que fazer com os REVOGADOS (excluir/manter riscado/vigente).
// Nada de OCR nem IA adivinhando a letra — só parsing do texto oficial.
export function abrirImportarLei(app, { buscaInicial = "" } = {}) {
  const { store } = app;
  // F76: «Do edital» vem primeiro: as leis que o edital CADASTRADO no concurso cita, cada uma separada e já no recorte.
  // Sem edital cadastrado, o aluno pode usar uma lista pronta (EDITAIS_LEIS).
  const meu = leisDoEdital(store.get());
  const temMeu = meu.citadas.length + meu.sugeridas.length > 0;
  // Abas (02/12/2026, auditorias): «Outras leis» (catálogo ou link; busca automática em todo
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
    etapa: "form", processando: false, msg: "", aba: buscaInicial ? "planalto" : "edital",
    lista: temMeu ? "meu" : "", recorte: true, linha: {}, fila: null, fechada: false,
    norma: "", artigos: [], revogados: 0, decis: {},
    form: { catalogo: "", url: achada ? achada.url : "", norma: achada ? achada.nome : "", html: "", intervalo: "", disciplinaId: "", comMeta: false },
  };

  const formHTML = (st) => {
    const opcCat = `<option value="">Escolha uma lei</option>` +
      CATALOGO_LEIS.map((l) => `<option value="${esc(l.url)}" data-nome="${esc(l.nome)}" ${estado.form.url === l.url ? "selected" : ""}>${esc(l.titulo)} (${esc(l.nome)})</option>`).join("");
    const opcDisc = `<option value="">Geral (sem vínculo)</option>` +
      st.disciplinas.map((d) => `<option value="${d.id}" ${estado.form.disciplinaId === d.id ? "selected" : ""}>${esc(d.nome)}</option>`).join("");
    const b = (v, rot) => `<button type="button" data-imp-aba="${v}" class="${estado.aba === v ? "on" : ""}" aria-pressed="${estado.aba === v}">${rot}</button>`;
    const abas = `<div class="seg mb-abas" role="group" aria-label="De onde vem a lei">${b("edital", "Do edital")}${b("planalto", "Outras leis")}${b("colar", "Colar o texto")}</div>`;
    if (estado.aba === "edital") return `<div class="card form-leiseca">${abas}${editalHTML()}</div>`;
    const corpoAba = estado.aba === "colar"
      ? `<label class="mb-campo">Nome da lei (opcional)<input id="imp-norma" value="${esc(estado.form.norma)}" placeholder="ex.: Lei 9.509/1997" autocomplete="off" /></label>
        <label class="mb-campo">Texto ou HTML da página oficial (Ctrl+A, Ctrl+C na página do Planalto)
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

  // Aba «Do edital»: uma linha por lei, com o que o edital cobra, o que já está no acervo e o botão de trazer.
  const pronta = () => EDITAIS_LEIS.find((e) => e.id === estado.lista);
  const leisEdital = () => {
    const base = estado.lista === "meu" ? [...meu.citadas, ...meu.sugeridas.map((l) => ({ ...l, sugerida: true }))] : pronta() ? pronta().leis : [];
    return base.map((l) => ({ ...l, titulo: l.titulo || tituloDaLei(l.nome) || l.nome, url: (CATALOGO_LEIS.find((c) => c.nome === l.nome) || {}).url || null, semFonte: !!l.local && !CATALOGO_LEIS.some((c) => c.nome === l.nome) || !enderecosDaLei(l.nome).length }));
  };
  const temRecorte = (l) => !!(l.artigos || l.partes);
  // As que faltam, para o botão geral: as citadas; se o edital não cita nenhuma, as sugeridas.
  const queFaltam = () => {
    const tem = store.contarArtigosPorNorma(), leis = leisEdital().filter((l) => !l.semFonte && !tem.get(l.nome)), citadas = leis.filter((l) => !l.sugerida);
    return leisEdital().some((l) => !l.sugerida) ? citadas : leis;
  };
  // Trocar de lista é raro: um link no texto, não mais uma faixa de botões.
  const trocaListaHTML = () => [...(temMeu ? [["meu", "Voltar ao meu edital"]] : []), ...EDITAIS_LEIS.map((e) => [e.id, `Usar a lista pronta: ${e.nome}`])]
    .filter(([v]) => v !== estado.lista).map(([v, r]) => `<button type="button" class="lnk" data-action="le-lista" data-v="${v}" ${estado.fila ? "disabled" : ""}>${esc(r)}</button>`).join(" ");
  const editalHTML = () => {
    if (!estado.lista) return `<div class="le-vazio"><b>Este concurso ainda não tem edital com leis</b><p class="muted small">Cadastre as disciplinas e os tópicos em Edital: as leis citadas lá aparecem aqui, com os artigos cobrados. Ou comece por uma lista pronta.</p><p>${trocaListaHTML()}</p></div>`;
    const tem = store.contarArtigosPorNorma();
    const leis = leisEdital();
    const faltam = queFaltam();
    const ocupado = !!estado.fila;
    const linha = (l) => {
      const n = tem.get(l.nome) || 0, s = estado.linha[l.nome] || {};
      const cobra = estado.recorte && temRecorte(l) ? l.resumo || `Arts. ${l.artigos.replace(/(\d)-(?=\d)/g, "$1 a ")}` : "Inteira";
      const sit = s.fase === "indo" ? `<span class="le-sit is-indo"><span class="mini-spin"></span> ${esc(s.txt || "Buscando no site oficial…")}</span>`
        : s.fase === "espera" ? `<span class="le-sit">Na fila</span>`
        : s.fase === "erro" ? `<span class="le-sit is-erro">${esc(s.txt)}</span>`
        : l.semFonte && !n ? `<span class="le-sit">Sem busca automática para esta norma: traga pelo texto.</span>`
        : n ? `<span class="le-sit is-ok">${icone("check")} ${plural(n, "artigo no acervo", "artigos no acervo")}${s.txt ? ` · ${esc(s.txt)}` : ""}</span>` : "";
      const acao = s.fase === "indo" || s.fase === "espera" ? "" : l.semFonte ? (n ? "" : `<button type="button" class="btn btn-ghost btn-sm" data-action="le-colar" data-nome="${esc(l.nome)}" ${ocupado ? "disabled" : ""}>Colar o texto</button>`) : n && s.fase !== "erro"
        ? `<button type="button" class="btn btn-ghost btn-sm" data-action="le-trazer" data-nome="${esc(l.nome)}" ${ocupado ? "disabled" : ""} data-tip="Busca na fonte oficial e traz só os artigos que faltam. Os seus ficam como estão." aria-label="Completar ${esc(l.titulo)}">Completar</button>`
        : `<button type="button" class="btn btn-soft btn-sm" data-action="le-trazer" data-nome="${esc(l.nome)}" ${ocupado ? "disabled" : ""} aria-label="${s.fase === "erro" ? "Tentar de novo" : "Trazer"} ${esc(l.titulo)}">${s.fase === "erro" ? "Tentar de novo" : "Trazer"}</button>`;
      return `<li class="le-linha" style="--lc:${corLei(l.nome)}">
        <div class="le-txt"><b class="le-nome">${esc(l.titulo)} ${/^Regimento/.test(l.nome) || l.titulo === l.nome ? "" : `<span class="le-sigla">${esc(l.nome)}</span>`}</b>
          <span class="le-cobra">${esc(cobra)}</span>${l.aviso ? `<span class="le-sit is-aviso">${esc(l.aviso)}</span>` : ""}${sit}</div>
        <div class="le-acao">${acao}</div></li>`;
    };
    const grupos = [];
    for (const l of leis) { const nomeG = l.sugerida ? "Sugeridas pelas disciplinas" : l.grupo; let g = grupos.find((x) => x.g === nomeG); if (!g) grupos.push((g = { g: nomeG, sug: l.sugerida, l: [] })); g.l.push(l); }
    return `<p class="muted small le-intro">${estado.lista === "meu" ? "Leis citadas no edital deste concurso." : `Lista pronta: ${esc(pronta().nome)}. Confira com o seu edital.`} Cada uma entra separada em Minhas leis, com a <b>letra exata</b> da fonte oficial. ${trocaListaHTML()}</p>
      <div class="le-topo">
        ${leis.some(temRecorte) ? `<label class="le-so"><input type="checkbox" class="cfg-sw" role="switch" id="le-recorte" ${estado.recorte ? "checked" : ""} ${ocupado ? "disabled" : ""} /> <span>Só os artigos que o edital cobra</span></label>` : `<span></span>`}
        ${ocupado ? `<button type="button" class="btn btn-ghost btn-sm" data-action="le-parar" ${estado.fila.parar ? "disabled" : ""}>${estado.fila.parar ? "Parando…" : "Parar"}</button>`
          : faltam.length > 1 ? `<button type="button" class="btn btn-primary btn-sm" data-action="le-todas">${icone("download")} Trazer as ${faltam.length} que faltam</button>` : ""}
      </div>
      ${grupos.map((g) => `<section class="le-grupo"><h4 class="le-grupo-h">${esc(g.g)}</h4>${g.sug ? `<p class="muted small le-sug">O edital não cita a lei nestas disciplinas; estas são as básicas de cada uma.</p>` : ""}<ul class="le-lista">${g.l.map(linha).join("")}</ul></section>`).join("")}`;
  };
  // Traz as leis pedidas, uma por vez. O que já está no acervo nunca é tocado.
  const trazerDoEdital = async (nomes, rerender) => {
    const fila = (estado.fila = { parar: false });
    nomes.forEach((n) => { estado.linha[n] = { fase: "espera" }; });
    let total = 0, leisOk = 0; const ids = [], erros = [];
    for (const nome of nomes) {
      if (fila.parar || estado.fechada) { delete estado.linha[nome]; continue; }
      const l = leisEdital().find((x) => x.nome === nome);
      estado.linha[nome] = { fase: "indo" }; rerender();
      const disc = l.disciplinaId ? { id: l.disciplinaId } : l.disc && store.get().disciplinas.find((d) => l.disc.test(norm(d.nome)));
      try {
        const r = await store.trazerLei({
          url: l.url, norma: l.nome, edital: estado.recorte && temRecorte(l) ? l : null, disciplinaId: disc ? disc.id : null,
          onProgresso: (i, n) => { estado.linha[nome] = { fase: "indo", txt: `Lendo a página ${i} de ${n}…` }; if (!estado.fechada) rerender(); },
        });
        estado.linha[nome] = { txt: r.semRecorte ? "o recorte do edital não aparece neste texto: veio a lei inteira" : r.naoAchadas.length ? `confira, não achei no texto: ${resumoPartes(r.naoAchadas)}` : r.retirados ? `${plural(r.retirados, "que você retirou ficou de fora", "que você retirou ficaram de fora")}` : r.n ? "" : "nada a completar" };
        total += r.n; ids.push(...r.ids); if (r.n) leisOk++;
      } catch (e) {
        console.error("[leis-do-edital]", nome, e);
        if (e && e.code === "CONCURSO") fila.parar = true; // trocou de concurso: a fila inteira para
        erros.push(l.titulo);
        estado.linha[nome] = { fase: "erro", txt: (e && e.message) || "Não consegui buscar agora." };
      }
    }
    estado.fila = null;
    if (!estado.fechada) rerender();
    app.refresh();
    if (total) toast(`${plural(total, "artigo importado", "artigos importados")}${leisOk > 1 ? ` de ${leisOk} leis` : ""}.${erros.length ? ` Não vieram: ${erros.join(", ")}.` : ""}`, "ok", { duracao: 9000, grupo: "leis-edital", acaoLabel: "Desfazer", onAcao: () => {
      store.removerIndicacoes(ids, { daImportacao: true }); nomes.forEach((n) => { delete estado.linha[n]; }); toast("Importação desfeita."); app.refresh(); if (!estado.fechada) rerender();
    } });
    else if (erros.length && estado.fechada) toast(`Não consegui trazer: ${erros.join(", ")}.`, "erro", { duracao: 6000 });
    else if (!erros.length) toast("Nada a completar: já está tudo no seu acervo.", "ok", { grupo: "leis-edital" });
  };

  const adLeiDo = () => adLeiOficial(store.get(), estado.norma, estado.artigos);
  const previewHTML = () => {
    if (!estado.pv || estado.pv.ref !== estado.artigos) { estado.pv = novoPv(); estado.pv.ref = estado.artigos; }
    return pvHTML(estado.artigos, estado.pv, adLeiDo(), { voltar: "imp-voltar", descartar: "imp-cancelar", aceitar: "imp-gravar" });
  };

  // Só redesenha enquanto a janela existir e a aba do edital estiver à vista. Fechou: o que já veio fica, o resto para.
  const vivo = (corpo, rerender) => () => { if (!corpo.isConnected) { estado.fechada = true; return; } if (estado.etapa === "form" && estado.aba === "edital") rerender(); };
  // Lê os campos do formulário para o estado (antes de preparar/rerender).
  const lerForm = (corpo) => {
    const u = corpo.querySelector("#imp-url"), h = corpo.querySelector("#imp-html");
    if (u) estado.form.url = u.value.trim();
    if (h) estado.form.html = h.value;
    const iv = corpo.querySelector("#imp-intervalo"), di = corpo.querySelector("#imp-disc");
    const nm = corpo.querySelector("#imp-norma");
    if (nm) estado.form.norma = nm.value.trim();
    if (iv) estado.form.intervalo = iv.value.trim();
    if (di) estado.form.disciplinaId = di.value || "";
  };

  abrirJanelaFluxo({
    titulo: "Importar lei oficial",
    tamanho: "md",
    semTelaCheia: true,
    render: (corpo, { rerender }) => {
      const st = store.get();
      corpo.closest(".mm-modal")?.classList.toggle("mm-modal--pv", estado.etapa === "preview");
      corpo.innerHTML = estado.etapa === "preview" ? previewHTML() : formHTML(st);
      corpo.querySelectorAll("[data-imp-aba]").forEach((b) => b.addEventListener("click", () => { lerForm(corpo); if (estado.aba !== b.dataset.impAba) { estado.form.norma = b.dataset.impAba === "planalto" ? (CATALOGO_LEIS.find((c) => c.url === estado.form.url) || {}).nome || "" : ""; estado.form.intervalo = ""; estado.form.disciplinaId = ""; } // nome, artigos e disciplina de uma aba não passam para a outra
        estado.aba = b.dataset.impAba; estado.msg = ""; rerender(); }));
      corpo.querySelector("#le-recorte")?.addEventListener("change", (e) => { estado.recorte = e.target.checked; rerender(); corpo.querySelector("#le-recorte")?.focus({ preventScroll: true }); });
      // Catálogo → preenche URL (o listener é recriado a cada render, no elemento novo).
      corpo.querySelector("#imp-cat")?.addEventListener("change", (e) => {
        estado.form.url = e.target.value || "";
        estado.form.norma = e.target.selectedOptions[0]?.getAttribute("data-nome") || "";
        const inpUrl = corpo.querySelector("#imp-url");
        if (inpUrl) inpUrl.value = estado.form.url;
      });
    },
    handlers: ({ rerender, fechar, corpo }) => ({
      "le-trazer": (el) => { if (!estado.fila) trazerDoEdital([el.dataset.nome], vivo(corpo, rerender)); },
      "le-todas": () => { if (estado.fila) return; trazerDoEdital(queFaltam().map((l) => l.nome), vivo(corpo, rerender)); },
      "le-lista": (el) => { if (estado.fila) return; estado.lista = el.dataset.v; estado.linha = {}; rerender(); },
      "le-colar": (el) => { estado.aba = "colar"; estado.form.norma = el.dataset.nome; const l = leisEdital().find((x) => x.nome === el.dataset.nome); estado.form.disciplinaId = (l && l.disciplinaId) || ""; estado.form.intervalo = (l && estado.recorte && l.artigos) || ""; estado.msg = ""; rerender(); },
      "le-parar": () => { if (estado.fila) { estado.fila.parar = true; rerender(); } },
      ...pvAcoes({ get: () => (estado.etapa === "preview" && estado.pv ? { itens: estado.artigos, pv: estado.pv, ad: adLeiDo() } : null), rerender, corpo }),
      // Revogado: Excluir (= de fora) | Manter riscado | Está vigente.
      "lei-dec": (el) => {
        const i = +el.dataset.i, v = el.dataset.v, a = estado.artigos[i];
        if (!a) return;
        if (v === "excluir") estado.pv.fora.add(i); else { estado.pv.fora.delete(i); a._dec = v; }
        rerender();
        corpo.querySelector(`[data-action="lei-dec"][data-i="${i}"][data-v="${v}"]`)?.focus({ preventScroll: true });
      },
      "lei-dec-todos": async () => {
        const ad = adLeiDo();
        const n = estado.artigos.filter((a) => a.revogado && !ad.travado(a)).length;
        const v = await escolher(`O que fazer com os ${n} artigos revogados?`, [
          { label: `Manter os ${n} riscados. Como no Planalto: à vista no acervo, fora do estudo`, value: "riscar" },
          { label: `Não importar os ${n}: não aparecem na Lei Seca`, value: "excluir" },
          { label: `Marcar os ${n} como VIGENTES: só se o texto oficial marcou por engano`, value: "vigente" },
        ]);
        if (!v) return;
        estado.artigos.forEach((a, i) => { if (!a.revogado || ad.travado(a)) return; if (v === "excluir") estado.pv.fora.add(i); else { estado.pv.fora.delete(i); a._dec = v; } });
        rerender();
        corpo.querySelector('[data-action="lei-dec-todos"]')?.focus({ preventScroll: true });
        toast(v === "excluir" ? `Os ${n} revogados não serão importados.` : v === "riscar" ? `Os ${n} revogados entram riscados.` : `Os ${n} revogados entram como vigentes.`, "ok");
      },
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
          estado.norma = r.norma; estado.artigos = r.artigos; estado.revogados = r.revogados; estado.fora = r.fora || [];
          estado.pv = null; estado.etapa = "preview"; rerender();
          toast(`${r.artigos.length} ${r.artigos.length === 1 ? "artigo encontrado" : "artigos encontrados"}. Confira e importe.`, "ok", { grupo: "imp-lei" });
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
      "imp-voltar": () => { estado.etapa = "form"; estado.msg = ""; rerender(); },
      "imp-cancelar": () => fechar(),
      "imp-lista": () => { fechar(); abrirAdicionarIndicacao(app, "lei", "meta"); },
      "imp-gravar": () => {
        const ad = adLeiDo();
        // Só os incluídos e que NÃO estão no acervo (esses ficam como estão). Revogado incluído
        // = «Manter riscado», salvo se marcado «Está vigente».
        const final = pvIncluidos(estado.artigos, estado.pv || novoPv())
          .filter((a) => !ad.travado(a))
          .map((a) => (a.revogado && a._dec === "vigente" ? { ...a, revogado: false } : a));
        if (!final.length) return toast("Nenhum artigo incluído para importar.", "erro");
        const res = store.aceitarLei(final, {
          incluirRevogados: true,
          disciplinaId: estado.form.disciplinaId || null,
          // O que ficou de fora (intervalo ou desmarcado aqui) não volta como «novo» no Conferir atualização.
          fora: (() => { const f = new Set(final.map((a) => a.referencia)); return [...(estado.fora || []), ...estado.artigos.filter((a) => !ad.travado(a) && !f.has(a.referencia)).map((a) => a.referencia)]; })(),
          fonteUrl: estado.aba === "colar" ? null : estado.form.url || null, // texto colado não herda o link de outra lei; guarda a origem p/ "Conferir atualização" depois
        });
        toast(`${res.n} ${res.n === 1 ? "artigo importado" : "artigos importados"}.`, "ok", { grupo: "imp-lei" });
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
      <h3>${icone("check")} ${esc(d.norma || "Lei")}: sem novidades</h3>
      <p class="muted small">Nenhuma diferença entre o texto guardado e a fonte. ${d.semMudanca} ${d.semMudanca === 1 ? "artigo conferido" : "artigos conferidos"}.${d.deFora ? ` ${plural(d.deFora, "artigo que você não tem no acervo ficou", "artigos que você não tem no acervo ficaram")} de fora da conferência.` : ""}</p>
      <div class="form-acoes"><span class="spacer"></span><button class="btn btn-primary" data-action="ca-cancelar">Fechar</button></div>
    </div>`;
    if (!estado.itens) estado.itens = [...d.alterados.map((x) => ({ ...x, grp: "alterados" })), ...d.novos.map((x) => ({ ...x, grp: "novos" })), ...d.revogados.map((x) => ({ ...x, grp: "revogados" }))];
    if (!estado.pv) estado.pv = novoPv();
    return pvHTML(estado.itens, estado.pv, adNovidades(store), { voltar: "ca-voltar", descartar: "ca-cancelar", aceitar: "ca-aplicar" });
  };

  abrirJanelaFluxo({
    titulo: "Conferir atualização (novidade legislativa)",
    tamanho: "md",
    semTelaCheia: true,
    render: (corpo) => {
      corpo.innerHTML = estado.etapa === "preview" ? previewHTML() : formHTML();
      corpo.closest(".mm-modal")?.classList.toggle("mm-modal--pv", !!corpo.querySelector(".pv-shell"));
      corpo.querySelector("#ca-norma")?.addEventListener("change", (e) => {
        estado.form.norma = e.target.value;
        estado.form.url = e.target.selectedOptions[0]?.getAttribute("data-url") || "";
        const u = corpo.querySelector("#ca-url"); if (u) u.value = estado.form.url;
      });
    },
    handlers: ({ rerender, fechar, corpo }) => ({
      ...pvAcoes({ get: () => (estado.etapa === "preview" && estado.itens && estado.pv ? { itens: estado.itens, pv: estado.pv, ad: adNovidades(store) } : null), rerender, corpo }),
      "ca-cancelar": () => fechar(),
      "ca-voltar": () => { estado.etapa = "form"; estado.msg = ""; estado.itens = null; estado.pv = null; rerender(); },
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
          estado.processando = false; estado.diff = d; estado.itens = null; estado.pv = null; estado.etapa = "preview"; rerender();
          // Conferir atualização já é, na prática, conferir vigência: carimba a data de hoje
          // em todos os artigos da norma (o usuário reconsultou a fonte oficial agora).
          try { const any = store.get().indicacoes.find((x) => x.tipo === "lei" && !x.citada && normaDeRef(x.referencia) === estado.form.norma); if (any) store.marcarVigenciaConferida(any.id); } catch {}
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
        const inc = pvIncluidos(estado.itens || [], estado.pv || novoPv());
        const decisoes = {
          alterados: inc.filter((x) => x.grp === "alterados").map((x) => ({ indId: x.indId, texto: x.textoNovo })),
          novos: inc.filter((x) => x.grp === "novos").map((x) => ({ referencia: x.referencia, texto: x.texto, estrutura: x.estrutura || null })),
          revogados: inc.filter((x) => x.grp === "revogados").map((x) => ({ indId: x.indId, acao: "revogar" })),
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

// PQ na revisão em lote (v0.23): referência em destaque, incidência, o item do seu acervo com
// que casou. Sem correspondência = travado (com o motivo), nunca marcado; correspondência por
// parte da referência ou com vários itens pede atenção; abaixo do corte começa de fora.
const CORTES_PQ = [0, 10, 30, 50];
function foraPQ(x, corte) {
  return !x.ids.length || x.incidencia < corte || (x.jaMarcados === x.ids.length && x.ids.length > 0);
}
function adPQ(estado) {
  return {
    singular: "referência", plural: "referências", verbo: "Marcar",
    titulo: (x) => x.ref,
    travado: (x) => (x.ids.length ? "" : "sem correspondência no seu acervo"),
    alertaNaLinha: true,
    atencao: (x) => (!x.ids.length ? "" : x.ids.length > 1 ? `casa com ${x.ids.length} itens` : !x.exato ? "casou por parte da referência" : ""),
    foraInicial: (x) => foraPQ(x, estado.corte),
    grupo: (x) => (x.ids.length ? { chave: "c", rotulo: "Com correspondência no seu acervo", ordem: 0 } : { chave: "s", rotulo: "Sem correspondência (não dá para marcar)", ordem: 1 }),
    resumoGrupo: (incl, todos) => `${todos.length}`,
    legenda: () => `Vem marcado o que tem incidência ≥ ${estado.corte} e ainda não está como mais cai. Confira a correspondência antes de marcar.`,
    ferramentas: () => `<span class="pv-corte"><span class="pv-ferr-rot" id="pq-corte-rot">Marcar a partir de</span><span class="seg pv-seg" role="group" aria-labelledby="pq-corte-rot">${CORTES_PQ.map((c) => `<button type="button" class="${estado.corte === c ? "on" : ""}" data-action="pq-corte" data-v="${c}" aria-pressed="${estado.corte === c}">${c ? `≥ ${c}` : "todas"}</button>`).join("")}</span></span>`,
    rotuloPe: (n, total, incl) => {
      const itens = new Set(incl.flatMap((x) => x.ids)).size;
      return n ? `Marcar ${plural(n, "referência", "referências")} (${plural(itens, "item", "itens")} do acervo)` : "Marcar";
    },
    linha: (x, i, { modo, pv }) => {
      const dentro = !pv.fora.has(i);
      const casou = x.ids.length > 0;
      const motivo = !casou ? "" : x.ids.length > 1 ? `<span class="pv-alerta-tag pv-alerta-linha">${icone("triangle-alert")} Casa com ${x.ids.length} itens: todos serão marcados. Desmarque se não for o caso.</span>` : !x.exato ? `<span class="pv-alerta-tag pv-alerta-linha">${icone("triangle-alert")} Casou por parte da referência: confira se é o mesmo dispositivo.</span>` : "";
      const ja = x.jaMarcados ? `<span class="pv-chip">${x.jaMarcados === x.ids.length ? "já marcado" : `${x.jaMarcados} já marcado${x.jaMarcados > 1 ? "s" : ""}`}</span>` : "";
      return `${pvTexto(`<b>${esc(x.ref)}</b>`, i, modo)}
        <div class="pv-meta"><span class="pv-chip pv-mono">incidência ${x.incidencia}</span>${ja}</div>
        ${casou ? `<p class="pv-ju-efeito">${dentro ? "Marca como mais cai:" : "Não marca:"} ${x.nomes.map((nm) => `<b>${esc(nm)}</b>`).join(", ")}</p>` : `<p class="pv-ju-efeito">Nenhum item seu com essa referência. Cadastre o artigo/tese para poder marcar.</p>`}
        ${motivo}`;
    },
    editor: null,
  };
}

// Janela modal "Marcar Prováveis Questões (PQ)" — IA sugere OU importa estatística →
// lista com checkboxes → aplicar. Render-loop próprio (abrirJanelaFluxo).
export function abrirMarcarPQ(app, tipo, { aba = null } = {}) {
  const { store } = app;
  // Abas (02/12/2026, auditorias): «Sugerir com IA» | «Estatística» (arquivo ou colar).
  // F74 E4: o menu «Incidência ▾» já diz qual aba abrir.
  const estado = { analise: null, corte: 30, sugerindo: false, aba: aba || (store.iaDisponivel() ? "ia" : "est") };
  abrirJanelaFluxo({
    titulo: "Incidência: o que mais cai",
    tamanho: "md",
    semTelaCheia: true,
    render: (corpo, { rerender }) => {
      const revisando = !!(estado.analise && estado.analise.length);
      corpo.closest(".mm-modal")?.classList.toggle("mm-modal--pv", revisando);
      if (revisando) {
        if (!estado.pv || estado.pv.ref !== estado.analise) {
          estado.analise.sort((a, b) => (b.ids.length > 0) - (a.ids.length > 0) || b.incidencia - a.incidencia);
          estado.pv = novoPv(); estado.pv.ref = estado.analise;
        }
        corpo.innerHTML = pvHTML(estado.analise, estado.pv, adPQ(estado), { voltar: "pq-voltar", descartar: "pq-descartar", aceitar: "pq-aplicar" });
        return;
      }
      corpo.innerHTML = pqImportHTML(tipo, estado.corte, estado.sugerindo, estado.analise, estado.aba);
      corpo.querySelectorAll("[data-pq-aba]").forEach((b) => b.addEventListener("click", () => { estado.aba = b.dataset.pqAba; estado.analise = null; rerender(); }));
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
          toast("Texto importado: confira e clique em Analisar.");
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
        } catch (e) { console.error(e); toast(msgErro(e, "A IA não conseguiu concluir agora. Tente de novo em instantes."), "erro"); }
        estado.sugerindo = false; rerender();
      },
      "pq-analisar": () => {
        const texto = corpo.querySelector("#pq-texto")?.value || "";
        if (!texto.trim()) return toast("Cole a estatística de incidência.", "erro");
        estado.analise = store.analisarEstatisticaPQ(texto);
        rerender();
      },
      ...pvAcoes({ get: () => (estado.analise && estado.analise.length && estado.pv ? { itens: estado.analise, pv: estado.pv, ad: adPQ(estado) } : null), rerender, corpo }),
      // O corte refaz a seleção inicial: abaixo dele (ou já marcado, ou sem correspondência) fica de fora.
      "pq-corte": (el) => {
        estado.corte = parseInt(el.getAttribute("data-v"), 10) || 0;
        if (estado.pv) estado.pv.fora = new Set(estado.analise.map((x, i) => (foraPQ(x, estado.corte) ? i : -1)).filter((i) => i >= 0));
        rerender();
        corpo.querySelector(`[data-action="pq-corte"][data-v="${estado.corte}"]`)?.focus({ preventScroll: true });
      },
      "pq-voltar": () => { estado.analise = null; estado.pv = null; rerender(); },
      "pq-descartar": () => fechar(),
      "pq-aplicar": () => {
        // Duas linhas podem apontar o MESMO item («Art. 5º, CF» e «art. 5»): vale a maior incidência.
        const porId = new Map();
        estado.analise.forEach((r, i) => {
          if (estado.pv.fora.has(i) || !r.ids.length) return;
          r.ids.forEach((id) => porId.set(id, Math.max(porId.get(id) ?? -1, r.incidencia)));
        });
        const itens = [...porId].map(([id, incidencia]) => ({ id, incidencia }));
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
    : `<label class="drop-zona u-mb-12" data-tip="Arquivo (.txt/.csv/.pdf) com 'referência ; número' por linha.">${icone("paperclip")}<span><b>Arquivo da estatística</b>: clique ou arraste</span><input type="file" id="pq-file" accept=".txt,.csv,.md,.pdf" hidden /></label>
      <label class="mb-campo">Ou cole: uma por linha, <b>referência ; número</b>
        <textarea id="pq-texto" rows="4" placeholder="art. 37, CF ; 45&#10;Súmula 473 STF ; 30"></textarea></label>
      <button class="btn btn-ghost btn-sm" data-action="pq-analisar">Analisar</button>`;
  return `<div class="card pq-import">
    <div class="seg mb-abas" role="group" aria-label="Como descobrir">${b("ia", "Sugerir com IA")}${b("est", "Estatística (arquivo ou colar)")}</div>
    ${corpoAba}

    ${analise && !analise.length ? `<p class="muted small u-mt-12">Nenhuma referência foi reconhecida. Na importação, use o formato "referência ; número"; na IA, cadastre algumas referências antes.</p>` : ""}
  </div>`;
}


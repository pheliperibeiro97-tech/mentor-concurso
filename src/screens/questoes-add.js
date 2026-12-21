// Widget reutilizável "Adicionar questões", em abas: colar ou arquivo (PDF/.txt/foto,
// inclusive o export do Qconcursos), extrair as que já existem num material, ou prova
// oficial com gabarito definitivo. Gerar com IA fica no Estúdio de geração. Usado no Treino e no setup do Simulado, em DOIS
// formatos: 'mc' (múltipla escolha, padrão) e 'ce' (Certo/Errado). O estado
// {aberto} é mantido pela tela que usa.
import { detectarDadosProva, resumoDadosProva } from "../dados-prova.js";
import { toast, avisoIA, ligarDropZone, pedirNumero, abrirJanelaFluxo , plural, comOcupado, escolherTopico, campoMaterialHTML, ligarCampoMaterial } from "../ui.js";
import { lerArquivoTexto } from "../pdf.js";
import { esc, urlSegura, msgErro } from "../util.js";
import { icone } from "../icones.js";
import { mesclarBancas } from "../bancas.js";
import { abrirSeletorEscopo } from "./seletor-escopo.js";
import { novoPv, pvHTML, pvTexto, pvAcoes, pvIncluidos, pvSalvarEdicao } from "../revisao-lote.js";

const ehCE = (formato) => formato === "ce";

export function addQuestoesBotaoHTML(aberto, formato) {
  // Sempre "Adicionar…": o fluxo virou JANELA MODAL (tem o próprio fechar). O rótulo
  // "Fechar" era do antigo painel inline e ficava preso quando o modal fechava pelo X.
  // O rótulo acompanha o FORMATO da tela. Antes era fixo em "Adicionar questões": na tela de
  // Questões C/E ele aparecia ao lado do CTA "Adicionar itens C/E" do estado vazio — dois
  // botões com nomes diferentes disparando a MESMA ação e abrindo a MESMA janela.
  const rotulo = formato === "ce" ? "Adicionar itens C/E" : "Adicionar questões";
  return `<button class="btn btn-add btn-sm" data-action="toggle-addq" data-tip-pos="cima-esq" data-tip="Digite ou cole, importe um arquivo, extraia do material ou gere com IA.">${rotulo}</button>`;
}

export function addQuestoesPanelHTML(st, estado, formato) {
  const aberto = estado && estado.aberto;
  if (!aberto) return "";
  const ce = ehCE(formato);
  prepararRevisaoQ(estado);
  if (estado.preview) return qPreviewHTML(estado, ce, st);
  const vinc = estado.vincularTop || "";
  const opcoesVincular =
    `<option value="">Sem tópico</option>` +
    st.topicos.map((t) => `<option value="${t.id}" ${vinc === t.id ? "selected" : ""}>${esc(nomeTopico(st, t))}</option>`).join("");
  const vincTopico = vinc && st.topicos.find((t) => t.id === vinc);
  const opcoesDocs = campoMaterialHTML(st, { id: "q-add-doc", vazio: "escolher material", incluirVazio: false });
  const temDocs = !!st.documentos.length;

  const ajuda = ce
    ? `<details class="ed-ajuda"><summary>Como o app separa</summary>
        <ul class="u-m-0">
          <li>Importe/traga um PDF ou texto: o app extrai os itens, o gabarito (Certo/Errado) e os dados (referência, assunto, banca, ano, órgão).</li>
          <li>À mão: <b>um item por linha</b>, campos separados por <b>|</b>: <i>afirmação | C ou E | justificativa</i>.</li>
          <li>Você revisa cada item antes de adicionar.</li>
        </ul>
      </details>`
    : `<details class="ed-ajuda"><summary>Como o app separa</summary>
        <ul class="u-m-0">
          <li>Importe/traga um PDF ou texto: o app extrai as questões, o gabarito e os dados (referência, assunto, banca, ano, órgão).</li>
          <li>À mão: <b>uma questão por linha</b>, campos separados por <b>|</b>: <i>enunciado | alternativas</i>. Marque a correta com <b>*</b>; código opcional com <b>ref:</b>.</li>
          <li>Você revisa cada questão antes de adicionar.</li>
        </ul>
      </details>`;
  const exemplo = ce
    ? `O ato administrativo goza de presunção de legitimidade | C | É um de seus atributos.
Servidor em estágio probatório não pode ser exonerado | E | Pode, se reprovado na avaliação.`
    : `São atributos do ato, EXCETO: | Presunção | Imperatividade | Autoexecutoriedade | *Onerosidade | ref: Q123456
Prazo da apelação? | *15 dias úteis | 5 dias | 10 dias`;
  const placeholder = `Ex.:\n${exemplo}`;

  // Abas (02/12/2026, auditorias): uma forma de trazer por vez. Gerar questões NOVAS com IA
  // não mora aqui — tem botão próprio (Estúdio de geração); aqui só um atalho discreto.
  const aba = estado.abaAdd || (estado.provaRevisao ? "prova" : "colar");
  // Revisão da prova: ocupa a janela inteira (sem as abas de entrada), como a das questões.
  if (aba === "prova" && estado.provaRevisao) return provaImportHTML(st, estado);
  const bAba = (v, rot) => `<button type="button" data-q-aba="${v}" class="${aba === v ? "on" : ""}" aria-pressed="${aba === v}">${rot}</button>`;
  const abas = `<div class="seg mb-abas" role="group" aria-label="De onde vêm">${bAba("colar", "Colar ou arquivo")}${temDocs ? bAba("material", "De um material") : ""}${bAba("prova", "Prova oficial")}</div>`;
  const linhaTopico = `<div class="cfg-resumo q-top-linha">${icone("tag")} Vincular ao tópico
      <select id="q-add-top" hidden aria-hidden="true" tabindex="-1">${opcoesVincular}</select>
      <button type="button" id="q-add-top-btn" class="rsx-topsel-btn"><span class="rsx-topsel-txt">${vincTopico ? esc(nomeTopico(st, vincTopico)) : "sem tópico"}</span>${icone("chevron-down")}</button></div>`;
  const atalhoIA = `<p class="muted small u-mt-12 u-m-0">Quer ${ce ? "itens novos, criados" : "questões novas, criadas"} pela IA? <button type="button" class="lnk" data-action="gerar-escopo">Gerar com IA</button></p>`;

  let corpo;
  if (aba === "prova") corpo = provaImportHTML(st, estado);
  else if (aba === "material" && temDocs) {
    corpo = `<p class="muted small u-m-0 u-mb-12">Puxa ${ce ? "os itens C/E" : "as questões"} que <b>já existem</b> numa aula ou apostila de Materiais. Não inventa.</p>
      <div class="add-via-linha"><div class="inline" style="flex:1; min-width:200px">Material ${opcoesDocs}</div></div>
      ${linhaTopico}
      <div class="form-acoes">
        <button class="btn btn-ghost" data-action="cancelar-addq">Cancelar</button>
        <button class="btn btn-primary" data-action="extrair-doc">${icone("clipboard-list")} Extrair e revisar</button>
      </div>${atalhoIA}`;
  } else {
    corpo = `<label class="drop-zona" data-tip="PDF (inclusive o exportado do Qconcursos), .txt ou foto.">${icone("paperclip")}<span><b>PDF, .txt ou foto</b>: clique ou arraste</span>
        <input id="q-add-file" type="file" accept=".pdf,.txt,.md,.jpg,.jpeg,.png,.webp,application/pdf,text/plain,image/jpeg,image/png,image/webp" hidden /></label>
      <label class="mb-campo u-mt-12">Ou cole ${ce ? "os itens" : "as questões"}
        <textarea id="q-add-texto" rows="5" placeholder="${esc(placeholder)}">${esc(estado.textoSalvo || "")}</textarea></label>
      ${ajuda}
      ${linhaTopico}
      <div class="form-acoes">
        <button class="btn btn-ghost" data-action="cancelar-addq">Cancelar</button>
        <button class="btn btn-primary" data-action="adicionar-questoes" ${estado.processando ? "disabled" : ""}>${estado.processando ? "Processando…" : "Revisar"}</button>
      </div>${atalhoIA}`;
  }
  return `<div class="form-questao">${abas}${corpo}</div>`;
}

// REVISÃO das questões antes de adicionar (v0.21 — kit src/revisao-lote.js). Leitura primeiro:
// enunciado como texto, tópico e origem como etiquetas; a RESPOSTA continua oculta (não estraga
// a prática) atrás de «Ver gabarito». Cada questão tem «incluir» (aceitar só uma parte), o modo
// «uma a uma» para conferir em sequência, e ✎ abre a edição só daquela questão. Questão sem
// gabarito mostra as alternativas para marcar a correta com 1 clique.
const LETRA = (ai) => String.fromCharCode(65 + ai);

// O Qconcursos manda o órgão como «ADM&TEC - 2018 - Prefeitura de X - Cargo»: banca e ano já
// estão na etiqueta ao lado, então saem do começo (sem mexer no dado gravado).
function orgaoSemRepetir(q) {
  let o = String(q.orgao || "").trim();
  for (const parte of [q.banca, q.ano]) {
    const p = String(parte || "").trim();
    if (p && o.toLowerCase().startsWith(p.toLowerCase())) o = o.slice(p.length).replace(/^\s*[-–—·|]\s*/, "");
  }
  return o;
}

function seloTopicoHTML(q) {
  const sug = q.topicoSugerido || "";
  const cur = q.topicoId || "";
  if (!sug || !cur) return "";
  return cur === sug
    ? `<span class="mini-tag q-top-selo" data-tip="Sugerido pelo assunto: confira.">sugerido</span>`
    : `<span class="mini-tag q-top-selo foco-selo-voce" data-tip="Você escolheu este tópico.">sua escolha</span>`;
}

function adQuestoes(ce, st) {
  const nomeTop = (id) => { const t = id && st.topicos.find((x) => x.id === id); return t ? nomeTopico(st, t) : ""; };
  const linha = (q, i, { modo, espiado }) => {
    const enun = (q.enunciado || "").trim();
    const alts = q.alternativas || [];
    const nome = nomeTop(q.topicoId);
    const topico = st.topicos.length
      ? `<button type="button" class="pv-chip pv-chip-acao${nome ? "" : " is-vazio"}" data-action="q-topico" data-i="${i}" data-tip="Trocar o tópico desta ${ce ? "afirmação" : "questão"}">${icone("tag")} ${nome ? esc(nome) : "Sem tópico"}</button>${seloTopicoHTML(q)}`
      : "";
    const origem = [
      q.referencia ? `<span class="pv-chip pv-mono">${esc(q.referencia)}</span>` : "",
      q.banca || q.ano ? `<span class="pv-chip">${esc([q.banca, q.ano].filter(Boolean).join(" · "))}</span>` : "",
      orgaoSemRepetir(q) ? `<span class="pv-chip">${esc(orgaoSemRepetir(q))}</span>` : "",
    ].join("");
    let resposta = "";
    if (!ce && q.gabarito == null && alts.filter((a) => (a || "").trim()).length >= 2) {
      // Sem gabarito: a correção é a própria escolha — mostra as alternativas para marcar.
      resposta = `<div class="pv-fix">
          <p class="pv-fix-tit">${icone("triangle-alert")} Sem gabarito. Qual é a correta?</p>
          <div class="pv-alts-marcar">${alts.map((a, ai) => (a || "").trim() ? `<button type="button" class="pv-alt-btn" data-action="q-marcar" data-i="${i}" data-a="${ai}"><b>${LETRA(ai)}</b> ${esc(a)}</button>` : "").join("")}</div>
        </div>`;
    } else if (!ce) {
      // No «uma a uma» as alternativas aparecem (sem marcar a certa); na lista ficam recolhidas.
      const lista = (comCerta) => `<ol class="pv-alts">${alts.map((a, ai) => `<li class="${comCerta && ai === q.gabarito ? "is-certa" : ""}"><b>${LETRA(ai)}</b> <span>${esc(a || "")}</span>${comCerta && ai === q.gabarito ? ` ${icone("check")}` : ""}</li>`).join("")}</ol>`;
      const ver = `<button type="button" class="pv-espiar" data-action="pv-espiar" data-i="${i}" aria-expanded="${espiado}">${icone(espiado ? "eye-off" : "eye")} ${espiado ? "Ocultar gabarito" : modo === "uma" ? "Ver gabarito" : "Ver alternativas e gabarito"}</button>`;
      resposta = modo === "uma" || espiado ? `${lista(espiado)}${ver}` : ver;
    } else {
      const ver = `<button type="button" class="pv-espiar" data-action="pv-espiar" data-i="${i}" aria-expanded="${espiado}">${icone(espiado ? "eye-off" : "eye")} ${espiado ? "Ocultar gabarito" : "Ver gabarito"}</button>`;
      resposta = espiado
        ? `<div class="pv-gab-ce"><span class="pv-chip ${q.certo ? "is-certo" : "is-errado"}">${q.certo ? "Certo" : "Errado"}</span>${q.justificativa ? `<span class="pv-just">${esc(q.justificativa)}</span>` : ""}</div>${ver}`
        : ver;
    }
    return `${pvTexto(enun ? esc(enun) : `<span class="pv-muted">(${ce ? "sem afirmação" : "sem enunciado"})</span>`, i, modo)}
      ${topico || origem ? `<div class="pv-meta">${topico}${origem}</div>` : ""}
      ${resposta}`;
  };
  const editor = (q, i) => {
    const campo = (k, rot, v, cls = "") => `<label class="pv-campo ${cls}"><span>${rot}</span><input class="pv-inp" data-k="${k}" value="${esc(v || "")}" /></label>`;
    // Origem recolhida: raramente se corrige, e 5 campos vazios abertos voltariam a ser formulário.
    const resumoOrigem = [q.referencia, q.banca, q.ano, q.orgao].filter(Boolean).join(" · ") || "referência, banca, ano, órgão";
    const origem = `<details class="pv-origem-ed"><summary>${icone("chevron-right")} Origem <span class="pv-muted">: ${esc(resumoOrigem)}</span></summary><div class="pv-grid">
        ${campo("referencia", "Referência", q.referencia)}${campo("banca", "Banca", q.banca)}${campo("ano", "Ano", q.ano, "is-curto")}
        ${campo("orgao", "Órgão / prova", q.orgao)}${campo("assunto", "Assunto", q.assunto, "is-largo")}
      </div></details>`;
    if (ce) {
      return `<label class="pv-campo"><span>Afirmação</span><textarea class="pv-inp" data-k="enunciado" rows="3">${esc(q.enunciado || "")}</textarea></label>
        <div class="pv-campo"><span>Gabarito</span><div class="seg pv-seg" role="group" aria-label="Gabarito">
          <button type="button" class="${q.certo ? "on" : ""}" data-ce="C" aria-pressed="${!!q.certo}">Certo</button>
          <button type="button" class="${!q.certo ? "on" : ""}" data-ce="E" aria-pressed="${!q.certo}">Errado</button></div></div>
        <label class="pv-campo"><span>Justificativa (opcional)</span><textarea class="pv-inp" data-k="justificativa" rows="2">${esc(q.justificativa || "")}</textarea></label>
        ${origem}`;
    }
    const alts = (q.alternativas || []).length ? q.alternativas : ["", ""];
    return `<label class="pv-campo"><span>Enunciado</span><textarea class="pv-inp" data-k="enunciado" rows="4">${esc(q.enunciado || "")}</textarea></label>
      <div class="pv-campo"><span>Alternativas <em class="pv-muted">: toque na letra da correta</em></span>
        <ul class="pv-alts-ed">${alts.map((a, ai) => `<li><button type="button" class="pv-letra${ai === q.gabarito ? " on" : ""}" data-gab="${ai}" aria-pressed="${ai === q.gabarito}" aria-label="Marcar ${LETRA(ai)} como correta">${LETRA(ai)}</button><input class="pv-inp" data-k="alt" value="${esc(a || "")}" /></li>`).join("")}</ul>
      </div>
      ${origem}`;
  };
  const lerEditor = (el, q) => {
    const v = (k) => el.querySelector(`[data-k="${k}"]`)?.value ?? "";
    q.enunciado = v("enunciado");
    for (const k of ["referencia", "banca", "ano", "orgao", "assunto"]) q[k] = v(k).trim() || null;
    if (ce) {
      q.certo = (el.querySelector("[data-ce].on")?.dataset.ce || (q.certo ? "C" : "E")) === "C";
      q.justificativa = v("justificativa");
    } else {
      q.alternativas = [...el.querySelectorAll('[data-k="alt"]')].map((x) => x.value);
      const on = el.querySelector("[data-gab].on");
      q.gabarito = on ? +on.dataset.gab : null; // nenhuma marcada = «não sei», não «é a A»
    }
  };
  return {
    singular: ce ? "item" : "questão",
    plural: ce ? "itens" : "questões",
    masc: ce,
    verbo: "Adicionar",
    // «Qual é a correta?» já está na linha quando falta só o gabarito; os outros motivos o kit escreve.
    alertaNaLinha: (q) => !ce && q.gabarito == null && (q.alternativas || []).filter((x) => (x || "").trim()).length >= 2 && !!(q.enunciado || "").trim(),
    titulo: (q) => q.enunciado,
    atencao: (q) => {
      if (!(q.enunciado || "").trim()) return ce ? "Sem afirmação" : "Sem enunciado";
      if (ce) return "";
      if ((q.alternativas || []).filter((a) => (a || "").trim()).length < 2) return "Menos de 2 alternativas";
      if (q.gabarito == null) return "Sem gabarito";
      return "";
    },
    linha,
    editor,
    lerEditor,
    ferramentas: () => st.topicos.length ? `<button type="button" class="lnk pv-lnk" data-action="q-topico-todas">${icone("tag")} Tópico para ${ce ? "todos" : "todas"}</button>` : "",
  };
}

// A prova oficial: só incluir/deixar de fora e conferir (o gabarito é o OFICIAL; não se edita aqui).
function adProva() {
  return {
    singular: "questão",
    plural: "questões",
    verbo: "Importar",
    titulo: (q) => q.enunciado,
    numero: (q, i) => (Number.isInteger(q.numero) ? q.numero : i + 1),
    atencao: (q) => (q.semGabarito ? "Sem gabarito oficial" : ""),
    linha: (q, i, { modo }) => {
      const enun = (q.enunciado || "").replace(/\s+/g, " ").trim();
      const alts = q.alternativas || [];
      const tags = (q.anulada ? `<span class="pv-chip is-anulada">anulada</span>` : "") +
        (!q.anulada && !q.semGabarito ? `<span class="pv-chip pv-muted">${icone("check")} gabarito oficial aplicado</span>` : "");
      return `${pvTexto(enun ? esc(enun) : `<span class="pv-muted">(sem enunciado)</span>`, i, modo)}
        ${tags ? `<div class="pv-meta">${tags}</div>` : ""}
        ${modo === "uma" && alts.length ? `<ol class="pv-alts">${alts.map((a, ai) => `<li><b>${LETRA(ai)}</b> <span>${esc(a || "")}</span></li>`).join("")}</ol>` : ""}`;
    },
    editor: null,
  };
}

// Liga os botões do editor aberto (letra da correta, Certo/Errado): só alternam a marca, sem
// re-render (o que foi digitado fica onde está; lerEditor lê na hora de concluir).
function ligarEditorQ(corpo) {
  corpo.querySelectorAll(".pv-editor").forEach((ed) => {
    ed.addEventListener("click", (e) => {
      const b = e.target.closest("[data-gab], [data-ce]");
      if (!b) return;
      const sel = b.dataset.gab !== undefined ? "[data-gab]" : "[data-ce]";
      // Clicar sempre MARCA (não desmarca): desmarcar a correta por engano deixaria a questão
      // sem gabarito e barraria o «Adicionar» sem motivo aparente.
      ed.querySelectorAll(sel).forEach((x) => { x.classList.remove("on"); x.setAttribute("aria-pressed", "false"); });
      b.classList.add("on");
      b.setAttribute("aria-pressed", "true");
    });
  });
}

// Prepara o estado da revisão na 1ª vez que o preview aparece: o «sugerido» do tópico é a
// sugestão ORIGINAL (guardada uma vez), para o selo virar «sua escolha» quando você trocar.
function prepararRevisaoQ(estado) {
  if (estado.preview && !estado.pv) {
    for (const q of estado.preview) if (q.topicoSugerido === undefined) q.topicoSugerido = q.topicoId || "";
    estado.pv = novoPv();
  }
  if (estado.provaRevisao && !estado.pvProva) estado.pvProva = novoPv();
}

function qPreviewHTML(estado, ce, st) {
  return pvHTML(estado.preview, estado.pv, adQuestoes(ce, st), { voltar: "voltar-q", descartar: "descartar-q", aceitar: "aceitar-q" });
}

// ---- Importar prova anterior (provas oficiais que o usuário baixa do site da banca) ----
// Aba «Prova oficial» do widget: cola o texto da prova + o gabarito + a referência; a IA
// extrai as questões e o GABARITO é o OFICIAL (selo ), com tela de revisão antes de
// confirmar. O transitório (form e revisão) vive no `estado` da tela (persiste no render).
function provaImportHTML(st, estado) {
  const pf = estado.provaForm || {};
  const rev = estado.provaRevisao;
  const lista = mesclarBancas(st.bancas || []);
  const dataOpts = lista.map((b) => `<option value="${esc(b.nome)}"></option>`).join("");
  const sites = lista.filter((b) => b.siteOficial);
  const opcoesVincular =
    `<option value="">Sem tópico</option>` +
    st.topicos.map((t) => `<option value="${t.id}" ${pf.topicoId === t.id ? "selected" : ""}>${esc(nomeTopico(st, t))}</option>`).join("");

  if (rev) return pvHTML(rev.questoes || [], estado.pvProva || (estado.pvProva = novoPv()), adProva(), { voltar: "prova-voltar", descartar: "descartar-q", aceitar: "prova-confirmar" });
  const corpo = `
      <p class="muted small u-m-0 u-mb-8">A IA extrai as questões da prova e aplica o <b>gabarito oficial</b> (selo definitivo).</p>
      <div class="prova-campo">
        <div class="prova-campo-tit"><b>Prova</b>
          <label class="btn btn-ghost btn-sm btn-file" data-tip="PDF, .txt ou FOTO da prova (a IA lê imagem escaneada).">${icone("paperclip")} Importar arquivo<input id="prova-file" type="file" accept=".pdf,.txt,.md,.jpg,.jpeg,.png,.webp,application/pdf,text/plain,image/jpeg,image/png,image/webp" hidden /></label>
        </div>
        <textarea id="prova-texto" rows="5" placeholder="Enunciados e alternativas da prova…">${esc(pf.textoProva || "")}</textarea>
      </div>
      <div class="prova-campo">
        <div class="prova-campo-tit"><b>Gabarito definitivo</b>
          <label class="btn btn-ghost btn-sm btn-file" data-tip="PDF, .txt ou FOTO do gabarito.">${icone("paperclip")} Importar arquivo<input id="gab-file" type="file" accept=".pdf,.txt,.md,.jpg,.jpeg,.png,.webp,application/pdf,text/plain,image/jpeg,image/png,image/webp" hidden /></label>
        </div>
        <textarea id="gab-texto" rows="3" placeholder="1-A  2-C  3-E …  ·  Cebraspe: 1-C  2-E …">${esc(pf.textoGabarito || "")}</textarea>
      </div>
      <details class="ed-ajuda">
        <summary>Dados da prova e vínculo (opcional)</summary>
        <div class="ed-ajuda-corpo">
          <div class="form-row">
            <label class="u-grow">Banca <input id="prova-banca" list="prova-bancas-list" value="${esc(pf.banca || "")}" placeholder="Ex.: VUNESP" /></label>
            <label style="width:90px">Ano <input id="prova-ano" value="${esc(pf.ano || "")}" placeholder="2024" /></label>
            <label class="u-grow">Órgão <input id="prova-orgao" value="${esc(pf.orgao || "")}" placeholder="Ex.: TJSP" /></label>
          </div>
          <datalist id="prova-bancas-list">${dataOpts}</datalist>
          <div class="form-row">
            <label class="u-grow">Cargo <input id="prova-cargo" value="${esc(pf.cargo || "")}" placeholder="Ex.: Escrevente" /></label>
            <label class="u-grow-2">URL (opcional) <input id="prova-url" value="${esc(pf.url || "")}" placeholder="https://..." /></label>
            <label>Formato
              <select id="prova-formato">
                <option value="mc" ${pf.formato !== "ce" ? "selected" : ""}>Múltipla escolha</option>
                <option value="ce" ${pf.formato === "ce" ? "selected" : ""}>Certo/Errado</option>
              </select>
            </label>
          </div>
          <div class="inline">Vincular ao tópico
            <select id="prova-topico" hidden aria-hidden="true" tabindex="-1">${opcoesVincular}</select>
            <button type="button" id="prova-topico-btn" class="rsx-topsel-btn"><span class="rsx-topsel-txt">${pf.topicoId && st.topicos.find((t) => t.id === pf.topicoId) ? esc(nomeTopico(st, st.topicos.find((t) => t.id === pf.topicoId))) : "sem tópico"}</span>${icone("chevron-down")}</button>
          </div>
          ${sites.length ? `<div class="muted small u-mt-8">Baixar no site da banca: ${sites.map((b) => `<a href="${esc(urlSegura(b.siteOficial) || "#")}" target="_blank" rel="noopener">${esc(b.nome)}</a>`).join(" · ")}</div>` : ""}
        </div>
      </details>
      <div class="form-acoes">
        <button class="btn btn-ghost" data-action="cancelar-addq">Cancelar</button>
        <button class="btn btn-primary" data-action="prova-extrair">Extrair e revisar</button>
      </div>`;

  return `<div class="prova-aba">${corpo}</div>`;
}

// Liga o upload de arquivo do painel (chamar após o render). Wira o import normal e os
// dois arquivos do sub-fluxo de prova (prova e gabarito) — cada um joga o texto lido na
// sua textarea correspondente.
export function ligarAddQuestoesArquivo(root, app, formato) {
  const ce = ehCE(formato);
  // comOcr: arquivos de prova/gabarito tentam OCR (Visão) quando o PDF é escaneado e há
  // IA conectada; o import normal de questões fica só com o texto selecionável.
  const wire = (inputSel, areaSel, comOcr, contexto) => {
    const inp = root.querySelector(inputSel);
    if (!inp) return;
    ligarDropZone(inp);
    const status = document.createElement("span");
    status.className = "import-status";
    (inp.closest("label") || inp).insertAdjacentElement("afterend", status);
    inp.addEventListener("change", async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const area = root.querySelector(areaSel);
      const ehPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name || "");
      const ehImg = (f.type || "").startsWith("image/");
      const comIA = app.store.iaDisponivel() && (ehPdf || ehImg);
      status.className = "import-status lendo";
      status.innerHTML = `<span class="import-spin">${icone("refresh-cw")}</span> <span class="import-nome"></span>`;
      const setNome = (t) => { const n = status.querySelector(".import-nome"); if (n) n.textContent = t; };
      setNome(`${f.name}: lendo${comIA ? " com a IA" : ""}…`);
      try {
        const texto = comOcr && app
          ? await app.store.lerArquivoComOcr(f, (msg) => setNome(msg), contexto)
          : await lerArquivoTexto(f, app.store.get().config, contexto);
        if (area) area.value = texto;
        const linhas = (texto || "").split(/\r?\n/).filter((l) => l.trim()).length;
        status.className = texto.trim() ? "import-status ok" : "import-status erro";
        status.innerHTML = texto.trim() ? `${icone("check")} ${esc(f.name)}: carregado (${linhas} linha${linhas === 1 ? "" : "s"})` : `${esc(f.name)}: sem texto reconhecido. Cole manualmente.`;
      } catch (err) {
        console.error(err);
        status.className = "import-status erro";
        status.innerHTML = err && err.code === "PDF_PROTEGIDO" ? "PDF protegido: cole o texto." : `${icone("x")} ${esc(f.name)}: não consegui ler. Cole manualmente.`;
      }
    });
  };
  wire("#q-add-file", "#q-add-texto", false,
    "questões de concurso (export de banca/Qconcursos). TRANSCREVA FIELMENTE o conteúdo, preservando TUDO: o código " +
    "da questão (ex.: Q4037745), a disciplina e o assunto (linha com '>' ou 'Assunto:'), banca, ano, órgão, o enunciado " +
    "completo, as alternativas na ordem, e o BLOCO DE RESPOSTAS/GABARITO (ex.: 'Respostas 1:B 2:A...') se houver. NÃO resolva, " +
    "NÃO reformate, NÃO invente; apenas transcreva o texto legível. IGNORE propaganda, marca d'água do site e os blocos " +
    "'Resumo relacionado' (textos de divulgação entre as questões).");
  wire("#prova-file", "#prova-texto", true, "as QUESTÕES de uma prova de concurso: o enunciado e as alternativas de cada questão, na ordem, com a numeração (sem o gabarito de respostas)");
  wire("#gab-file", "#gab-texto", true, "o GABARITO de uma prova: a lista de respostas corretas por número de questão (ex.: 1-A, 2-C, 3-E...), apenas o mapa de respostas");
}

// Handler do botão: abre a JANELA modal de adicionar (substitui o painel inline).
// `estado` = objeto de estado do widget mantido pela tela-pai. `formato` = 'mc' | 'ce'.
export function addQuestoesHandlers(root, app, estado, formato, opcoes = {}) {
  return {
    "toggle-addq": () => abrirAddQuestoes(app, estado, formato, opcoes),
  };
}

// Janela modal "Adicionar questões / itens C/E" — fluxo stateful com render-loop próprio
// (abrirJanelaFluxo). Reusa addQuestoesPanelHTML/qPreviewHTML/provaImportHTML; lê o preview
// e a revisão (src/revisao-lote.js), cujo estado fica em memória (estado.preview + estado.pv).
// Preenche banca/ano/órgão/cargo/formato com o que está escrito no topo da prova colada, e mostra
// o que detectou. Só toca em campo VAZIO ou que ele mesmo preencheu (data-auto): o que o usuário
// digitou não é sobrescrito.
function ligarDeteccaoProva(corpo) {
  const ta = corpo.querySelector("#prova-texto");
  if (!ta) return;
  let aviso = corpo.querySelector("[data-prova-detectado]");
  if (!aviso) {
    aviso = document.createElement("p");
    aviso.className = "muted small u-m-0";
    aviso.dataset.provaDetectado = "1";
    ta.insertAdjacentElement("afterend", aviso);
  }
  const campos = { banca: "#prova-banca", ano: "#prova-ano", orgao: "#prova-orgao", cargo: "#prova-cargo", formato: "#prova-formato" };
  for (const sel of Object.values(campos)) {
    const el = corpo.querySelector(sel);
    if (el) el.addEventListener("input", () => { delete el.dataset.auto; }); // digitou: é do usuário
  }
  const aplicar = () => {
    const d = detectarDadosProva(ta.value);
    for (const [k, sel] of Object.entries(campos)) {
      const el = corpo.querySelector(sel);
      if (!el || !d[k]) continue;
      const vazio = !el.value || (k === "formato" && el.value === "mc" && !el.dataset.mexido);
      if (vazio || el.dataset.auto) { el.value = d[k]; el.dataset.auto = "1"; }
    }
    const r = resumoDadosProva(d);
    aviso.textContent = r ? `Detectei no cabeçalho: ${r}. Confira em Dados da prova e vínculo.` : "";
  };
  corpo.querySelector("#prova-formato")?.addEventListener("change", (e) => { e.target.dataset.mexido = "1"; delete e.target.dataset.auto; });
  let espera = null;
  ta.addEventListener("input", () => { clearTimeout(espera); espera = setTimeout(aplicar, 400); });
  if (ta.value.trim()) aplicar();
}

export function abrirAddQuestoes(app, estado, formato, opcoes = {}) {
  const { store } = app;
  const ce = ehCE(formato);
  estado.aberto = true; // addQuestoesPanelHTML só renderiza com aberto=true
  abrirJanelaFluxo({
    titulo: ce ? "Adicionar itens Certo/Errado" : "Adicionar questões",
    tamanho: "md",
    semTelaCheia: true,
    render: (corpo, { rerender }) => {
      const st = store.get();
      corpo.innerHTML = addQuestoesPanelHTML(st, estado, formato);
      corpo.querySelectorAll("[data-q-aba]").forEach((b) => b.addEventListener("click", () => {
        const ta = corpo.querySelector("#q-add-texto");
        if (ta) estado.textoSalvo = ta.value;
        estado.abaAdd = b.dataset.qAba;
        rerender();
      }));
      ligarAddQuestoesArquivo(corpo, app, formato); // wira #q-add-file, #prova-file, #gab-file (no corpo)
      ligarEditorQ(corpo); // letra da correta / Certo-Errado no item em edição
      // A revisão pede mais largura que a entrada (lê-se enunciado e alternativas).
      corpo.closest(".mm-modal")?.classList.toggle("mm-modal--pv", !!corpo.querySelector(".pv-shell"));
      ligarDeteccaoProva(corpo); // banca, ano, órgão, cargo e formato lidos do cabeçalho da prova
      // Persiste o "Vincular todas ao tópico" no estado do fluxo, para sobreviver a re-renders
      // (ex.: abrir/fechar seções) e ser aplicado a cada questão ao revisar. O <select> real
      // fica oculto; o botão abre o seletor agrupado/pesquisável (escolherTopico) — evita a
      // lista flat de centenas de tópicos que estourava a linha.
      const topSel = corpo.querySelector("#q-add-top");
      topSel?.addEventListener("change", (e) => { estado.vincularTop = e.target.value || ""; });
      ligarCampoMaterial(corpo, st, { id: "q-add-doc", msg: "Extrair de qual material?", incluirVazio: false });
      corpo.querySelector("#q-add-top-btn")?.addEventListener("click", async () => {
        const escolhido = await escolherTopico(st, "Vincular todas ao tópico", { atual: topSel.value });
        if (escolhido === null) return;
        topSel.value = escolhido;
        const t = escolhido && st.topicos.find((x) => x.id === escolhido);
        corpo.querySelector("#q-add-top-btn .rsx-topsel-txt").textContent = t ? nomeTopico(st, t) : "sem tópico";
        topSel.dispatchEvent(new Event("change"));
      });
      const provaTopSel = corpo.querySelector("#prova-topico");
      corpo.querySelector("#prova-topico-btn")?.addEventListener("click", async () => {
        const escolhido = await escolherTopico(st, "Vincular ao tópico", { atual: provaTopSel.value });
        if (escolhido === null) return;
        provaTopSel.value = escolhido;
        const t = escolhido && st.topicos.find((x) => x.id === escolhido);
        corpo.querySelector("#prova-topico-btn .rsx-topsel-txt").textContent = t ? nomeTopico(st, t) : "sem tópico";
      });
    },
    handlers: ({ rerender, fechar, corpo }) => {
      // Fecha a janela e zera o transitório do fluxo.
      const cerrar = () => {
        estado.aberto = false;
        estado.preview = null;
        estado.textoSalvo = "";
        estado.vincularTop = "";
        estado.processando = false;
        estado.provaAberto = false;
        estado.provaForm = null;
        estado.provaRevisao = null;
        estado.pv = null;
        estado.pvProva = null;
        estado.abaAdd = null;
        fechar();
      };
      // Qual revisão está na tela (questões coladas/extraídas ou a prova oficial).
      const revisaoAtual = () => {
        if (estado.preview && estado.pv) return { itens: estado.preview, pv: estado.pv, ad: adQuestoes(ce, store.get()) };
        if (estado.provaRevisao && estado.pvProva) return { itens: estado.provaRevisao.questoes || [], pv: estado.pvProva, ad: adProva() };
        return null;
      };
      const salvarEdicao = () => { const r = revisaoAtual(); if (r) pvSalvarEdicao(corpo, r.itens, r.pv, r.ad); };
      const trocarTopico = async (titulo, alvos) => {
        salvarEdicao();
        const st = store.get();
        const escolhido = await escolherTopico(st, titulo, { atual: alvos.length === 1 ? alvos[0].topicoId || "" : "" });
        if (escolhido === null) return;
        for (const q of alvos) q.topicoId = escolhido || null;
        rerender();
      };
      return {
        ...pvAcoes({ get: revisaoAtual, rerender, corpo }),
        "q-topico": (el) => { const q = estado.preview && estado.preview[+el.dataset.i]; if (q) trocarTopico(ce ? "Tópico deste item" : "Tópico desta questão", [q]); },
        "q-topico-todas": () => {
          if (!estado.preview) return;
          const alvos = pvIncluidos(estado.preview, estado.pv);
          if (alvos.length) trocarTopico(`Tópico para ${plural(alvos.length, ce ? "o item incluído" : "a questão incluída", ce ? "os itens incluídos" : "as questões incluídas")}`, alvos);
        },
        "q-marcar": (el) => {
          const q = estado.preview && estado.preview[+el.dataset.i];
          if (!q) return;
          salvarEdicao();
          q.gabarito = +el.dataset.a;
          rerender();
        },
        "cancelar-addq": () => cerrar(),
        // "Revisar": parseia e abre o PREVIEW editável (resposta oculta), sem gravar ainda.
        // Determinístico p/ texto `|`; PDF de banca → extração rica por IA (ref/assunto/banca/ano/órgão + gabarito final).
        "adicionar-questoes": async () => {
          const texto = corpo.querySelector("#q-add-texto").value;
          const top = estado.vincularTop || corpo.querySelector("#q-add-top").value || null;
          if (!texto.trim()) return toast(ce ? "Adicione ao menos um item." : "Adicione ao menos uma questão.", "erro");
          estado.processando = true;
          rerender();
          let itens = [];
          try {
            itens = ce ? await store.prepararQuestoesCEAuto(texto) : await store.prepararQuestoesAuto(texto, "mc");
          } catch (e) {
            console.error(e);
            estado.processando = false;
            rerender();
            return toast(`A IA está indisponível no momento (tente de novo em instantes). Sem IA, use o formato com "|".`, "erro");
          }
          estado.processando = false;
          if (!itens.length) { rerender(); return toast(ce ? "Nada reconhecido. Use 'afirmação | C ou E | justificativa' por linha." : "Nada reconhecido. Use 'enunciado | alt | *correta' por linha.", "erro"); }
          // Sugere o tópico pelo assunto (você confere no preview). Só quando o item não trouxe tópico.
          for (const it of itens) {
            if (it.topicoId === undefined && (it.assunto || "")) {
              const sug = store.sugerirTopicoPorAssunto(it.assunto, "");
              if (sug) it.topicoId = sug.topicoId;
            }
            // "Vincular todas ao tópico": pré-preenche cada item que ficou sem tópico, para o
            // preview já mostrar o vínculo escolhido (o usuário ainda pode trocar por item).
            if (top && (it.topicoId === undefined || it.topicoId === null || it.topicoId === "")) it.topicoId = top;
          }
          estado.previewTop = top;
          estado.textoSalvo = texto;
          estado.preview = itens;
          estado.pv = null; // revisão nova: começa tudo incluído, em lista
          rerender();
        },
        "voltar-q": () => { estado.preview = null; estado.pv = null; rerender(); },
        "descartar-q": () => cerrar(),
        "aceitar-q": () => {
          salvarEdicao();
          estado.pv.editando = -1;
          const itens = pvIncluidos(estado.preview, estado.pv); // só as incluídas
          // Questão sem gabarito não entra, e não entra em silêncio: o preview esconde as
          // alternativas de propósito (para não estragar a prática), então quem colou uma linha
          // sem `*` não teria como perceber que a resposta foi inventada. Barra tudo e diz onde.
          if (!ce) {
            const semGab = itens.filter((q) => q.gabarito == null).length;
            if (semGab) {
              estado.pv.filtro = "atencao"; // leva direto às que faltam
              rerender();
              return toast(`${plural(semGab, "questão incluída está sem gabarito", "questões incluídas estão sem gabarito")}. Marque a correta, ou deixe de fora, antes de adicionar.`, "erro");
            }
          }
          const r = ce ? store.aceitarQuestoesCE(itens, estado.previewTop || null) : store.aceitarQuestoes(itens, estado.previewTop || null);
          const n = typeof r === "number" ? r : r.criadas;
          if (!n) return toast(ce ? "Cada item precisa de afirmação e gabarito." : "Cada questão precisa de enunciado e ao menos 2 alternativas.", "erro");
          cerrar();
          app.refresh();
          toast(`${plural(n, ce ? "item adicionado" : "questão adicionada", ce ? "itens adicionados" : "questões adicionadas")}.`);
        },
        // Extrai do material para o PREVIEW editável (não grava ainda).
        "extrair-doc": async (el) => {
          if (!store.iaDisponivel()) return avisoIA(app, ce ? "Extrair itens C/E do material" : "Extrair questões do material");
          const docId = corpo.querySelector("#q-add-doc").value;
          const itens = await comOcupado(() => ce ? store.prepararQuestoesCEDeDoc(docId) : store.prepararQuestoesDeDoc(docId), { botao: el, msg: "Extraindo do material…" });
          if (itens == null) return;
          if (!itens.length) return toast("Não encontrei nada pronto neste material.", "erro");
          const doc = store.get().documentos.find((d) => d.id === docId);
          estado.previewTop = (doc && doc.topicoId) || corpo.querySelector("#q-add-top")?.value || null;
          estado.textoSalvo = "";
          estado.preview = itens;
          estado.pv = null;
          toast(`${plural(itens.length, ce ? "item extraído" : "questão extraída", ce ? "itens extraídos" : "questões extraídas")} (confira e ajuste).`);
          rerender();
        },
        // Abre o seletor de escopo (Tópico → Aula → Subtópico, ou base Material). Fecha o
        // painel de adição: o seletor é uma janela própria e grava direto + app.refresh().
        "gerar-escopo": () => {
          cerrar();
          if (opcoes && typeof opcoes.aoGerarIA === "function") return opcoes.aoGerarIA();
          abrirSeletorEscopo(app, { tipo: ce ? "ce" : "questoes", titulo: ce ? "Gerar itens Certo/Errado" : "Gerar questões" });
        },

        // ---- Importar prova anterior ----
        "prova-cancelar": () => { estado.provaAberto = false; estado.provaForm = null; estado.provaRevisao = null; rerender(); },
        "prova-voltar": () => { estado.provaRevisao = null; estado.pvProva = null; rerender(); },
        "prova-extrair": async (el) => {
          const pf = {
            banca: corpo.querySelector("#prova-banca")?.value.trim() || "",
            ano: corpo.querySelector("#prova-ano")?.value.trim() || "",
            orgao: corpo.querySelector("#prova-orgao")?.value.trim() || "",
            cargo: corpo.querySelector("#prova-cargo")?.value.trim() || "",
            url: corpo.querySelector("#prova-url")?.value.trim() || "",
            formato: corpo.querySelector("#prova-formato")?.value || "mc",
            topicoId: corpo.querySelector("#prova-topico")?.value || "",
            textoProva: corpo.querySelector("#prova-texto")?.value || "",
            textoGabarito: corpo.querySelector("#gab-texto")?.value || "",
          };
          estado.provaForm = pf;
          if (!pf.textoProva.trim()) return toast("Traga o texto da prova.", "erro");
          if (!pf.textoGabarito.trim()) return toast("Traga o gabarito oficial.", "erro");
          if (!store.iaDisponivel()) return avisoIA(app, "Importar prova anterior");
          el.disabled = true;
          el.textContent = "Extraindo…";
          let status = corpo.querySelector("#prova-status");
          if (!status) { status = document.createElement("div"); status.id = "prova-status"; el.closest(".form-acoes")?.insertAdjacentElement("afterend", status) || el.insertAdjacentElement("afterend", status); }
          const setStatus = (msg, tipo) => { status.className = "prova-status " + (tipo || "lendo"); status.innerHTML = tipo === "erro" ? `${esc(msg)}` : `<span class="import-spin">${icone("refresh-cw")}</span> ${esc(msg)}`; };
          setStatus("Iniciando a extração… (pode demorar em provas grandes)");
          try {
            const rev = await store.prepararProvaDeTexto({ textoProva: pf.textoProva, textoGabarito: pf.textoGabarito, formato: pf.formato, onProgress: (msg) => setStatus(msg) });
            estado.provaRevisao = rev;
            estado.pvProva = null;
            if (!rev.questoes.length) { setStatus("Não consegui extrair questões. Verifique se colou o texto da prova (e tente novamente).", "erro"); el.disabled = false; el.textContent = "Extrair e revisar"; return; }
            rerender(); // mostra o preview da prova
          } catch (e) {
            console.error(e);
            setStatus(e && e.code === "IA_OFFLINE" ? "Conecte a IA (Gemini) para extrair." : msgErro(e, "Não consegui extrair agora (servidor de IA ocupado ou texto inválido). Tente de novo em instantes."), "erro");
            el.disabled = false;
            el.textContent = "Extrair e revisar";
          }
        },
        "prova-confirmar": () => {
          const pf = estado.provaForm || {};
          const rev = estado.provaRevisao;
          const incluidas = rev ? pvIncluidos(rev.questoes, estado.pvProva || novoPv()) : [];
          if (!incluidas.length) return toast("Nada para importar.", "erro");
          const r = store.importarProva({
            referencia: { banca: pf.banca, ano: pf.ano, orgao: pf.orgao, cargo: pf.cargo, url: pf.url },
            questoes: incluidas, // só as que ficaram incluídas na revisão
            topicoId: pf.topicoId || null,
          });
          if (r.duplicada) return toast("Esta prova já foi importada antes.", "erro");
          cerrar();
          app.refresh();
          toast(`${plural(r.criadas, ce ? "item importado" : "questão importada", ce ? "itens importados" : "questões importadas")}${r.anuladas ? `, ${plural(r.anuladas, "anulada", "anuladas")}` : ""}.`);
        },
      };
    },
  });
}

// Situação de uma questão pelas tentativas (a última define acertei/errei).
export function statusQuestao(st, q) {
  const tents = st.tentativas.filter((t) => t.questaoId === q.id);
  if (!tents.length) return "pendente";
  return tents[tents.length - 1].acertou ? "acertei" : "errei";
}

function nomeTopico(st, t) {
  const d = st.disciplinas.find((x) => x.id === t.disciplinaId);
  return `${d ? d.nome + " · " : ""}${t.nome}`;
}

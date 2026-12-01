// Widget reutilizável "Adicionar questões", em abas: colar ou arquivo (PDF/.txt/foto,
// inclusive o export do Qconcursos), extrair as que já existem num material, ou prova
// oficial com gabarito definitivo. Gerar com IA fica no Estúdio de geração. Usado no Treino e no setup do Simulado, em DOIS
// formatos: 'mc' (múltipla escolha, padrão) e 'ce' (Certo/Errado). O estado
// {aberto} é mantido pela tela que usa.
import { detectarDadosProva, resumoDadosProva } from "../dados-prova.js";
import { toast, avisoIA, ligarDropZone, pedirNumero, abrirJanelaFluxo , plural, comOcupado, escolherTopico, campoMaterialHTML, ligarCampoMaterial } from "../ui.js";
import { lerArquivoTexto } from "../pdf.js";
import { esc, urlSegura } from "../util.js";
import { icone } from "../icones.js";
import { mesclarBancas } from "../bancas.js";
import { abrirSeletorEscopo } from "./seletor-escopo.js";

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
  if (estado.preview) return qPreviewHTML(estado.preview, ce, st);
  const vinc = estado.vincularTop || "";
  const opcoesVincular =
    `<option value="">— sem tópico —</option>` +
    st.topicos.map((t) => `<option value="${t.id}" ${vinc === t.id ? "selected" : ""}>${esc(nomeTopico(st, t))}</option>`).join("");
  const vincTopico = vinc && st.topicos.find((t) => t.id === vinc);
  const opcoesDocs = campoMaterialHTML(st, { id: "q-add-doc", vazio: "— escolher material —", incluirVazio: false });
  const temDocs = !!st.documentos.length;

  const ajuda = ce
    ? `<details class="ed-ajuda"><summary>Como o app separa</summary>
        <ul class="u-m-0">
          <li>Importe/traga um PDF ou texto: o app extrai os itens, o gabarito (Certo/Errado) e os dados (referência, assunto, banca, ano, órgão).</li>
          <li>À mão: <b>um item por linha</b>, campos separados por <b>|</b> — <i>afirmação | C ou E | justificativa</i>.</li>
          <li>Você revisa cada item antes de adicionar.</li>
        </ul>
      </details>`
    : `<details class="ed-ajuda"><summary>Como o app separa</summary>
        <ul class="u-m-0">
          <li>Importe/traga um PDF ou texto: o app extrai as questões, o gabarito e os dados (referência, assunto, banca, ano, órgão).</li>
          <li>À mão: <b>uma questão por linha</b>, campos separados por <b>|</b> — <i>enunciado | alternativas</i>. Marque a correta com <b>*</b>; código opcional com <b>ref:</b>.</li>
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
  const bAba = (v, rot) => `<button type="button" data-q-aba="${v}" class="${aba === v ? "on" : ""}" aria-pressed="${aba === v}">${rot}</button>`;
  const abas = `<div class="seg mb-abas" role="group" aria-label="De onde vêm">${bAba("colar", "Colar ou arquivo")}${temDocs ? bAba("material", "De um material") : ""}${bAba("prova", "Prova oficial")}</div>`;
  const linhaTopico = `<div class="cfg-resumo q-top-linha">${icone("tag")} Vincular ao tópico
      <select id="q-add-top" hidden aria-hidden="true" tabindex="-1">${opcoesVincular}</select>
      <button type="button" id="q-add-top-btn" class="rsx-topsel-btn"><span class="rsx-topsel-txt">${vincTopico ? esc(nomeTopico(st, vincTopico)) : "— sem tópico —"}</span>${icone("chevron-down")}</button></div>`;
  const atalhoIA = `<p class="muted small u-mt-12 u-m-0">Quer ${ce ? "itens novos, criados" : "questões novas, criadas"} pela IA? <button type="button" class="lnk" data-action="gerar-escopo">Gerar com IA</button></p>`;

  let corpo;
  if (aba === "prova") corpo = provaImportHTML(st, estado);
  else if (aba === "material" && temDocs) {
    corpo = `<p class="muted small u-m-0 u-mb-12">Puxa ${ce ? "os itens C/E" : "as questões"} que <b>já existem</b> numa aula ou apostila de Materiais — não inventa.</p>
      <div class="add-via-linha"><div class="inline" style="flex:1; min-width:200px">Material ${opcoesDocs}</div></div>
      ${linhaTopico}
      <div class="form-acoes">
        <button class="btn btn-ghost" data-action="cancelar-addq">Cancelar</button>
        <button class="btn btn-primary" data-action="extrair-doc">${icone("clipboard-list")} Extrair e revisar</button>
      </div>${atalhoIA}`;
  } else {
    corpo = `<label class="drop-zona" data-tip="PDF (inclusive o exportado do Qconcursos), .txt ou foto.">${icone("paperclip")}<span><b>PDF, .txt ou foto</b> — clique ou arraste</span>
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

// Preview EDITÁVEL das questões com RESPOSTA OCULTA (não estraga a prática): o enunciado/afirmação
// fica visível; alternativas+correta (MC) ou gabarito+justificativa (C/E) ficam atrás de "".
// Editar, remover (✕), voltar para editar e então adicionar.
function qPreviewHTML(itens, ce, st) {
  const topOpts = (sel) =>
    `<option value="">— sem tópico —</option>` +
    (st ? st.topicos.map((t) => `<option value="${t.id}" ${sel === t.id ? "selected" : ""}>${esc(nomeTopico(st, t))}</option>`).join("") : "");
  // Linha de ORIGEM/metadados (visível: não é a resposta). Vêm preenchidos só na importação de arquivo.
  // Selo honesto do tópico: "sugerido" (ciano/IA) só enquanto o valor bater com a sugestão
  // ORIGINAL do Mentor; ao trocar para outro tópico vira "sua escolha" (azul = você); ao voltar,
  // restaura. A sugestão baseline é guardada por índice em data-sug e sobrevive a re-renders
  // via q.topicoSugerido (preservado por lerPreviewQ). Sincroniza ao vivo em ligarSeloTopico.
  const metaRow = (q, i) => {
    const sug = q.topicoSugerido !== undefined ? q.topicoSugerido || "" : q.topicoId || "";
    const cur = q.topicoId || "";
    let seloHTML = "";
    if (sug) {
      if (cur === sug) seloHTML = `<span class="mini-tag q-top-selo" data-i="${i}" data-sug="${esc(sug)}" data-tip="Sugerido pelo assunto — confira.">sugerido</span>`;
      else if (!cur) seloHTML = `<span class="mini-tag q-top-selo" data-i="${i}" data-sug="${esc(sug)}" data-tip="Sugerido pelo assunto — confira." hidden>sugerido</span>`;
      else seloHTML = `<span class="mini-tag q-top-selo foco-selo-voce" data-i="${i}" data-sug="${esc(sug)}" data-tip="Você escolheu este tópico.">sua escolha</span>`;
    }
    // Compacto: o tópico fica à vista; a origem (ref./assunto/banca/ano/órgão) num resumo de 1
    // linha que abre para editar — antes eram 5 campos abertos em cada questão.
    const origem = [q.referencia, q.banca, q.ano, q.orgao].filter(Boolean).join(" · ") || "sem dados de origem";
    return `<div class="q-meta-compacto">
      <label class="q-top-lbl">Tópico ${seloHTML}
        <select class="q-topico" data-i="${i}">${topOpts(q.topicoId || "")}</select>
      </label>
      <details class="q-origem"><summary>${esc(origem)}</summary><div class="q-meta-row">
      <input class="prev-inp q-ref" data-i="${i}" value="${esc(q.referencia || "")}" placeholder="Referência (cód.)" />
      <input class="prev-inp q-assunto" data-i="${i}" value="${esc(q.assunto || "")}" placeholder="Assunto" />
      <input class="prev-inp q-banca" data-i="${i}" value="${esc(q.banca || "")}" placeholder="Banca" />
      <input class="prev-inp q-ano" data-i="${i}" value="${esc(q.ano || "")}" placeholder="Ano" />
      <input class="prev-inp q-orgao" data-i="${i}" value="${esc(q.orgao || "")}" placeholder="Órgão/Prova" />
    </div></details></div>`;
  };
  const card = (q, i) => {
    if (ce) {
      return `<li class="prev-card m-pratica q-prev-card" data-i="${i}">
        <div class="prev-card-l1">
          <textarea class="prev-inp q-enun" data-i="${i}" rows="3" placeholder="Afirmação">${esc(q.enunciado || "")}</textarea>
          <button class="prev-remover" data-action="remover-q-prev" data-i="${i}" data-tip-pos="cima-dir" data-tip="Remover este item">${icone("x")}</button>
        </div>
        ${metaRow(q, i)}
        <details class="prev-spoiler">
          <summary>${icone("eye")} ver/editar gabarito e justificativa</summary>
          <div class="prev-card-campos">
            <label class="inline small">Gabarito:
              <select class="q-ce-gab" data-i="${i}"><option value="C" ${q.certo ? "selected" : ""}>Certo</option><option value="E" ${!q.certo ? "selected" : ""}>Errado</option></select>
            </label>
          </div>
          <input class="prev-inp q-just" data-i="${i}" value="${esc(q.justificativa || "")}" placeholder="Justificativa (opcional)" />
        </details>
      </li>`;
    }
    const alts = q.alternativas || [];
    return `<li class="prev-card m-pratica q-prev-card" data-i="${i}">
      <div class="prev-card-l1">
        <textarea class="prev-inp q-enun" data-i="${i}" rows="3" placeholder="Enunciado">${esc(q.enunciado || "")}</textarea>
        <button class="prev-remover" data-action="remover-q-prev" data-i="${i}" data-tip-pos="cima-dir" data-tip="Remover esta questão">${icone("x")}</button>
      </div>
      ${metaRow(q, i)}
      ${q.gabarito == null ? `<p class="q-sem-gab small u-m-0 u-mb-4">${icone("alert-triangle")} <b>Sem gabarito.</b> A linha não trouxe <code>*</code> na alternativa correta. Marque-a abaixo, ou remova a questão. Sem isso ela não é adicionada.</p>` : ""}
      <details class="prev-spoiler"${q.gabarito == null ? " open" : ""}>
        <summary>${icone("eye")} ver/editar alternativas e gabarito</summary>
        <p class="muted small u-m-0 u-mb-4">Marque a alternativa correta no botão à esquerda.</p>
        <ul class="q-alts" style="list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:5px">
          ${alts
            .map((a, ai) => `<li class="q-alt-linha u-flex-6">
              <input type="radio" name="gab-${i}" class="q-gab" data-i="${i}" data-a="${ai}" ${ai === q.gabarito ? "checked" : ""} style="width:auto;margin:0;flex-shrink:0" />
              <input class="prev-inp q-alt" data-i="${i}" data-a="${ai}" value="${esc(a || "")}" placeholder="Alternativa ${ai + 1}" />
            </li>`)
            .join("")}
        </ul>
      </details>
    </li>`;
  };
  return `<div class="card form-questao">
    <h3>${icone("download")} Revisar ${plural(itens.length, ce ? "item" : "questão", ce ? "itens" : "questões")} antes de adicionar</h3>
    <p class="muted small u-m-0 u-mb-12">O enunciado e a origem (referência/assunto/banca…) ficam visíveis; ${ce ? "o gabarito e a justificativa" : "as alternativas e a correta"} ficam ocultos para não estragar a prática — revele só se quiser conferir. Edite e remova (✕) à vontade.</p>
    <ul class="prev-editavel">${itens.map(card).join("")}</ul>
    <div class="form-acoes">
      <button class="btn btn-ghost" data-action="voltar-q" data-tip-pos="cima-esq" data-tip="Volta ao texto colado para corrigir e revisar de novo.">${icone("arrow-left")} Voltar para editar</button>
      <span class="spacer"></span>
      <button class="btn btn-ghost" data-action="descartar-q">Descartar</button>
      <button class="btn btn-primary" data-action="aceitar-q" ${itens.length ? "" : "disabled"}>Adicionar (${itens.length})</button>
    </div>
  </div>`;
}

// Lê o preview de volta do DOM (preserva edições sem listeners por tecla, evitando perder o foco).
function lerPreviewQ(root, ce) {
  const val = (c, sel) => (c.querySelector(sel)?.value || "").trim() || null;
  return [...root.querySelectorAll(".q-prev-card")].map((c) => {
    const enunciado = c.querySelector(".q-enun")?.value || "";
    const seloEl = c.querySelector(".q-top-selo");
    const meta = {
      referencia: val(c, ".q-ref"),
      assunto: val(c, ".q-assunto"),
      banca: val(c, ".q-banca"),
      ano: val(c, ".q-ano"),
      orgao: val(c, ".q-orgao"),
      topicoId: (c.querySelector(".q-topico")?.value || "") || null,
      // Preserva a sugestão ORIGINAL do Mentor entre re-renders (não é o valor atual do select).
      topicoSugerido: seloEl ? seloEl.getAttribute("data-sug") || "" : "",
    };
    if (ce) {
      return { enunciado, certo: (c.querySelector(".q-ce-gab")?.value || "C") === "C", justificativa: c.querySelector(".q-just")?.value || "", ...meta };
    }
    const alternativas = [...c.querySelectorAll(".q-alt")].map((i) => i.value);
    const gabRadio = c.querySelector(".q-gab:checked");
    // `null`, não 0: nenhum rádio marcado significa "não sei a correta", e não "é a A".
    const gabarito = gabRadio ? parseInt(gabRadio.getAttribute("data-a"), 10) : null;
    return { enunciado, alternativas, gabarito, ...meta };
  });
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
    `<option value="">— sem tópico —</option>` +
    st.topicos.map((t) => `<option value="${t.id}" ${pf.topicoId === t.id ? "selected" : ""}>${esc(nomeTopico(st, t))}</option>`).join("");

  const corpo = rev ? provaRevisaoHTML(rev) : `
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
            <button type="button" id="prova-topico-btn" class="rsx-topsel-btn"><span class="rsx-topsel-txt">${pf.topicoId && st.topicos.find((t) => t.id === pf.topicoId) ? esc(nomeTopico(st, st.topicos.find((t) => t.id === pf.topicoId))) : "— sem tópico —"}</span>${icone("chevron-down")}</button>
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

function provaRevisaoHTML(rev) {
  const qs = rev.questoes || [];
  const anuladas = qs.filter((q) => q.anulada).length;
  const semGab = qs.filter((q) => q.semGabarito).length;
  const comGab = qs.filter((q) => !q.anulada && !q.semGabarito).length;
  // Lista: só os enunciados (para conferir a extração). O GABARITO fica OCULTO na importação
  // (não se mostra a resposta antes de praticar) — o app confirma quantos têm gabarito aplicado.
  const linhas = qs
    .map((q, i) => {
      const flags =
        (q.anulada ? ` <span class="selo selo-manual">anulada</span>` : "") +
        (q.semGabarito ? ` <span class="selo selo-amarelo">sem gabarito</span>` : "");
      const txt = (q.enunciado || "").replace(/\s+/g, " ").trim();
      const num = Number.isInteger(q.numero) ? q.numero : i + 1;
      return `<div class="prova-rev-item"><b>${num}.</b> ${esc(txt.slice(0, 110))}${txt.length > 110 ? "…" : ""}${flags}</div>`;
    })
    .join("");
  return `
    <p class="small"><b>${qs.length}</b> ${qs.length === 1 ? "questão extraída" : "questões extraídas"} · <b>${comGab}</b> com gabarito aplicado${anuladas ? ` · <b>${anuladas}</b> ${anuladas === 1 ? "anulada" : "anuladas"}` : ""}${semGab ? ` · <b>${semGab}</b> sem gabarito` : ""}. Revise os enunciados e confirme (o gabarito fica oculto até a prática).</p>
    <div class="prova-rev-lista">${linhas || '<span class="muted small">Nada extraído. Volte e confira o texto colado.</span>'}</div>
    <div class="form-acoes">
      <button class="btn btn-ghost" data-action="prova-voltar">Voltar</button>
      <button class="btn btn-primary" data-action="prova-confirmar" ${qs.length ? "" : "disabled"}>Confirmar importação (${qs.length})</button>
    </div>`;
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
      setNome(`${f.name} — lendo${comIA ? " com a IA" : ""}…`);
      try {
        const texto = comOcr && app
          ? await app.store.lerArquivoComOcr(f, (msg) => setNome(msg), contexto)
          : await lerArquivoTexto(f, app.store.get().config, contexto);
        if (area) area.value = texto;
        const linhas = (texto || "").split(/\r?\n/).filter((l) => l.trim()).length;
        status.className = texto.trim() ? "import-status ok" : "import-status erro";
        status.innerHTML = texto.trim() ? `${icone("check")} ${esc(f.name)} — carregado (${linhas} linha${linhas === 1 ? "" : "s"})` : `${esc(f.name)} — sem texto reconhecido. Cole manualmente.`;
      } catch (err) {
        console.error(err);
        status.className = "import-status erro";
        status.innerHTML = err && err.code === "PDF_PROTEGIDO" ? "PDF protegido — cole o texto." : `${icone("x")} ${esc(f.name)} — não consegui ler. Cole manualmente.`;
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

// Sincroniza ao vivo o selo do tópico no preview: enquanto o select bate com a sugestão
// original do Mentor (data-sug) mostra "sugerido"; ao trocar para outro tópico vira
// "sua escolha" (azul); ao esvaziar, esconde; ao voltar à sugestão, restaura. Sem re-render
// (não perde o foco). Chamado após cada render do fluxo modal.
function ligarSeloTopico(corpo) {
  corpo.querySelectorAll(".q-prev-card .q-topico").forEach((selEl) => {
    const selo = selEl.parentElement.querySelector(".q-top-selo");
    if (!selo) return; // sem sugestão original → nunca houve selo
    const sug = selo.getAttribute("data-sug") || "";
    if (!sug) return;
    selEl.addEventListener("change", () => {
      const val = selEl.value || "";
      if (val === sug) {
        selo.hidden = false;
        selo.className = "mini-tag q-top-selo";
        selo.textContent = "sugerido";
        selo.setAttribute("data-tip", "Sugerido pelo assunto — confira.");
      } else if (!val) {
        selo.hidden = true;
      } else {
        selo.hidden = false;
        selo.className = "mini-tag q-top-selo foco-selo-voce";
        selo.textContent = "sua escolha";
        selo.setAttribute("data-tip", "Você escolheu este tópico.");
      }
    });
  });
}

// Handler do botão: abre a JANELA modal de adicionar (substitui o painel inline).
// `estado` = objeto de estado do widget mantido pela tela-pai. `formato` = 'mc' | 'ce'.
export function addQuestoesHandlers(root, app, estado, formato) {
  return {
    "toggle-addq": () => abrirAddQuestoes(app, estado, formato),
  };
}

// Janela modal "Adicionar questões / itens C/E" — fluxo stateful com render-loop próprio
// (abrirJanelaFluxo). Reusa addQuestoesPanelHTML/qPreviewHTML/provaImportHTML; lê o preview
// do DOM (lerPreviewQ) a cada ação, então não precisa religar listeners por tecla.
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
    aviso.textContent = r ? `Detectei no cabeçalho: ${r}. Confira em «Dados da prova e vínculo».` : "";
  };
  corpo.querySelector("#prova-formato")?.addEventListener("change", (e) => { e.target.dataset.mexido = "1"; delete e.target.dataset.auto; });
  let espera = null;
  ta.addEventListener("input", () => { clearTimeout(espera); espera = setTimeout(aplicar, 400); });
  if (ta.value.trim()) aplicar();
}

export function abrirAddQuestoes(app, estado, formato) {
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
      ligarSeloTopico(corpo); // sincroniza o selo "sugerido"/"sua escolha" ao trocar o tópico no preview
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
        corpo.querySelector("#q-add-top-btn .rsx-topsel-txt").textContent = t ? nomeTopico(st, t) : "— sem tópico —";
        topSel.dispatchEvent(new Event("change"));
      });
      const provaTopSel = corpo.querySelector("#prova-topico");
      corpo.querySelector("#prova-topico-btn")?.addEventListener("click", async () => {
        const escolhido = await escolherTopico(st, "Vincular ao tópico", { atual: provaTopSel.value });
        if (escolhido === null) return;
        provaTopSel.value = escolhido;
        const t = escolhido && st.topicos.find((x) => x.id === escolhido);
        corpo.querySelector("#prova-topico-btn .rsx-topsel-txt").textContent = t ? nomeTopico(st, t) : "— sem tópico —";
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
        estado.abaAdd = null;
        fechar();
      };
      return {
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
          rerender();
        },
        "remover-q-prev": (el) => {
          const i = parseInt(el.getAttribute("data-i"), 10);
          estado.preview = lerPreviewQ(corpo, ce); // preserva edições antes de remover
          estado.preview.splice(i, 1);
          if (!estado.preview.length) estado.preview = null;
          rerender();
        },
        "voltar-q": () => { estado.preview = null; rerender(); },
        "descartar-q": () => cerrar(),
        "aceitar-q": () => {
          const itens = lerPreviewQ(corpo, ce);
          // Questão sem gabarito não entra, e não entra em silêncio: o preview esconde as
          // alternativas de propósito (para não estragar a prática), então quem colou uma linha
          // sem `*` não teria como perceber que a resposta foi inventada. Barra tudo e diz onde.
          if (!ce) {
            const semGab = itens.filter((q) => q.gabarito == null).length;
            if (semGab) {
              estado.preview = itens; // preserva as edições já feitas
              rerender();
              return toast(`${plural(semGab, "questão está sem gabarito", "questões estão sem gabarito")}. Marque a alternativa correta, ou remova, antes de adicionar.`, "erro");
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
          toast(`${plural(itens.length, ce ? "item extraído" : "questão extraída", ce ? "itens extraídos" : "questões extraídas")} (confira e ajuste).`);
          rerender();
        },
        // Abre o seletor de escopo (Tópico → Aula → Subtópico, ou base Material). Fecha o
        // painel de adição: o seletor é uma janela própria e grava direto + app.refresh().
        "gerar-escopo": () => {
          cerrar();
          abrirSeletorEscopo(app, { tipo: ce ? "ce" : "questoes", titulo: ce ? "Gerar itens Certo/Errado" : "Gerar questões" });
        },

        // ---- Importar prova anterior ----
        "prova-cancelar": () => { estado.provaAberto = false; estado.provaForm = null; estado.provaRevisao = null; rerender(); },
        "prova-voltar": () => { estado.provaRevisao = null; rerender(); },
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
            if (!rev.questoes.length) { setStatus("Não consegui extrair questões. Verifique se colou o texto da prova (e tente novamente).", "erro"); el.disabled = false; el.textContent = "Extrair e revisar"; return; }
            rerender(); // mostra o preview da prova
          } catch (e) {
            console.error(e);
            setStatus(e && e.code === "IA_OFFLINE" ? "Conecte a IA (Gemini) para extrair." : "Não consegui extrair agora (servidor de IA ocupado ou texto inválido). Tente de novo em instantes.", "erro");
            el.disabled = false;
            el.textContent = "Extrair e revisar";
          }
        },
        "prova-confirmar": () => {
          const pf = estado.provaForm || {};
          const rev = estado.provaRevisao;
          if (!rev || !rev.questoes.length) return toast("Nada para importar.", "erro");
          const r = store.importarProva({
            referencia: { banca: pf.banca, ano: pf.ano, orgao: pf.orgao, cargo: pf.cargo, url: pf.url },
            questoes: rev.questoes,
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

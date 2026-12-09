// DECISÃO ANTES DE GRAVAR FLASHCARDS (revisão 2 do #163). Quando a geração rende menos que o
// pedido (a conferência tirou repetição ou acréscimo, ou não há cartões difíceis para todos),
// nada é gravado até a pessoa escolher. O chat mostra as mesmas opções dentro da conversa; as
// demais telas, nesta janela. Textos num lugar só (textosDecisao), para os dois dizerem o mesmo.
import { prenderFoco } from "./ui.js";
import { esc } from "./util.js";
import { icone } from "./icones.js";

const pl = (k, um, varios) => `${k} ${k === 1 ? um : varios}`;

// O que dizer e que botões oferecer, a partir do plano (flashcards-fonte.js › avaliarGeracao).
export function textosDecisao(plano, { emEstudio = false, comAnexos = false } = {}) {
  const n = plano.pedidos, k = plano.paraCriar.length;
  const titulo = plano.exigeNivel
    ? `A fonte sustenta ${pl(k, "flashcard difícil", "flashcards difíceis")}, e você pediu ${n}`
    : `A fonte sustenta ${pl(k, "flashcard", "flashcards")}, e você pediu ${n}`;
  const partes = [];
  if (plano.exigeNivel && plano.nLembranca) {
    const um = plano.nLembranca === 1;
    const ini = plano.nDificeis ? `Além ${plano.nDificeis === 1 ? "dele" : "deles"}, ${um ? "saiu" : "saíram"}` : (um ? "Saiu" : "Saíram");
    partes.push(`${ini} ${plano.nLembranca} de lembrança direta (prazo, definição), que não ${um ? "conta como difícil" : "contam como difíceis"}.`);
  }
  partes.push("Não completei a quantidade com repetição nem com o que a fonte não diz.");
  const nada = "Nada foi gravado ainda.";
  const det = [plano.descartes && `Descartei: ${plano.descartes}.`, plano.motivo && `A IA explicou: ${plano.motivo}`].filter(Boolean).join(" ");
  const fontes = comAnexos
    ? "Anexe mais arquivos pelo clipe e peça de novo: os anexos desta conversa continuam e somam-se aos novos."
    : emEstudio
      ? "Marque mais fontes nesta janela e gere de novo: as que você marcar somam-se às atuais."
      : "Abre «Várias fontes» com esta fonte já marcada: as que você marcar somam-se a ela.";
  const botoes = [];
  if (k) botoes.push({ v: "criar", rot: plano.exigeNivel ? `Criar ${pl(k, "difícil", "difíceis")}` : `Criar ${pl(k, "flashcard", "flashcards")}`, cls: "btn-primary" });
  if (plano.exigeNivel && plano.misto.length > k) {
    const m = plano.misto.length;
    const rot = k ? `Criar ${m} ${m === 1 ? "misto" : "mistos"}` : `Criar ${m} de lembrança`;
    const comp = `${k} ${k === 1 ? "difícil" : "difíceis"} e ${m - k} de lembrança`;
    // No chat a composição vai no próprio rótulo («Criar 9 mistos · 3 difíceis e 6 de lembrança»).
    botoes.push({ v: "misto", rot, desc: `${comp} direta`, rotCurto: k ? `${rot} · ${comp}` : rot, comp: k ? comp : "", cls: k ? "btn-ghost" : "btn-primary" });
  }
  botoes.push({ v: "fontes", rot: "Acrescentar fontes…", desc: fontes, cls: "btn-ghost" });
  botoes.push({ v: "cancelar", rot: "Cancelar", cls: "btn-ghost" });
  const fontesCurto = comAnexos ? "os anexos desta conversa continuam e somam-se aos novos." : emEstudio ? "as que você marcar somam-se às atuais." : "as fontes que você marcar somam-se a esta.";
  return { titulo, texto: `${partes.join(" ")} ${nada}`, explicacao: partes.join(" "), nada, det, botoes, fontes, fontesCurto };
}

// Mensagem do que foi gravado (chat e telas).
export function textoGravado(plano, escolha, gravados) {
  const k = gravados;
  if (escolha === "misto") return `Criei ${pl(k, "flashcard", "flashcards")} em nível misto: ${plano.paraCriar.length} ${plano.paraCriar.length === 1 ? "difícil" : "difíceis"} e ${k - plano.paraCriar.length} de lembrança direta.`;
  return `Criei ${pl(k, plano.exigeNivel ? "flashcard difícil" : "flashcard", plano.exigeNivel ? "flashcards difíceis" : "flashcards")}.`;
}

// Janela de decisão das telas. Promise<"criar"|"misto"|"fontes"|"cancelar">.
export function janelaDecisaoFlashcards(plano, opts = {}) {
  const t = textosDecisao(plano, opts);
  return new Promise((resolve) => {
    const ov = document.createElement("div");
    ov.className = "modal-overlay";
    ov.innerHTML = `
      <div class="modal fc-decisao" role="dialog" aria-modal="true" aria-labelledby="fc-dec-t">
        <p class="modal-msg" id="fc-dec-t">${icone("triangle-alert")} ${esc(t.titulo)}</p>
        <p class="fc-decisao-tx">${esc(t.texto)}</p>
        ${t.det ? `<p class="fc-decisao-det">${esc(t.det)}</p>` : ""}
        <div class="fc-decisao-opcoes">
          ${t.botoes.map((b) => `<button class="btn ${b.cls}" data-v="${b.v}"><span>${esc(b.rot)}</span>${b.desc ? `<small>${esc(b.desc)}</small>` : ""}</button>`).join("")}
        </div>
      </div>`;
    document.body.appendChild(ov);
    const soltar = prenderFoco(ov);
    const fim = (v) => { soltar(); ov.remove(); document.removeEventListener("keydown", onKey); resolve(v); };
    const onKey = (e) => { if (e.key === "Escape") fim("cancelar"); };
    document.addEventListener("keydown", onKey);
    ov.addEventListener("click", (e) => {
      const b = e.target.closest("[data-v]");
      if (b) return fim(b.getAttribute("data-v"));
      if (e.target === ov) fim("cancelar");
    });
  });
}

// Registra a decisão no store. «Acrescentar fontes» abre o estúdio em «Várias fontes» com a
// fonte de origem marcada (exceto quando a geração já veio do estúdio: aí, ele continua aberto).
export function registrarDecisorFlashcards(store, app, toast) {
  store.setDecisorFlashcards(async (plano) => {
    const origem = plano.origem || {};
    const escolha = await janelaDecisaoFlashcards(plano, { emEstudio: !!origem.estudio });
    if (escolha === "cancelar") toast("Nada foi criado.");
    if (escolha === "fontes") {
      if (origem.estudio) toast("Nada foi criado. Marque mais fontes e gere de novo.");
      else {
        toast("Nada foi criado. Marque mais fontes e gere de novo.");
        const { abrirSeletorEscopo } = await import("./screens/seletor-escopo.js");
        abrirSeletorEscopo(app, { tipo: "flashcards", varias: true, preSel: origem.preSel || [], topicoId: origem.topicoId || null, n: plano.pedidos, dificuldade: plano.dificuldade });
      }
    }
    // «Criar k» / «nível misto»: a tela que pediu já diz quantos foram criados.
    return escolha;
  });
}

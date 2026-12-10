// DECISÃO ANTES DE GRAVAR FLASHCARDS (revisão 2 do #163) E QUESTÕES (motor de geração, etapa 1). Quando a geração rende menos que o
// pedido (a conferência tirou repetição ou acréscimo, ou não há cartões difíceis para todos),
// nada é gravado até a pessoa escolher. O chat mostra as mesmas opções dentro da conversa; as
// demais telas, nesta janela. Textos num lugar só (textosDecisao), para os dois dizerem o mesmo.
import { prenderFoco } from "./ui.js";
import { esc } from "./util.js";
import { icone } from "./icones.js";
import { avisoTroca, limiteChecagem } from "./questoes-conferencia.js";

const pl = (k, um, varios) => `${k} ${k === 1 ? um : varios}`;

// O que dizer e que botões oferecer, a partir do plano (flashcards-fonte.js › avaliarGeracao).
// QUESTÕES (questoes-conferencia.js › avaliarQuestoes): quantas passaram, o que caiu e por que parou.
function textosQuestoes(plano, { emEstudio = false, semFontes = false, semMaterial = false } = {}) {
  const n = plano.pedidos, k = plano.paraCriar.length, ce = plano.formato === "ce";
  const un = (x) => pl(x, ce ? "item" : "questão", ce ? "itens" : "questões");
  const titulo = !k ? `${ce ? "Nenhum item" : "Nenhuma questão"} ficou ${ce ? "pronto" : "pronta"}, e você pediu ${n}`
    : `${un(k)} ${ce ? (k === 1 ? "ficou pronto" : "ficaram prontos") : k === 1 ? "ficou pronta" : "ficaram prontas"}, e você pediu ${n}`;
  const f = plano.falha;
  const explicacao = f ? `A geração falhou${k ? " antes de terminar" : ""}: ${f.motivo}. ${f.acao}` : `Não completei a quantidade com ${ce ? "item repetido ou com defeito" : "questão repetida ou com defeito"}${semMaterial ? "" : ", nem com citação que não está na fonte"}.`;
  const nada = "Nada foi gravado ainda.";
  const det = [plano.descartes && `Descartei: ${plano.descartes}.`, plano.parteSemTeoria && "Uma parte ficou de fora: só tinha questões de prova.", avisoTroca(plano.registro), k && limiteChecagem(!semMaterial)].filter(Boolean).join(" ");
  const fontes = emEstudio ? "Marque mais fontes nesta janela e gere de novo: as que você marcar somam-se às atuais." : "Abre «Várias fontes» com esta fonte já marcada: as que você marcar somam-se a ela.";
  const botoes = [];
  const principal = () => (botoes.length ? "btn-ghost" : "btn-primary");
  if (k) botoes.push({ v: "criar", rot: `Criar ${un(k)}`, cls: "btn-primary" });
  if (f && f.config) botoes.push({ v: "config", rot: "Abrir Configurações", cls: principal() });
  else botoes.push({ v: "repetir", rot: "Tentar de novo", desc: k ? `Faz um novo pedido à IA e soma o resultado ${ce ? "aos que já estão prontos" : "às que já estão prontas"}.` : "Faz o mesmo pedido à IA outra vez.", cls: principal() });
  // Parada por cota ou rede: mais fontes não resolvem; mudar o pedido pode resolver.
  if (!semFontes && !semMaterial && !(f && f.config)) botoes.push(f
    ? { v: "ajustar", rot: "Ajustar o pedido…", desc: emEstudio ? "Volta à janela anterior para mudar a quantidade, o nível ou a fonte." : "Abre a geração para mudar a quantidade, o nível ou a fonte.", cls: "btn-ghost" }
    : { v: "fontes", rot: "Acrescentar fontes…", desc: fontes, cls: "btn-ghost" });
  botoes.push({ v: "cancelar", rot: k ? "Cancelar" : "Fechar", cls: "btn-ghost" });
  return { titulo, texto: `${explicacao} ${nada}`, explicacao, nada, det, botoes, fontes, fontesCurto: fontes };
}

// ANTES de enviar à IA (store.js › gerarDaTeoria): o material traz questões de prova, ou o trecho
// escolhido pode ser de uma. Diz o limite do reconhecimento; não promete proteção total.
function textosFonte(plano, { emEstudio = false, semFontes = false } = {}) {
  const duvida = plano.fonte === "duvida";
  const nada = "Nada foi enviado à IA ainda.";
  const explicacao = duvida
    ? "Ele está numa parte do material em que não consegui separar com segurança a teoria das questões. Enunciado, alternativa, gabarito e comentário de questão de prova não devem servir de fonte."
    : `Tirei os enunciados, alternativas, gabaritos e comentários que reconheci. Para a IA vai só o restante${plano.pct ? `, cerca de ${plano.pct}% do texto` : ""}.`;
  const det = duvida
    ? "Confirme só se o trecho for explicação da matéria, sem questão nem comentário de questão."
    : "Reconheço as questões pelas marcas da apostila, como «Questão 12», alternativas e «Gabarito». Uma questão sem essas marcas pode passar, e a teoria logo depois de uma questão pode ter saído junto. Para ter certeza, use uma fonte que seja só teoria.";
  const botoes = [{ v: "criar", rot: duvida ? "É só teoria: gerar" : "Gerar com o restante", cls: "btn-primary" }];
  if (!semFontes) botoes.push({ v: "outra", rot: "Escolher outra fonte…", desc: emEstudio ? "Volta à janela anterior, sem enviar nada." : "Abre «Várias fontes», sem enviar nada.", cls: "btn-ghost" });
  botoes.push({ v: "cancelar", rot: "Cancelar", cls: "btn-ghost" });
  return { titulo: duvida ? "Este trecho pode ser de uma questão de prova" : "Há questões de prova nesta fonte", texto: `${explicacao} ${nada}`, explicacao, nada, det, botoes, fontes: "", fontesCurto: "" };
}

export function textosDecisao(plano, opts = {}) {
  if (plano.fonte) return textosFonte(plano, opts);
  if (plano.questoes) return textosQuestoes(plano, opts);
  const { emEstudio = false, comAnexos = false } = opts;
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
    document.querySelectorAll('#toasts .toast[data-grupo="decisao"]').forEach((x) => x.remove()); // o aviso da decisão anterior já não vale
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
    const escolha = await janelaDecisaoFlashcards(plano, { emEstudio: !!origem.estudio, semFontes: !!origem.chat, semMaterial: !!origem.semFonte });
    if (escolha === "cancelar") toast("Nada foi criado.", "ok", { grupo: "decisao" });
    if (escolha === "config") app.navigate("config");
    const pedir = { fontes: "Marque mais fontes e gere de novo.", ajustar: "Mude o pedido e gere de novo.", outra: "Escolha outra fonte e gere de novo." }[escolha];
    if (pedir) {
      toast(`Nada foi criado. ${pedir}`, "ok", { grupo: "decisao" });
      if (!origem.estudio) {
        const { abrirSeletorEscopo } = await import("./screens/seletor-escopo.js");
        const tipo = plano.tipo || (plano.questoes ? (plano.formato === "ce" ? "ce" : "questoes") : "flashcards");
        abrirSeletorEscopo(app, { tipo, varias: true, preSel: escolha === "outra" ? [] : origem.preSel || [], topicoId: origem.topicoId || null, n: plano.pedidos, dificuldade: plano.dificuldade });
      }
    }
    // «Criar k» / «nível misto»: a tela que pediu já diz quantos foram criados.
    return escolha;
  });
}

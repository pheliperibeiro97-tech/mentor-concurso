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
  const explicacao = f ? `A geração falhou${k ? " antes de terminar" : ""}: ${f.motivo}. ${f.acao}` : `Tentei completar sozinho, em várias rodadas; o resto saiu repetido ou com erro.`;
  const nada = "Nada foi gravado ainda.";
  const det = [plano.descartes && `Descartei: ${plano.descartes}.`, plano.parteSemTeoria && "Uma parte ficou de fora: só tinha questões de prova.", avisoTroca(plano.registro), k && limiteChecagem(!semMaterial, !!(plano.registro && plano.registro.revisaoIA && plano.registro.revisaoIA.executada))].filter(Boolean).join(" ");
  const fontes = emEstudio ? "Marque mais fontes nesta janela e gere de novo: as que você marcar somam-se às atuais." : "Abre Várias fontes com esta fonte já marcada: as que você marcar somam-se a ela.";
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

// ANTES de enviar à IA (store.js › avisarRetirada): o app retirou questões de prova da fonte. Só diz o
// que fez e o que pode ter saído junto; não promete que a fonte ficou livre de questões.
function textosFonte({ emEstudio = false, semFontes = false } = {}) {
  const explicacao = "Excluí as que reconheci. Parte da teoria pode ter saído junto.";
  const botoes = [
    { v: "criar", rot: "Gerar com o restante", cls: "btn-primary" },
    { v: "outra", rot: "Escolher outra fonte", desc: semFontes ? "Encerra este pedido. Indique ou anexe outra fonte na conversa." : emEstudio ? "Volta à janela anterior." : "Abre Várias fontes.", cls: "btn-ghost" },
    { v: "cancelar", rot: "Cancelar", cls: "btn-ghost" },
  ];
  return { titulo: "Retirei questões de prova desta fonte", texto: explicacao, explicacao, nada: "", det: "", botoes, fontes: "", fontesCurto: "" };
}

function rotuloNivelFC(dif, plural) {
  if (dif === "muito_dificil") return plural ? "muito difíceis" : "muito difícil";
  if (dif === "dificil") return plural ? "difíceis" : "difícil";
  return "";
}

function juntarLista(partes) {
  if (partes.length <= 1) return partes[0] || "";
  if (partes.length === 2) return `${partes[0]} e ${partes[1]}`;
  return `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
}

function partesFaixasExtras(plano) {
  const fx = plano.faixasExtras || {};
  const nMenor = plano.nNivelMenor ?? plano.nLembranca ?? 0;
  if (!nMenor) return [];
  const partes = [];
  if (fx.f3) partes.push(pl(fx.f3, "difícil", "difíceis"));
  if (fx.f2) partes.push(pl(fx.f2, "médio", "médios"));
  if (fx.f1) partes.push(`${fx.f1} de lembrança direta`);
  return partes.length ? partes : [`${nMenor} de nível menor`];
}

function descreverFaixasExtras(plano) {
  return juntarLista(partesFaixasExtras(plano));
}

export function textosDecisao(plano, opts = {}) {
  if (plano.fonte) return textosFonte(opts);
  if (plano.questoes) return textosQuestoes(plano, opts);
  const { emEstudio = false, comAnexos = false, semFontes = false, semRepetir = false } = opts;
  const n = plano.pedidos, k = plano.paraCriar.length;
  const f = plano.falha;
  const rotUm = rotuloNivelFC(plano.dificuldade, false);
  const rotPl = rotuloNivelFC(plano.dificuldade, true);

  // Falha técnica (rede, cota, chave, JSON inválido): nunca culpar a fonte.
  if (f) {
    const titulo = !k
      ? `Nenhum flashcard ficou pronto, e você pediu ${n}`
      : `${pl(k, "flashcard", "flashcards")} ${k === 1 ? "ficou pronto" : "ficaram prontos"}, e você pediu ${n}`;
    const explicacao = `A geração falhou${k ? " antes de terminar" : ""}: ${f.motivo}. ${f.acao}`;
    const nada = "Nada foi gravado ainda.";
    const det = [
      plano.descartes && `Descartei: ${plano.descartes}.`,
      plano.podeRepetir === false && "Limite de tentativas desta geração atingido.",
    ].filter(Boolean).join(" ");
    const botoes = [];
    const principal = () => (botoes.length ? "btn-ghost" : "btn-primary");
    if (k) botoes.push({ v: "criar", rot: `Criar ${pl(k, "flashcard", "flashcards")}`, cls: "btn-primary" });
    if (f.config) botoes.push({ v: "config", rot: "Abrir Configurações", cls: principal() });
    else if (!semRepetir && plano.podeRepetir !== false) botoes.push({
      v: "repetir",
      rot: "Tentar de novo",
      desc: k ? "Faz um novo pedido à IA para completar o que faltou e soma aos que já estão prontos." : "Faz o mesmo pedido à IA outra vez.",
      cls: principal(),
    });
    if (!semFontes && !f.config) {
      botoes.push({
        v: "ajustar",
        rot: "Ajustar o pedido…",
        desc: emEstudio ? "Volta à janela anterior para mudar a quantidade, o nível ou a fonte." : "Abre a geração para mudar a quantidade, o nível ou a fonte.",
        cls: "btn-ghost",
      });
    }
    botoes.push({ v: "cancelar", rot: k ? "Cancelar" : "Fechar", cls: "btn-ghost" });
    return { titulo, texto: `${explicacao} ${nada}`, explicacao, nada, det, botoes, fontes: "", fontesCurto: "" };
  }

  const titulo = plano.exigeNivel
    ? `A fonte sustenta ${pl(k, `flashcard ${rotUm}`, `flashcards ${rotPl}`)}, e você pediu ${n}`
    : `A fonte sustenta ${pl(k, "flashcard", "flashcards")}, e você pediu ${n}`;
  const partes = [];
  const nMenor = plano.nNivelMenor ?? plano.nLembranca ?? 0;
  if (plano.exigeNivel && nMenor) {
    const um = nMenor === 1;
    const ini = k ? `Além ${k === 1 ? "dele" : "deles"}, ${um ? "saiu" : "saíram"}` : (um ? "Saiu" : "Saíram");
    const descExtras = descreverFaixasExtras(plano);
    partes.push(`${ini} ${descExtras}, que não ${um ? `conta como ${rotUm}` : `contam como ${rotPl}`}.`);
  }
  partes.push("Tentei completar sozinho, em várias rodadas; o que veio a mais repetia os outros ou tinha erro.");
  const nada = "Nada foi gravado ainda.";
  const det = [plano.descartes && `Descartei: ${plano.descartes}.`, plano.motivo && `A IA explicou: ${plano.motivo}`].filter(Boolean).join(" ");
  const fontes = comAnexos
    ? "Anexe mais arquivos pelo clipe e peça de novo: os anexos desta conversa continuam e somam-se aos novos."
    : emEstudio
      ? "Marque mais fontes nesta janela e gere de novo: as que você marcar somam-se às atuais."
      : "Abre Várias fontes com esta fonte já marcada: as que você marcar somam-se a ela.";
  const botoes = [];
  if (k) botoes.push({ v: "criar", rot: plano.exigeNivel ? `Criar ${pl(k, rotUm, rotPl)}` : `Criar ${pl(k, "flashcard", "flashcards")}`, cls: "btn-primary" });
  if (plano.exigeNivel && plano.misto.length > k) {
    const m = plano.misto.length;
    const descExtras = descreverFaixasExtras(plano);
    const rot = k ? `Criar ${m} ${m === 1 ? "misto" : "mistos"}` : `Criar ${m} de nível menor`;
    const comp = k ? juntarLista([pl(k, rotUm, rotPl), ...partesFaixasExtras(plano)]) : descExtras;
    botoes.push({ v: "misto", rot, desc: comp, rotCurto: k ? `${rot} · ${comp}` : `${rot} · ${descExtras}`, comp: k ? comp : descExtras, cls: k ? "btn-ghost" : "btn-primary" });
  }
  botoes.push({ v: "fontes", rot: "Acrescentar fontes…", desc: fontes, cls: "btn-ghost" });
  botoes.push({ v: "cancelar", rot: "Cancelar", cls: "btn-ghost" });
  const fontesCurto = comAnexos ? "os anexos desta conversa continuam e somam-se aos novos." : emEstudio ? "as que você marcar somam-se às atuais." : "as fontes que você marcar somam-se a esta.";
  return { titulo, texto: `${partes.join(" ")} ${nada}`, explicacao: partes.join(" "), nada, det, botoes, fontes, fontesCurto };
}

// Mensagem do que foi gravado (chat e telas).
export function textoGravado(plano, escolha, gravados) {
  const k = gravados;
  const rotUm = rotuloNivelFC(plano.dificuldade, false);
  const rotPl = rotuloNivelFC(plano.dificuldade, true);
  if (escolha === "misto") {
    const nNo = plano.paraCriar.length;
    const extras = partesFaixasExtras(plano);
    if (nNo && extras.length) return `Criei ${pl(k, "flashcard", "flashcards")} em nível misto: ${juntarLista([pl(nNo, rotUm, rotPl), ...extras])}.`;
    if (extras.length) return `Criei ${pl(k, "flashcard", "flashcards")} (${juntarLista(extras)}).`;
    return `Criei ${pl(k, "flashcard", "flashcards")} em nível misto.`;
  }
  return `Criei ${pl(k, plano.exigeNivel && !plano.falha ? `flashcard ${rotUm}` : "flashcard", plano.exigeNivel && !plano.falha ? `flashcards ${rotPl}` : "flashcards")}.`;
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
    const escolha = await janelaDecisaoFlashcards(plano, { emEstudio: !!origem.estudio, semFontes: !!origem.chat, semMaterial: !!origem.semFonte, semRepetir: !!origem.semRepetir });
    if (escolha === "cancelar") toast("Nada foi criado.", "ok", { grupo: "decisao" });
    if (escolha === "config") app.navigate("config");
    const pedir = { fontes: "Marque mais fontes e gere de novo.", ajustar: "Mude o pedido e gere de novo.", outra: "Escolha outra fonte e gere de novo." }[escolha];
    if (pedir) {
      toast(`Nada foi criado. ${pedir}`, "ok", { grupo: "decisao" });
      if (!origem.estudio && !origem.chat) {
        const { abrirSeletorEscopo } = await import("./screens/seletor-escopo.js");
        const tipo = plano.tipo || (plano.questoes ? (plano.formato === "ce" ? "ce" : "questoes") : "flashcards");
        abrirSeletorEscopo(app, { tipo, varias: true, preSel: escolha === "outra" ? [] : origem.preSel || [], topicoId: origem.topicoId || null, n: plano.pedidos, dificuldade: plano.dificuldade });
      }
    }
    // «Criar k» / «nível misto»: a tela que pediu já diz quantos foram criados.
    return escolha;
  });
}

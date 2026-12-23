// Peça pós-resposta da Onda 3a (frente 70): a MESMA em todos os lugares (prática normal e foco, Certo/Errado,
// Caderno de Erros, correção do simulado) e, a conversa, também no flashcard, na lei seca e no leitor.
//
//   Comentar com IA ....... um botão, sem campo. Resumido | Detalhado (segmentado), um selo. Fica na questão.
//   Perguntar à IA ........ conversa de vários turnos, guardada com a questão (store.conversas), em streaming.
//   Esta questão está errada? A revisão da IA da Onda 2 confere; a correção só entra se a pessoa aplicar.
//   Sua anotação .......... campo próprio (antes era o mesmo da pergunta à IA); aparece no Caderno de Erros.
//
// O estado da tela que não é dado (conversa aberta, resposta chegando, resultado da conferência, aba do
// comentário) mora aqui, em memória: um redesenho no meio do streaming não perde a resposta parcial.

import { esc, MOTIVOS_ERRO as MOTIVOS, msgErro } from "./util.js";
import { icone } from "./icones.js";
import { md, seloBadge, toast, avisoIA, comOcupado, confirmar } from "./ui.js";
import { chipsEscolha } from "./componentes.js";
import { explicacaoV2 } from "./explicacao-ia.js";
import { letrasNaOrdem } from "./letras-ordem.js";

const abertas = new Set(); // chave do alvo com a conversa aberta
const parciais = new Map(); // chave → texto da resposta chegando
const conferencias = new Map(); // questaoId → resultado de «Esta questão está errada?»
const abaComent = new Map(); // questaoId → "resumido" | "detalhado"
// Onda 6 (seção 8, decisão do usuário): errou → o professor comenta SOZINHO, sem clique. questaoId → "comentando" |
// "feito" | { erro }. Uma vez por questão na sessão; quem já tem comentário não pede de novo.
const autoComent = new Map();
export function comentarioAutomaticoLigado(store) { return store.get().config.comentarioAutoErro !== false; }
// Só a resposta dada AGORA (até 15 min) é comentada sozinha: erro antigo que reaparece na tela (Prática, Caderno,
// resultado de simulado) fica com o botão, senão abrir a Prática com 20 erros antigos disparava 20 pedidos (visto
// com IA real). E um pedido de cada vez, em fila: o plano grátis limita o ritmo por minuto.
export const JANELA_COMENTARIO_AUTO_MS = 15 * 60 * 1000;
export function respostaRecente(ultima, agora = Date.now()) {
  const t = ultima && ultima.data ? Date.parse(ultima.data) : NaN;
  return Number.isFinite(t) && agora - t >= -60000 && agora - t <= JANELA_COMENTARIO_AUTO_MS;
}
let filaComentAuto = Promise.resolve();
function iniciarComentarioAuto(store, qId, escolha) {
  storeDaTela = storeDaTela || store;
  autoComent.set(qId, "comentando");
  filaComentAuto = filaComentAuto.then(() => store.comentarQuestaoProfessor(qId, { escolha })
    .then(() => autoComent.set(qId, "feito"))
    .catch((e) => autoComent.set(qId, { erro: msgErro(e, "Não consegui comentar agora.") }))
    .finally(() => { try { window.dispatchEvent(new CustomEvent("mentor:conversa-atualizada", { detail: { tipo: "questao", id: qId, origem: "comentario-auto" } })); } catch (_) { /* fora do navegador */ } }));
}
function comentandoHTML() {
  return `<div class="ia-comentario pr-coment pr-coment-auto" role="status" aria-live="polite">
    <div class="pr-coment-auto-topo">${icone("sparkles")} <span>O professor está comentando o seu erro…</span></div>
    <div class="skel-doc" aria-hidden="true"><span class="skel skel-ln" style="width:92%"></span><span class="skel skel-ln" style="width:84%"></span><span class="skel skel-ln" style="width:60%"></span></div>
  </div>`;
}
const chaveAlvo = (tipo, id) => `${tipo}:${id}`;
// Conversas em andamento: o AbortController de cada uma (botão «Parar») e o prazo total de uma resposta.
const controles = new Map();
const PRAZO_CONVERSA_MS = 180000;
const SILENCIO_CONVERSA_MS = 90000; // depois do 1º pedaço: corta só se a resposta parar de chegar

// ---------- Comentário: Resumido | Detalhado ----------
// `ordem`: no simulado embaralhado, as letras citadas no comentário vão para a ordem que o aluno vê (C11).
export function comentarioHTML(c, qId, ordem = null) {
  if (!c) return "";
  const L = (t) => letrasNaOrdem(String(t || ""), ordem);
  if (typeof c === "string") return c.trim() ? `<div class="ia-comentario pr-coment">${seloBadge("amarelo")}<div class="pr-coment-corpo">${md(L(c))}</div></div>` : "";
  const resumido = L(String(c.resumido || "").trim()), detalhado = L(String(c.detalhado || "").trim());
  const complemento = explicacaoV2(c) ? L(String(c.complemento || "").trim()) : "";
  if (!resumido && !detalhado && !complemento) return "";
  const aba = abaComent.get(qId) || "resumido";
  // Auditoria F70–F72 (V1): os metadados (base da explicação, segunda leitura) ficam numa linha só, no rodapé.
  // A discordância da segunda leitura continua em destaque: ali o aluno tem algo a conferir.
  const conf = c.conferencia && ordem && Array.isArray(c.conferencia.erros) ? { ...c.conferencia, erros: c.conferencia.erros.map((e) => ({ trecho: L(e.trecho), certo: L(e.certo) })) } : c.conferencia;
  const meta = [];
  if (explicacaoV2(c) && c.base === "geral") meta.push(`<span data-tip="Não achei um trecho do seu material sobre o ponto; a explicação usa a lei, a doutrina e a jurisprudência.">explicação com conhecimento geral</span>`);
  if (conf && conf.status === "ok") meta.push(`<span class="is-ok">${icone("shield-check")} fundamentos conferidos por uma segunda leitura</span>`);
  // Auditoria R2 (V-N5): com a segunda leitura «ok», o selo não manda «confira» ao lado de «conferidos».
  const selo = conf && conf.status === "ok" ? seloBadge("amarelo").replace("Criado pelo Mentor · confira", "Criado pelo Mentor · conferido") : seloBadge("amarelo");
  const temDet = !!(detalhado && resumido) || !!complemento;
  const det = `${detalhado && resumido ? md(detalhado) : ""}${complemento ? `<blockquote class="rt-complemento">${md(complemento)}</blockquote>` : ""}`;
  return `<div class="ia-comentario pr-coment" data-aba="${aba}">
    <div class="pr-coment-topo">${selo}
      ${temDet ? `<div class="seg pr-seg" role="tablist" aria-label="Tamanho do comentário">
        <button type="button" role="tab" class="seg-btn${aba === "resumido" ? " is-on" : ""}" aria-selected="${aba === "resumido"}" data-action="pr-aba" data-q="${esc(qId)}" data-v="resumido">Resumido</button>
        <button type="button" role="tab" class="seg-btn${aba === "detalhado" ? " is-on" : ""}" aria-selected="${aba === "detalhado"}" data-action="pr-aba" data-q="${esc(qId)}" data-v="detalhado">Detalhado</button>
      </div>` : ""}
    </div>
    <div class="pr-coment-corpo pr-coment-resumido">${md(resumido || detalhado)}</div>
    ${temDet ? `<div class="pr-coment-corpo pr-coment-detalhado">${det}</div>` : ""}
    ${conf && conf.status === "ok" ? "" : conferenciaMsgHTML(conf)}
    ${meta.length ? `<div class="pr-coment-meta">${meta.join('<span aria-hidden="true">·</span>')}</div>` : ""}
  </div>`;
}

// ---------- Conversa (Perguntar à IA) ----------
// `alvo`: {tipo, id, titulo?, contexto?, rotulo?}. Mostra as mensagens guardadas, a resposta chegando e o campo.
export function conversaHTML(store, alvo, { placeholder = "Pergunte sobre esta questão…", ordem = null, escolha = null } = {}) {
  const k = chaveAlvo(alvo.tipo, alvo.id);
  const c = store.conversaDe(alvo.tipo, alvo.id);
  const msgs = (c && c.mensagens) || [];
  if (!abertas.has(k) && !msgs.length && !parciais.has(k)) return "";
  const bolha = (m) => `<div class="pr-msg ${m.who === "user" ? "pr-msg-aluno" : "pr-msg-ia"}">
      ${m.who === "user" ? "" : `<span class="pr-msg-quem">${icone("sparkles")} IA</span>`}
      <div class="pr-msg-txt">${m.who === "user" ? esc(m.texto).replace(/\n/g, "<br>") : md(m.texto)}</div>${m.who === "user" ? "" : conferenciaMsgHTML(m.conferencia)}</div>`;
  const chegando = parciais.has(k)
    ? `<div class="pr-msg pr-msg-ia is-chegando"><span class="pr-msg-quem">${icone("sparkles")} IA</span><div class="pr-msg-txt" data-pr-stream="${esc(k)}">${parciais.get(k) ? md(parciais.get(k)) : `<span class="mini-spin"></span> Pensando…`}</div></div>`
    : "";
  return `<div class="pr-conversa" data-pr-alvo="${esc(k)}">
    <div class="pr-conversa-topo"><span>${icone("message-square")} Conversa com a IA</span>${msgs.length ? `<span class="muted small">${msgs.length} ${msgs.length === 1 ? "mensagem" : "mensagens"}</span>` : ""}<span class="spacer"></span><button type="button" class="pr-no-assist" data-action="pr-no-assistente" data-tipo="${esc(alvo.tipo)}" data-id="${esc(alvo.id)}" aria-label="Continuar esta conversa no Assistente" data-tip="Continuar no Assistente, em painel maior. É a mesma conversa.">${icone("external-link")}</button></div>
    ${msgs.length || chegando ? `<div class="pr-msgs">${msgs.map(bolha).join("")}${chegando}</div>` : ""}
    <div class="pr-compor">
      <textarea class="pr-campo" rows="1" data-sem-rerender data-pr-campo="${esc(k)}" placeholder="${esc(placeholder)}" aria-label="Sua pergunta à IA" ${parciais.has(k) ? "disabled" : ""}></textarea>
      ${parciais.has(k)
        ? `<button type="button" class="btn btn-ghost btn-sm pr-parar" data-action="pr-parar" data-k="${esc(k)}" data-tip="Parar a resposta. A pergunta volta para o campo.">${icone("circle-stop")}<span>Parar</span></button>`
        : `<button type="button" class="btn btn-ia btn-sm pr-enviar" data-action="pr-enviar" data-tipo="${esc(alvo.tipo)}" data-id="${esc(alvo.id)}"${ordem ? ` data-ordem="${esc(ordem.join(","))}"` : ""}${Number.isInteger(escolha) ? ` data-escolha="${escolha}"` : ""} data-tip="Enviar (Enter). Shift+Enter quebra a linha.">${icone("send")}<span class="sr-only">Enviar</span></button>`}
    </div>
  </div>`;
}

// ---------- Peça inteira da questão ----------
// `ultima`: a tentativa mostrada (pode ser null no Caderno de erro manual). `foco`: atalho C no rótulo.
export function posRespostaHTML(store, q, ultima, { foco = false, motivo = true, ordem = null, discreto = false } = {}) {
  const atalho = foco ? " (atalho C)" : "";
  const errou = !!(ultima && !ultima.acertou);
  // A da tentativa é legado (D3); texto puro ali é nota do aluno da 0.36, nunca comentário da IA (auditoria G2).
  const coment = q.comentarioIA || (ultima && ultima.comentarioIA && typeof ultima.comentarioIA === "object" ? ultima.comentarioIA : null) || null;
  const conv = store.conversaDe("questao", q.id);
  const nConv = conv ? conv.mensagens.length : 0;
  const k = chaveAlvo("questao", q.id);
  const conf = conferencias.get(q.id);
  // Errou e ainda não há comentário: o professor comenta sozinho (escolha da tentativa ou do simulado).
  const escolhaErro = errou ? (ultima.id ? ultima.escolha : Number.isInteger(ultima.escolha) ? ultima.escolha : null) : null;
  if (errou && !coment && !autoComent.has(q.id) && ultima.id && store.tentativaDestaSessao && store.tentativaDestaSessao(ultima.id) && respostaRecente(ultima) && store.iaDisponivel() && comentarioAutomaticoLigado(store)) iniciarComentarioAuto(store, q.id, escolhaErro); // no C/E, 0 = Certo, 1 = Errado (a IA precisa saber o que foi marcado)
  const auto = autoComent.get(q.id); // Onda 6: com comentário pronto (ou chegando), o botão vira secundário
  const blocoComent = coment ? comentarioHTML(coment, q.id, ordem)
    : auto === "comentando" ? comentandoHTML()
    : auto && auto.erro ? `<p class="small pr-coment-falhou">${icone("triangle-alert")} ${esc(auto.erro)} Use <b>Comentar com IA</b> quando quiser.</p>`
    : "";
  const escolhaVista = ultima && !ultima.id && Number.isInteger(ultima.escolha) ? ultima.escolha : null;
  return `<div class="pos-resp" data-pr-q="${esc(q.id)}"${ordem ? ` data-pr-ordem="${esc(ordem.join(","))}"` : ""}${escolhaVista !== null ? ` data-pr-escolha="${escolhaVista}"` : ""}>
    ${errou && motivo && ultima.id ? chipsEscolha({ rotulo: "Por que errou?", opcoes: MOTIVOS, valor: ultima.motivoErro || "", acao: "pr-motivo", nome: "Motivo do erro", dados: { t: ultima.id } }) : ""}
    <div class="pr-acoes">
      <button type="button" class="btn ${coment || auto === "comentando" || discreto ? "btn-ghost" : "btn-ia"} btn-sm" data-action="pr-comentar"${auto === "comentando" && !coment ? " disabled" : ""} data-q="${esc(q.id)}" ${ultima && ultima.id ? `data-t="${esc(ultima.id)}"` : ""}${ultima && !ultima.id && Number.isInteger(ultima.escolha) ? ` data-e="${ultima.escolha}"` : ""} data-tip="${coment ? "Refaz o comentário do professor" : "O professor comenta o gabarito, com o artigo, a pegadinha e as conexões"}.${atalho}">${icone("sparkles")} ${coment ? "Comentar de novo" : auto === "comentando" ? "Comentando…" : "Comentar com IA"}</button>
      <button type="button" class="btn btn-ghost btn-sm${abertas.has(k) ? " is-on" : ""}" data-action="pr-perguntar" data-q="${esc(q.id)}" aria-expanded="${abertas.has(k) || nConv > 0}" data-tip="Converse com a IA sobre esta questão. A conversa fica guardada com ela.">${icone("message-square")} Perguntar à IA${nConv ? ` <span class="pr-badge">${nConv}</span>` : ""}</button>
      <button type="button" class="lnk pr-errada" data-action="pr-errada" data-q="${esc(q.id)}" data-tip="A IA confere o gabarito e a correção jurídica. Se achar erro, propõe a correção e você decide.">${icone("flag")} Esta questão está errada?</button>
    </div>
    ${conf ? conferenciaHTML(q, conf) : ""}
    ${blocoComent}
    ${conversaHTML(store, { tipo: "questao", id: q.id }, { ordem, escolha: ultima && !ultima.id && Number.isInteger(ultima.escolha) ? ultima.escolha : null })}
    <label class="pr-anot-rot">
      <span>Sua anotação</span>
      <textarea class="pr-anot" rows="1" data-sem-rerender data-pr-anot="${esc(q.id)}" placeholder="${errou ? "O que você quer lembrar deste erro (aparece no Caderno de Erros)" : "Uma nota sua sobre esta questão"}">${esc(q.anotacao || "")}</textarea>
    </label>
  </div>`;
}

const letra = (i) => String.fromCharCode(65 + i);
function conferenciaHTML(q, r) {
  if (r.carregando) return `<div class="pr-conf"><span class="mini-spin"></span> A IA está conferindo a questão…</div>`;
  if (r.veredito === "ok") return `<div class="pr-conf is-ok">${icone("shield-check")} <div><b>A IA confirmou o gabarito.</b> ${esc(r.motivo || "")}</div><button type="button" class="lnk" data-action="pr-conf-fechar" data-q="${esc(q.id)}" aria-label="Fechar">${icone("x")}</button></div>`;
  if (r.veredito === "descartar") return `<div class="pr-conf is-alerta">${icone("triangle-alert")} <div><b>A IA acha que esta questão não tem conserto.</b> ${esc(r.motivo || "")}<div class="pr-conf-acoes"><button type="button" class="btn btn-ghost btn-sm lnk-danger" data-action="pr-excluir-questao" data-q="${esc(q.id)}">Excluir a questão</button><button type="button" class="btn btn-ghost btn-sm" data-action="pr-conf-fechar" data-q="${esc(q.id)}">Manter</button></div></div></div>`;
  if (r.veredito === "corrigida" && r.correcao) {
    const c = r.correcao, ce = q.formato === "ce";
    const alts = ce ? `<div>Gabarito corrigido: <b>${c.gabarito === 0 ? "Certo" : "Errado"}</b></div>`
      : `<ol class="pr-conf-alts">${(c.alternativas || []).map((a, i) => `<li class="${i === c.gabarito ? "is-certa" : ""}"><b>${letra(i)})</b> ${esc(a)}${i === c.gabarito ? ` ${icone("check")}` : ""}</li>`).join("")}</ol>`;
    return `<div class="pr-conf is-alerta">${icone("triangle-alert")} <div><b>A IA encontrou erro e propõe esta correção.</b> ${esc(r.motivo || "")}
      <div class="pr-conf-prop"><div class="pr-conf-enun">${esc(c.enunciado || "")}</div>${alts}${c.justificativa ? `<div class="muted small">${esc(c.justificativa)}</div>` : ""}</div>
      <div class="pr-conf-acoes"><button type="button" class="btn btn-primary btn-sm" data-action="pr-aplicar" data-q="${esc(q.id)}">Aplicar a correção</button><button type="button" class="btn btn-ghost btn-sm" data-action="pr-conf-fechar" data-q="${esc(q.id)}">Manter como está</button></div>
    </div></div>`;
  }
  if (r.erro) return `<div class="pr-conf is-alerta">${icone("triangle-alert")} <div>${esc(r.erro)}</div><button type="button" class="lnk" data-action="pr-conf-fechar" data-q="${esc(q.id)}" aria-label="Fechar">${icone("x")}</button></div>`;
  return `<div class="pr-conf">${icone("info")} <div>Não foi possível conferir agora. ${esc(r.motivo || "")}</div><button type="button" class="lnk" data-action="pr-conf-fechar" data-q="${esc(q.id)}" aria-label="Fechar">${icone("x")}</button></div>`;
}

// ---------- Ações ----------
// `repintar()`: redesenha o que a tela mostra (no foco, o overlay; nas outras, um refresh). `alvoDe(tipo,id)`:
// para conversas que não são de questão (flashcard, dispositivo, trecho), o alvo completo com contexto.
export function acoesPosResposta(store, app, { repintar = () => app.refresh(), alvoDe = null } = {}) {
  repintarDaTela = repintar;
  storeDaTela = store;
  const enviar = async (tipo, id, root, extra = {}) => {
    const k = chaveAlvo(tipo, id);
    const campo = root.querySelector(`[data-pr-campo="${CSS.escape(k)}"]`);
    const texto = campo ? campo.value.trim() : "";
    if (!texto || parciais.has(k)) return;
    if (!store.iaDisponivel()) return avisoIA(app, "Perguntar à IA");
    const alvo = { ...((alvoDe && alvoDe(tipo, id)) || { tipo, id }), ...extra };
    abertas.add(k); parciais.set(k, "");
    if (campo) campo.value = "";
    // Auditoria F70–F72 (M1): «Parar» e prazo total. A escada de modelos com as esperas de insistência podia deixar
    // o aluno ~20 min em «Pensando…»; passado o prazo, a pergunta volta ao campo.
    const ctrl = new AbortController();
    const ctl = { ctrl, motivo: "" };
    controles.set(k, ctl);
    // Auditoria R2 (M-N1): o prazo de 3 min vale até o 1º pedaço; depois, só o silêncio (90 s sem pedaço novo) corta.
    // Antes a resposta longa que ainda estava chegando era cortada aos 3 min.
    let prazo = setTimeout(() => { ctl.motivo = "prazo"; ctrl.abort(); }, PRAZO_CONVERSA_MS);
    const renovar = () => { clearTimeout(prazo); prazo = setTimeout(() => { ctl.motivo = "silencio"; ctrl.abort(); }, SILENCIO_CONVERSA_MS); };
    let ultimoDesenho = 0, devolver = "";
    const desenhar = () => { const el = document.querySelector(`[data-pr-stream="${CSS.escape(k)}"]`); if (el) el.innerHTML = md(parciais.get(k) || ""); rolarConversa(k); };
    try {
      const p = store.perguntarNaConversa(alvo, texto, {
        signal: ctrl.signal,
        onChunk: (t) => { renovar(); parciais.set(k, String(t || "")); const agora = Date.now(); if (agora - ultimoDesenho > 60) { ultimoDesenho = agora; desenhar(); } },
      });
      repintar(); // mostra a pergunta e a bolha «Pensando…»
      rolarConversa(k);
      await p;
    } catch (e) {
      devolver = texto;
      if (ctl.motivo === "silencio") toast("A resposta da IA parou no meio. Deixei a sua pergunta no campo: envie de novo daqui a pouco.", "erro");
      else if (ctl.motivo === "prazo") toast("A IA está lenta agora e não respondeu em 3 minutos. Deixei a sua pergunta no campo: envie de novo daqui a pouco.", "erro");
      else if (ctl.motivo !== "aluno") toast(`${e && e.message ? e.message : "A IA não respondeu agora."} A sua pergunta voltou para o campo.`, "erro");
    } finally {
      clearTimeout(prazo);
      controles.delete(k);
      parciais.delete(k);
      repintar();
      rolarConversa(k);
      window.dispatchEvent(new CustomEvent("mentor:conversa-atualizada", { detail: { tipo, id, origem: "peca" } }));
      const cp = document.querySelector(`[data-pr-campo="${CSS.escape(k)}"]`);
      if (cp && devolver && !cp.value.trim()) cp.value = devolver;
      cp?.focus({ preventScroll: true });
    }
  };
  return {
    "pr-parar": (el) => {
      const ctl = controles.get(el.getAttribute("data-k"));
      if (ctl) { ctl.motivo = "aluno"; ctl.ctrl.abort(); }
    },
    "pr-motivo": (el) => {
      const tId = el.getAttribute("data-t");
      const valor = el.getAttribute("aria-pressed") === "true" ? "" : el.getAttribute("data-valor");
      store.setMotivoErro(tId, valor);
      const linha = el.closest(".chips-rapidos");
      if (linha) linha.outerHTML = chipsEscolha({ rotulo: "Por que errou?", opcoes: MOTIVOS, valor, acao: "pr-motivo", nome: "Motivo do erro", dados: { t: tId } });
    },
    "pr-comentar": async (el) => {
      if (!store.iaDisponivel()) return avisoIA(app, "Comentar com IA");
      const qId = el.getAttribute("data-q"), tId = el.getAttribute("data-t");
      const t = tId ? store.get().tentativas.find((x) => x.id === tId) : null;
      const e = el.hasAttribute("data-e") ? Number(el.getAttribute("data-e")) : null; // resposta do simulado
      const escolha = t ? (t.acertou ? null : t.escolha) : e;
      const r = await comOcupado(() => store.comentarQuestaoProfessor(qId, { escolha }), { botao: el, msg: "O professor está comentando…" });
      if (r === null) return;
      repintar();
    },
    "pr-aba": (el) => {
      const qId = el.getAttribute("data-q"), v = el.getAttribute("data-v");
      abaComent.set(qId, v);
      const box = el.closest(".pr-coment");
      if (box) { box.setAttribute("data-aba", v); box.querySelectorAll(".pr-seg .seg-btn").forEach((b) => { const on = b.getAttribute("data-v") === v; b.classList.toggle("is-on", on); b.setAttribute("aria-selected", String(on)); }); }
    },
    "pr-perguntar": (el) => {
      const qId = el.getAttribute("data-q"), k = chaveAlvo("questao", qId);
      if (abertas.has(k) && !store.conversaDe("questao", qId)) abertas.delete(k); else abertas.add(k);
      repintar();
      setTimeout(() => { const c = document.querySelector(`[data-pr-campo="${CSS.escape(k)}"]`); if (c) { c.focus({ preventScroll: true }); c.scrollIntoView({ block: "nearest", behavior: "smooth" }); } }, 30);
    },
    "pr-no-assistente": (el) => {
      const tipo = el.getAttribute("data-tipo"), id = el.getAttribute("data-id");
      // Na janela (lei seca, leitor), a janela fecha antes: o painel do Assistente fica por cima do resto.
      el.closest(".mm-overlay")?.querySelector(".mm-close")?.click();
      if (app.abrirConversaNoAssistente) app.abrirConversaNoAssistente({ tipo, id });
    },
    "pr-abrir-conversa": (el) => {
      const k = chaveAlvo(el.getAttribute("data-tipo"), el.getAttribute("data-id"));
      if (abertas.has(k) && !store.conversaDe(el.getAttribute("data-tipo"), el.getAttribute("data-id"))) abertas.delete(k); else abertas.add(k);
      repintar();
      setTimeout(() => document.querySelector(`[data-pr-campo="${CSS.escape(k)}"]`)?.focus({ preventScroll: true }), 30);
    },
    "pr-enviar": (el) => enviar(el.getAttribute("data-tipo"), el.getAttribute("data-id"), el.closest(".pr-conversa") || document, {
      ...(el.hasAttribute("data-ordem") ? { ordem: el.getAttribute("data-ordem").split(",").map(Number) } : {}),
      ...(el.hasAttribute("data-escolha") ? { escolha: Number(el.getAttribute("data-escolha")) } : {}),
    }),
    "pr-errada": async (el) => {
      if (!store.iaDisponivel()) return avisoIA(app, "Conferir a questão");
      const qId = el.getAttribute("data-q");
      conferencias.set(qId, { carregando: true }); repintar();
      try { conferencias.set(qId, (await store.conferirQuestaoComIA(qId)) || { veredito: "sem-revisao" }); }
      catch (e) { conferencias.set(qId, { erro: e && e.message ? e.message : "A IA não respondeu agora." }); }
      repintar();
    },
    "pr-aplicar": (el) => {
      const qId = el.getAttribute("data-q"), r = conferencias.get(qId);
      if (!r || !r.correcao) return;
      const q = store.aplicarCorrecaoQuestao(qId, r.correcao);
      conferencias.delete(qId);
      const rv = (q && q.corrigidaPelaIA && q.corrigidaPelaIA.reavaliacao) || {};
      const partes = [];
      if (rv.mudaram) partes.push(`${rv.mudaram === 1 ? "1 resposta sua mudou" : rv.mudaram + " respostas suas mudaram"} de resultado`);
      if (rv.anuladas) partes.push(`${rv.anuladas === 1 ? "1 resposta foi anulada" : rv.anuladas + " respostas foram anuladas"} (a alternativa marcada não existe mais)`);
      toast(`Questão corrigida. ${partes.length ? partes.join("; ") + "; o Caderno de Erros já está em dia." : "Suas respostas foram refeitas pela versão corrigida."}`, "ok");
      repintar();
    },
    "pr-conf-fechar": (el) => { conferencias.delete(el.getAttribute("data-q")); repintar(); },
    // Auditoria F70–F72 (L9): sem conserto, a questão pode sair do banco, e as respostas a ela, das contas e do Caderno.
    "pr-excluir-questao": async (el) => {
      const qId = el.getAttribute("data-q");
      if (!(await confirmar("Excluir esta questão? Ela sai do banco, e as suas respostas a ela saem do acerto, do Caderno de Erros e do histórico.", { ok: "Excluir" }))) return;
      conferencias.delete(qId);
      store.removerQuestao(qId);
      toast("Questão excluída. As respostas a ela saíram das suas contas.", "ok");
      repintar();
    },
  };
}

function rolarConversa(k) {
  const box = document.querySelector(`[data-pr-alvo="${CSS.escape(k)}"] .pr-msgs`);
  if (box) box.scrollTop = box.scrollHeight;
}

// Enter envia, Shift+Enter quebra a linha; o campo cresce com o texto; a anotação grava ao sair do campo.
// Ligado UMA vez por raiz (as telas redesenham o miolo, não a raiz).
export function ligarPosResposta(root, store) {
  if (!root || root.__prLigado) return;
  root.__prLigado = true;
  root.addEventListener("keydown", (e) => {
    const c = e.target.closest && e.target.closest("[data-pr-campo]");
    if (!c || e.key !== "Enter" || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    c.closest(".pr-compor")?.querySelector('[data-action="pr-enviar"]')?.click();
  });
  root.addEventListener("input", (e) => {
    const t = e.target;
    if (t.matches && t.matches("[data-pr-campo], [data-pr-anot]")) { t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 240) + "px"; }
  });
  root.addEventListener("change", (e) => {
    const t = e.target;
    if (t.matches && t.matches("[data-pr-anot]")) store.setAnotacaoQuestao(t.getAttribute("data-pr-anot"), t.value);
  });
}

// Para os testes e para as telas que precisam saber se há resposta chegando (não redesenhar por cima).
// A conversa mudou no Assistente (painel vinculado): a tela que mostra a mesma conversa repinta (inclusive no foco,
// onde o render global fica suspenso). Uma escuta só; vale o repintar da última tela ligada.
let repintarDaTela = null;
let storeDaTela = null;
// F74 (pendência da F73): o comentário do professor que chega em segundo plano (automático, ou a segunda leitura dele)
// troca só o bloco do comentário e o botão «Comentar» de cada questão na tela. Não redesenha a tela: o ··· aberto
// continua aberto, o campo com foco continua com o texto e o lugar da rolagem não muda. Devolve false quando a
// questão não está na tela.
export function atualizarComentarioNaTela(store, qId) {
  const q = store && (store.get().questoes || []).find((x) => x.id === qId);
  const blocos = [...document.querySelectorAll(`.pos-resp[data-pr-q="${CSS.escape(String(qId))}"]`)];
  if (!q || !blocos.length) return false;
  const auto = autoComent.get(qId);
  for (const b of blocos) {
    const ordem = b.getAttribute("data-pr-ordem") ? b.getAttribute("data-pr-ordem").split(",").map(Number) : null;
    const coment = q.comentarioIA || null;
    const html = coment ? comentarioHTML(coment, qId, ordem)
      : auto === "comentando" ? comentandoHTML()
      : auto && auto.erro ? `<p class="small pr-coment-falhou">${icone("triangle-alert")} ${esc(auto.erro)} Use <b>Comentar com IA</b> quando quiser.</p>`
      : "";
    const velho = b.querySelector(":scope > .pr-coment, :scope > .pr-coment-falhou");
    if (velho) { if (html) velho.outerHTML = html; else velho.remove(); }
    else if (html) (b.querySelector(":scope > .pr-conf") || b.querySelector(":scope > .pr-acoes")).insertAdjacentHTML("afterend", html);
    const bt = b.querySelector('[data-action="pr-comentar"]');
    if (bt && coment) {
      bt.classList.remove("btn-ia"); bt.classList.add("btn-ghost"); bt.disabled = false;
      bt.setAttribute("data-tip", `Refaz o comentário do professor.${/\(atalho C\)/.test(bt.getAttribute("data-tip") || "") ? " (atalho C)" : ""}`);
      bt.innerHTML = `${icone("sparkles")} Comentar de novo`;
    } else if (bt && auto && auto.erro) { bt.disabled = false; bt.innerHTML = `${icone("sparkles")} Comentar com IA`; }
    b.closest(".fq-qcard")?.classList.toggle("fq-qcard--ia", !!coment);
  }
  return true;
}
if (typeof window !== "undefined") window.addEventListener("mentor:conversa-atualizada", (e) => {
  const d = (e && e.detail) || {};
  if ((d.origem === "comentario-auto" || d.origem === "comentario-conf") && d.tipo === "questao") { atualizarComentarioNaTela(storeDaTela, d.id); return; }
  if (d.origem === "peca" || !repintarDaTela) return;
  if (document.querySelector(`[data-pr-alvo="${CSS.escape(chaveAlvo(d.tipo, d.id))}"], [data-pr-q="${CSS.escape(String(d.id))}"]`)) repintarPreservando(repintarDaTela);
});
// Repinta sem tirar a pessoa do que está digitando: os campos da peça (pergunta e anotação) mantêm o texto, o foco e o
// cursor. A conferência chega em segundo plano, a qualquer momento.
function repintarPreservando(repintar) {
  const campos = [...document.querySelectorAll("[data-pr-campo], [data-pr-anot]")].map((el) => ({ sel: el.hasAttribute("data-pr-campo") ? `[data-pr-campo="${CSS.escape(el.getAttribute("data-pr-campo"))}"]` : `[data-pr-anot="${CSS.escape(el.getAttribute("data-pr-anot"))}"]`, v: el.value, foco: document.activeElement === el, a: el.selectionStart, b: el.selectionEnd }));
  try { repintar(); } catch (_) { return; /* tela já saiu */ }
  for (const c of campos) {
    const el = document.querySelector(c.sel); if (!el) continue;
    if (el.value !== c.v) el.value = c.v;
    if (c.foco) { el.focus({ preventScroll: true }); try { el.setSelectionRange(c.a, c.b); } catch (_) { /* campo sem seleção */ } }
  }
}
// Selo da segunda leitura (Onda 3a, princípio 3), na fala da conversa e no comentário.
export function conferenciaMsgHTML(conf) {
  if (!conf || !conf.status) return "";
  if (conf.status === "conferindo") return `<div class="pr-msg-conf is-conf"><span class="mini-spin"></span> Conferindo artigos e precedentes…</div>`;
  if (conf.status === "ok") return `<div class="pr-msg-conf is-ok">${icone("shield-check")} Fundamentos conferidos por uma segunda leitura da IA</div>`;
  if (conf.status === "corrigida" && Array.isArray(conf.erros) && conf.erros.length) {
    // Duas leituras da IA podem divergir (teste real de 20/12/2026: a mesma conferência deu respostas diferentes sobre
    // a ADI 5953 em duas rodadas). Por isso a tela mostra a discordância como tal, e não como verdade.
    return `<div class="pr-msg-conf is-alerta"><div class="pr-msg-conf-tit">${icone("triangle-alert")} A segunda leitura da IA discorda</div><ul>${conf.erros.map((e) => `<li>${e.trecho ? `<span class="pr-msg-conf-disse">Onde diz: ${esc(e.trecho)}</span>` : ""}<span>${md(e.certo)}</span></li>`).join("")}</ul><div class="pr-msg-conf-nota">Quando as duas leituras divergem, confira no texto da lei antes de decorar. Você pode perguntar à IA sobre o ponto.</div></div>`;
  }
  return "";
}
// Abre a conversa de um alvo (o campo aparece mesmo sem mensagens).
export function abrirConversaPorAlvo(alvo) { abertas.add(chaveAlvo(alvo.tipo, alvo.id)); }
export const conversaChegando = (tipo, id) => parciais.has(chaveAlvo(tipo, id));

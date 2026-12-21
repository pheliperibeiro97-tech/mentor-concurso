// MENTOR — chat flutuante. Fase 2: persona ÚNICA (o mesmo Mentor da barra lateral,
// aqui em modo conversa), com MEMÓRIA persistente (últimas trocas guardadas no store,
// multi-turno no prompt) e STREAMING REAL (o texto chega token a token, com markdown
// formatado desde o primeiro pedaço; botão Parar disponível durante a geração).
import { iaDisponivel, pesquisaWebIndisponivel, responderChatStream, interpretarComando, planoDoResumo } from "./ia-provider.js";
import { contextoRoteador, consultaDeBusca, montarConversa, LIMITES as LIM_CONVERSA } from "./chat-contexto.js";
import { textosDecisao } from "./fc-decisao.js";
import { executarComando, motivoParaNaoExecutar, podeOferecerSemFonte, executarComAnexos, ACOES_COM_ANEXOS, focoDoPedido, anexosFalamDe, resumoPropostaAnexos } from "./chat-acoes.js";
import { lerArquivoFonte } from "./leitura-fontes.js";
import { trechosDaFonte, selecionarTrechos } from "./fontes-multi.js";
import { tetoDosAnexos, juntarAnexosEMaterial } from "./chat-orcamento.js";

// v0.25: os MESMOS formatos do Estúdio de geração (seletor-escopo.js), lidos pelo mesmo leitor.
const ACEITA_ANEXO = ".pdf,.docx,.xlsx,.xlsm,.csv,.tsv,.pptx,.txt,.md,image/*";
import { esc, humanizarErroIA, urlSegura, msgErro } from "./util.js";
import { icone } from "./icones.js";
import { skeletonDoc, plural, abrirJanela, toast, confirmar } from "./ui.js";
import { registrarAtividade } from "./atividade.js";
import { rotuloDocumento } from "./estrutura.js";
import { botaoDitadoHTML, faixaDitadoHTML, ligarDitado } from "./chat-ditado.js";
import { mdChat, semMarcaIncompleta, respostaSoDeConhecimentoGeral } from "./chat-complemento.js";
import { origemDaResposta, origemValida, descricaoApoio } from "./chat-origem.js";
import { conferenciaMsgHTML } from "./pos-resposta.js";

export function montarChat(store, app) {
  if (document.getElementById("chat-fab")) return;

  const fab = document.createElement("button");
  fab.id = "chat-fab";
  fab.className = "chat-fab";
  fab.title = "Mentor: pergunte ou peça uma ação. Eu proponho, você confirma";
  // Ícone do Mentor = símbolo de IA (estrelinhas) VIVO: brilha/pisca (twinkle) e o
  // círculo tem pulso próprio. Assinatura da inteligência, distinta do orb dos cartões.
  fab.innerHTML = icone("sparkles");

  const panel = document.createElement("div");
  panel.id = "chat-panel";
  panel.className = "chat-panel oculto";
  panel.innerHTML = `
    <div class="chat-head">
      <div class="chat-head-id"><span class="chat-titulo">Conversa com o Mentor</span><div class="chat-sub">Tira dúvidas e faz tarefas com o seu ok</div></div>
      <span class="spacer"></span>
      <button class="chat-exp" title="Expandir / recolher o chat" aria-pressed="false">${icone("maximize")}</button>
      <button class="chat-x" title="Fechar">${icone("x")}</button>
    </div>
    <div class="chat-assunto" hidden>
      <span class="chat-assunto-et"><span class="chat-assunto-txt"></span><button type="button" class="chat-assunto-x">${icone("x")}</button></span>
      <p class="chat-assunto-envia"></p>
    </div>
    <div class="chat-vinculo" hidden>
      <span class="chat-vinculo-txt"></span>
      <button type="button" class="btn btn-ghost btn-sm chat-vinculo-sair" aria-label="Falar de outra coisa"><span class="so-largo">Falar de outra coisa</span><span class="so-estreito">Outro assunto</span></button>
    </div>
    <div class="chat-webbar">
      <button class="chat-web" aria-pressed="false" title="Busca ao vivo na internet. Requer uma IA conectada com suporte a busca na web.">${icone("globe")} Buscar na web: desligada</button>
      <span class="spacer"></span>
      <button class="chat-limpar" title="Apagar a conversa (inclusive a memória salva)">Limpar conversa</button>
    </div>
    <div class="chat-msgs" id="chat-msgs"></div>
    <div class="chat-anexos" hidden></div>
    ${faixaDitadoHTML()}
    <div class="chat-input vazio">
      <!-- Frente 66 (D-66e): campo em pílula com o clipe DENTRO; microfone e enviar fora, só o ícone. -->
      <div class="chat-campo">
      <textarea id="chat-in" rows="1" aria-label="Mensagem para o Mentor" placeholder="Pergunte ou peça uma ação"></textarea>
      <label class="chat-clip" tabindex="0" role="button" title="Anexar arquivos: PDF, Word (.docx), Excel (.xlsx, .xlsm), CSV, TSV, PowerPoint (.pptx), texto (.txt, .md) ou imagem. Vários de uma vez." aria-label="Anexar arquivos">${icone("paperclip")}<input type="file" multiple accept="${ACEITA_ANEXO}" hidden /></label>
      </div>
      ${botaoDitadoHTML()}
      <button id="chat-send" title="Enviar">${icone("send")}</button>
    </div>`;

  document.body.appendChild(fab);
  document.body.appendChild(panel);

  const msgs = panel.querySelector("#chat-msgs");
  const input = panel.querySelector("#chat-in");
  let ditado = null; // v0.27: microfone do compositor (chat-ditado.js), ligado mais abaixo
  // v0.25: em telas de até 380 px (ex.: 360×740) «Pergunte ou peça uma ação» quebrava em duas
  // linhas e a segunda ficava cortada pela altura do campo. Ali o texto encurta; no resto, igual.
  // Frente 66: com o clipe dentro da pílula, o texto longo quebrava também em 390 px → 440 px.
  const mqEstreito = window.matchMedia("(max-width: 440px)");
  const ajustarPlaceholder = () => { if (panel.classList.contains("is-vinculo")) return; input.placeholder = mqEstreito.matches ? "Pergunte ou peça algo" : "Pergunte ou peça uma ação"; };
  ajustarPlaceholder();
  mqEstreito.addEventListener("change", ajustarPlaceholder);

  // MEMÓRIA: rehidrata a conversa salva (o Mentor não tem mais amnésia entre sessões).
  // ASSUNTO DA CONVERSA (tela nova do Mentor, 09/12/2026). «Conversar sobre este plano» abre o
  // chat com a etiqueta «Conversando sobre: …». Enquanto ela está ativa, o resumo do assunto vai
  // junto com cada mensagem (store.contextoChatMentor({ proposta })); o × a tira e o envio para.
  // { id, rotulo, resumo: () => texto, limite, saudacao: () => html }. Não é salvo: vive na sessão.
  let assunto = null;
  const barraAssunto = panel.querySelector(".chat-assunto");
  const resumoAssunto = () => { try { return assunto ? String(assunto.resumo() || "") : ""; } catch (_) { return ""; } };
  const cercaDe = (n) => Math.max(50, Math.round(n / 50) * 50);
  function renderAssunto() {
    barraAssunto.hidden = !assunto;
    if (!assunto) return;
    barraAssunto.querySelector(".chat-assunto-txt").innerHTML = `Conversando sobre: <b>${esc(assunto.rotulo)}</b>`;
    const x = barraAssunto.querySelector(".chat-assunto-x");
    x.setAttribute("aria-label", `Tirar o assunto e parar de enviar ${assunto.rotulo}`);
    x.title = `Tirar o assunto e parar de enviar ${assunto.rotulo}`;
    const n = resumoAssunto().length;
    barraAssunto.querySelector(".chat-assunto-envia").textContent = `Vai junto com cada mensagem: ${assunto.envia || assunto.rotulo} (cerca de ${cercaDe(n)} caracteres)`;
  }
  barraAssunto.querySelector(".chat-assunto-x").addEventListener("click", () => {
    encerrarAssunto(assunto && assunto.id, { aviso: true });
    input.focus();
  });
  function encerrarAssunto(id, { aviso = false } = {}) {
    if (!assunto || (id && assunto.id !== id)) return;
    const rot = assunto.rotulo;
    assunto = null;
    renderAssunto();
    msgs.querySelectorAll(".chat-ctx-msg").forEach((m) => m.remove());
    if (!store.chatHistorico().length) renderConversa();
    else if (aviso) {
      const d = document.createElement("div");
      d.className = "chat-msg bot chat-assunto-fim";
      d.innerHTML = `<p class="chat-nota">${icone("x")} Parei de enviar ${esc(rot)}. As próximas mensagens vão sem ela.</p>`;
      msgs.appendChild(d);
      msgs.scrollTop = msgs.scrollHeight;
    }
  }

  // ONDA 3a (Decisão 2): o Assistente mostra a MESMA conversa da questão (ou do flashcard, do dispositivo, do
  // trecho). Enquanto o vínculo está ativo, o que se escreve aqui vai para aquela conversa (store.conversas) e
  // aparece também embaixo da questão. «Falar de outra coisa» desfaz o vínculo só neste momento; a conversa
  // continua guardada e o chat geral mostra o link para voltar a ela.
  let vinculo = null; // { tipo, id }
  let vincEnviando = false;
  const barraVinc = panel.querySelector(".chat-vinculo");
  function renderVinculo() {
    barraVinc.hidden = !vinculo;
    panel.classList.toggle("is-vinculo", !!vinculo);
    input.placeholder = vinculo ? `Pergunte sobre ${ARTIGO_ALVO[vinculo.tipo] || "este conteúdo"}…` : "";
    if (!vinculo) { ajustarPlaceholder(); return; }
    const t = tituloDoAlvo(store, vinculo.tipo, vinculo.id);
    barraVinc.querySelector(".chat-vinculo-txt").innerHTML = `${icone("message-square")}<span class="chat-vinculo-col"><span class="chat-vinculo-rot">Conversando sobre: <b>${esc(ROTULO_ALVO[vinculo.tipo] || "Conteúdo")}</b></span><span class="chat-vinculo-tit" title="${esc(t)}">${esc(t)}</span></span>`;
  }
  function renderConversaVinculada() {
    const c = store.conversaDe(vinculo.tipo, vinculo.id);
    const lista = (c && c.mensagens) || [];
    msgs.innerHTML = lista.length
      ? lista.map((m) => `<div class="chat-msg ${m.who === "user" ? "user" : "bot"}">${m.who === "user" ? esc(m.texto) : mdChat(m.texto) + conferenciaMsgHTML(m.conferencia)}</div>`).join("")
      : `<div class="chat-msg bot"><p>Pergunte o que quiser sobre ${esc(ARTIGO_ALVO[vinculo.tipo] || "este conteúdo")}. É a mesma conversa que aparece embaixo dela${vinculo.tipo === "questao" ? "" : ""}: o que você escrever aqui fica lá também.</p></div>`;
    msgs.scrollTop = msgs.scrollHeight;
  }
  function recentesVinculadas() {
    const lim = Date.now() - 30 * 864e5;
    const cs = (store.get().conversas || []).filter((c) => c.alvo && (c.mensagens || []).length && Date.parse(c.atualizadoEm || 0) > lim)
      .sort((a, b) => String(b.atualizadoEm).localeCompare(String(a.atualizadoEm))).slice(0, 3);
    if (!cs.length) return "";
    return `<div class="chat-vinc-recentes"><span class="chat-vinc-rot">${icone("message-square")} Conversas que você começou no estudo</span>${cs.map((c) => `<button type="button" class="chat-vinc-link" data-vinc-tipo="${esc(c.alvo.tipo)}" data-vinc-id="${esc(c.alvo.id)}"><b>${esc(ROTULO_ALVO[c.alvo.tipo] || "Conteúdo")}</b> ${esc(tituloDoAlvo(store, c.alvo.tipo, c.alvo.id))} <span class="muted">· ${c.mensagens.length}</span></button>`).join("")}</div>`;
  }
  // `extra`: a ordem das alternativas e a escolha que o aluno VÊ (simulado embaralhado), lidas da peça na tela (L1).
  let vinculoDaTela = false; // vinculado pelo botão flutuante, a partir da peça na tela: acompanha a próxima questão
  function vincular(tipo, id, extra = null, daTela = false) {
    vinculo = tipo && id ? { tipo, id, ...(extra || {}) } : null;
    vinculoDaTela = !!(vinculo && daTela);
    renderVinculo();
    renderConversa();
  }
  // Onda 3c (C8): aberto pelo botão flutuante com uma questão já respondida (ou um cartão já virado) na tela, o
  // Assistente abre falando DELA, como o ícone da peça. Respondida e virado, só: antes disso a conversa mostraria
  // o gabarito. «Falar de outra coisa» vale para aquele item: o botão não o vincula de novo até mudar de item.
  let recusado = null;
  function alvoDaTela() {
    const visivel = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight; };
    const foco = document.querySelector(".fc-foco");
    if (foco) {
      const q = foco.querySelector(".fq-qcard.is-answered[data-id]");
      if (q) return { tipo: "questao", id: q.dataset.id };
      const c = foco.querySelector(".fq-card.is-flipped[data-id]");
      if (c) return { tipo: "flashcard", id: c.dataset.id };
      return null;
    }
    if (document.querySelector(".mm-overlay")) return null; // janela aberta: o ícone da própria peça resolve
    const pecas = [...document.querySelectorAll(".pos-resp[data-pr-q]")].filter(visivel);
    if (pecas.length !== 1) return null;
    const d = pecas[0].dataset;
    return { tipo: "questao", id: d.prQ, ...(d.prOrdem ? { ordem: d.prOrdem.split(",").map(Number) } : {}), ...(d.prEscolha ? { escolha: Number(d.prEscolha) } : {}) };
  }
  const mesmo = (a, b) => !!a && !!b && a.tipo === b.tipo && String(a.id) === String(b.id);
  barraVinc.querySelector(".chat-vinculo-sair").addEventListener("click", () => { recusado = vinculo; vincular(null); input.focus(); });
  async function processarVinculado(q) {
    const alvo = { ...vinculo };
    vincEnviando = true;
    const ul = document.createElement("div"); ul.className = "chat-msg user"; ul.textContent = q;
    const bot = document.createElement("div"); bot.className = "chat-msg bot"; bot.innerHTML = `<span class="chat-pensando">${icone("sparkles")} pensando…</span>`;
    if (msgs.querySelector(".chat-msg") && !store.conversaDe(alvo.tipo, alvo.id)) msgs.innerHTML = "";
    // Auditoria F70–F72 (M1): «Parar» e prazo total (3 min), como na peça. Sem resposta, a pergunta volta ao campo.
    const ctrl = new AbortController();
    let motivo = "", nota = "";
    const parar = document.createElement("p"); parar.className = "chat-nota chat-parar-linha";
    parar.innerHTML = `<button class="lnk chat-parar">${icone("circle-stop")} Parar</button>`;
    parar.querySelector(".chat-parar").addEventListener("click", () => { motivo = "aluno"; ctrl.abort(); });
    // Auditoria R2 (M-N1): 3 min até o 1º pedaço; depois, só o silêncio (90 s sem pedaço novo) corta.
    let prazo = setTimeout(() => { motivo = "prazo"; ctrl.abort(); }, 180000);
    const renovar = () => { clearTimeout(prazo); prazo = setTimeout(() => { motivo = "silencio"; ctrl.abort(); }, 90000); };
    msgs.append(ul, bot, parar); msgs.scrollTop = msgs.scrollHeight;
    try {
      let ult = 0;
      const r = await store.perguntarNaConversa(alvo, q, { signal: ctrl.signal, onChunk: (t) => { renovar(); const agora = Date.now(); if (agora - ult < 60) return; ult = agora; bot.innerHTML = mdChat(t); msgs.scrollTop = msgs.scrollHeight; } });
      if (!r) bot.innerHTML = `<p class="chat-nota">A IA não respondeu agora. A sua pergunta ficou guardada; envie de novo em instantes.</p>`;
    } catch (e) {
      if (motivo !== "aluno") console.error(e);
      nota = motivo === "aluno" ? "" : motivo === "silencio" ? "A resposta da IA parou no meio. A sua pergunta voltou para o campo: envie de novo daqui a pouco." : motivo === "prazo" ? "A IA está lenta agora e não respondeu em 3 minutos. A sua pergunta voltou para o campo: envie de novo daqui a pouco." : `${humanizarErroIA(e) || "A IA não respondeu agora."} A sua pergunta voltou para o campo.`;
      if (!input.value.trim()) input.value = q;
    } finally {
      clearTimeout(prazo);
      parar.remove();
      vincEnviando = false;
      if (vinculo && vinculo.tipo === alvo.tipo && vinculo.id === alvo.id) renderConversaVinculada();
      if (nota) { const n = document.createElement("p"); n.className = "chat-nota"; n.textContent = nota; msgs.append(n); msgs.scrollTop = msgs.scrollHeight; }
      window.dispatchEvent(new CustomEvent("mentor:conversa-atualizada", { detail: alvo }));
    }
  }

  function renderConversa() {
    if (vinculo) return renderConversaVinculada();
    const hist = store.chatHistorico();
    if (!hist.length) {
      msgs.innerHTML = recentesVinculadas() + (assunto && assunto.saudacao ? assunto.saudacao() : msgInicial(store, app.rotaAtual));
      return;
    }
    msgs.innerHTML = recentesVinculadas() + hist
      .map((m) => `<div class="chat-msg ${m.who}">${m.who === "user" ? esc(m.texto) : mdChat(m.texto) + rodapeReaberto(store, m.origem)}</div>`)
      .join("");
    msgs.scrollTop = msgs.scrollHeight;
  }
  renderConversa();

  // Fechado, o painel some só visualmente (classe .oculto) — sem `inert`, o #chat-in
  // continuava focável por Tab e recebendo texto "no escuro". `inert` desativa foco e
  // interação de TODOS os filhos (suportado no Chromium/WebView2); o tabIndex=-1 no
  // textarea é cinto de segurança extra.
  // v0.25: a saudação era montada UMA vez, na abertura do app — os tópicos dos exemplos e as
  // sugestões da tela atual (app.rotaAtual) ficavam congelados. Conversa vazia: remonta ao abrir.
  const atualizarSaudacao = () => { if (!store.chatHistorico().length) renderConversa(); };
  const abrir = () => {
    atualizarSaudacao();
    panel.classList.remove("oculto");
    panel.removeAttribute("inert");
    input.removeAttribute("tabindex");
    fab.classList.add("ativo");
    if (ditado) ditado.atualizar();
    input.focus();
  };
  const fechar = () => {
    if (ditado) ditado.cancelar(); // nada de microfone aberto com o painel escondido
    panel.classList.add("oculto");
    panel.setAttribute("inert", "");
    input.tabIndex = -1;
    fab.classList.remove("ativo");
  };
  fechar(); // estado inicial coerente (nasce oculto → também inerte)
  fab.addEventListener("click", () => {
    if (!panel.classList.contains("oculto")) return fechar();
    const t = alvoDaTela();
    // Mesma questão já vinculada (pelo ícone da peça, por exemplo): só atualiza a ordem e a escolha vistas na tela.
    if (t && mesmo(t, vinculo)) { vinculo = { ...vinculo, ordem: t.ordem, escolha: t.escolha }; vinculoDaTela = true; }
    else if (t && !mesmo(t, recusado)) vincular(t.tipo, t.id, t, true);
    abrir();
  });
  panel.querySelector(".chat-x").addEventListener("click", fechar);
  // ÉPOCA DA CONVERSA. Cada «Limpar conversa» abre uma época nova: o que foi pedido antes dela
  // (resposta chegando, roteador, proposta, execução) é cancelado ou descartado ao voltar, sem
  // gravar no histórico nem aparecer na tela. Sem isto, a resposta em andamento era gravada
  // DEPOIS da limpeza e a conversa apagada «voltava».
  let epoca = 0;
  let epProc = 0; // época da mensagem em processamento (uma por vez)
  let ctrlAtual = null; // stream da resposta em andamento, para cancelar na limpeza
  const vivo = () => epProc === epoca;
  panel.querySelector(".chat-limpar").addEventListener("click", () => {
    epoca++;
    if (ctrlAtual) { try { ctrlAtual.abort(); } catch (_) { /* já terminou */ } }
    fila.splice(0);
    renderFila();
    store.chatLimpar();
    for (const k of Object.keys(anexos)) delete anexos[k];
    renderAnexos();
    renderConversa();
  });

  // ---------- ANEXOS (v0.25) ----------
  // Ficam só NESTA conversa e só na memória (não vão para o histórico salvo nem para a nuvem):
  // valem para as próximas mensagens até você tirar ou limpar a conversa. A leitura é a do
  // Estúdio (leitura-fontes.js): PDF escaneado e imagem precisam da IA, e o que não foi lido é dito.
  const anexos = {}; // id → { nome, secoes, avisos, pendentes, resumo, texto, arquivo }
  let lendoAnexos = 0;
  let lendoTxt = "";
  const barraAnexos = panel.querySelector(".chat-anexos");
  const inputArq = panel.querySelector(".chat-clip input");
  function renderAnexos() {
    const lista = Object.entries(anexos);
    barraAnexos.hidden = !lista.length && !lendoAnexos;
    barraAnexos.innerHTML =
      lista.map(([id, a]) => {
        const pend = a.pendentes && ((a.pendentes.paginas || []).length || (a.pendentes.imagens || []).length);
        const info = `${(a.texto || "").length.toLocaleString("pt-BR")} caracteres${pend ? " · parte não lida" : ""}`;
        return `<span class="chat-anexo${pend ? " parcial" : ""}" title="${esc(a.nome)}: ${esc(info)}${a.avisos && a.avisos.length ? "\n" + esc(a.avisos.join("\n")) : ""}">${icone("file-text")}<span class="chat-anexo-nome">${esc(a.nome)}</span><button class="chat-anexo-x" data-anexo="${esc(id)}" aria-label="Tirar ${esc(a.nome)}" title="Tirar">${icone("x")}</button></span>`;
      }).join("") +
      // Avisos da leitura, em TRÊS pesos (num item recolhido; abertos tomavam o painel inteiro):
      //  · conteúdo NÃO lido (páginas, imagens, gráficos, itens pulados) → destaque, com alerta;
      //  · codificação (CSV/TXT fora de UTF-8) → só uma nota: o texto foi lido, os acentos podem ter trocado;
      //  · demais notas (fórmulas, abas vazias, células com erro) → «Notas da leitura».
      // «Lidas todas as N páginas» é confirmação, não aviso: não entra.
      (() => {
        const tipo = (x) => (/não lid|pulad|sem texto/i.test(x) ? "falta" : /windows-1252|utf-8|codifica/i.test(x) ? "cod" : "nota");
        const avisosDe = (a) => (a.avisos || []).filter((x) => !/^lidas? tod/i.test(x));
        const comAviso = lista.filter(([, a]) => avisosDe(a).length).map(([id, a]) => [id, { ...a, avisos: avisosDe(a) }]);
        if (!comAviso.length) return "";
        const pend = (a) => ((a.pendentes || {}).paginas || []).length + ((a.pendentes || {}).imagens || []).length;
        const faltou = comAviso.filter(([, a]) => pend(a) || a.avisos.some((x) => tipo(x) === "falta")).length;
        const soCod = !faltou && comAviso.every(([, a]) => a.avisos.every((x) => tipo(x) === "cod"));
        const arq = (n) => (n === 1 ? "1 arquivo" : `${n} arquivos`);
        const rot = faltou
          ? `Parte não lida em ${arq(faltou)}`
          : soCod
          ? `Acentos podem ter saído trocados em ${comAviso.length === 1 ? esc(comAviso[0][1].nome) : arq(comAviso.length)}`
          : `Notas da leitura (${arq(comAviso.length)})`;
        const linhas = comAviso.map(([, a]) => {
          const ordem = { falta: 0, cod: 1, nota: 2 };
          const av = [...a.avisos].sort((x, y) => ordem[tipo(x)] - ordem[tipo(y)]);
          return `<p><b>${esc(a.nome)}</b>: ${av.map((x) => (tipo(x) === "falta" ? `<span class="chat-aviso-falta">${esc(x)}</span>` : esc(x))).join(" ")}</p>`;
        }).join("");
        const onde = faltou ? `<p>Para ler o que faltou, use o Estúdio de geração (Materiais › Gerar com IA › Arquivos), que tem <b>Ler as que faltaram</b>. Aqui, o Mentor usa só o que foi lido.</p>` : "";
        return `<details class="chat-anexos-aviso${faltou ? " falta" : " leve"}"><summary>${icone(faltou ? "triangle-alert" : "info")}<span>${rot}</span></summary>${linhas}${onde}</details>`;
      })() +
      (lendoAnexos ? `<span class="chat-anexo lendo"><span class="orb orb-xs is-thinking" aria-hidden="true"></span><span class="chat-anexo-nome">${esc(lendoTxt || "Lendo o arquivo…")}</span></span>` : "");
  }
  async function anexar(files) {
    files = [...(files || [])];
    if (!files.length) return;
    lendoAnexos += files.length;
    renderAnexos();
    for (const f of files) {
      try {
        // O mesmo arquivo (nome e tamanho) não entra duas vezes — arrastar de novo duplicava.
        if (Object.values(anexos).some((x) => x.nome === f.name && x.arquivo && x.arquivo.size === f.size)) {
          toast(`${f.name} já está anexado.`);
          lendoAnexos--; renderAnexos();
          continue;
        }
        const r = await lerArquivoFonte(f, store.get().config, { progresso: (t) => { lendoTxt = t; renderAnexos(); } });
        const id = "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        anexos[id] = { ...r, nome: f.name, arquivo: f };
        if (r.pendentes && ((r.pendentes.paginas || []).length || (r.pendentes.imagens || []).length)) {
          toast(`${f.name}: parte não foi lida (páginas escaneadas ou imagens sem IA). Para ler tudo, use o Estúdio de geração.`, "erro", { duracao: 9000 });
        }
      } catch (err) {
        toast(`${f.name}: ${err && err.code && err.message ? err.message : "não consegui ler. O arquivo pode estar corrompido ou protegido por senha."}`, "erro", { duracao: 9000 });
      }
      lendoAnexos--;
      lendoTxt = "";
      renderAnexos();
    }
    input.focus();
  }
  inputArq.addEventListener("change", (e) => { anexar(e.target.files); e.target.value = ""; });
  // v0.27b: o clipe também abre pelo teclado (Tab até ele, Enter ou Espaço).
  panel.querySelector(".chat-clip").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inputArq.click(); } });
  barraAnexos.addEventListener("click", (e) => {
    const x = e.target.closest(".chat-anexo-x");
    if (!x) return;
    delete anexos[x.getAttribute("data-anexo")];
    renderAnexos();
  });
  // Arrastar e soltar sobre o painel.
  panel.addEventListener("dragover", (e) => {
    if (![...(e.dataTransfer?.types || [])].includes("Files")) return;
    e.preventDefault();
    panel.classList.add("soltando");
  });
  panel.addEventListener("dragleave", (e) => { if (!panel.contains(e.relatedTarget)) panel.classList.remove("soltando"); });
  panel.addEventListener("drop", (e) => {
    if (!e.dataTransfer || !e.dataTransfer.files.length) return;
    e.preventDefault();
    panel.classList.remove("soltando");
    anexar(e.dataTransfer.files);
  });
  const temAnexos = () => Object.keys(anexos).length > 0;
  const nomesAnexos = () => Object.values(anexos).map((a) => a.nome);
  // Trechos dos anexos que acompanham uma PERGUNTA: os que mais falam dela; se nenhum fala
  // (ex.: «do que trata este arquivo?»), uma amostra do arquivo inteiro. `teto`: tetoDosAnexos (D-64c).
  async function trechosDosAnexos(q, teto) {
    const porFonte = [];
    for (const [id, a] of Object.entries(anexos)) {
      const fonte = { id: "arq:" + id, tipo: "arquivo", titulo: a.nome, topicoId: null };
      porFonte.push({ fonte, trechos: await trechosDaFonte(store, fonte, anexos) });
    }
    let { escolhidos } = selecionarTrechos(porFonte, q, teto);
    if (!escolhidos.length) ({ escolhidos } = selecionarTrechos(porFonte, "", teto));
    return escolhidos.map((t) => ({ tipo: "anexo", trecho: t.texto, origem: t.rotulo || t.fonte.titulo }));
  }
  // Expandir / recolher o painel (tamanho padrão menor, opção de ampliar).
  panel.querySelector(".chat-exp").addEventListener("click", (e) => {
    const exp = panel.classList.toggle("expandido");
    // Frente 66: o ícone acompanha o estado (expandir ↔ recolher).
    e.currentTarget.innerHTML = icone(exp ? "minimize" : "maximize");
    e.currentTarget.setAttribute("aria-pressed", String(exp));
    input.focus();
  });

  // Busca na web (Google Search grounding via IA): interruptor claro, desligado no primeiro uso e
  // LEMBRADO depois neste aparelho (B17 da auditoria da frente 70: nascia desligado a cada abertura).
  const CHAVE_WEB = "mentor-chat-web";
  let webOn = false;
  try { webOn = localStorage.getItem(CHAVE_WEB) === "1"; } catch (_) {}
  const webBtn = panel.querySelector(".chat-web");
  const semPesquisa = () => { try { return pesquisaWebIndisponivel(store.get().config || {}); } catch (_) { return false; } };
  function atualizaWeb() {
    const indisp = webOn && semPesquisa();
    webBtn.innerHTML = icone("globe") + (indisp ? " Buscar na web: indisponível" : webOn ? " Buscar na web: ligada" : " Buscar na web: desligada");
    webBtn.classList.toggle("ativo", webOn && !indisp);
    webBtn.classList.toggle("indisponivel", indisp);
    webBtn.setAttribute("aria-pressed", webOn ? "true" : "false");
    webBtn.title = indisp
      ? "O Google não oferece pesquisa na web para a sua chave agora (contas novas do plano grátis não têm). Respondo pelo que sei; confira leis e prazos na fonte oficial. Toque para desligar."
      : webOn
        ? "Busca ao vivo na internet ativada. Toque para desativar."
        : "Busca ao vivo na internet (desativada). Toque para ativar.";
  }
  webBtn.addEventListener("click", () => {
    webOn = !webOn;
    try { localStorage.setItem(CHAVE_WEB, webOn ? "1" : "0"); } catch (_) {}
    atualizaWeb();
    add(
      webOn && semPesquisa()
        ? `<p class="chat-nota">${icone("globe")} Busca na web <b>ligada</b>, mas o Google não oferece pesquisa para a sua chave agora (contas novas do plano grátis não têm). Respondo pelo que sei e aviso; confira leis e prazos na fonte oficial.</p>`
        : webOn
        ? `<p class="chat-nota">${icone("globe")} Busca na web <b>ligada</b>. As respostas virão com fontes da internet: confira sempre, leis e prazos mudam. Se a pesquisa não estiver disponível para a sua chave, respondo sem ela e aviso.</p>`
        : `<p class="chat-nota">${icone("globe")} Busca na web desligada. Volto a responder pelo seu material e pelo que eu já sei.</p>`,
      "bot"
    );
  });
  atualizaWeb();

  function add(html, who) {
    if (!vivo()) return; // pedido de antes de «Limpar conversa»
    const d = document.createElement("div");
    d.className = "chat-msg " + who;
    d.innerHTML = html;
    msgs.appendChild(d);
    msgs.scrollTop = msgs.scrollHeight;
  }

  // Um pedido de GERAR reconhecido SEM IA (regex simples). Serve de rede de segurança: se o
  // roteador falhar, sabemos que a mensagem era um comando e NÃO podemos deixar virar resposta
  // em prosa — o modelo escreveria as questões no texto do chat, parecendo que executou quando
  // nada foi salvo. Prefiro admitir a falha a fingir que fiz.
  const PEDE_GERAR = /\b(ger(e|ar|a)|cri(e|ar|a)|fa(ç|c)a|elabor(e|ar)|mont(e|ar)|prepar(e|ar))\b[\s\S]{0,40}(quest|flashcard|resumo|mapa|simulado|tarefa|lembrete|meta)/i;

  // Roteador: tenta interpretar como COMANDO (ação a executar, com confirmação).
  // Se não for comando (ou sem IA), cai na resposta normal (RAG).
  async function responder(q) {
    const cfg = store.get().config;
    // v0.25: sem IA, pedido de GERAR não pode virar uma lista de trechos (parecia resposta ao
    // pedido). Diz o que falta e o que dá para fazer sem IA.
    if (!iaDisponivel(cfg) && PEDE_GERAR.test(q)) {
      add(`<p>Para <b>gerar</b> questões, flashcards, resumo ou mapa eu preciso de uma IA conectada. Conecte em Configurações (o Google Gemini tem chave grátis) e peça de novo.</p><p class="chat-nota">Sem IA, eu mostro trechos do seu material e dos anexos, e o <b>Resumo › Organizar sem IA</b> do Estúdio de geração junta fontes sem IA.</p>`, "bot");
      return;
    }
    if (iaDisponivel(cfg)) {
      const pensando = addPensando("entendendo o pedido");
      try {
        const st = store.get();
        const cmd = await interpretarComando(cfg, {
          pergunta: q,
          // As últimas falas (curtas, com teto): sem elas, «agora 10, mais difíceis» ou «refaça»
          // não tinham a que se referir. O pedido atual vai à parte.
          conversa: contextoRoteador(store.chatHistorico().slice(0, -1)),
          topicos: (st.topicos || []).map((t) => t.nome),
          materiais: (st.documentos || []).map((d) => rotuloDocumento(st, d)),
          resumos: (st.resumos || []).map((r) => r.titulo),
          anexos: nomesAnexos(),
        });
        pensando.remove();
        if (!vivo()) return; // a conversa foi limpa enquanto o roteador respondia
        // v0.25: pedido de gerar a partir dos ANEXOS. Não passa pela checagem de material salvo
        // (a fonte está aqui); vai direto à proposta, que diz quais arquivos serão usados.
        if (cmd.acao && temAnexos() && ACOES_COM_ANEXOS.has(cmd.acao) && cmd.params && cmd.params.origem === "anexos") {
          await proporComAnexos(cmd);
          return;
        }
        if (cmd.acao) {
          // Antes de propor, ver se da para fazer. Sem isto o app propunha "criar 5 questoes de
          // direito previdenciario", o usuario confirmava e SO ENTAO ouvia que nao ha material
          // do assunto — o motivo certo, na hora errada.
          const impedimento = motivoParaNaoExecutar(store, cmd.acao, cmd.params);
          // Não achou no material salvo, mas há anexos: a fonte é o anexo (o roteador às vezes
          // devolve origem 'topico' com o assunto do arquivo).
          if (impedimento && temAnexos() && ACOES_COM_ANEXOS.has(cmd.acao)) {
            await proporComAnexos(cmd);
            return;
          }
          if (impedimento) {
            // Sem material NÃO é o fim da conversa: existe a saída sem fonte, com as questões
            // marcadas. Ela é OPT-IN, um toque por vez — nunca o caminho automático, porque
            // gerar do nada é aceitável só quando quem estuda sabe que aquilo pede conferência.
            oferecerSemFonte(cmd, impedimento);
            return;
          }
          propor(cmd);
          return;
        }
        // Sem ação, mas a mensagem pede claramente para gerar algo: não caia na prosa.
        if (PEDE_GERAR.test(q)) {
          add(`<p>Entendi que você quer <b>gerar</b> algo, mas não consegui montar o comando. Tente dizer o alvo por extenso, por exemplo: <i>"gere 5 questões de múltipla escolha sobre Atos administrativos"</i>.</p>`, "bot");
          return;
        }
      } catch (eRot) {
        pensando.remove(); // falhou o roteador (o orquestrador já insistiu)
        if (!vivo()) return;
        if (PEDE_GERAR.test(q)) {
          add(`<p>Não consegui falar com a IA para interpretar esse pedido, então <b>não gerei nada</b>. ${esc(msgErro(eRot, "Peça de novo daqui a alguns segundos."))}</p>`, "bot");
          return;
        }
        // não era comando: segue como pergunta normal
      }
    }
    await responderPergunta(q);
  }

  // Proposta com os anexos — antes, confere se o assunto pedido aparece neles. O resumo lê o
  // arquivo inteiro e usa o assunto só como ênfase, então não é barrado.
  async function proporComAnexos(cmd) {
    const foto = { ...anexos };
    const foco = focoDoPedido(cmd.params, foto);
    const falam = foco && cmd.acao !== "criar_resumo" ? await anexosFalamDe(store, foco, foto) : true;
    if (!vivo()) return;
    if (!falam) {
      add(`<p>Nenhum dos arquivos anexados fala de <b>${esc(foco)}</b>, então não vou gerar sobre isso a partir deles.</p><p class="chat-nota">Para usar o conteúdo dos anexos, peça sem o assunto (por exemplo, “crie 5 questões destes arquivos”). Para outro assunto, anexe o material dele ou tire os anexos.</p>`, "bot");
      return;
    }
    propor({ ...cmd, resumo: resumoPropostaAnexos(cmd.acao, cmd.params, foto) }, foto);
  }

  // Diz por que não dá pelo caminho normal e, quando existe, oferece a saída sem fonte.
  function oferecerSemFonte(cmd, motivo) {
    const d = document.createElement("div");
    d.className = "chat-msg bot";
    const oferece = podeOferecerSemFonte(cmd.acao, cmd.params);
    d.innerHTML = `<p>${esc(motivo)}</p>${
      oferece
        ? `<div class="chat-acao-btns"><button class="btn btn-sm btn-primary chat-semfonte-ok">${icone("sparkles")} Montar com o conhecimento da IA</button></div>`
        : ""
    }`;
    msgs.appendChild(d);
    msgs.scrollTop = msgs.scrollHeight;
    store.chatRegistrar("bot", motivo);
    if (!oferece) return;
    d.querySelector(".chat-semfonte-ok").addEventListener("click", async () => {
      const btns = d.querySelector(".chat-acao-btns");
      btns.innerHTML = `<span class="chat-nota">Gerando…</span>`;
      try {
        // Respeita o SEU interruptor de busca — o app nunca liga a web sozinho.
        const msg = await executarComando(store, app, "criar_questoes_sem_fonte", { ...cmd.params, web: webOn });
        btns.outerHTML = `<p class="chat-nota chat-acao-feito">${icone("check")} ${esc(msg)}</p>`;
      } catch (e) {
        btns.outerHTML = `<p class="chat-nota">${e && e.code === "FC_NADA_GRAVADO" ? "Nada foi criado." : esc(humanizarErroIA(e))}</p>`;
      }
    });
  }

  // A geração rendeu menos que o pedido (quantidade, ou cartões difíceis de verdade): NADA foi
  // gravado. Mesmas escolhas e mesmos textos da janela das outras telas (fc-decisao.js).
  function oferecerFonteCurta(d, cmd, fc, epP) {
    const btns = d.querySelector(".chat-acao-btns");
    const comAnexos = !!(fc.origem && fc.origem.anexos);
    const t = textosDecisao(fc.plano, { comAnexos });
    const box = document.createElement("div");
    box.className = "chat-fonte-curta";
    // À vista: o resumo, «Nada foi gravado ainda.» e as escolhas (o misto já diz a composição).
    // Em «Ver detalhes»: os de lembrança, os descartes, a explicação da IA e o que «Acrescentar fontes» faz.
    box.innerHTML = `<p class="chat-nota chat-fonte-curta-t">${icone("triangle-alert")} ${esc(t.titulo)}. <strong class="chat-fonte-curta-nada">${esc(t.nada)}</strong></p>
      <div class="chat-acao-btns chat-fonte-curta-opcoes">
        ${t.botoes.map((b) => `<button class="btn btn-sm ${b.cls} chat-fc-${b.v}" data-v="${b.v}"${b.comp ? ` aria-label="${esc(`${b.rot}: ${b.comp}`)}"` : b.desc ? ` title="${esc(b.desc)}"` : ""}>${b.comp ? `<span class="chat-fc-rot">${esc(b.rot)}</span><small class="chat-fc-comp">${esc(b.comp)}</small>` : esc(b.rotCurto || b.rot)}</button>`).join("")}
      </div>
      <p class="chat-nota chat-fonte-curta-det chat-fc-fontes-dica"><b>Acrescentar fontes</b>: ${esc(t.fontesCurto)}</p>
      <details class="chat-fc-detalhes"><summary>${icone("chevron-right")} Ver detalhes</summary>
        <p class="chat-nota chat-fonte-curta-det">${esc(t.explicacao)}</p>${t.det ? `<p class="chat-nota chat-fonte-curta-det">${esc(t.det)}</p>` : ""}
        <p class="chat-nota chat-fonte-curta-det"><b>Acrescentar fontes</b>: ${esc(t.fontes)}</p>
      </details>`;
    btns.replaceWith(box);
    msgs.scrollTop = msgs.scrollHeight;
    if (epP === epoca) store.chatRegistrar("bot", `Fonte curta: ${t.titulo}. ${t.texto}`, { tipo: "acao" });
    const fim = (html, reg) => {
      box.querySelector(".chat-fonte-curta-opcoes").outerHTML = html;
      box.querySelector(".chat-fc-fontes-dica")?.remove();
      if (reg && epP === epoca) store.chatRegistrar("bot", reg, { tipo: "acao" });
    };
    box.querySelectorAll("[data-v]").forEach((b) => b.addEventListener("click", async () => {
      const v = b.getAttribute("data-v");
      if (v === "criar" || v === "misto") {
        const msg = fc.gravar(v);
        return fim(`<p class="chat-nota chat-acao-feito">${icone("check")} ${esc(msg)}</p>`, `✓ ${msg}`);
      }
      if (v === "cancelar") return fim(`<span class="chat-nota">Cancelado: não criei nada.</span>`, "Cancelado: não criei nada.");
      // Acrescentar fontes: as novas SOMAM-SE à de origem. Com anexos, os da conversa continuam e
      // entram junto com os novos; sem anexos, abre «Várias fontes» com a origem já marcada.
      const alvo = String((cmd.params && cmd.params.alvo) || "").trim();
      const n = fc.plano.pedidos;
      if (comAnexos) {
        const pedido = `crie ${n} flashcards${alvo ? ` de ${alvo}` : ""}`;
        input.value = pedido;
        ajustarAltura();
        fim(`<span class="chat-nota">Nada foi criado. Anexe mais arquivos pelo clipe e envie “${esc(pedido)}”: os anexos desta conversa continuam e somam-se aos novos.</span>`, "Pediu para acrescentar fontes: não criei nada.");
        inputArq.click();
        return;
      }
      fim(`<span class="chat-nota">Nada foi criado. Abri <b>Várias fontes</b> com a fonte deste pedido já marcada: as que você marcar somam-se a ela.</span>`, "Pediu para acrescentar fontes: não criei nada.");
      const { abrirSeletorEscopo } = await import("./screens/seletor-escopo.js");
      fechar();
      abrirSeletorEscopo(app, { tipo: "flashcards", varias: true, preSel: (fc.origem && fc.origem.preSel) || [], n, dificuldade: fc.plano.dificuldade });
    }));
  }

  // Propõe uma ação e só executa após CONFIRMAÇÃO (o assistente sugere, não age sozinho).
  // Com `doAnexo` (fotografia dos anexos no momento da proposta), gera a partir deles.
  function propor(cmd, doAnexo = null) {
    if (!vivo()) return;
    const epP = epoca; // a proposta é desta época; se a conversa for limpa, o desfecho não volta
    const d = document.createElement("div");
    d.className = "chat-msg bot";
    // Fontes uma por linha, com o que foi lido de cada uma (e o que faltou ler).
    const fonteTxt = doAnexo
      ? `${avisoTamanho(cmd.acao, doAnexo)}<div class="chat-acao-fonte"><p class="chat-acao-rot">${Object.keys(doAnexo).length === 1 ? "Fonte" : `Fontes (${Object.keys(doAnexo).length})`}</p>${Object.values(doAnexo).map((a) => `<p class="chat-acao-arq">${icone("paperclip")}<span class="chat-acao-arq-n">${esc(a.nome)}</span><span class="chat-acao-arq-i">${esc(resumoLeitura(a))}</span></p>`).join("")}<p class="chat-acao-rot chat-acao-como">${esc(comoUsaAnexos(cmd.acao, cmd.params, doAnexo))}</p></div>`
      : "";
    // Onda 6: pedido vago → a IA propõe a ação concreta; a pessoa confirma ou ajusta («agora 20», «mais difíceis»).
    const vago = cmd.vago ? `<p class="chat-acao-vago muted small">Você não disse exatamente o quê, então proponho isto. Confirme, ou diga o que mudar (quantidade, nível, outro formato).</p>` : "";
    d.innerHTML = `<div class="chat-acao${cmd.vago ? " is-vago" : ""}">
        <p class="chat-acao-txt">${icone("sparkles")}<span>${esc(cmd.resumo || "Executar esta ação?")}</span></p>${vago}${fonteTxt}
        <div class="chat-acao-btns">
          <button class="btn btn-sm btn-primary chat-acao-ok">Confirmar</button>
          <button class="btn btn-sm btn-ghost chat-acao-no">Cancelar</button>
        </div>
      </div>`;
    msgs.appendChild(d);
    msgs.scrollTop = msgs.scrollHeight;
    // A proposta e o desfecho entram no histórico: sem isso, a IA da conversa via o pedido
    // «sem resposta» e o atendia em prosa na mensagem seguinte.
    store.chatRegistrar("bot", `Propus: ${cmd.resumo || cmd.acao}`, { tipo: "acao", cmd });
    d.querySelector(".chat-acao-no").addEventListener("click", () => {
      d.querySelector(".chat-acao-btns").innerHTML = `<span class="chat-nota">Cancelado.</span>`;
      if (epP === epoca) store.chatRegistrar("bot", "Cancelado: não fiz nada.", { tipo: "acao" });
    });
    d.querySelector(".chat-acao-ok").addEventListener("click", async () => {
      const btns = d.querySelector(".chat-acao-btns");
      btns.innerHTML = `<span class="chat-nota chat-gerando"><span class="orb orb-xs is-thinking" aria-hidden="true"></span> Gerando com a IA… aguarde</span>`;
      try {
        const msg = doAnexo
          ? await executarComAnexos(store, app, cmd.acao, cmd.params, doAnexo)
          : await executarComando(store, app, cmd.acao, cmd.params);
        btns.outerHTML = `<p class="chat-nota chat-acao-feito">${icone("check")} ${esc(msg)}</p>`;
        // Reabrir o chat mostra o que foi feito. Se a conversa foi limpa durante a execução, a
        // ação já aconteceu (foi confirmada): avisa por um toast, sem reescrever o histórico.
        if (epP === epoca) store.chatRegistrar("bot", `✓ ${msg}`, { tipo: "acao" });
        else toast(msg, "ok");
      } catch (e) {
        if (e && e.code === "FONTE_CURTA") { oferecerFonteCurta(d, cmd, e.fonteCurta, epP); return; }
        // A pessoa decidiu, na janela, não gravar as questões: não é erro.
        if (e && e.code === "FC_NADA_GRAVADO") {
          btns.innerHTML = `<span class="chat-nota">Nada foi criado.</span>`;
          if (epP === epoca) store.chatRegistrar("bot", "Nada foi criado.", { tipo: "acao" });
          return;
        }
        // Erro de ação (ex.: «Não encontrei o tópico») já vem em linguagem de gente; erro da IA
        // (HTTP, cota) passa pelo humanizador, como no resto do chat.
        const txt = e && (e.status || e.code) ? humanizarErroIA(e) : (e && e.message) || humanizarErroIA(e);
        btns.innerHTML = `<span class="chat-nota">${icone("triangle-alert")} Não fiz nada: ${esc(txt)}</span>`;
        if (epP === epoca) store.chatRegistrar("bot", `Não consegui executar: ${txt}`, { tipo: "acao" });
      }
    });
  }

  // Sem IA: só recuperação (offline). Com IA conectada: STREAMING REAL — o texto chega
  // token a token, já formatado (markdown) desde o primeiro pedaço, com botão Parar.
  async function responderPergunta(q) {
    const cfg = store.get().config;
    // v0.25: com anexos, os trechos DELES vêm primeiro (é o que a pessoa acabou de mostrar).
    // Conversa anterior SEM o turno do usuário que acabou de entrar (a pergunta vai à parte).
    const historico = store.chatHistorico().slice(0, -1);
    // «e o prazo disso?» sozinho não acha nada: a busca leva junto a fala anterior do aluno.
    const consulta = consultaDeBusca(q, historico);
    // Frente 64 (D-64c): o material é consultado PRIMEIRO (o teto dos anexos depende de ele ter resultado);
    // anexos, material e guia dividem um orçamento só, por trechos inteiros (chat-orcamento.js).
    const material = await store.recuperarTrechos(consulta);
    const res = temAnexos() ? juntarAnexosEMaterial(await trechosDosAnexos(consulta, tetoDosAnexos(material)), material) : material;
    if (!vivo()) return; // limpa durante a busca
    // Cada trecho de material/resumo leva um botão que ABRE a página citada (Onda 2): conferir a
    // fonte tem de ser um toque, não uma busca manual pela apostila.
    const fontesHTML = res.length
      ? res
          .map((r) => {
            const abrir = r.fonteId && r.tipo === "aula"
              ? ` <button class="lnk chat-ouvir-aula" data-grav="${esc(r.fonteId)}" data-t="${esc(String(r.pagina || 0))}">${icone("play")} ouvir neste ponto</button>`
              : r.fonteId && (r.tipo === "material" || r.tipo === "resumo")
              ? ` <button class="lnk chat-abrir-fonte" data-fonte="${esc(r.fonteId)}" data-pag="${esc(String(r.pagina || ""))}">${icone("external-link")} ${r.pagina ? "abrir pág. " + esc(String(r.pagina)) : "abrir"}</button>`
              : "";
            const [cls, rot] = origemDoTrecho(r);
            return `<div class="chat-fonte"><div class="chat-trecho">${esc(r.trecho)}</div><div class="chat-origem"><span class="origem-rotulo origem-${cls}">${rot}</span> ${esc(r.origem)}${abrir}</div></div>`;
          })
          .join("")
      : "";
    // O rodapé diz DE ONDE veio o apoio, sem chamar de "seu material" o que não é: o guia do app
    // e os itens curtos (questões, flashcards, lei seca) são fontes diferentes da apostila.
    const descApoio = descricaoApoio(res);

    if (iaDisponivel(cfg)) {
      const pensando = addPensando();
      const assuntoEnviado = assunto ? { rotulo: assunto.envia || assunto.rotulo, n: resumoAssunto().length } : null;
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      ctrlAtual = ctrl;
      const d = document.createElement("div");
      d.className = "chat-msg bot";
      let comecou = false;
      const comecar = () => {
        if (comecou) return;
        comecou = true;
        pensando.remove();
        d.innerHTML = `<div class="chat-stream-md"></div><p class="chat-nota chat-parar-linha"><button class="lnk chat-parar">${icone("circle-stop")} Parar</button></p>`;
        msgs.appendChild(d);
        d.querySelector(".chat-parar").addEventListener("click", () => ctrl && ctrl.abort());
      };
      const pertoDoFim = () => msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 80;
      let bruto = ""; // texto recebido até agora, COM os marcadores (é o que «Parar» grava)
      try {
        const r = await responderChatStream(cfg, {
          pergunta: q,
          fontes: res,
          web: webOn,
          // Onda 5: o panorama compacto do Mentor e o último plano, não mais uma linha.
          // A proposta da semana só vai com a etiqueta «Conversando sobre» ativa (tela nova do Mentor).
          perfil: store.contextoChatMentor ? store.contextoChatMentor({ proposta: resumoAssunto() }) : store.contextoAlunoCurto(),
          historico,
          signal: ctrl ? ctrl.signal : undefined,
          onChunk: (parcial) => {
            if (!vivo()) return;
            comecar();
            const rolarJunto = pertoDoFim();
            bruto = parcial;
            const alvo = d.querySelector(".chat-stream-md");
            // Frente 62: o complemento já sai como bloco rotulado; marcador incompleto no fim não aparece.
            if (alvo) alvo.innerHTML = mdChat(semMarcaIncompleta(semMarcaEsclarecimento(parcial)));
            if (rolarJunto) msgs.scrollTop = msgs.scrollHeight;
          },
        });
        if (!vivo()) { pensando.remove(); d.remove(); return; } // limpa: nada volta
        const webHTML = r.fontesWeb && r.fontesWeb.length
          ? `<div class="chat-web-fontes"><b class="chat-nota">${icone("globe")} Fontes da web:</b>${r.fontesWeb
              .slice(0, 6)
              // `esc()` protege o HTML, mas não o ESQUEMA da URL: `javascript:...` passava
              // escapado e continuava executando no clique. Estes links vêm do grounding do
              // Gemini, então a origem não é o nosso código. Só http(s) vira link.
              .filter((f) => /^https?:\/\//i.test(String(f.uri || "")))
              .map((f) => `<a href="${esc(urlSegura(f.uri) || "#")}" target="_blank" rel="noopener noreferrer">${esc(f.titulo)}</a>`)
              .join("")}</div>`
          : "";
        // Rodapé de origem: quando apoiado no material, a própria nota é o "abridor"
        // das fontes (clicável) — evita repetir "fonte/material" em duas linhas.
        // v0.25: resposta que só PEDE ESCLARECIMENTO (marcada pela IA) ainda não respondeu nada,
        // então não leva rodapé de origem («Respondi com meu conhecimento geral…» era falso ali).
        const esclarecimento = MARCA_ESCLARECIMENTO.test(r.texto || "");
        const textoFinal = semMarcaEsclarecimento(r.texto || "");
        // V7 (auditoria F70/F72; decisão do usuário em 21/12/2026): o rodapé é UMA linha recolhida. Dentro
        // dela, a origem da resposta (conhecimento geral, web), os trechos e o que foi enviado ao Google.
        // Com apoio no material, a própria linha «Baseei-me em…» é a que abre. Os links da web ficam à vista.
        let soGeral = false, visivel = "", rotulo = "Detalhes", abreOrigem = false;
        const dentro = [];
        if (esclarecimento) {
          // só pediu esclarecimento: não respondeu nada, então não há origem a declarar
        } else if (webOn && !r.semWeb) {
          visivel = webHTML;
          rotulo = "Busca na web · detalhes";
          dentro.push(`<p>${icone("globe")} Respondi com busca na web: confira a fonte oficial.</p>`);
          if (fontesHTML) dentro.push(`<details class="chat-fontes-det"><summary>${icone("book-open")} Trechos do seu material (${res.length})</summary>${fontesHTML}</details>`);
        } else if (res.length && (soGeral = respostaSoDeConhecimentoGeral(textoFinal, res.length))) {
          // Frente 62: só complemento e nenhuma citação [n] válida: a busca achou trechos, mas a resposta
          // não veio deles. O detalhe diz isso, e os trechos continuam ali para conferir.
          rotulo = "Conhecimento geral · detalhes";
          dentro.push(`<p>${icone("bot")} Respondi com meu conhecimento geral: os trechos encontrados no seu material não tratam disso. Confira.</p>`);
          dentro.push(`<details class="chat-fontes-det"><summary>${icone("book-open")} Trechos encontrados (${res.length})</summary>${fontesHTML}</details>`);
        } else if (res.length) {
          abreOrigem = true;
          dentro.push(fontesHTML);
        } else {
          rotulo = "Conhecimento geral · detalhes";
          dentro.push(`<p>${icone("bot")} Respondi com meu conhecimento geral: esse tema ainda não está no seu material. Confira.</p>`);
        }
        // Frente 70, Onda 1: «Buscar na web» ligada, mas a pesquisa não está disponível para a chave.
        if (r.semWeb) atualizaWeb(); // o botão passa a dizer que a chave não tem pesquisa
        // Transparência (Onda 2): "fora do treino" não quer dizer "não enviado". Diz o que saiu.
        if (cfg.iaProvider === "gemini") dentro.push(notaEnvio(historico, res, { web: webOn && !r.semWeb, assuntoEnviado }));
        // A busca ligada que não pôde ser usada é exceção, não rodapé de rotina: fica à vista.
        if (r.semWeb && !esclarecimento) visivel = `<p class="chat-nota">${icone("globe")} A pesquisa na web não está disponível para a sua chave agora: respondi sem ela. Confira leis e prazos na fonte oficial.</p>` + visivel;
        const rodape = visivel + (!dentro.length ? "" : abreOrigem
          ? `<details class="chat-fontes-det chat-origem-det chat-det-resp"><summary>${icone("bot")} Baseei-me em ${descApoio}: toque para conferir</summary>${dentro.join("")}</details>`
          : `<details class="chat-nota chat-det-resp"><summary>${icone("info")} ${rotulo}</summary>${dentro.join("")}</details>`);
        comecar(); // caso raro: resposta veio inteira sem chunks intermediários
        d.innerHTML = mdChat(textoFinal) + rodape;
        msgs.scrollTop = msgs.scrollHeight;
        store.chatRegistrar("bot", textoFinal, { origem: origemDaResposta({ esclarecimento, soGeral, res, web: webOn && !r.semWeb ? (r.fontesWeb || []) : null }) });
      } catch (e) {
        pensando.remove();
        if (!vivo()) { d.remove(); return; } // cancelada pela limpeza: nada é gravado
        if (e && e.name === "AbortError") {
          // Parada pedida: preserva o parcial e sinaliza.
          const parcial = d.querySelector(".chat-stream-md");
          const linha = d.querySelector(".chat-parar-linha");
          if (linha) linha.outerHTML = `<p class="chat-nota">${icone("circle-stop")} Geração interrompida por você.</p>`;
          // Frente 62: grava o texto RECEBIDO (com os [complemento] completos), não o desenhado.
          const guardar = semMarcaIncompleta(semMarcaEsclarecimento(bruto)).trim();
          if (parcial && guardar) store.chatRegistrar("bot", guardar);
          else d.remove();
          return;
        }
        if (comecou) d.remove();
        const dd = document.createElement("div");
        dd.className = "chat-msg bot";
        dd.innerHTML =
          `<p class="chat-nota">${icone("triangle-alert")} ${esc(humanizarErroIA(e))}</p>` +
          `<p class="chat-nota"><button class="btn btn-sm btn-ghost chat-retry">${icone("refresh-cw")} Tentar de novo</button></p>` +
          (fontesHTML ? `<details class="chat-fontes-det"><summary>${icone("book-open")} Enquanto isso, trechos do seu material (${res.length})</summary>${fontesHTML}</details>` : "");
        msgs.appendChild(dd);
        msgs.scrollTop = msgs.scrollHeight;
        dd.querySelector(".chat-retry").addEventListener("click", () => {
          dd.remove();
          responderPergunta(q);
        });
      } finally {
        if (ctrlAtual === ctrl) ctrlAtual = null;
      }
      return;
    }

    // Modo offline (sem IA): devolve os trechos do material.
    if (res.length) {
      add(
        `<p>Encontrei isto no seu conteúdo:</p>${fontesHTML}` +
          `<p class="chat-nota">Estas são as fontes do seu material. Para uma <b>resposta elaborada</b> (com a origem), conecte uma IA em Configurações.</p>`,
        "bot"
      );
    } else {
      add(
        `<p>Não encontrei isso no seu conteúdo (material, resumos, lei/jurisprudência, flashcards, questões).</p>
         <p class="chat-nota">Cadastre o material relacionado, ou conecte uma IA em Configurações para respostas geradas (sempre indicando a origem).</p>`,
        "bot"
      );
    }
  }

  // Rodapé «Enviado ao Google»: o resumo numa linha e, ao abrir, a lista do que saiu.
  function notaEnvio(historico, res, { web, assuntoEnviado = null }) {
    const { nFalas, nAnteriores, resumo: resumoEnviado } = montarConversa(historico);
    const nTrechos = res.filter((x) => x.tipo !== "guia").length;
    const resumo = [
      "a pergunta",
      nFalas ? plural(nFalas, "mensagem recente", "mensagens recentes") : "nenhuma mensagem anterior",
      nAnteriores ? "um resumo curto do começo da conversa" : "",
      "o panorama do seu estudo",
      assuntoEnviado ? assuntoEnviado.rotulo : "",
      nTrechos ? plural(nTrechos, "trecho", "trechos") : "",
    ].filter(Boolean);
    const ult = resumo.pop();
    return `<div class="chat-envio-bloco"><p class="chat-envio-tit">${icone("send")} Enviado ao Google (Gemini): ${resumo.join(", ")} e ${ult}.</p>${htmlEnvio(itensEnvio(store, { nFalas, nAnt: nAnteriores, nTrechos, web, assunto: assuntoEnviado }))}${resumoEnviado ? `<details class="chat-envio-resumo"><summary>Ver o resumo enviado (${resumoEnviado.length} caracteres)</summary><p>${esc(resumoEnviado)}</p></details>` : ""}</div>`;
  }

  // O rotulo diz o que esta REALMENTE acontecendo. Antes era sempre "lendo seu material":
  // mentira quando o app so esta interpretando o pedido, e mentira maior ainda para quem nao
  // importou material nenhum.
  function addPensando(rotulo) {
    const txt = rotulo || ((store.get().documentos || []).length ? "lendo seu material" : "pensando");
    const d = document.createElement("div");
    d.className = "chat-msg bot chat-pensando";
    d.innerHTML = `<p class="chat-nota chat-pensando-linha"><span class="orb orb-xs is-thinking" aria-hidden="true"></span> ${esc(txt)} <span class="typing" aria-label="digitando"><i></i><i></i><i></i></span></p>${skeletonDoc(2, { titulo: false })}`;
    msgs.appendChild(d);
    msgs.scrollTop = msgs.scrollHeight;
    return d;
  }

  // UMA RESPOSTA DE CADA VEZ (etapa 1). Antes, a 2ª mensagem enviada enquanto a 1ª resposta
  // chegava disparava outra resposta em paralelo: ela saía sem a 1ª no contexto, e as duas
  // entravam no histórico fora de ordem. Agora a mensagem nova espera na fila, visível e
  // cancelável, e só entra na conversa quando a anterior termina.
  let ocupado = false;
  const fila = [];
  const avisoFila = document.createElement("div");
  avisoFila.className = "chat-fila";
  avisoFila.hidden = true;
  avisoFila.setAttribute("role", "status");
  panel.querySelector(".chat-anexos").before(avisoFila);
  // RASCUNHO DA FILA: o que ainda não foi enviado fica guardado NESTE aparelho (não no histórico
  // nem na nuvem). Se o app fechar com mensagens na fila, elas voltam para o campo na próxima
  // abertura, sem envio automático.
  const CHAVE_FILA = "mentorChatFilaPendente";
  // Ao fechar, a resposta em andamento é cortada e o `finally` de processar() andaria a fila
  // (tirando a 1ª do rascunho e começando a enviá-la). Saindo, a fila fica congelada como está.
  let saindo = false;
  const marcarSaida = () => { saindo = true; };
  window.addEventListener("pagehide", marcarSaida);
  window.addEventListener("beforeunload", marcarSaida);
  function salvarFila() {
    if (saindo) return;
    try {
      if (fila.length) localStorage.setItem(CHAVE_FILA, JSON.stringify(fila));
      else localStorage.removeItem(CHAVE_FILA);
    } catch (_) { /* armazenamento indisponível: segue sem rascunho */ }
  }
  const devolverAoCampo = (txt) => {
    input.value = input.value.trim() ? `${input.value}\n${txt}` : txt;
    ajustarAltura();
  };
  // A fila mostra CADA mensagem, na ordem, com «Tirar» próprio (o texto volta para o campo).
  // Com 2 ou mais, «Tirar todas da fila (N)» pede confirmação dizendo que nenhuma será enviada.
  function renderFila() {
    salvarFila();
    avisoFila.hidden = !fila.length;
    if (!fila.length) { avisoFila.innerHTML = ""; return; }
    const curto = (t) => (t.length > 80 ? t.slice(0, 79) + "…" : t);
    avisoFila.innerHTML = `<p class="chat-fila-cab">${icone("clock-3")}<span>${fila.length === 1 ? "1 mensagem na fila" : `${fila.length} mensagens na fila`}. Envio na ordem, quando eu terminar a resposta.</span></p>
      <ol class="chat-fila-lista">${fila.map((t, i) => `<li><span class="chat-fila-msg" title="${esc(t)}">${esc(curto(t))}</span><button type="button" class="lnk chat-fila-x" data-i="${i}" title="Tira esta mensagem da fila; o texto volta para o campo" aria-label="Tirar da fila a mensagem ${i + 1}: ${esc(curto(t))}">Tirar</button></li>`).join("")}</ol>
      ${fila.length > 1 ? `<button type="button" class="lnk chat-fila-todas">Tirar todas da fila (${fila.length})</button>` : ""}`;
    avisoFila.querySelectorAll(".chat-fila-x").forEach((b) => b.addEventListener("click", () => {
      const i = +b.dataset.i;
      if (!(i in fila)) return;
      const [t] = fila.splice(i, 1);
      devolverAoCampo(t);
      renderFila();
      input.focus();
    }));
    avisoFila.querySelector(".chat-fila-todas")?.addEventListener("click", async () => {
      const n = fila.length;
      const sim = await confirmar(`Tirar as ${n} mensagens da fila? Nenhuma delas será enviada; o texto volta para o campo.`, { perigo: false, ok: `Tirar todas (${n})` });
      if (!sim) return;
      devolverAoCampo(fila.splice(0).join("\n"));
      renderFila();
      input.focus();
    });
  }
  // Abertura: mensagens que estavam na fila quando o app fechou voltam para o campo.
  const avisoRascunho = document.createElement("div");
  avisoRascunho.className = "chat-fila chat-rascunho";
  avisoRascunho.hidden = true;
  avisoRascunho.setAttribute("role", "status");
  avisoFila.after(avisoRascunho);
  try {
    const salvas = JSON.parse(localStorage.getItem(CHAVE_FILA) || "[]");
    if (Array.isArray(salvas) && salvas.length) {
      devolverAoCampo(salvas.map(String).join("\n"));
      localStorage.removeItem(CHAVE_FILA);
      avisoRascunho.hidden = false;
      avisoRascunho.innerHTML = `<p class="chat-fila-cab">${icone("clock-3")}<span>${salvas.length === 1 ? "A mensagem que estava na fila voltou" : `As ${salvas.length} mensagens que estavam na fila voltaram`} para o campo quando o app fechou. Nada foi enviado.</span></p><button type="button" class="lnk chat-rascunho-ok">Entendi</button>`;
      avisoRascunho.querySelector(".chat-rascunho-ok").addEventListener("click", () => { avisoRascunho.hidden = true; });
    }
  } catch (_) { /* rascunho ilegível: ignora */ }
  async function processar(q) {
    ocupado = true;
    epProc = epoca;
    avisoRascunho.hidden = true;
    try {
      // Se a conversa ainda mostra só a saudação, limpa antes do 1º turno real.
      if (!store.chatHistorico().length) msgs.innerHTML = "";
      add(esc(q), "user");
      store.chatRegistrar("user", q); // memória (multi-turno + rehidratação)
      await new Promise((ok) => setTimeout(ok, 120));
      await responder(q);
    } catch (e) {
      console.warn("[chat] resposta falhou:", e);
    } finally {
      ocupado = false;
      if (saindo) return; // fechando: o rascunho fica com a fila inteira
      const prox = fila.shift();
      renderFila();
      if (prox != null) processar(prox);
    }
  }
  function enviar(texto) {
    const q = (texto != null ? texto : input.value).trim();
    if (!q) return;
    input.value = "";
    ajustarAltura();
    if (vinculo) { if (!vincEnviando) processarVinculado(q); else { input.value = q; ajustarAltura(); } return; }
    if (ocupado) {
      fila.push(q);
      renderFila();
      return;
    }
    processar(q);
  }
  panel.querySelector("#chat-send").addEventListener("click", () => enviar());
  // v0.25: Esc fecha o chat solto (com o foco dentro dele e sem janela aberta por cima).
  panel.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (document.querySelector(".modal-overlay, .mm-overlay, .paleta-overlay")) return;
    e.stopPropagation();
    fechar();
    document.querySelector("[data-tb-mentor]")?.focus();
  });
  // L1 (auditoria F70–F72): vinculado pela tela, o Assistente acompanha a questão que está na tela quando o aluno volta
  // ao campo (antes, ficava na primeira até fechar e abrir o painel).
  input.addEventListener("focus", () => {
    if (!vinculoDaTela || vincEnviando) return;
    const t = alvoDaTela();
    if (t && mesmo(t, vinculo)) vinculo = { ...vinculo, ordem: t.ordem, escolha: t.escolha };
    else if (t && !mesmo(t, recusado)) {
      // Auditoria R2 (L-N6): a troca não é mais calada; o aluno vê que mudou e pode voltar à questão anterior (aí o
      // Assistente para de acompanhar a tela, para não trocar de novo no próximo foco).
      const ant = vinculo ? { ...vinculo } : null;
      vincular(t.tipo, t.id, t, true);
      if (ant) {
        const aviso = document.createElement("p");
        aviso.className = "chat-nota chat-troca-vinc";
        aviso.innerHTML = `${icone("arrow-right")} Agora sobre a ${t.tipo === "flashcard" ? "carta" : "questão"} que está na tela. <button type="button" class="lnk">Voltar à anterior</button>`;
        aviso.querySelector("button").addEventListener("click", () => { recusado = t; vincular(ant.tipo, ant.id, { ordem: ant.ordem, escolha: ant.escolha }, false); input.focus(); });
        msgs.append(aviso); msgs.scrollTop = msgs.scrollHeight;
      }
    }
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      enviar();
    }
  });

  // Campo de texto que cresce com o conteúdo (até um limite).
  function ajustarAltura() {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 96) + "px";
    // Frente 66: com o campo vazio, o «enviar» fica num tom mais suave (CSS .chat-input.vazio).
    input.closest(".chat-input")?.classList.toggle("vazio", !input.value.trim());
  }
  input.addEventListener("input", ajustarAltura);
  ditado = ligarDitado({ store, app, panel, input, ajustarAltura });

  // Chips de sugestão (no estado inicial): clicar envia a pergunta pronta.
  msgs.addEventListener("click", (e) => {
    const vl = e.target.closest(".chat-vinc-link");
    if (vl) { vincular(vl.getAttribute("data-vinc-tipo"), vl.getAttribute("data-vinc-id")); input.focus(); return; }
    const chip = e.target.closest(".chat-chip");
    if (chip) enviar(chip.getAttribute("data-q"));
    // «Tudo o que o Mentor faz»: a linha PREENCHE a mensagem (o aluno completa e envia).
    const cap = e.target.closest(".chat-cap[data-modelo]");
    if (cap) {
      input.value = cap.getAttribute("data-modelo");
      ajustarAltura();
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
    if (e.target.closest(".chat-cap[data-estudio]")) abrirEstudioVarias(app, fechar);
    if (e.target.closest(".chat-cap[data-anexar]")) inputArq.click();
    const fonte = e.target.closest(".chat-abrir-fonte");
    if (fonte) abrirFonteCitada(store, fonte.getAttribute("data-fonte"), parseInt(fonte.getAttribute("data-pag"), 10) || null);
    // Trecho de aula gravada: abre "Aulas gravadas" tocando daquele ponto (src/screens/gravacoes.js).
    const aula = e.target.closest(".chat-ouvir-aula");
    if (aula) window.dispatchEvent(new CustomEvent("mentor:ouvir-aula", { detail: { id: aula.getAttribute("data-grav"), t: Number(aula.getAttribute("data-t")) || 0 } }));
  });

  // Ponte para a paleta ⌘K: abre o chat e (opcional) já envia uma pergunta/comando,
  // reusando todo o fluxo do chat (interpretar → propor → confirmar → executar).
  app.fecharChat = () => fechar();
  app.perguntarNoChat = (texto) => {
    abrir();
    if (texto != null && String(texto).trim()) enviar(texto);
  };
  // Abre o chat com um assunto (etiqueta + saudação própria). Com conversa já em andamento, a
  // saudação do assunto entra no fim, sem ir para o histórico salvo.
  app.conversarSobre = (novo) => {
    assunto = novo;
    renderAssunto();
    msgs.querySelectorAll(".chat-ctx-msg").forEach((m) => m.remove());
    if (!store.chatHistorico().length) renderConversa();
    else if (novo.saudacao) {
      const d = document.createElement("div");
      d.className = "chat-msg bot chat-ctx-msg";
      d.innerHTML = novo.saudacao();
      msgs.appendChild(d);
      msgs.scrollTop = msgs.scrollHeight;
    }
    abrir();
  };
  app.encerrarAssunto = (id) => encerrarAssunto(id);
  // Onda 3a: «abrir no Assistente» da peça da questão (e do flashcard, da lei seca, do leitor).
  app.abrirConversaNoAssistente = ({ tipo, id }) => { vincular(tipo, id); abrir(); };
  // A conversa mudou em outro lugar (embaixo da questão): o painel vinculado acompanha.
  window.addEventListener("mentor:conversa-atualizada", (e) => {
    const d = e.detail || {};
    if (vinculo && !vincEnviando && d.tipo === vinculo.tipo && d.id === vinculo.id) renderConversaVinculada();
  });
}

const ROTULO_ALVO = { questao: "Questão", flashcard: "Flashcard", dispositivo: "Lei seca", trecho: "Trecho" };
const ARTIGO_ALVO = { questao: "esta questão", flashcard: "este flashcard", dispositivo: "este dispositivo", trecho: "este trecho" };
// Título curto do alvo, para a faixa e para os links (o enunciado, a frente, a referência).
function tituloDoAlvo(store, tipo, id) {
  const st = store.get(), corta = (t) => { const x = String(t || "").replace(/\s+/g, " ").trim(); return x.length > 70 ? x.slice(0, 68) + "…" : x; };
  if (tipo === "questao") return corta((st.questoes.find((q) => q.id === id) || {}).enunciado);
  if (tipo === "flashcard") return corta((st.flashcards.find((f) => f.id === id) || {}).frente);
  return corta((store.conversaDe(tipo, id) || {}).titulo);
}

// Marcador que a IA põe no início de uma resposta que só pede esclarecimento (ia-provider.js).
// Some do texto, inclusive enquanto chega aos pedaços («[escla…»).
const MARCA_ESCLARECIMENTO = /^\s*\[esclarecimento\]\s*/i;
// O QUE SAI PARA A IA (etapa 1 do Mentor), em linguagem de gente. A mesma lista aparece na
// saudação (antes do 1º envio, em termos gerais) e no rodapé de cada resposta (com os números
// daquela chamada). Tem de bater com o código: chat-contexto.js (conversa), store.contextoChatMentor
// (panorama), ia-provider.interpretarComando (roteador) e store.recuperarTrechos (busca).
const milhar = (n) => n.toLocaleString("pt-BR");
function itensEnvio(store, { nFalas = null, nAnt = 0, nTrechos = null, web = false, assunto = null } = {}) {
  const st = store.get();
  const temIndice = !!(st.embeddings && st.embeddings.itens && st.embeddings.itens.length);
  const L = LIM_CONVERSA;
  return [
    nFalas == null
      ? `<b>A conversa recente:</b> a sua mensagem e até ${L.mensagens} falas anteriores (no máximo ${milhar(L.charsConversa)} caracteres). Ações do app vão como nota curta.`
      : `<b>A conversa recente:</b> a sua mensagem e ${plural(nFalas, "fala anterior", "falas anteriores")} (no máximo ${L.mensagens} e ${milhar(L.charsConversa)} caracteres). Ações do app vão como nota curta.`,
    `<b>Do começo da conversa,</b> só os seus pedidos, encurtados (até ${L.charsResumo} caracteres)${nAnt ? `: ${plural(nAnt, "fala ficou", "falas ficaram")} de fora por inteiro` : ""}. A conversa completa fica salva no app (e na sua nuvem, se a sincronização estiver ligada).`,
    `<b>Um panorama do seu estudo</b> (até ${milhar(6000)} caracteres): concurso e data da prova, metas e tempo feito, cobertura do edital, acerto, cobertura e tempo por disciplina, até 8 tópicos mais fracos, revisões e flashcards vencidos, simulados, quando você rende mais, tarefas de hoje e a memória do Mentor sobre você. A proposta da semana não vai, salvo com a etiqueta <b>Conversando sobre</b> ativa.`,
    assunto ? `<b>${esc(assunto.rotulo.charAt(0).toUpperCase() + assunto.rotulo.slice(1))}</b> (${milhar(assunto.n)} caracteres), porque a etiqueta <b>Conversando sobre</b> estava ativa.` : "",
    nTrechos == null
      ? `<b>Trechos</b> do seu material ou dos anexos ligados à pergunta (até 6), nunca o material inteiro.`
      : nTrechos
        ? `<b>${plural(nTrechos, "trecho", "trechos")}</b> do seu material ou dos anexos, os mais ligados à pergunta; nunca o material inteiro.`
        : `<b>Nenhum trecho</b> do seu material.`,
    `<b>Antes, para saber se é um pedido de ação:</b> a mensagem, as últimas ${L.roteadorFalas} falas (até ${milhar(L.roteadorChars)} caracteres) e os nomes de até 60 tópicos, materiais e resumos, além dos nomes dos anexos.`,
    temIndice ? `<b>Busca por significado:</b> o texto da busca também vai ao Google para achar os trechos.` : "",
    web ? `<b>Buscar na web ligada:</b> o Gemini pesquisa a pergunta na Busca Google.` : "",
    `Nada é criado nem alterado no app sem o seu Confirmar.`,
  ].filter(Boolean);
}
function htmlEnvio(itens) {
  return `<ul class="chat-envio-lista">${itens.map((t) => `<li>${t}</li>`).join("")}</ul>`;
}

function semMarcaEsclarecimento(t) {
  const s = String(t || "");
  const ini = s.trimStart().toLowerCase();
  if (ini.startsWith("[") && "[esclarecimento]".startsWith(ini)) return "";
  return s.replace(MARCA_ESCLARECIMENTO, "");
}

// O que foi lido de um anexo, em poucas palavras (aparece na proposta).
function resumoLeitura(a) {
  const n = (a.texto || "").length;
  const pend = a.pendentes || {};
  const falta = (pend.paginas || []).length + (pend.imagens || []).length;
  return `${n.toLocaleString("pt-BR")} caracteres lidos${falta ? ` · ${falta} ${falta === 1 ? "parte não lida" : "partes não lidas"}` : ""}`;
}
// Resumo lê o anexo INTEIRO: arquivo grande vira muitos pedidos à IA. A proposta diz quantos
// (mesmo cálculo e limiar do Estúdio de geração), antes do «Confirmar».
function avisoTamanho(acao, arquivos) {
  if (acao !== "criar_resumo") return "";
  const texto = Object.values(arquivos).map((a) => a.texto || "").join("\n\n");
  const pl = planoDoResumo(texto);
  if (pl.partes <= 8) return "";
  const min = Math.max(1, Math.round((pl.partes * 30) / 60));
  return `<p class="chat-acao-alerta">${icone("triangle-alert")}<span>São ${pl.caracteres.toLocaleString("pt-BR")} caracteres: o resumo leva ${pl.partes} pedidos à IA (cerca de ${min} min). Com a chave grátis, tantos pedidos podem esbarrar no limite; se parar no meio, o resumo sai marcado como incompleto.</span></p>`;
}
// Quanto do anexo cada geração usa — sem prometer «o arquivo todo» quando há seleção.
function comoUsaAnexos(acao, params, arquivos) {
  if (acao === "criar_resumo") return "O resumo lê o texto inteiro dos anexos, em partes se for grande.";
  const foco = focoDoPedido(params, arquivos);
  if (foco) return `Uso só os trechos dos anexos que falam de “${foco}”.`;
  const total = Object.values(arquivos).reduce((n, a) => n + (a.texto || "").length, 0);
  return total <= 48000
    ? "Os anexos cabem inteiros no pedido à IA."
    : `Os anexos têm ${total.toLocaleString("pt-BR")} caracteres: uso uma amostra de até 48 mil, espalhada pelos arquivos.`;
}

// md() (renderizador de markdown leve) vive em src/md.js; o balão usa mdChat (src/chat-complemento.js), que o chama.

// Gerar de VÁRIAS fontes (inclusive arquivos do computador) não cabe no chat, que não recebe
// anexos: abre o Estúdio de geração em «Várias fontes». O chat fecha para não ficar por cima
// da janela.
async function abrirEstudioVarias(app, fecharChat, tipo = "resumo") {
  const { abrirSeletorEscopo } = await import("./screens/seletor-escopo.js");
  fecharChat();
  abrirSeletorEscopo(app, { tipo, titulo: "Gerar com IA", varias: true, escolherTipo: true });
}

// SEPARAÇÃO DE ORIGEM (plano, Onda 8): cada trecho que apoia a resposta diz de onde veio —
// "professor disse" (aula gravada), "material diz" (apostila, lei, jurisprudência), "você
// anotou"/"seu estudo" (o que o próprio aluno produziu) e o guia do app. O que a IA disser além
// disso é dela: o prompt manda avisar quando é conhecimento geral.
function origemDoTrecho(r) {
  if (r.tipo === "aula") return ["prof", "Professor disse"];
  if (r.tipo === "anexo") return ["mat", "Arquivo anexado"];
  if (r.tipo === "material" || r.tipo === "leiseca" || r.tipo === "juris") return ["mat", "Material diz"];
  if (r.tipo === "resumo") return ["voce", "Seu resumo"];
  if (r.tipo === "guia") return ["guia", "Guia do app"];
  if (/^Anota/.test(r.origem || "")) return ["voce", "Você anotou"];
  return ["voce", "Seu estudo"];
}

// Frente 63 (C9): o rodapé da resposta, redesenhado na conversa reaberta a partir de `origem`. O texto dos
// trechos não foi gravado: cada fonte mostra rótulo, título (a mesma «origem» do rodapé da resposta, que já traz
// a página) e o botão «abrir» (que lê o material de novo).
// Fonte apagada, ou com o conteúdo ainda no cofre: aviso «trecho indisponível neste aparelho»; o clique
// continua dando os avisos de sempre (abrirFonteCitada / exigirConteudoDoc).
function rodapeReaberto(store, bruta) {
  const o = origemValida(bruta);
  if (!o || o.modo === "esclarecimento") return "";
  const fontesHTML = o.fontes
    .map((f) => {
      const [cls, rot] = origemDoTrecho({ tipo: f.tipo, origem: f.titulo });
      const abrivel = f.fonteId && (f.tipo === "material" || f.tipo === "resumo");
      const abrir = abrivel
        ? ` <button class="lnk chat-abrir-fonte" data-fonte="${esc(f.fonteId)}" data-pag="${esc(String(f.pagina || ""))}">${icone("external-link")} ${f.pagina ? "abrir pág. " + esc(String(f.pagina)) : "abrir"}</button>`
        : "";
      const indisp = abrivel && !store.fonteDoChatDisponivel(f.fonteId) ? `<div class="chat-trecho chat-trecho-indisp">Trecho indisponível neste aparelho.</div>` : "";
      return `<div class="chat-fonte">${indisp}<div class="chat-origem"><span class="origem-rotulo origem-${cls}">${rot}</span> ${esc(f.titulo)}${abrir}</div></div>`;
    })
    .join("");
  if (o.modo === "web") {
    const links = (o.web || []).map((w) => `<a href="${esc(urlSegura(w.uri) || "#")}" target="_blank" rel="noopener noreferrer">${esc(w.titulo)}</a>`).join("");
    return (links ? `<div class="chat-web-fontes"><b class="chat-nota">${icone("globe")} Fontes da web:</b>${links}</div>` : "") +
      `<details class="chat-nota chat-det-resp"><summary>${icone("info")} Busca na web · detalhes</summary><p>${icone("globe")} Respondi com busca na web: confira a fonte oficial.</p>` +
      (o.fontes.length ? `<details class="chat-fontes-det"><summary>${icone("book-open")} Trechos do seu material (${o.fontes.length})</summary>${fontesHTML}</details>` : "") + `</details>`;
  }
  if (o.modo === "material" && o.fontes.length)
    return `<details class="chat-fontes-det chat-origem-det chat-det-resp"><summary>${icone("bot")} Baseei-me em ${descricaoApoio(o.fontes)}: toque para conferir</summary>${fontesHTML}</details>`;
  // V7: a mesma linha recolhida da resposta ao vivo.
  const det = (dentro) => `<details class="chat-nota chat-det-resp"><summary>${icone("info")} Conhecimento geral · detalhes</summary>${dentro}</details>`;
  if (o.fontes.length)
    return det(`<p>${icone("bot")} Respondi com meu conhecimento geral: os trechos encontrados no seu material não tratam disso. Confira.</p>` +
      `<details class="chat-fontes-det"><summary>${icone("book-open")} Trechos encontrados (${o.fontes.length})</summary>${fontesHTML}</details>`);
  return det(`<p>${icone("bot")} Respondi com meu conhecimento geral: esse tema ainda não está no seu material. Confira.</p>`);
}

// Abre a página citada numa janela com o TEXTO daquela página (funciona mesmo sem o PDF, que a
// maioria dos materiais descarta) e, se o PDF estiver guardado, oferece abri-lo na página.
async function abrirFonteCitada(store, fonteId, pagina) {
  let p;
  try { p = await store.paginaDaFonte(fonteId, pagina); } catch (e) { return toast(e.message, "erro"); }
  if (!p) return toast("Não achei mais esse trecho (o material foi apagado ou mudou).", "erro");
  const titulo = `${p.titulo}${p.pagina ? ` · pág. ${p.pagina}` : ""}`;
  registrarAtividade({ tipo: "leitura", titulo: p.titulo, pagina: p.pagina || null });
  const pdf = p.temPdf ? `<p class="u-mt-8"><button class="btn btn-soft btn-sm" data-abrir-pdf>${icone("file-text")} Abrir no PDF nesta página</button></p>` : "";
  abrirJanela({
    titulo,
    corpoHTML: `<div class="chat-pagina-texto" style="white-space:pre-wrap">${esc(p.texto)}</div>${pdf}`,
    aoMontar: (overlay) => {
      overlay.querySelector("[data-abrir-pdf]")?.addEventListener("click", async () => {
        const { pdfData } = await store.binarioDoc(fonteId);
        // Sob demanda: o leitor de PDF é pesado e o chat carrega na abertura do app.
        if (pdfData) (await import("./pdfviewer.js")).abrirVisualizadorPdf(pdfData, p.titulo, p.pagina || 1);
        else toast("O PDF deste material não está guardado neste aparelho.", "erro");
      });
    },
  });
}

// Mostra/oculta o botão conforme o onboarding.
export function atualizarChatVisibilidade(onboarded) {
  const fab = document.getElementById("chat-fab");
  const panel = document.getElementById("chat-panel");
  if (fab) fab.style.display = onboarded ? "" : "none";
  if (!onboarded && panel) {
    panel.classList.add("oculto");
    panel.setAttribute("inert", ""); // fechado também para foco/teclado, não só visualmente
    const inp = panel.querySelector("#chat-in");
    if (inp) inp.tabIndex = -1;
  }
}

// Saudação inicial — Fase 2: persona única (Mentor) + CHIPS CONTEXTUAIS pela tela
// em que o usuário está (o Mentor parece atento ao que você está fazendo agora).
function msgInicial(store, rota) {
  const st = store.get();
  const tops = st.topicos.slice(0, 3);
  // v0.24 (C2): toda sugestão com o MESMO desenho (ícone + texto alinhados). Antes só as de IA
  // tinham ícone, e o texto das outras começava mais à esquerda.
  const chip = (q, rotulo, ico) => `<button class="chat-chip" data-q="${esc(q)}">${icone(ico)}<span>${esc(rotulo)}</span></button>`;
  const porRota = {
    pratica: [chip("Comente meus erros mais recentes de questões", "Comentar meus erros recentes", "message-square"), tops[0] ? chip(`Crie 5 questões de ${tops[0].nome}`, `Criar questões de ${tops[0].nome}`, "pencil-line") : ""],
    "pratica-ce": [chip("Comente meus erros mais recentes de questões", "Comentar meus erros recentes", "message-square")],
    erros: [chip("Qual padrão você vê nos meus erros?", "Padrão dos meus erros", "flag")],
    edital: [chip("Onde estou mais fraco no edital?", "Onde estou mais fraco?", "target")],
    leiseca: [tops[0] ? chip(`Crie 5 flashcards de ${tops[0].nome}`, `Flashcards de ${tops[0].nome}`, "layers") : ""],
    diagnostico: [chip("Explique minha semana de estudos", "Explicar minha semana", "trending-up")],
    revisoes: [chip("O que devo revisar primeiro hoje?", "O que revisar primeiro?", "repeat-2")],
    flashcards: [tops[0] ? chip(`Crie 5 flashcards de ${tops[0].nome}`, `Flashcards de ${tops[0].nome}`, "layers") : ""],
  };
  const contexto = (porRota[rota] || []).filter(Boolean).join("");
  // v0.25: no máximo 4 sugestões, sem repetir assunto (na tela Questões saíam 6, duas sobre erros).
  const chips = [
    contexto,
    tops[0] && !contexto.includes("flashcards de") ? chip(`Crie 5 flashcards de ${tops[0].nome}`, `Criar flashcards de ${tops[0].nome}`, "layers") : "",
    tops[1] ? chip(`Resuma o que eu tenho sobre ${tops[1].nome}`, `Resumir ${tops[1].nome}`, "file-text") : "",
    /erros/i.test(contexto) ? "" : chip("Quais são meus erros mais recentes?", "Ver meus erros recentes", "flag"),
  ].join("").split("</button>").filter((s) => s.trim()).slice(0, 3).map((s) => s + "</button>").join("") +
    chip("Como funciona o app?", "Como usar o app", "circle-help");
  // v0.25: a saudação diz como o Mentor trabalha DE VERDADE (chat-acoes.js): procura primeiro no
  // conteúdo do aluno; sem nada sobre o assunto, a resposta vem do conhecimento geral (com aviso).
  // O repertório inteiro (~20 ações) fica em CINCO SANFONAS sempre à vista: o nome do grupo e o que
  // ele contém aparecem fechados, e abrir mostra os exemplos. Antes era uma lista única de 20
  // linhas atrás de um só «Tudo o que o Mentor faz» — longa demais no celular. Cada exemplo
  // ESCREVE o pedido no campo (não executa).
  const cap = (modelo, rotulo) => `<button class="chat-cap" data-modelo="${esc(modelo)}" title="Escrever este pedido no campo para você completar">${esc(rotulo)}</button>`;
  const grupo = (ico, nome, contem, itens, rodape = "") =>
    `<details class="chat-grupo"><summary>${icone(ico)}<span class="chat-grupo-txt"><span class="chat-grupo-n">${nome}</span><span class="chat-grupo-c">${contem}</span></span>${icone("chevron-right")}</summary><div class="chat-grupo-itens">${itens.join("")}${rodape}</div></details>`;
  const t0 = tops[0] ? tops[0].nome : "";
  return `<div class="chat-boas">
      <p class="chat-boas-t">Como posso ajudar?</p>
      <p class="chat-boas-s">Uso primeiro o seu material e os anexos, com a fonte de cada trecho. Sem nada sobre o assunto, aviso e respondo pelo conhecimento geral. Nenhuma ação é executada sem o seu ok.</p>
      <p class="chat-boas-rot">Sugestões</p>
      <div class="chat-sugestoes">${chips}</div>
      <div class="chat-poss">
        <p class="chat-boas-rot">O que o Mentor faz</p>
        <p class="chat-cap-dica">Tocar num exemplo só escreve o pedido no campo.</p>
        ${grupo("message-square", "Tirar dúvidas", "Explicar, comparar, buscar na web", [
          cap("Explique ", "Explicar um tema, com a página do seu material"),
          cap("Qual a diferença entre ", "Comparar dois institutos"),
          cap("O que mudou recentemente sobre ", "Buscar na web (ligue a opção acima)"),
        ])}
        ${grupo("sparkles", "Gerar com IA", "Questões, C/E, flashcards, resumo, mapa", [
          cap(`Crie 5 questões de múltipla escolha de ${t0}`, "Questões de múltipla escolha"),
          cap(`Crie 10 itens Certo/Errado de ${t0}`, "Itens Certo/Errado"),
          cap(`Crie 5 flashcards de ${t0}`, "Flashcards de um tópico, material ou resumo"),
          cap("Crie 5 flashcards do art. ", "Flashcards ou questões de um artigo ou súmula"),
          cap(`Resuma ${t0}`, "Resumo de um tópico, dos seus erros ou dos flashcards"),
          cap(`Faça um mapa mental de ${t0}`, "Mapa mental de um tópico"),
          `<button class="chat-cap" data-anexar title="Escolher arquivos para anexar">De arquivos que você anexar <span class="chat-cap-nota">pelo clipe ao lado do campo, ou arrastando para cá</span></button>`,
          `<button class="chat-cap" data-estudio title="Abre o Estúdio de geração em Várias fontes">De vários materiais já salvos de uma vez <span class="chat-cap-nota">abre o Estúdio de geração, com mais ajustes</span></button>`,
        ], `<p class="chat-cap-rod">Anexos: PDF, Word, Excel, CSV, PowerPoint, texto e imagem (PDF escaneado e imagem precisam da IA). Valem só nesta conversa, não são salvos no app nem enviados à nuvem; à IA vão só os trechos usados.</p>`)}
        ${grupo("calendar", "Organizar", "Tarefas, revisões, lembretes, metas", [
          cap("Adicione a tarefa ", "Tarefa no Planejamento"),
          cap(`Agende a revisão de ${t0}`, "Revisão de um tópico"),
          cap("Me lembre de ", "Lembrete, com ou sem data"),
          cap("Crie a meta de ler os arts. ", "Meta de leitura de lei ou jurisprudência"),
          cap("Defina minha meta diária em ", "Metas de horas e data da prova"),
          cap(t0 ? `Marque ${t0} como concluído` : "Marque como concluído o tópico ", "Marcar um tópico como concluído"),
        ])}
        ${grupo("clock-3", "Registrar", "Sessão de estudo, cronômetro, erros", [
          cap("Registre uma sessão de ", "Sessão de estudo, com questões e páginas"),
          cap(`Inicie o cronômetro em ${t0}`, "Iniciar o cronômetro"),
          cap("Anote um erro: ", "Erro no Caderno de Erros"),
        ])}
        ${grupo("trending-up", "Analisar e navegar", "Seu progresso, telas do app, letra da lei", [
          cap("Analise meu progresso", "Analisar seu progresso e propor um plano"),
          cap("Abra ", "Abrir qualquer tela do app"),
          cap("Quero treinar a letra da lei", "Treinar ou ler a letra da lei e da jurisprudência"),
        ])}
      </div>
      ${st.config && st.config.iaProvider === "gemini" ? `<details class="chat-envio-info"><summary>${icone("send")}<span>O que vai para a IA (Google Gemini)</span>${icone("chevron-right")}</summary>${htmlEnvio(itensEnvio(store))}</details>` : ""}
    </div>`;
}

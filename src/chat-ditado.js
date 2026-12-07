// DITADO NO CHAT (v0.27). O aluno toca no microfone, fala, toca em «Pronto», e o texto transcrito
// entra no CAMPO da mensagem, no ponto em que estava o cursor, SEM ser enviado: ele revisa, corrige
// o que a transcrição errou e envia quando quiser (pedido do usuário em 06/12/2026: «a transcrição
// é antes de enviar»). Digitar continua valendo, inclusive junto com o ditado.
// A transcrição é do Gemini, com a chave do aluno; a gratuita serve, e na primeira vez ele fica
// sabendo que, nela, o Google pode usar a voz enviada. O áudio não é guardado: se a transcrição
// falhar, a gravação fica só na memória desta janela para «Tentar de novo».
import { iaDisponivel, transcreverDitado } from "./ia-provider.js";
import { mimePreferido, blobParaBase64 } from "./gravacao.js";
import { icone } from "./icones.js";
import { toast, escolher, confirmar } from "./ui.js";
import { humanizarErroIA, chaveRecusada } from "./util.js";

const MAX_SEG = 180; // 3 minutos: mensagem de chat, não aula (aula vai em Gravações)
const MIN_SEG = 0.7;
const BARRAS = 14;

export const temDitado = () => mimePreferido() !== null && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

export function botaoDitadoHTML() {
  if (!temDitado()) return "";
  return `<button type="button" class="chat-mic" data-ditado aria-label="Ditar a mensagem" title="Ditar: fale, e o texto aparece aqui no campo para você revisar antes de enviar">${icone("mic")}</button>`;
}
export const faixaDitadoHTML = () => `<div class="chat-ditado" role="status" aria-live="polite" hidden></div>`;

const usaGemini = (cfg) => !!(cfg && cfg.iaProvider === "gemini" && iaDisponivel(cfg));
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// Primeira vez: a voz vai ao Google. Com a chave gratuita, o Google pode usar o que recebe; a
// escolha é do aluno (o app vai ser repassado e tem de funcionar com a chave gratuita).
async function garantirAceite(store) {
  const c = store.get().config || {};
  if (c.ditadoAceiteEm) return true;
  let plano = store.planoIA();
  if (!plano) {
    plano = await escolher(
      "O ditado manda a gravação da sua voz ao Google (Gemini), com a SUA chave, só para virar texto. A gravação não fica guardada no app.\n\nQual é a sua chave do Gemini?",
      [
        { value: "gratuito", label: "Gratuita (Google AI Studio)", desc: "Sem cobrança. O Google pode usar o que recebe para melhorar os produtos dele, inclusive treinar modelos. Não dite dado pessoal sensível." },
        { value: "pago", label: "Paga (faturamento ativo)", desc: "O Google não usa o envio para treino. O custo depende do modelo escolhido e da tabela de preços do Google no momento, e entra no seu teto de gasto." },
      ],
      { lista: true }
    );
    if (!plano) return false;
    store.setConfig({ iaPlano: plano, ditadoAceiteEm: new Date().toISOString() });
    return true;
  }
  if (plano === "gratuito") {
    const ok = await confirmar(
      "O ditado manda a gravação da sua voz ao Google (Gemini), só para virar texto; o app não guarda o áudio.\n\nCom a chave gratuita, o Google pode usar o que recebe para melhorar os produtos dele, inclusive treinar modelos. Não dite dado pessoal sensível.",
      { perigo: false, ok: "Usar o ditado" }
    );
    if (!ok) return false;
  }
  store.setConfig({ ditadoAceiteEm: new Date().toISOString() });
  return true;
}

function mensagemDoMicrofone(e) {
  const n = e && e.name;
  if (n === "NotAllowedError" || n === "SecurityError") return "O microfone está bloqueado para o Mentor Concurso. Libere o acesso ao microfone (no navegador ou em Configurações do Windows › Privacidade › Microfone) e tente de novo.";
  if (n === "NotFoundError" || n === "OverconstrainedError") return "Não encontrei nenhum microfone neste aparelho.";
  if (n === "NotReadableError" || n === "AbortError") return "O microfone está em uso por outro programa. Feche-o e tente de novo.";
  return "Não consegui abrir o microfone.";
}

// Liga o ditado ao compositor do chat. Devolve { cancelar, atualizar } para o chat chamar ao fechar
// o painel (nada de gravar com o painel escondido) e ao abrir (a IA pode ter mudado).
export function ligarDitado({ store, app, panel, input, ajustarAltura }) {
  const btn = panel.querySelector("[data-ditado]");
  const faixa = panel.querySelector(".chat-ditado");
  if (!btn || !faixa) return { cancelar() {}, atualizar() {} };

  // estado: "parado" | "abrindo" | "gravando" | "transcrevendo" | "falhou"
  let estado = "parado";
  let rec = null, stream = null, pedacos = [], inicio = 0, relogio = null;
  let audioCtx = null, analisador = null, quadro = 0, niveis = [];
  let sel = null; // { ini, fim, valor }: onde o texto entra
  let pedido = 0; // a resposta de um pedido cancelado é ignorada
  let falhado = null; // { b64, mime } para «Tentar de novo»
  let abortar = null; // AbortController do pedido em andamento (Cancelar e fechar o chat o usam)
  let someFaixa = null;
  // O que o medidor ouviu nesta gravação (achado no app instalado, v0.27b: com o microfone mudo, o
  // áudio ia só de zeros ao Google e o modelo INVENTAVA uma frase plausível para o campo).
  let som = { quadros: 0, picoRms: 0, soZeros: true, rotulo: "" };
  let mudoNaFaixa = false;

  function pintarBotao() {
    const ico = estado === "gravando" ? "square" : estado === "transcrevendo" || estado === "abrindo" ? "loader-circle" : "mic";
    btn.innerHTML = icone(ico);
    btn.classList.toggle("gravando", estado === "gravando");
    btn.classList.toggle("ocupado", estado === "transcrevendo" || estado === "abrindo");
    btn.classList.toggle("indisponivel", !usaGemini(store.get().config));
    btn.setAttribute("aria-pressed", String(estado === "gravando"));
    btn.setAttribute("aria-label", estado === "gravando" ? "Parar e transcrever" : estado === "transcrevendo" ? "Transcrevendo" : "Ditar a mensagem");
    btn.title = estado === "gravando" ? "Parar e transcrever (o texto vai para o campo, sem enviar)" : estado === "transcrevendo" ? "Transcrevendo…" : usaGemini(store.get().config) ? "Ditar: fale, e o texto aparece aqui no campo para você revisar antes de enviar" : "Ditar: precisa do Gemini conectado em Configurações (a chave gratuita serve)";
    // aria-disabled, não disabled: o botão desativado perde o foco (vai para o <body>) e o Esc
    // deixaria de chegar ao painel para cancelar o ditado.
    btn.setAttribute("aria-disabled", String(estado === "transcrevendo" || estado === "abrindo"));
  }

  function mostrar(html, cls) {
    clearTimeout(someFaixa);
    faixa.className = `chat-ditado ${cls || ""}`.trim();
    faixa.innerHTML = html;
    faixa.hidden = false;
  }
  function esconder() { clearTimeout(someFaixa); faixa.hidden = true; faixa.innerHTML = ""; faixa.className = "chat-ditado"; }

  function faixaGravando() {
    mostrar(`<span class="chat-ditado-ponto" aria-hidden="true"></span><span class="chat-ditado-txt">Ouvindo</span>
      <span class="chat-ditado-tempo">0:00</span>
      <span class="chat-ditado-onda" aria-hidden="true">${"<i></i>".repeat(BARRAS)}</span>
      <span class="spacer"></span>
      <button type="button" class="lnk chat-ditado-x" data-ditado-cancelar>Cancelar</button>
      <button type="button" class="btn btn-primary btn-sm chat-ditado-ok" data-ditado-pronto>${icone("check")} Pronto</button>`, "gravando");
  }
  function pintarTempo() {
    const s = (performance.now() - inicio) / 1000;
    const t = faixa.querySelector(".chat-ditado-tempo");
    if (t) t.textContent = s >= MAX_SEG - 30 ? `${mmss(s)} · faltam ${Math.max(0, Math.ceil(MAX_SEG - s))} s` : mmss(s);
    if (s >= MAX_SEG) { toast("Chegou a 3 minutos: transcrevo até aqui. Para falar mais, dite de novo depois.", "ok"); parar(true); }
  }

  // Nível da voz: barras que andam da direita para a esquerda (mostra que o microfone está ouvindo).
  function ligarNivel() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = new AC();
      const fonte = audioCtx.createMediaStreamSource(stream);
      analisador = audioCtx.createAnalyser();
      analisador.fftSize = 512;
      fonte.connect(analisador);
      // Amostras em ponto flutuante: distinguem o zero digital (microfone mudo) de um silêncio de sala.
      const fbuf = typeof analisador.getFloatTimeDomainData === "function" ? new Float32Array(analisador.fftSize) : null;
      const buf = new Uint8Array(analisador.fftSize);
      niveis = Array(BARRAS).fill(0);
      let ultimo = 0;
      const passo = (agora) => {
        if (!analisador) return;
        quadro = requestAnimationFrame(passo);
        if (agora - ultimo < 70) return;
        ultimo = agora;
        let soma = 0, zeros = true;
        if (fbuf) {
          analisador.getFloatTimeDomainData(fbuf);
          for (let i = 0; i < fbuf.length; i++) { const v = fbuf[i]; soma += v * v; if (v !== 0) zeros = false; }
        } else {
          analisador.getByteTimeDomainData(buf);
          for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; soma += v * v; if (buf[i] !== 128) zeros = false; }
        }
        const rms = Math.sqrt(soma / (fbuf ? fbuf.length : buf.length));
        som.quadros++;
        if (rms > som.picoRms) som.picoRms = rms;
        if (!zeros) som.soZeros = false;
        avisarMudo(agora);
        niveis.push(Math.min(1, rms * 5.5));
        niveis.shift();
        const barras = faixa.querySelectorAll(".chat-ditado-onda i");
        barras.forEach((b, i) => b.style.setProperty("--n", niveis[i].toFixed(2)));
      };
      quadro = requestAnimationFrame(passo);
    } catch (_) { /* sem o medidor, o ditado funciona igual */ }
  }

  // Microfone mudo: depois de 2,5 s só de zeros, a própria faixa avisa (a gravação continua: o
  // aluno pode tirar o mudo e falar). Voltou som, volta o «Ouvindo».
  function avisarMudo(agora) {
    const t = faixa.querySelector(".chat-ditado-txt");
    if (!t) return;
    const mudo = som.soZeros && agora - inicio > 2500;
    if (mudo === mudoNaFaixa) return;
    mudoNaFaixa = mudo;
    faixa.classList.toggle("mudo", mudo);
    t.textContent = mudo ? "Microfone sem som" : "Ouvindo";
    t.title = mudo ? "Não está chegando som nenhum: o microfone parece mudo ou desligado. Tire o mudo e fale." : "";
  }
  // Nome do microfone sem os prefixos do Windows («Padrão - », «Comunicações - ») e o código USB.
  const nomeDoMicrofone = (r) => String(r || "").replace(/^(Padrão|Default|Comunicações|Communications)\s*-\s*/i, "").replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, "").trim();
  // Só vai ao Google o que tem som: com o medidor funcionando (≥ ~1 s medido), gravação só de zeros
  // é microfone mudo e gravação sem pico de voz é silêncio. Sem medidor, a IA decide ([SEM FALA]).
  const LIMIAR_FALA = 0.004; // RMS de um quadro de ~12 ms; fala, mesmo baixa, passa de 0,01
  function semSom() {
    if (som.quadros < 12) return null;
    if (som.soZeros) return "mudo";
    if (som.picoRms < LIMIAR_FALA) return "silencio";
    return null;
  }

  function soltarMicrofone() {
    cancelAnimationFrame(quadro);
    analisador = null;
    if (audioCtx) { audioCtx.close().catch(() => {}); audioCtx = null; }
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
    clearInterval(relogio); relogio = null;
  }

  async function comecar() {
    const cfg = store.get().config;
    if (!usaGemini(cfg)) {
      toast(cfg && cfg.iaProvider === "claude-cli" ? "O ditado transcreve com o Gemini, e a sua IA agora é o Claude local. Conecte também o Gemini em Configurações (a chave gratuita serve)." : "O ditado transcreve com o Gemini. Conecte o Gemini em Configurações (a chave gratuita serve).", "erro");
      return;
    }
    if (!(await garantirAceite(store))) return;
    estado = "abrindo"; pintarBotao();
    sel = { ini: input.selectionStart ?? input.value.length, fim: input.selectionEnd ?? input.value.length, valor: input.value };
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      estado = "parado"; pintarBotao();
      toast(mensagemDoMicrofone(e), "erro");
      return;
    }
    if (estado !== "abrindo") { soltarMicrofone(); return; } // cancelado enquanto pedia o microfone
    som = { quadros: 0, picoRms: 0, soZeros: true, rotulo: nomeDoMicrofone((stream.getAudioTracks()[0] || {}).label) };
    mudoNaFaixa = false;
    const mime = mimePreferido();
    try { rec = mime ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 32000 }) : new MediaRecorder(stream); }
    catch (_) { rec = new MediaRecorder(stream); }
    pedacos = [];
    rec.ondataavailable = (ev) => { if (ev.data && ev.data.size) pedacos.push(ev.data); };
    rec.start(1000);
    inicio = performance.now();
    estado = "gravando"; pintarBotao();
    faixaGravando();
    ligarNivel();
    relogio = setInterval(pintarTempo, 250);
  }

  function parar(transcrever) {
    if (estado === "abrindo") { estado = "parado"; pintarBotao(); return; }
    if (estado !== "gravando" || !rec) return;
    const r = rec; rec = null;
    const seg = (performance.now() - inicio) / 1000;
    const tipo = r.mimeType || mimePreferido() || "audio/webm";
    r.onstop = () => {
      soltarMicrofone();
      const blob = new Blob(pedacos, { type: tipo });
      pedacos = [];
      if (!transcrever) { estado = "parado"; pintarBotao(); esconder(); input.focus(); return; }
      // Mudo ou silêncio vêm antes do «curta demais»: o microfone mudo pode nem gerar áudio.
      const vazio = seg >= MIN_SEG ? semSom() : null;
      if (vazio) {
        estado = "parado"; pintarBotao();
        const motivo = vazio === "mudo"
          ? `Não chegou som nenhum do microfone em uso${som.rotulo ? `, ${som.rotulo.replace(/[<>&]/g, "")}` : ""}. Ele parece mudo ou desligado: confira o botão de mudo do fone e o microfone escolhido no Windows. Nada foi enviado ao Google.`
          : "A gravação ficou em silêncio, sem voz. Nada foi enviado ao Google. Tente de novo, mais perto do microfone.";
        mostrar(`<span class="chat-ditado-txt"><b>${vazio === "mudo" ? "Microfone sem som." : "Não ouvi nenhuma fala."}</b> ${motivo}</span><span class="spacer"></span><button type="button" class="lnk chat-ditado-x" data-ditado-cancelar>Fechar</button>`, "erro");
        return;
      }
      if (seg < MIN_SEG || !blob.size) {
        estado = "parado"; pintarBotao(); esconder();
        toast("A gravação ficou curta demais. Toque no microfone, fale e depois toque em «Pronto».", "erro");
        return;
      }
      const meuPedido = pedido;
      blobParaBase64(blob)
        .then((b64) => { if (pedido === meuPedido && estado === "transcrevendo") transcrever_({ b64, mime: tipo }); })
        .catch((e) => { if (pedido === meuPedido) falhou({ b64: null, mime: tipo }, e); });
    };
    try { r.stop(); } catch (_) { r.onstop(); }
    estado = "transcrevendo"; pintarBotao();
    mostrar(`<span class="mini-spin" aria-hidden="true"></span><span class="chat-ditado-txt">Transcrevendo o que você falou…</span><span class="spacer"></span><button type="button" class="lnk chat-ditado-x" data-ditado-cancelar>Cancelar</button>`, "transcrevendo");
  }

  async function transcrever_(audio) {
    const meu = ++pedido;
    estado = "transcrevendo"; pintarBotao();
    mostrar(`<span class="mini-spin" aria-hidden="true"></span><span class="chat-ditado-txt">Transcrevendo o que você falou…</span><span class="spacer"></span><button type="button" class="lnk chat-ditado-x" data-ditado-cancelar>Cancelar</button>`, "transcrevendo");
    abortar = typeof AbortController !== "undefined" ? new AbortController() : null;
    try {
      const texto = await transcreverDitado(store.get().config, { dataB64: audio.b64, mimeType: audio.mime, signal: abortar && abortar.signal });
      abortar = null;
      if (meu !== pedido) return;
      falhado = null;
      estado = "parado"; pintarBotao();
      if (!texto) {
        esconder();
        toast("Não ouvi nenhuma fala na gravação. Tente de novo, mais perto do microfone.", "erro");
        return;
      }
      inserir(texto);
    } catch (e) {
      abortar = null;
      if (meu !== pedido || (e && e.cancelado)) return;
      falhou(audio, e);
    }
  }

  function falhou(audio, e) {
    estado = audio && audio.b64 ? "falhou" : "parado";
    falhado = audio && audio.b64 ? audio : null;
    pintarBotao();
    // Chave recusada: tentar de novo não adianta (auditoria do PR #137). O botão leva às
    // Configurações; a gravação é descartada.
    const chave = chaveRecusada(e);
    if (chave) { falhado = null; estado = "parado"; pintarBotao(); }
    const motivo = chave ? "A chave do Gemini não foi aceita (inválida ou expirada). Confira a chave em Configurações › IA." : e && (e.code === "TETO_IA" || e.code === "IA_OFFLINE" || e.code === "COTA") ? e.message : humanizarErroIA(e);
    const botoes = chave
      ? `<button type="button" class="lnk chat-ditado-x" data-ditado-cancelar>Fechar</button><button type="button" class="btn btn-ghost btn-sm" data-ditado-config>${icone("settings")} Abrir Configurações</button>`
      : falhado
        ? `<button type="button" class="lnk chat-ditado-x" data-ditado-cancelar>Descartar</button><button type="button" class="btn btn-ghost btn-sm" data-ditado-repetir>${icone("rotate-ccw")} Tentar de novo</button>`
        : `<button type="button" class="lnk chat-ditado-x" data-ditado-cancelar>Fechar</button>`;
    mostrar(`<span class="chat-ditado-txt"><b>Não consegui transcrever.</b> ${motivo ? String(motivo).replace(/[<>&]/g, "") : ""}</span><span class="spacer"></span>${botoes}`, "erro");
  }

  // O texto entra onde estava o cursor ao começar (ou no fim, se o campo mudou desde então), com
  // espaço dos dois lados quando precisa. Não envia.
  function inserir(texto) {
    const v = input.value;
    const mesmo = sel && sel.valor === v;
    const ini = mesmo ? Math.min(sel.ini, v.length) : v.length;
    const fim = mesmo ? Math.min(sel.fim, v.length) : v.length;
    const antes = v.slice(0, ini), depois = v.slice(fim);
    const a = antes && !/\s$/.test(antes) ? " " : "";
    const d = depois && !/^\s/.test(depois) ? " " : "";
    input.value = antes + a + texto + d + depois;
    const cursor = (antes + a + texto).length;
    ajustarAltura();
    input.focus();
    input.setSelectionRange(cursor, cursor);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.classList.remove("ditado-novo"); void input.offsetWidth; input.classList.add("ditado-novo");
    setTimeout(() => input.classList.remove("ditado-novo"), 1400);
    mostrar(`${icone("check")}<span class="chat-ditado-txt">Pronto. Revise o texto no campo e envie quando quiser.</span>`, "feito");
    someFaixa = setTimeout(esconder, 4000);
  }

  // Cancelar durante a transcrição interrompe o pedido de verdade (AbortSignal até o fetch). O
  // áudio, porém, já foi enviado com o pedido: o aviso diz isso, sem fingir que ele «voltou».
  function cancelar({ silencioso = false } = {}) {
    pedido++;
    falhado = null;
    if (estado === "gravando") return parar(false);
    if (estado === "abrindo") { estado = "parado"; pintarBotao(); return; }
    const estavaTranscrevendo = estado === "transcrevendo";
    if (abortar) { try { abortar.abort(); } catch (_) {} abortar = null; }
    estado = "parado"; pintarBotao(); esconder();
    if (estavaTranscrevendo && !silencioso) toast("Ditado cancelado. O áudio já tinha sido enviado ao Google, mas o texto não vai para o campo.", "ok");
  }

  btn.addEventListener("click", () => {
    if (estado === "gravando") return parar(true);
    if (estado === "parado" || estado === "falhou") { falhado = null; esconder(); comecar(); }
  });
  faixa.addEventListener("click", (e) => {
    if (e.target.closest("[data-ditado-pronto]")) return parar(true);
    if (e.target.closest("[data-ditado-cancelar]")) return cancelar();
    if (e.target.closest("[data-ditado-repetir]") && falhado) return transcrever_(falhado);
    if (e.target.closest("[data-ditado-config]")) { esconder(); if (app && app.navigate) app.navigate("config"); }
  });
  // Esc durante o ditado cancela o ditado (e não fecha o chat).
  panel.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !(estado === "gravando" || estado === "abrindo" || estado === "transcrevendo" || estado === "falhou")) return;
    if (document.querySelector(".modal-overlay")) return;
    e.preventDefault(); e.stopPropagation();
    cancelar();
    input.focus();
  }, true);
  input.addEventListener("input", () => { if (faixa.classList.contains("feito")) esconder(); });

  pintarBotao();
  return { cancelar, atualizar: pintarBotao };
}

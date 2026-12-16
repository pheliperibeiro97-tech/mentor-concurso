// Cronômetro global e persistente. Vive FORA das telas (singleton montado no boot,
// como o chat), por dois motivos que a versão anterior — presa à tela "Hoje" — não
// resolvia:
//   1) Conta o tempo por CARIMBO (startedAt), não por "tique" de setInterval. Assim a
//      contagem é o tempo real decorrido, imune ao estrangulamento de aba em segundo
//      plano e à destruição/recriação do intervalo.
//   2) Um único intervalo global sobrevive à navegação. Ao sair de "Hoje" para
//      Flashcards/Questões/etc., o cronômetro CONTINUA e um mini-relógio flutuante
//      acompanha o usuário em qualquer tela.
//
// Modo REGRESSIVO: ao atingir o alvo, NÃO para — toca um sinal sonoro uma vez e segue
// contando o TEMPO EXTRA (overtime). Assim, definir 25 min e seguir +10 registra 35.
import { toast, confetti } from "./ui.js";
import { fmtMMSS } from "./util.js";
import { icone } from "./icones.js";
import { pipDisponivel, pipAberto, alternarPip, espelharNoPip } from "./crono-pip.js";

const LS_KEY = "mentor_crono_v1";

let app = null;
let widget = null;
let intervalId = null;
let naTelaHoje = false; // habilita o confete ao cruzar o alvo quando o usuário está na Home
let aoPedirRegistro = null; // callback: abre a janela de registro (injetado no boot)
const ouvintes = new Set();

// A tela/boot injeta como abrir a janela de registro de sessão (evita dependência circular
// com registro-sessao.js). Chamado ao clicar "Registrar" no flutuante/tela cheia.
export function setAoPedirRegistro(fn) {
  aoPedirRegistro = typeof fn === "function" ? fn : null;
}

// Estado persistido. `base` = segundos já acumulados antes do startedAt atual;
// `startedAt` = epoch(ms) do início do trecho em andamento (0 quando parado).
let s = {
  running: false,
  // Rótulos ao usuário: "progressivo" = Cronômetro (conta p/ cima); "regressivo" = Timer
  // (conta p/ baixo). Chaves internas mantidas por compatibilidade. + "pomodoro".
  modo: "regressivo",
  target: 25 * 60, // alvo em segundos (Timer e cada fase do Pomodoro)
  base: 0,
  startedAt: 0,
  alvoAtingido: false, // já cruzou o alvo (toca o som 1x e segue no tempo extra)
  // Pomodoro (ciclos estudo/pausa). Durações vêm da config (configuráveis pelo usuário).
  pomoFase: "estudo", // "estudo" | "curta" | "longa"
  pomoSessao: 1, // sessão de estudo atual dentro do ciclo
  pomoEstudoAcum: 0, // segundos de ESTUDO acumulados no ciclo (para sugerir no registro)
  fase: null,
  topicoId: null,
  // Concurso a que o tempo pertence. O cronômetro vive no localStorage GLOBAL, fora do estado
  // por perfil: sem este carimbo, começar a contar num concurso e registrar no outro lançava o
  // tempo no concurso errado, sem nada na tela dizendo isso.
  perfilId: null,
  faseNome: "",
  topicoLabel: "",
  cor: "#2E8E6E",
  pausedAt: 0, // epoch(ms) em que pausou — alimenta o contador de pausa efêmero
  modoTela: "pill", // "pill" (flutuante pequeno e arrastável) | "focus" (tela cheia)
  pos: null, // posição do pill arrastado {x,y}; null = posição padrão (CSS)
  pillOculto: false, // pill dispensado pelo usuário (o chip da topbar cobre a glanceabilidade)
};

function carregar() {
  try {
    const r = JSON.parse(localStorage.getItem(LS_KEY));
    if (r && typeof r === "object") s = { ...s, ...r };
  } catch (_) {}
  // Higieniza posição salva: descarta qualquer posição na FAIXA DO CABEÇALHO (topo),
  // que fazia o pill cobrir o H1/subtítulo de todas as telas (defeito visual nº1).
  // pos=null volta à âncora padrão (canto inferior, via CSS).
  if (s.pos && (typeof s.pos.y !== "number" || s.pos.y < 96)) s.pos = null;
  // Sobreviver a um reload acidental SEM contar o tempo de app fechado: retoma do último
  // checkpoint (`base`) começando a contar de agora. Perde-se, no máximo, um intervalo de
  // checkpoint (~10s), não as horas que o app possa ter ficado fechado.
  if (s.running) s.startedAt = Date.now();
  else if (s.base > 0) s.pausedAt = Date.now(); // o contador de pausa recomeça a cada reload
}
function salvar() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(s));
  } catch (_) {}
}

// ===== Sinal sonoro (Web Audio API — sem arquivo/asset) =====
let audioCtx = null;
function garantirAudio() {
  // Cria/retoma o contexto a partir de um gesto do usuário (iniciar), para que o
  // navegador permita tocar o som depois, a partir do tique.
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
  } catch (_) {}
}
// Estilo do alarme de fim (configurável): "curto" (1 toque), "longo" (3 toques, padrão)
// ou "insistente" (6 toques). Definido pelo app a partir das Configurações.
let estiloAlarme = "longo";
export function setEstiloAlarme(e) {
  estiloAlarme = ["curto", "longo", "insistente"].includes(e) ? e : "longo";
}
// Toca o alarme uma vez (botão "Testar" das Configurações).
export function tocarAlarmeTeste() {
  garantirAudio();
  tocarAlarme();
}

function tocarAlarme() {
  try {
    garantirAudio();
    if (!audioCtx) return;
    const reps = estiloAlarme === "curto" ? 1 : estiloAlarme === "insistente" ? 6 : 3;
    // Motivo ascendente agradável (sino), repetido conforme o estilo.
    const motivo = [[880, 0], [1175, 0.16], [987, 0.32], [1318, 0.48]];
    const espaco = 1.15; // segundos entre repetições
    const t0 = audioCtx.currentTime;
    for (let r = 0; r < reps; r++) {
      const base = t0 + r * espaco;
      motivo.forEach(([freq, dt]) => {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        const t = base + dt;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.24, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        osc.connect(g).connect(audioCtx.destination);
        osc.start(t);
        osc.stop(t + 0.2);
      });
    }
  } catch (_) {}
}

// ===== Tempo (sempre derivado de carimbos) =====
export function elapsedSeg() {
  return s.base + (s.running ? (Date.now() - s.startedAt) / 1000 : 0);
}
// Está em tempo extra? (Timer que já passou do alvo; Pomodoro nunca — ele avança de fase)
export function emOvertime() {
  return (s.modo === "regressivo" || s.modo === "pomodoro") && elapsedSeg() >= s.target;
}
// Valor a MOSTRAR conforme o modo. Timer/Pomodoro contam para baixo; ao passar do alvo
// (Pomodoro sem avanço automático), viram contagem do tempo EXTRA (para cima).
export function displaySeg() {
  const el = elapsedSeg();
  if (s.modo === "progressivo") return el;
  return el >= s.target ? el - s.target : s.target - el;
}

// ===== Pomodoro: durações (da config, configuráveis) + transição de fase =====
function pomoCfg() {
  const c = app && app.store ? app.store.get().config || {} : {};
  return {
    estudo: (c.pomoEstudo || c.pomodoroFoco || 25) * 60,
    curta: (c.pomoCurta || 5) * 60,
    longa: (c.pomoLonga || 15) * 60,
    sessoes: c.pomoSessoes || 4,
    autoAvanca: !!c.pomoAutoAvanca, // padrão: NÃO avança sozinho (o tempo extra conta como estudo)
  };
}
export function pomoDurFase(fase) {
  const p = pomoCfg();
  return fase === "estudo" ? p.estudo : fase === "curta" ? p.curta : p.longa;
}
export function pomoSessoesTotal() {
  return pomoCfg().sessoes;
}
export const POMO_ROTULO = { estudo: "Estudo", curta: "Pausa curta", longa: "Pausa longa" };
// Avança para a próxima fase do ciclo. `natural` = terminou o tempo (acumula o alvo cheio);
// senão (pular) acumula só o tempo decorrido da fase de estudo.
function avancarPomo(natural) {
  if (s.pomoFase === "estudo") {
    // Conta o tempo REAL estudado nesta fase (inclui o extra além do alvo).
    s.pomoEstudoAcum = (s.pomoEstudoAcum || 0) + Math.max(0, Math.round(elapsedSeg()));
  }
  let prox;
  if (s.pomoFase === "estudo") prox = s.pomoSessao >= pomoSessoesTotal() ? "longa" : "curta";
  else if (s.pomoFase === "curta") { prox = "estudo"; s.pomoSessao += 1; }
  else { prox = "estudo"; s.pomoSessao = 1; s.pomoEstudoAcum = 0; } // fim do ciclo → recomeça
  s.pomoFase = prox;
  s.target = pomoDurFase(prox);
  s.base = 0;
  s.startedAt = s.running ? Date.now() : 0;
  s.alvoAtingido = false;
}
// Pular a fase atual (botão ⏭ do Pomodoro): vai direto para a próxima.
export function pularFase() {
  if (s.modo !== "pomodoro") return;
  avancarPomo(false);
  emitir();
}
export function snapshot() {
  const el = elapsedSeg();
  return {
    running: s.running,
    modo: s.modo,
    target: s.target,
    elapsed: el,
    restante: Math.max(0, s.target - el),
    display: displaySeg(),
    overtime: emOvertime(),
    alvoAtingido: s.alvoAtingido,
    fase: s.fase,
    topicoId: s.topicoId,
    perfilId: s.perfilId,
    iniciadoEm: s.iniciadoEm || 0,
    faseNome: s.faseNome,
    topicoLabel: s.topicoLabel,
    cor: s.cor,
    pausadoSeg: !s.running && s.base > 0 ? Math.max(0, (Date.now() - (s.pausedAt || Date.now())) / 1000) : 0,
    // Pomodoro
    pomoFase: s.pomoFase,
    pomoSessao: s.pomoSessao,
    pomoSessoes: s.modo === "pomodoro" ? pomoSessoesTotal() : 0,
    pomoEstudoSeg: (s.pomoEstudoAcum || 0) + (s.modo === "pomodoro" && s.pomoFase === "estudo" ? el : 0),
  };
}

// ===== Notificação aos displays (mini-relógio + assinantes da tela Hoje) =====
function notificarDisplays() {
  atualizarWidget();
  espelharNoPip(s.running); // o play/pause da janelinha do sistema segue o app
  const snap = snapshot();
  ouvintes.forEach((fn) => {
    try {
      fn(snap);
    } catch (_) {}
  });
}
function emitir() {
  // Mudança de estado: notifica e PERSISTE (o tique normal não persiste a cada segundo).
  notificarDisplays();
  salvar();
}
// Assina atualizações por segundo (a tela "Hoje" usa para refrescar o display grande).
export function onTick(fn) {
  ouvintes.add(fn);
  return () => ouvintes.delete(fn);
}

// ===== Operações =====
export function iniciar() {
  if (s.running) return;
  garantirAudio(); // gesto do usuário: libera o som do alarme depois
  // Hora em que a SESSÃO começou (não a retomada de uma pausa): é a janela em que o registro de
  // um toque procura as questões feitas e as páginas lidas (src/proposta-sessao.js).
  if (!s.base) s.iniciadoEm = Date.now();
  s.running = true;
  s.startedAt = Date.now();
  s.pausedAt = 0; // saiu da pausa
  emitir();
}
export function pausar() {
  if (!s.running) return;
  s.base = elapsedSeg(); // congela o acumulado
  s.running = false;
  s.startedAt = 0;
  s.pausedAt = Date.now(); // começa a contar o tempo em pausa
  emitir();
}
export function toggle() {
  s.running ? pausar() : iniciar();
}
export function zerar() {
  s.running = false;
  s.startedAt = 0;
  s.base = 0;
  s.iniciadoEm = 0;
  s.pausedAt = 0;
  s.alvoAtingido = false;
  // Pomodoro: zerar reinicia o ciclo (fase estudo, sessão 1, acumulado 0) — evita
  // duplicar o tempo de estudo no próximo registro (registrar chama zerar).
  if (s.modo === "pomodoro") {
    s.pomoFase = "estudo";
    s.pomoSessao = 1;
    s.pomoEstudoAcum = 0;
    s.target = pomoDurFase("estudo");
  }
  emitir();
}
export function setModo(modo) {
  if (modo === s.modo) return;
  s.running = false;
  s.startedAt = 0;
  s.base = 0;
  s.alvoAtingido = false;
  s.modo = modo;
  if (modo === "pomodoro") {
    // Começa um ciclo novo na fase de estudo.
    s.pomoFase = "estudo";
    s.pomoSessao = 1;
    s.pomoEstudoAcum = 0;
    s.target = pomoDurFase("estudo");
  }
  emitir();
}
export function setTarget(seg) {
  s.running = false;
  s.startedAt = 0;
  s.base = 0;
  s.alvoAtingido = false;
  s.target = Math.max(1, Math.round(seg));
  emitir();
}
// Define o alvo só quando o cronômetro está ocioso (não atrapalha uma sessão em curso).
export function setTargetIfIdle(seg) {
  if (s.running || s.base > 0) return;
  if (s.target === Math.round(seg)) return;
  s.target = Math.max(1, Math.round(seg));
  emitir();
}
// Vínculo (fase/tópico) — para o registro e para o rótulo do mini-relógio.
export function vincular({ fase, topicoId, faseNome, topicoLabel, cor, perfilId }) {
  s.fase = fase ?? s.fase;
  s.topicoId = topicoId ?? null;
  if (perfilId !== undefined) s.perfilId = perfilId;
  s.faseNome = faseNome ?? s.faseNome;
  s.topicoLabel = topicoLabel ?? "";
  if (cor) s.cor = cor;
  salvar();
  atualizarWidget();
}

// ===== Relógio flutuante: "pill" arrastável (padrão) + modo "foco" (tela cheia) =====
function ativo() {
  return s.running || s.base > 0;
}
let popAberto = false;
function montarWidget() {
  if (document.getElementById("crono-fab")) return;
  widget = document.createElement("div");
  widget.id = "crono-fab";
  widget.className = "cf";
  widget.innerHTML = `
    <div class="cf-pop" hidden role="dialog" aria-label="Cronômetro">
      <div class="cf-topbar">
        <div class="cf-modos">
          <button class="cf-modo" data-modo="progressivo" title="Conta para cima, até você interromper.">Cronômetro</button>
          <button class="cf-modo" data-modo="regressivo" title="Conta para baixo, a partir do tempo definido.">Timer</button>
          <button class="cf-modo" data-modo="pomodoro" title="Ciclos de estudo e pausa.">Pomodoro</button>
        </div>
        <!-- UM botão para os dois caminhos, decidido no clique: janelinha flutuante onde o
             aparelho abre de verdade, e "só o cronômetro" (janela separada, para pôr na Tela de
             Início do iPad) onde não abre. Um botão só porque a decisão pode MUDAR depois da
             primeira tentativa: o iPad aceita o pedido e não abre nada, e isso só se descobre
             tentando; com dois botões, o widget precisaria ser remontado no meio. -->
        <button class="cf-x" data-cf-tela-cheia aria-label="Tela cheia" title="Tela cheia, com o relógio centralizado.">${icone("maximize")}</button>
        <button class="cf-x cf-pip" data-cf-flutuar aria-label="Flutuar por cima" data-tip="No aplicativo de computador, abre uma janelinha que fica acima de qualquer programa. No navegador, a janelinha só fica acima da própria aba.">${icone("picture-in-picture-2")}</button>
        <button class="cf-x" data-cf-fechar aria-label="Fechar">${icone("x")}</button>
      </div>
      <div class="cf-disp"><div class="cf-big">00:00</div><div class="cf-cap"></div></div>
      <div class="cf-timer">
        <div class="cf-presets">
          <button class="cf-preset" data-min="10">10</button>
          <button class="cf-preset" data-min="25">25</button>
          <button class="cf-preset" data-min="50">50</button>
          <label class="cf-livre">livre <input class="cf-min" type="number" min="1" max="300" /> min</label>
        </div>
      </div>
      <div class="cf-pomo">
        <div class="cf-pomo-fases">
          <span class="cf-fase" data-fase="estudo">Estudo</span>
          <span class="cf-fase" data-fase="curta">Pausa curta</span>
          <span class="cf-fase" data-fase="longa">Pausa longa</span>
        </div>
        <div class="cf-pomo-sess"></div>
        <details class="cf-pomo-cfg">
          <summary>${icone("settings")} Durações (min)</summary>
          <div class="cf-pomo-grid">
            <label>Estudo <input data-cfg="pomoEstudo" type="number" min="1" max="120" /></label>
            <label>Pausa curta <input data-cfg="pomoCurta" type="number" min="1" max="60" /></label>
            <label>Pausa longa <input data-cfg="pomoLonga" type="number" min="1" max="60" /></label>
            <label>Sessões <input data-cfg="pomoSessoes" type="number" min="1" max="12" /></label>
          </div>
          <label class="cf-pomo-auto" title="Ligado: entra na pausa sozinho ao bater o tempo. Desligado: toca o alarme mas segue contando o tempo extra (que conta como estudo) até você tocar em ⏭."><input data-cfg="pomoAutoAvanca" type="checkbox" /> Avançar de fase sozinho</label>
        </details>
      </div>
      <div class="cf-ctrl">
        <button class="cf-play" data-cf-toggle aria-label="Iniciar ou pausar">${icone("play")}</button>
        <button class="cf-sec" data-cf-zerar title="Zerar" aria-label="Zerar">${icone("rotate-ccw")}</button>
        <button class="cf-sec cf-skip" data-cf-pular title="Pular fase" aria-label="Pular fase">${icone("skip-forward")}</button>
        <button class="cf-reg" data-cf-registrar>Registrar sessão</button>
      </div>
    </div>
    <button class="cf-btn" data-cf-abrir aria-label="Abrir o cronômetro">${icone("clock-3")}<span class="cf-btn-t">Cronômetro</span></button>
    <div class="cf-full" hidden role="dialog" aria-modal="true" aria-label="Cronômetro em tela cheia">
      <button class="cf-full-fechar" data-cf-full-fechar aria-label="Fechar tela cheia">${icone("x")}</button>
      <div class="cf-full-big">00:00</div>
      <div class="cf-full-cap"></div>
      <div class="cf-full-ctrl">
        <button class="cf-play" data-cf-full-toggle aria-label="Iniciar ou pausar">${icone("play")}</button>
        <button class="cf-sec" data-cf-full-zerar title="Zerar" aria-label="Zerar">${icone("rotate-ccw")}</button>
        <button class="cf-sec cf-full-skip" data-cf-full-pular title="Pular fase" aria-label="Pular fase">${icone("skip-forward")}</button>
      </div>
    </div>`;
  document.body.appendChild(widget);

  const on = (sel, ev, fn) => widget.querySelector(sel)?.addEventListener(ev, fn);
  on(".cf-btn", "click", (e) => { e.stopPropagation(); setPopAberto(!popAberto); });
  on("[data-cf-fechar]", "click", () => setPopAberto(false));
  const ehDesktop = () => typeof window !== "undefined" && (!!window.__TAURI_INTERNALS__ || !!window.__TAURI__);

  // Janela NATIVA sempre por cima (só no app de computador).
  //
  // O caso de uso é "estudar no PDF do cursinho com o tempo à vista", e ele não funcionava: o
  // botão caía no PiP de VÍDEO, que fica por cima da janela do navegador, não por cima de
  // outros aplicativos. Toda a infraestrutura já existia — `crono.html` no build, o label
  // `crono` nas permissões, a detecção em `main.js` e o fechamento aqui — só faltava quem
  // CRIASSE a janela. As permissões `allow-set-always-on-top` e `allow-create-webview-window`
  // estavam declaradas sem nenhum chamador.
  const abrirJanelaNativa = async () => {
    const { WebviewWindow } = await import("@tauri-apps/api/webviewWindow");
    const existente = await WebviewWindow.getByLabel("crono");
    if (existente) { await existente.setFocus(); return true; }
    const janela = new WebviewWindow("crono", {
      url: "crono.html",
      title: "Cronômetro",
      width: 260, height: 132, minWidth: 200, minHeight: 110,
      alwaysOnTop: true,   // o ponto todo: fica acima do PDF, do navegador, de tudo
      decorations: false,  // sem barra de título: 260x132 é pequeno demais para gastar com ela
      resizable: true,
      skipTaskbar: true,   // é acessório da janela principal, não um segundo app na barra
    });
    return await new Promise((resolve) => {
      janela.once("tauri://created", () => resolve(true));
      janela.once("tauri://error", () => resolve(false));
      setTimeout(() => resolve(false), 4000); // não deixa o clique pendurado se nada responder
    });
  };

  const abrirSoCronometro = () => {
    try {
      window.open("crono.html", "_blank", "noopener");
      toast("Abri só o cronômetro. No iPad: Compartilhar → Adicionar à Tela de Início; depois use essa janela ao lado do outro app.", "ok");
    } catch (_) {
      toast("Não consegui abrir a janela do cronômetro.", "erro");
    }
  };
  // No celular o PiP de vídeo não compensa (tela pequena, comportamento inconsistente entre
  // navegadores) — nem tenta, vai direto para "abrir só o cronômetro". No desktop segue
  // tentando o PiP normalmente. Mesmo breakpoint usado para o resto do app tratar "mobile".
  const ehMobile = () => window.matchMedia("(max-width: 560px), (pointer: coarse)").matches;
  on("[data-cf-flutuar]", "click", async (e) => {
    e.stopPropagation();
    // No app de computador, a janela NATIVA vem primeiro: é a única que fica acima de outros
    // aplicativos, que é o que "flutuar" promete. O PiP de vídeo continua como reserva para o
    // navegador (e para o caso de a janela não abrir).
    if (ehDesktop()) {
      try {
        if (await abrirJanelaNativa()) { setPopAberto(false); return; }
      } catch (err) {
        console.warn("[crono] janela nativa indisponível:", err);
      }
    }
    if (ehMobile() || !pipDisponivel()) return abrirSoCronometro();
    try {
      await alternarPip({
        estado: () => ({
          texto: (emOvertime() ? "+" : "") + fmtMMSS(displaySeg()),
          legenda: emOvertime() ? "Tempo extra" : [s.faseNome, s.topicoLabel].filter(Boolean).join(" · ") || "Em foco",
          cor: s.cor,
          rodando: s.running,
          extra: emOvertime(),
        }),
        onPlayPause: (querRodar) => { if (querRodar !== s.running) toggle(); },
      });
      if (pipAberto()) {
        setPopAberto(false); // a janelinha assume; o pop atrapalharia
      } else {
        // O aparelho aceitou o pedido e não abriu nada (o caso do iPad). `alternarPip` já anotou
        // que aqui não funciona, então o botão vira "só o cronômetro" no próximo desenho — e a
        // pessoa não sai de mãos vazias deste clique.
        toast("Este aparelho não abre a janelinha flutuante. Abrindo só o cronômetro, que dá para usar numa janela pequena.", "erro");
        atualizarWidget();
        abrirSoCronometro();
      }
    } catch (err) {
      toast("Este aparelho não abre a janelinha flutuante. Abrindo só o cronômetro, que dá para usar numa janela pequena.", "erro");
      atualizarWidget();
      abrirSoCronometro();
    }
  });
  on("[data-cf-toggle]", "click", toggle);
  on("[data-cf-zerar]", "click", zerar);
  on("[data-cf-pular]", "click", pularFase);
  on("[data-cf-registrar]", "click", () => { if (aoPedirRegistro) aoPedirRegistro(); else if (app) app.navigate("hoje"); });
  on("[data-cf-tela-cheia]", "click", (e) => { e.stopPropagation(); abrirTelaCheia(); });
  on("[data-cf-full-fechar]", "click", fecharTelaCheia);
  on("[data-cf-full-toggle]", "click", toggle);
  on("[data-cf-full-zerar]", "click", zerar);
  on("[data-cf-full-pular]", "click", pularFase);
  widget.querySelector(".cf-full")?.addEventListener("click", (e) => { if (e.target === widget.querySelector(".cf-full")) fecharTelaCheia(); });
  widget.querySelectorAll(".cf-modo").forEach((b) =>
    b.addEventListener("click", () => {
      const novo = b.getAttribute("data-modo");
      if (novo === s.modo) return;
      setModo(novo);
      if (novo === "regressivo") {
        const alvoMin = app && app.store ? app.store.get().config.pomodoroFoco || 25 : 25;
        setTargetIfIdle(alvoMin * 60);
      }
    })
  );
  widget.querySelectorAll(".cf-preset").forEach((b) =>
    b.addEventListener("click", () => setTarget((parseInt(b.dataset.min, 10) || 25) * 60))
  );
  const minEl = widget.querySelector(".cf-min");
  if (minEl) minEl.addEventListener("change", () => {
    const min = Math.max(1, parseInt(minEl.value, 10) || 25);
    setTarget(min * 60);
    if (app && app.store) app.store.setConfig({ pomodoroFoco: min });
  });
  widget.querySelectorAll("[data-cfg]").forEach((inp) =>
    inp.addEventListener("change", () => {
      const key = inp.getAttribute("data-cfg");
      const v = inp.type === "checkbox" ? inp.checked : Math.max(1, parseInt(inp.value, 10) || 1);
      if (app && app.store) app.store.setConfig({ [key]: v });
      if (s.modo === "pomodoro" && !ativo()) { s.target = pomoDurFase(s.pomoFase); emitir(); }
      else atualizarWidget();
    })
  );
  // Fecha ao clicar fora / Esc. Usa POINTERDOWN (não click): assim, ao abrir o popover por
  // um botão externo (ex.: "Cronômetro" do Hoje), o clique que dispara a abertura não é
  // interpretado como "clique fora" — no pointerdown desse gatilho, popAberto ainda é false.
  document.addEventListener("pointerdown", (e) => { if (popAberto && !widget.contains(e.target)) setPopAberto(false); });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (telaCheiaAberta) fecharTelaCheia();
    else if (popAberto) setPopAberto(false);
  });
}

function setPopAberto(v) {
  popAberto = !!v;
  const pop = widget && widget.querySelector(".cf-pop");
  if (pop) pop.hidden = !popAberto;
  if (widget) widget.classList.toggle("cf-open", popAberto);
  if (popAberto) atualizarWidget();
}

// ===== Tela cheia: fundo desfocado + relógio centralizado (voltou por pedido do usuário —
// tinha sumido quando o "flutuar" ganhou o popover). Independente do PiP: é só CSS/DOM, então
// funciona em qualquer navegador (inclusive iPad, onde o PiP de vídeo não existe). =====
let telaCheiaAberta = false;
function abrirTelaCheia() {
  if (!widget) return;
  telaCheiaAberta = true;
  setPopAberto(false);
  const full = widget.querySelector(".cf-full");
  if (full) full.hidden = false;
  atualizarTelaCheia();
}
function fecharTelaCheia() {
  telaCheiaAberta = false;
  const full = widget && widget.querySelector(".cf-full");
  if (full) full.hidden = true;
}
function atualizarTelaCheia() {
  if (!widget || !telaCheiaAberta) return;
  const over = emOvertime();
  const pausadoSeg = !s.running && s.base > 0 ? Math.max(0, (Date.now() - (s.pausedAt || Date.now())) / 1000) : 0;
  const big = widget.querySelector(".cf-full-big");
  if (big) big.textContent = (over ? "+" : "") + fmtMMSS(displaySeg());
  const cap = widget.querySelector(".cf-full-cap");
  if (cap) {
    if (pausadoSeg > 0) cap.textContent = `Em pausa ${fmtMMSS(pausadoSeg)}`;
    else if (s.modo === "pomodoro") cap.textContent = `${POMO_ROTULO[s.pomoFase]} · sessão ${s.pomoSessao} de ${pomoSessoesTotal()}`;
    else if (over) cap.textContent = "Tempo extra: pause quando terminar";
    else if (s.modo === "progressivo") cap.textContent = "Contando o tempo de estudo";
    else cap.textContent = "Conta regressiva do bloco";
  }
  const playBtn = widget.querySelector("[data-cf-full-toggle]");
  if (playBtn) playBtn.innerHTML = s.running ? icone("pause") : icone("play");
  const temTempo = s.running || s.base > 0;
  const zerarBtn = widget.querySelector("[data-cf-full-zerar]");
  if (zerarBtn) zerarBtn.style.display = temTempo ? "" : "none";
  const skipBtn = widget.querySelector("[data-cf-full-pular]");
  if (skipBtn) skipBtn.style.display = s.modo === "pomodoro" ? "" : "none";
}

// Retrocompat: entradas antigas ("Começar agora"/"Cronômetro" do Hoje) abrem o popover.
export function setModoTela(modo) {
  setPopAberto(modo === "focus");
}

function atualizarWidget() {
  if (!widget) return;
  const over = emOvertime();
  const pausadoSeg = !s.running && s.base > 0 ? Math.max(0, (Date.now() - (s.pausedAt || Date.now())) / 1000) : 0;
  widget.style.setProperty("--crono-cor", s.cor || "#2E8E6E");
  widget.classList.toggle("rodando", s.running);
  widget.classList.toggle("ativo", ativo());
  widget.classList.toggle("extra", over);
  widget.classList.toggle("pausado", pausadoSeg > 0);
  // Botão de flutuar: fica aceso enquanto a janelinha está aberta, senão não dá para saber se
  // o clique pegou (a janelinha vive por cima de OUTRO aplicativo).
  // O rótulo acompanha o que o botão VAI fazer: onde a janelinha flutuante não abre (iPad), ele
  // abre a página só-do-cronômetro, e prometer "flutuar por cima" ali seria mentira.
  const bp = widget.querySelector("[data-cf-flutuar]");
  if (bp) {
    const on = pipAberto();
    bp.classList.toggle("on", on);
    bp.title = on
      ? "Fechar a janelinha flutuante"
      : pipDisponivel()
        ? "Deixar o cronômetro flutuando por cima dos outros aplicativos. No computador a janelinha traz play/pausa; zerar e trocar de modo seguem aqui."
        : "Abrir só o cronômetro, numa janela separada. No iPad, adicione essa página à Tela de Início e use-a numa janela pequena ao lado do outro aplicativo.";
    bp.setAttribute("aria-label", on ? "Fechar a janelinha" : pipDisponivel() ? "Flutuar por cima" : "Abrir só o cronômetro");
  }
  // Botão FAB: tempo ao vivo quando ativo; "Cronômetro" quando ocioso.
  const btnT = widget.querySelector(".cf-btn-t");
  if (btnT) btnT.textContent = ativo() ? (over ? "+" : "") + fmtMMSS(displaySeg()) : "Cronômetro";
  // Nome acessível = texto visível + função (WCAG 2.5.3): o tempo aparece na pílula do topo.
  const btnF = widget.querySelector(".cf-btn");
  if (btnF && btnT) btnF.setAttribute("aria-label", ativo() ? `${btnT.textContent}, abrir o cronômetro` : "Cronômetro");
  atualizarTelaCheia(); // independente do popover — a tela cheia pode estar aberta com o pop fechado
  if (!popAberto) return; // só atualiza o miolo do popover quando aberto
  widget.querySelectorAll(".cf-modo").forEach((b) => b.classList.toggle("on", b.getAttribute("data-modo") === s.modo));
  const showTimer = s.modo === "regressivo", showPomo = s.modo === "pomodoro";
  widget.querySelector(".cf-timer").style.display = showTimer ? "" : "none";
  widget.querySelector(".cf-pomo").style.display = showPomo ? "" : "none";
  widget.querySelector(".cf-skip").style.display = showPomo ? "" : "none";
  const big = widget.querySelector(".cf-big");
  if (big) big.textContent = (over ? "+" : "") + fmtMMSS(displaySeg());
  const cap = widget.querySelector(".cf-cap");
  if (cap) {
    if (pausadoSeg > 0) cap.textContent = `Em pausa ${fmtMMSS(pausadoSeg)}`;
    else if (showPomo) cap.textContent = `${POMO_ROTULO[s.pomoFase]} · sessão ${s.pomoSessao} de ${pomoSessoesTotal()}`;
    else if (over) cap.textContent = "Tempo extra: pause quando terminar";
    else if (s.modo === "progressivo") cap.textContent = "Contando o tempo de estudo";
    else cap.textContent = "Conta regressiva do bloco";
  }
  widget.querySelectorAll(".cf-preset").forEach((b) => b.classList.toggle("on", (parseInt(b.dataset.min, 10) || 0) * 60 === s.target));
  const minEl = widget.querySelector(".cf-min");
  if (minEl && document.activeElement !== minEl) minEl.value = Math.round(s.target / 60);
  widget.querySelectorAll(".cf-fase").forEach((b) => {
    const f = b.getAttribute("data-fase");
    b.classList.toggle("on", showPomo && f === s.pomoFase);
    b.classList.toggle("pausa", f !== "estudo");
  });
  const sess = widget.querySelector(".cf-pomo-sess");
  if (sess) sess.textContent = `Sessão ${s.pomoSessao} de ${pomoSessoesTotal()}`;
  const cfg = pomoCfg();
  const setInp = (key, val) => { const i = widget.querySelector(`[data-cfg="${key}"]`); if (i && document.activeElement !== i) i.value = val; };
  setInp("pomoEstudo", Math.round(cfg.estudo / 60));
  setInp("pomoCurta", Math.round(cfg.curta / 60));
  setInp("pomoLonga", Math.round(cfg.longa / 60));
  setInp("pomoSessoes", cfg.sessoes);
  const chkAuto = widget.querySelector('[data-cfg="pomoAutoAvanca"]');
  if (chkAuto && document.activeElement !== chkAuto) chkAuto.checked = cfg.autoAvanca;
  widget.querySelector("[data-cf-toggle]").innerHTML = s.running ? icone("pause") : icone("play");
  const temTempo = s.running || s.base > 0;
  widget.querySelector("[data-cf-zerar]").style.display = temTempo ? "" : "none";
  widget.querySelector("[data-cf-registrar]").style.display = temTempo ? "" : "none";
}
// A tela "Hoje" avisa quando está visível (habilita o confete ao cruzar o alvo).
export function setTelaHoje(v) {
  naTelaHoje = !!v;
  atualizarWidget();
}

// ===== Tique global (um só, vive enquanto o app estiver aberto) =====
let ticksDesdeCheckpoint = 0;
function checkpoint() {
  // Consolida o tempo corrido em `base` sem alterar o total, e persiste. Serve de âncora
  // caso o app seja recarregado (ver carregar()).
  s.base = elapsedSeg();
  s.startedAt = Date.now();
  salvar();
}
function tick() {
  if (!s.running) {
    // pausado com tempo acumulado: atualiza o contador de pausa efêmero (1x/s)
    if (s.base > 0) notificarDisplays();
    return;
  }
  // Ao cruzar o alvo (regressivo): sinaliza UMA vez (som + aviso) e SEGUE contando o extra.
  if (s.modo === "regressivo" && !s.alvoAtingido && elapsedSeg() >= s.target) {
    s.alvoAtingido = true;
    salvar();
    tocarAlarme();
    if (naTelaHoje) confetti(); // marco: bloco de foco concluído (só se o cronômetro grande está à vista)
    toast(`Tempo do bloco (${Math.round(s.target / 60)} min) atingido. Seguindo no tempo extra; pause quando terminar.`);
  }
  // Pomodoro: ao terminar a fase, toca o alarme UMA vez. Se "avançar sozinho" estiver
  // ligado, passa para a próxima fase; senão SEGUE contando o tempo extra (que conta como
  // estudo) até o usuário tocar em ⏭.
  if (s.modo === "pomodoro" && !s.alvoAtingido && elapsedSeg() >= s.target) {
    s.alvoAtingido = true;
    salvar();
    tocarAlarme();
    if (naTelaHoje && s.pomoFase === "estudo") confetti();
    if (pomoCfg().autoAvanca) {
      const antes = POMO_ROTULO[s.pomoFase];
      avancarPomo(true);
      toast(`${antes} concluído. Agora: ${POMO_ROTULO[s.pomoFase]}${s.pomoFase === "estudo" ? ` · sessão ${s.pomoSessao}` : ""}.`);
    } else {
      toast(`${POMO_ROTULO[s.pomoFase]} (${Math.round(s.target / 60)} min) concluído: seguindo no tempo extra. Toque em ⏭ para a próxima fase.`);
    }
    emitir();
  }
  if (++ticksDesdeCheckpoint >= 10) {
    ticksDesdeCheckpoint = 0;
    checkpoint();
  }
  notificarDisplays(); // só atualiza displays; não persiste a cada segundo
}

// ===== Sincronia entre janelas (principal ↔ janela flutuante) via localStorage =====
// Quando uma janela altera o cronômetro, a outra recebe o evento "storage" e adota o
// estado. O tempo é por carimbo (startedAt), então o relógio é compartilhado.
let storageLigado = false;
function ligarSincroniaStorage() {
  if (storageLigado || typeof window === "undefined") return;
  storageLigado = true;
  window.addEventListener("storage", (e) => {
    if (e.key !== LS_KEY || !e.newValue) return;
    try {
      const r = JSON.parse(e.newValue);
      if (r && typeof r === "object") {
        s = { ...s, ...r };
        notificarDisplays();
      }
    } catch (_) {}
  });
}

// Monta a VIEW da janela flutuante (carregada com ?crono=1). Só o relógio + controles.
export function montarCronoMini() {
  carregar();
  ligarSincroniaStorage();
  document.body.classList.add("crono-mini-body");
  const el = document.createElement("div");
  el.className = "crono-mini-win";
  el.innerHTML = `
    <div class="cmw-linha" data-tauri-drag-region>
      <button class="cmw-btn cmw-toggle" title="Iniciar / pausar">${icone("play")}</button>
      <div class="cmw-time" data-tauri-drag-region>00:00</div>
      <button class="cmw-btn cmw-x" title="Fechar a janela flutuante">${icone("x")}</button>
    </div>
    <div class="cmw-sub" data-tauri-drag-region></div>`;
  document.body.appendChild(el);
  el.querySelector(".cmw-toggle").addEventListener("click", (e) => { e.stopPropagation(); toggle(); });
  el.querySelector(".cmw-x").addEventListener("click", async (e) => {
    e.stopPropagation();
    try {
      const { getCurrentWebviewWindow } = await import("@tauri-apps/api/webviewWindow");
      await getCurrentWebviewWindow().close();
    } catch (_) {}
  });
  const pintar = () => {
    const over = emOvertime();
    const pausadoSeg = !s.running && s.base > 0 ? Math.max(0, (Date.now() - (s.pausedAt || Date.now())) / 1000) : 0;
    el.style.setProperty("--crono-cor", s.cor || "#2E8E6E");
    el.classList.toggle("rodando", s.running);
    el.classList.toggle("extra", over);
    el.classList.toggle("pausado", pausadoSeg > 0);
    el.querySelector(".cmw-time").textContent = (over ? "+" : "") + fmtMMSS(displaySeg());
    el.querySelector(".cmw-toggle").innerHTML = s.running ? icone("pause") : icone("play");
    const sub = el.querySelector(".cmw-sub");
    if (pausadoSeg > 0) {
      sub.innerHTML = `<span class="crono-pausa">${icone("pause")} Em pausa ${fmtMMSS(pausadoSeg)}</span>`;
    } else {
      const p = [];
      if (s.faseNome) p.push(s.faseNome);
      if (s.topicoLabel) p.push(s.topicoLabel);
      sub.textContent = over ? "Tempo extra" : p.join(" · ") || "Em foco";
    }
  };
  pintar();
  ouvintes.add(pintar); // atualiza em mudanças de estado/storage
  setInterval(pintar, 1000); // exibição por segundo (o checkpoint fica na janela principal)
}

export function montarCronometro(application) {
  app = application;
  carregar();
  ligarSincroniaStorage();
  montarWidget();
  if (!intervalId) intervalId = setInterval(tick, 1000);
  atualizarWidget();
  encaixarCronoNoTopo();
}

// Frente 66 (D-66c, revisto pelo usuário em 16/12/2026): o cronômetro se junta ao Mentor NO TOPO, logo depois
// dele e do botão de tema. O topo é redesenhado a cada tela, e o widget (#crono-fab, com o painel e a tela
// cheia) não pode morrer junto; por isso ele continua no <body> e se encaixa sobre a VAGA .tb-crono-vaga,
// que ocupa no fluxo do topo exatamente a largura da pílula. Reencaixa ao redesenhar o topo, ao mudar a
// janela de tamanho (recolher a barra lateral redesenha o topo) e quando a pílula alarga (tempo à vista). No modo foco o CSS ignora o encaixe.
let roEncaixe = null;
export function encaixarCronoNoTopo() {
  if (typeof document === "undefined" || !widget) return;
  const vaga = document.querySelector(".tb-crono-vaga");
  const pilula = widget.querySelector(".cf-btn");
  if (!vaga || !pilula) { widget.classList.remove("no-topo"); return; }
  if (typeof ResizeObserver !== "undefined") {
    if (!roEncaixe) {
      roEncaixe = new ResizeObserver(() => requestAnimationFrame(posicionarNoTopo));
      window.addEventListener("resize", () => requestAnimationFrame(posicionarNoTopo));
    }
    roEncaixe.disconnect();
    roEncaixe.observe(pilula);
  }
  posicionarNoTopo();
}
function posicionarNoTopo() {
  const vaga = document.querySelector(".tb-crono-vaga");
  const pilula = widget && widget.querySelector(".cf-btn");
  if (!vaga || !pilula) return;
  // Sem arredondar: 1 px de diferença já desalinhava o centro e o vão (medido no Portão 3).
  const larg = pilula.getBoundingClientRect().width;
  if (larg && vaga.style.width !== larg + "px") vaga.style.width = larg + "px";
  const r = vaga.getBoundingClientRect();
  if (!r.width && !r.height) { widget.classList.remove("no-topo"); return; } // topo oculto (ex.: onboarding)
  widget.style.setProperty("--cf-topo", r.top + "px");
  widget.style.setProperty("--cf-direita", document.documentElement.clientWidth - r.right + "px");
  widget.classList.add("no-topo");
}

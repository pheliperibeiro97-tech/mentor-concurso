// ORQUESTRADOR DE COTA DO GEMINI (frente 70, Onda 1, 20/12/2026).
//
// Por que existe: o plano grátis do AI Studio limita o RITMO (pedidos por minuto, por modelo e
// por projeto) e o DIA (pedidos por dia, por modelo e por projeto). O motor antigo tratava todo
// 429 como «cota acabada» e trocava de modelo na hora: com o Flash a 5 por minuto, uma geração de
// 10 questões já derrubava tudo para o Lite, embora a cota do dia estivesse quase intacta. E a
// pesquisa na web caía num modelo que a chave nova nem tem (404 em inglês, na tela do aluno).
//
// O que este módulo faz (puro, sem rede; o motor em ia-provider.js chama):
//   1. Lê o 429 do Google (`error.details`): POR MINUTO → espera o `retryDelay` e repete o mesmo
//      modelo (ou usa a outra chave, que é outro projeto, sem esperar); POR DIA → marca aquele
//      modelo naquela chave como esgotado até a virada do dia no Pacífico e pula; PESQUISA (sem
//      QuotaFailure, com a ferramenta de busca) → a pesquisa daquele modelo não tem cota.
//   2. Ritmo por modelo e por chave, compartilhado por todas as telas: janela deslizante de 60 s.
//      Ela liga depois que o Google avisa o limite (o 1º 429 por minuto daquela chave e modelo) e usa
//      o limite que ele informa (quotaValue). Antes disso, nada é freado: a chave paga tem limite por
//      minuto muito maior, e uma janela fixa do plano grátis a frearia à toa.
//   3. Prioridade: o que o aluno espera na tela passa à frente do trabalho de fundo.
//   4. Escada de modelos por tarefa (decisão do usuário em 20/12/2026, README §19.5).
//   5. Lembra, por aparelho, o que está esgotado (até a virada) e o que não existe para a chave
//      (404, por 7 dias). Guarda só uma impressão da chave, nunca a chave.

// ---- Escadas de modelos por tarefa ---------------------------------------------------------
// forte: gerar questões (múltipla escolha, Certo/Errado) e flashcards, revisar o gerado, corrigir discursiva,
//        analisar o progresso.
//        3 Flash acertou 5/5 em 21 s (Onda 0); 3.8 Flash 5/5 em 54 s; 3.6 Flash 5/5 em 90 s.
// leve:  todo o resto (comentário, chat, figuras, extração). 3.1 Flash Lite fez 10/10.
// web:   pesquisa na web. O Gemini 3 tem cota ZERO de pesquisa no plano grátis; só o 2.5 Flash
//        Lite pesquisa, e chaves novas já não têm acesso a ele (404). Sem ele, segue sem web.
export const MODELO_FORTE = "gemini-3-flash-preview";
export const MODELO_LEVE = "gemini-3.1-flash-lite";
export const MODELO_WEB = "gemini-2.5-flash-lite";
export const ESCADAS = {
  // 3.5 Lite antes do 3.8 (decisão do usuário em 20/12: o 3.8 levou 71 s no teste real); na tarefa
  // forte ele vai com raciocínio alto (sem ele, errou gabarito na Onda 0). Ver `raciocinioDe`.
  forte: [MODELO_FORTE, "gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-3.6-flash", MODELO_LEVE],
  leve: [MODELO_LEVE, "gemini-3.5-flash-lite", MODELO_FORTE, "gemini-3.8-flash"],
  web: [MODELO_WEB],
};

// Escada a usar: o modelo escolhido à mão pelo aluno vem primeiro (a escolha dele manda), e a
// escada da tarefa vem depois, como rede de segurança.
// Raciocínio pedido ao modelo. Os Flash da geração 3 já raciocinam por padrão; o 3.5 Lite não, e
// numa tarefa forte ele só serve com raciocínio alto (Onda 0: 4/5 sem, 5/5 com).
export function raciocinioDe(tarefa, modelo) {
  return tarefa === "forte" && /^gemini-3\.5-flash-lite/.test(modelo || "") ? { thinkingConfig: { thinkingLevel: "high" } } : {};
}

export function escadaDe(tarefa = "leve", escolhido = "") {
  const base = ESCADAS[tarefa] || ESCADAS.leve;
  const m = String(escolhido || "").trim();
  if (tarefa === "web" || !m) return [...base];
  return [m, ...base.filter((x) => x !== m)];
}

// ---- Limites do plano grátis (captura do AI Studio de 19/12/2026, README §11) -------------
export function familia(modelo) {
  const m = String(modelo || "").toLowerCase();
  if (m.startsWith("gemini-2.5-flash-lite")) return "2.5-lite";
  if (m.includes("flash-lite")) return "lite";
  if (m.includes("flash")) return "flash";
  return "outro";
}
const RPM_POR_FAMILIA = { lite: 15, "2.5-lite": 10, flash: 5, outro: 5 };
export const rpmDe = (modelo) => RPM_POR_FAMILIA[familia(modelo)] || 5;

// Tempo máximo de resposta por modelo. Os Flash raciocinam (958 a 3.398 tokens de raciocínio na
// Onda 0) e levaram de 21 a 90 s para 5 questões: 60 s fixos cortavam o 3.6 Flash no meio.
export function timeoutDe(modelo, minimo = 0) {
  const base = familia(modelo) === "flash" ? 150000 : 60000;
  return Math.max(base, minimo || 0);
}

// ---- Leitura do 429 -----------------------------------------------------------------------
// "59.261634134s" → 59262 ms.
export function atrasoEmMs(v) {
  const m = /^\s*([\d.]+)\s*s\s*$/.exec(String(v || ""));
  return m ? Math.ceil(parseFloat(m[1]) * 1000) : 0;
}
// { tipo: "minuto" | "dia" | "pesquisa" | "desconhecido", atrasoMs }. `comPesquisa`: o pedido levava
// a ferramenta de busca (o 429 da pesquisa vem só com Help, sem QuotaFailure nem RetryInfo). Sem
// QuotaFailure e sem busca não dá para saber o tipo: a outra chave ou o próximo modelo, sem marcar nada.
export function classificar429(detalhes, { comPesquisa = false, mensagem = "" } = {}) {
  const lista = Array.isArray(detalhes) ? detalhes : [];
  const tipoDe = (d) => String((d && d["@type"]) || "");
  const qf = lista.find((d) => /QuotaFailure/.test(tipoDe(d)));
  const ri = lista.find((d) => /RetryInfo/.test(tipoDe(d)));
  let atrasoMs = ri ? atrasoEmMs(ri.retryDelay) : 0;
  if (!atrasoMs) { const m = /retry in ([\d.]+)s/i.exec(mensagem || ""); if (m) atrasoMs = Math.ceil(parseFloat(m[1]) * 1000); }
  if (qf) {
    const ids = (qf.violations || []).map((v) => `${v.quotaId || ""} ${v.quotaMetric || ""}`).join(" ");
    const limite = Number(((qf.violations || []).find((v) => v.quotaValue) || {}).quotaValue) || 0;
    if (/PerDay/i.test(ids)) return { tipo: "dia", atrasoMs, limite };
    return { tipo: "minuto", atrasoMs: atrasoMs || 20000, limite };
  }
  if (comPesquisa) return { tipo: "pesquisa", atrasoMs: 0 };
  if (atrasoMs) return { tipo: "minuto", atrasoMs };
  return { tipo: "desconhecido", atrasoMs: 0 };
}

// ---- Virada do dia (as cotas diárias zeram à meia-noite do Pacífico) ------------------------
export function proximaViradaPacifico(agora = Date.now()) {
  try {
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    });
    const p = Object.fromEntries(fmt.formatToParts(new Date(agora)).map((x) => [x.type, x.value]));
    const parede = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
    const deslocamento = Math.round((parede - agora) / 60000) * 60000;
    return Date.UTC(+p.year, +p.month - 1, +p.day + 1, 0, 0, 0) - deslocamento;
  } catch (_) {
    return agora + 24 * 3600 * 1000; // sem Intl com fuso: um dia inteiro, por segurança
  }
}

// Impressão da chave (FNV-1a). Serve para separar o que vale para cada chave sem guardá-la.
export function impressao(chave) {
  let h = 0x811c9dc5;
  const s = String(chave || "").trim();
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return "k" + h.toString(36);
}

// ---- Estado: ritmo, esgotados, indisponíveis ------------------------------------------------
const CHAVE_ARMAZEM = "mentor-ia-cota";
const SETE_DIAS = 7 * 24 * 3600 * 1000;

// `ritmo`: "aprendido" (padrão) liga a janela de 60 s de uma (chave, modelo) depois do 1º 429 por minuto
// dela; "sempre" liga desde o início (testes do próprio ritmo); false desliga. A pausa pedida pelo
// Google (retryDelay) vale sempre.
export function criarCota({ armazem, agora = () => Date.now(), dormir, ritmo = "aprendido" } = {}) {
  const arm = () => (armazem !== undefined ? armazem : typeof localStorage !== "undefined" ? localStorage : null);
  const esperarMs = dormir || ((ms, signal) => new Promise((res, rej) => {
    const t = setTimeout(res, ms);
    if (signal) signal.addEventListener("abort", () => { clearTimeout(t); rej(Object.assign(new Error("Cancelado."), { code: "CANCELADO", cancelado: true })); }, { once: true });
  }));
  const ler = () => { try { const a = arm(); return JSON.parse((a && a.getItem(CHAVE_ARMAZEM)) || "{}") || {}; } catch (_) { return {}; } };
  const gravar = (o) => { try { const a = arm(); a && a.setItem(CHAVE_ARMAZEM, JSON.stringify(o)); } catch (_) {} };
  const id = (chave, modelo, extra = "") => `${impressao(chave)}|${modelo}${extra ? "|" + extra : ""}`;
  // Limpa o que já venceu, para o armazém não crescer.
  const vigente = () => {
    const o = ler(), t = agora();
    let mudou = false;
    for (const k of Object.keys(o)) if (!o[k] || !(o[k].ate > t)) { delete o[k]; mudou = true; }
    if (mudou) gravar(o);
    return o;
  };

  // Ritmo: envios por (chave, modelo) nos últimos 60 s, e pausas pedidas pelo Google (retryDelay).
  const envios = new Map(); // id → [instantes]
  const pausas = new Map(); // id → instante em que volta
  const limites = new Map(); // id → pedidos por minuto aprendidos do Google (ritmo "aprendido")
  let modo = ritmo;
  const limiteDe = (k, modelo) => (modo === "sempre" ? limites.get(k) || rpmDe(modelo) : modo === "aprendido" ? limites.get(k) || 0 : 0);
  const fila = []; // { id, prioridade, ordem, liberar }
  let ordem = 0;
  const ocupadoAte = (k, rpm) => {
    const t = agora();
    const lista = (envios.get(k) || []).filter((x) => x > t - 60000);
    envios.set(k, lista);
    const pausa = pausas.get(k) || 0;
    const porJanela = rpm > 0 && lista.length >= rpm ? lista[lista.length - rpm] + 60000 : 0;
    return Math.max(pausa, porJanela);
  };

  return {
    // Esgotado no dia (ou modelo inexistente para a chave, ou pesquisa sem cota)?
    bloqueio(chave, modelo, extra = "") {
      const r = vigente()[id(chave, modelo, extra)];
      return r ? { motivo: r.motivo, ate: r.ate } : null;
    },
    marcarEsgotado(chave, modelo) {
      const o = vigente();
      o[id(chave, modelo)] = { motivo: "dia", ate: proximaViradaPacifico(agora()) };
      gravar(o);
    },
    marcarIndisponivel(chave, modelo) {
      const o = vigente();
      o[id(chave, modelo)] = { motivo: "404", ate: agora() + SETE_DIAS };
      gravar(o);
    },
    marcarSemPesquisa(chave, modelo) {
      const o = vigente();
      o[id(chave, modelo, "web")] = { motivo: "pesquisa", ate: proximaViradaPacifico(agora()) };
      gravar(o);
    },
    // 429 por minuto: pausa pelo retryDelay e, daí em diante, a janela com o limite informado.
    pausar(chave, modelo, ms, limite = 0) {
      const k = id(chave, modelo);
      pausas.set(k, Math.max(pausas.get(k) || 0, agora() + ms));
      limites.set(k, limite > 0 ? limite : limites.get(k) || rpmDe(modelo));
    },
    // Em quantos ms esta (chave, modelo) aceita um pedido novo (0 = agora). Conta também quem já está
    // na fila: numa rajada, os pedidos escolhem a chave no mesmo instante, e sem isso todos veriam a
    // principal livre (o 6º esperaria o minuto em vez de ir para a reserva, que estava livre).
    esperaPrevista(chave, modelo) {
      const k = id(chave, modelo), rpm = limiteDe(k, modelo), t = agora();
      const pausa = Math.max(0, (pausas.get(k) || 0) - t);
      if (!rpm) return pausa;
      const lista = (envios.get(k) || []).filter((x) => x > t - 60000);
      const ocupados = lista.length + fila.filter((x) => x.k === k).length;
      if (ocupados < rpm) return pausa;
      const i = ocupados - rpm;
      return Math.max(pausa, i < lista.length ? lista[i] + 60000 - t : 60000);
    },
    // Espera a vez (ritmo + prioridade) e registra o envio. prioridade: "tela" passa à frente de
    // "fundo". onEspera(ms) avisa quando a espera passa de alguns segundos.
    async vez(chave, modelo, { prioridade = "tela", signal, onEspera } = {}) {
      const k = id(chave, modelo), rpm = limiteDe(k, modelo);
      const eu = { k, p: prioridade === "fundo" ? 1 : 0, o: ordem++ };
      fila.push(eu);
      let avisou = false;
      try {
        for (;;) {
          if (signal && signal.aborted) throw Object.assign(new Error("Cancelado."), { code: "CANCELADO", cancelado: true });
          // Na mesma (chave, modelo), quem tem prioridade maior (ou chegou antes) vai primeiro.
          const naFrente = fila.filter((x) => x.k === k && (x.p < eu.p || (x.p === eu.p && x.o < eu.o)));
          const livreEm = ocupadoAte(k, rpm) - agora();
          if (!naFrente.length && livreEm <= 0) break;
          const ms = Math.max(livreEm, 0) || 250;
          if (!avisou && livreEm > 3000 && onEspera) { avisou = true; try { onEspera(livreEm); } catch (_) {} }
          await esperarMs(Math.min(ms, 1000), signal);
        }
      } finally {
        const i = fila.indexOf(eu);
        if (i >= 0) fila.splice(i, 1);
      }
      const lista = envios.get(k) || [];
      lista.push(agora());
      envios.set(k, lista);
    },
    // Para a tela de Configurações: o que está esgotado ou indisponível agora.
    situacao() {
      return Object.entries(vigente()).map(([k, r]) => {
        const [chave, modelo, extra] = k.split("|");
        return { chave, modelo, web: extra === "web", motivo: r.motivo, ate: r.ate };
      });
    },
    // Chave declarada grátis: janela desde o 1º pedido (evita o 429). Paga ou não informada: aprendida.
    // Com o ritmo desligado (false), nada muda.
    ajustarRitmo(plano) {
      if (ritmo === false) return;
      modo = plano === "gratuito" ? "sempre" : ritmo === "sempre" ? "sempre" : "aprendido";
    },
    _zerar() { envios.clear(); pausas.clear(); limites.clear(); fila.length = 0; gravar({}); },
  };
}

export const cota = criarCota();

// AGENDADOR DE REVISÃO: FSRS com teto na data da prova (Onda 7, decisão do usuário em 29/11/2026).
//
// Antes era uma ESCADA FIXA (Errei 1 dia · Difícil 7 · Bom 15 · Fácil 30; ver sm2.js), escolhida
// pelo usuário em 04/07/2026. Simulado lado a lado em 29/11: na escada, o cartão sempre acertado
// volta a cada 15 dias para sempre; no FSRS (ts-fsrs, MIT) os intervalos crescem com os acertos
// (2 → 11 → 46 → 163 dias) e voltam no mesmo dia quando há erro. O usuário escolheu o FSRS, com
// TETO: nenhuma revisão é marcada para depois da data da prova.
//
// Compatibilidade: as telas leem `f.sm2.dueDate/lastReview/reps/intervaloDias`. Esse objeto
// continua sendo o agendamento VISÍVEL; o estado do FSRS vai em `f.fsrs`. A 1ª revisão de um
// cartão da escada guarda uma cópia (`f.sm2Escada`) e parte do intervalo que ele já tinha:
// a troca é reversível (config.agendador = "escada" volta ao comportamento antigo).

import { fsrs, generatorParameters, createEmptyCard, Rating, State } from "ts-fsrs";
import * as escada from "./sm2.js";

const DIA = 86400000;
const iso = (d) => new Date(d).toISOString();
const diaISO = (d) => new Date(d).toISOString().slice(0, 10);

// Nota da tela (0–5, como a escada) → nota do FSRS.
export function notaFSRS(q) {
  const n = Math.round(q);
  return n < 3 ? Rating.Again : n === 3 ? Rating.Hard : n === 4 ? Rating.Good : Rating.Easy;
}

function motor(diasAteProva) {
  const teto = Number.isFinite(diasAteProva) && diasAteProva >= 1 ? Math.floor(diasAteProva) : 730;
  // Sem os passos de aprendizado em MINUTOS (padrão do FSRS): o app agenda por DIA, e "Bom →
  // volta hoje" num cartão novo confundia. Assim: Errei → 1 dia; Difícil cresce devagar
  // (1 · 3 · 7 · 12); Bom cresce (2 · 11 · 46 · 163). O que você ESQUECEU volta em 1 dia (passo de
  // reaprendizado) e depois reconstrói (1 · 9 · 21), em vez de saltar 7 dias. Simulado em 29/11/2026.
  return fsrs(generatorParameters({ enable_fuzz: false, request_retention: 0.9, maximum_interval: Math.max(1, teto), learning_steps: [], relearning_steps: ["1d"] }));
}

// Cartão FSRS (objeto com datas) a partir do que está guardado.
function cartaoDe(f, agora) {
  if (f.fsrs && f.fsrs.due) {
    return { ...f.fsrs, due: new Date(f.fsrs.due), last_review: f.fsrs.last_review ? new Date(f.fsrs.last_review) : undefined };
  }
  const c = createEmptyCard(agora);
  const s = f.sm2 || {};
  // Vindo da escada: um cartão já revisado entra como "em revisão", com estabilidade igual ao
  // intervalo que ele tinha (é o que a estabilidade significa: o intervalo com 90% de lembrança).
  if ((s.reps || 0) > 0 && s.lastReview) {
    return { ...c, state: State.Review, stability: Math.max(1, s.intervaloDias || 1), difficulty: 5, reps: s.reps, last_review: new Date(s.lastReview + "T12:00:00Z"), due: new Date((s.dueDate || diaISO(agora)) + "T12:00:00Z") };
  }
  return c;
}
const guardar = (c) => ({ due: iso(c.due), stability: c.stability, difficulty: c.difficulty, scheduled_days: c.scheduled_days, reps: c.reps, lapses: c.lapses, learning_steps: c.learning_steps, state: c.state, last_review: c.last_review ? iso(c.last_review) : null });

// Revisa um cartão. `ctx`: { agendador: "fsrs" | "escada", diasAteProva, agora }.
// Devolve { sm2, fsrs, sm2Escada } para gravar no cartão.
export function revisarCartao(f, q, { agendador = "fsrs", diasAteProva = null, agora = new Date() } = {}) {
  if (agendador === "escada") return { sm2: escada.revisar(f.sm2 || escada.novoSM2(), q), fsrs: f.fsrs || null, sm2Escada: f.sm2Escada || null };
  const f2 = motor(diasAteProva);
  const r = f2.repeat(cartaoDe(f, agora), agora)[notaFSRS(q)];
  const c = r.card;
  const dias = Math.max(0, Math.round((c.due - agora) / DIA));
  const s0 = f.sm2 || escada.novoSM2();
  const ef = escada.revisar(s0, q).ef; // a estatística de facilidade continua sendo calculada
  return {
    sm2: { ...s0, ef, intervaloDias: dias, reps: c.reps, dueDate: diaISO(c.due), lastReview: diaISO(agora), motor: "fsrs" },
    fsrs: guardar(c),
    sm2Escada: f.sm2Escada || (f.fsrs ? null : { ...s0 }),
  };
}

// Quantos dias até voltar, para cada botão (a tela mostra "volta em X dias").
export function previaDias(f, q, ctx = {}) {
  const r = revisarCartao(f, q, ctx);
  return r.sm2.intervaloDias;
}

// Probabilidade de lembrar AGORA (0–1), pelo FSRS. Cartão nunca revisado: null.
export function retencao(f, agora = new Date(), diasAteProva = null) {
  if (!f.fsrs || !f.fsrs.last_review) return null;
  try { const r = motor(diasAteProva).retrievability(cartaoDe(f, agora), agora); return typeof r === "number" ? r : parseFloat(r); } catch (_) { return null; }
}

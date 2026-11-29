// Teste do agendador FSRS com teto na prova (src/agendador.js).
// Uso: node dev/teste-agendador.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const A = await import(pathToFileURL(resolve(aqui, "..", "src/agendador.js")).href);
const S = await import(pathToFileURL(resolve(aqui, "..", "src/sm2.js")).href);
const erros = [];
const ok = (c, m) => { if (!c) erros.push(m); };
const DIA = 86400000;

// 1. Acertos seguidos: intervalos crescem.
let f = { sm2: S.novoSM2() };
let agora = new Date("2026-12-01T12:00:00Z");
const ints = [];
for (let i = 0; i < 5; i++) {
  const r = A.revisarCartao(f, 4, { agora });
  f = { ...f, ...r };
  ints.push(r.sm2.intervaloDias);
  agora = new Date(Date.parse(r.fsrs.due));
}
ok(ints[4] > ints[2] && ints[2] > ints[1], "acertos seguidos: intervalos crescem: " + ints.join(" · "));
ok(f.sm2.motor === "fsrs" && f.fsrs && f.fsrs.reps === 5 && typeof f.sm2.ef === "number", "grava o estado do FSRS e mantém o formato do agendamento visível");

// 2. Errar volta no mesmo dia.
const errou = A.revisarCartao(f, 1, { agora });
ok(errou.sm2.intervaloDias === 1 && errou.fsrs.lapses === 1, "errar: volta amanhã e conta um lapso (" + errou.sm2.intervaloDias + ")");

// 3. Teto na prova: nada é marcado para depois dela.
let g = { sm2: S.novoSM2() };
let t = new Date("2026-12-01T12:00:00Z");
let maior = 0;
for (let i = 0; i < 6; i++) { const r = A.revisarCartao(g, 5, { agora: t, diasAteProva: 20 }); g = { ...g, ...r }; maior = Math.max(maior, r.sm2.intervaloDias); t = new Date(Date.parse(r.fsrs.due)); }
ok(maior <= 20, "com a prova em 20 dias, nenhum intervalo passa de 20 (maior: " + maior + ")");

// 4. Cartão vindo da escada: parte do intervalo que já tinha e guarda a cópia da escada.
const daEscada = { sm2: { ef: 2.5, intervaloDias: 15, reps: 3, dueDate: "2026-12-01", lastReview: "2026-11-16" } };
const conv = A.revisarCartao(daEscada, 4, { agora: new Date("2026-12-01T12:00:00Z") });
ok(conv.sm2Escada && conv.sm2Escada.intervaloDias === 15, "a 1ª revisão guarda a cópia da escada (reversível)");
ok(conv.sm2.intervaloDias > 15, "cartão maduro da escada, acertado: intervalo maior que os 15 de antes (" + conv.sm2.intervaloDias + ")");

// 5. Voltar à escada: comportamento antigo.
const esc = A.revisarCartao({ sm2: S.novoSM2() }, 4, { agendador: "escada" });
ok(esc.sm2.intervaloDias === 15 && !esc.sm2.motor, "agendador «escada»: Bom = 15 dias, como antes");

// 6. Prévia e retenção.
ok(A.previaDias({ sm2: S.novoSM2() }, 1, { agora: new Date() }) === 1, "prévia do «Errei» num cartão novo: amanhã");
ok(A.previaDias({ sm2: S.novoSM2() }, 4, { agora: new Date() }) >= 2, "prévia do «Bom» num cartão novo: não é hoje");
const ret = A.retencao(f, new Date(Date.parse(f.fsrs.last_review) + 2 * DIA));
ok(ret > 0.5 && ret <= 1, "retenção estimada logo após revisar é alta (" + (ret && ret.toFixed(2)) + ")");
ok(A.retencao({ sm2: S.novoSM2() }) === null, "cartão nunca revisado: sem retenção");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: agendador FSRS (intervalos crescentes, teto na prova, conversão reversível da escada, prévia e retenção)");

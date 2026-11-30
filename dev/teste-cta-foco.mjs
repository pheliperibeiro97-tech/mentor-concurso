// Teste do CTA do foco na tela Hoje (src/cta-foco.js) — redesign Ciclo 13, PR 1.
// Defeito coberto: «Começar agora» chamava setTarget com sessão rodando/pausada e zerava o tempo.
// O cronômetro falso reproduz a semântica do real (src/cronometro.js): setTarget e setModo
// ZERAM base/running; iniciar() não faz nada se já roda; elapsed = base + tempo rodando.
// Uso: node dev/teste-cta-foco.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

const aqui = dirname(fileURLToPath(import.meta.url));
const C = await import(pathToFileURL(resolve(aqui, "..", "src/cta-foco.js")).href);
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };

function cronoFalso({ running = false, base = 0, rodou = 0, modo = "regressivo", target = 1500 } = {}) {
  const s = { running, base, rodou, modo, target, tela: null, chamadas: [] };
  return {
    s,
    snapshot: () => ({ running: s.running, elapsed: s.base + (s.running ? s.rodou : 0), modo: s.modo, target: s.target }),
    setModo(m) { s.chamadas.push("setModo"); if (m === s.modo) return; s.running = false; s.base = 0; s.rodou = 0; s.modo = m; },
    setTarget(seg) { s.chamadas.push("setTarget"); s.running = false; s.base = 0; s.rodou = 0; s.target = seg; },
    iniciar() { s.chamadas.push("iniciar"); if (s.running) return; s.running = true; },
    setModoTela(m) { s.tela = m; },
  };
}

// estados
ok(C.estadoCtaFoco({ running: false, elapsed: 0 }) === "comecar", "parado e zerado → comecar");
ok(C.estadoCtaFoco({ running: false, elapsed: 330 }) === "continuar", "pausado com tempo → continuar");
ok(C.estadoCtaFoco({ running: true, elapsed: 5 }) === "ver", "rodando → ver");
ok(C.estadoCtaFoco(null) === "comecar", "sem snapshot → comecar");
for (const k of ["comecar", "continuar", "ver"]) ok(C.CTA_FOCO[k] && C.CTA_FOCO[k].rotulo && C.CTA_FOCO[k].icone, `rótulo e ícone de ${k}`);

// 1) parado e zerado, com bloco do plano: aplica o bloco e inicia (comportamento antigo)
{ const c = cronoFalso({ modo: "pomodoro", target: 1500 });
  const e = C.executarCtaFoco(c, { blocoMin: 50 });
  ok(e === "comecar", "parado → trata como comecar");
  ok(c.s.modo === "regressivo" && c.s.target === 3000, "aplica o bloco de 50 min como timer regressivo");
  ok(c.s.running && c.s.tela === "focus", "inicia e abre o cronômetro"); }

// 2) parado e zerado, sem bloco: mantém modo e alvo do usuário
{ const c = cronoFalso({ modo: "pomodoro", target: 1500 });
  C.executarCtaFoco(c, {});
  ok(c.s.modo === "pomodoro" && c.s.target === 1500 && c.s.running, "sem bloco: mantém o modo e inicia"); }

// 3) O DEFEITO: rodando há 5 s, com bloco no plano → NÃO zera
{ const c = cronoFalso({ running: true, rodou: 5, target: 3000 });
  const e = C.executarCtaFoco(c, { blocoMin: 50 });
  ok(e === "ver", "rodando → ver sessão");
  ok(c.snapshot().elapsed === 5, `rodando: tempo preservado (esperado 5, veio ${c.snapshot().elapsed})`);
  ok(!c.s.chamadas.includes("setTarget") && !c.s.chamadas.includes("setModo"), "rodando: não chama setTarget/setModo");
  ok(c.s.tela === "focus", "rodando: abre o cronômetro"); }

// 4) O DEFEITO: pausado com 5,5 s, com bloco no plano → retoma sem zerar
{ const c = cronoFalso({ running: false, base: 5.5, target: 3000 });
  const e = C.executarCtaFoco(c, { blocoMin: 50 });
  ok(e === "continuar", "pausado → continuar");
  ok(c.s.running && c.snapshot().elapsed >= 5.5, `pausado: retoma com o tempo preservado (veio ${c.snapshot().elapsed})`);
  ok(!c.s.chamadas.includes("setTarget") && !c.s.chamadas.includes("setModo"), "pausado: não chama setTarget/setModo"); }

// 5) pausado em modo diferente do bloco (ex.: pomodoro) → continua no modo atual, sem trocar
{ const c = cronoFalso({ running: false, base: 120, modo: "pomodoro" });
  C.executarCtaFoco(c, { blocoMin: 50 });
  ok(c.s.modo === "pomodoro" && c.snapshot().elapsed === 120, "pausado em pomodoro: não troca o modo nem zera"); }

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: CTA do foco (comecar/continuar/ver; sessão rodando ou pausada nunca é zerada)");

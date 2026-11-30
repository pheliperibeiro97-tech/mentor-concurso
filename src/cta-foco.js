// CTA do foco na tela Hoje: Começar / Continuar / Ver sessão (redesign Ciclo 13, PR 1).
//
// O defeito que motivou este módulo: o botão «Começar agora» sempre chamava
// crono.setTarget(bloco) quando a tarefa tinha bloco planejado, e setTarget ZERA o cronômetro
// (running, startedAt e base). Com uma sessão rodando ou pausada, um clique no CTA apagava o
// tempo de estudo acumulado sem aviso (reproduzido em 30/11/2026 com Playwright: 5 s → 0 s).
//
// Regra: o CTA só configura e inicia um bloco NOVO quando o cronômetro está parado e zerado.
// Com sessão em andamento, ele nunca mexe no tempo:
//   rodando              → «Ver sessão»: só abre o cronômetro
//   pausado com tempo    → «Continuar»: retoma de onde parou (sem setModo/setTarget)
//   parado e zerado      → «Começar agora»: comportamento antigo (bloco do plano, se houver)
//
// Módulo puro: recebe o cronômetro por parâmetro para poder ser testado sem DOM
// (dev/teste-cta-foco.mjs).

export function estadoCtaFoco(snap) {
  if (snap && snap.running) return "ver";
  if (snap && (snap.elapsed || 0) > 0) return "continuar";
  return "comecar";
}

export const CTA_FOCO = {
  comecar: { rotulo: "Começar agora", icone: "play", dica: "Inicia um bloco de estudo neste foco." },
  continuar: { rotulo: "Continuar", icone: "play", dica: "Retoma a sessão pausada de onde parou, sem zerar o tempo." },
  ver: { rotulo: "Ver sessão", icone: "timer", dica: "A sessão está rodando: abre o cronômetro sem reiniciar nada." },
};

// Executa a ação do CTA. `crono` precisa de snapshot, setModo, setTarget, iniciar e setModoTela.
// Devolve o estado em que o clique foi tratado (útil para teste e telemetria local).
export function executarCtaFoco(crono, { blocoMin } = {}) {
  const estado = estadoCtaFoco(crono.snapshot());
  if (estado === "comecar") {
    // Bloco planejado tem duração definida → estuda como Timer (regressivo) desse tamanho.
    // Sem bloco (foco do Mentor), mantém o modo e o tempo que o usuário já usa.
    if (blocoMin) {
      crono.setModo("regressivo");
      crono.setTarget(blocoMin * 60);
    }
    crono.iniciar();
  } else if (estado === "continuar") {
    crono.iniciar();
  }
  crono.setModoTela("focus");
  return estado;
}

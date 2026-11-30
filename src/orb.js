// Marca do Mentor IA ("orb") — redesign C13: ponto de foco ESTÁTICO, desenhado só por CSS
// (.orb em styles.css). Antes era um canvas de plasma animado por instância.
// Os ESTADOS continuam informando:
//   .is-thinking = gerando (o chat e as telas aplicam a classe) → pulso de opacidade
//   .orb--off    = IA desconectada → cinza + dica (a promessa não se cumpre, o orb não finge vida)
// Chame montarOrbs() após cada render: ele aplica/remove o estado offline em todos os orbs.
let _offline = false;
export function setOrbsOffline(v) {
  _offline = !!v;
}

export function montarOrbs(root = document) {
  const alvo = root && root.querySelectorAll ? root : document;
  // Estado offline: aplica/remove em TODOS os orbs (inclusive os já montados — o chat não re-renderiza).
  alvo.querySelectorAll(".orb").forEach((el) => {
    el.classList.toggle("orb--off", _offline);
    if (_offline && !el.getAttribute("data-tip")) el.setAttribute("data-tip", "O Mentor está desligado — conecte uma IA em Configurações.");
  });
  // Redesign C13: o orb é estático (CSS). Sem canvas nem laço de animação por instância.
}

// CONTEÚDO ADIADO de <details> fechados (Onda 4, 29/11/2026).
//
// Materiais montava 3.969 botões e 49.600 nós com 495 materiais; o Edital, 2.388 botões. Quase
// tudo estava dentro de <details> FECHADOS: menus "⋯", "Gerar com IA", listas de tópicos e grupos
// por disciplina. E a tela inteira é redesenhada a cada clique.
//
// Agora a tela guarda o conteúdo de um <details> fechado aqui (`data-adiado="<chave>"`) e ele
// só entra no DOM quando o usuário abre. As ações continuam funcionando sem mudança, porque os
// botões usam `data-action` com delegação no container da tela.
//
// Um só mapa para o app: só uma tela está à vista, e cada render da lista começa limpando.

const guardado = new Map(); // chave -> HTML (ou função que o devolve)
let seq = 0;

export function adiar(conteudo) {
  const k = "a" + ++seq;
  guardado.set(k, conteudo);
  return k;
}

export function limparAdiados() {
  guardado.clear();
}

export function abrirAdiado(det) {
  const k = det && det.getAttribute("data-adiado");
  if (!k) return;
  det.removeAttribute("data-adiado");
  const c = guardado.get(k);
  guardado.delete(k);
  if (c != null) det.insertAdjacentHTML("beforeend", typeof c === "function" ? c() : c);
}

// Um ouvinte por elemento (fase de captura: `toggle` não borbulha). A marca impede somar
// ouvintes se o mesmo elemento sobreviver a vários renders. `aoAlternar` recebe cada
// <details> aberto ou fechado, para a tela lembrar o estado.
// O callback fica no próprio elemento e é trocado a cada chamada: se ele sobreviver de uma tela
// para outra, vale o da tela atual.
export function ligarAdiados(raiz, aoAlternar) {
  if (!raiz) return;
  raiz.__aoAlternarAdiado = aoAlternar || null;
  if (raiz.__adiadoLigado) return;
  raiz.__adiadoLigado = true;
  raiz.addEventListener("toggle", (e) => {
    const det = e.target;
    if (!det || det.tagName !== "DETAILS") return;
    if (det.open) abrirAdiado(det);
    if (raiz.__aoAlternarAdiado) raiz.__aoAlternarAdiado(det);
  }, true);
}

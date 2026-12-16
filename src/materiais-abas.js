// Frente 66 (D-66b): «Aulas gravadas» deixou a barra lateral e virou uma aba de Materiais, no mesmo
// padrão de Questões ↔ C/E (screens/pratica.js): um seletor no cabeçalho que NAVEGA entre as rotas
// `documentos` e `gravacoes`. A rota `gravacoes` continua existindo (semNav em main.js), então links
// diretos, o «ouvir neste ponto» do chat (evento mentor:ouvir-aula) e o comando «abrir» seguem valendo.
import { esc } from "./util.js";

const ABAS = [
  { rota: "documentos", rotulo: "Materiais" },
  { rota: "gravacoes", rotulo: "Aulas gravadas" },
];

export function abasMateriaisHTML(atual) {
  return `<div class="seg materiais-abas" role="tablist" aria-label="Materiais e aulas gravadas">${ABAS.map(
    (a) => `<button type="button" role="tab" class="${a.rota === atual ? "on" : ""}" aria-selected="${a.rota === atual}" data-materiais-aba="${a.rota}">${esc(a.rotulo)}</button>`
  ).join("")}</div>`;
}

export function ligarAbasMateriais(root, app, atual) {
  root.querySelectorAll("[data-materiais-aba]").forEach((b) =>
    b.addEventListener("click", () => {
      const rota = b.getAttribute("data-materiais-aba");
      if (rota !== atual) app.navigate(rota);
    })
  );
}

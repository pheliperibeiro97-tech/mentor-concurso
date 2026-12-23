// Qual material está aberto no leitor (F74 E3). Módulo à parte para a nota rápida (Alt+N) saber
// disso sem carregar o leitor inteiro no pacote principal.
let atual = null;
export function marcarLeitorAberto(info) { atual = typeof info === "function" ? info : null; }
export function leitorAberto() { try { return atual ? atual() : null; } catch (_) { return null; } }

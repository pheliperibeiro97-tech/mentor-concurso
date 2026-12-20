// D7 (estabilidade de 20/12/2026): letras da justificativa na ordem embaralhada do simulado.
import { letrasNaOrdem } from "../src/letras-ordem.js";
let falhas = 0; const ok = (n, c, x = "") => { if (!c) falhas++; console.log(`${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`); };
const ordem = [2, 0, 3, 1]; // exibe C, A, D, B → a B original aparece na posição D
ok("sem embaralho, nada muda", letrasNaOrdem("A alternativa B está correta.", [0, 1, 2, 3]) === "A alternativa B está correta.");
ok("sem ordem, nada muda", letrasNaOrdem("A alternativa B está correta.", null) === "A alternativa B está correta.");
ok("«alternativa B» vira D", letrasNaOrdem("A alternativa B está correta.", ordem) === "A alternativa D está correta.");
ok("«Letra (A)» vira B", letrasNaOrdem("Letra (A): errada.", ordem) === "Letra (B): errada.");
ok("plural com «e» troca as duas e mantém o «e»", letrasNaOrdem("As alternativas A e C erram.", ordem) === "As alternativas B e A erram.", letrasNaOrdem("As alternativas A e C erram.", ordem));
ok("lista com vírgula", letrasNaOrdem("alternativas A, C ou D", ordem) === "alternativas B, A ou C", letrasNaOrdem("alternativas A, C ou D", ordem));
ok("«B)» no começo de frase", letrasNaOrdem("Correta. B) trata da redução.", ordem) === "Correta. D) trata da redução.");
ok("não toca palavras («a», «e», «Errada»)", letrasNaOrdem("A redução é obrigatória e a alternativa Errada não existe.", ordem) === "A redução é obrigatória e a alternativa Errada não existe.");
ok("não toca artigo de lei", letrasNaOrdem("Art. 413 do CC, inciso II.", ordem) === "Art. 413 do CC, inciso II.");
console.log(falhas ? `${falhas} FALHA(S)` : "Tudo certo."); process.exit(falhas ? 1 : 0);

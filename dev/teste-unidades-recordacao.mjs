// Teste das unidades de recordação geradas do texto literal (src/unidades-recordacao.js).
// Uso: node dev/teste-unidades-recordacao.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const U = await import(pathToFileURL(resolve(aqui, "..", "src/unidades-recordacao.js")).href);
const erros = [];
const ok = (c, m) => { if (!c) erros.push(m); };
const art = {
  referencia: "Art. 1.003, § 5º, CPC",
  texto: "Excetuados os embargos de declaração, o prazo para interpor os recursos e para responder-lhes é de 15 (quinze) dias. O recurso não será conhecido se interposto fora do prazo, salvo se comprovado justo impedimento.",
};
const us = U.gerarUnidades(art);
const tipos = new Set(us.map((u) => u.tipo));
ok(tipos.has("cloze") && tipos.has("ocultacao") && tipos.has("pergunta") && tipos.has("afirmacao"), "gera os 4 tipos: " + [...tipos].join(","));
const cloze = us.find((u) => u.tipo === "cloze" && /15 \(quinze\) dias/.test(u.verso));
ok(cloze && /\[ … \]/.test(cloze.frente) && !/15 \(quinze\) dias/.test(cloze.frente), "cloze esconde o prazo literal e o verso o devolve");
const prazo = us.find((u) => u.tipo === "pergunta" && /prazo/.test(u.frente));
ok(prazo && prazo.verso.startsWith("15 (quinze) dias"), "pergunta direta: o prazo sai do texto: " + (prazo && prazo.verso.slice(0, 30)));
const exc = us.find((u) => u.tipo === "pergunta" && /exceção/.test(u.frente));
ok(exc && /justo impedimento/.test(exc.verso), "pergunta direta: a exceção sai do texto");
const alt = us.filter((u) => u.tipo === "afirmacao" && u.gabaritoCerto === false);
ok(alt.length >= 1 && alt.every((u) => /pode ter uma palavra trocada/.test(u.frente) && /Texto literal/.test(u.verso)), "afirmação avisa que pode ter palavra trocada e o verso traz o literal");
const rot = (u) => u.frente.split(":")[0];
ok(new Set(us.filter((u) => u.tipo === "afirmacao").map(rot)).size === 1, "o rótulo da literal e das alteradas é o MESMO (não entrega a resposta)");
ok(us.some((u) => u.tipo === "afirmacao" && u.gabaritoCerto === true), "há também uma afirmação literal (certa)");
// Nenhuma unidade apresenta texto alterado como literal.
for (const u of us.filter((x) => x.origem === "literal" && x.tipo !== "afirmacao")) {
  const cit = (u.verso.match(/Texto literal: «(.*)»/s) || [])[1] || (u.verso.match(/^«(.*)»$/s) || [])[1];
  if (cit) ok(art.texto.replace(/\s+/g, " ").includes(cit.replace(/…$/, "").trim()), "o «texto literal» é literal mesmo: " + cit.slice(0, 50));
}
ok(U.gerarUnidades({ referencia: "x", texto: "curto" }).length === 0, "texto curto demais não gera nada");
ok(U.alvosDecisivos("O prazo é de dois anos e não se prorroga.").map((a) => a.texto).join("|") === "dois anos|não", "acha prazo por extenso e a negação");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: unidades de recordação do texto literal (cloze, ocultação, pergunta direta, palavra que muda o sentido)");

// F74 (uso real com IA real, 23/12/2026): «Completar o mapa». A IA escreve o caminho do pai começando pelo título
// da raiz, com outra caixa ou sem acento; o acréscimo tem de cair no ramo certo, e o que já existe não se repete.
import { acrescimosNoMapa } from "../src/mm-tree.js";
const erros = []; const ok = (c, m) => { if (!c) erros.push(m); };
const arv = { titulo: "Atos administrativos", ramos: [
  { titulo: "Atributos", ramos: [{ titulo: "Imperatividade", ramos: [] }] },
  { titulo: "Extinção", ramos: [{ titulo: "Anulação", ramos: [] }, { titulo: "Revogação", ramos: [] }] },
  { titulo: "Elementos", ramos: [{ titulo: "Competência", ramos: [] }] },
] };
const copia = JSON.stringify(arv);
const r = acrescimosNoMapa(arv, [
  { pai: "Atos administrativos > Elementos", titulo: "Motivo", ramos: [{ titulo: "Teoria dos motivos determinantes" }] },
  { pai: "atos administrativos › extincao › revogacao", titulo: "Limites", ramos: [] },
  { pai: "Elementos", titulo: "motivo", ramos: [] },
  { pai: "Atributos", titulo: "Imperatividade", ramos: [] },
  { pai: "", titulo: "Convalidação", ramos: [] },
  { pai: "Convalidação", titulo: "Vícios sanáveis", ramos: [] },
  { pai: "Ramo que não existe > Outro", titulo: "Solto", ramos: [] },
  { pai: "Elementos > Inexistente", titulo: "Forma", ramos: [] },
  { titulo: "", ramos: [] },
]);
const por = Object.fromEntries(r.map((a) => [a.titulo, a.pai]));
ok(por["Motivo"] === "Elementos", "caminho que começa pela raiz cai no ramo certo");
ok(por["Limites"] === "Extinção > Revogação", "caixa e acento diferentes casam, e o caminho volta com os títulos do mapa");
ok(r.filter((a) => /^motivo$/i.test(a.titulo)).length === 1, "o mesmo título duas vezes no mesmo pai entra uma vez só");
ok(!("Imperatividade" in por), "ramo que já existe no pai não se repete");
ok(por["Convalidação"] === "" && por["Vícios sanáveis"] === "Convalidação", "acréscimo pode ser pai de outro acréscimo");
ok(por["Solto"] === "", "caminho que não existe cai na raiz");
ok(por["Forma"] === "Elementos", "caminho parcial cai no ramo mais fundo que existe");
ok(r.every((a) => a.titulo), "acréscimo sem título é descartado");
ok(r.find((a) => a.titulo === "Motivo").ramos[0].ramos.length === 0, "os filhos vêm limpos");
ok(JSON.stringify(arv) === copia, "a árvore recebida não muda");
if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: acréscimos do Completar o mapa (raiz no caminho, caixa e acento, repetidos, acréscimo como pai)");

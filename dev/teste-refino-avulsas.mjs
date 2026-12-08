// Conferência da resposta do «Refinar com IA» das avulsas (src/refino-avulsas.js).
// Uso: node dev/teste-refino-avulsas.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const { validarRefinoAvulsas, MAX_AJUSTES } = await import(pathToFileURL(resolve(aqui, "..", "src/refino-avulsas.js")).href);
const erros = [];
const ok = (c, m) => { if (!c) erros.push(m); };

const itens = [
  { titulo: "Refazer e revisar 4 erros do caderno", categoria: "Revisão", topicoId: null },
  { titulo: "Estudar Recursos (relevância 80%)", categoria: "Materiais", topicoId: "T1" },
  { titulo: "Refazer 2 erros de Prazos", categoria: "Prática", topicoId: "T2" },
];
const candidatos = [
  { id: "T3", nome: "Sentença", fixo: null },
  { id: "T4", nome: "Custas", fixo: { titulo: "Refazer 3 erros de Custas", categoria: "Prática" } },
  { id: "T1", nome: "Recursos", fixo: null },
];

// 1. Ajustes válidos: tirar pelo número; acrescentar candidato livre com o texto da IA.
let r = validarRefinoAvulsas({ comentario: "  Boa lista,\n comece pelos erros. ", ajustes: [
  { acao: "tirar", item: 2, motivo: "Já estudado na semana." },
  { acao: "acrescentar", topicoId: "T3", titulo: "Ler o capítulo de sentença", categoria: "Materiais", motivo: "Alta relevância." },
] }, { itens, candidatos });
ok(r.comentario === "Boa lista, comece pelos erros.", "comentário limpo: " + r.comentario);
ok(r.tirar.length === 1 && r.tirar[0].i === 1 && r.tirar[0].motivo === "Já estudado na semana.", "tirar o item 2 = índice 1");
ok(r.acrescentar.length === 1 && r.acrescentar[0].titulo === "Ler o capítulo de sentença" && r.acrescentar[0].categoria === "Materiais" && r.acrescentar[0].topicoId === "T3", "acrescentar candidato livre");
ok(r.descartados === 0, "nada descartado");

// 2. Candidato com tarefa FIXA (reta final, relevância < 50): título e categoria do app, não da IA.
r = validarRefinoAvulsas({ ajustes: [{ acao: "acrescentar", topicoId: "T4", titulo: "Estudar custas do zero", categoria: "Materiais" }] }, { itens, candidatos });
ok(r.acrescentar.length === 1 && r.acrescentar[0].titulo === "Refazer 3 erros de Custas" && r.acrescentar[0].categoria === "Prática", "fixo ignora o texto da IA: " + JSON.stringify(r.acrescentar));

// 3. Fora da regra: tópico inventado, tópico que já está na lista, número inexistente, ação
//    desconhecida, título vazio, tirar duas vezes o mesmo item.
r = validarRefinoAvulsas({ ajustes: [
  { acao: "acrescentar", topicoId: "INVENTADO", titulo: "Estudar algo", categoria: "Materiais" },
  { acao: "acrescentar", topicoId: "T1", titulo: "Mais recursos", categoria: "Prática" },
  { acao: "tirar", item: 9 },
  { acao: "tirar", item: 0 },
  { acao: "tirar", item: "1" },
  { acao: "tirar", item: 1 },
  { acao: "mover", item: 1 },
  { acao: "acrescentar", topicoId: "T3", titulo: " ", categoria: "Materiais" },
] }, { itens, candidatos });
ok(r.acrescentar.length === 0, "nenhum acréscimo fora da regra: " + JSON.stringify(r.acrescentar));
ok(r.tirar.length === 1 && r.tirar[0].i === 0, "só um «tirar» do item 1 (o repetido cai): " + JSON.stringify(r.tirar));
ok(r.descartados === 7, "7 descartados: " + r.descartados);

// 4. O mesmo candidato duas vezes: só o primeiro entra.
r = validarRefinoAvulsas({ ajustes: [
  { acao: "acrescentar", topicoId: "T3", titulo: "Ler sentença", categoria: "Materiais" },
  { acao: "acrescentar", topicoId: "T3", titulo: "Questões de sentença", categoria: "Prática" },
] }, { itens, candidatos });
ok(r.acrescentar.length === 1 && r.descartados === 1, "candidato repetido descartado");

// 5. Categoria fora da lista vira «Não definida»; título longo é cortado.
r = validarRefinoAvulsas({ ajustes: [{ acao: "acrescentar", topicoId: "T3", titulo: "x".repeat(300), categoria: "Inventada" }] }, { itens, candidatos });
ok(r.acrescentar[0].categoria === "Não definida" && r.acrescentar[0].titulo.length === 140, "categoria e tamanho");

// 6. No máximo MAX_AJUSTES; o excesso é descartado.
r = validarRefinoAvulsas({ ajustes: [1, 2, 3, 1, 2, 3, 1].map((n, k) => ({ acao: "tirar", item: k < 3 ? n : 99, motivo: "" })).concat([
  { acao: "acrescentar", topicoId: "T3", titulo: "Ler sentença" }, { acao: "acrescentar", topicoId: "T4" }, { acao: "acrescentar", topicoId: "T4" },
]) }, { itens, candidatos });
ok(r.tirar.length + r.acrescentar.length <= MAX_AJUSTES, "teto de ajustes");

// 7. Resposta quebrada ou vazia não derruba nada.
for (const lixo of [null, undefined, "texto", 42, { ajustes: "não é lista" }, {}]) {
  const x = validarRefinoAvulsas(lixo, { itens, candidatos });
  ok(x.tirar.length === 0 && x.acrescentar.length === 0 && x.comentario === "", "resposta inválida: " + JSON.stringify(lixo));
}

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("teste-refino-avulsas: ok");

// O que uma restauração de backup substitui (v0.24e/f). Uso: node dev/teste-restauracao.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const { analisarRestauracao, itensQueARestauracaoApaga } = await import(pathToFileURL(resolve(aqui, "..", "src/restauracao.js")).href);
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };
const clone = (x) => JSON.parse(JSON.stringify(x));

// Estado como o app serializa: indicações globais no topo; o topo ESPELHA o concurso ativo.
const perfilA = { id: "p1", nome: "TJSP", flashcards: [{ id: "f1", frente: "Prazo?" }, { id: "f2", frente: "Novo cartão" }], topicos: [{ id: "t1", nome: "Prescrição" }], ciclo: { dia: 3 }, ordemNav: ["hoje", "plano"] };
const atual = {
  meta: { onboarded: true }, config: { tema: "escuro", syncNuvem: { conectado: true } },
  indicacoes: [{ id: "i1", referencia: "art. 186, CC", tipo: "citacao", citada: { origens: [{ id: "m1|p. 1" }, { id: "m2|p. 3" }] } }, { id: "i2", referencia: "art. 927, CC", tipo: "citacao", citada: { origens: [] } }, { id: "i3", referencia: "Súmula 7 do STJ", tipo: "juris" }],
  perfilAtivo: "p1",
  perfis: [perfilA, { id: "p2", nome: "TRF3", flashcards: [{ id: "f9", frente: "Só no TRF3" }] }],
  ...clone(perfilA), // espelho do concurso ativo (acessores serializados)
  _sync: { x: 1 }, modificadoEm: "2026-12-02",
};
delete atual.id; delete atual.nome;
const antigo = clone(atual);
antigo.indicacoes = [{ id: "i1", referencia: "art. 186, CC", tipo: "citacao", citada: { origens: [{ id: "m1|p. 1" }] } }, { id: "i3", referencia: "Súmula 7 do STJ", tipo: "juris" }];
antigo.perfis = [{ ...clone(perfilA), flashcards: [{ id: "f1", frente: "Prazo?" }], ordemNav: ["hoje"] }]; // sem o concurso TRF3
antigo.flashcards = [{ id: "f1", frente: "Prazo?" }]; antigo.ordemNav = ["hoje"];
antigo.config = { tema: "claro" }; antigo._sync = { y: 2 }; antigo.modificadoEm = "2026-01-01";

const an = analisarRestauracao(atual, antigo);
const rem = Object.fromEntries(an.removidos.map((x) => [x.colecao, x]));
const rev = Object.fromEntries(an.revertidos.map((x) => [x.colecao, x]));
ok(rem.indicacoes && rem.indicacoes.quantidade === 1 && /927/.test(rem.indicacoes.exemplos[0]), "citada que some: art. 927");
ok(rev.indicacoes && rev.indicacoes.quantidade === 1 && /186/.test(rev.indicacoes.exemplos[0]), "citada que VOLTA a uma versão com menos origens conta como revertida (dado aninhado)");
ok(rem.flashcards && rem.flashcards.quantidade === 2, `flashcards removidos: o novo do TJSP e o do TRF3 (veio ${rem.flashcards && rem.flashcards.quantidade}); o espelho do topo não conta em dobro`);
ok(rem.perfis && rem.perfis.quantidade === 1 && /TRF3/.test(rem.perfis.exemplos[0]), "concurso inteiro que falta no backup aparece");
ok(an.semId.length === 1 && /concurso «TJSP» › ordemNav/.test(an.semId[0].caminho) && an.semId[0].quantidade === 1, `lista sem id que perde entrada, uma vez só (veio ${JSON.stringify(an.semId)})`);
ok(an.campos.some((c) => /configurações/.test(c)), "configurações que mudam aparecem");
ok(!an.campos.some((c) => /_sync|modificadoEm/.test(c)), "carimbos internos (_sync, modificadoEm) ficam de fora");
ok(an.perda === true, "há perda");

const igual = analisarRestauracao(atual, clone(atual));
ok(!igual.perda && !igual.campos.length, "restauração idêntica: nada a avisar");
const soConfig = clone(atual); soConfig.config = { tema: "claro" };
const an2 = analisarRestauracao(atual, soConfig);
ok(!an2.perda && an2.campos.length === 1, "só configuração diferente: não é perda (não dispara o aviso), mas é listada");
const maior = clone(atual); maior.indicacoes.push({ id: "i9", referencia: "art. 1º, CF" });
ok(!analisarRestauracao(atual, maior).perda, "backup com MAIS itens: sem perda");
ok(itensQueARestauracaoApaga(atual, antigo).length === an.removidos.length, "função antiga continua dando os removidos");

{ // materiais cujo TEXTO a substituição destruiria (v0.24h)
  const { docsEmRisco } = await import(pathToFileURL(resolve(aqui, "..", "src/restauracao.js")).href);
  const pg = (t) => [{ n: 1, texto: t }];
  const atual = { documentos: [{ id: "x", paginas: pg("editado depois"), figuras: [{ d: 1 }] }, { id: "y", paginas: pg("igual") }, { id: "z", paginas: pg("sem páginas no alvo") }, { id: "w", paginas: pg("some") }, { id: "v" }], perfis: [{ id: "p", documentos: [{ id: "q", paginas: pg("no concurso") }] }] };
  const alvo = { documentos: [{ id: "x", paginas: pg("versão da cópia"), figuras: [] }, { id: "y", paginas: pg("igual") }, { id: "z", paginas: null }, { id: "v", paginas: pg("x") }], perfis: [{ id: "p", documentos: [] }] };
  const r = docsEmRisco(atual, alvo).sort();
  ok(JSON.stringify(r) === JSON.stringify(["q", "w", "x"]), `em risco: revertido com texto diferente (x), removido (w) e removido dentro de um concurso (q); não: igual (y), alvo sem páginas (z), sem texto aqui (v) — veio ${r}`);
}
if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("restauração: todos os casos ok.");

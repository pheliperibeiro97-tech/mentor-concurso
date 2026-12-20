// Teste do recorte da conversa enviado à IA (src/chat-contexto.js), etapa 1 do Mentor.
// Dados sintéticos. Uso: node dev/teste-chat-contexto.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

const aqui = dirname(fileURLToPath(import.meta.url));
const C = await import(pathToFileURL(resolve(aqui, "..", "src/chat-contexto.js")).href);
const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };
const u = (t) => ({ who: "user", texto: t });
const b = (t, extra = {}) => ({ who: "bot", texto: t, ...extra });
const textos = (r) => r.turnos.map((t) => t.parts[0].text);

// Linhas internas: novas (tipo) e antigas (pelo começo do texto).
ok(C.ehInterna(b("qualquer", { tipo: "acao" })), "tipo acao é interna");
ok(C.ehInterna(b("Propus: Criar 5 flashcards.")) && C.ehInterna(b("✓ Criei 5.")) && C.ehInterna(b("Cancelado: não fiz nada.")), "linhas antigas reconhecidas pelo texto");
ok(!C.ehInterna(u("Propus: isso é meu")), "fala do aluno nunca é interna");
ok(!C.ehInterna(b("Resposta normal.")), "resposta normal não é interna");

// As ações viram nota da fala do Mentor e não ocupam lugar.
let h = [u("Minha banca é a FCC."), b("Anotado."), b("Propus: A", { tipo: "acao" }), b("✓ Feito A", { tipo: "acao" }), b("Propus: B", { tipo: "acao" }), b("Cancelado: não fiz nada.", { tipo: "acao" })];
let r = C.montarConversa(h);
ok(r.turnos.length === 2, `2 falas (aluno + Mentor com notas), veio ${r.turnos.length}`);
ok(textos(r)[0] === "Minha banca é a FCC.", "a fala do aluno vai inteira");
ok(/Anotado\.\n\[no app: /.test(textos(r)[1]), "notas anexadas à fala do Mentor");
ok((textos(r)[1].match(/\[no app:/g) || []).length === 3, "no máximo 3 notas por fala (as mais recentes)");

// Proposta logo depois do pedido: fala do Mentor só de notas, com a ação e os parâmetros.
h = [u("Crie 5 flashcards de Prescrição"), b("Propus: Criar 5 flashcards de Prescrição.", { tipo: "acao", cmd: { acao: "criar_flashcards", params: { n: 5, alvo: "Prescrição" } } })];
r = C.montarConversa(h);
ok(r.turnos.length === 2 && r.turnos[1].role === "model", "proposta vira fala do Mentor");
ok(/criar_flashcards/.test(textos(r)[1]) && /"n":5/.test(textos(r)[1]), "a nota leva a ação e os parâmetros");

// Teto (Onda 3c): 20 falas, 30.000 caracteres, cada uma até 6.000; começa pelo aluno.
const L = C.LIMITES;
h = [];
for (let i = 0; i < 40; i++) { h.push(u(`pergunta ${i}`)); h.push(b(`resposta ${i} ` + "x".repeat(i === 39 ? 9000 : 10))); }
r = C.montarConversa(h);
ok(L.mensagens === 20 && L.charsMsg === 6000 && L.charsConversa === 30000, "limites da Onda 3c");
ok(r.turnos.length <= L.mensagens, `no máximo ${L.mensagens} falas, veio ${r.turnos.length}`);
ok(textos(r).every((t) => t.length <= L.charsMsg), `cada fala até ${L.charsMsg} caracteres`);
ok(textos(r).join("").length <= L.charsConversa, `o conjunto até ${L.charsConversa} caracteres`);
ok(textos(r).some((t) => t.length > 1200), "a resposta longa do Mentor vai bem mais inteira (antes, 1.200)");
ok(r.turnos[0].role === "user", "começa pelo aluno");
ok(r.resumo.length > 0 && r.resumo.length <= L.charsResumo, `resumo até ${L.charsResumo} caracteres, veio ${r.resumo.length}`);
ok(/pergunta (2[0-9]|1[0-9])/.test(r.resumo) && !/resposta/.test(r.resumo), "o resumo traz só pedidos do aluno, os mais recentes");
ok(r.nAnteriores > 0 && r.nFalas === r.turnos.length, "contagens coerentes");

// Duas falas seguidas do mesmo lado viram uma (formato do Gemini).
r = C.montarConversa([u("a"), b("b1"), b("b2"), u("c")]);
ok(r.turnos.length === 3 && textos(r)[1] === "b1\nb2", "falas do mesmo lado juntas");
r = C.montarConversa([b("Olá, sou o Mentor."), u("oi")]);
ok(r.turnos.length === 1 && r.turnos[0].role === "user", "fala do Mentor solta no começo sai");
ok(C.montarConversa([]).turnos.length === 0 && C.montarConversa([]).resumo === "", "conversa vazia");

// Roteador: só as últimas falas (Onda 3c: 6), curtas, com a proposta anterior.
h = [u("zero"), b("meio"), u("um"), b("dois"), u("três"), b("quatro"), u("Crie 5 flashcards do resumo X"), b("Propus: Criar 5 flashcards do resumo X.", { tipo: "acao", cmd: { acao: "criar_flashcards", params: { n: 5 } } })];
let rot = C.contextoRoteador(h);
ok(rot.split("\n").length === L.roteadorFalas && !/^Aluno: zero$/m.test(rot) && /^Aluno: um$/m.test(rot), `roteador: só as ${L.roteadorFalas} últimas falas`);
ok(/Mentor: \[no app: Propus: Criar 5 flashcards/.test(rot), "roteador vê a proposta anterior");
rot = C.contextoRoteador([u("y".repeat(3000)), b("z".repeat(3000)), u("w".repeat(3000)), b("v".repeat(3000)), u("q".repeat(3000)), b("k".repeat(3000))]);
ok(rot.length <= L.roteadorChars, `roteador até ${L.roteadorChars} caracteres, veio ${rot.length}`);
ok(C.contextoRoteador([]) === "", "roteador sem conversa: vazio");

// Busca: pergunta curta ou que aponta para trás leva a fala anterior do aluno.
h = [u("Qual o prazo de prescrição da pretensão de reparação civil?"), b("Três anos.")];
ok(/reparação civil/.test(C.consultaDeBusca("e o prazo disso?", h)), "«e o prazo disso?» busca com o assunto anterior");
ok(C.consultaDeBusca("Explique a diferença entre prescrição e decadência no Código Civil brasileiro", h) === "Explique a diferença entre prescrição e decadência no Código Civil brasileiro", "pergunta completa vai sozinha");
ok(C.consultaDeBusca("e isso?", []) === "e isso?", "sem conversa: a pergunta como está");
ok(!/Propus/.test(C.consultaDeBusca("e disso?", [u("tema A"), b("Propus: algo", { tipo: "acao" })])), "a busca não usa linhas internas");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("teste-chat-contexto: tudo ok");

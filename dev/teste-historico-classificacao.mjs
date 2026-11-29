// Teste do histórico de classificação por item (src/classificacao-origem.js).
// Uso: node dev/teste-historico-classificacao.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const C = await import(pathToFileURL(resolve(aqui, "..", "src/classificacao-origem.js")).href);
const erros = [];
const ok = (c, m) => { if (!c) erros.push(m); };

// 1. O Mentor aplicou sozinho; o item é gravado com o mesmo tópico → "mentor".
C.anotarClassificacao("t1", "mentor");
const q = { id: "q1" };
C.registrarClassificacao(q, "t1", "2026-11-29T10:00:00.000Z");
ok(q.classificacoes.length === 1 && q.classificacoes[0].por === "mentor" && q.classificacoes[0].em === "2026-11-29T10:00:00.000Z", "criação com o tópico do Mentor: " + JSON.stringify(q.classificacoes));

// 2. Gravar de novo o mesmo tópico (edição de outro campo) não acrescenta entrada.
C.registrarClassificacao(q, "t1");
ok(q.classificacoes.length === 1, "mesmo tópico não duplica");

// 3. O usuário corrige pela lista completa → "usuario"; a estatística conta a correção.
C.anotarClassificacao("t2", "usuario");
C.registrarClassificacao(q, "t2");
ok(q.classificacoes.length === 2 && q.classificacoes[1].por === "usuario", "correção do usuário registrada");

// 4. Tópico que não passou pelo componente (tela do tópico, importação) → "contexto".
C.anotarClassificacao(null);
const f = {};
C.registrarClassificacao(f, "t9");
ok(f.classificacoes[0].por === "contexto", "sem anotação = contexto");

// 5. Sem tópico na criação: nada a registrar. Tirar o tópico depois: entrada com null.
const r = {};
C.registrarClassificacao(r, null);
ok(!r.classificacoes, "criação sem tópico não grava histórico");
C.registrarClassificacao(f, null);
ok(f.classificacoes.length === 2 && f.classificacoes[1].topicoId === null, "remoção do tópico registrada");

// 6. Escolha entre as sugestões (fila ou formulário) → "sugestao"; histórico limitado a 6.
const e = {};
for (let i = 0; i < 9; i++) { C.anotarClassificacao("x" + i, "sugestao"); C.registrarClassificacao(e, "x" + i); }
ok(e.classificacoes.length === 6 && e.classificacoes[5].topicoId === "x8" && e.classificacoes[5].por === "sugestao", "limite de 6 e origem sugestão");

// 7. Estatística: 1 do Mentor (corrigido), 1 contexto, 1 sugestão (a primeira entrada de e).
const est = C.estatisticaClassificacao([[q, f], [r, e]]);
ok(est.mentor === 1 && est.mentorCorrigido === 1 && est.contexto === 1 && est.sugestao === 1 && est.usuario === 0, "estatística: " + JSON.stringify(est));
ok(C.ultimaOrigem(q) === "usuario" && C.ultimaOrigem({}) === null, "última origem");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: histórico de classificação (mentor, sugestão, usuário, contexto) e estatística de correções");

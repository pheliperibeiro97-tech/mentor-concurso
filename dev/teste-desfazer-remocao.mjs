// Frente 73 (F2 e R2-14): «Desfazer» depois de remover um tópico, com sincronização entre dois
// aparelhos. Remover, sincronizar, desfazer, sincronizar nos dois aparelhos: o tópico fica, com o
// mesmo id e os vínculos de volta, e a marca de exclusão sai da nuvem (senão um aparelho sem base
// o apagaria de novo). Puro, em memória: os estados são os que `removerTopico` e
// `desfazerRemocao` produzem (o store não roda fora do navegador).
//
// Uso: node dev/teste-desfazer-remocao.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const { mesclar } = await import(pathToFileURL(resolve(aqui, "..", "src/mesclagem.js")).href);

const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };
const clone = (o) => JSON.parse(JSON.stringify(o));
const T0 = "2026-12-22T09:00:00.000Z";
const em = (min) => new Date(Date.parse(T0) + min * 60000).toISOString();
const perfil = () => ({
  id: "p1", nome: "TJSP",
  disciplinas: [{ id: "d1", nome: "Civil" }],
  topicos: [{ id: "t1", disciplinaId: "d1", nome: "Contratos", concluido: false }, { id: "t2", disciplinaId: "d1", nome: "Posse", concluido: false }],
  questoes: [{ id: "q1", enunciado: "a", topicoId: "t1" }, { id: "q2", enunciado: "b", topicoId: "t2" }],
});
const snap = (p, quando) => ({ modificadoEm: quando, config: {}, perfis: [p], _sync: { app: "mentor-concurso", versao: 2, atualizadoEm: quando, dispositivo: "x" } });
const P = (s) => s.perfis[0];
// Um ciclo de sync deste aparelho: mescla com a nuvem e os dois lados ficam com o resultado.
function sincronizar(apar, nuvem, agora) {
  const local = clone(apar.estado); local._sync = { ...(local._sync || {}), atualizadoEm: agora };
  const r = mesclar({ base: apar.base, local, remoto: nuvem.estado, agora });
  nuvem.estado = clone(r.estado); apar.estado = clone(r.estado); apar.base = clone(r.estado);
  return r;
}
const remover = (s) => { const x = clone(s); P(x).topicos = P(x).topicos.filter((t) => t.id !== "t1"); P(x).questoes.forEach((q) => { if (q.topicoId === "t1") q.topicoId = null; }); return x; };
const desfazer = (s, original) => { const x = clone(s); P(x).topicos.splice(0, 0, clone(P(original).topicos[0])); P(x).questoes.forEach((q) => { if (q.id === "q1" && !q.topicoId) q.topicoId = "t1"; }); return x; };

// 1) Dois aparelhos com base: A remove e sincroniza, B sincroniza; A desfaz e sincroniza, B sincroniza.
{
  const S0 = snap(perfil(), T0);
  const nuvem = { estado: clone(S0) };
  const A = { estado: clone(S0), base: clone(S0) }, B = { estado: clone(S0), base: clone(S0) };
  A.estado = remover(A.estado); A.estado.modificadoEm = em(1);
  sincronizar(A, nuvem, em(2));
  ok(!P(nuvem.estado).topicos.some((t) => t.id === "t1"), "1) a remoção chega à nuvem");
  ok((nuvem.estado._sync.apagados || []).some((m) => m.id === "t1"), "1) a nuvem guarda a marca de exclusão");
  sincronizar(B, nuvem, em(3));
  ok(!P(B.estado).topicos.some((t) => t.id === "t1"), "1) B recebe a remoção");
  A.estado = desfazer(A.estado, S0); A.estado.modificadoEm = em(4);
  sincronizar(A, nuvem, em(5));
  ok(P(nuvem.estado).topicos.some((t) => t.id === "t1"), "1) o tópico reposto sobe para a nuvem");
  ok(!(nuvem.estado._sync.apagados || []).some((m) => m.id === "t1"), "1) a marca de exclusão do tópico reposto sai da nuvem");
  sincronizar(B, nuvem, em(6));
  ok(P(B.estado).topicos.some((t) => t.id === "t1"), "1) B recebe o tópico de volta");
  ok(P(B.estado).questoes.find((q) => q.id === "q1").topicoId === "t1", "1) B recebe o vínculo da questão de volta");
  sincronizar(A, nuvem, em(7)); sincronizar(B, nuvem, em(8));
  ok(P(A.estado).topicos.some((t) => t.id === "t1") && P(B.estado).topicos.some((t) => t.id === "t1"), "1) depois de mais uma rodada nos dois, o tópico continua");
}

// 2) Aparelho sem base (reinstalado) que ainda tinha o tópico, depois do desfazer: nada some.
{
  const S0 = snap(perfil(), T0);
  const nuvem = { estado: clone(S0) };
  const A = { estado: clone(S0), base: clone(S0) };
  A.estado = remover(A.estado); A.estado.modificadoEm = em(1); sincronizar(A, nuvem, em(2));
  A.estado = desfazer(A.estado, S0); A.estado.modificadoEm = em(3); sincronizar(A, nuvem, em(4));
  const C = { estado: clone(S0), base: null };
  sincronizar(C, nuvem, em(5));
  ok(P(C.estado).topicos.some((t) => t.id === "t1") && P(nuvem.estado).topicos.some((t) => t.id === "t1"), "2) aparelho sem base não apaga o tópico reposto");
}

// 3) Sem o desfazer (controle): o aparelho sem base que ainda tem o tópico igual ao apagado o perde.
{
  const S0 = snap(perfil(), T0);
  const nuvem = { estado: clone(S0) };
  const A = { estado: clone(S0), base: clone(S0) };
  A.estado = remover(A.estado); A.estado.modificadoEm = em(1); sincronizar(A, nuvem, em(2));
  const C = { estado: clone(S0), base: null };
  sincronizar(C, nuvem, em(3));
  ok(!P(C.estado).topicos.some((t) => t.id === "t1"), "3) controle: sem desfazer, a marca apaga o tópico no aparelho sem base");
}

if (erros.length) { console.error("FALHA teste-desfazer-remocao:\n  " + erros.join("\n  ")); process.exit(1); }
console.log("teste-desfazer-remocao: OK (3 cenários)");

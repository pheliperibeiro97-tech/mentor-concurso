// Frente 73, E5: aula concluída (src/aula-concluida.js) e o Hoje com a ordem pelas aulas (ciclo.js).
// Puro, em memória. Uso: node dev/teste-aula-concluida.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const imp = (f) => import(pathToFileURL(resolve(aqui, "..", f)).href);
const { concluirAulaEm, desconcluirAulaEm, estadoAula, outrasAulasDoTopico, contagemAulas } = await imp("src/aula-concluida.js");
const { topicoSugerido } = await imp("src/ciclo.js");

const erros = [];
const ok = (c, msg) => { if (!c) erros.push(msg); };
const estado = () => ({
  config: { baseEstudo: "cursinho" },
  disciplinas: [{ id: "d1", nome: "Direito Civil" }],
  topicos: [
    { id: "t1", disciplinaId: "d1", nome: "Pessoas" },
    { id: "t2", disciplinaId: "d1", nome: "Bens" },
    { id: "t3", disciplinaId: "d1", nome: "Fatos jurídicos" }, // compartilhado: Aula 01 e Aula 03
    { id: "t4", disciplinaId: "d1", nome: "Prescrição" },
    { id: "t9", disciplinaId: "d1", nome: "Fora das aulas" },
  ],
  aulas: [
    { id: "a0", nome: "Aula 00 - Direito Civil: apresentação", topicoIds: [], disciplinaId: "d1" },
    { id: "a1", nome: "Aula 01 - Direito Civil: pessoas e bens", topicoIds: ["t1", "t2", "t3"], disciplinaId: "d1" },
    { id: "a2", nome: "Aula 02 - Direito Civil: prescrição", topicoIds: ["t4"], disciplinaId: "d1" },
    { id: "a3", nome: "Aula 03 - Direito Civil: fatos", topicoIds: ["t3"], disciplinaId: "d1" },
  ],
  sessoes: [], questoes: [], flashcards: [], documentos: [],
});
const acha = (s, id) => s.topicos.find((t) => t.id === id);
const aula = (s, id) => s.aulas.find((a) => a.id === id);

// Aula sem tópico conclui direto e nunca fica «pronta».
{
  const s = estado();
  ok(estadoAula(s, aula(s, "a0")).pronta === false, "aula sem tópico não fica «pronta»");
  const r = concluirAulaEm(s, "a0", { agora: "2026-12-22T10:00:00.000Z" });
  ok(r && r.topicos === 0 && aula(s, "a0").concluida === true && aula(s, "a0").concluidaEm === "2026-12-22T10:00:00.000Z", "aula sem tópico: conclui, com a data");
}
// Concluir com os marcados: só os escolhidos, e só os que são da aula.
{
  const s = estado();
  const r = concluirAulaEm(s, "a1", { topicos: ["t1", "t3", "t4", "t9"] });
  ok(r.topicos === 2 && acha(s, "t1").concluido && acha(s, "t3").concluido, "conclui os tópicos marcados da aula");
  ok(!acha(s, "t2").concluido, "o tópico desmarcado na janela fica pendente");
  ok(!acha(s, "t4").concluido && !acha(s, "t9").concluido, "tópico de outra aula (ou de nenhuma) não é concluído por esta aula");
  // Tópico compartilhado: a Aula 03 (só t3) fica «pronta», mas não concluída (D4: espera o clique).
  const e3 = estadoAula(s, aula(s, "a3"));
  ok(e3.pronta && !e3.concluida, "tópico compartilhado concluído pela Aula 01 deixa a Aula 03 «pronta», sem concluí-la");
  ok(outrasAulasDoTopico(s, "t3", "a1").map((a) => a.id).join() === "a3", "«também na Aula 03» acha a outra aula do tópico");
}
// «Só a aula»: a aula fica concluída, os tópicos não.
{
  const s = estado();
  concluirAulaEm(s, "a1", { topicos: [] });
  ok(aula(s, "a1").concluida && !["t1", "t2", "t3"].some((id) => acha(s, id).concluido), "«Só a aula» não conclui tópico nenhum");
}
// Reabrir: só a aula por padrão; os tópicos só quando pedido (D3), e só os da aula.
{
  const s = estado();
  concluirAulaEm(s, "a1", { topicos: ["t1", "t2", "t3"] }); acha(s, "t4").concluido = true;
  desconcluirAulaEm(s, "a1");
  ok(aula(s, "a1").concluida === false && aula(s, "a1").concluidaEm === null, "reabrir: a aula volta a aberta (valor explícito, bom para a mesclagem)");
  ok(["t1", "t2", "t3"].every((id) => acha(s, id).concluido), "reabrir a aula não desmarca os tópicos");
  ok(estadoAula(s, aula(s, "a1")).pronta, "reaberta com os tópicos concluídos, a aula fica «pronta»");
  const r = desconcluirAulaEm(s, "a1", { topicos: ["t1", "t2", "t3", "t4"] });
  ok(r.topicos === 3 && acha(s, "t4").concluido, "«Desmarcar também os tópicos» só desmarca os da aula");
}
// Contagem do cursinho (D20) e do Mentor.
{
  const s = estado();
  concluirAulaEm(s, "a0"); concluirAulaEm(s, "a2");
  const c = contagemAulas(s.aulas);
  ok(c.concluidas === 2 && c.total === 4, "contagem: 2 de 4 aulas");
}
// O Hoje com a ordem pelas aulas (N13): pula a aula concluída, e o tópico dela continua pendente.
{
  const s = estado();
  ok(topicoSugerido(s, "E").id === "t1", "Hoje: sem aula concluída, sugere o primeiro tópico da Aula 01");
  concluirAulaEm(s, "a1", { topicos: [] });
  const sug = topicoSugerido(s, "E");
  ok(sug.id === "t4", `Hoje: com a Aula 01 concluída (só a aula), pula para a Aula 02 (veio ${sug && sug.id})`);
  ok(!acha(s, "t1").concluido, "o tópico da aula concluída continua pendente na cobertura");
  concluirAulaEm(s, "a2", { topicos: [] });
  ok(topicoSugerido(s, "E").id === "t3", "Hoje: tópico compartilhado volta pela Aula 03, ainda aberta");
  s.config.baseEstudo = "edital";
  ok(topicoSugerido(s, "E") && true, "com a ordem pelo edital, a aula concluída não interfere");
}

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: aula concluída (concluir, só a aula, reabrir, compartilhado, pronta, contagem, Hoje)");

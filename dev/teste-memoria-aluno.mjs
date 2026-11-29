// Teste da memória do aluno com natureza explícita (src/memoria-aluno.js).
// Uso: node dev/teste-memoria-aluno.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const M = await import(pathToFileURL(resolve(aqui, "..", "src/memoria-aluno.js")).href);
const erros = [];
const ok = (c, m) => { if (!c) erros.push(m); };
const agora = new Date("2026-11-29T12:00:00Z");
const dia = (n, h = 20) => new Date(agora.getTime() - n * 86400000).toISOString().slice(0, 10) + `T${String(h).padStart(2, "0")}:00:00.000Z`;

// 1. Minutos declarados.
ok(M.minutosDeclarados("Estudo 3 h por dia") === 180, "3 h por dia");
ok(M.minutosDeclarados("estudo 2h30 por dia") === 150, "2h30 por dia");
ok(M.minutosDeclarados("90 min por dia") === 90, "90 min por dia");
ok(M.minutosDeclarados("trabalho de manhã") === null, "sem ritmo");

// 2. Observados só com amostra mínima.
ok(M.observadosDe({ sessoes: [{ data: dia(1), tempoSeg: 3600 }] }, agora).length === 0, "1 dia não basta para afirmar ritmo");
const sessoes = Array.from({ length: 12 }, (_, i) => ({ data: dia(i + 1), tempoSeg: 100 * 60 }));
const obs = M.observadosDe({ sessoes, faixas: [0, 3600, 0, 12 * 3600], disciplinas: [{ nome: "Penal", percentAcerto: 45, questoes: 20 }, { nome: "Civil", percentAcerto: 40, questoes: 3 }] }, agora);
const ritmo = obs.find((o) => o.chave === "obs:ritmo");
ok(ritmo && ritmo.valor === 100 && ritmo.amostra === 12, "ritmo observado: 100 min em 12 dias: " + JSON.stringify(ritmo));
ok(obs.find((o) => o.chave === "obs:horario").valor === 3, "horário: à noite");
const fr = obs.find((o) => o.chave === "obs:fracas");
ok(fr && fr.texto.includes("Penal") && !fr.texto.includes("Civil"), "fracas só com 10+ questões");

// 2b. Horário exige sessões com hora real (as lançadas só com a data não têm hora).
ok(!M.observadosDe({ sessoes, faixas: [0, 12 * 3600, 0, 0], sessoesComHora: 2 }, agora).some((o) => o.chave === "obs:horario"), "com só 2 sessões de hora real, não afirma o horário");

// 3. Inferências nascem NÃO confirmadas e vão para a IA como hipótese.
let { lista, mudou } = M.atualizarMemoria([], { observados: obs, inferencias: M.inferenciasDe(obs) }, agora);
const inf = lista.find((i) => i.chave === "inf:horario");
ok(mudou && inf && inf.natureza === "inferencia" && !inf.confirmado, "inferência pendente de confirmação");
const ia = M.memoriaParaIA(lista, agora);
ok(ia.some((l) => l.startsWith("[HIPÓTESE NÃO CONFIRMADA") && l.includes("noite")), "inferência vai como hipótese: " + ia.join(" | "));
ok(ia.some((l) => l.startsWith("[os dados mostram]")), "observado vai rotulado");

// 4. Rejeitada não volta; atualizar de novo não duplica.
lista.find((i) => i.chave === "inf:horario").status = "rejeitada";
({ lista } = M.atualizarMemoria(lista, { observados: obs, inferencias: M.inferenciasDe(obs) }, agora));
ok(lista.filter((i) => i.chave === "inf:horario").length === 1 && lista.find((i) => i.chave === "inf:horario").status === "rejeitada", "inferência rejeitada não é sugerida de novo");
ok(lista.filter((i) => i.chave === "obs:ritmo").length === 1, "observado não duplica");
ok(!M.memoriaParaIA(lista, agora).some((l) => l.includes("noite") && l.includes("HIPÓTESE")), "rejeitada não vai para a IA");

// 5. Declarado contradito pelos dados vira desatualizado (não some).
const decl = M.novoItem({ texto: "Estudo 4 h por dia", minutosPorDia: M.minutosDeclarados("Estudo 4 h por dia") }, agora);
({ lista } = M.atualizarMemoria([...lista, decl], { observados: obs }, agora));
const d2 = lista.find((i) => i.id === decl.id);
ok(d2.status === "desatualizado" && /1 h 40 min/.test(d2.motivo), "declarado 4 h contra 1 h 40 observado: " + d2.motivo);
ok(!M.memoriaParaIA(lista, agora).some((l) => l.includes("4 h por dia")), "desatualizado não vai para a IA");

// 6. Temporário vence.
const tmp = M.novoItem({ texto: "Viajo esta semana", natureza: "temporario", validoAte: "2026-11-28" }, agora);
({ lista } = M.atualizarMemoria([...lista, tmp], { observados: obs }, agora));
ok(lista.find((i) => i.id === tmp.id).status === "desatualizado", "temporário vencido fica desatualizado");
const tmp2 = M.novoItem({ texto: "Semana de provas no trabalho", natureza: "temporario", validoAte: "2026-12-05" }, agora);
ok(M.memoriaParaIA([tmp2], agora)[0].startsWith("[temporário, vale até 2026-12-05]"), "temporário vigente vai com a validade");
let erroSemData = false; try { M.novoItem({ texto: "x", natureza: "temporario" }); } catch (_) { erroSemData = true; }
ok(erroSemData, "temporário exige data");

// 7. Observado que os dados não sustentam mais fica desatualizado.
({ lista } = M.atualizarMemoria(lista, { observados: obs.filter((o) => o.chave !== "obs:fracas") }, agora));
ok(lista.find((i) => i.chave === "obs:fracas").status === "desatualizado", "observado sem sustentação: desatualizado");

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: memória do aluno (declarado, observado, inferência, temporário; desatualização e rótulos para a IA)");

// Onda 3a: contexto da conversa da questão e migração da dúvida antiga (pergunta à IA + anotação no mesmo campo).
// Uso: node dev/teste-conversa-questao.mjs
import { contextoDaQuestao, migrarDuvidas, migrarNotasAntigas, idConversa } from "../src/conversa-questao.js";
import { LIMITES_CONVERSA } from "../src/ia-provider.js";
import { montarConversa } from "../src/chat-contexto.js";

const erros = [];
const ok = (c, m) => { if (!c) erros.push(m); };

// 1. Contexto: alternativas com o porquê, gabarito, o que o aluno marcou, anotação, comentário e trecho.
const q = {
  id: "q1", enunciado: "Juiz cujo irmão advoga para a parte está:", alternativas: ["Impedido", "Suspeito", "Livre", "Afastado"], gabarito: 0,
  porques: ["Certa: art. 144, III, do CPC.", "Errada: suspeição é o art. 145.", "Errada.", "Errada."], justificativa: "Art. 144, III, CPC.",
  anotacao: "Confundo 144 e 145.", trecho: "Há impedimento quando...",
};
const ctx = contextoDaQuestao(q, { tentativas: [{ escolha: 1, acertou: false, motivoErro: "Esqueci", data: "2026-12-20T10:00:00Z" }], comentario: "O impedimento é objetivo." });
ok(/A\) Impedido \[CORRETA\]/.test(ctx) && /porquê: Certa: art\. 144, III/.test(ctx), "alternativas com o porquê e a correta marcada");
ok(/O ALUNO MARCOU: B\) Suspeito \(errou; motivo que ele apontou: Esqueci\)/.test(ctx), "o que o aluno marcou e o motivo");
ok(/ANOTAÇÃO DO ALUNO: Confundo 144 e 145/.test(ctx) && /COMENTÁRIO JÁ DADO PELA IA:\nO impedimento é objetivo/.test(ctx) && /TRECHO DO MATERIAL DO ALUNO/.test(ctx), "anotação, comentário e trecho");
const ce = contextoDaQuestao({ id: "c", formato: "ce", enunciado: "A citação interrompe a prescrição.", gabarito: 1 }, { tentativas: [{ escolha: 0, acertou: false }] });
ok(/ITEM \(Certo\/Errado\)/.test(ce) && /GABARITO: Errado/.test(ce) && /O ALUNO MARCOU: Certo \(errou\)/.test(ce), "Certo/Errado no contexto");

// 2. Migração: a dúvida vira a 1ª mensagem (com o comentário da época como resposta) e a anotação.
const perfil = {
  questoes: [{ id: "q1", enunciado: "Enunciado 1", alternativas: ["a", "b"], gabarito: 0 }, { id: "q2", enunciado: "Enunciado 2", alternativas: ["a", "b"], gabarito: 1, anotacao: "Minha nota." }],
  tentativas: [
    { id: "t1", questaoId: "q1", duvida: "Por que não é suspeição?", comentarioIA: { resumido: "Porque é impedimento.", detalhado: "Art. 144." }, data: "2026-12-01T10:00:00Z" },
    { id: "t2", questaoId: "q2", duvida: "E se for primo?", data: "2026-12-02T10:00:00Z" },
    { id: "t3", questaoId: "q1", duvida: "", data: "2026-12-03T10:00:00Z" },
    { id: "t4", questaoId: "sumiu", duvida: "órfã", data: "2026-12-03T10:00:00Z" },
  ],
};
const n = migrarDuvidas(perfil);
const c1 = perfil.conversas.find((c) => c.alvo.id === "q1"), c2 = perfil.conversas.find((c) => c.alvo.id === "q2");
ok(n === 2 && perfil.conversas.length === 2, "migra só as dúvidas escritas de questões que existem: " + n);
ok(c1.id === idConversa("questao", "q1") && c1.mensagens.length === 2 && c1.mensagens[0].who === "user" && /suspeição/.test(c1.mensagens[0].texto) && c1.mensagens[1].who === "ia" && /impedimento\.\n\nArt\. 144/.test(c1.mensagens[1].texto), "dúvida + comentário da época viram pergunta e resposta");
ok(c2.mensagens.length === 1 && c2.mensagens[0].id === "msg-mig-t2", "sem comentário, só a pergunta; id fixo derivado da tentativa");
ok(perfil.questoes[0].anotacao === "Por que não é suspeição?" && perfil.questoes[1].anotacao === "Minha nota.\nE se for primo?", "a dúvida continua como anotação (somada à que já havia)");
ok(migrarDuvidas(perfil) === 0 && c1.mensagens.length === 2, "idempotente");
// Dois aparelhos que migram a mesma dúvida produzem os mesmos ids (a sincronização junta, não duplica).
const outro = JSON.parse(JSON.stringify({ questoes: perfil.questoes.map((x) => ({ ...x, anotacao: undefined })), tentativas: perfil.tentativas.map((t) => ({ ...t, duvidaMigrada: undefined })) }));
migrarDuvidas(outro);
ok(JSON.stringify(outro.conversas.map((c) => [c.id, c.mensagens.map((m) => m.id)])) === JSON.stringify(perfil.conversas.map((c) => [c.id, c.mensagens.map((m) => m.id)])), "ids iguais em dois aparelhos");

// 3. A conversa da questão leva muito (princípio 2): 20 falas e 30 mil caracteres (Onda 3c, igual ao chat geral).
const longa = Array.from({ length: 40 }, (_, i) => ({ who: i % 2 ? "mentor" : "user", texto: `fala ${i} ` + "x".repeat(900) }));
const m = montarConversa(longa, LIMITES_CONVERSA);
ok(m.nFalas === LIMITES_CONVERSA.mensagens && m.turnos[0].role === "user" && /fala 20/.test(m.turnos[0].parts[0].text) && /fala 0/.test(m.resumo), `${LIMITES_CONVERSA.mensagens} falas recentes e o início resumido: ` + m.nFalas);

// Auditoria F70–F72 (G2): nota do aluno da 0.36 (texto puro em tentativa.comentarioIA) vira anotação da questão;
// o comentário da IA (objeto) fica; dúvida antiga com nota do aluno não vira «resposta da IA» na conversa.
{
  const p = {
    questoes: [{ id: "q1", enunciado: "Q1" }, { id: "q2", enunciado: "Q2", anotacao: "já tinha" }, { id: "q3", enunciado: "Q3" }],
    tentativas: [
      { id: "t1", questaoId: "q1", comentarioIA: "  Confundi prazo com preclusão.  " },
      { id: "t2", questaoId: "q2", comentarioIA: "Lembrar do art. 146." },
      { id: "t3", questaoId: "q3", comentarioIA: { resumido: "IA", detalhado: "IA detalhado" }, duvida: "Por quê?" },
      { id: "t4", questaoId: "q1", comentarioIA: "Nota do aluno", duvida: "E o § 1º?" },
    ],
    conversas: [],
  };
  const nn = migrarNotasAntigas(p);
  const q = (id) => p.questoes.find((x) => x.id === id);
  ok(nn === 3 && q("q1").anotacao.includes("Confundi prazo com preclusão.") && q("q1").anotacao.includes("Nota do aluno"), "nota antiga vira anotação da questão: " + JSON.stringify(q("q1")));
  ok(q("q2").anotacao === "já tinha\nLembrar do art. 146.", "soma à anotação que já existia: " + q("q2").anotacao);
  ok(p.tentativas.filter((t) => typeof t.comentarioIA === "string").length === 0 && typeof p.tentativas[2].comentarioIA === "object", "texto sai de comentarioIA; o objeto da IA fica");
  ok(migrarNotasAntigas(p) === 0 && q("q1").anotacao.split("Nota do aluno").length === 2, "idempotente");
  migrarDuvidas(p);
  const c3 = p.conversas.find((c) => c.alvo.id === "q3"), c1 = p.conversas.find((c) => c.alvo.id === "q1");
  ok(c3 && c3.mensagens.some((m) => m.who === "ia") && c1 && !c1.mensagens.some((m) => m.who === "ia"), "dúvida antiga: resposta da IA só quando era objeto; nota do aluno não vira fala da IA");
}

if (erros.length) { console.error("FALHOU:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("OK: conversa-questao");

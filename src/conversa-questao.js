// Onda 3a (frente 70): explicar e conversar na questão. Peças puras (sem DOM, sem store), testadas em
// dev/teste-conversa-questao.mjs.
//
// - contextoDaQuestao: o que a IA lê da questão na conversa (enunciado, alternativas com o porquê, gabarito,
//   justificativa, o que o aluno marcou, o comentário já feito e o trecho do material).
// - migrarDuvidas: antes, o mesmo campo era a pergunta à IA e a anotação do aluno (`tentativa.duvida`). Agora
//   são duas coisas: cada dúvida já escrita vira a primeira mensagem da conversa daquela questão (com o
//   comentário que a IA deu na época como resposta) e continua aparecendo como anotação no Caderno de Erros.

const letra = (i) => String.fromCharCode(65 + i);

// `ordem`: ordem de exibição (simulado embaralhado, C11). As letras do contexto são as que o aluno VÊ, para que
// «por que a C está errada?» fale da mesma alternativa. `escolha` avulsa: resposta do simulado (sem tentativa).
export function contextoDaQuestao(q, { tentativas = [], comentario = "", ordem = null, escolha = null } = {}) {
  if (!q) return "";
  const ce = q.formato === "ce";
  const linhas = [];
  linhas.push(`${ce ? "ITEM (Certo/Errado)" : "ENUNCIADO"}: ${q.enunciado || ""}`);
  if (ce) {
    linhas.push(`GABARITO: ${q.gabarito === 0 ? "Certo" : "Errado"}`);
  } else {
    const porques = Array.isArray(q.porques) ? q.porques : [];
    const ord = Array.isArray(ordem) && ordem.length === (q.alternativas || []).length ? ordem : (q.alternativas || []).map((_, i) => i);
    ord.forEach((i, pos) => {
      const a = q.alternativas[i];
      linhas.push(`${letra(pos)}) ${a}${i === q.gabarito ? " [CORRETA]" : ""}${porques[i] ? `\n   porquê: ${porques[i]}` : ""}`);
    });
    if (ord.some((o, i) => o !== i)) linhas.push("(As letras acima são as da prova que o aluno fez, com as alternativas embaralhadas.)");
  }
  if (q.justificativa) linhas.push(`JUSTIFICATIVA: ${q.justificativa}`);
  const ult = Number.isInteger(escolha) ? { escolha, acertou: escolha === q.gabarito } : [...tentativas].sort((a, b) => String(a.data || "").localeCompare(String(b.data || ""))).pop();
  if (ult && Number.isInteger(ult.escolha)) {
    const posMarcada = Array.isArray(ordem) && ordem.length === (q.alternativas || []).length ? ordem.indexOf(ult.escolha) : ult.escolha;
    const marcou = ce ? (ult.escolha === 0 ? "Certo" : "Errado") : `${letra(posMarcada)}) ${(q.alternativas || [])[ult.escolha] || ""}`;
    linhas.push(`O ALUNO MARCOU: ${marcou} (${ult.acertou ? "acertou" : "errou"}${ult.motivoErro ? `; motivo que ele apontou: ${ult.motivoErro}` : ""})`);
  }
  if (q.anotacao) linhas.push(`ANOTAÇÃO DO ALUNO: ${q.anotacao}`);
  if (comentario) linhas.push(`COMENTÁRIO JÁ DADO PELA IA:\n${comentario}`);
  if (q.trecho) linhas.push(`TRECHO DO MATERIAL DO ALUNO: ${q.trecho}`);
  return linhas.join("\n");
}

const textoComent = (c) => {
  if (!c) return "";
  if (typeof c === "string") return c.trim();
  return [c.resumido, c.detalhado, c.complemento ? `Complemento da IA (confira): ${c.complemento}` : ""].filter((x) => String(x || "").trim()).join("\n\n").trim();
};

// Id da conversa de um alvo: o MESMO em todos os aparelhos (a sincronização junta, em vez de duplicar).
export const idConversa = (tipo, id) => `conv-${tipo}-${id}`;

// Idempotente: a tentativa migrada ganha `duvidaMigrada`, e os ids derivam da tentativa (dois aparelhos que
// migram a mesma dúvida produzem as mesmas mensagens). Devolve quantas dúvidas migrou.
// Auditoria F70–F72 (G2): até a 0.36, a nota que o aluno escrevia no Caderno de erros ia para `tentativa.comentarioIA`
// (texto puro); o comentário gerado pela IA sempre foi objeto ({ resumido, detalhado }) desde a v0.4.2. Texto puro
// ali é do ALUNO: vai para a anotação da questão (que é o que a Prática e o Caderno mostram como «sua anotação»),
// em vez de aparecer com o selo «Criado pelo Mentor». Idempotente; roda antes de migrarDuvidas.
export function migrarNotasAntigas(perfil) {
  if (!perfil || !Array.isArray(perfil.tentativas)) return 0;
  const questoes = new Map((perfil.questoes || []).map((q) => [q.id, q]));
  let n = 0;
  for (const t of perfil.tentativas) {
    if (!t || typeof t.comentarioIA !== "string") continue;
    const nota = t.comentarioIA.trim();
    const q = questoes.get(t.questaoId);
    if (!q) continue;
    if (nota) {
      if (!q.anotacao) q.anotacao = nota;
      else if (!q.anotacao.includes(nota)) q.anotacao = `${q.anotacao}\n${nota}`;
    }
    t.comentarioIA = null;
    n++;
  }
  return n;
}

export function migrarDuvidas(perfil, { agora = () => new Date().toISOString() } = {}) {
  if (!perfil || !Array.isArray(perfil.tentativas)) return 0;
  if (!Array.isArray(perfil.conversas)) perfil.conversas = [];
  const questoes = new Map((perfil.questoes || []).map((q) => [q.id, q]));
  const pendentes = perfil.tentativas
    .filter((t) => t && String(t.duvida || "").trim() && !t.duvidaMigrada && questoes.has(t.questaoId))
    .sort((a, b) => String(a.data || "").localeCompare(String(b.data || "")));
  let n = 0;
  for (const t of pendentes) {
    const q = questoes.get(t.questaoId);
    let c = perfil.conversas.find((x) => x.alvo && x.alvo.tipo === "questao" && x.alvo.id === q.id);
    const em = t.data || agora();
    if (!c) {
      c = { id: idConversa("questao", q.id), alvo: { tipo: "questao", id: q.id }, titulo: String(q.enunciado || "").slice(0, 120), mensagens: [], criadoEm: em, atualizadoEm: em };
      perfil.conversas.push(c);
    }
    c.mensagens.push({ id: `msg-mig-${t.id}`, who: "user", texto: String(t.duvida).trim(), em, migrada: true });
    const resp = t.comentarioIA && typeof t.comentarioIA === "object" ? textoComent(t.comentarioIA) : ""; // texto puro é nota do aluno (G2)
    if (resp) c.mensagens.push({ id: `msg-mig-${t.id}-ia`, who: "ia", texto: resp, em, migrada: true });
    c.atualizadoEm = em;
    const d = String(t.duvida).trim();
    if (!q.anotacao) q.anotacao = d;
    else if (!q.anotacao.includes(d)) q.anotacao = `${q.anotacao}\n${d}`;
    t.duvidaMigrada = true;
    n++;
  }
  return n;
}

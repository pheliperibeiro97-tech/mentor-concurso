// O QUE DA CONVERSA VAI À IA (etapa 1 do Mentor, 08/12/2026).
//
// O histórico do chat fica INTEIRO no app (store.chatHistorico, até 200 registros). À IA vai só
// o RECENTE e PERTINENTE, com teto fixo, e um resumo curto do que é antigo. Antes iam os 6
// últimos REGISTROS, quaisquer que fossem: depois de duas propostas confirmadas, as linhas
// internas («Propus: …», «✓ Criei…») ocupavam os 6 lugares e a fala do aluno sumia.
//
// Puro (sem DOM, sem store): testado em dev/teste-chat-contexto.mjs.

// Onda 3c (README 5.7, princípio 2): a memória era de 8 falas de 1.200 caracteres; a resposta longa do próprio
// Mentor era cortada e ele «esquecia» o que acabara de explicar. Agora 20 falas, 6.000 cada, 30.000 no total.
export const LIMITES = Object.freeze({
  mensagens: 20, // falas recentes (aluno + Mentor) na conversa enviada
  charsMsg: 6000, // teto de cada fala
  charsConversa: 30000, // teto do conjunto
  charsResumo: 1500, // resumo do início (só os pedidos do aluno, encurtados)
  charsNota: 160, // cada nota de ação («[no app: …]»)
  notasPorFala: 3,
  roteadorFalas: 6, // o roteador vê só as últimas falas, para resolver «isso», «refaça», «agora 10»
  roteadorCharsFala: 600,
  roteadorChars: 3000,
});

// Linhas que o próprio app grava ao propor e executar ações. Os registros novos vêm com
// `tipo: "acao"`; os antigos (antes desta versão) são reconhecidos pelo começo do texto.
const INTERNA = /^(Propus:|✓ |Cancelado:|Não consegui executar:)/;
export function ehInterna(m) {
  return !!m && (m.tipo === "acao" || (m.who !== "user" && INTERNA.test(String(m.texto || ""))));
}

const corta = (s, n) => {
  const t = String(s || "").replace(/\s+\n/g, "\n").trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t;
};

// Agrupa o histórico em FALAS: cada fala do aluno ou do Mentor, com as ações do app anexadas
// como notas curtas à fala do Mentor (ou numa fala só de notas, quando a proposta veio logo
// depois do pedido). Falas vazias somem.
export function falasDoHistorico(historico, lim = LIMITES) {
  const falas = [];
  for (const m of historico || []) {
    if (!m || !String(m.texto || "").trim()) continue;
    if (ehInterna(m)) {
      let alvo = falas[falas.length - 1];
      if (!alvo || alvo.role !== "model") { alvo = { role: "model", texto: "", notas: [] }; falas.push(alvo); }
      alvo.notas.push(m);
      continue;
    }
    const role = m.who === "user" ? "user" : "model";
    const ant = falas[falas.length - 1];
    // Duas falas seguidas do mesmo lado (ex.: resposta + aviso) viram uma, como o Gemini espera.
    if (ant && ant.role === role && !ant.notas.length) ant.texto = ant.texto ? ant.texto + "\n" + m.texto : m.texto;
    else falas.push({ role, texto: m.texto, notas: [] });
  }
  return falas.map((f) => ({ ...f, texto: corta(f.texto, lim.charsMsg) }));
}

function nota(m, lim) {
  const cmd = m.cmd && m.cmd.acao ? ` (${m.cmd.acao}${m.cmd.params ? " " + JSON.stringify(m.cmd.params) : ""})` : "";
  return `[no app: ${corta(String(m.texto) + cmd, lim.charsNota)}]`;
}
export function textoDaFala(f, lim = LIMITES) {
  const notas = f.notas.slice(-lim.notasPorFala).map((m) => nota(m, lim));
  return [f.texto, ...notas].filter(Boolean).join("\n");
}

// Conversa para a RESPOSTA: { turnos: [{role, parts}], resumo, nFalas, nAnteriores }.
// `historico` NÃO inclui a pergunta atual (ela vai à parte, com os trechos).
export function montarConversa(historico, lim = LIMITES) {
  const falas = falasDoHistorico(historico, lim);
  const escolhidas = [];
  let total = 0;
  for (let i = falas.length - 1; i >= 0; i--) {
    const t = textoDaFala(falas[i], lim);
    if (escolhidas.length >= lim.mensagens || total + t.length > lim.charsConversa) break;
    escolhidas.unshift({ i, role: falas[i].role, texto: t });
    total += t.length;
  }
  // O Gemini espera a conversa começando pelo usuário: uma fala do Mentor solta no começo sai
  // (o pedido que a originou já está no resumo).
  while (escolhidas.length && escolhidas[0].role !== "user") escolhidas.shift();
  const primeiro = escolhidas.length ? escolhidas[0].i : falas.length;
  const anteriores = falas.slice(0, primeiro);
  return {
    turnos: escolhidas.map((e) => ({ role: e.role, parts: [{ text: e.texto }] })),
    resumo: resumoDoInicio(anteriores, lim),
    nFalas: escolhidas.length,
    nAnteriores: anteriores.length,
  };
}

// Resumo CONTROLADO do que ficou de fora: só os pedidos do aluno, encurtados, os mais recentes
// primeiro a entrar, até o teto. Sem chamada extra à IA (nada sai do aparelho para resumir).
export function resumoDoInicio(falasAntigas, lim = LIMITES) {
  const pedidos = falasAntigas.filter((f) => f.role === "user").map((f) => `«${corta(f.texto.replace(/\s+/g, " "), 90)}»`);
  const out = [];
  let n = 0;
  for (let i = pedidos.length - 1; i >= 0; i--) {
    if (n + pedidos[i].length + 2 > lim.charsResumo) break;
    out.unshift(pedidos[i]);
    n += pedidos[i].length + 2;
  }
  return out.join("; ");
}

// Conversa para o ROTEADOR (que decide se a mensagem é uma ação): as últimas falas, curtas,
// em texto. Serve só para resolver referências («isso», «refaça», «agora 10, mais difíceis»).
export function contextoRoteador(historico, lim = LIMITES) {
  const falas = falasDoHistorico(historico, lim).slice(-lim.roteadorFalas);
  const linhas = falas.map((f) => `${f.role === "user" ? "Aluno" : "Mentor"}: ${corta(textoDaFala(f, lim), lim.roteadorCharsFala)}`);
  while (linhas.length && linhas.join("\n").length > lim.roteadorChars) linhas.shift();
  return linhas.join("\n");
}

// Pergunta curta ou que aponta para trás («e o prazo disso?») não acha nada sozinha na busca do
// material: junta a fala anterior do aluno à consulta. A pergunta completa e explícita vai só.
const ANAFORA = /\b(diss[oa]|ness[ea]s?|dess[ea]s?|nest[ea]s?|dest[ea]s?|isso|isto|esse|essa|esses|essas|aquil[oa]|del[ea]s?|nel[ea]s?|o mesmo|a mesma|mais sobre|e (o|a|os|as|no|na|quanto)\b)/i;
// Frente 63 (C7): pergunta que começa com «E», «Mas» ou «Então» continua a anterior, mesmo se for longa.
// Só sinal de sintaxe (não lista assunto); a regra das até 6 palavras fica (D-63g).
export const CONTINUACAO = /^\s*(e|mas|então)\b[\s,]/i;
export function consultaDeBusca(pergunta, historico) {
  const q = String(pergunta || "").trim();
  const palavras = q.split(/\s+/).filter(Boolean).length;
  if (palavras > 6 && !ANAFORA.test(q) && !CONTINUACAO.test(q)) return q;
  const ant = [...(historico || [])].reverse().find((m) => m && m.who === "user" && !ehInterna(m) && String(m.texto || "").trim() && String(m.texto).trim() !== q);
  return ant ? `${q} ${corta(ant.texto, 200)}` : q;
}

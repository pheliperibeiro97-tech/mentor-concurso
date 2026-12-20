// Geração: escolha das partes pelo tópico, aviso das partes lidas, níveis pelo número de regras do
// conteúdo, cópia de questão do material e variedade de formas. Textos sintéticos, IA simulada.
// Uso: node dev/teste-niveis-variedade.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const mod = (x) => import(pathToFileURL(resolve(aqui, "..", "src", x)).href);
const P = await mod("partes-material.js"), Q = await mod("questoes-conferencia.js"), IA = await mod("ia-provider.js"), REL = await mod("relevancia.js"), NIVEL = await mod("niveis.js");
const erros = []; const ok = (c, m, d) => { if (!c) erros.push(m + (d ? " → " + d : "")); };

// ---------- partes pelo tópico ----------
const parte = (assunto, i) => `${i}. ${assunto}\n` + Array.from({ length: 6 }, (_, j) => `Regra ${i}.${j}: o instituto da ${assunto} exige requisito próprio e prazo contado do fato.`).join("\n");
const assuntos = ["posse", "propriedade", "usucapião", "posse", "servidão", "hipoteca", "penhor", "posse", "superfície", "laje"];
const partes = assuntos.map(parte);
const termos = REL.termosDoFoco("Posse");
const sel = P.escolherPartes(partes, 3, [], termos);
ok(sel.join() === "0,3,7", "com tópico, as 3 partes que falam de posse: " + sel);
ok(P.escolhaPorTopico(partes, termos) && !P.escolhaPorTopico(partes, REL.termosDoFoco("Enfiteuse")), "escolha por tópico só quando o tópico casa");
const mais = P.escolherPartes(partes, 5, [], termos);
ok(mais.join() === "0,3,7", "tópico com menos partes que o pedido: fica só nas que falam dele (as questões se dividem entre elas): " + mais);
const sem = P.escolherPartes(partes, 3, []);
ok(sem.length === 3 && sem[0] < 4 && sem[2] > 6, "sem tópico, espalhadas como antes: " + sem);
ok(P.escolherPartes(partes, 3, [], REL.termosDoFoco("Enfiteuse")).join() === sem.join(), "tópico que não casa: mesma escolha de sem tópico");
// Usadas antes perdem a vez, mesmo falando do tópico.
const usadas = [{ trecho: partes[0].split("\n")[1] }, { trecho: partes[3].split("\n")[1] }];
const seg = P.escolherPartes(partes, 2, usadas, termos);
ok(seg.length === 2 && seg.includes(7) && seg.every((i) => [0, 3, 7].includes(i)), "segundo lote: entra a parte de posse ainda não usada, e nenhuma que não fala do tópico: " + seg);

// ---------- aviso das partes lidas ----------
ok(Q.partesLidas([]) === "" && Q.partesLidas([{ total: 1, usadas: [1] }]) === "", "conteúdo de um pedido: sem aviso");
ok(/lido inteiro \(3 partes\)/.test(Q.partesLidas([{ total: 3, usadas: [1, 2, 3] }])), "lido inteiro é dito");
const aviso = Q.partesLidas([{ total: 12, usadas: [1, 4, 9], porTopico: true }]);
ok(/3 das 12 partes/.test(aviso) && /as que mais falam do tópico/.test(aviso) && /próximos lotes/.test(aviso), "parte lida e por quê: " + aviso);
ok(/1 das 29 partes do conteúdo \(a que mais fala do tópico\)/.test(Q.partesLidas([{ total: 29, usadas: [5], porTopico: true }])), "singular: " + Q.partesLidas([{ total: 29, usadas: [5], porTopico: true }]));
ok(/espalhadas/.test(Q.partesLidas([{ total: 4, usadas: [1, 3] }])), "sem tópico, diz que foram espalhadas");
ok(/4 das 10 partes/.test(Q.partesLidas([{ total: 6, usadas: [1, 2] }, { total: 4, usadas: [1, 4] }])), "vários blocos somam");
ok(Q.situacaoLote({ questoes: 5, pedidas: 5, partes: [{ total: 12, usadas: [1, 4, 9], porTopico: true }] }).includes("3 das 12 partes"), "o aviso entra na faixa do lote");

// ---------- níveis ----------
const FONTE = "O direito de reclamar pelos vícios aparentes caduca em trinta dias, tratando-se de produtos não duráveis. " +
  "O direito de reclamar caduca em noventa dias, tratando-se de produtos duráveis. " +
  "Tratando-se de vício oculto, o prazo decadencial inicia-se no momento em que ficar evidenciado o defeito. " +
  "A garantia contratual é complementar à legal e será conferida mediante termo escrito.";
const [R1, R2, R3] = ["caduca em noventa dias, tratando-se de produtos duráveis", "Tratando-se de vício oculto, o prazo decadencial inicia-se no momento em que ficar evidenciado o defeito", "A garantia contratual é complementar à legal e será conferida mediante termo escrito"];
ok(Q.regrasDistintas([R1, R2], FONTE) === 2, "duas regras literais diferentes");
ok(Q.regrasDistintas([R1, R1, R1.slice(10)], FONTE) === 1, "a mesma regra repetida ou contida conta uma vez");
ok(Q.regrasDistintas([R1, "frase que não está no conteúdo de jeito nenhum"], FONTE) === 1, "regra que não está na fonte não conta");
const questao = (regras) => ({
  regras, trecho: R2,
  enunciado: "Ana comprou uma geladeira em janeiro e, em junho, apareceu um defeito que não era visível na entrega. Até quando ela pode reclamar?",
  alternativas: [{ texto: "Noventa dias contados de quando o defeito ficou evidente.", certa: true }, { texto: "Trinta dias contados da entrega.", certa: false }, { texto: "Noventa dias contados da entrega.", certa: false }, { texto: "Trinta dias contados de quando o defeito ficou evidente.", certa: false }],
  justificativa: "Vício oculto em produto durável: noventa dias, contados de quando o defeito ficou evidenciado.",
});
const conf = (q, dificuldade) => Q.conferirItens([q], { formato: "mc", fonte: FONTE, dificuldade });
// Onda 2 (princípio 3): o código não julga o nível contando frases literais (isso derrubava boa questão que
// cobra raciocínio ou conhecimento além do material). O nível vai no pedido e a revisão da IA o confere.
for (const [regras, d] of [[[R1, R2], "dificil"], [[R2], "dificil"], [[R2, R2], "dificil"], [[R1, R2], "muito_dificil"], [[R2], "medio"], [[], "facil"]])
  ok(conf(questao(regras), d).aceitos.length === 1, `nível ${d} com ${regras.length} regra(s): o código não descarta por nível`);
ok(/1 sem as regras que o nível pede/.test(Q.resumoDescartesQ([{ tipo: "nivel", motivo: "x" }])), "resumo ainda sabe dizer descarte por nível (lotes antigos), sem afirmar que julgou o nível");
const so1 = { descartados: [{ tipo: "nivel", motivo: "x" }] };
ok(!/abaixo do nível/.test(Q.resumoDescartesQ(so1.descartados)), "o resumo não diz que a questão está «abaixo do nível»");
ok(/filtros de formato, repetição e extensão das alternativas/.test(Q.limiteChecagem(true)) && /não confirma o mérito, que a citação sustente o gabarito, a correção jurídica nem o nível pedido/.test(Q.limiteChecagem(true)) && /filtros de formato, repetição e extensão das alternativas/.test(Q.limiteChecagem(false)) && /não confirma o mérito, o gabarito, a correção jurídica nem o nível pedido/.test(Q.limiteChecagem(false)), "o limite da checagem descreve filtros aplicados e que mérito, gabarito, correção jurídica e nível não são confirmados");

// ---------- regressão: teste real com IA (etapa 3, lote L2 difícil, Q1) ----------
// A IA declarou duas regras do art. 26 do CDC, mas a segunda (início da contagem) já vinha no enunciado:
// a questão só exigia saber «trinta dias». Tem de ser barrada; as duas boas do mesmo teste, não.
const CDC26 = "Art. 26. O direito de reclamar pelos vícios aparentes ou de fácil constatação caduca em:\n" +
  "I - trinta dias, tratando-se de fornecimento de serviço e de produtos não duráveis;\n" +
  "II - noventa dias, tratando-se de fornecimento de serviço e de produtos duráveis.\n" +
  "§ 1º Inicia-se a contagem do prazo decadencial a partir da entrega efetiva do produto ou do término da execução dos serviços.\n" +
  "§ 2º Obstam a decadência:\n" +
  "§ 3º Tratando-se de vício oculto, o prazo decadencial inicia-se no momento em que ficar evidenciado o defeito.";
const real = (enunciado, regras, alts) => ({
  regras, trecho: regras.join(" "), enunciado,
  alternativas: alts.map((t, i) => ({ texto: t, certa: i === 0 })),
  justificativa: "Conforme o art. 26 do CDC.",
});
const FRACA = real(
  "Um consumidor adquiriu um produto não durável que apresentou um vício aparente logo no primeiro uso. Sabendo que a contagem do prazo decadencial inicia-se a partir da entrega efetiva do bem, qual é o prazo correto para o consumidor reclamar desse vício aparente?",
  ["O direito de reclamar pelos vícios aparentes ou de fácil constatação caduca em trinta dias, tratando-se de fornecimento de serviço e de produtos não duráveis",
   "Inicia-se a contagem do prazo decadencial a partir da entrega efetiva do produto ou do término da execução dos serviços."],
  ["Trinta dias a partir da entrega efetiva do produto", "Noventa dias a partir da entrega efetiva do produto", "Trinta dias a partir do momento em que o vício se tornou evidente", "Noventa dias a partir da data da compra"]);
const BOA1 = real(
  "Qual é o prazo decadencial aplicável ao fornecimento de produtos duráveis com vício oculto e qual é o marco inicial de sua contagem?",
  ["O direito de reclamar pelos vícios aparentes ou de fácil constatação caduca em: II - noventa dias, tratando-se de fornecimento de serviço e de produtos duráveis.",
   "Tratando-se de vício oculto, o prazo decadencial inicia-se no momento em que ficar evidenciado o defeito."],
  ["Noventa dias, contados do momento em que ficar evidenciado o defeito", "Noventa dias, contados da entrega efetiva do produto", "Trinta dias, contados do momento em que ficar evidenciado o defeito", "Trinta dias, contados da entrega efetiva do produto"]);
const BOA2 = { ...BOA1, enunciado: "Um consumidor adquiriu um produto durável que apresentou um vício que só se manifestou meses após a compra. Qual é o prazo para reclamar e quando ele começa a correr?" };
ok(Q.regraNoEnunciado(FRACA.regras[1], FRACA.enunciado), "regressão: a regra do início da contagem já está no enunciado da questão fraca");
ok(!Q.regraNoEnunciado(FRACA.regras[0], FRACA.enunciado), "regressão: a regra dos trinta dias não está (é o que a questão cobra)");
const rf = Q.conferirItens([FRACA], { formato: "mc", fonte: CDC26, dificuldade: "dificil" });
// Onda 2: a questão fraca já não é barrada por contagem; quem pega «resposta no enunciado» é a revisão da IA.
ok(rf.aceitos.length === 1, "a questão fraca do teste real passa a conferência mecânica (a revisão da IA julga o nível)", JSON.stringify(rf.descartados));
ok(Q.conferirItens([FRACA], { formato: "mc", fonte: CDC26, dificuldade: "medio" }).aceitos.length === 1, "a mesma questão passa no médio (uma regra basta)");
for (const [nome, q] of [["vício oculto (enunciado direto)", BOA1], ["vício oculto (caso)", BOA2]]) {
  const r = Q.conferirItens([q], { formato: "mc", fonte: CDC26, dificuldade: "dificil" });
  ok(r.aceitos.length === 1, "controle: a boa do teste real passa no difícil — " + nome, JSON.stringify(r.descartados));
}
// C/E: a afirmação repete a regra por natureza; a regra entregue no enunciado não se aplica.
const ce = { afirmacao: "Tratando-se de vício oculto, o prazo decadencial inicia-se no momento em que ficar evidenciado o defeito, e o prazo para produto durável é de noventa dias.", gabarito: "certo", trecho: BOA1.regras[1], justificativa: "Art. 26, II e § 3º.", regras: BOA1.regras };
{ const r = Q.conferirItens([ce], { formato: "ce", fonte: CDC26, dificuldade: "dificil" }); ok(r.aceitos.length === 1, "C/E difícil não é barrado por a afirmação repetir a regra", JSON.stringify(r.descartados)); }

// ---------- cópia de questão do material ----------
const PROVA = FONTE + "\n\nQuestão 3. Sobre o prazo para reclamar de vício aparente em produto não durável, assinale a alternativa correta.\n" +
  "a) O prazo é de trinta dias contados da entrega efetiva.\nb) O prazo é de noventa dias contados da entrega efetiva.\nc) O prazo é de cinco anos contados do conhecimento do dano.\nd) Não há prazo para reclamar de vício aparente.";
const copiada = {
  regras: ["O direito de reclamar pelos vícios aparentes caduca em trinta dias, tratando-se de produtos não duráveis"],
  trecho: "O direito de reclamar pelos vícios aparentes caduca em trinta dias, tratando-se de produtos não duráveis",
  enunciado: "Sobre o prazo para reclamar de vício aparente em produto não durável, assinale a alternativa correta.",
  alternativas: [{ texto: "O prazo é de trinta dias contados da entrega efetiva.", certa: true }, { texto: "O prazo é de noventa dias contados da entrega efetiva.", certa: false }, { texto: "O prazo é de cinco anos contados do conhecimento do dano.", certa: false }, { texto: "Não há prazo para reclamar de vício aparente.", certa: false }],
  justificativa: "Produto não durável: trinta dias.",
};
const rc = Q.conferirItens([copiada], { formato: "mc", fonte: PROVA, dificuldade: "facil" });
ok(!rc.aceitos.length && rc.descartados[0].tipo === "copia", "questão copiada do material: recusada: " + JSON.stringify(rc.descartados));
ok(/copiada de questão que já está no material/.test(Q.resumoDescartesQ(rc.descartados)), "o motivo aparece no resumo");
const nova = { ...copiada, enunciado: "Um consumidor percebe, no ato da entrega, que um alimento perecível veio estragado. Em quanto tempo caduca o direito de reclamar?" };
ok(Q.conferirItens([{ ...nova, alternativas: [{ texto: "Trinta dias.", certa: true }, { texto: "Noventa dias.", certa: false }, { texto: "Cinco anos.", certa: false }, { texto: "Um ano.", certa: false }] }], { formato: "mc", fonte: PROVA, dificuldade: "facil" }).aceitos.length === 1, "questão nova sobre a mesma teoria: aceita");
ok(!Q.copiaDoMaterial({ enunciado: "Assinale a correta sobre o prazo.", alternativas: ["a", "b", "c", "d"] }, PROVA), "enunciado curto não é tratado como cópia");

// ---------- normalização e variedade ----------
ok(NIVEL.normalizarDificuldade("facil") === "facil" && NIVEL.normalizarDificuldade("Fácil") === "facil", "normaliza fácil (código e rótulo)");
ok(NIVEL.normalizarDificuldade("medio") === "medio" && NIVEL.normalizarDificuldade("Médio") === "medio" && NIVEL.normalizarDificuldade("Média") === "medio", "normaliza médio e legado Média");
ok(NIVEL.normalizarDificuldade("dificil") === "dificil" && NIVEL.normalizarDificuldade("Difícil") === "dificil", "normaliza difícil (código e rótulo)");
ok(NIVEL.normalizarDificuldade("muito_dificil") === "muito_dificil", "chat mantém o nível muito difícil");
ok(NIVEL.normalizarDificuldade("  Muito difícil  ") === "muito_dificil" && NIVEL.normalizarDificuldade("muito-difícil") === "muito_dificil", "normaliza rótulo muito difícil com espaços e hífen");
ok(NIVEL.normalizarDificuldade("avancada") === "muito_dificil" && NIVEL.normalizarDificuldade("Avançada") === "muito_dificil", "mapeia preferência Avançada antiga para muito difícil");
ok(NIVEL.rotuloDificuldade("avancada") === "Muito difícil" && NIVEL.rotuloDificuldade("Média") === "Médio" && NIVEL.rotuloDificuldade("dificil") === "Difícil", "rotuloDificuldade devolve o rótulo canônico");
const f1 = IA.formasDoPedido(5, "medio", 0), f2 = IA.formasDoPedido(5, "medio", 1);
ok(f1.length === 5 && new Set(f1).size >= 3, "um lote médio mistura formas: " + f1);
ok(f1.join() !== f2.join(), "pedidos seguidos começam em formas diferentes");
ok(IA.formasDoPedido(5, "facil", 0).includes("incorreta") && !["medio", "dificil", "muito_dificil"].some((d) => IA.formasDoPedido(5, d, 0).includes("incorreta")), "«assinale a incorreta» só no fácil");
ok(IA.formasDoPedido(5, "dificil", 0).filter((f) => f === "caso").length >= 3, "difícil puxa para caso concreto");
ok(IA.formasDoPedido(5, "avancada", 0).join() === IA.formasDoPedido(5, "muito_dificil", 0).join(), "avancada usa as mesmas formas de muito_dificil");

// ---------- o pedido à IA ----------
const cfg = { iaProvider: "gemini", iaKey: "chave-falsa", iaModelo: "" };
let corpo = "";
globalThis.fetch = async (url, o) => {
  corpo = String(o && o.body);
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ questoes: [questao([R1, R2])] }) }] } }] }), { status: 200 });
};
const { fechar } = Q.abrirLote();
const out = await IA.gerarQuestoes(cfg, { texto: FONTE, contexto: "Consumidor", n: 1, dificuldade: "dificil", topico: "Vícios" });
fechar();
ok(out.length === 1, "difícil com duas regras passa pelo motor inteiro");
ok(out[0].geracao && out[0].geracao.nivelPedido === "dificil", "questão gerada preserva geracao.nivelPedido");
ok(/COMBINAR pontos diferentes/.test(corpo) && /Varie a forma das questões|Forma da questão|Siga EXATAMENTE esta modalidade|Modalidade da questão/.test(corpo) && !/"regras"/.test(corpo) && /alemDoMaterial/.test(corpo) && /"porque"/.test(corpo), "o pedido leva nível, forma/modalidade, o porquê de cada alternativa e alemDoMaterial, sem o campo regras");
ok(!/NÍVEL DE DIFICULDADE: DIFÍCIL\. Explore pegadinhas/.test(corpo), "o texto antigo de nível (pegadinhas) saiu das questões");

// Avançada legada não cai em médio no prompt: vai como MUITO DIFÍCIL e exige 3 regras
globalThis.fetch = async (url, o) => {
  corpo = String(o && o.body);
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ questoes: [questao([R1, R2, R3])] }) }] } }] }), { status: 200 });
};
const loteAv = Q.abrirLote();
const outAv = await IA.gerarQuestoes(cfg, { texto: FONTE, contexto: "Consumidor", n: 1, dificuldade: "avancada", topico: "Vícios" });
loteAv.fechar();
ok(outAv.length === 1 && outAv[0].geracao?.nivelPedido === "muito_dificil", "avancada legada normaliza para muito_dificil na geração");
ok(/ENCADEAR três ou mais pontos/.test(corpo) && !/NÍVEL MÉDIO/.test(corpo), "avancada legada pede MUITO DIFÍCIL no prompt (não cai em médio)");
ok(/ressalva cumulativa/.test(corpo) && /INEQUÍVOCA/.test(corpo) && /independentemente de/.test(corpo), "MC instrui negação inequívoca de ressalva cumulativa em alternativas e assertivas");

// C/E preserva geracao.nivelPedido (n: 2 garante 1 certo + 1 errado, sem depender do sorteio de cotasCE(1))
globalThis.fetch = async (url, o) => {
  corpo = String(o && o.body);
  return new Response(JSON.stringify({
    candidates: [{
      content: {
        parts: [{
          text: JSON.stringify({
            itens: [
              { regras: [R1, R2], trecho: R2, afirmacao: "Em produto durável com vício oculto, o prazo decadencial de noventa dias inicia-se no momento em que ficar evidenciado o defeito.", gabarito: "certo", justificativa: "Vício oculto em produto durável: noventa dias contados de quando ficar evidenciado o defeito." },
              { regras: [R1, R3], trecho: R3, afirmacao: "A garantia contratual substitui integralmente a garantia legal e dispensa termo escrito nos produtos duráveis.", gabarito: "errado", justificativa: "A garantia contratual é complementar à legal e será conferida mediante termo escrito." },
            ],
          }),
        }],
      },
    }],
  }), { status: 200 });
};
const loteCE = Q.abrirLote();
const outCE = await IA.gerarQuestoesCE(cfg, { texto: FONTE, contexto: "Consumidor", n: 2, dificuldade: "Difícil", topico: "Vícios" });
loteCE.fechar();
ok(outCE.length === 2 && outCE.filter((x) => x.certo).length === 1 && outCE.filter((x) => !x.certo).length === 1 && outCE.every((x) => x.geracao?.nivelPedido === "dificil"), "C/E normaliza e preserva geracao.nivelPedido em certo e errado");
ok(/ressalva cumulativa/.test(corpo) && /INEQUÍVOCA/.test(corpo), "C/E instrui negação inequívoca de ressalva cumulativa");

// gerarQuestoesSemFonte normaliza dificuldade legada ("avancada") no prompt e nos metadados
globalThis.fetch = async (url, o) => {
  if (/professor revisor/.test(String(o && o.body))) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ pareceres: [] }) }] } }] }), { status: 200 }); // Onda 4: revisão da IA no fim
  corpo = String(o && o.body);
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ questoes: [{ enunciado: "Qual distinção conceitual separa responsabilidade objetiva e subjetiva no direito civil?", alternativas: ["A objetiva dispensa culpa", "A objetiva exige dolo", "A subjetiva dispensa nexo", "Ambas dispensam dano"], correta: 0 }] }) }] } }] }), { status: 200 });
};
const loteSF = Q.abrirLote();
const outSF = await IA.gerarQuestoesSemFonte(cfg, { assunto: "Responsabilidade civil", n: 1, dificuldade: "avancada", formato: "mc" });
loteSF.fechar();
ok(outSF.questoes.length === 1 && outSF.questoes[0].geracao?.nivelPedido === "muito_dificil", "sem fonte normaliza avancada para muito_dificil nos metadados");
ok(/MUITO DIFÍCIL/.test(corpo) && !/Nível de dificuldade: MÉDIO/.test(corpo), "sem fonte com avancada pede MUITO DIFÍCIL no prompt (não cai em médio)");
ok(/ressalva cumulativa/.test(corpo) && /INEQUÍVOCA/.test(corpo), "sem fonte instrui negação inequívoca de ressalva cumulativa");

if (erros.length) { console.error("FALHAS:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("niveis-variedade: tudo certo.");

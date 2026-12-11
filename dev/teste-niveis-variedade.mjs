// Geração: escolha das partes pelo tópico, aviso das partes lidas, níveis pelo número de regras do
// conteúdo, cópia de questão do material e variedade de formas. Textos sintéticos, IA simulada.
// Uso: node dev/teste-niveis-variedade.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const mod = (x) => import(pathToFileURL(resolve(aqui, "..", "src", x)).href);
const P = await mod("partes-material.js"), Q = await mod("questoes-conferencia.js"), IA = await mod("ia-provider.js"), REL = await mod("relevancia.js");
const erros = []; const ok = (c, m) => { if (!c) erros.push(m); };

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
ok(conf(questao([R1, R2]), "dificil").aceitos.length === 1, "difícil com duas regras do conteúdo: aceita");
const so1 = conf(questao([R2]), "dificil");
ok(!so1.aceitos.length && so1.descartados[0].tipo === "nivel" && /combina 2 pontos/.test(so1.descartados[0].motivo), "difícil com uma regra só: abaixo do nível");
ok(conf(questao([R2, R2]), "dificil").descartados[0]?.tipo === "nivel", "difícil com a mesma regra duas vezes: abaixo do nível");
ok(conf(questao([R2]), "medio").aceitos.length === 1 && conf(questao([]), "facil").aceitos.length === 1, "fácil e médio não exigem combinação");
ok(conf(questao([R1, R2]), "muito_dificil").descartados[0]?.tipo === "nivel" && conf(questao([R1, R2, R3]), "muito_dificil").aceitos.length === 1, "muito difícil exige três");
ok(/1 abaixo do nível pedido/.test(Q.resumoDescartesQ(so1.descartados)), "o descarte por nível aparece no resumo");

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

// ---------- variedade de formas ----------
const f1 = IA.formasDoPedido(5, "medio", 0), f2 = IA.formasDoPedido(5, "medio", 1);
ok(f1.length === 5 && new Set(f1).size >= 3, "um lote médio mistura formas: " + f1);
ok(f1.join() !== f2.join(), "pedidos seguidos começam em formas diferentes");
ok(IA.formasDoPedido(5, "facil", 0).includes("incorreta") && !["medio", "dificil", "muito_dificil"].some((d) => IA.formasDoPedido(5, d, 0).includes("incorreta")), "«assinale a incorreta» só no fácil");
ok(IA.formasDoPedido(5, "dificil", 0).filter((f) => f === "caso").length >= 3, "difícil puxa para caso concreto");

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
ok(/COMBINAR DOIS pontos/.test(corpo) && /Forma da questão/.test(corpo) && /NÃO os copie/.test(corpo) && /"regras"/.test(corpo), "o pedido leva nível, forma, proibição de cópia e o campo regras");
ok(!/NÍVEL DE DIFICULDADE: DIFÍCIL\. Explore pegadinhas/.test(corpo), "o texto antigo de nível (pegadinhas) saiu das questões");

if (erros.length) { console.error("FALHAS:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("niveis-variedade: tudo certo.");

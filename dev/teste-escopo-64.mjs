// Frente 64 (escopo por tópico, anexos no chat, guia): testes sem app e sem IA.
// D-64a/D-64b seleção por tópico (Casos A, B e C); D-64d arquivo de texto de um item só dividido em trechos;
// D-64c orçamento único do chat (anexos, material e guia); D-64f guia fora de pergunta de direito, num
// conjunto de perguntas NOVO (escrito antes de rodar; não é o que montou a lista de palavras genéricas).
//
// Uso: node dev/teste-escopo-64.mjs
import { selecionarEscopoQuestoes } from "../src/selecao-escopo.js";
import { fatiarSecoes, selecionarTrechos } from "../src/fontes-multi.js";
import { ORCAMENTO_TRECHOS_CHAT, TETO_ANEXOS_COM_MATERIAL, custoTrecho, caberNoOrcamento, tetoDosAnexos, juntarAnexosEMaterial, trechosDoChat } from "../src/chat-orcamento.js";
import { buscarNoGuia } from "../src/guia.js";

let ok = 0, falhas = 0;
const t = (nome, cond, extra = "") => { if (cond) ok++; else { falhas++; console.log("  FALHOU:", nome, extra); } };

// ---- D-64a: Caso B (mais de 24 mil) — a apostila sintética da e2e-partes-material ------------------------
const SIL = ["ba", "ce", "di", "fo", "gu", "la", "me", "ni", "po", "ru", "sa", "te", "vi", "zo"];
const nome = (n) => { let x = n + 200, s = ""; while (x > 0) { s += SIL[x % 14]; x = Math.floor(x / 14); } return s + "ndra"; };
const frase = (i, j) => `O instituto ${nome(i * 40 + j)} exige ${nome(5000 + i * 40 + j)} e ${nome(9000 + i * 40 + j)}, salvo quando o contrato de ${nome(13000 + i)} dispõe de modo diverso.`;
const titulo = (i) => `${Math.floor(i / 10) + 1}.${(i % 10) + 1} Tema ${nome(13000 + i)}`;
const CORPO = Array.from({ length: 100 }, (_, i) => [titulo(i), ...Array.from({ length: 12 }, (_, j) => frase(i, j)), ...(i >= 60 && i <= 62 ? ["A usucapião aparece nesta seção."] : [])].join("\n")).join("\n\n");
{
  const s = selecionarEscopoQuestoes(CORPO, { topico: "Usucapião" });
  t("B com tópico: só as 3 seções do tópico", s.secoesUsadas === 3 && s.porTopico === true && (s.texto.match(/A usucapião aparece nesta seção/g) || []).length === 3, JSON.stringify({ u: s.secoesUsadas, p: s.porTopico }));
  t("B com tópico: nenhuma seção de fora (1.1 não entra)", !/\[Seção: 1\.1 Tema/.test(s.texto) && /\[Seção: 7\.1 Tema/.test(s.texto));
  t("B com tópico: na ordem do documento (7.1, 7.2, 7.3)", JSON.stringify(s.nomesSecoes.map((x) => x.split(" ")[0])) === '["7.1","7.2","7.3"]', JSON.stringify(s.nomesSecoes));
  const sem = selecionarEscopoQuestoes(CORPO, { limite: 24000 }); // régua fixa: o algoritmo, não o valor do app (60 mil desde a Onda 4)
  t("B sem tópico: preenche até o limite como antes", sem.secoesUsadas > 3 && sem.porTopico === false && sem.texto.length <= 24000, String(sem.secoesUsadas));
  const nenhum = selecionarEscopoQuestoes(CORPO, { topico: "Anticrese", limite: 24000 });
  t("B com tópico que nenhuma seção cita: preenche como sem tópico", nenhum.porTopico === false && nenhum.secoesUsadas === sem.secoesUsadas);
}
// ---- D-64b: Caso A (até 24 mil) com tópico -----------------------------------------------------------------
const CAP = (t, corpo) => `${t}\n${corpo}`;
const PEQ = [
  CAP("CAPÍTULO I Do Pagamento", "Art. 1. O pagamento deve ser feito no domicílio do devedor, salvo convenção em contrário. Art. 2. A quitação pode ser exigida pelo devedor que paga."),
  CAP("CAPÍTULO II Da Mora", "Art. 3. Considera-se em mora o devedor que não efetuar o pagamento no tempo, lugar e forma convencionados. Art. 4. Responde o devedor pelos prejuízos a que sua mora der causa."),
  CAP("CAPÍTULO III Da Cláusula Penal", "Art. 5. A cláusula penal pode ser estipulada conjuntamente com a obrigação. Art. 6. A penalidade deve ser reduzida equitativamente pelo juiz se a obrigação tiver sido cumprida em parte."),
].join("\n\n");
{
  const s = selecionarEscopoQuestoes(PEQ, { topico: "Cláusula penal" });
  t("A com tópico: só a seção da cláusula penal", s.modoCobertura === "capitulos" && s.secoesUsadas === 1 && s.porTopico === true && /Art\. 6\./.test(s.texto) && !/Art\. 1\./.test(s.texto), JSON.stringify({ m: s.modoCobertura, u: s.secoesUsadas }));
  const sem = selecionarEscopoQuestoes(PEQ, {});
  t("A sem tópico: inteiro, como antes", sem.modoCobertura === "inteiro" && sem.texto === PEQ.trim() && sem.porTopico === false);
  const nenhum = selecionarEscopoQuestoes(PEQ, { topico: "Usucapião" });
  t("A com tópico que nenhuma seção cita: inteiro", nenhum.modoCobertura === "inteiro" && nenhum.texto === PEQ.trim());
  const todos = selecionarEscopoQuestoes(PEQ, { topico: "devedor" });
  const nDev = PEQ.split("\n\n").filter((x) => /devedor/i.test(x)).length;
  t("A com tópico em todas as seções que o citam", todos.modoCobertura === (nDev === 3 ? "inteiro" : "capitulos"), `${nDev} seções · ${todos.modoCobertura}`);
  const umaSecao = selecionarEscopoQuestoes("Texto corrido sobre cláusula penal sem títulos. ".repeat(20), { topico: "Cláusula penal" });
  t("A sem seções reconhecíveis: inteiro", umaSecao.modoCobertura === "inteiro");
}
// ---- Caso C (sem títulos, mais de 24 mil): continua a amostra ----------------------------------------------
{
  const corrido = Array.from({ length: 400 }, (_, i) => `Frase corrida número ${i} sobre ${i % 50 === 7 ? "usucapião" : "temas gerais"} do direito civil.`).join(" ");
  const s = selecionarEscopoQuestoes(corrido.repeat(3), { topico: "Usucapião", limite: 24000 });
  t("C: continua amostra (escolherPartes)", s.modoCobertura === "amostra" && s.texto.length <= 24000);
}

// ---- D-64d: arquivo de texto de um item só --------------------------------------------------------------
const bloco = (i) => `Nota sintética ${i} sobre cláusula penal. O juiz pode reduzir a penalidade quando ela for manifestamente excessiva, e a redução é equitativa. Texto de apoio número ${i}.`;
const arquivo = (alvo) => { let s = "", i = 1; while (s.length < alvo) s += (s ? "\n\n" : "") + bloco(i++); return s; };
const secaoTxt = (txt) => [{ rotulo: "anexo.txt", itens: [{ ref: 1, texto: txt }], unidade: "texto" }];
{
  const t20 = arquivo(20000), tr = fatiarSecoes(secaoTxt(t20));
  t("D-64d: 20 mil vira vários trechos", tr.length > 5, String(tr.length));
  t("D-64d: nenhum trecho passa de 1,5 × o tamanho do trecho (3.000 desde a Onda 4)", tr.every((x) => x.texto.length <= 4500), String(Math.max(...tr.map((x) => x.texto.length))));
  const norm = (s) => s.replace(/\s+/g, " ").trim();
  t("D-64d: o texto continua literal e completo (só os espaços mudam)", norm(tr.map((x) => x.texto).join(" ")) === norm(t20));
  t("D-64d: rótulo com a parte", /^anexo\.txt \(parte 1 de \d+\)$/.test(tr[0].rotulo), tr[0].rotulo);
  const pf = (x) => [{ fonte: { id: "arq:x", titulo: "anexo.txt" }, trechos: fatiarSecoes(secaoTxt(x)) }];
  t("D-64d: chat (12 mil) acha trechos de um arquivo de 20 mil", selecionarTrechos(pf(t20), "Quando o juiz pode reduzir a cláusula penal?", 12000).escolhidos.length > 0);
  t("D-64d: geração (48 mil) acha trechos de um arquivo de 60 mil", selecionarTrechos(pf(arquivo(60000)), "", 48000).escolhidos.length > 0);
  const curto = fatiarSecoes(secaoTxt("Texto curto."));
  t("D-64d: item pequeno não muda", curto.length === 1 && curto[0].texto === "Texto curto." && curto[0].rotulo === "anexo.txt");
  const linhas = fatiarSecoes([{ rotulo: "dados.csv", unidade: "linhas", itens: [{ ref: 2, texto: "x".repeat(3000) }] }]);
  t("D-64d: planilha (linhas) não é dividida", linhas.length === 1 && linhas[0].texto.length === 3000);
}

// ---- D-64c: orçamento único do chat ---------------------------------------------------------------------
const tr = (n, tam, tipo = "material") => Array.from({ length: n }, (_, i) => ({ origem: `${tipo} ${i}`, trecho: "x".repeat(tam), tipo }));
const soma = (l) => l.reduce((a, x) => a + custoTrecho(x), 0);
{
  t("custo = trecho + origem + 10", custoTrecho({ origem: "abc", trecho: "12345" }) === 18);
  // Onda 3c (B13): pula o que não cabe e segue; a ordem continua a da relevância.
  { const r = caberNoOrcamento([{ origem: "", trecho: "a".repeat(90) }, { origem: "", trecho: "b".repeat(50) }, { origem: "", trecho: "c" }], 120); t("caberNoOrcamento pula o que não cabe e leva os seguintes que cabem (ordem preservada)", r.length === 2 && r[0].trecho[0] === "a" && r[1].trecho === "c"); }
  { const r = caberNoOrcamento([{ origem: "", trecho: "g".repeat(50000) }, ...tr(5, 1000)], ORCAMENTO_TRECHOS_CHAT); t("B13: trecho enorme no alto da lista não deixa os de baixo de fora", r.length === 5 && r.every((x) => x.trecho[0] === "x")); }
  const mat = tr(6, 1500), guia = tr(2, 600, "guia");
  t("teto dos anexos com material (24.000)", tetoDosAnexos(mat) === TETO_ANEXOS_COM_MATERIAL);
  t("teto dos anexos sem material: o orçamento inteiro (40.000)", tetoDosAnexos(guia) === ORCAMENTO_TRECHOS_CHAT && tetoDosAnexos([]) === ORCAMENTO_TRECHOS_CHAT);
  const anexos = tr(30, 1500, "anexo"); // Onda 3c: maior que o teto com material (24.000)
  const j = juntarAnexosEMaterial(anexos, [...mat, ...guia]);
  t("juntar: total cabe no orçamento único", soma(j) <= ORCAMENTO_TRECHOS_CHAT, String(soma(j)));
  t("juntar: anexos não passam do teto com material", soma(j.filter((x) => x.tipo === "anexo")) <= TETO_ANEXOS_COM_MATERIAL);
  t("juntar: o material entra no que sobra", j.some((x) => x.tipo === "material"));
  t("juntar: anexos primeiro", j.findIndex((x) => x.tipo !== "anexo") === j.filter((x) => x.tipo === "anexo").length);
  const so = juntarAnexosEMaterial(anexos, guia);
  t("juntar sem material: anexos usam até o orçamento inteiro", soma(so.filter((x) => x.tipo === "anexo")) > TETO_ANEXOS_COM_MATERIAL && soma(so) <= ORCAMENTO_TRECHOS_CHAT);
  const semApp = trechosDoChat(tr(6, 1500), guia, false), comApp = trechosDoChat(tr(6, 1500), guia, true);
  t("guia no orçamento: fora de pergunta sobre o app vem por último e não estoura", soma(semApp) <= ORCAMENTO_TRECHOS_CHAT && semApp.every((x, i, a) => x.tipo !== "guia" || a.slice(i).every((y) => y.tipo === "guia")), String(soma(semApp)));
  t("guia no orçamento: em pergunta sobre o app vem na frente", comApp[0].tipo === "guia" && soma(comApp) <= ORCAMENTO_TRECHOS_CHAT);
  t("juntar: o corte de segurança (48.000) nunca age (pedido ≤ 40.000)", soma(juntarAnexosEMaterial(tr(40, 1500, "anexo"), tr(40, 1500))) <= 40000);
}

// ---- D-64f/D-64g: guia, conjunto NOVO (critério fixado antes: direito 0/15) -----------------------------
const DIREITO = [
  "Qual o prazo para propor ação rescisória?", "Quando ocorre a decadência do direito de anular o negócio jurídico?",
  "O que é a teoria da imprevisão nos contratos?", "Onde se processa a ação de alimentos?", "Quem pode ser fiador em contrato de locação?",
  "Em que situações cabe a desconsideração da personalidade jurídica?", "Qual a diferença entre posse justa e posse de boa-fé?",
  "Pode o credor exigir a dívida antes do vencimento?", "Como se calcula a pena na tentativa?", "Quais são os efeitos da revelia no processo civil?",
  "O que é o princípio da insignificância?", "Quando a responsabilidade do Estado é objetiva?", "Em regra, quem arca com os honorários de sucumbência?",
  "Sobre o que versa a súmula vinculante 13?", "Qual o quórum para aprovar emenda constitucional?",
];
const APP = [
  "Como exporto meus resumos em PDF?", "Onde configuro a meta diária de estudo?", "Como trocar de concurso no app?", "Como marcar um trecho do material com cores?",
  "Onde ficam os flashcards que vencem hoje?", "Como faço um simulado cronometrado?", "Como ouvir a gravação de uma aula?", "Como conectar a chave do Gemini?",
  "Como adicionar um tópico ao edital?", "Onde vejo o mapa mental do resumo?", "Como restaurar um backup antigo?", "O que é o dossiê por tópico?",
];
{
  const dir = DIREITO.filter((q) => buscarNoGuia(q).length);
  const app = APP.filter((q) => buscarNoGuia(q).length);
  console.log(`  guia (conjunto novo): direito com guia ${dir.length}/${DIREITO.length}${dir.length ? " → " + dir.join(" | ") : ""} · app com guia ${app.length}/${APP.length}; sem guia: ${APP.filter((q) => !buscarNoGuia(q).length).join(" | ")}`);
  // Critério fixado ANTES de rodar: direito 0/15. Com a D-64f sozinha deu 3/15 («propor/ação», «súmula vinculante»,
  // «aprovar/constitucional»); a auditora aprovou a D-64g (e+c: 3 termos fora de pergunta sobre o app), que zera
  // o direito ao custo de recall de app, medido em 7/12 neste conjunto ANTES da decisão (pacote, §10).
  t("D-64f+g conjunto novo: nenhuma pergunta de direito puxa o guia", dir.length === 0);
  t("D-64g conjunto novo: 7 ou mais das 12 de app acham o guia (custo aceito)", app.length >= 7);
  // Os 2 casos da linha de base (logs/02 da frente): voltaram a não puxar o guia.
  t("D-64f: «E se a dívida… onde deve ser feito o pagamento?» sem guia", !buscarNoGuia("E se a dívida for a entrega de um imóvel? Em regra, onde deve ser feito o pagamento?").length);
  t("D-64f: «Em que casos a mora… interpelação?» sem guia", !buscarNoGuia("Em que casos a mora do devedor dispensa interpelação?").length);
  // Regressão da LISTA de genéricas sob a D-64g (escolhida para exercitar a entrada «onde»; não é do conjunto de
  // validação): sem «onde» na lista, esta pergunta de direito soma 3 termos com o guia e o puxa.
  t("D-64f: «Onde deve ser proposta a ação de cobrança da dívida?» sem guia", !buscarNoGuia("Onde deve ser proposta a ação de cobrança da dívida?").length);
}

console.log(`${ok} OK / ${falhas} falha(s)`);
if (falhas) process.exit(1);

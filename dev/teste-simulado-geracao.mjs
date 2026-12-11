// Testes unitários puros da Etapa 5: preparação/validação de questões revisadas
// (prepararQuestoesRevisadas) e atualização de cotas/filtros do simulado (aplicarInclusaoNoSimulado).
import { prepararQuestoesRevisadas, aplicarInclusaoNoSimulado } from "../src/simulado-inclusao.js";

const falhas = [];
const ok = (cond, msg) => { if (!cond) falhas.push(msg); };

const topicos = [
  { id: "t1", disciplinaId: "d1", nome: "Responsabilidade civil" },
  { id: "t2", disciplinaId: "d2", nome: "Crimes contra o patrimônio" },
];

// 1. prepararQuestoesRevisadas (MC): valida formato/gabarito, deduplica por ID, deriva disciplinaId e atualiza loteMeta.questoes
{
  const loteMeta = { pedidas: 3, questoes: 3, checagem: { formato: "verificado", citacaoNaFonte: "verificado" } };
  const cand1 = { id: "q1", enunciado: "Questão 1", alternativas: ["A1", "B1", "C1", "D1", "E1"], gabarito: 4, topicoId: "t2", geracao: { nivelPedido: "medio" }, _extra: true };
  const cand2 = { id: "q2", enunciado: "Questão 2", alternativas: ["A2", "B2", "C2", "D2"], gabarito: 1, topicoId: null, geracao: { nivelPedido: "medio" } };
  const candDup = { ...cand1 };
  const candJaExiste = { id: "q_ja", enunciado: "Já gravada", alternativas: ["A", "B", "C", "D"], gabarito: 0 };
  const candInvGab = { id: "q_inv1", enunciado: "Gabarito inválido", alternativas: ["A", "B"], gabarito: 5 };
  const candInvEnun = { id: "q_inv2", enunciado: "   ", alternativas: ["A", "B"], gabarito: 0 };

  const { validas, loteFinal } = prepararQuestoesRevisadas(
    [cand1, candDup, candJaExiste, candInvGab, candInvEnun, cand2],
    { formato: "mc", topicos, idsExistentes: new Set(["q_ja"]), loteMeta, geracaoId: "ger1", geracaoRotulo: "Simulado" }
  );
  ok(validas.length === 2, "aceita somente as 2 questões válidas e deduplicadas");
  ok(validas[0].id === "q1" && validas[0].disciplinaId === "d2" && validas[0].gabarito === 4 && validas[0].alternativas.length === 5 && !("_extra" in validas[0]),
    "deriva disciplinaId do novo topicoId (t2->d2), preserva 5 alternativas e limpa _extra");
  ok(validas[1].id === "q2" && validas[1].disciplinaId === null, "sem tópico deriva disciplinaId=null");
  ok(loteFinal.questoes === 2 && loteFinal.pedidas === 3 && validas[0].geracao.lote.questoes === 2 && validas[0].geracao.lote.pedidas === 3,
    "atualiza loteMeta.questoes para 2 mantendo pedidas=3");
}

// 2. prepararQuestoesRevisadas (C/E): converte certo/errado em gabarito 0/1 e rejeita sem gabarito
{
  const { validas } = prepararQuestoesRevisadas([
    { id: "ce1", enunciado: "Afirmação certa", certo: true, topicoId: "t1" },
    { id: "ce2", enunciado: "Afirmação errada", gabarito: 1, topicoId: "t2" },
    { id: "ce_inv", enunciado: "Sem gabarito" },
  ], { formato: "ce", topicos });
  ok(validas.length === 2 && validas[0].gabarito === 0 && validas[1].gabarito === 1 && validas[0].alternativas.join("/") === "Certo/Errado",
    "C/E normaliza gabarito 0/1 e alternativas Certo/Errado");
}

// 3. aplicarInclusaoNoSimulado: ajusta filtros incompatíveis, recalcula disponibilidade e respeita teto
{
  const st = {
    topicos,
    questoes: [
      { id: "q1", formato: "mc", topicoId: "t2", fonte: { tipo: "documento", id: "doc2" } },
      { id: "q2", formato: "mc", topicoId: null, fonte: { tipo: "documento", id: "doc2" } },
    ],
  };
  const cfg = { status: "errei", material: "doc_antigo", topico: "t1", prova: "prov1", cotas: { d2: 1 } };
  const r = aplicarInclusaoNoSimulado(cfg, st.questoes, st, "mc");
  ok(cfg.prova === "" && cfg.status === "fracos" && cfg.material === "" && cfg.topico === "",
    "ajusta filtros incompatíveis (prova, status errei->fracos, material e tópico)");
  ok(r.avisos.length >= 3, "retorna avisos explícitos dos ajustes");
  ok(cfg.cotas.d2 === 1 && cfg.cotas.sem === 1, "limita cota de d2 ao disponível real (1) e soma cota em sem (1)");

  const cfgAc = { status: "acertei", material: "", topico: "", prova: "", cotas: {} };
  const rAc = aplicarInclusaoNoSimulado(cfgAc, [st.questoes[0]], st, "mc");
  ok(cfgAc.status === "todas" && cfgAc.cotas.d2 === 1 && rAc.adicionadas === 1, "ajusta status acertei->todas e soma cota");
}

// 4. prepararQuestoesRevisadas (MC): alternativas vazias após edição remapeiam o gabarito sem deslocar e rejeitam se a correta ficar vazia
{
  const { validas } = prepararQuestoesRevisadas([
    { id: "q_lacuna", enunciado: "Lacuna antes da correta", alternativas: ["", "Errada 1", "   ", "Correta real", "Errada 2"], gabarito: 3, topicoId: "t1" },
    { id: "q_correta_vazia", enunciado: "Correta apagada", alternativas: ["A", "   ", "C"], gabarito: 1, topicoId: "t1" },
  ], { formato: "mc", topicos });
  ok(validas.length === 1, "rejeita questão cuja alternativa marcada como correta ficou vazia");
  ok(validas[0].id === "q_lacuna" && validas[0].alternativas.length === 3 && validas[0].gabarito === 1 && validas[0].alternativas[validas[0].gabarito] === "Correta real",
    "remapeia gabarito após remover alternativas vazias anteriores (índice 3 -> 1, apontando para Correta real)");
}

// 5. aplicarInclusaoNoSimulado: lote misto (tópicos/materiais diferentes) limpa filtro para não deixar questões aprovadas de fora e retorna adicionadas reais
{
  const qA = { id: "qm1", formato: "mc", topicoId: "t1", fonte: { tipo: "documento", id: "doc1" } };
  const qB = { id: "qm2", formato: "mc", topicoId: "t2", fonte: { tipo: "documento", id: "doc2" } };
  const stMisto = { topicos, questoes: [qA, qB] };
  const cfgMisto = { status: "todas", material: "doc1", topico: "t1", prova: "", cotas: {} };
  const rMisto = aplicarInclusaoNoSimulado(cfgMisto, [qA, qB], stMisto, "mc");
  ok(cfgMisto.material === "" && cfgMisto.topico === "", "lote misto limpa filtros de material e tópico quando qualquer questão diverge");
  ok(cfgMisto.cotas.d1 === 1 && cfgMisto.cotas.d2 === 1 && rMisto.adicionadas === 2, "soma cotas nas duas disciplinas e reporta adicionadas=2");
  ok(rMisto.avisos.some((a) => /material/.test(a)) && rMisto.avisos.some((a) => /tópico/.test(a)), "registra avisos de ajuste de material e tópico");

  // Quando composição externa não expõe uma das disciplinas, adicionadas reflete apenas o que realmente entrou
  const cfgRestrito = { status: "todas", material: "", topico: "", prova: "", cotas: { d1: 1 } };
  const rRestrito = aplicarInclusaoNoSimulado(cfgRestrito, [qA, qB], stMisto, "mc", { composicaoFn: () => [{ key: "d1", disp: 1 }] });
  ok(cfgRestrito.cotas.d1 === 1 && !cfgRestrito.cotas.d2 && rRestrito.adicionadas === 0,
    "adicionadas reflete exatamente o incremento efetivo nas cotas disponíveis (0 quando já no teto/fora da composição)");
}

if (falhas.length) {
  console.error("FALHAS:\n" + falhas.map((f) => "  - " + f).join("\n"));
  process.exit(1);
}
console.log("OK: simulado-geracao");

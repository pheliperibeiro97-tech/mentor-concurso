// Testes unitários da Segunda Chamada Revisora por Lote (Resolução às Cegas — heurística):
// vínculo _parteIdx sobrevivendo a { ...q }/dedup/consolidarLote e removido antes de gravar,
// orçamento determinístico total (system + esquema + partes + questões), pareceres omissos/duplicados/
// fora do lote -> nao_revisada, substituição preservando modalidade (MC) e gabarito + modalidade (C/E),
// degradação graciosa em 503 e contagem em MAX_CHAMADAS_POR_LOTE.
import * as R from "../src/revisao-cega.js";
import * as Q from "../src/questoes-conferencia.js";
import * as IA from "../src/ia-provider.js";

const falhas = [];
const ok = (cond, msg) => { if (!cond) falhas.push(msg); };

const P0 = "PARTE ZERO CDC: O direito de reclamar pelos vícios aparentes caduca em noventa dias para produtos duráveis. A reclamação comprovadamente formulada obsta a decadência.";
const P1 = "PARTE UM CIVIL: Prescreve em três anos a pretensão de reparação civil. A interrupção da prescrição somente poderá ocorrer uma vez.";

const mkMC = (id, gab, mod, parteIdx) => ({
  enunciado: `Enunciado ${id}: qual é a regra aplicável ao prazo no caso concreto?`,
  alternativas: ["Alternativa A", "Alternativa B", "Alternativa C", "Alternativa D"],
  gabarito: gab,
  justificativa: "JUSTIFICATIVA_SECRETA_NAO_ENVIAR",
  _parteIdx: parteIdx,
  geracao: { nivelPedido: "dificil", modalidadePedido: mod, checagem: Q.checagemFeita(true, { modalidadePedido: mod }) },
});

const mkCE = (id, certo, mod, parteIdx) => ({
  afirmacao: `Afirmação ${id} sobre o prazo aplicável.`,
  enunciado: `Afirmação ${id} sobre o prazo aplicável.`,
  certo,
  gabarito: certo ? 0 : 1,
  justificativa: "JUSTIFICATIVA_SECRETA_NAO_ENVIAR",
  _parteIdx: parteIdx,
  geracao: { nivelPedido: "medio", modalidadePedido: mod, checagem: Q.checagemFeita(true, { modalidadePedido: mod }) },
});

// 1. _parteIdx enumerável sobrevive a { ...q }, tirarRepetidos e consolidarLote, e sai em limparTransitoriosRevisao
const raw = [mkMC("A", 0, "caso", 0), mkMC("B", 1, "lei_seca", 1), mkMC("C", 2, "caso", 0)];
const clonados = raw.map((q) => ({ ...q, formato: "mc" }));
const unicos = Q.tirarRepetidos(clonados).aceitos;
const cons = Q.consolidarLote(unicos, { formato: "mc", n: 2 });
ok(cons.aceitos[0]._parteIdx === 0 && cons.aceitos[1]._parteIdx === 1 && cons.extras[0]._parteIdx === 0,
  "_parteIdx sobrevive a { ...q }, tirarRepetidos e consolidarLote (inclusive nas extras)");
ok(!("_parteIdx" in R.limparTransitoriosRevisao(cons.aceitos[0])),
  "limparTransitoriosRevisao remove _parteIdx antes de persistir");

// 2. montarPayloadRevisaoCega: sem gabarito/justificativa/nivelPedido/banca e teto total determinístico
const pay = R.montarPayloadRevisaoCega(cons.aceitos, cons.extras, [P0, P1], { formato: "mc" });
ok(pay.enviadas.length === 3 && pay.omitidas.length === 0, "todas as 3 questões couberam no payload padrão");
ok(!/JUSTIFICATIVA_SECRETA_NAO_ENVIAR|nivelPedido|"gabarito"|FGV|CEBRASPE|VUNESP/i.test(pay.user + pay.system),
  "payload da revisora não envia gabarito, justificativa, nível nem banca (D5)");
ok(pay.user.includes("[PARTE 0]") && pay.user.includes("[PARTE 1]") && pay.enviadas[1].parteIdx === 1,
  "payload inclui as partes exatas vinculadas a cada questão");

// Orçamento total apertado (cobre system + esquema + 1 parte + 1 questão, mas não a 2ª parte): zero truncamento silencioso
const tetoApertado = pay.system.length + JSON.stringify(pay.esquema).length + 600;
const payCurto = R.montarPayloadRevisaoCega(cons.aceitos, cons.extras, [P0, P1], { formato: "mc", tetoChars: tetoApertado });
ok(payCurto.totalChars <= tetoApertado && payCurto.omitidas.length >= 1,
  `tetoChars determinístico respeitado (${payCurto.totalChars} <= ${tetoApertado}) e excedentes vão para omitidas (${payCurto.omitidas.length})`);
ok(payCurto.enviadas.every((e) => payCurto.user.includes(e.fonteTexto)),
  "nenhuma parte incluída no payload é truncada silenciosamente");

// 3. classificarRevisaoCega: omitido, duplicado, fora do lote e inválido -> SEMPRE nao_revisada
const env3 = pay.enviadas;
const clsDef = R.classificarRevisaoCega(env3, [
  { idx: 0, resposta: 0, trechoProva: "", problema: "nenhum", motivo: "" },
  { idx: 0, resposta: 0, trechoProva: "", problema: "nenhum", motivo: "" }, // duplicado -> nao_revisada!
  { idx: 99, resposta: 0, trechoProva: "", problema: "nenhum", motivo: "" }, // fora do lote -> ignorado
  { idx: 2, resposta: 9, trechoProva: "", problema: "nenhum", motivo: "" }, // resposta inválida -> nao_revisada!
  // idx 1 omitido -> nao_revisada!
], "mc");
ok(clsDef.get(0).status === "nao_revisada" && clsDef.get(1).status === "nao_revisada" && clsDef.get(2).status === "nao_revisada",
  "índices duplicados, omitidos ou com resposta inválida viram SEMPRE nao_revisada (nunca concordou)");

// 3b. Validação defensiva: campo `problema` ausente/inválido ou `trechoProva` vazio/não literal NUNCA vira concordou
const clsIncomp = R.classificarRevisaoCega(env3, [
  { idx: 0, resposta: 0, trechoProva: "caduca em noventa dias para produtos duráveis", motivo: "" }, // problema ausente -> nao_revisada
  { idx: 1, resposta: 1, trechoProva: "Prescreve em três anos a pretensão de reparação civil.", problema: "inventado", motivo: "" }, // problema inválido -> nao_revisada
  { idx: 2, resposta: 2, trechoProva: "", problema: "nenhum", motivo: "" }, // trechoProva vazio -> nao_revisada
], "mc");
ok(clsIncomp.get(0).status === "nao_revisada" && clsIncomp.get(1).status === "nao_revisada" && clsIncomp.get(2).status === "nao_revisada",
  "problema ausente/inválido ou trechoProva vazio em resposta concordante vira SEMPRE nao_revisada");

const clsTrechoFalso = R.classificarRevisaoCega(env3, [
  { idx: 0, resposta: 0, trechoProva: "Trecho inventado que não existe na parte zero da fonte.", problema: "nenhum", motivo: "" },
  { idx: 1, resposta: 1, trechoProva: "caduca em noventa dias para produtos duráveis", problema: "nenhum", motivo: "" }, // trecho da P0 para questão da P1
  { idx: 2, resposta: 2, trechoProva: "caduca em noventa dias para produtos duráveis", problema: "nenhum", motivo: "" }, // único literal na parte exata -> concordou
], "mc");
ok(clsTrechoFalso.get(0).status === "nao_revisada" && clsTrechoFalso.get(1).status === "nao_revisada" && clsTrechoFalso.get(2).status === "concordou",
  "trechoProva não literal ou de outra parte impede concordou (vira nao_revisada); só trecho literal da própria parte vira concordou");

// 3c. Validação defensiva de `motivo`: ausente ou não string -> nao_revisada; string vazia com problema='nenhum' -> concordou
const clsMotivo = R.classificarRevisaoCega(env3, [
  { idx: 0, resposta: 0, trechoProva: "caduca em noventa dias para produtos duráveis", problema: "nenhum" }, // motivo ausente -> nao_revisada
  { idx: 1, resposta: 1, trechoProva: "Prescreve em três anos a pretensão de reparação civil.", problema: "nenhum", motivo: null }, // motivo não string -> nao_revisada
  { idx: 2, resposta: 2, trechoProva: "caduca em noventa dias para produtos duráveis", problema: "nenhum", motivo: "" }, // motivo string vazia com problema='nenhum' -> concordou
], "mc");
ok(clsMotivo.get(0).status === "nao_revisada" && clsMotivo.get(1).status === "nao_revisada" && clsMotivo.get(2).status === "concordou",
  "motivo ausente ou não string vira nao_revisada; string vazia com problema='nenhum' e trecho literal vira concordou");

// 3d. Validação estrita de tipos: idx: null/string/false, resposta: null/string/false e trechoProva não string -> nao_revisada
const clsTipos = R.classificarRevisaoCega(env3, [
  { idx: null, resposta: 0, trechoProva: "caduca em noventa dias para produtos duráveis", problema: "nenhum", motivo: "" }, // idx null NÃO pode virar 0
  { idx: "0", resposta: 0, trechoProva: "caduca em noventa dias para produtos duráveis", problema: "nenhum", motivo: "" }, // idx string NÃO pode virar 0
  { idx: 1, resposta: null, trechoProva: "Prescreve em três anos a pretensão de reparação civil.", problema: "nenhum", motivo: "" }, // resposta null NÃO pode virar 0
  { idx: 2, resposta: 2, trechoProva: 12345, problema: "nenhum", motivo: "" }, // trechoProva não string -> nao_revisada
], "mc");
ok(clsTipos.get(0).status === "nao_revisada" && clsTipos.get(1).status === "nao_revisada" && clsTipos.get(2).status === "nao_revisada",
  "idx null/string, resposta null e trechoProva não string viram SEMPRE nao_revisada");

const clsTipos2 = R.classificarRevisaoCega(env3, [
  { idx: 0, resposta: false, trechoProva: "caduca em noventa dias para produtos duráveis", problema: "nenhum", motivo: "" }, // resposta boolean -> nao_revisada
  { idx: 1, resposta: "1", trechoProva: "Prescreve em três anos a pretensão de reparação civil.", problema: "nenhum", motivo: "" }, // resposta string -> nao_revisada
  { idx: 2, resposta: 2, trechoProva: null, problema: "nenhum", motivo: "" }, // trechoProva null -> nao_revisada
], "mc");
ok(clsTipos2.get(0).status === "nao_revisada" && clsTipos2.get(1).status === "nao_revisada" && clsTipos2.get(2).status === "nao_revisada",
  "resposta boolean/string e trechoProva null viram SEMPRE nao_revisada");

// Divergência com trecho da PARTE ERRADA não vira sinal_divergencia; com trecho da PARTE CERTA vira sinal_divergencia
const clsParte = R.classificarRevisaoCega(env3, [
  { idx: 0, resposta: 2, trechoProva: "Prescreve em três anos a pretensão de reparação civil.", problema: "nenhum", motivo: "citou P1 para questão da P0" },
  { idx: 1, resposta: 3, trechoProva: "Prescreve em três anos a pretensão de reparação civil.", problema: "nenhum", motivo: "citou P1 para questão da P1" },
  { idx: 2, resposta: 2, trechoProva: "caduca em noventa dias para produtos duráveis", problema: "nenhum", motivo: "" },
], "mc");
ok(clsParte.get(0).status === "sinal_atencao", "trecho de outra parte não dispara sinal_divergencia");
ok(clsParte.get(1).status === "sinal_divergencia", "divergência com trecho literal na parte exata da questão dispara sinal_divergencia");
ok(clsParte.get(2).status === "concordou", "concordância sem problema retorna concordou");

// 4. aplicarRevisaoCega (MC): preserva modalidade na substituição; extra de outra modalidade NÃO substitui
const tMC = [mkMC("T0", 0, "caso", 0), mkMC("T1", 1, "lei_seca", 1)];
const eMC = [mkMC("E_OUTRA_MOD", 0, "comparativa", 0), mkMC("E_MESMA_MOD", 0, "caso", 0)];
const payMC = R.montarPayloadRevisaoCega(tMC, eMC, [P0, P1], { formato: "mc" });
const clsMC = R.classificarRevisaoCega(payMC.enviadas, [
  { idx: 0, resposta: 2, trechoProva: "caduca em noventa dias para produtos duráveis", problema: "nenhum", motivo: "div T0" },
  { idx: 1, resposta: 3, trechoProva: "Prescreve em três anos a pretensão de reparação civil.", problema: "nenhum", motivo: "div T1" },
  { idx: 2, resposta: 0, trechoProva: "caduca em noventa dias para produtos duráveis", problema: "nenhum", motivo: "" }, // E_OUTRA_MOD (comparativa)
  { idx: 3, resposta: 0, trechoProva: "caduca em noventa dias para produtos duráveis", problema: "nenhum", motivo: "" }, // E_MESMA_MOD (caso)
], "mc");
const apMC = R.aplicarRevisaoCega(tMC, eMC, { enviadas: payMC.enviadas, omitidas: [], classificacoes: clsMC, formato: "mc" });
ok(apMC.titulares[0].enunciado.includes("E_MESMA_MOD") && apMC.titulares[0].geracao.modalidadePedido === "caso",
  "MC substitui titular por extra concordou da MESMA modalidade (pula extra de outra modalidade)");
ok(apMC.titulares[1].enunciado.includes("T1") && apMC.titulares[1].geracao.revisaoCega.status === "sinalizada",
  "MC sem extra da mesma modalidade mantém titular como sinalizada (não quebra plano nem descarta)");
ok(apMC.resumo.chamadaExecutada === true && apMC.resumo.executada === true && apMC.resumo.escopoContagem === "todos_candidatos"
  && apMC.resumo.revisadas === 3 && apMC.resumo.substituidas === 1 && apMC.resumo.sinalizadas === 1 && apMC.resumo.naoRevisadas === 0
  && apMC.resumo.titulares.revisadas === 2 && apMC.resumo.extras.revisadas === 1,
  "resumo contabiliza todos os candidatos (titulares + extras remanescentes) com recorte explícito: " + JSON.stringify(apMC.resumo));

// 4b. Chamada executada sem parecer válido para titulares vs com extra válida vs sem nenhum parecer válido
const clsSoExtra = R.classificarRevisaoCega(payMC.enviadas, [
  { idx: 0, resposta: 0, trechoProva: "", problema: "nenhum", motivo: "" }, // titular sem trecho -> nao_revisada
  { idx: 1, resposta: 1, trechoProva: "", problema: "nenhum", motivo: "" }, // titular sem trecho -> nao_revisada
  { idx: 2, resposta: 0, trechoProva: "caduca em noventa dias para produtos duráveis", problema: "nenhum", motivo: "" }, // extra válida -> concordou
  { idx: 3, resposta: 0, trechoProva: "", problema: "nenhum", motivo: "" }, // extra sem trecho -> nao_revisada
], "mc");
const apSoExtra = R.aplicarRevisaoCega(tMC, eMC, { enviadas: payMC.enviadas, omitidas: [], classificacoes: clsSoExtra, formato: "mc", executada: true });
ok(apSoExtra.resumo.chamadaExecutada === true && apSoExtra.resumo.executada === true && apSoExtra.resumo.pareceresValidos === 1
  && apSoExtra.resumo.revisadas === 1 && apSoExtra.resumo.naoRevisadas === 3 && apSoExtra.resumo.parcial === true
  && apSoExtra.resumo.titulares.naoRevisadas === 2 && apSoExtra.resumo.extras.revisadas === 1,
  "quando só extra tem parecer válido, chamadaExecutada=true e resumo conta titulares e extras corretamente: " + JSON.stringify(apSoExtra.resumo));

const clsNenhumValido = R.classificarRevisaoCega(payMC.enviadas, [
  { idx: 0, resposta: 0, trechoProva: "", motivo: "" },
  { idx: 1, resposta: 1, trechoProva: "", motivo: "" },
], "mc");
const apNenhum = R.aplicarRevisaoCega(tMC, [], { enviadas: payMC.enviadas.slice(0, 2), omitidas: [], classificacoes: clsNenhumValido, formato: "mc", executada: true });
ok(apNenhum.resumo.chamadaExecutada === true && apNenhum.resumo.executada === true && apNenhum.resumo.pareceresValidos === 0
  && apNenhum.resumo.revisadas === 0 && apNenhum.resumo.naoRevisadas === 2 && apNenhum.resumo.parcial === false,
  "chamada executada com 0 pareceres válidos distingue chamadaExecutada=true de pareceresValidos=0: " + JSON.stringify(apNenhum.resumo));
const txtNenhum = Q.resumoRevisaoCegaLote(apNenhum.resumo);
ok(/executada sem pareceres válidos/.test(txtNenhum) && /não comprova correção jurídica/.test(txtNenhum),
  "resumoRevisaoCegaLote diferencia chamada executada sem pareceres válidos de não executada: " + txtNenhum);
ok(apMC.titulares.every((q) => !("_parteIdx" in q) && q.geracao.checagem.merito === "não verificado"),
  "questões finais não guardam _parteIdx e mantêm merito='não verificado'");

// 5. aplicarRevisaoCega (C/E): preserva TANTO gabarito quanto modalidade
const tCE = [mkCE("TC0", true, "caso", 0), mkCE("TC1", false, "lei_seca", 1)];
const eCE = [
  mkCE("EC_GAB_ERRADO", false, "caso", 0), // mesma modalidade mas gabarito oposto -> NÃO pode substituir TC0
  mkCE("EC_MOD_ERRADA", true, "lei_seca", 0), // mesmo gabarito mas outra modalidade -> NÃO pode substituir TC0
  mkCE("EC_PERFEITA", true, "caso", 0), // mesmo gabarito E mesma modalidade -> PODE substituir TC0
];
const payCE = R.montarPayloadRevisaoCega(tCE, eCE, [P0, P1], { formato: "ce" });
const clsCE = R.classificarRevisaoCega(payCE.enviadas, [
  { idx: 0, gabaritoCE: "errado", trechoProva: "caduca em noventa dias para produtos duráveis", problema: "nenhum", motivo: "div TC0" },
  { idx: 1, gabaritoCE: "errado", trechoProva: "Prescreve em três anos a pretensão de reparação civil.", problema: "nenhum", motivo: "" },
  { idx: 2, gabaritoCE: "errado", trechoProva: "caduca em noventa dias para produtos duráveis", problema: "nenhum", motivo: "" },
  { idx: 3, gabaritoCE: "certo", trechoProva: "caduca em noventa dias para produtos duráveis", problema: "nenhum", motivo: "" },
  { idx: 4, gabaritoCE: "certo", trechoProva: "caduca em noventa dias para produtos duráveis", problema: "nenhum", motivo: "" },
], "ce");
const apCE = R.aplicarRevisaoCega(tCE, eCE, { enviadas: payCE.enviadas, omitidas: [], classificacoes: clsCE, formato: "ce" });
ok(apCE.titulares[0].afirmacao.includes("EC_PERFEITA") && apCE.titulares[0].certo === true && apCE.titulares[0].geracao.modalidadePedido === "caso",
  "C/E só substitui por extra concordou que preserva TANTO o gabarito quanto a modalidade");

// 6. IA.revisarLoteCego: conta no teto MAX_CHAMADAS_POR_LOTE e degrada graciosamente em 503
const cfg = { iaProvider: "gemini", iaKey: "chave-teste", iaModelo: "gemini-3.1-flash-lite" };
let calls = 0;
globalThis.fetch = async () => {
  calls++;
  return new Response(JSON.stringify({ error: { code: 503, message: "high demand" } }), { status: 503 });
};
const l503 = Q.abrirLote();
const r503 = await IA.revisarLoteCego(cfg, { titulares: tMC, extras: [], partes: [P0, P1], formato: "mc" });
const chTotalApos503 = Q.loteAtual().chamadasTotal;
l503.fechar();
ok(chTotalApos503 === 1 && !r503.resumo.executada && r503.titulares.length === 2 && r503.titulares.every((q) => q.geracao.revisaoCega.status === "nao_revisada"),
  "falha 503 na revisora conta chamada no lote e preserva todas as questões como nao_revisada");

// Teto global já atingido -> não chama fetch
calls = 0;
const lTeto = Q.abrirLote();
Q.loteAtual().chamadasTotal = Q.MAX_CHAMADAS_POR_LOTE;
const rTeto = await IA.revisarLoteCego(cfg, { titulares: tMC, extras: [], partes: [P0, P1], formato: "mc" });
lTeto.fechar();
ok(calls === 0 && !rTeto.resumo.executada && /limite de chamadas/.test(rTeto.resumo.motivo),
  "quando MAX_CHAMADAS_POR_LOTE já foi atingido, revisora não dispara nova chamada");

// 6b. HTTP 200 sem campo `pareceres` e HTTP 200 com `pareceres: []` -> chamadaExecutada=true e pareceresValidos=0
globalThis.fetch = async () => new Response(JSON.stringify({
  candidates: [{ content: { parts: [{ text: JSON.stringify({}) }] } }],
}), { status: 200 });
const lSemCampo = Q.abrirLote();
const rSemCampo = await IA.revisarLoteCego(cfg, { titulares: tMC, extras: [], partes: [P0, P1], formato: "mc" });
lSemCampo.fechar();
ok(rSemCampo.resumo.chamadaExecutada === true && rSemCampo.resumo.executada === true && rSemCampo.resumo.pareceresValidos === 0
  && rSemCampo.titulares.every((q) => q.geracao.revisaoCega.status === "nao_revisada"),
  "HTTP 200 sem campo pareceres marca chamadaExecutada=true, pareceresValidos=0 e questões como nao_revisada");

globalThis.fetch = async () => new Response(JSON.stringify({
  candidates: [{ content: { parts: [{ text: JSON.stringify({ pareceres: [] }) }] } }],
}), { status: 200 });
const lVazio = Q.abrirLote();
const rVazio = await IA.revisarLoteCego(cfg, { titulares: tMC, extras: [], partes: [P0, P1], formato: "mc" });
lVazio.fechar();
ok(rVazio.resumo.chamadaExecutada === true && rVazio.resumo.executada === true && rVazio.resumo.pareceresValidos === 0
  && rVazio.titulares.every((q) => q.geracao.revisaoCega.status === "nao_revisada"),
  "HTTP 200 com pareceres: [] marca chamadaExecutada=true, pareceresValidos=0 e questões como nao_revisada");

// 7. detalheLote inclui texto honesto de revisão cruzada heurística
const det = Q.detalheLote({ pedidosIA: 2, ms: 3000, usd: 0.002, revisaoCega: apMC.resumo });
ok(/Revisão cruzada heurística/.test(det) && /1 substituída/.test(det) && /1 sinalizada/.test(det) && /não comprova correção jurídica/.test(det),
  "detalheLote informa revisão cruzada heurística de forma honesta: " + det);

if (falhas.length) {
  console.error("FALHAS:\n" + falhas.map((f) => "  - " + f).join("\n"));
  process.exit(1);
}
console.log("OK: revisao-cega");

// Teste do ORQUESTRADOR DE COTA (frente 70, Onda 1): src/ia-cota.js e o caminho único do Gemini em
// src/ia-provider.js (executarGemini). Rede simulada: nenhum pedido sai da máquina.
// Cenários do princípio 6: uma chave só, duas chaves, minuto × dia × pesquisa, 404, 5xx, chave
// recusada, cancelamento, prioridade, virada do dia no Pacífico.
// Uso: node dev/teste-ia-cota.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

const aqui = dirname(fileURLToPath(import.meta.url));
// localStorage de mentira (o orquestrador lembra o que está esgotado por aparelho).
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };

const C = await import(pathToFileURL(resolve(aqui, "..", "src/ia-cota.js")).href);
const P = await import(pathToFileURL(resolve(aqui, "..", "src/ia-provider.js")).href);
const erros = [];
let total = 0;
const ok = (c, msg) => { total++; if (!c) erros.push(msg); };

// ---------------------------------------------------------------- partes puras
ok(C.atrasoEmMs("59.261634134s") === 59262, "retryDelay em ms");
const QF = (quotaId) => ({ "@type": "type.googleapis.com/google.rpc.QuotaFailure", violations: [{ quotaId, quotaMetric: "generativelanguage.googleapis.com/generate_content_free_tier_requests" }] });
const RI = (d) => ({ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: d });
const HELP = { "@type": "type.googleapis.com/google.rpc.Help", links: [] };
let c = C.classificar429([HELP, QF("GenerateRequestsPerMinutePerProjectPerModel-FreeTier"), RI("59s")]);
ok(c.tipo === "minuto" && c.atrasoMs === 59000, "429 por minuto (o formato real da Onda 0): " + JSON.stringify(c));
c = C.classificar429([HELP, QF("GenerateRequestsPerDayPerProjectPerModel-FreeTier")]);
ok(c.tipo === "dia", "429 do dia: " + JSON.stringify(c));
c = C.classificar429([HELP], { comPesquisa: true });
ok(c.tipo === "pesquisa", "429 da pesquisa (só Help, com a ferramenta de busca): " + JSON.stringify(c));
c = C.classificar429([HELP], { comPesquisa: false, mensagem: "Please retry in 12.5s." });
ok(c.tipo === "minuto" && c.atrasoMs === 12500, "429 sem detalhes: minuto, com o atraso lido da mensagem");

ok(C.escadaDe("forte")[0] === "gemini-3-flash-preview", "tarefa forte começa no 3 Flash");
ok(C.escadaDe("leve")[0] === "gemini-3.1-flash-lite", "tarefa leve começa no 3.1 Flash Lite");
ok(C.escadaDe("leve", "gemini-3.5-flash-lite")[0] === "gemini-3.5-flash-lite" && C.escadaDe("leve", "gemini-3.5-flash-lite").filter((m) => m === "gemini-3.5-flash-lite").length === 1, "escolha do aluno lidera a escada leve, sem repetir");
ok(C.escadaDe("web").join() === "gemini-2.5-flash-lite", "pesquisa só no 2.5 Flash Lite");
ok(C.rpmDe("gemini-3-flash-preview") === 5 && C.rpmDe("gemini-3.1-flash-lite") === 15 && C.rpmDe("gemini-2.5-flash-lite") === 10, "limites por minuto do plano grátis");
ok(C.timeoutDe("gemini-3.6-flash") >= 150000 && C.timeoutDe("gemini-3.1-flash-lite") === 60000, "tempo maior para os Flash, que raciocinam");

// Virada no Pacífico: 20/12/2026 15:00 UTC = 07:00 em Los Angeles (PST, UTC−8) → 21/12 08:00 UTC.
ok(C.proximaViradaPacifico(Date.UTC(2026, 11, 20, 15, 0, 0)) === Date.UTC(2026, 11, 21, 8, 0, 0), "virada do dia (inverno)");
// Julho (PDT, UTC−7): 10/07 20:00 UTC = 13:00 LA → 11/07 07:00 UTC.
ok(C.proximaViradaPacifico(Date.UTC(2026, 6, 10, 20, 0, 0)) === Date.UTC(2026, 6, 11, 7, 0, 0), "virada do dia (horário de verão)");
ok(C.impressao("AIzaABC") !== C.impressao("AIzaABD") && !C.impressao("AIzaABC").includes("AIza"), "a impressão separa as chaves e não guarda a chave");

// Ritmo com relógio falso: 5 por minuto no Flash; o 6º espera a janela.
{
  let t = 1_000_000;
  const dormidas = [];
  const q = C.criarCota({ armazem: { getItem: () => null, setItem: () => {} }, agora: () => t, ritmo: "sempre", dormir: async (ms) => { dormidas.push(ms); t += ms; } });
  for (let i = 0; i < 5; i++) await q.vez("k1", "gemini-3-flash-preview");
  ok(dormidas.length === 0, "5 pedidos no minuto passam sem esperar");
  const t0 = t;
  await q.vez("k1", "gemini-3-flash-preview");
  ok(t - t0 >= 60000 - 1, `o 6º espera a janela de 60 s (esperou ${t - t0} ms)`);
  ok(q.esperaPrevista("k2", "gemini-3-flash-preview") === 0, "a outra chave tem a própria janela");
  // Ritmo «aprendido» (o padrão do app): nada é freado antes do 1º 429 por minuto; depois, o limite do Google.
  {
    let t2 = 5_000_000;
    const q2 = C.criarCota({ armazem: { getItem: () => null, setItem: () => {} }, agora: () => t2, dormir: async (ms) => { t2 += ms; } });
    for (let i = 0; i < 12; i++) await q2.vez("kp", "gemini-3-flash-preview");
    ok(t2 === 5_000_000, "sem 429 ainda: 12 pedidos seguidos não esperam (chave paga não é freada)");
    q2.pausar("kp", "gemini-3-flash-preview", 1000, 5);
    t2 += 1000;
    ok(q2.esperaPrevista("kp", "gemini-3-flash-preview") > 0, "depois do 429 por minuto, a janela liga com o limite informado (5)");
    q2.ajustarRitmo("gratuito");
    ok(q2.esperaPrevista("kq", "gemini-3-flash-preview") === 0 && (await (async () => { for (let i = 0; i < 5; i++) await q2.vez("kq", "gemini-3-flash-preview"); return q2.esperaPrevista("kq", "gemini-3-flash-preview"); })()) > 0, "chave declarada grátis: janela de 5 por minuto desde o 1º pedido");
    q2.ajustarRitmo("pago");
    ok(q2.esperaPrevista("kr", "gemini-3-flash-preview") === 0, "chave paga: volta ao ritmo aprendido");
  }
  // Rajada: 5 pedidos na fila (ainda não enviados) já contam; o 6º vê a espera e pode ir para a outra chave.
  const rajada = Array.from({ length: 5 }, () => q.vez("k3", "gemini-3-flash-preview"));
  ok(q.esperaPrevista("k3", "gemini-3-flash-preview") > 0, "quem está na fila conta na previsão (rajada)");
  await Promise.all(rajada);
  q.pausar("k2", "gemini-3-flash-preview", 30000);
  ok(q.esperaPrevista("k2", "gemini-3-flash-preview") === 30000, "pausa pedida pelo Google (retryDelay)");
}
// Prioridade: com a vez ocupada, o pedido da tela passa à frente do de fundo que chegou antes.
{
  let t = 0;
  const q = C.criarCota({ armazem: { getItem: () => null, setItem: () => {} }, agora: () => t, ritmo: "sempre", dormir: async (ms) => { t += ms; await new Promise((r) => setImmediate(r)); } });
  for (let i = 0; i < 5; i++) await q.vez("k", "gemini-3-flash-preview");
  const ordem = [];
  const fundo = q.vez("k", "gemini-3-flash-preview", { prioridade: "fundo" }).then(() => ordem.push("fundo"));
  await new Promise((r) => setImmediate(r));
  const tela = q.vez("k", "gemini-3-flash-preview", { prioridade: "tela" }).then(() => ordem.push("tela"));
  await Promise.all([fundo, tela]);
  ok(ordem[0] === "tela", "o que o aluno espera na tela passa à frente do trabalho de fundo: " + ordem.join(" → "));
}
// Memória por aparelho: esgotado até a virada, 404 por 7 dias.
{
  let t = Date.UTC(2026, 11, 20, 15, 0, 0);
  const m = new Map();
  const arm = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  const q = C.criarCota({ armazem: arm, agora: () => t });
  q.marcarEsgotado("A", "gemini-3-flash-preview");
  q.marcarIndisponivel("A", "gemini-2.5-flash-lite");
  ok(q.bloqueio("A", "gemini-3-flash-preview")?.motivo === "dia" && !q.bloqueio("B", "gemini-3-flash-preview"), "esgotado só naquela chave");
  ok(!JSON.stringify([...m.values()]).includes('"A"'), "o armazém guarda a impressão, não a chave");
  t = Date.UTC(2026, 11, 21, 8, 0, 1);
  ok(!q.bloqueio("A", "gemini-3-flash-preview") && q.bloqueio("A", "gemini-2.5-flash-lite")?.motivo === "404", "depois da virada volta; o 404 continua");
}

// ---------------------------------------------------------------- motor com rede simulada
const PRINC = "AIza-principal-000000000000000000000000000000000000";
const RES = "AIza-reserva-1111111111111111111111111111111111111111";
const TER = "AIza-terceira-22222222222222222222222222222222222222";
let chamadas = [];
let regra = () => ({ ok: "ok" });
const resposta = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });
const erro429 = (tipo, atraso = "0.2s") => resposta(429, { error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "You exceeded your current quota.", details: tipo === "pesquisa" ? [HELP] : [HELP, QF(tipo === "dia" ? "GenerateRequestsPerDayPerProjectPerModel-FreeTier" : "GenerateRequestsPerMinutePerProjectPerModel-FreeTier"), ...(tipo === "minuto" ? [RI(atraso)] : [])] } });
globalThis.fetch = async (url, opts = {}) => {
  const modelo = decodeURIComponent(/models\/([^:]+):/.exec(String(url))[1]);
  const chave = (opts.headers || {})["x-goog-api-key"] === PRINC ? "P" : (opts.headers || {})["x-goog-api-key"] === RES ? "R" : (opts.headers || {})["x-goog-api-key"] === TER ? "T" : "?";
  const corpo = JSON.parse(opts.body || "{}");
  const web = !!(corpo.tools && corpo.tools.length);
  chamadas.push({ modelo, chave, web, pensar: ((corpo.generationConfig || {}).thinkingConfig || {}).thinkingLevel || "" });
  if (opts.signal && opts.signal.aborted) throw Object.assign(new Error("aborted"), { name: "AbortError" });
  const r = regra({ modelo, chave, web, n: chamadas.length });
  if (r instanceof Response) return r;
  // Servidor que não responde (pico de demanda): só termina quando o app desiste (abort).
  if (r && r.travar) return new Promise((_, rej) => opts.signal && opts.signal.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" })), { once: true }));
  if (r && r.sse) return new Response(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: r.sse }] } }] })}\n\n`, { status: 200, headers: { "content-type": "text/event-stream" } });
  const parts = [{ text: r.ok }];
  return resposta(200, { candidates: [{ content: { parts }, ...(web ? { groundingMetadata: { groundingChunks: [{ web: { uri: "https://www.planalto.gov.br/x", title: "Planalto" } }] } } : {}) }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 2 } });
};
const roteiro = (s) => chamadas.map((x) => `${x.modelo.replace("gemini-", "")}/${x.chave}${x.web ? "/web" : ""}`).join(" → ") + (s ? ` (${s})` : "");
const zerar = (r) => { chamadas = []; regra = r; mem.clear(); C.cota._zerar(); };
const DUAS = { iaProvider: "gemini", iaKey: PRINC, iaKeyReserva: RES, _esperasInsistir: [5, 5] };
const UMA = { iaProvider: "gemini", iaKey: PRINC, _esperasInsistir: [5, 5] };

// 1. Normal: principal, modelo leve.
zerar(() => ({ ok: "ok" }));
let r = await P.testarConexao(DUAS);
ok(r.ok && r.modelo === "gemini-3.1-flash-lite" && chamadas.length === 1 && chamadas[0].chave === "P", "normal: 3.1 Flash Lite na principal · " + roteiro());

// 2. Minuto na principal, com reserva: vai à reserva no MESMO modelo, sem esperar e sem descer.
zerar(({ chave, n }) => (chave === "P" && n === 1 ? erro429("minuto", "30s") : { ok: "ok" }));
let t0 = Date.now();
r = await P.testarConexao(DUAS);
ok(r.modelo === "gemini-3.1-flash-lite" && chamadas.map((x) => x.chave).join() === "P,R" && Date.now() - t0 < 5000, "minuto com reserva: mesma IA na outra chave · " + roteiro());

// 3. Minuto com UMA chave só (C17): espera o retryDelay e repete o mesmo modelo.
zerar(({ n }) => (n === 1 ? erro429("minuto", "0.4s") : { ok: "ok" }));
t0 = Date.now();
r = await P.testarConexao(UMA);
const esperou = Date.now() - t0;
ok(r.modelo === "gemini-3.1-flash-lite" && chamadas.length === 2 && chamadas.every((x) => x.modelo === "gemini-3.1-flash-lite") && esperou >= 350, `uma chave: esperou ${esperou} ms e repetiu o mesmo modelo · ` + roteiro());

// 4. Dia esgotado na principal: reserva; e a próxima chamada já vai direto à reserva.
zerar(({ chave }) => (chave === "P" ? erro429("dia") : { ok: "ok" }));
await P.testarConexao(DUAS);
const antes = chamadas.length;
await P.testarConexao(DUAS);
ok(chamadas.slice(antes).length === 1 && chamadas[antes].chave === "R", "dia esgotado fica lembrado: a 2ª chamada não gasta pedido na principal · " + roteiro());
ok(JSON.stringify([...mem.values()]).indexOf("AIza") < 0, "o que fica guardado não contém a chave");

// 5. Dia esgotado no modelo nas duas chaves: desce para o próximo modelo da escada.
zerar(({ modelo }) => (modelo === "gemini-3.1-flash-lite" ? erro429("dia") : { ok: "ok" }));
r = await P.testarConexao(DUAS);
ok(r.modelo === "gemini-3.5-flash-lite" && chamadas.length === 3, "dia esgotado nas duas chaves: próximo modelo · " + roteiro());

// 6. Tudo esgotado: erro COTA_DIA, em português, com o que fazer.
zerar(() => erro429("dia"));
let e = null;
try { await P.testarConexao(DUAS); } catch (x) { e = x; }
ok(e && e.code === "COTA_DIA" && e.status === 429 && /virada do dia/.test(e.message) && !/[Qq]uota|exceeded/.test(e.message), "tudo esgotado: COTA_DIA em português · " + (e && e.message));
const f = P.falhaDaIA(e);
ok(f && f.config && /cota gratuita de hoje/.test(f.motivo), "falhaDaIA: cota do dia aponta Configurações (segunda chave)");

// 7. 503 no modelo: depois da nova tentativa, o próximo modelo (sobrecarga é do modelo).
zerar(({ modelo }) => (modelo === "gemini-3.1-flash-lite" ? resposta(503, { error: { code: 503, message: "high demand" } }) : { ok: "ok" }));
r = await P.testarConexao(UMA);
ok(r.modelo === "gemini-3.5-flash-lite" && chamadas.filter((x) => x.modelo === "gemini-3.1-flash-lite").length === 2, "503: repete uma vez e passa ao próximo modelo · " + roteiro());

// 8. Chave principal recusada com reserva: segue na reserva. Uma chave só: o erro chega ao aluno.
zerar(({ chave }) => (chave === "P" ? resposta(400, { error: { code: 400, message: "API key not valid. Please pass a valid API key.", status: "INVALID_ARGUMENT" } }) : { ok: "ok" }));
r = await P.testarConexao(DUAS);
ok(r.ok && chamadas.map((x) => x.chave).join() === "P,R", "chave principal recusada: segue na reserva · " + roteiro());
zerar(() => resposta(403, { error: { code: 403, message: "denied" } }));
e = null;
try { await P.testarConexao(UMA); } catch (x) { e = x; }
ok(e && e.status === 403 && chamadas.length === 1, "chave recusada sem reserva: para na hora (o aluno resolve) · " + roteiro());

// 9. Tarefa forte começa no 3 Flash.
zerar(() => ({ ok: '{"criterios":[],"comentario":"bom"}' }));
await P.corrigirTexto(DUAS, { texto: "Texto do aluno.", tipo: "discursiva", enunciado: "Explique." });
ok(chamadas[0].modelo === "gemini-3-flash-preview", "corrigir discursiva: 3 Flash · " + roteiro());
zerar(() => ({ ok: '{"criterios":[],"comentario":"bom"}' }));
await P.corrigirTexto({ ...DUAS, iaRoteador: false }, { texto: "Texto do aluno.", tipo: "discursiva", enunciado: "Explique." });
ok(chamadas[0].modelo === "gemini-3.1-flash-lite", "com o modelo forte desligado: modelo rápido · " + roteiro());

// 10. Pesquisa na web: 404 na principal (chave nova), funciona na reserva.
zerar(({ chave, web }) => (web && chave === "P" ? resposta(404, { error: { code: 404, message: "This model models/gemini-2.5-flash-lite is no longer available to new users." } }) : { ok: "Prazo de 15 dias." }));
r = await P.responderChat(DUAS, { pergunta: "Prazo?", fontes: [], web: true, perfil: "" });
ok(!r.semWeb && r.fontesWeb.length === 1 && chamadas.map((x) => `${x.modelo}/${x.chave}`).join() === "gemini-2.5-flash-lite/P,gemini-2.5-flash-lite/R", "web: 404 na principal, pesquisa pela reserva · " + roteiro());

// 11. Pesquisa sem cota nenhuma (uma chave nova): responde sem web, com o aviso, e lembra.
zerar(({ web }) => (web ? resposta(404, { error: { code: 404, message: "no longer available to new users" } }) : { ok: "Prazo de 15 dias." }));
r = await P.responderChat(UMA, { pergunta: "Prazo?", fontes: [], web: true, perfil: "" });
ok(r.semWeb && r.texto.startsWith("Sem pesquisa na web desta vez") && /15 dias/.test(r.texto), "web indisponível: responde sem ela e avisa numa frase · " + roteiro());
const n0 = chamadas.length;
await P.responderChat(UMA, { pergunta: "Prazo?", fontes: [], web: true, perfil: "" });
ok(chamadas.slice(n0).every((x) => !x.web), "a 2ª pergunta não gasta pedido na pesquisa indisponível · " + roteiro());
ok(!/no longer available|models\//.test(r.texto), "nada em inglês chega ao aluno");

// 12. 429 da pesquisa (Gemini 3 sem cota de busca) nas duas chaves: segue sem web.
zerar(({ web }) => (web ? erro429("pesquisa") : { ok: "Resposta." }));
r = await P.responderChat(DUAS, { pergunta: "Prazo?", fontes: [], web: true, perfil: "" });
ok(r.semWeb && chamadas.filter((x) => x.web).length === 2, "429 da pesquisa: tenta as duas chaves e responde sem web · " + roteiro());

// 13. Cancelamento: nenhuma nova tentativa, nenhuma troca.
zerar(() => erro429("minuto", "5s"));
const ctrl = new AbortController();
const prom = P.responderChatStream(UMA, { pergunta: "Oi", fontes: [], web: false, perfil: "", historico: [], onChunk: () => {}, signal: ctrl.signal });
setTimeout(() => ctrl.abort(), 300);
e = null;
t0 = Date.now();
try { await prom; } catch (x) { e = x; }
ok(e && (e.cancelado || e.name === "AbortError") && Date.now() - t0 < 3000 && chamadas.length === 1, `cancelado durante a espera do minuto: para na hora (${Date.now() - t0} ms) · ` + roteiro());

// 13b. Frente 72: modelo que não manda a 1ª palavra (pico de demanda real: 4 min em «Pensando…»). A conversa desiste
// dele no prazo do 1º pedaço e responde pelo próximo modelo da escada.
zerar(({ n }) => (n === 1 ? { travar: true } : { sse: "Resposta pelo próximo modelo." }));
let txtStream = "";
t0 = Date.now();
r = await P.responderChatStream({ ...UMA, _primeiroPedacoMs: 200 }, { pergunta: "Oi", fontes: [], web: false, perfil: "", historico: [], onChunk: (t) => { txtStream = t; } }).catch((x) => ({ erro: x }));
ok(r && !r.erro && /próximo modelo/.test(r.texto || txtStream) && chamadas.length >= 2 && chamadas[1].modelo !== chamadas[0].modelo && Date.now() - t0 < 5000, `streaming travado: desiste no prazo do 1º pedaço e responde pelo próximo modelo (${Date.now() - t0} ms) · ` + roteiro() + " · " + (r && r.erro ? r.erro.message : ""));

// 13c. Auditoria F70–F72 (M2): resposta ilegível (não-JSON) de um modelo não vira erro na tela: o próximo da escada
// responde o mesmo pedido. Se todos vierem ilegíveis, a mensagem diz o que de fato foi feito.
zerar(({ n }) => (n === 1 ? { ok: "isto não é JSON" } : { ok: JSON.stringify({ resumido: "Comentário pelo próximo modelo.", detalhado: "" }) }));
r = await P.comentarQuestaoProfessor(UMA, { enunciado: "Q?", alternativas: ["a", "b"], correta: 0, formato: "multipla", escolhida: 1 }).catch((x) => ({ erro: x }));
ok(r && !r.erro && chamadas.length === 2 && chamadas[1].modelo !== chamadas[0].modelo, "resposta ilegível: o próximo modelo responde · " + roteiro() + (r && r.erro ? " · " + r.erro.message : ""));
zerar(() => ({ ok: "nunca JSON" }));
e = null;
try { await P.comentarQuestaoProfessor({ ...UMA, _esperasInsistir: [] }, { enunciado: "Q?", alternativas: ["a", "b"], correta: 0, formato: "multipla", escolhida: 1 }); } catch (x) { e = x; }
ok(e && e.code === "FORMATO_IA" && chamadas.length >= 2, "todos ilegíveis: erro de formato depois de tentar a escada · " + roteiro());

// 14. Mensagens antigas que mandavam o aluno trocar o modelo saíram.
zerar(() => erro429("minuto", "0.1s"));
e = null;
try { await P.testarConexao({ ...UMA, _esperasInsistir: [] }); } catch (x) { e = x; }
const U = await import(pathToFileURL(resolve(aqui, "..", "src/util.js")).href);
const txt = U.humanizarErroIA(e);
ok(e && !/troque o modelo|gemini-2\.5-flash|Troque o modelo/i.test(txt + e.message), "429 sem saída: a mensagem não manda trocar o modelo · " + txt);

// 15. A geração de questões e a sem fonte começam no 3 Flash (escada forte) e registram isso.
const fonteTxt = "O juiz é impedido de exercer suas funções no processo em que interveio como mandatário da parte. ".repeat(4);
zerar(() => ({ ok: JSON.stringify({ questoes: [] }) }));
try { await P.gerarQuestoes(DUAS, { texto: fonteTxt, contexto: "Impedimento", n: 1 }); } catch (_) {}
ok(chamadas.length > 0 && chamadas[0].modelo === "gemini-3-flash-preview", "gerar questões: 3 Flash · " + roteiro());

// 16. Escada forte (decisão de 20/12): 3 Flash → 3.5 Lite com raciocínio alto → 3.8 Flash.
zerar(({ modelo }) => (modelo === "gemini-3-flash-preview" ? erro429("dia") : { ok: JSON.stringify({ questoes: [] }) }));
try { await P.gerarQuestoes(UMA, { texto: fonteTxt, contexto: "Impedimento", n: 1 }); } catch (_) {}
ok(chamadas[1] && chamadas[1].modelo === "gemini-3.5-flash-lite" && chamadas[1].pensar === "high", "tarefa forte sem o 3 Flash: 3.5 Lite com raciocínio alto · " + roteiro());
zerar(() => ({ ok: "ok" }));
await P.responderChat(UMA, { pergunta: "Oi", fontes: [], web: false, perfil: "" }).catch(() => {});
ok(chamadas.length && !chamadas.some((x) => x.pensar), "tarefa leve: não pede raciocínio · " + roteiro());

// 17. Terceira chave: entra quando principal e reserva acabaram o dia; chave repetida não conta duas vezes.
const TRES = { ...DUAS, iaKeyTerceira: TER };
zerar(({ chave }) => (chave === "T" ? { ok: "da terceira" } : erro429("dia")));
r = await P.responderChat(TRES, { pergunta: "Oi", fontes: [], web: false, perfil: "" });
ok(chamadas[0].chave === "P" && chamadas[1].chave === "R" && chamadas[2].chave === "T" && /terceira/.test(r.texto || r.resposta || JSON.stringify(r)), "principal e reserva sem cota: usa a terceira · " + roteiro());
zerar(({ chave }) => (chave === "P" ? erro429("dia") : { ok: "ok" }));
await P.responderChat({ ...UMA, iaKeyReserva: PRINC, iaKeyTerceira: PRINC }, { pergunta: "Oi", fontes: [], web: false, perfil: "" }).catch(() => {});
ok(!chamadas.some((x, i) => i > 0 && x.chave === "P" && chamadas[i - 1].chave === "P" && x.modelo === chamadas[i - 1].modelo), "a mesma chave colada em dois campos não é tentada duas vezes no mesmo modelo · " + roteiro());

// 18. Onda 5 (§7, princípio 5): a escada INTEIRA em 503 → o sistema espera e percorre de novo, sozinho, com aviso.
{
  const avisos = [];
  const antes = globalThis.window;
  globalThis.window = { dispatchEvent: (ev) => avisos.push(ev.detail) };
  globalThis.CustomEvent = globalThis.CustomEvent || class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } };
  zerar(() => (!avisos.length ? resposta(503, { error: { code: 503, message: "high demand" } }) : { ok: "voltou" }));
  const orig = globalThis.fetch;
  const t0 = Date.now();
  const p = P.testarConexao({ ...UMA, _esperasInsistir: [300, 300] });
  r = await p.catch((x) => ({ erro: x }));
  ok(r && r.ok && avisos.some((d) => d && d.motivo === "sobrecarga" && d.ms === 300) && Date.now() - t0 >= 300, "escada toda em 503: espera, percorre de novo e responde, com aviso de sobrecarga · " + JSON.stringify({ r: r && (r.erro ? String(r.erro.message) : r.ok), avisos }));
  // Sem volta: duas insistências e só então o erro chega, com o motivo dizendo que o sistema insistiu.
  avisos.length = 0;
  zerar(() => resposta(503, { error: { code: 503, message: "high demand" } }));
  e = null;
  try { await P.testarConexao({ ...UMA, _esperasInsistir: [50, 50] }); } catch (x) { e = x; }
  const modelos = new Set(chamadas.map((x) => x.modelo)).size;
  ok(e && e.status === 503 && avisos.length === 2 && chamadas.length >= modelos * 3 && /insistir/.test(P.falhaDaIA(e).motivo), "503 sem volta: 3 passadas pela escada, 2 avisos, e o motivo diz que insisti · " + JSON.stringify({ avisos: avisos.length, chamadas: chamadas.length, modelos }));
  // Cota do dia NÃO insiste (não é passageira).
  avisos.length = 0;
  zerar(() => erro429("dia"));
  try { await P.testarConexao({ ...UMA, _esperasInsistir: [50, 50] }); } catch (_) {}
  ok(!avisos.some((d) => d.motivo === "sobrecarga"), "cota do dia: não insiste (volta na virada)");
  globalThis.window = antes; void orig;
}

console.log(erros.length ? `FALHAS (${erros.length} de ${total}):\n- ${erros.join("\n- ")}` : `Orquestrador de cota: ${total} verificações OK.`);
process.exit(erros.length ? 1 : 0);

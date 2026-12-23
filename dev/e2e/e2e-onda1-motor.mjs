// Frente 70, Onda 1 (motor de IA): o que muda na TELA.
//  1. Configurações › IA: sem «Claude Code local», sem custo nem teto de gasto; cartão «Cota da IA» com o que
//     está esgotado hoje (lido do orquestrador, src/ia-cota.js); texto do modelo forte sem «US$».
//  2. Quem tinha o provedor «claude-cli» salvo abre o app já no Gemini.
//  3. Chat: «Buscar na web» lembra a escolha depois de fechar e reabrir o app (B17).
//  4. Pesquisa na web indisponível para a chave (404 nas duas tentativas): o chat responde SEM web, com o
//     aviso de uma frase, e o rodapé não diz «Respondi com busca na web».
//  5. Espera pelo limite por minuto: o aviso aparece uma vez, sem nome de modelo.
// IA SIMULADA: nada sai da máquina, nenhuma chave real.
// Uso: npm run dev (porta 1420) e `node dev/e2e/e2e-onda1-motor.mjs`. E2E_FOTOS=<pasta> grava capturas em
// 1366×768, 1920×1080 e 390×844, claro e escuro. E2E_ANTES=1 só tira as capturas (para rodar na main).
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import path from "node:path";
const CANAL = process.env.E2E_CANAL || "msedge", APP = process.env.E2E_APP || "http://localhost:1420", FOTOS = process.env.E2E_FOTOS, ANTES = process.env.E2E_ANTES === "1";
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
let falhas = 0; const ok = (n, c, x = "") => { if (ANTES) return; if (!c) falhas++; console.log(`${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`); };
const corpoIA = (t, web) => JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text: t }] }, finishReason: "STOP", ...(web ? { groundingMetadata: { groundingChunks: [{ web: { uri: "https://www.planalto.gov.br/", title: "Planalto" } }] } } : {}) }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10 } });
const sse = (t) => `data: ${corpoIA(t)}\n\n`;

const TAMANHOS = FOTOS ? [[1366, 768, false], [1920, 1080, false], [390, 844, true]] : [[1366, 768, false]];
for (const [w, h, movel] of TAMANHOS) for (const tema of FOTOS ? ["claro", "escuro"] : ["claro"]) {
  const T = `${w}x${h}-${tema}`;
  const cx = await abrirPerfil("onda1-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  const pedidos = [];
  await cx.route("**/*", async (r) => {
    const u = r.request().url();
    if (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) return r.continue();
    if (!u.startsWith("https://generativelanguage.googleapis.com/")) return r.abort();
    const cors = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    const corpo = JSON.parse(r.request().postData() || "{}");
    const web = !!(corpo.tools && corpo.tools.length);
    const modelo = decodeURIComponent((/models\/([^:]+):/.exec(u) || [])[1] || "");
    pedidos.push({ modelo, web });
    if (web) return r.fulfill({ status: 404, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify({ error: { code: 404, message: "This model models/gemini-2.5-flash-lite is no longer available to new users.", status: "NOT_FOUND" } }) });
    if (u.includes("streamGenerateContent")) return r.fulfill({ status: 200, headers: { ...cors, "content-type": "text/event-stream" }, body: sse("O prazo é de 15 dias, contados do conhecimento do fato (art. 146 do CPC).") });
    return r.fulfill({ status: 200, headers: { ...cors, "content-type": "application/json" }, body: corpoIA("ok") });
  });
  const p = cx.pages()[0]; p.setDefaultTimeout(8000); const errs = []; p.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
  const foto = async (n, alvo) => { if (!FOTOS) return; await p.waitForTimeout(200); await (alvo ? p.locator(alvo).first().screenshot({ path: path.join(FOTOS, `${n}-${T}.png`) }) : p.screenshot({ path: path.join(FOTOS, `${n}-${T}.png`) })); };

  await p.goto(APP + "/"); await p.waitForTimeout(2000);
  // Estado antigo: provedor «claude-cli» salvo (quem usava o Claude Code local).
  await p.evaluate((tema) => {
    const st = window.app.store; const s = st.get(); s.meta.onboarded = true; s.concurso = { nome: "Concurso sintético", dataProva: "2027-06-01" };
    st.setConfig({ tema: tema === "escuro" ? "escuro" : "claro", iaProvider: "claude-cli", iaKey: "chave-ficticia-principal-0000000000000000000000000", iaKeyReserva: "chave-ficticia-reserva-11111111111111111111111111", iaModelo: "" });
  }, tema);
  await p.waitForTimeout(800);
  await p.reload(); await p.waitForTimeout(2200);
  const prov = await p.evaluate(() => window.app.store.get().config.iaProvider);
  ok(`${T}: provedor antigo migra para o Gemini`, prov === "gemini", prov);

  // Algo esgotado hoje, para o cartão mostrar (o orquestrador grava a impressão da chave, nunca a chave).
  if (!ANTES) await p.evaluate(async () => {
    const m = await import("/src/ia-cota.js");
    const k = window.app.store.get().config.iaKey;
    m.cota.marcarEsgotado(k, "gemini-3-flash-preview");
    m.cota.marcarIndisponivel(window.app.store.get().config.iaKeyReserva, "gemini-2.5-flash-lite");
  });
  await p.evaluate(() => window.app.navigate("config", { aba: "ia" })); await p.waitForTimeout(900);
  const aba = p.locator('.cfg-aba[data-aba="ia"]');
  const txt = await aba.innerText().catch(() => "");
  ok(`${T}: sem Claude Code local`, !/Claude/i.test(txt) && !(await p.locator('#cfg-ia option[value="claude-cli"]').count()));
  ok(`${T}: sem custo nem teto`, !/US\$|teto de gasto|Teto por/i.test(txt), (txt.match(/.{0,40}(US\$|teto).{0,40}/i) || [""])[0]);
  ok(`${T}: cartão Cota da IA com o que está esgotado`, /Cota da IA/i.test(txt) && /Gemini 3 Flash · chave principal: cota de hoje usada/.test(txt) && /Gemini 2\.5 Flash Lite · chave reserva: não disponível/.test(txt));
  ok(`${T}: modelo automático por tarefa`, /Automático \(o Mentor escolhe por tarefa\)/.test(await p.locator("#cfg-modelo").innerText()));
  ok(`${T}: chave nenhuma aparece na página`, !(await p.content()).includes("chave-ficticia"));
  // Três chaves, cada uma com uma observação discreta (de qual conta é), só deste aparelho.
  if (!ANTES) {
    ok(`${T}: três chaves, cada uma com observação`, (await p.locator("#cfg-key, #cfg-key2, #cfg-key3").count()) === 3 && (await p.locator(".cfg-chave-nota").count()) === 3);
    const ph = (await p.locator(".cfg-chave-nota").first().getAttribute("placeholder")) || "";
    ok(`${T}: a observação sugere a identificação da conta`, /de qual conta Google é\? \(ex\.: e-mail\)/.test(ph), ph);
    const cores = await p.evaluate(() => { const c = (s) => getComputedStyle(document.querySelector(s)).color; return [c("#cfg-key2"), c('.cfg-chave-nota[data-nota="iaKeyReservaNota"]')]; });
    ok(`${T}: a observação tem tinta mais fraca que a chave`, cores[0] !== cores[1], cores.join(" × "));
    const nota = p.locator('.cfg-chave-nota[data-nota="iaKeyReservaNota"]');
    await nota.fill("conta.reserva@exemplo.com"); await nota.press("Tab"); await p.waitForTimeout(300);
    ok(`${T}: a observação grava ao sair do campo`, (await p.evaluate(() => window.app.store.get().config.iaKeyReservaNota)) === "conta.reserva@exemplo.com");
    await p.evaluate(() => window.app.navigate("config", { aba: "ia" })); await p.waitForTimeout(700);
    const txt2 = await aba.innerText().catch(() => "");
    ok(`${T}: o cartão da cota diz de qual conta é a chave`, /chave reserva \(conta\.reserva@exemplo\.com\): não disponível/.test(txt2), (txt2.match(/.{0,30}chave reserva.{0,60}/) || [""])[0]);
    ok(`${T}: a observação continua no campo`, (await nota.inputValue()) === "conta.reserva@exemplo.com");
  }
  // Um cartão por foto (o bloco inteiro é mais alto que a janela). 1º: como abre para quem usava o
  // «claude-cli»; depois, com o Gemini salvo, os dois cartões (na main, o 2º é o de custo e teto).
  const cartao = (i) => `.cfg-aba[data-aba="ia"] > section.card >> nth=${i}`;
  await foto("config-ia-provedor-antigo", cartao(0));
  if (ANTES) { await p.evaluate(() => window.app.store.setConfig({ iaProvider: "gemini" })); await p.evaluate(() => window.app.navigate("config", { aba: "ia" })); await p.waitForTimeout(900); }
  await foto("config-ia-camada", cartao(0));
  await foto("config-ia-cota", cartao(1));

  // Na main (E2E_ANTES), o «claude-cli» não abre a IA no navegador: liga o Gemini para a foto do chat.
  if (ANTES) await p.evaluate(() => window.app.store.setConfig({ iaProvider: "gemini" }));
  // Chat: liga a busca, fecha e reabre o app, a busca continua ligada.
  await p.evaluate(() => window.app.navigate("hoje")); await p.waitForTimeout(600);
  await p.evaluate(() => document.getElementById("chat-fab").click()); await p.waitForTimeout(500);
  const web = p.locator(".chat-web");
  if (!/: ligada/.test(await web.innerText())) await web.click();
  await p.waitForTimeout(200);
  await p.reload(); await p.waitForTimeout(2200);
  await p.evaluate(() => document.getElementById("chat-fab").click()); await p.waitForTimeout(500);
  ok(`${T}: «Buscar na web» lembrado depois de reabrir`, /: ligada/.test(await p.locator(".chat-web").innerText()), await p.locator(".chat-web").innerText());

  // Pergunta com a web ligada e sem pesquisa disponível: responde sem web e avisa.
  const n0 = pedidos.length;
  await p.locator("#chat-in").fill("Qual o prazo para alegar o impedimento do juiz?");
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => /15 dias/.test(document.getElementById("chat-panel")?.innerText || ""), null, { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(600);
  const conversa = await p.locator("#chat-panel").innerText().catch(() => "");
  const ultimos = pedidos.slice(n0);
  ok(`${T}: web indisponível → resposta sem web, com aviso`, /A pesquisa na web não está disponível para a sua chave agora: respondi sem ela/.test(conversa) && /15 dias/.test(conversa), ultimos.map((x) => `${x.modelo}${x.web ? "/web" : ""}`).join(" → "));
  if (!ANTES) ok(`${T}: o botão passa a dizer que a chave não tem pesquisa`, /Buscar na web: indisponível/.test(await p.locator(".chat-web").innerText()) && /sua chave/.test((await p.locator(".chat-web").getAttribute("title")) || ""), await p.locator(".chat-web").innerText());
  ok(`${T}: rodapé não diz que buscou na web`, !/Respondi com busca na web/.test(conversa));
  ok(`${T}: nada em inglês na conversa`, !/no longer available|NOT_FOUND|models\//.test(conversa));
  await foto("chat-sem-web", movel ? null : "#chat-panel");
  // A 2ª pergunta não tenta mais a pesquisa (o orquestrador lembrou).
  const n1 = pedidos.length;
  await p.locator("#chat-in").fill("E a suspeição?");
  await p.keyboard.press("Enter"); await p.waitForTimeout(2500);
  ok(`${T}: 2ª pergunta não gasta pedido na pesquisa indisponível`, pedidos.slice(n1).length >= 1 && pedidos.slice(n1).every((x) => !x.web), pedidos.slice(n1).map((x) => `${x.modelo}${x.web ? "/web" : ""}`).join(" → "));
  await p.locator("#chat-panel .chat-x").click().catch(() => {});

  // Espera pelo limite por minuto: o aviso, uma vez, sem nome de modelo.
  await p.evaluate(() => { window.dispatchEvent(new CustomEvent("mentor:ia-espera", { detail: { ms: 42000 } })); window.dispatchEvent(new CustomEvent("mentor:ia-espera", { detail: { ms: 30000 } })); });
  await p.waitForTimeout(500);
  const toasts = await p.locator(".toast").allInnerTexts().catch(() => []);
  const avisos = toasts.filter((t) => /limite por minuto/.test(t));
  ok(`${T}: aviso de espera aparece uma vez, sem modelo`, avisos.length === 1 && /42 s/.test(avisos[0]) && !/gemini|flash/i.test(avisos[0]), JSON.stringify(avisos));
  await foto("aviso-espera");
  ok(`${T}: sem erros de página`, !errs.length, errs.join(" | "));
  await cx.close();
}
if (!ANTES) console.log(falhas ? `${falhas} FALHA(S)` : "Tudo certo");
process.exit(falhas ? 1 : 0);

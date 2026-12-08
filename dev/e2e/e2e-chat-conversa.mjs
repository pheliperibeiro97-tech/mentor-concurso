// Ponta a ponta (etapa 1 do Mentor): A CONVERSA DO CHAT. node e2e-chat-conversa.mjs <saida>
// IA simulada (nenhuma chave real, nenhum dado pessoal: o estado vem de popular()).
// Reproduz o que falhava no uso real:
//  - duas mensagens seguidas: a 2ª tem de esperar a 1ª resposta, sair na ordem e enxergá-la;
//  - resposta lenta seguida de uma rápida: nada fora de ordem na tela nem no histórico;
//  - pedido de alteração depois de uma proposta («agora 10, mais difíceis»): o roteador precisa
//    ver a proposta anterior, e nada é criado sem «Confirmar»;
//  - linhas internas («Propus», «✓ Criei», «Cancelado») não podem tomar o lugar da conversa;
//  - histórico local completo, com envio só do recente (com teto) e um resumo curto do antigo;
//  - a nota do que foi enviado ao Gemini tem de dizer o que de fato saiu.
import { chromium } from "playwright-core"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

const pedidos = []; // { tipo: "roteador"|"conversa", usuario, contents, t0, t1 }
let emVoo = 0, maxEmVoo = 0;
const sse = (txt) => `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: txt }] } }] })}\n\n`;
// A mensagem ATUAL dentro do texto do roteador (com ou sem a conversa recente junto).
const atual = (t) => { const m = /MENSAGEM ATUAL:\s*([\s\S]*)$/.exec(t); return (m ? m[1] : t).trim(); };

const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "cc-")), { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 800 } });
await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (!u.startsWith("https://generativelanguage.googleapis.com/")) return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (_) {}
  const sys = ((b.systemInstruction || {}).parts || []).map((p) => p.text).join("");
  const contents = b.contents || [];
  const ultimo = ((contents[contents.length - 1] || {}).parts || []).map((p) => p.text).join("");
  const json = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }] }) });
  if (/ROTEADOR de comandos/.test(sys)) {
    pedidos.push({ tipo: "roteador", usuario: ultimo, contents });
    const msg = atual(ultimo);
    if (/^Crie 5 flashcards do resumo/i.test(msg)) return json({ acao: "criar_flashcards", params: { origem: "resumo", alvo: "Responsabilidade civil", n: 5, dificuldade: "medio" }, resumo: "Criar 5 flashcards (nível médio) do resumo Responsabilidade civil." });
    // Só dá para entender «agora 10, mais difíceis» olhando a proposta anterior.
    if (/^agora 10, mais difíceis/i.test(msg)) {
      return json(/Criar 5 flashcards/.test(ultimo)
        ? { acao: "criar_flashcards", params: { origem: "resumo", alvo: "Responsabilidade civil", n: 10, dificuldade: "dificil" }, resumo: "Criar 10 flashcards (nível difícil) do resumo Responsabilidade civil." }
        : { acao: null });
    }
    return json({ acao: null });
  }
  if (u.includes("streamGenerateContent")) {
    const reg = { tipo: "conversa", usuario: ultimo, contents, t0: Date.now() };
    pedidos.push(reg);
    emVoo++; maxEmVoo = Math.max(maxEmVoo, emVoo);
    const pergunta = (/PERGUNTA: ([^\n]*)/.exec(ultimo) || [])[1] || "";
    let txt = "Resposta simulada.";
    if (/primeira pergunta/.test(pergunta)) { await new Promise((ok2) => setTimeout(ok2, 2500)); txt = "Resposta UM sobre prescrição."; }
    else if (/segunda pergunta/.test(pergunta)) txt = "Resposta DOIS.";
    emVoo--; reg.t1 = Date.now();
    return r.fulfill({ status: 200, contentType: "text/event-stream", body: sse(txt) }).catch(() => {});
  }
  if (u.includes(":embedContent") || u.includes(":batchEmbedContents")) return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ embedding: { values: [] }, embeddings: [] }) });
  return json({});
});
const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
await p.evaluate(() => { const st = window.app.store; st.chatLimpar(); st.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "", mentorPlano: null }); });
await p.evaluate(() => window.app.store.addResumo({ titulo: "Responsabilidade civil", conteudoHTML: "<p>A responsabilidade civil subjetiva exige culpa (art. 186 do Código Civil).</p>" }));
await p.evaluate(() => window.app.navigate("hoje")); await p.waitForTimeout(600);
await p.click("[data-tb-mentor]"); await p.waitForTimeout(400);
const balões = () => p.evaluate(() => [...document.querySelectorAll("#chat-msgs .chat-msg:not(.chat-pensando)")].map((d) => (d.classList.contains("user") ? "U:" : "B:") + d.innerText.replace(/\s+/g, " ").trim().slice(0, 60)));
const historico = () => p.evaluate(() => window.app.store.chatHistorico().map((m) => (m.who === "user" ? "U:" : "B:") + String(m.texto).slice(0, 60)));
const nFlash = () => p.evaluate(() => (window.app.store.get().flashcards || []).length);
const envia = async (t) => { await p.fill("#chat-in", t); await p.keyboard.press("Enter"); };

// ---------- 1. Duas mensagens seguidas (a 1ª resposta é lenta) ----------
await envia("primeira pergunta sobre prescrição");
await p.waitForTimeout(250);
await envia("segunda pergunta: e o prazo disso?");
await p.waitForTimeout(400);
const fila = await p.evaluate(() => { const f = document.querySelector(".chat-fila"); return f && !f.hidden ? f.innerText.replace(/\s+/g, " ") : ""; });
ok("a 2ª mensagem espera na fila enquanto a 1ª resposta chega (e diz isso)", /fila/i.test(fila), fila || "(sem aviso de fila)");
await p.waitForFunction(() => /Resposta DOIS/.test(document.getElementById("chat-msgs").innerText) && /Resposta UM/.test(document.getElementById("chat-msgs").innerText), null, { timeout: 20000 }).catch(() => {});
await p.waitForTimeout(500);
const b1 = await balões();
const ordem = b1.map((x) => (/primeira pergunta/.test(x) ? "u1" : /segunda pergunta/.test(x) ? "u2" : /Resposta UM/.test(x) ? "r1" : /Resposta DOIS/.test(x) ? "r2" : "")).filter(Boolean).join(",");
ok("na tela: pergunta 1, resposta 1, pergunta 2, resposta 2", ordem === "u1,r1,u2,r2", ordem);
const h1 = (await historico()).map((x) => (/primeira pergunta/.test(x) ? "u1" : /segunda pergunta/.test(x) ? "u2" : /Resposta UM/.test(x) ? "r1" : /Resposta DOIS/.test(x) ? "r2" : "")).filter(Boolean).join(",");
ok("no histórico salvo: a mesma ordem", h1 === "u1,r1,u2,r2", h1);
ok("uma resposta de cada vez (nunca duas chamadas da conversa ao mesmo tempo)", maxEmVoo === 1, `máximo simultâneo: ${maxEmVoo}`);
const conv = pedidos.filter((x) => x.tipo === "conversa");
const p2 = conv.find((x) => /segunda pergunta/.test(x.usuario));
const viuR1 = p2 && JSON.stringify(p2.contents.slice(0, -1)).includes("Resposta UM");
ok("a 2ª chamada leva a 1ª resposta na conversa (continuidade)", !!viuR1, p2 ? `${p2.contents.length} blocos` : "sem chamada");

// «Tirar da fila» devolve o texto ao campo e não envia nada.
{
  const n0 = pedidos.filter((x) => x.tipo === "conversa").length;
  await envia("primeira pergunta de novo");
  await p.waitForTimeout(250);
  await envia("mensagem que desisti de mandar");
  await p.waitForTimeout(200);
  await p.click(".chat-fila-x").catch(() => {});
  const campo = await p.inputValue("#chat-in");
  await p.waitForFunction(() => (document.getElementById("chat-msgs").innerText.match(/Resposta UM/g) || []).length >= 2, null, { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(600);
  const n1 = pedidos.filter((x) => x.tipo === "conversa").length;
  const filaVazia = await p.evaluate(() => { const f = document.querySelector(".chat-fila"); return !!f && f.hidden; });
  ok("«Tirar da fila» devolve o texto ao campo e não envia", campo === "mensagem que desisti de mandar" && n1 - n0 === 1 && filaVazia, `campo «${campo}» · ${n1 - n0} chamada(s)`);
  await p.fill("#chat-in", "");
}

// ---------- 2. Proposta e pedido de alteração ----------
const f0 = await nFlash();
await envia("Crie 5 flashcards do resumo Responsabilidade civil");
await p.waitForSelector(".chat-acao >> text=Criar 5 flashcards", { timeout: 15000 }).catch(() => {});
await envia("agora 10, mais difíceis");
await p.waitForTimeout(1500);
const props = await p.evaluate(() => [...document.querySelectorAll("#chat-msgs .chat-acao-txt")].map((x) => x.innerText.trim()));
const rot = pedidos.filter((x) => x.tipo === "roteador");
const rotAlt = rot.find((x) => /agora 10, mais difíceis/.test(atual(x.usuario)));
ok("o roteador recebe a proposta anterior junto do pedido de alteração", !!rotAlt && /Criar 5 flashcards/.test(rotAlt.usuario), rotAlt ? rotAlt.usuario.replace(/\s+/g, " ").slice(0, 160) : "sem chamada");
ok("«agora 10, mais difíceis» vira uma nova proposta com 10 e nível difícil", props.some((t) => /Criar 10 flashcards \(nível difícil\)/.test(t)), props.join(" | "));
ok("nada foi criado sem «Confirmar»", (await nFlash()) === f0, `${f0} → ${await nFlash()}`);
const ctxRot = rotAlt ? (/CONVERSA RECENTE[\s\S]*?(?=MENSAGEM ATUAL:)/.exec(rotAlt.usuario) || [""])[0] : "";
ok("o roteador recebe só o recente, com teto (≤ 1.500 caracteres de conversa)", ctxRot.length > 0 && ctxRot.length <= 1500, `${ctxRot.length} caracteres`);

// ---------- 3. Continuidade depois de propostas: as linhas internas não tomam a conversa ----------
await p.evaluate(() => {
  const st = window.app.store; st.chatLimpar();
  for (let i = 0; i < 18; i++) { st.chatRegistrar("user", `pergunta antiga ${i}`); st.chatRegistrar("bot", `resposta antiga ${i}`); }
  st.chatRegistrar("user", "Minha banca é a FCC e estudo de manhã.");
  st.chatRegistrar("bot", "Anotado: FCC, de manhã.");
  for (const t of ["Propus: Criar 5 flashcards de Prescrição.", "✓ Criei 5 flashcards.", "Propus: Criar 3 questões de Contratos.", "Cancelado: não fiz nada.", "Propus: Agendar revisão de Prescrição.", "✓ Revisão agendada."]) st.chatRegistrar("bot", t);
});
const nHist = (await historico()).length;
ok("o histórico local guarda a conversa toda (mais de 30 registros)", nHist >= 44, `${nHist} registros`);
await p.click(".chat-x"); await p.click("[data-tb-mentor]"); await p.waitForTimeout(300);
const antes = pedidos.length;
await envia("qual banca eu disse mesmo?");
await p.waitForFunction(() => /Resposta simulada/.test([...document.querySelectorAll("#chat-msgs .chat-msg.bot")].pop()?.innerText || ""), null, { timeout: 15000 }).catch(() => {});
await p.waitForTimeout(400);
const p3 = pedidos.slice(antes).find((x) => x.tipo === "conversa" && /qual banca eu disse/.test(x.usuario));
const corpo3 = p3 ? JSON.stringify(p3.contents.slice(0, -1)) : "";
ok("depois de 6 linhas internas, a fala do aluno ainda vai na conversa", /Minha banca é a FCC/.test(corpo3), p3 ? `${p3.contents.length} blocos` : "sem chamada");
const textos3 = p3 ? p3.contents.slice(0, -1).map((c) => c.parts.map((x) => x.text).join("")) : [];
const chars3 = textos3.reduce((a, t) => a + t.length, 0);
ok("só o recente vai ao Gemini: no máximo 8 mensagens e 6.000 caracteres de conversa", p3 && textos3.length <= 8 && chars3 <= 6000, `${textos3.length} blocos · ${chars3} caracteres`);
ok("as mensagens antigas não vão por inteiro", !/resposta antiga 3\b/.test(corpo3));
ok("as ações vão como nota curta, não como falas", p3 && !textos3.some((t) => /^Propus:/.test(t)) && /\[no app:/i.test(corpo3), textos3.filter((t) => /Propus|no app/i.test(t)).map((t) => t.slice(0, 60)).join(" | "));
const ult3 = p3 ? p3.usuario : "";
const res3 = (/RESUMO DO INÍCIO DA CONVERSA[^\n]*\n([\s\S]*?)\n\n/.exec(ult3) || [])[1] || "";
ok("o início da conversa vai só como um resumo curto (≤ 600 caracteres)", res3.length > 0 && res3.length <= 600 && /pergunta antiga/.test(res3), `${res3.length} caracteres`);
ok("a conversa começa com uma fala do aluno (formato que o Gemini espera)", p3 && p3.contents[0].role === "user");

// ---------- 4. Transparência ----------
const nota = await p.evaluate(() => { const n = [...document.querySelectorAll("#chat-msgs .chat-envio")].pop(); return n ? n.innerText.replace(/\s+/g, " ") : ""; });
ok("a nota de envio diz que vai o panorama do seu estudo, não só «a conversa recente»", /panorama do seu estudo/i.test(nota) && /mensagens/i.test(nota), nota.slice(0, 200));
const detalhe = await p.evaluate(() => { const d = [...document.querySelectorAll("#chat-msgs .chat-envio")].pop(); if (!d) return ""; d.open = true; return d.innerText.replace(/\s+/g, " "); });
ok("o detalhe lista o que vai: metas, desempenho, plano, memória, trechos, nomes ao roteador", ["metas", "disciplina", "plano", "memória", "trecho", "tópicos"].every((k) => detalhe.toLowerCase().includes(k)), detalhe.slice(0, 240));
await p.screenshot({ path: path.join(OUT, "chat-conversa-envio.png") });

ok("sem erros de página", erros.length === 0, erros.join(" | "));
await ctx.close();
const falhas = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - falhas} OK, ${falhas} FALHA`);
fs.writeFileSync(path.join(OUT, "e2e-chat-conversa.txt"), res.join("\n"));
process.exit(falhas ? 1 : 0);

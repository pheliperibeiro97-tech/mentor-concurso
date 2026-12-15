// Ponta a ponta (frente 62): «Complemento da IA» no chat. node e2e-chat-complemento.mjs <saida>
// IA simulada: o fetch da página é trocado SÓ para o Gemini (roteador → sem ação; stream → pedaços com
// atraso, como o SSE real, inclusive o marcador [complemento] partido entre dois pedaços). Nada sai da
// máquina; estado de popular() + uma fonte sintética do repositório (cláusula penal).
// Confere: nenhum marcador visível durante o stream nem no fim; o bloco «Complemento da IA · confira»;
// rodapé «Baseei-me…» com [n] válido e «conhecimento geral» quando só há complemento; «Parar» grava o
// texto recebido (sem marcador incompleto e sem [esclarecimento]); recarregar mantém o bloco.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { fileURLToPath } from "node:url";
import { popular } from "./popular.mjs";
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const FONTE = fs.readFileSync(path.resolve(AQUI, "..", "fixtures-office", "complementos", "fonte-clausula-penal.txt"), "utf8");

const ctx = await abrirPerfil("ccx-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
// fetch da página: Gemini simulado; o resto segue normal. window.__roteiro = [{ pedacos: [...], ms }] (um por pergunta).
await ctx.addInitScript(() => {
  const orig = window.fetch.bind(window);
  window.__roteiro = []; window.__vistos = []; window.__sistemas = [];
  window.fetch = async (url, op) => {
    const u = String(url && url.url ? url.url : url);
    if (!u.startsWith("https://generativelanguage.googleapis.com/")) return orig(url, op);
    const corpo = (op && op.body) || "";
    const j = (() => { try { return JSON.parse(corpo); } catch (_) { return {}; } })();
    const sys = ((j.systemInstruction || {}).parts || []).map((p) => p.text).join("");
    if (/ROTEADOR de comandos/.test(sys + corpo)) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ acao: null }) }] } }] }), { status: 200, headers: { "content-type": "application/json" } });
    window.__sistemas.push(sys);
    const passo = window.__roteiro.shift() || { pedacos: ["ok"], ms: 50 };
    const enc = new TextEncoder();
    const sinal = op && op.signal;
    const corpoSSE = new ReadableStream({
      async start(c) {
        for (const t of passo.pedacos) {
          if (sinal && sinal.aborted) break;
          c.enqueue(enc.encode(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] })}\n\n`));
          await new Promise((r) => setTimeout(r, passo.ms));
        }
        // «trava»: fica esperando, como uma resposta longa; o Parar aborta a leitura, como no fetch real.
        if (passo.trava && !(sinal && sinal.aborted)) await new Promise((r) => { if (sinal) sinal.addEventListener("abort", r); setTimeout(r, 20000); });
        if (sinal && sinal.aborted) { try { c.error(new DOMException("The user aborted a request.", "AbortError")); } catch (_) {} return; }
        try { c.close(); } catch (_) {}
      },
    });
    return new Response(corpoSSE, { status: 200, headers: { "content-type": "text/event-stream" } });
  };
});
const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
// tudo o que o balão mostrou durante o stream (e em que elemento: tem de ser <div>, não <p>)
const observar = () => p.evaluate(() => { new MutationObserver(() => { const a = [...document.querySelectorAll(".chat-stream-md")].pop(); if (a) window.__vistos.push(a.tagName + "|" + a.innerText); }).observe(document.body, { subtree: true, childList: true, characterData: true }); });
await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p); await observar();
await p.evaluate((texto) => { const st = window.app.store; st.addDocumento({ titulo: "Cláusula penal (sintético)", texto, origem: "texto" }); st.chatLimpar(); st.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "", mentorPlano: null }); }, FONTE);
await p.evaluate(() => window.app.navigate("hoje")); await p.waitForTimeout(500);
await p.evaluate(() => window.app.perguntarNoChat()); await p.waitForTimeout(400);
const roteiro = (passos) => p.evaluate((x) => { window.__roteiro.push(...x); window.__vistos = []; }, passos);
const nBot = () => p.locator(".chat-msg.bot").count();
async function perguntar(q, { esperarFim = true } = {}) {
  const n0 = await nBot();
  await p.fill("#chat-in", q); await p.keyboard.press("Enter");
  if (esperarFim) await p.waitForFunction((n) => { const b = [...document.querySelectorAll(".chat-msg.bot")]; return b.length > n && !document.querySelector(".chat-parar") && !document.querySelector(".chat-pensando-linha") && b[b.length - 1].querySelector(".chat-nota, .chat-origem-det"); }, n0, { timeout: 30000 });
  await p.waitForTimeout(300);
}
const ultimo = () => p.evaluate(() => { const b = [...document.querySelectorAll(".chat-msg.bot")].pop(); return { html: b.innerHTML, texto: b.innerText, blocos: b.querySelectorAll("blockquote.rt-complemento").length, rotulo: b.querySelector("blockquote.rt-complemento") ? getComputedStyle(b.querySelector("blockquote.rt-complemento"), "::before").content : null, rodape: [...b.querySelectorAll(".chat-nota, .chat-origem-det summary, .chat-fontes-det summary")].map((x) => x.textContent.trim()).join(" | ") }; });
const MARCA = /\[comp|\[esclarec/i;

// 1) Q1: material + complemento, com o marcador PARTIDO entre dois pedaços
await roteiro([{ pedacos: ["O juiz **deve** reduzir a penalidade equitativamente se a obrigação principal tiver sido cumprida em parte [1].", "\n\n[comp", "lemento] Na prática, os tribunais entendem que a redução pode ser de ofício.", "\n\nE a pena não pode exceder a obrigação principal [1]."], ms: 250 }]);
await perguntar("Quando o juiz reduz a cláusula penal?");
const vistos1 = await p.evaluate(() => window.__vistos);
ok("stream: nenhum marcador visível em nenhum momento", vistos1.length > 2 && !vistos1.some((t) => MARCA.test(t)), `${vistos1.length} estados vistos`);
const u1 = await ultimo();
ok("fim: um bloco de complemento, sem o marcador", u1.blocos === 1 && !MARCA.test(u1.texto), `blocos ${u1.blocos}`);
ok("fim: o rótulo «Complemento da IA · confira» no bloco", /Complemento da IA · confira/.test(u1.rotulo || ""), u1.rotulo);
ok("fim: camada principal antes e depois do bloco", /^<p>O juiz/.test(u1.html) && /<\/blockquote><p>E a pena/.test(u1.html));
const nBq = (u1.html.match(/<blockquote/g) || []).length, nBqFora = (u1.html.match(/(^|<\/p>|<\/blockquote>)<blockquote/g) || []).length;
ok("fim: HTML válido (o bloco não fica dentro de <p>)", nBq === 1 && nBqFora === nBq);
ok("stream: o balão do stream é <div> (blockquote não cabe em <p>)", vistos1.every((t) => t.startsWith("DIV|")));
ok("rodapé: com [1] válido, «Baseei-me…»", /Baseei-me/.test(u1.rodape), u1.rodape.slice(0, 90));
const sis = await p.evaluate(() => window.__sistemas[window.__sistemas.length - 1]);
ok("pedido: regra das duas camadas com o marcador", /começa exatamente com \[complemento\]/.test(sis));
const hist1 = await p.evaluate(() => window.app.store.chatHistorico().filter((m) => m.who === "bot").pop().texto);
ok("gravado COM o marcador (sincroniza a separação)", /\n\n\[complemento\] Na prática/.test(hist1));
await p.screenshot({ path: `${OUT}/chat-complemento-q1.png` });

// 2) Q2: trechos achados, mas a resposta é só complemento (frase de ausência FORA do bloco, sem [n])
await roteiro([{ pedacos: ["Os trechos encontrados não tratam disso.", "\n\n[complemento] A cláusula penal não tem prazo prescricional próprio; segue o da pretensão principal."], ms: 120 }]);
await perguntar("A cláusula penal prescreve em quanto tempo?");
const u2 = await ultimo();
ok("rodapé: só complemento e sem [n] → «conhecimento geral», com os trechos para conferir", /Respondi com meu conhecimento geral: os trechos encontrados/.test(u2.rodape) && /Trechos encontrados \(\d+\)/.test(u2.rodape) && !/Baseei-me/.test(u2.rodape), u2.rodape.slice(0, 140));
await p.screenshot({ path: `${OUT}/chat-complemento-q2.png` });

// 3) Parar no meio, com o marcador seguinte ainda incompleto
await roteiro([{ pedacos: ["Regra [1].", "\n\n[complemento] Exemplo parcial", "\n\n[comple"], ms: 200, trava: true }]);
await perguntar("E se o devedor cumpriu metade?", { esperarFim: false });
await p.waitForFunction(() => window.__vistos.some((t) => /Exemplo parcial/.test(t)), null, { timeout: 15000 });
await p.waitForTimeout(700);
await p.click(".chat-parar");
await p.waitForSelector(".chat-msg.bot:last-child .chat-nota", { timeout: 10000 });
await p.waitForTimeout(300);
const hist3 = await p.evaluate(() => window.app.store.chatHistorico().filter((m) => m.who === "bot").pop().texto);
ok("Parar: grava o texto recebido, com o [complemento] completo e sem o incompleto", hist3 === "Regra [1].\n\n[complemento] Exemplo parcial", JSON.stringify(hist3));

// 4) Parar numa resposta de esclarecimento: o marcador [esclarecimento] não vai para o histórico
await roteiro([{ pedacos: ["[esclarecimento] Você quer saber", " da redução ou do limite?"], ms: 200, trava: true }]);
await perguntar("E aquilo?", { esperarFim: false });
await p.waitForFunction(() => window.__vistos.some((t) => /redução ou do limite/.test(t)), null, { timeout: 15000 });
await p.click(".chat-parar");
await p.waitForTimeout(500);
const hist4 = await p.evaluate(() => window.app.store.chatHistorico().filter((m) => m.who === "bot").pop().texto);
ok("Parar: sem [esclarecimento] no histórico", hist4 === "Você quer saber da redução ou do limite?", JSON.stringify(hist4));

// 5) recarregar: a conversa volta com o bloco, sem marcador
await p.evaluate(() => window.app.store.aguardarGravacao());
await p.reload(); await p.waitForTimeout(2500);
await p.evaluate(() => window.app.perguntarNoChat()); await p.waitForTimeout(500);
const reab = await p.evaluate(() => { const b = [...document.querySelectorAll(".chat-msg.bot")]; return { n: b.length, blocos: b.reduce((a, x) => a + x.querySelectorAll("blockquote.rt-complemento").length, 0), marca: b.some((x) => /\[comp|\[esclarec/i.test(x.innerText)) }; });
ok("reaberta: os 3 complementos continuam como bloco, sem marcador", reab.blocos === 3 && !reab.marca, JSON.stringify(reab));
await p.screenshot({ path: `${OUT}/chat-complemento-reaberta.png` });

ok("sem erros de página", !erros.length, erros.join(" | "));
await ctx.close();
const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

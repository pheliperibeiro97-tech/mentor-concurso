// Ponta a ponta v0.25: FLUXOS DO CHAT DO MENTOR. node e2e-chat-fluxos.mjs <saida>
// IA simulada (permite forçar demora e erro). Cobre: abrir por outra tela e pela tela Mentor,
// fechar/reabrir mantendo a conversa, expandir/recolher, Esc, Tab com o chat fechado (inert),
// navegar no computador (fica aberto) e no celular (fecha e fica inerte), posição do painel
// encostado nas barras no celular, «Parar» no meio da resposta, falha com «Tentar de novo»,
// falha da geração depois do «Confirmar», histórico após recarregar e «Limpar conversa».
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
let modoStream = "ok"; // ok | lento | erro
let modoGerar = "ok"; // ok | erro
async function abrirSessao(w, h) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("cf-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (u.startsWith("https://generativelanguage.googleapis.com/")) {
      const corpo = r.request().postData() || "";
      const json = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }] }) });
      if (/ROTEADOR de comandos/.test(corpo)) return json(/Crie 2 flashcards/.test(corpo) ? { acao: "criar_flashcards", params: { origem: "resumo", alvo: "Responsabilidade civil", n: 2 }, resumo: "Criar 2 flashcards de Responsabilidade civil." } : { acao: null });
      if (u.includes("streamGenerateContent")) {
        if (modoStream === "erro") return r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: 500, message: "falha simulada", status: "INTERNAL" } }) });
        if (modoStream === "lento") await new Promise((ok2) => setTimeout(ok2, 4000));
        if (/PERGUNTA: faz aquilo de ontem/.test(corpo)) return r.fulfill({ status: 200, contentType: "text/event-stream", body: `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "[esclarecimento] De qual assunto você quer as questões?" }] } }] })}

` });
        return r.fulfill({ status: 200, contentType: "text/event-stream", body: `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "Resposta simulada." }] } }] })}\n\n` }).catch(() => {});
      }
      if (modoGerar === "erro") return r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: 500, message: "falha simulada", status: "INTERNAL" } }) });
      return json({});
    }
    return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  await p.evaluate(() => { const st = window.app.store; st.chatLimpar(); st.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "", mentorPlano: null }); });
  return { ctx, p, erros };
}
const aberto = (p) => p.evaluate(() => !document.getElementById("chat-panel").classList.contains("oculto"));
const inerte = (p) => p.evaluate(() => document.getElementById("chat-panel").hasAttribute("inert"));
async function enviar(p, msg) {
  const n0 = await p.evaluate(() => document.querySelectorAll("#chat-msgs .chat-msg.bot:not(.chat-pensando)").length);
  await p.fill("#chat-in", msg); await p.keyboard.press("Enter");
  return n0;
}

// ---------- computador 1366 ----------
{
  const { ctx, p, erros } = await abrirSessao(1366, 768);
  await p.evaluate(() => window.app.navigate("planejamento")); await p.waitForTimeout(800);
  await p.click("[data-tb-mentor]"); await p.waitForTimeout(400);
  // sanfonas: 5 grupos à vista e fechados; abrir um mostra os exemplos; o exemplo escreve no campo
  const g0 = await p.evaluate(() => [...document.querySelectorAll(".chat-grupo")].map((d) => ({ n: d.querySelector(".chat-grupo-n").textContent, c: d.querySelector(".chat-grupo-c").textContent, aberto: d.open })));
  ok("5 grupos de capacidades, todos fechados e com o que contêm", g0.length === 5 && g0.every((x) => !x.aberto && x.c.length > 10), g0.map((x) => x.n).join(" | "));
  await p.click('.chat-grupo summary:has-text("Gerar com IA")'); await p.waitForTimeout(200);
  const nItens = await p.locator(".chat-grupo[open] .chat-cap").count();
  ok("abrir «Gerar com IA» mostra os 8 exemplos", nItens === 8, String(nItens));
  await p.click('.chat-grupo[open] .chat-cap:has-text("Itens Certo/Errado")');
  ok("tocar no exemplo escreve o pedido no campo (não envia)", /^Crie 10 itens Certo\/Errado de /.test(await p.inputValue("#chat-in")) && (await p.locator("#chat-msgs .chat-msg.user").count()) === 0);
  await p.fill("#chat-in", "");
  ok("abre pela barra do topo em outra tela, com foco no campo", (await aberto(p)) && (await p.evaluate(() => document.activeElement.id)) === "chat-in");
  await enviar(p, "Olá, Mentor"); await p.waitForSelector(".chat-msg.bot:not(.chat-pensando) >> text=Resposta simulada", { timeout: 15000 });
  await enviar(p, "faz aquilo de ontem"); await p.waitForSelector(".chat-msg.bot >> text=De qual assunto", { timeout: 15000 }); await p.waitForTimeout(300);
  const esc = await p.evaluate(() => [...document.querySelectorAll("#chat-msgs .chat-msg.bot")].pop().innerText);
  ok("esclarecimento: sem marcador e sem rodapé de origem", !/esclarecimento\]/.test(esc) && !/Respondi com|Baseei-me/.test(esc), esc.replace(/\n/g, " ").slice(0, 120));
  // avisos de leitura: só codificação × conteúdo não lido
  const FX = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1")), "..", "fixtures-office");
  await p.setInputFiles(".chat-clip input", [path.join(FX, "sumulas.csv")]);
  await p.waitForFunction(() => document.querySelector(".chat-anexo") && !document.querySelector(".chat-anexo.lendo"), null, { timeout: 20000 });
  const r1 = await p.evaluate(() => { const d = document.querySelector(".chat-anexos-aviso"); return d ? d.className + "|" + d.querySelector("summary").innerText : ""; });
  ok("CSV fora de UTF-8: nota leve sobre acentos, não «aviso»", /leve/.test(r1) && /Acentos podem ter saído trocados em sumulas\.csv/.test(r1), r1);
  await p.setInputFiles(".chat-clip input", [path.join(FX, "aula-prescricao.pptx")]);
  await p.waitForFunction(() => document.querySelectorAll(".chat-anexo").length === 2 && !document.querySelector(".chat-anexo.lendo"), null, { timeout: 20000 });
  const r2 = await p.evaluate(() => { const d = document.querySelector(".chat-anexos-aviso"); return d ? d.className + "|" + d.querySelector("summary").innerText : ""; });
  ok("PPTX com gráfico/slide sem texto: «Parte não lida», em destaque", /falta/.test(r2) && /Parte não lida em 1 arquivo/.test(r2), r2);
  await p.evaluate(() => { let b; while ((b = document.querySelector(".chat-anexo-x"))) b.click(); });
  await p.click(".chat-x"); ok("fechar: painel oculto e inerte", !(await aberto(p)) && (await inerte(p)));
  await p.keyboard.press("Tab"); await p.keyboard.press("Tab"); await p.keyboard.press("Tab");
  ok("com o chat fechado, Tab não chega ao campo", (await p.evaluate(() => document.activeElement.id)) !== "chat-in");
  await p.click("[data-tb-mentor]"); await p.waitForTimeout(300);
  ok("reabrir mantém a conversa", (await p.locator("#chat-msgs .chat-msg.user", { hasText: "Olá, Mentor" }).count()) === 1);
  await p.click(".chat-exp"); const larg = await p.evaluate(() => document.getElementById("chat-panel").getBoundingClientRect().width);
  await p.click(".chat-exp"); const larg2 = await p.evaluate(() => document.getElementById("chat-panel").getBoundingClientRect().width);
  ok("expandir e recolher", larg > 600 && larg2 === 400, `${larg} → ${larg2}`);
  await p.focus("#chat-in"); await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  ok("Esc fecha o chat e devolve o foco ao botão do Mentor", !(await aberto(p)) && (await p.evaluate(() => document.activeElement.hasAttribute("data-tb-mentor"))));
  await p.click("[data-tb-mentor]"); await p.evaluate(() => window.app.navigate("erros")); await p.waitForTimeout(700);
  ok("navegar no computador: a conversa continua aberta", await aberto(p));
  const g = await p.evaluate(() => { const r = document.getElementById("chat-panel").getBoundingClientRect(); return { top: r.top, gap: innerHeight - r.bottom }; });
  ok("computador: painel do topo até 16 px da base (sem buraco)", g.top > 60 && g.top < 80 && g.gap === 16, JSON.stringify(g));
  // Parar no meio
  modoStream = "lento"; await enviar(p, "Explique a prescrição");
  await p.waitForTimeout(1500);
  const temParar = await p.$(".chat-pensando");
  ok("resposta demorada mostra o indicador de «pensando»", !!temParar);
  modoStream = "ok"; await p.waitForSelector(".chat-msg.bot:not(.chat-pensando) >> nth=-1", { timeout: 15000 }); await p.waitForTimeout(4500);
  // falha
  // Onda 5 (§7): o sistema insiste sozinho antes de desistir; aqui, com esperas curtas.
  await p.evaluate(() => { window.app.store.get().config._esperasInsistir = [100, 100]; });
  modoStream = "erro"; await enviar(p, "Outra pergunta");
  await p.waitForSelector(".chat-retry", { timeout: 90000 });
  ok("falha da IA: mensagem e «Tentar de novo»", (await p.locator(".chat-retry").count()) === 1);
  modoStream = "ok"; await p.click(".chat-retry"); await p.waitForTimeout(2500);
  ok("«Tentar de novo» responde", (await p.locator(".chat-msg.bot >> text=Resposta simulada").count()) >= 2);
  // geração que falha depois do Confirmar
  await p.evaluate(() => window.app.store.addResumo({ titulo: "Responsabilidade civil", conteudoHTML: "<p>A responsabilidade civil subjetiva exige culpa (art. 186 do Código Civil).</p>" }));
  modoGerar = "erro"; await enviar(p, "Crie 2 flashcards de Responsabilidade civil");
  await p.waitForSelector(".chat-acao-ok", { timeout: 15000 }); await p.click(".chat-acao-ok");
  await p.waitForFunction(() => !document.querySelector(".chat-gerando"), null, { timeout: 60000 });
  const fim = await p.evaluate(() => [...document.querySelectorAll(".chat-acao")].pop().innerText);
  ok("geração que falha: diz o erro e não finge que fez", !/Criei/.test(fim) && /falh|tente|erro|IA/i.test(fim), fim.split("\n").pop().slice(0, 120));
  modoGerar = "ok";
  // tela Mentor (tela nova, 09/12/2026): o chat não fica mais ancorado; abre só pelo contexto
  await p.evaluate(() => window.app.navigate("mentor")); await p.waitForTimeout(1200);
  const anc = await p.evaluate(() => { const el = document.getElementById("chat-panel"); return { anc: el.classList.contains("ancorado"), x: getComputedStyle(el.querySelector(".chat-x")).display }; });
  ok("tela Mentor: chat solto, com botão fechar (sem coluna ancorada)", !anc.anc && anc.x !== "none");
  // histórico após recarregar
  await p.reload(); await p.waitForTimeout(2500); await p.evaluate(() => window.app.navigate("hoje")); await p.waitForTimeout(600);
  await p.click("[data-tb-mentor]"); await p.waitForTimeout(400);
  const hist = await p.evaluate(() => document.getElementById("chat-msgs").innerText);
  ok("após recarregar: conversa e proposta registradas", /Olá, Mentor/.test(hist) && /Propus:/.test(hist), hist.slice(-160).replace(/\n/g, " "));
  await p.click(".chat-limpar"); await p.waitForTimeout(200);
  ok("«Limpar conversa» volta à saudação", (await p.locator(".chat-boas").count()) === 1 && (await p.evaluate(() => window.app.store.chatHistorico().length)) === 0);
  await p.screenshot({ path: `${OUT}/fluxos-1366.png` });
  ok("computador: sem erros de página", !erros.length, erros.join(" | "));
  await ctx.close();
}
// ---------- celular 390 ----------
{
  const { ctx, p, erros } = await abrirSessao(390, 844);
  await p.evaluate(() => window.app.navigate("hoje")); await p.waitForTimeout(700);
  await p.evaluate(() => window.app.perguntarNoChat()); await p.waitForTimeout(400);
  const g = await p.evaluate(() => { const c = document.getElementById("chat-panel").getBoundingClientRect(); const t = document.querySelector(".topbar").getBoundingClientRect(); const b = document.querySelector(".mobile-bottombar").getBoundingClientRect(); return { topo: Math.round(c.top - t.bottom), base: Math.round(b.top - c.bottom), lados: [c.left, innerWidth - c.right], exp: getComputedStyle(document.querySelector(".chat-exp")).display }; });
  ok("celular: folha encostada no topo e na barra inferior, sem frestas", g.topo === 0 && g.base === 0 && g.lados[0] === 0 && g.lados[1] === 0, JSON.stringify(g));
  ok("celular: sem botão de expandir (já ocupa a tela)", g.exp === "none");
  await p.evaluate(() => window.app.navigate("planejamento")); await p.waitForTimeout(600);
  ok("celular: navegar fecha o chat e ele fica inerte", !(await aberto(p)) && (await inerte(p)));
  await p.screenshot({ path: `${OUT}/fluxos-390.png` });
  ok("celular: sem erros de página", !erros.length, erros.join(" | "));
  await ctx.close();
}
const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

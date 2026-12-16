// Ponta a ponta v0.25: ANEXOS NO CHAT DO MENTOR. node e2e-chat-anexos.mjs <saida>
// IA simulada (Gemini interceptado): roteador, resposta em streaming e geração de questões.
// Confere: anexar pelo clipe (CSV + XLSX), fileira de anexos, tirar um, pergunta usa os trechos
// do anexo (vão no pedido à IA e aparecem como «Arquivo anexado»), pedido de gerar propõe com a
// fonte dita, «Confirmar» gera as questões a partir do anexo, «Limpar conversa» tira os anexos.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { fileURLToPath } from "node:url";
import { popular } from "./popular.mjs";
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const FX = path.resolve(AQUI, "..", "fixtures-office");
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

const corpos = { roteador: [], stream: [], questoes: [] };
// Frente 63 (C11): distrator com tamanho parecido com o da correta; «b/c/d» caíam no filtro de
// alternativa correta muito mais longa (2dde94d) e nenhuma questão ficava pronta.
const errada = (k, n) => { let t = `Alternativa ${k} incorreta sobre o prazo e o tribunal da súmula`; while (t.length < n - 4) t += " sem apoio no enunciado"; return t; };
const ctx = await abrirPerfil("ca-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (u.startsWith("https://generativelanguage.googleapis.com/")) {
    const corpo = r.request().postData() || "";
    const json = (obj) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] }) });
    if (/ROTEADOR de comandos/.test(corpo)) {
      corpos.roteador.push(corpo);
      const gerar = /Crie 3 quest/.test(corpo);
      return json(gerar ? { acao: "criar_questoes", params: { origem: /ARQUIVOS ANEXADOS/.test(corpo) ? "anexos" : "topico", alvo: "", n: 3, formato: "mc" }, resumo: "Criar 3 questões a partir do arquivo anexado." } : { acao: null });
    }
    if (u.includes("streamGenerateContent")) {
      corpos.stream.push(corpo);
      const ev = JSON.stringify({ candidates: [{ content: { parts: [{ text: "Resposta simulada com base no anexo." }] } }] });
      return r.fulfill({ status: 200, contentType: "text/event-stream", body: `data: ${ev}\n\n` });
    }
    if (/múltipla escolha/.test(corpo)) {
      corpos.questoes.push(corpo);
      // A conferência exige trecho literal da fonte: cada questão cita uma linha do próprio pedido.
      const txt = (JSON.parse(corpo).contents || []).flatMap((c) => c.parts.map((x) => x.text)).join("");
      const linhas = ((txt.split('CONTEÚDO:\n"""\n')[1] || "").split('\n"""')[0]).split("\n").map((l) => l.trim()).filter((l) => l.length > 25);
      return json({ questoes: linhas.slice(0, 12).map((l, i) => ({ trecho: l, enunciado: `Questão simulada ${i + 1} sobre súmulas`, alternativas: [{ texto: l, certa: true }, ...["primeira", "segunda", "terceira"].map((k) => ({ texto: errada(k, l.length), certa: false }))], justificativa: l })) });
    }
    return json({});
  }
  return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
});
const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
await p.evaluate(() => { const st = window.app.store; st.chatLimpar(); st.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "", mentorPlano: null }); });
await p.evaluate(() => window.app.navigate("hoje")); await p.waitForTimeout(800);
await p.click("[data-tb-mentor]"); await p.waitForTimeout(400);

// 1) anexar dois arquivos pelo clipe
await p.setInputFiles(".chat-clip input", [path.join(FX, "sumulas.csv"), path.join(FX, "prazos.xlsx")]);
await p.waitForFunction(() => document.querySelectorAll(".chat-anexo:not(.lendo)").length === 2 && !document.querySelector(".chat-anexo.lendo"), null, { timeout: 20000 });
const nomes = await p.$$eval(".chat-anexo-nome", (e) => e.map((x) => x.textContent));
ok("dois anexos lidos e listados acima do campo", nomes.join("|") === "sumulas.csv|prazos.xlsx", nomes.join("|"));
await p.screenshot({ path: `${OUT}/chat-anexos-lista.png` });

// 1b) o mesmo arquivo de novo não duplica
await p.setInputFiles(".chat-clip input", [path.join(FX, "sumulas.csv")]);
const dup = await p.waitForFunction(() => [...document.querySelectorAll("#toasts .toast")].some((t) => /sumulas\.csv já está anexado/.test(t.innerText)), null, { timeout: 8000 }).then(() => true).catch(() => false);
ok("mesmo arquivo de novo: avisa e não duplica", dup && (await p.locator(".chat-anexo").count()) === 2);
// 2) tirar um
await p.click('.chat-anexo:has-text("prazos.xlsx") .chat-anexo-x');
ok("tirar um anexo", (await p.$$eval(".chat-anexo-nome", (e) => e.map((x) => x.textContent))).join("|") === "sumulas.csv");

// 3) pergunta: trechos do anexo vão para a IA e aparecem como origem
const linhaCsv = fs.readFileSync(path.join(FX, "sumulas.csv"), "utf8").split(/\r?\n/)[1].split(/[;,]/)[0].replace(/"/g, "").trim();
await p.fill("#chat-in", "O que dizem essas súmulas?"); await p.keyboard.press("Enter");
await p.waitForSelector(".chat-msg.bot .chat-origem-det", { timeout: 20000 });
const pedido = corpos.stream[corpos.stream.length - 1] || "";
ok("pergunta leva trechos do anexo à IA", pedido.includes("sumulas.csv") || (linhaCsv && pedido.includes(linhaCsv)), `trecho procurado: ${linhaCsv.slice(0, 40)}`);
ok("roteador soube dos anexos", /ARQUIVOS ANEXADOS[^\n]*sumulas\.csv/.test(corpos.roteador[0] || ""));
const rodape = await p.textContent(".chat-msg.bot .chat-origem-det summary");
ok("rodapé diz que usou os arquivos anexados", /arquivos anexados/.test(rodape), rodape.trim());
await p.click(".chat-msg.bot .chat-origem-det summary"); await p.waitForTimeout(200);
ok("trecho marcado «Arquivo anexado»", await p.locator(".origem-rotulo", { hasText: "Arquivo anexado" }).count() > 0);
await p.screenshot({ path: `${OUT}/chat-anexos-pergunta.png` });

// 4) gerar a partir do anexo: proposta com a fonte, confirmar, questões salvas
const antes = await p.evaluate(() => window.app.store.get().questoes.length);
await p.fill("#chat-in", "Crie 3 questões deste arquivo"); await p.keyboard.press("Enter");
await p.waitForSelector(".chat-acao-fonte", { timeout: 20000 });
ok("proposta diz a fonte (o anexo)", /sumulas\.csv/.test(await p.textContent(".chat-acao-fonte")));
await p.screenshot({ path: `${OUT}/chat-anexos-proposta.png` });
await p.click(".chat-acao-ok");
await p.waitForSelector(".chat-acao-feito", { timeout: 30000 });
const depois = await p.evaluate(() => window.app.store.get().questoes.length);
const feito = await p.textContent(".chat-acao-feito");
ok("Confirmar gera as questões a partir do anexo", depois - antes === 3 && /sumulas\.csv/.test(feito), `${depois - antes} novas · ${feito.trim()}`);
ok("o gerador recebeu o conteúdo do anexo, sem o nome do arquivo (D5)", corpos.questoes.length > 0 && corpos.questoes[0].includes("Proposta a ação no prazo fixado") && !corpos.questoes[0].includes("sumulas.csv"));
// Frente 63 (C12): no pedido o anexo vira «Arquivo N»; na tela, o nome real continua (proposta e «Criei…»).
ok("C12: o pedido identifica o anexo como «Arquivo 1»", /\[Fonte: Arquivo 1\]/.test(corpos.questoes[0] || ""));
ok("C12: a tela continua com o nome real do arquivo", /sumulas\.csv/.test(feito));
ok("abriu a tela de Questões com o lote", await p.evaluate(() => window.app.rotaAtual === "pratica"));

// 5) limpar conversa tira os anexos
await p.evaluate(() => window.app.perguntarNoChat()); await p.waitForTimeout(300);
await p.click(".chat-limpar"); await p.waitForTimeout(200);
ok("«Limpar conversa» tira os anexos", await p.evaluate(() => document.querySelector(".chat-anexos").hidden && !document.querySelector(".chat-anexo")));
ok("sem erros de página", !erros.length, erros.join(" | "));
await ctx.close();
const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

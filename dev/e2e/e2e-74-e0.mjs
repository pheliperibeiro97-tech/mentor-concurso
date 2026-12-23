// Frente 74, E0: defeitos sem decisão + as duas pendências da F73.
// 1. Escrita entra na mesma faixa das outras telas com material pesado no 1º tópico (§5), a frase dos materiais
//    continua certa, e o histórico abre com 10 e «Ver mais».
// 2. Textos: Configurações sem «no Progresso» nem «tela Revisão de Tópicos»; dicas sem «tela cheia» para o modo foco.
// 3. Prática: o comentário do professor que chega em segundo plano não redesenha a tela nem fecha o ··· aberto.
// 4. Repetidos (N4 da F73): prova importada no meio da fase é classificada logo; tópico renomeado vai à IA com o nome novo.
// Uso: node dev/e2e/e2e-74-e0.mjs   (Vite em http://localhost:1420)
import fs from "node:fs";
import path from "node:path";
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";
import { montarGrande } from "./editais-73.mjs";
const APP = process.env.E2E_APP || "http://localhost:1420";
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const esperar = (p, ms) => p.waitForTimeout(ms);

async function sessao(prefixo, aoPedir = async () => null, vp = { width: 1366, height: 900 }) {
  const ctx = await abrirPerfil(prefixo, { channel: "msedge", headless: true, serviceWorkers: "block", viewport: vp });
  await ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (!u.startsWith("https://generativelanguage.googleapis.com/")) return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
    let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (_) {}
    const sys = ((b.systemInstruction || {}).parts || []).map((x) => x.text).join("");
    const txt = (b.contents || []).map((c) => (c.parts || []).map((x) => x.text).join("")).join("\n");
    const t = await aoPedir(sys, txt);
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: t != null ? t : (/BUSCA WEB/.test(sys) ? "```json\n{\"r\":[]}\n```" : JSON.stringify({ r: [] })) }] } }] }) });
  });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await esperar(p, 2500);
  return { ctx, p, erros };
}

// ── 1. Escrita ──────────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, p, erros } = await sessao("f74e0a-");
  await popular(p);
  await p.evaluate(() => {
    const st = window.app.store, s = st.get(); const top = s.topicos[0];
    const par = "Art. 1º Texto de apostila sintética sobre o tema, com doutrina e jurisprudência. Questão 1 (Banca X 2020) Assinale a alternativa correta. a) um b) dois c) três d) quatro. Gabarito: B. ";
    for (let i = 0; i < 6; i++) { const paginas = Array.from({ length: 120 }, (_, n) => ({ n: n + 1, texto: par.repeat(30) })); st.addDocumento({ titulo: `Apostila pesada ${i}`, texto: paginas.map((x) => x.texto).join("\n\n"), topicoIds: [top.id], disciplinaId: top.disciplinaId, origem: "importado", paginas }); }
    for (let i = 0; i < 25; i++) s.redacoes.push({ id: "red" + i, tipo: "discursiva", data: new Date(Date.now() - i * 864e5).toISOString(), enunciado: "Tema sintético " + i, texto: "Resposta sintética.", correcao: { palavras: 2, nota: 7 } });
    st.setConfig({});
  });
  await esperar(p, 1200);
  const medir = async () => {
    const r = {};
    for (const rota of ["hoje", "correcao", "documentos", "flashcards", "correcao", "hoje", "correcao", "documentos", "flashcards"]) {
      const ms = await p.evaluate((rota) => { const t0 = performance.now(); window.app.navigate(rota); return performance.now() - t0; }, rota);
      (r[rota] ||= []).push(ms); await esperar(p, 250);
    }
    return r;
  };
  const r = await medir();
  const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const outras = (med(r.hoje) + med(r.documentos) + med(r.flashcards)) / 3;
  const escrita = med(r.correcao);
  ok("Escrita entra na faixa das outras telas (≤ 2× a média, folga de 5 ms)", escrita <= 2 * outras + 5, `Escrita ${escrita.toFixed(1)} ms · outras ${outras.toFixed(1)} ms`);
  await p.evaluate(() => window.app.navigate("correcao")); await esperar(p, 500);
  const frase = await p.locator("#cor-gen-mat-info").textContent();
  ok("a frase dos materiais do tópico continua certa", /6 materiais vinculados ao tópico/.test(frase || ""), frase);
  ok("histórico abre com as 10 mais recentes", (await p.locator(".historico-correcoes .correcao-item").count()) === 10);
  await p.locator('[data-action="cor-ver-mais"]').click(); await esperar(p, 400);
  const n2 = await p.locator(".historico-correcoes .correcao-item").count();
  ok("«Ver mais» mostra o resto", n2 === 25, `itens: ${n2}`);
  ok("sem erro de página (Escrita)", !erros.length, erros.join(" | "));
  await ctx.close();
}

// ── 2. Textos ───────────────────────────────────────────────────────────────────────────────────────
{
  const raiz = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "../../src");
  const arquivos = [];
  const andar = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const c = path.join(d, f.name); if (f.isDirectory()) andar(c); else if (f.name.endsWith(".js")) arquivos.push(c); } };
  andar(raiz);
  const achados = [];
  for (const a of arquivos) {
    if (a.endsWith("novidades.js")) continue;
    const linhas = fs.readFileSync(a, "utf8").split("\n");
    linhas.forEach((l, i) => {
      if (/^\s*\/\//.test(l)) return;
      if (/(data-tip|<p>|<li>|<span>)[^`]*(em tela cheia|\(tela cheia\)|Em tela cheia)/.test(l)) achados.push(`${path.basename(a)}:${i + 1}`);
    });
  }
  ok("nenhuma dica chama o modo foco de «tela cheia»", !achados.length, achados.join(", "));
  const cfg = fs.readFileSync(path.join(raiz, "screens/config.js"), "utf8");
  ok("Configurações sem «no Progresso» nem «tela Revisão de Tópicos»", !/no Progresso\b/.test(cfg) && !/tela <b>Revisão de Tópicos<\/b>/.test(cfg));
}

// ── 3. Prática: comentário em segundo plano ─────────────────────────────────────────────────────────
{
  let soltar = null; const segurar = new Promise((r) => { soltar = r; });
  const { ctx, p, erros } = await sessao("f74e0c-", async (sys) => {
    if (/Comente o gabarito/.test(sys)) { await segurar; return JSON.stringify({ resumido: "Resumo do professor (simulado).", detalhado: "Comentário detalhado do professor (simulado)." }); }
    if (/segunda leitura|confer/i.test(sys)) return JSON.stringify({ ok: true, erros: [] });
    return null;
  });
  await popular(p);
  await p.evaluate(() => { const st = window.app.store; st.setConfig({ iaProvider: "gemini", iaKey: "chave-simulada", iaKeyReserva: "", comentarioAutoErro: true }); });
  await p.evaluate(() => window.app.navigate("pratica")); await esperar(p, 800);
  // Responde errado com clique real a primeira questão de múltipla escolha que aparecer.
  const alvo = await p.evaluate(() => {
    const st = window.app.store; const ids = [...document.querySelectorAll('[data-action="responder"]')].map((b) => b.getAttribute("data-q"));
    for (const id of ids) { const q = st.get().questoes.find((x) => x.id === id); if (q && q.formato !== "ce" && (q.alternativas || []).length > 1) return { id, errada: (q.gabarito + 1) % q.alternativas.length }; }
    return null;
  });
  if (!alvo) ok("Prática tem questão para responder", false);
  else {
    await p.locator(`[data-action="responder"][data-q="${alvo.id}"][data-i="${alvo.errada}"]`).first().click(); await esperar(p, 700);
    const comentando = await p.locator(`.pos-resp[data-pr-q="${alvo.id}"] .pr-coment-auto`).count();
    ok("errou: o professor começa a comentar sozinho", comentando > 0);
    // Abre o ··· da tela e marca o nó raiz para saber se a tela foi redesenhada.
    await p.locator("details.prat-mais > summary").first().click(); await esperar(p, 200);
    await p.evaluate(() => { window.__raiz = document.getElementById("content").firstElementChild; window.__scroll = document.getElementById("content").scrollTop; });
    soltar(); await esperar(p, 2500);
    const r = await p.evaluate((id) => ({
      mesmoNo: window.__raiz.isConnected,
      menuAberto: !!document.querySelector("details.prat-mais[open]"),
      comentario: (document.querySelector(`.pos-resp[data-pr-q="${id}"] .pr-coment`)?.textContent || "").includes("Resumo do professor"),
      botao: document.querySelector(`.pos-resp[data-pr-q="${id}"] [data-action="pr-comentar"]`)?.textContent.trim(),
      gravado: !!window.app.store.get().questoes.find((q) => q.id === id).comentarioIA,
    }), alvo.id);
    ok("o comentário chega sem redesenhar a tela", r.mesmoNo, JSON.stringify(r));
    ok("o ··· aberto continua aberto", r.menuAberto);
    ok("o comentário aparece no bloco da questão e o botão vira «Comentar de novo»", r.comentario && /Comentar de novo/.test(r.botao || ""));
    ok("o comentário fica gravado na questão", r.gravado);
  }
  ok("sem erro de página (Prática)", !erros.length, erros.join(" | "));
  await ctx.close();
}

// ── 4. Repetidos: cede a vez e refaz a lista ────────────────────────────────────────────────────────
{
  const provasEm = []; const nomesEnviados = [];
  const { ctx, p, erros } = await sessao("f74e0d-", async (sys, txt) => {
    if (/Cada par traz dois tópicos/.test(sys)) { nomesEnviados.push(txt); const n = txt.split("\n").filter((l) => /^P\d+:/.test(l)).length; return JSON.stringify({ r: Array.from({ length: n }, (_, i) => ({ p: i + 1, v: "nao" })) }); }
    if (/lista de tópicos de UMA disciplina/.test(sys)) { provasEm.push(Date.now()); const n = (txt.match(/^Q\d+:/gm) || []).length; return JSON.stringify({ r: Array.from({ length: n }, (_, i) => ({ q: i + 1, t: 1, c: "alta" })) }); }
    return null;
  });
  await p.evaluate(montarGrande);
  await p.evaluate(() => { window.app.store.setConfig({ iaProvider: "gemini", iaKey: "chave-simulada", iaKeyReserva: "" }); globalThis.__MENTOR_RITMO_MS = 700; });
  await p.evaluate(() => window.app.navigate("edital")); await esperar(p, 800);
  await p.waitForFunction(() => window.app.store.statusMentorRelevancia().fase === "repetidos", null, { timeout: 60000 }).catch(() => {});
  await esperar(p, 2500);
  const antes = await p.evaluate(() => ({ ...window.app.store.statusMentorRelevancia(), pend: window.app.store._repetidosPendentes().length }));
  ok("a fase dos repetidos começou no edital grande", antes.fase === "repetidos" && antes.pend > 200, `pendentes ${antes.pend}`);
  // Renomeia um tópico que está num par ainda não conferido.
  // Mesmas palavras em maiúsculas: o par continua candidato, mas o nome que vai à IA é outro.
  const novoNome = await p.evaluate(() => { const st = window.app.store; const c = st._repetidosPendentes()[120]; const t = st.get().topicos.find((x) => x.id === c.a); t.nome = t.nome.toUpperCase(); st.setConfig({}); return t.nome; });
  const curto = novoNome.slice(0, 20);
  for (let i = 0; i < 30 && !nomesEnviados.some((t) => t.includes(curto)); i++) await esperar(p, 500);
  ok("o tópico renomeado vai à IA com o nome novo", nomesEnviados.some((t) => t.includes(curto)), curto);
  const tProva = Date.now();
  await p.evaluate(() => { const s = window.app.store; const st = s.get(); st.provas.push({ id: "prN74", banca: "X", ano: "2024", criadoEm: new Date().toISOString() }); const t = st.topicos[0]; s.addQuestao({ enunciado: `Questão nova sobre ${t.nome}, assinale.`, alternativas: ["a", "b"], gabarito: 0, provaId: "prN74", topicoId: null, selo: "oficial" }); });
  await p.waitForFunction(() => window.app.store.get().questoes.some((q) => q.provaId === "prN74" && q.topicoSugerido !== undefined), null, { timeout: 60000 }).catch(() => {});
  const seg = provasEm.length ? Math.round((provasEm[0] - tProva) / 1000) : null;
  const classif = await p.evaluate(() => window.app.store.get().questoes.find((q) => q.provaId === "prN74").topicoSugerido);
  ok("a prova importada no meio da fase é classificada logo (≤ 20 s no ritmo do teste)", classif !== undefined && seg !== null && seg <= 20, `começou ${seg} s depois`);
  await p.waitForFunction(() => window.app.store.statusMentorRelevancia().fase === "repetidos", null, { timeout: 30000 }).catch(() => {});
  const depois = await p.evaluate(() => ({ ...window.app.store.statusMentorRelevancia(), pend: window.app.store._repetidosPendentes().length }));
  ok("depois, a fase dos repetidos continua de onde parou", depois.fase === "repetidos" && depois.pend < antes.pend, `pendentes ${depois.pend}`);
  ok("sem erro de página (repetidos)", !erros.length, erros.join(" | "));
  await ctx.close();
}

const falhas = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - falhas}/${res.length} OK`);
process.exit(falhas ? 1 : 0);

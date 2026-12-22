// Frente 73: achados da reauditoria das correções (AUDITORIA_F73.md, «Reauditoria das correções»).
// N1: com o foco do mouse num ✓ da lista, a faixa do Edital não fica parada no progresso depois da rodada.
// N2: trocar de concurso durante a classificação das provas não marca «sem tópico» as disciplinas seguintes.
// Uso: node e2e-edital-73-reaud.mjs [pastaSaida]   (Vite em http://localhost:1420)
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";
import { montarPequeno, montarGrande } from "./editais-73.mjs";
const APP = process.env.E2E_APP || "http://localhost:1420";
const CANAL = process.env.E2E_CANAL || "msedge";
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const esperar = (p, ms) => p.waitForTimeout(ms);

async function sessao(prefixo, aoPedir) {
  const ctx = await abrirPerfil(prefixo, { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 900 } });
  await ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (!u.startsWith("https://generativelanguage.googleapis.com/")) return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
    let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (_) {}
    const sys = ((b.systemInstruction || {}).parts || []).map((x) => x.text).join("");
    const txt = (b.contents || []).map((c) => (c.parts || []).map((x) => x.text).join("")).join("\n");
    const resp = (t) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] }) });
    const t = await aoPedir(sys, txt);
    return resp(t != null ? t : (/BUSCA WEB/.test(sys) ? "```json\n{\"r\":[]}\n```" : JSON.stringify({ r: [] })));
  });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await esperar(p, 2500);
  return { ctx, p, erros };
}

// ── N1 ──────────────────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, p, erros } = await sessao("f73reaud1-", async (sys, txt) => {
    if (/Cada par traz dois tópicos/.test(sys)) { const n = txt.split("\n").filter((l) => /^P\d+:/.test(l)).length; return JSON.stringify({ r: Array.from({ length: n }, (_, i) => ({ p: i + 1, v: "nao" })) }); }
    return null;
  });
  await p.evaluate(montarGrande);
  await p.evaluate(() => { window.app.store.setConfig({ iaProvider: "gemini", iaKey: "chave-simulada", iaKeyReserva: "" }); globalThis.__MENTOR_RITMO_MS = 700; });
  const faixa = () => p.evaluate(() => [...document.querySelectorAll(".ed-faixa")].map((x) => x.textContent.replace(/\s+/g, " ").trim()).join(" | "));
  await p.evaluate(() => window.app.navigate("edital")); await esperar(p, 800);
  await p.locator('[data-action="modo-estrutura"]').click(); await esperar(p, 400);
  await p.waitForFunction(() => !window.app.store.statusMentorRelevancia().rodando, null, { timeout: 180000 }).catch(() => {});
  // Uma rodada curta: faltam só 30 pares.
  await p.evaluate(() => { const st = window.app.store; const c = st.candidatosRepetidos(); st.get().mentorRepetidos = c.slice(0, c.length - 30).map((x) => ({ id: x.id, a: x.a, b: x.b, ia: "nao", em: "" })); st.rodarMentorRelevancia().catch(() => {}); });
  await p.waitForFunction(() => window.app.store.statusMentorRelevancia().fase === "repetidos", null, { timeout: 30000 }).catch(() => {});
  await esperar(p, 900);
  const durante = await faixa();
  // Clique do mouse num ✓ da lista: o foco fica no botão, dentro da lista, e o usuário fica lendo.
  await p.locator(".ed-lista .chk-concluir").first().click(); await esperar(p, 600);
  // O clique já pode ter redesenhado a lista; o foco volta a um ✓ como o mouse deixaria (sem foco de teclado).
  await p.evaluate(() => document.querySelector(".ed-lista .chk-concluir")?.focus());
  const visivel = await p.evaluate(() => document.activeElement?.matches?.(":focus-visible"));
  const focoNaLista = await p.evaluate(() => !!document.activeElement?.closest?.(".ed-lista"));
  await p.waitForFunction(() => !window.app.store.statusMentorRelevancia().rodando, null, { timeout: 60000 }).catch(() => {});
  await esperar(p, 3000);
  const fim = await faixa();
  ok("N1 (reauditoria): com o foco do mouse na lista, a faixa sai do progresso quando a rodada termina", /Procurando tópicos repetidos/.test(durante) && focoNaLista && !/Procurando tópicos repetidos/.test(fim), JSON.stringify({ visivel, focoNaLista, durante: (durante.match(/Procurando[^|]{0,60}/) || [""])[0], fim: (fim.match(/Procurando[^|]{0,60}/) || ["(sem progresso)"])[0] }));
  // O foco de teclado na lista continua segurando o redesenho (M1).
  await p.evaluate(() => { const st = window.app.store; const c = st.candidatosRepetidos(); st.get().mentorRepetidos = c.slice(0, c.length - 60).map((x) => ({ id: x.id, a: x.a, b: x.b, ia: "nao", em: "" })); st.rodarMentorRelevancia().catch(() => {}); });
  await p.waitForFunction(() => window.app.store.statusMentorRelevancia().fase === "repetidos", null, { timeout: 30000 }).catch(() => {});
  await p.locator(".ed-busca").focus(); await p.keyboard.press("Tab");
  for (let i = 0; i < 40 && !(await p.evaluate(() => !!document.activeElement?.closest?.(".ed-lista"))); i++) await p.keyboard.press("Tab");
  await p.evaluate(() => { window.__el = document.activeElement; });
  const amostras = [];
  for (let i = 0; i < 4; i++) { await esperar(p, 900); amostras.push(await p.evaluate(() => window.__el.isConnected && document.activeElement === window.__el)); }
  ok("N1 (reauditoria): o foco do teclado na lista continua segurando o redesenho do fundo", amostras.every(Boolean), JSON.stringify(amostras));
  ok("Sem erro de página (N1)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── N2 ──────────────────────────────────────────────────────────────────────────────────────────────
{
  const pedidos = [];
  const { ctx, p, erros } = await sessao("f73reaud2-", async (sys, txt) => {
    if (/lista de tópicos de UMA disciplina/.test(sys)) {
      pedidos.push((txt.match(/Disciplina:\s*([^\n]+)/) || [])[1] || "?");
      await new Promise((r) => setTimeout(r, 2500));
      const n = (txt.match(/^Q\d+:/gm) || []).length;
      return JSON.stringify({ r: Array.from({ length: n }, (_, i) => ({ q: i + 1, t: 1, c: "alta" })) });
    }
    return null;
  });
  await popular(p); await p.evaluate(montarPequeno);
  await p.evaluate(() => {
    const s = window.app.store; const st = s.get();
    s.setConfig({ iaProvider: "gemini", iaKey: "chave-simulada", iaKeyReserva: "" });
    globalThis.__MENTOR_RITMO_MS = 300;
    st.provas.push({ id: "prX", banca: "VUNESP", ano: "2023", criadoEm: new Date().toISOString() });
    for (const [nome, assunto] of [["Direito Civil", "contratos, responsabilidade civil e obrigações"], ["Direito Penal", "crime, dolo, culpa, tipicidade e pena"]]) {
      const d = st.disciplinas.find((x) => x.nome === nome); const tc = st.topicos.filter((t) => t.disciplinaId === d.id);
      for (let i = 0; i < 20; i++) s.addQuestao({ enunciado: `Questão ${nome}-${i}: sobre ${tc[0].nome}, ${assunto}, assinale a correta.`, alternativas: ["a", "b", "c", "d"], gabarito: 0, provaId: "prX", topicoId: null, selo: "oficial" });
    }
  });
  await p.evaluate(() => window.app.navigate("edital"));
  await p.waitForFunction(() => window.app.store.statusMentorRelevancia().fase === "provas", null, { timeout: 30000 }).catch(() => {});
  await esperar(p, 800); // o 1º lote está na IA
  const pA = await p.evaluate(() => window.app.store.get().perfilAtivo);
  await p.evaluate(() => window.app.store.criarPerfil("Outro concurso"));
  await esperar(p, 5000);
  const contar = (pa) => p.evaluate((pa) => {
    const st = window.app.store.get(); const perf = st.perfilAtivo === pa ? st : st.perfis.find((x) => x.id === pa);
    const por = {};
    for (const q of perf.questoes.filter((q) => q.provaId === "prX")) { const k = (q.enunciado.match(/Questão ([^-]+)-/) || [])[1]; por[k] = por[k] || { com: 0, sem: 0, pend: 0 }; if (q.topicoSugerido === undefined) por[k].pend++; else if (q.topicoSugerido) por[k].com++; else por[k].sem++; }
    return por;
  }, pa);
  const naTroca = await contar(pA);
  ok("N2 (reauditoria): trocar de concurso no meio não marca «sem tópico» a disciplina seguinte", !Object.values(naTroca).some((x) => x.sem > 0), JSON.stringify(naTroca));
  await p.evaluate((id) => window.app.store.trocarPerfil(id), pA);
  await p.evaluate(() => window.app.navigate("edital"));
  await p.waitForFunction(() => window.app.store.get().questoes.filter((q) => q.provaId === "prX" && q.topicoSugerido === undefined).length === 0, null, { timeout: 60000 }).catch(() => {});
  const fim = await contar(pA);
  ok("N2 (reauditoria): ao voltar, as duas disciplinas terminam classificadas, cada uma com a IA", fim["Direito Civil"]?.com === 20 && fim["Direito Penal"]?.com === 20 && pedidos.includes("Direito Penal"), JSON.stringify({ fim, pedidos }));
  ok("Sem erro de página (N2)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

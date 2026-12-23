// Frente 74, E5+E6: base comum dos e2e de Revisões, Flashcards, Erros, Mapas e Simulados.
// Perfil só por abrirPerfil, clique real, rede só para o Vite local. Sem nuvem.
import fs from "node:fs";
import path from "node:path";
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";
import { popularCheio } from "./popular-cheio.mjs";

export const APP = process.env.E2E_APP || "http://localhost:1420";
export const SAIDA = process.argv[2] || "";
if (SAIDA) fs.mkdirSync(SAIDA, { recursive: true });
export const CFGS = [{ w: 1366, h: 900, tema: "claro", n: "d-claro" }, { w: 1366, h: 900, tema: "escuro", n: "d-escuro" }, { w: 390, h: 844, tema: "claro", n: "cel" }];
export const esperar = (p, ms) => p.waitForTimeout(ms);
export const ev = (p, f, a) => p.evaluate(f, a);

export function placar() {
  const res = [];
  const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
  const fim = () => { const f = res.filter((l) => l.startsWith("FALHA")).length; console.log(`\n${res.length - f} OK, ${f} FALHA`); process.exit(f ? 1 : 0); };
  return { ok, fim };
}

// Dados extras da E5+E6: erros, um segundo mapa (outra disciplina, com revisão), prova importada,
// regra de aprovação com grupos e dois simulados no histórico.
export async function dadosE56(p) {
  await ev(p, () => {
    const st = window.app.store, s = st.get();
    const tops = s.topicos, discs = s.disciplinas;
    // Erros: tentativas erradas em questões de múltipla escolha + um erro manual sem motivo.
    const qs = s.questoes.filter((q) => q.formato !== "ce").slice(0, 4);
    qs.forEach((q, i) => { const t = st.registrarTentativa({ questaoId: q.id, escolha: (q.gabarito + 1) % q.alternativas.length, tempoSeg: 40 }); if (i === 0 && t && t.id) st.setMotivoErro(t.id, "Não sabia o conteúdo"); });
    st.addErroManual({ disciplinaId: discs[1 % discs.length].id, topicoId: tops.find((t) => t.disciplinaId === discs[1 % discs.length].id)?.id || null, descricao: "Erro manual sintético sobre prazo em dobro", correto: "Prazo em dobro", suaResposta: "Prazo simples" });
    // Mapa numa segunda disciplina, com revisão para hoje.
    const t2 = tops.find((t) => t.disciplinaId !== tops[0].disciplinaId) || tops[1];
    const m = st.addMapaMental({ titulo: "Mapa sintético curto", topicoId: t2.id, origem: "manual", arvore: { titulo: "Mapa sintético curto", ramos: [{ titulo: "Ramo A", ramos: [] }, { titulo: "Ramo B", ramos: [] }] } });
    if (m && m.id) st.agendarRevisaoMapa(m.id, 0);
    // Prova importada (12 de múltipla escolha) ainda não feita.
    st.importarProva({ referencia: { banca: "Banca Sintética", ano: "2025", orgao: "Órgão Sintético", cargo: "Analista" }, questoes: Array.from({ length: 12 }, (_, i) => ({ enunciado: `Questão sintética da prova ${i + 1}.`, alternativas: ["Um", "Dois", "Três", "Quatro"], gabarito: i % 4, formato: "mc", topicoId: tops[i % tops.length].id })) });
    // Regra de aprovação: grupos e mínimos.
    discs.forEach((d, i) => st.setGrupoDisciplina(d.id, i % 2 ? "Específicas" : "Básicas"));
    st.setRegraAprovacao({ minGeral: 60, minGrupo: 50 });
    const nome = (i) => discs[i % discs.length].nome;
    st.registrarSimulado({ origem: "externo", nome: "Simulado externo sintético", formato: "mc", acertos: 14, erros: 6, brancos: 0, data: "2026-12-01" });
    st.registrarSimulado({ origem: "app", nome: "Simulado no app sintético", formato: "mc", total: 20, acertos: 13, erros: 7, brancos: 0, data: "2026-12-10", porDisciplina: [{ nome: nome(0), total: 10, acertos: 9 }, { nome: nome(1), total: 10, acertos: 4 }] });
  });
  await esperar(p, 400);
}

// `ia`: IA simulada (E9). Recebe { sys, txt, stream } e devolve o texto da resposta (ou null para a resposta padrão).
export const sse = (txt) => `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: txt }] } }] })}\n\n`;
export async function sessao(prefixo, cfg, { extra = true, ia = null } = {}) {
  const movel = cfg.w <= 560;
  const ctx = await abrirPerfil(prefixo, { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: cfg.w, height: cfg.h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => {
    const u = r.request().url();
    if (ia && u.startsWith("https://generativelanguage.googleapis.com/")) {
      let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (_) {}
      const sys = ((b.systemInstruction || {}).parts || []).map((x) => x.text).join("");
      const txt = (b.contents || []).map((c) => (c.parts || []).map((x) => x.text).join("")).join("\n");
      if (u.includes(":embedContent") || u.includes(":batchEmbedContents")) return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ embedding: { values: [] }, embeddings: [] }) });
      const stream = u.includes("streamGenerateContent");
      const t = ia({ sys, txt, stream }) ?? "Resposta simulada.";
      // Falha simulada: a função devolve { status: 429 | 503 } (auditoria F74, melhoria 6).
      if (t && typeof t === "object" && t.status) return r.fulfill({ status: t.status, contentType: "application/json", body: JSON.stringify({ error: { code: t.status, message: t.status === 429 ? "Resource has been exhausted (e.g. check quota)." : "The model is overloaded. Please try again later.", status: t.status === 429 ? "RESOURCE_EXHAUSTED" : "UNAVAILABLE" } }) });
      return stream ? r.fulfill({ status: 200, contentType: "text/event-stream", body: sse(t) }) : r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] }) });
    }
    return (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) ? r.continue() : r.abort();
  });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await esperar(p, 2500);
  await popular(p); await popularCheio(p);
  if (extra) await dadosE56(p);
  if (ia) await ev(p, () => window.app.store.setConfig({ iaProvider: "gemini", iaKey: "chave-simulada", iaKeyReserva: "" }));
  await ev(p, (tema) => { window.app.store.setConfig({ tema }); }, cfg.tema);
  await esperar(p, 400);
  return { ctx, p, erros, movel };
}

export const foto = async (p, cfg, nome) => { if (SAIDA) { await p.mouse.move(0, 0); await esperar(p, 150); await p.screenshot({ path: path.join(SAIDA, `${cfg.n}-${nome}.png`) }); } };
export const ir = async (p, r, params) => { for (let k = 0; k < 2; k++) { await p.keyboard.press("Escape"); await esperar(p, 100); } await ev(p, ([r, x]) => window.app.navigate(r, x), [r, params || null]); await esperar(p, 900); };
// Opção de uma janela «escolher» (lista ou botões), sempre pelo data-v.
export const escolha = async (p, v) => { const it = p.locator(`.modal-overlay button[data-v="${v}"]`).last(); await it.waitFor(); await it.click(); await esperar(p, 700); };
// Nenhum controle nativo de escolha na tela (select, caixa de marcar).
export const nativos = (p) => ev(p, () => ({ select: document.querySelectorAll("#content select").length, chk: document.querySelectorAll('#content input[type="checkbox"]:not([hidden])').length }));
// Quantos botões de verde forte (btn-primary / btn-ia) visíveis no conteúdo.
export const verdes = (p) => ev(p, () => [...document.querySelectorAll("#content .btn-primary, #content .btn-ia")].filter((b) => b.checkVisibility()).map((b) => b.textContent.trim().slice(0, 30)));

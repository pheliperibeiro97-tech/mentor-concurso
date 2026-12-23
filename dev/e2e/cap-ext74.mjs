// Capturas das telas mexidas na auditoria externa (F74). Uso: node dev/e2e/cap-ext74.mjs <saida> [tema] [largura]
import { abrirPerfil } from "./perfil.mjs"; import path from "node:path"; import fs from "node:fs";
import { popular } from "./popular.mjs"; import { popularCheio } from "./popular-cheio.mjs";
const APP = process.env.E2E_APP || "http://localhost:1421"; const SAIDA = process.argv[2]; const TEMA = process.argv[3] || "claro"; const W = +(process.argv[4] || 1366);
fs.mkdirSync(SAIDA, { recursive: true });
const movel = W <= 560;
const ctx = await abrirPerfil("capext74-", { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: W, height: movel ? 844 : 900 }, isMobile: movel, hasTouch: movel });
await ctx.route("**/*", (r) => { const u = r.request().url(); return (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) ? r.continue() : r.abort(); });
const p = ctx.pages()[0]; await p.goto(APP + "/"); await p.waitForTimeout(2500);
await popular(p); await popularCheio(p);
await p.evaluate((tema) => { const st = window.app.store; st.setConfig({ tema });
  const s = st.get(); s.questoes.slice(0, 12).forEach((q) => st.registrarTentativa({ questaoId: q.id, escolha: (q.gabarito + 1) % 2, tempoSeg: 50 })); }, TEMA);
await p.waitForTimeout(800);
await p.addStyleTag({ content: ".toast, .toasts, #toasts { display:none !important }" });
let n = 0;
const nome = (x) => path.join(SAIDA, `${String(++n).padStart(2, "0")}-${x}.png`);
const tela = (x) => p.screenshot({ path: nome(x) });
const ir = async (r, params) => { for (let k = 0; k < 3; k++) { await p.keyboard.press("Escape"); await p.waitForTimeout(120); } await p.evaluate(([r, params]) => window.app.navigate(r, params), [r, params]); await p.waitForTimeout(1200); };
const clicar = async (sel, i = 0) => { const l = p.locator(sel).nth(i); if (await l.count()) { await l.scrollIntoViewIfNeeded(); await l.click(); await p.waitForTimeout(700); return true; } console.log("sem:", sel); return false; };
const etapa = async (rotulo, fn) => { try { await fn(); } catch (e) { console.log("falhou", rotulo, e.message.split("\n")[0]); } };
const topo = () => p.evaluate(() => { document.querySelector(".content")?.scrollTo(0, 0); scrollTo(0, 0); });

await etapa("simulado", async () => {
  await ir("simulados"); await clicar('[data-sub="historico"]'); await topo(); await tela("sim-historico");
  await clicar('[data-action="sim-registrar-externo"]'); await tela("sim-registrar-externo");
});
await etapa("erros", async () => { await ir("erros"); await clicar("details.erro-linha > summary"); await tela("erros-aberto"); });
await etapa("flashcards", async () => { await ir("flashcards"); await topo(); await tela("flashcards"); await clicar('[data-action="toggle-lista"]'); await topo(); await tela("flashcards-ver-todos"); });
await etapa("revisoes", async () => { await p.evaluate(() => { const st = window.app.store; const s0 = st.get(); st.agendarRevisaoTopico(s0.topicos[0].id); const r = st.get().revisoesTopico.find((x) => x.topicoId === s0.topicos[0].id); if (r) { r.proxima = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10); } st.setConfig({}); }); await ir("revisoes"); await topo(); await tela("revisoes"); await p.evaluate(() => document.querySelectorAll(".content details").forEach((d) => (d.open = true))); await p.waitForTimeout(300); if (await clicar('[data-action="rev-reprogramar"]')) await tela("revisoes-reprogramar"); });
await etapa("dados", async () => { await ir("config"); await p.evaluate(async () => { const m = await import("/src/screens/concurso-dados.js"); m.abrirDadosConcurso(window.app); }); await p.waitForTimeout(800); await tela("dados-concurso"); });
await etapa("juris", async () => { await ir("jurisprudencia"); await clicar('[data-action="modo"][data-modo="ler"]'); await topo(); await tela("juris-ler"); });
await etapa("materiais", async () => { await ir("documentos"); await topo(); await tela("materiais"); });
await ctx.close(); console.log("ok", n, "capturas");

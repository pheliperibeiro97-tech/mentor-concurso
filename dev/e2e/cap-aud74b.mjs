// Capturas com interação (auditoria 74). Uso: node dev/e2e/cap-aud74b.mjs <saida> [tema] [largura]
import { abrirPerfil } from "./perfil.mjs"; import path from "node:path"; import fs from "node:fs";
import { popular } from "./popular.mjs"; import { popularCheio } from "./popular-cheio.mjs";
const APP = "http://localhost:1420"; const SAIDA = process.argv[2]; const TEMA = process.argv[3] || "claro"; const W = +(process.argv[4] || 1366);
fs.mkdirSync(SAIDA, { recursive: true });
const movel = W <= 560;
const ctx = await abrirPerfil("aud74b-", { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: W, height: movel ? 844 : 900 }, isMobile: movel, hasTouch: movel });
await ctx.route("**/*", (r) => { const u = r.request().url(); return (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) ? r.continue() : r.abort(); });
const p = ctx.pages()[0]; await p.goto(APP + "/"); await p.waitForTimeout(2500);
await popular(p); await popularCheio(p);
await p.evaluate((tema) => { const st = window.app.store; st.setConfig({ tema });
  const s = st.get(); s.questoes.slice(0, 10).forEach((q) => st.registrarTentativa({ questaoId: q.id, escolha: (q.gabarito + 1) % 2, tempoSeg: 50 }));
  st.addResumo({ titulo: "Nota rápida sintética", topicoId: s.topicos[1].id, conteudoHTML: "<p>Anotação feita no leitor.</p>" });
  st.setConfig({}); }, TEMA);
await p.waitForTimeout(800);
// toast de informativo atrapalha: some com ele
await p.addStyleTag({ content: ".toast, .toasts, #toasts { display:none !important }" });
const LONGO = "html,body,#app,.app,.shell,.main,.layout{height:auto!important;max-height:none!important;overflow:visible!important}.content{height:auto!important;max-height:none!important;overflow:visible!important}";
let n = 0;
const nome = (x) => path.join(SAIDA, `${String(++n).padStart(2, "0")}-${x}.png`);
const tela = (x) => p.screenshot({ path: nome(x) });
const longa = async (x) => { const vp = p.viewportSize(); const h = await p.evaluate(() => { const c = document.querySelector(".content"); return c ? c.scrollHeight + (c.getBoundingClientRect().top) + 20 : innerHeight; }); await p.setViewportSize({ width: vp.width, height: Math.min(Math.max(h, vp.height), 5000) }); await p.waitForTimeout(350); await p.screenshot({ path: nome(x) }); await p.setViewportSize(vp); await p.waitForTimeout(200); };
const ir = async (r, params) => { for (let k=0;k<3;k++){ await p.keyboard.press("Escape"); await p.waitForTimeout(120);}  await p.evaluate(([r, params]) => window.app.navigate(r, params), [r, params]); await p.waitForTimeout(900); };
const clicar = async (sel, i = 0) => { const l = p.locator(sel).nth(i); if (await l.count()) { await l.click(); await p.waitForTimeout(700); return true; } console.log("sem:", sel); return false; };
const esc = async () => { await p.keyboard.press("Escape"); await p.waitForTimeout(300); };
const etapa = async (rotulo, fn) => { try { await fn(); } catch (e) { console.log("falhou", rotulo, e.message.split("\n")[0]); } };

await etapa("materiais", async () => {
  await ir("documentos"); await longa("materiais-longa");
  await clicar(".doc-gerar-menu > summary"); await tela("materiais-menu-gerar"); await esc();
  await clicar(".doc-item .doc-mais:not(.doc-gerar-menu) > summary"); await longa("materiais-menu-mais"); await esc();
  await ir("documentos"); await clicar('[data-action="adicionar-material"], [data-action="novo-doc"], .btn-soft >> text=Adicionar material'); await tela("materiais-adicionar"); await esc();
  await ir("documentos"); await clicar('.page-header .btn-ia, header .btn-ia, [data-action="abrir-estudio"]'); await tela("materiais-estudio"); await esc();
  await ir("documentos"); await clicar('[data-action="ler-anotar"]'); await p.waitForTimeout(800); await tela("materiais-leitor");
});
await etapa("caderno", async () => {
  await ir("resumos"); await longa("caderno");
  await clicar('[data-action="cad-alternar"]'); await tela("caderno-arvore"); await clicar('[data-action="cad-abrir"]'); await tela("caderno-aberto");
});
await etapa("leiseca", async () => {
  await ir("leiseca"); await clicar("details summary >> text=Como funciona"); await longa("leiseca-como-funciona");
  await ir("leiseca"); await clicar('[data-action="modo"][data-modo="ler"]'); await clicar('[data-action="abrir-lei"]'); await tela("leiseca-lei-aberta"); await longa("leiseca-lei-aberta-longa");
  await ir("leiseca"); await clicar('[data-action="modo"][data-modo="estudar"]'); await longa("leiseca-estudar");
  await ir("leiseca"); await clicar('[data-action="modo"][data-modo="metas"]'); await longa("leiseca-metas");
});
await etapa("juris", async () => {
  await ir("jurisprudencia"); await clicar("details summary >> text=Como funciona"); await tela("juris-como-funciona");
  await ir("jurisprudencia"); await clicar("text=O que mais cai"); await tela("juris-mais-cai");
  await ir("jurisprudencia"); await clicar('[data-action="modo"][data-modo="estudar"]'); await longa("juris-estudar");
  await ir("jurisprudencia"); await clicar('[data-action="modo"][data-modo="metas"]'); await longa("juris-metas");
});
await etapa("mapas", async () => { await ir("mapas"); await clicar('[data-action="abrir"]'); await tela("mapa-aberto"); });
await etapa("revisoes", async () => { await ir("revisoes"); await longa("revisoes-longa"); });
await etapa("flashcards", async () => {
  await ir("flashcards"); await clicar('[data-action="toggle-lista"]'); await longa("flashcards-todos");
  await ir("flashcards"); await clicar(".page-header .doc-mais > summary, [data-action=\"fc-mais\"], .fc-topo .doc-mais > summary"); await tela("flashcards-mais");
});
await etapa("erros", async () => { await ir("erros"); await longa("erros-longa"); });
await etapa("simulados", async () => {
  await ir("simulados"); await longa("simulados-longa");
  await clicar("text=Histórico"); await longa("simulados-historico");
});
await etapa("config", async () => {
  for (const a of ["estudo", "ia", "aparencia", "conta"]) { await ir("config"); await clicar(`[data-aba-btn="${a}"]`); await longa(`config-${a}`); }
});
await etapa("hoje", async () => { await ir("hoje"); await longa("hoje-longa"); });
await etapa("leitor", async () => { await ir("documentos"); await clicar('.doc-item [data-action="ler-anotar"]'); await p.waitForTimeout(800); await tela("materiais-leitor"); await clicar("text=Grifos e notas"); await tela("leitor-grifos-notas"); });
await ctx.close(); console.log("ok", n);

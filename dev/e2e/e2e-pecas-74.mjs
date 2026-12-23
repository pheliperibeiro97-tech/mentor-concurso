// Frente 74, E1: peças comuns (README da frente, §9).
// - números compactos com no máximo 64 px de altura (Revisões, Simulados › Histórico);
// - nenhum botão de foco com degradê (Revisões, Erros, Flashcards, Questões); um só forte onde é a ação da tela;
// - nenhum <details class="ed-ajuda"> na Lei Seca e na Jurisprudência: a ajuda está no «i» e abre o Guia certo;
// - índice da Jurisprudência recolhe, lembra depois de recarregar e, no celular, abre como folha de baixo;
// - janelas: tela cheia só com o ícone; o Esc sai da tela cheia antes de fechar; mapa com Remover no ···.
// Uso: node dev/e2e/e2e-pecas-74.mjs [pastaCapturas]   (Vite em E2E_APP, padrão http://localhost:1420)
import fs from "node:fs";
import path from "node:path";
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";
import { popularCheio } from "./popular-cheio.mjs";
const APP = process.env.E2E_APP || "http://localhost:1420";
const SAIDA = process.argv[2] || "";
if (SAIDA) fs.mkdirSync(SAIDA, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const esperar = (p, ms) => p.waitForTimeout(ms);

async function sessao(cfg) {
  const movel = cfg.w <= 560;
  const ctx = await abrirPerfil("f74pecas-", { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: cfg.w, height: cfg.h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await esperar(p, 2500);
  await popular(p); await popularCheio(p);
  await p.evaluate((tema) => { const st = window.app.store; st.setConfig({ tema, idxRecolhido: {} }); const s = st.get(); s.questoes.slice(0, 10).forEach((q) => st.registrarTentativa({ questaoId: q.id, escolha: (q.gabarito + 1) % 2, tempoSeg: 50 })); st.setConfig({}); }, cfg.tema);
  await p.addStyleTag({ content: ".toast, .toasts, #toasts { display:none !important }" });
  await esperar(p, 600);
  return { ctx, p, erros, movel };
}
const ir = async (p, r) => { for (let k = 0; k < 2; k++) { await p.keyboard.press("Escape"); await esperar(p, 100); } await p.evaluate((r) => window.app.navigate(r), r); await esperar(p, 900); };
const foto = async (p, cfg, nome) => { if (SAIDA) await p.screenshot({ path: path.join(SAIDA, `${cfg.n}-${nome}.png`) }); };
const semDegrade = (p) => p.evaluate(() => [...document.querySelectorAll(".btn-foco")].map((b) => getComputedStyle(b).backgroundImage).every((g) => g === "none"));

for (const cfg of [{ w: 1366, h: 900, tema: "claro", n: "d-claro" }, { w: 1366, h: 900, tema: "escuro", n: "d-escuro" }, { w: 390, h: 844, tema: "claro", n: "cel" }]) {
  const { ctx, p, erros, movel } = await sessao(cfg);
  const T = (s) => `[${cfg.n}] ${s}`;

  // Revisões
  await ir(p, "revisoes");
  const rev = await p.evaluate(() => { const f = document.querySelector(".nc-faixa"); const it = f && f.querySelector(".nc-item"); return { faixa: !!f, h: it ? Math.round(it.getBoundingClientRect().height) : 0, antigos: document.querySelectorAll(".rev-cards").length, foco: document.querySelector(".btn-foco")?.className || "", altura: f ? Math.round(f.getBoundingClientRect().height) : 0 }; });
  ok(T("Revisões: números compactos (item ≤ 64 px) no lugar dos cartões"), rev.faixa && rev.h <= 64 && !rev.antigos, JSON.stringify(rev));
  // Com só flashcards vencendo, o botão ainda não aparece (a E5 o leva aos flashcards); quando aparece, é forte.
  ok(T("Revisões: «Revisar tudo em foco» forte e sem degradê (quando há o que revisar em foco)"), (!rev.foco || /btn-primary/.test(rev.foco)) && await semDegrade(p), rev.foco || "sem o botão (só flashcards)");
  await foto(p, cfg, "revisoes");

  // Simulados › Histórico
  await ir(p, "simulados");
  await p.locator(".page-head ~ * button, button").filter({ hasText: /^\s*Histórico\s*$/ }).first().click(); await esperar(p, 700);
  const sim = await p.evaluate(() => { const it = document.querySelector(".nc-faixa .nc-item"); return { h: it ? Math.round(it.getBoundingClientRect().height) : 0, antigos: document.querySelectorAll(".sim-cards").length }; });
  ok(T("Simulados › Histórico: números compactos"), sim.h > 0 && sim.h <= 64 && !sim.antigos, JSON.stringify(sim));
  await foto(p, cfg, "simulados-historico");

  // Flashcards, Erros, Questões: botão de foco do app
  for (const [rota, forte] of [["flashcards", false], ["erros", true], ["pratica", false]]) {
    await ir(p, rota);
    const cls = await p.evaluate(() => document.querySelector(".btn-foco")?.className || "");
    const fortes = await p.evaluate(() => [...document.querySelectorAll("#content .btn-primary, #content .btn-ia")].filter((b) => b.offsetParent && !b.closest(".pos-resp, .erro-card, .card-erro, .err-item")).length);
    const presente = cls || rota === "pratica"; // na Prática o botão some enquanto há questão para praticar
    ok(T(`${rota}: botão de foco no estilo do app (${forte ? "forte" : "verde claro"}), sem degradê`), presente && (!cls ? true : forte ? /btn-primary/.test(cls) : /btn-soft/.test(cls)) && await semDegrade(p), `${cls || "sem o botão"} · fortes na barra: ${fortes}`);
    await foto(p, cfg, rota);
  }

  // Lei Seca e Jurisprudência: ajuda no «i»
  for (const rota of ["leiseca", "jurisprudencia"]) {
    await ir(p, rota);
    const a = await p.evaluate(() => ({ det: document.querySelectorAll("#content details.ed-ajuda").length, i: !!document.querySelector(".page-head .ajuda-tit .info-dica"), guia: !!document.querySelector(".page-head [data-ajuda-guia]") }));
    ok(T(`${rota}: ajuda no «i» ao lado do título (sem «Como funciona» fixo)`), !a.det && a.i && a.guia, JSON.stringify(a));
  }
  await foto(p, cfg, "jurisprudencia");
  await p.locator(".page-head [data-ajuda-guia]").click(); await esperar(p, 900);
  const g = await p.evaluate(() => { const d = document.querySelector('.mm-overlay details.ajuda-sec[data-sec="leijuris"]'); return { aberta: !!(d && d.open), outras: document.querySelectorAll(".mm-overlay details.ajuda-sec[open]").length }; });
  ok(T("«Guia» abre o Guia do sistema na seção da Lei Seca e Jurisprudência"), g.aberta && g.outras === 1, JSON.stringify(g));
  await foto(p, cfg, "guia-secao");

  // Janela: tela cheia só com ícone; Esc sai da tela cheia antes de fechar
  if (!movel) {
    const b = await p.evaluate(() => { const x = document.querySelector(".mm-overlay .mm-full"); return x ? { txt: x.textContent.trim(), rot: x.getAttribute("aria-label") } : null; });
    ok(T("janela: «Tela cheia» só com o ícone e com rótulo"), b && !b.txt && b.rot === "Tela cheia", JSON.stringify(b));
    await p.locator(".mm-overlay .mm-full").click(); await esperar(p, 300);
    const cheia = await p.evaluate(() => !!document.querySelector(".mm-overlay--full"));
    await p.keyboard.press("Escape"); await esperar(p, 400);
    const depois1 = await p.evaluate(() => ({ aberta: !!document.querySelector(".mm-overlay"), cheia: !!document.querySelector(".mm-overlay--full") }));
    await p.keyboard.press("Escape"); await esperar(p, 500);
    const depois2 = await p.evaluate(() => !!document.querySelector(".mm-overlay"));
    ok(T("janela: o 1º Esc sai da tela cheia, o 2º fecha"), cheia && depois1.aberta && !depois1.cheia && !depois2, JSON.stringify({ cheia, depois1, depois2 }));
  } else { await p.keyboard.press("Escape"); await esperar(p, 400); }

  // Índice da Jurisprudência
  await ir(p, "jurisprudencia");
  if (!movel) {
    const ini = await p.evaluate(() => ({ visivel: !!document.querySelector(".idx-lat")?.offsetParent, botao: !!document.querySelector(".idx-lat-abrir")?.offsetParent }));
    await p.locator(".idx-lat-recolher").click(); await esperar(p, 400);
    const rec = await p.evaluate(() => ({ visivel: !!document.querySelector(".idx-lat")?.offsetParent, botao: !!document.querySelector(".idx-lat-abrir")?.offsetParent, guardado: !!(window.app.store.get().config.idxRecolhido || {}).juris }));
    await foto(p, cfg, "juris-indice-recolhido");
    await p.reload(); await esperar(p, 2500); await p.addStyleTag({ content: ".toast, .toasts, #toasts { display:none !important }" }); await ir(p, "jurisprudencia");
    const recarregou = await p.evaluate(() => !document.querySelector(".idx-lat")?.offsetParent && !!document.querySelector(".idx-lat-abrir")?.offsetParent);
    await p.locator(".idx-lat-abrir").click(); await esperar(p, 400);
    const volta = await p.evaluate(() => !!document.querySelector(".idx-lat")?.offsetParent && !document.querySelector(".idx-lat-abrir")?.offsetParent);
    ok(T("índice da Jurisprudência: recolhe, lembra depois de recarregar e volta"), ini.visivel && !ini.botao && !rec.visivel && rec.botao && rec.guardado && recarregou && volta, JSON.stringify({ ini, rec, recarregou, volta }));
  } else {
    const ini = await p.evaluate(() => ({ visivel: !!document.querySelector(".idx-lat")?.offsetParent, botao: !!document.querySelector(".idx-lat-abrir")?.offsetParent }));
    await p.locator(".idx-lat-abrir").click(); await esperar(p, 400);
    const folha = await p.evaluate(() => { const a = document.querySelector(".idx-lat.is-folha"); if (!a) return null; const r = a.getBoundingClientRect(); return { fixo: getComputedStyle(a).position, base: Math.round(innerHeight - r.bottom), topo: Math.round(r.top), fundo: !!document.querySelector(".idx-folha-fundo") }; });
    await foto(p, cfg, "juris-indice-folha");
    await p.keyboard.press("Escape"); await esperar(p, 300);
    const fechou = await p.evaluate(() => !document.querySelector(".idx-lat.is-folha") && !document.querySelector(".idx-folha-fundo"));
    ok(T("celular: o índice não ocupa a tela; «Índice» abre a folha de baixo e o Esc fecha"), !ini.visivel && ini.botao && folha && folha.fixo === "fixed" && folha.base <= 1 && folha.topo > 100 && folha.fundo && fechou, JSON.stringify({ ini, folha, fechou }));
  }
  await foto(p, cfg, "jurisprudencia-indice");

  // Mapa mental: cabeçalho só com ícones e Remover no ···
  await ir(p, "mapas");
  if (await p.locator('[data-action="abrir"]').count()) {
    await p.locator('[data-action="abrir"]').first().click(); await esperar(p, 1000);
    const m = await p.evaluate(() => { const h = document.querySelector(".mm-overlay .mm-head"); return h ? { texto: /Tela cheia|Imprimir|Remover/.test([...h.querySelectorAll(":scope > button")].map((b) => b.textContent).join(" ")), icones: h.querySelectorAll(".mm-ico").length, mais: !!h.querySelector(".mm-mais") } : null; });
    await foto(p, cfg, "mapa-cabecalho");
    if (m && m.mais) { await p.locator(".mm-overlay .mm-mais > summary").click(); await esperar(p, 300); }
    const rem = await p.evaluate(() => !!document.querySelector(".mm-overlay .mm-mais[open] .mm-del"));
    await foto(p, cfg, "mapa-mais");
    ok(T("mapa: cabeçalho sem texto colado ao ícone; Remover dentro do ···"), m && !m.texto && m.icones >= 3 && rem, JSON.stringify({ ...m, rem }));
  } else ok(T("há mapa para abrir"), false);

  ok(T("sem erro de página"), !erros.length, erros.join(" | "));
  await ctx.close();
}
const falhas = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - falhas}/${res.length} OK`);
process.exit(falhas ? 1 : 0);

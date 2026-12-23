// Frente 74, E6: Simulados (README §6.5; D-74m). Cabeçalho fixo nas duas abas («Imprimir folha» no ⋯);
// três escolhas do mesmo tamanho (Rápido · Formato da prova · Personalizado), o Personalizado abre a
// tabela; Histórico com números compactos, linha de evolução, «Registrar simulado externo» dentro da aba e
// aprovado/reprovado pela regra de aprovação. Uso: node dev/e2e/e2e-simulados-74.mjs [pastaCapturas]
import { CFGS, sessao, placar, ir, foto, ev, esperar, nativos, verdes } from "./f74-base.mjs";
const { ok, fim } = placar();
const cab = (p) => ev(p, () => ({ sub: document.querySelector("#content .page-head p.sub")?.textContent.trim(), mais: !!document.querySelector(".sim-mais > summary"), prim: document.querySelectorAll("#content .page-head .btn-primary").length }));
for (const cfg of CFGS) {
  const { ctx, p, erros, movel } = await sessao("f74sim-", cfg);
  const T = (s) => `[${cfg.n}] ${s}`;
  await ir(p, "simulados");
  const c1 = await cab(p);
  const esc = await ev(p, () => [...document.querySelectorAll(".sim-escolhas .sim-escolha")].map((s) => ({ t: s.querySelector(".sim-escolha-tit")?.textContent.trim(), w: Math.round(s.getBoundingClientRect().width), h: Math.round(s.getBoundingClientRect().height), top: Math.round(s.getBoundingClientRect().top) })));
  ok(T("três escolhas: Rápido · Formato da prova · Personalizado"), esc.map((e) => e.t).join("|") === "Rápido|Formato da prova|Personalizado", JSON.stringify(esc));
  ok(T(movel ? "celular: uma embaixo da outra, mesma largura" : "computador: mesmo tamanho, numa linha"), movel ? esc.every((e) => e.w === esc[0].w) : esc.every((e) => Math.abs(e.w - esc[0].w) <= 2 && e.top === esc[0].top && e.h === esc[0].h), JSON.stringify(esc));
  ok(T("a tabela fica escondida até escolher Personalizado"), await ev(p, () => document.querySelector(".sim-setup-card")?.hidden === true));
  ok(T("Formato da prova usa a prova importada inteira"), await ev(p, () => /Banca Sintética/.test(document.querySelectorAll(".sim-escolha")[1].textContent) && /12/.test(document.querySelectorAll(".sim-escolha")[1].textContent)));
  const vd = await verdes(p);
  ok(T("um verde forte (Começar do Rápido)"), vd.length === 1, vd.join(" | "));
  await foto(p, cfg, "sim-novo");
  await p.locator('[data-action="sim-personalizar"]').click(); await esperar(p, 600);
  ok(T("Personalizado abre a tabela"), await ev(p, () => document.querySelector(".sim-setup-card")?.hidden === false && !!document.querySelector(".sim-cotas")));
  // Auditoria F74 (defeito 5): com a tabela aberta continua um verde forte só (o Iniciar da tabela).
  ok(T("«Gerar com IA ✦» discreto; filtro sem select nativo"), await ev(p, () => { const b = document.querySelector('.sim-setup-acoes [data-action="sim-gerar-ia"]'); return !!b && b.classList.contains("btn-ghost") && /✦/.test(b.textContent); }) && (await nativos(p)).select === 0);
  const vdAberto = await verdes(p);
  ok(T("tabela aberta: um verde forte (Iniciar)"), vdAberto.length === 1 && /Iniciar/.test(vdAberto[0]), vdAberto.join(" | "));
  const nRap = () => ev(p, () => parseInt((document.querySelector(".sim-escolha")?.textContent.match(/(\d+) quest/) || [])[1] || "0", 10));
  const rap0 = await nRap();
  await p.locator(".sim-filtros > summary").click(); await esperar(p, 300);
  await p.locator('.campo-escolha[data-action="sim-status"]').click(); await esperar(p, 400);
  await p.locator('.modal-overlay button[data-v="errei"]').last().click(); await esperar(p, 600);
  ok(T("Considerar pelo campo do app"), await ev(p, () => /que errei/.test(document.querySelector('.campo-escolha[data-action="sim-status"]')?.textContent || "")));
  await foto(p, cfg, "sim-personalizado");
  // Auditoria F74 (defeito 1): o filtro do Personalizado não vale no Rápido nem no Formato da prova.
  ok(T("o filtro do Personalizado não muda o Rápido"), (await nRap()) === rap0, `${rap0} → ${await nRap()}`);
  await p.locator('[data-action="sim-personalizar"]').click(); await esperar(p, 500);
  const fp0 = await ev(p, () => window.app.store.get().questoes.filter((q) => q.formato !== "ce" && !q.anulada).length);
  await p.locator('[data-action="sim-rapido"]').click(); await esperar(p, 900);
  const nProva = await ev(p, () => parseInt((document.querySelector(".fq-simresp")?.textContent.match(/\/(\d+)/) || [])[1] || "0", 10));
  ok(T("tabela escondida com filtro: o Rápido começa com o banco todo"), nProva === rap0, `${nProva} de ${rap0} (banco ${fp0})`);
  await p.keyboard.press("Escape"); await esperar(p, 400);
  await p.locator('.modal-overlay button[data-v="descartar"]').last().click(); await esperar(p, 800);
  if (await p.locator(".sim-setup-card[hidden]").count()) { await p.locator('[data-action="sim-personalizar"]').click(); await esperar(p, 500); }
  // Reauditoria F74 (R1): na tabela, o filtro vale. «Pelo edital» oferece e distribui só o que o filtro deixa.
  const dispFiltro = await ev(p, () => [...document.querySelectorAll(".sim-cotas .sim-cota-disp .num")].reduce((a, e) => a + (parseInt(e.textContent, 10) || 0), 0));
  await p.locator('[data-action="modo-edital"]').click(); await esperar(p, 500);
  const maxEdital = await ev(p, () => +(document.querySelector(".modal-overlay .num-input")?.getAttribute("max") || 0));
  await p.locator(".modal-overlay .num-input").last().fill(String(maxEdital)); await esperar(p, 150);
  await p.locator(".modal-overlay button", { hasText: "Distribuir" }).last().click(); await esperar(p, 700);
  const totalTab = await ev(p, () => [...document.querySelectorAll(".sim-cotas input.sim-cota")].reduce((a, e) => a + (parseInt(e.value, 10) || 0), 0));
  ok(T("com o filtro «Só as que errei», «Pelo edital» oferece só o que o filtro deixa e distribui tudo"), maxEdital > 0 && maxEdital < fp0 && totalTab === maxEdital && (!dispFiltro || dispFiltro === maxEdital), `máximo ${maxEdital}, distribuídas ${totalTab}, disponível no filtro ${dispFiltro}, banco ${fp0}`);
  if (!(await p.locator(".sim-filtros[open]").count())) { await p.locator(".sim-filtros > summary").click(); await esperar(p, 300); }
  await p.locator('.campo-escolha[data-action="sim-status"]').click(); await esperar(p, 400);
  await p.locator('.modal-overlay button[data-v="todas"]').last().click(); await esperar(p, 600);
  // ⋯ do cabeçalho
  await p.locator(".sim-mais > summary").click(); await esperar(p, 300);
  ok(T("⋯ do cabeçalho tem «Imprimir folha»"), await ev(p, () => /Imprimir folha/.test(document.querySelector(".sim-mais[open] .doc-mais-pop")?.textContent || "")));
  await p.keyboard.press("Escape"); await p.locator(".sim-mais > summary").click().catch(() => {}); await esperar(p, 200);
  // Histórico
  await p.locator('[data-sub="historico"]').first().click(); await esperar(p, 800);
  const c2 = await cab(p);
  // Auditoria externa (X11): o Histórico não tem o ⋯ (a folha impressa é do simulado montado).
  ok(T("cabeçalho igual nas duas abas, sem botão verde; o ⋯ só no Novo"), c1.sub === c2.sub && c1.mais && !c2.mais && c2.prim === 0, JSON.stringify([c1, c2]));
  const h = await ev(p, () => ({ nums: document.querySelectorAll(".sim-nums .nc-item").length, alt: Math.round(document.querySelector(".sim-nums")?.getBoundingClientRect().height || 0), graf: !!document.querySelector(".sim-grafico svg"), reg: !!document.querySelector('.sim-hist-h [data-action="sim-registrar-externo"]') }));
  ok(T("Histórico: números compactos, evolução e «Registrar» dentro da aba"), h.nums === 4 && h.graf && h.reg && h.alt <= (movel ? 120 : 64), JSON.stringify(h));
  const rg = await ev(p, () => [...document.querySelectorAll(".sim-item")].map((i) => ({ n: i.querySelector(".sim-titulo")?.textContent.trim().slice(0, 60), r: i.querySelector(".sim-regra")?.textContent.trim() || "", tip: i.querySelector(".sim-regra")?.getAttribute("data-tip") || "" })));
  const app_ = rg.find((r) => /no app sintético/.test(r.n)), ext = rg.find((r) => /externo sintético/.test(r.n));
  ok(T("simulado no app: reprovado pelo mínimo do grupo"), !!app_ && /Reprovado/.test(app_.r) && /Específicas|Básicas/.test(app_.tip), JSON.stringify(app_));
  // Auditoria externa (X3): sem nota por grupo, o externo cobre só o mínimo geral: «Regra em parte», nunca «Aprovado».
  ok(T("simulado externo (70%) sem nota por grupo: Regra em parte, com os grupos de fora"), !!ext && /Regra em parte/.test(ext.r) && !/Aprovado/.test(ext.r) && /Fora dele/.test(ext.tip), JSON.stringify(ext));
  await foto(p, cfg, "sim-historico");
  await p.locator('.sim-hist-h [data-action="sim-registrar-externo"]').click(); await esperar(p, 600);
  ok(T("«Registrar simulado externo» abre a janela"), await p.locator(".mm-overlay #sim-nome").count() === 1);
  await p.keyboard.press("Escape"); await esperar(p, 300);
  // Sem regra: nada de veredito.
  await ev(p, () => window.app.store.setRegraAprovacao({ minGeral: "", minGrupo: "" })); await esperar(p, 600);
  ok(T("sem regra, sem veredito"), await ev(p, () => document.querySelectorAll(".sim-regra").length === 0));
  ok(T("sem erro de página"), erros.length === 0, erros.join(" | "));
  await ctx.close();
}
fim();

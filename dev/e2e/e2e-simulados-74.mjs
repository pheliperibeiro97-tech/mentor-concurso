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
  ok(T("«Gerar com IA» é ação de IA; filtro sem select nativo"), await ev(p, () => document.querySelector('.sim-setup-acoes [data-action="sim-gerar-ia"]')?.classList.contains("btn-ia")) && (await nativos(p)).select === 0);
  await p.locator(".sim-filtros > summary").click(); await esperar(p, 300);
  await p.locator('.campo-escolha[data-action="sim-status"]').click(); await esperar(p, 400);
  await p.locator('.modal-overlay button[data-v="errei"]').last().click(); await esperar(p, 600);
  ok(T("Considerar pelo campo do app"), await ev(p, () => /que errei/.test(document.querySelector('.campo-escolha[data-action="sim-status"]')?.textContent || "")));
  await foto(p, cfg, "sim-personalizado");
  await p.locator('.campo-escolha[data-action="sim-status"]').click(); await esperar(p, 400);
  await p.locator('.modal-overlay button[data-v="todas"]').last().click(); await esperar(p, 600);
  // ⋯ do cabeçalho
  await p.locator(".sim-mais > summary").click(); await esperar(p, 300);
  ok(T("⋯ do cabeçalho tem «Imprimir folha»"), await ev(p, () => /Imprimir folha/.test(document.querySelector(".sim-mais[open] .doc-mais-pop")?.textContent || "")));
  await p.keyboard.press("Escape"); await p.locator(".sim-mais > summary").click().catch(() => {}); await esperar(p, 200);
  // Histórico
  await p.locator('[data-sub="historico"]').first().click(); await esperar(p, 800);
  const c2 = await cab(p);
  ok(T("cabeçalho igual nas duas abas, sem botão verde"), c1.sub === c2.sub && c1.mais && c2.mais && c2.prim === 0, JSON.stringify([c1, c2]));
  const h = await ev(p, () => ({ nums: document.querySelectorAll(".sim-nums .nc-item").length, alt: Math.round(document.querySelector(".sim-nums")?.getBoundingClientRect().height || 0), graf: !!document.querySelector(".sim-grafico svg"), reg: !!document.querySelector('.sim-hist-h [data-action="sim-registrar-externo"]') }));
  ok(T("Histórico: números compactos, evolução e «Registrar» dentro da aba"), h.nums === 4 && h.graf && h.reg && h.alt <= (movel ? 120 : 64), JSON.stringify(h));
  const rg = await ev(p, () => [...document.querySelectorAll(".sim-item")].map((i) => ({ n: i.querySelector(".sim-titulo")?.textContent.trim().slice(0, 60), r: i.querySelector(".sim-regra")?.textContent.trim() || "", tip: i.querySelector(".sim-regra")?.getAttribute("data-tip") || "" })));
  const app_ = rg.find((r) => /no app sintético/.test(r.n)), ext = rg.find((r) => /externo sintético/.test(r.n));
  ok(T("simulado no app: reprovado pelo mínimo do grupo"), !!app_ && /Reprovado/.test(app_.r) && /Específicas|Básicas/.test(app_.tip), JSON.stringify(app_));
  ok(T("simulado externo (70%): aprovado pelo mínimo geral"), !!ext && /Aprovado/.test(ext.r), JSON.stringify(ext));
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

// Frente 74, E5: Central de Revisões (README §6.1; D-74k). Números compactos que filtram; barra comum
// (Pendentes | Todas + Disciplina, Tópico, Tipo como campos do app, sem select nativo); «Iniciar» discreto;
// sem pendentes, o foco nos flashcards vencidos. Uso: node dev/e2e/e2e-revisoes-74.mjs [pastaCapturas]
import { CFGS, sessao, placar, ir, foto, ev, esperar, nativos, verdes } from "./f74-base.mjs";
const { ok, fim } = placar();
for (const cfg of CFGS) {
  const { ctx, p, erros } = await sessao("f74rev-", cfg);
  const T = (s) => `[${cfg.n}] ${s}`;
  await ir(p, "revisoes");
  const nv = await nativos(p);
  ok(T("sem select nem caixa nativa"), nv.select === 0 && nv.chk === 0, JSON.stringify(nv));
  const nums = await ev(p, () => [...document.querySelectorAll(".rev-nums .nc-item")].map((b) => ({ tag: b.tagName, v: b.getAttribute("data-v"), h: Math.round(b.getBoundingClientRect().height) })));
  ok(T("4 números compactos, que são botões de filtro"), nums.length === 4 && nums.every((n) => n.tag === "BUTTON" && n.v) && nums.every((n) => n.h <= 64), JSON.stringify(nums));
  ok(T("barra comum com Disciplina, Tópico e Tipo"), await ev(p, () => ["rev-f-disc", "rev-f-top", "rev-f-tipo"].every((a) => document.querySelector(`.campo-escolha[data-action="${a}"]`))));
  await foto(p, cfg, "revisoes");
  await p.locator('.rev-nums [data-v="proxima"]').click(); await esperar(p, 600);
  ok(T("clicar num número filtra e marca o número"), await ev(p, () => document.querySelector('.rev-nums [data-v="proxima"]').getAttribute("aria-pressed") === "true"));
  await p.locator('.rev-nums [data-v="proxima"]').click(); await esperar(p, 600);
  ok(T("clicar de novo volta às pendentes"), await ev(p, () => document.querySelector('.rev-nums [data-v="proxima"]').getAttribute("aria-pressed") === "false"));
  await p.locator('.campo-escolha[data-action="rev-f-disc"]').click(); await esperar(p, 500);
  const nOp = await p.locator(".modal-overlay button[data-v]").count();
  ok(T("Disciplina abre a janela de escolha do app"), nOp >= 2, String(nOp));
  const dId = await ev(p, () => window.app.store.get().disciplinas[0].id);
  await p.locator(`.modal-overlay button[data-v="${dId}"]`).last().click(); await esperar(p, 700);
  ok(T("escolher a disciplina aplica o filtro e mostra «limpar filtros»"), await ev(p, () => !document.querySelector('.campo-escolha[data-action="rev-f-disc"]').classList.contains("is-vazio") && !!document.querySelector(".rev-limpar")));
  await foto(p, cfg, "revisoes-filtro");
  await p.locator(".rev-limpar").click(); await esperar(p, 500);
  const ini = await ev(p, () => [...document.querySelectorAll(".rev-iniciar")].map((b) => b.className));
  ok(T("«Iniciar» de cada revisão é discreto (não é o verde forte)"), ini.every((c) => c.includes("btn-ghost") && !c.includes("btn-primary")), `${ini.length} botões`);
  const vd = await verdes(p);
  ok(T("no máximo um verde forte na tela"), vd.length <= 1, vd.join(" | "));
  ok(T("sem erro de página"), erros.length === 0, erros.join(" | "));
  await ctx.close();
}
fim();

// Frente 74, E5: Caderno de Erros (README §6.3). Erro em linha que abre (enunciado curto, tópico, quantas
// vezes, motivo, data); agrupar Lista · Por tópico · Por motivo; Fonte, Motivo e Ordenar como campos do app;
// «N sem motivo» clicável. Uso: node dev/e2e/e2e-erros-74.mjs [pastaCapturas]
import { CFGS, sessao, placar, ir, foto, ev, esperar, escolha, nativos } from "./f74-base.mjs";
const { ok, fim } = placar();
for (const cfg of CFGS) {
  const { ctx, p, erros } = await sessao("f74err-", cfg);
  const T = (s) => `[${cfg.n}] ${s}`;
  await ir(p, "erros");
  const nv = await nativos(p);
  ok(T("sem select nem caixa nativa"), nv.select === 0 && nv.chk === 0, JSON.stringify(nv));
  const l = await ev(p, () => ({ n: document.querySelectorAll("details.erro-linha").length, abertos: document.querySelectorAll("details.erro-linha[open]").length, alt: Math.max(...[...document.querySelectorAll("details.erro-linha")].map((d) => d.getBoundingClientRect().height)) }));
  ok(T("erros em linhas fechadas e baixas"), l.n >= 4 && l.abertos === 0 && l.alt < 120, JSON.stringify(l));
  ok(T("a linha mostra motivo ou «sem motivo»"), await ev(p, () => !!document.querySelector(".erro-linha-motivo:not(.is-sem)") && !!document.querySelector(".erro-linha-motivo.is-sem")));
  await foto(p, cfg, "erros");
  await p.locator("details.erro-linha > summary").first().click(); await esperar(p, 500);
  ok(T("clicar abre o erro com o detalhe"), await ev(p, () => { const d = document.querySelector("details.erro-linha[open]"); return !!d && !!d.querySelector(".erro-linha-corpo .erro-item")?.checkVisibility(); }));
  await foto(p, cfg, "erros-aberto");
  await p.locator('[data-action="erros-agrupar"][data-v="topico"]').click(); await esperar(p, 600);
  const g = await ev(p, () => ({ h: document.querySelectorAll(".erros-grupo-h").length, aberto: document.querySelectorAll("details.erro-linha[open]").length }));
  ok(T("Por tópico agrupa com títulos e lembra o erro aberto"), g.h >= 2 && g.aberto === 1, JSON.stringify(g));
  await foto(p, cfg, "erros-por-topico");
  await p.locator('[data-action="erros-agrupar"][data-v="motivo"]').click(); await esperar(p, 600);
  ok(T("Por motivo agrupa (com «Sem motivo»)"), await ev(p, () => [...document.querySelectorAll(".erros-grupo-h")].some((h) => /sem motivo/i.test(h.textContent))));
  await p.locator('[data-action="erros-agrupar"][data-v="lista"]').click(); await esperar(p, 500);
  const n0 = await ev(p, () => document.querySelectorAll("details.erro-linha").length);
  await p.locator('[data-action="erros-sem-motivo"]').click(); await esperar(p, 600);
  const n1 = await ev(p, () => ({ n: document.querySelectorAll("details.erro-linha").length, todosSem: [...document.querySelectorAll(".erro-linha-motivo")].every((m) => m.classList.contains("is-sem")) }));
  ok(T("«N sem motivo» filtra os erros sem motivo"), n1.n > 0 && n1.todosSem && await ev(p, () => document.querySelector(".erros-sem-motivo")?.getAttribute("aria-pressed") === "true"), JSON.stringify({ n0, ...n1 }));
  await p.locator('[data-action="erros-sem-motivo"]').click(); await esperar(p, 500);
  await p.locator('.campo-escolha[data-action="erros-ordem"]').click(); await esperar(p, 400);
  await escolha(p, "antigo");
  ok(T("Ordenar pelo campo do app"), await ev(p, () => /Mais antigos/.test(document.querySelector('.campo-escolha[data-action="erros-ordem"]').textContent)));
  await p.locator('.campo-escolha[data-action="erros-motivo"]').click(); await esperar(p, 400);
  await escolha(p, "sem");
  ok(T("Motivo pelo campo do app"), await ev(p, () => /Sem motivo/.test(document.querySelector('.campo-escolha[data-action="erros-motivo"]').textContent)));
  ok(T("sem erro de página"), erros.length === 0, erros.join(" | "));
  await ctx.close();
}
fim();

// Frente 74, E5: Flashcards (README §6.2; D-74l). Cartão de estudo com letra pelo tamanho do texto e ⋯
// (Editar, Remover); lista em linhas com busca, ⋯ por cartão (Editar, Comentar com IA ✦, Mover de tópico,
// Suspender, Remover com Desfazer) e seleção em lote. Uso: node dev/e2e/e2e-flashcards-74.mjs [pastaCapturas]
import { CFGS, sessao, placar, ir, foto, ev, esperar, nativos } from "./f74-base.mjs";
const { ok, fim } = placar();
for (const cfg of CFGS) {
  const { ctx, p, erros } = await sessao("f74fc-", cfg);
  const T = (s) => `[${cfg.n}] ${s}`;
  await ir(p, "flashcards", { topicoId: await ev(p, () => window.__topicoExtenso) });
  const tam = await ev(p, () => document.querySelector(".fc-frente")?.className || "");
  ok(T("cartão longo usa a letra menor (fc-tam-longo)"), /fc-tam-longo/.test(tam), tam);
  ok(T("✎ e × soltos saíram; o cartão tem o ⋯"), await ev(p, () => !!document.querySelector(".fc-mais > summary")));
  await foto(p, cfg, "fc-estudo-longo");
  await ir(p, "flashcards");
  await p.locator('[data-action="toggle-lista"]').first().click(); await esperar(p, 700);
  const lin = await ev(p, () => ({ linhas: document.querySelectorAll(".fc-linha").length, tiles: document.querySelectorAll(".fc-tile").length, busca: !!document.querySelector("[data-fc-busca]") }));
  ok(T("lista em linhas com busca, sem os cartões grandes"), lin.linhas >= 10 && lin.tiles === 0 && lin.busca, JSON.stringify(lin));
  const nv = await nativos(p);
  ok(T("sem select nem caixa nativa"), nv.select === 0 && nv.chk === 0, JSON.stringify(nv));
  await foto(p, cfg, "fc-lista");
  await p.locator("[data-fc-busca]").click(); await p.keyboard.type("sintética 5", { delay: 30 }); await esperar(p, 700);
  const bs = await ev(p, () => ({ n: document.querySelectorAll(".fc-linha").length, foco: document.activeElement?.hasAttribute("data-fc-busca") }));
  ok(T("busca filtra e o cursor continua na busca"), bs.n === 1 && bs.foco, JSON.stringify(bs));
  await p.locator("[data-fc-busca]").fill(""); await p.keyboard.press("Space"); await p.keyboard.press("Backspace"); await esperar(p, 700);
  // ⋯ da linha
  await p.locator(".fc-linha .fc-mais > summary").first().click(); await esperar(p, 300);
  const menu = await ev(p, () => document.querySelector(".fc-linha .fc-mais[open] .doc-mais-pop")?.textContent.replace(/\s+/g, " ").trim() || "");
  ok(T("⋯ da linha: Editar, Comentar com IA ✦, Mover de tópico, Suspender, Remover"), ["Editar", "Comentar com IA", "✦", "Mover de tópico", "Suspender", "Remover"].every((x) => menu.includes(x)), menu);
  await foto(p, cfg, "fc-linha-menu");
  const n0 = await ev(p, () => window.app.store.get().flashcards.length);
  await p.locator('.fc-linha .fc-mais[open] [data-action="del-card"]').click(); await esperar(p, 600);
  ok(T("Remover tira o cartão sem pergunta"), await ev(p, () => window.app.store.get().flashcards.length) === n0 - 1);
  const desf = p.locator(".toast button", { hasText: "Desfazer" });
  ok(T("toast com Desfazer"), await desf.count() >= 1);
  await desf.first().click(); await esperar(p, 600);
  ok(T("Desfazer devolve o cartão"), await ev(p, () => window.app.store.get().flashcards.length) === n0);
  // seleção em lote
  await p.locator('[data-action="fc-selmode"]').click(); await esperar(p, 500);
  await p.locator(".fc-linha .fc-linha-txt").nth(0).click(); await esperar(p, 300);
  await p.locator(".fc-linha .fc-linha-txt").nth(1).click(); await esperar(p, 400);
  ok(T("seleção: 2 marcados e a barra de ações"), await ev(p, () => document.querySelector(".fc-sel-n")?.textContent.includes("2") && document.querySelectorAll(".fc-linha.is-sel").length === 2));
  await foto(p, cfg, "fc-selecao");
  await p.locator('[data-action="fc-sel-suspender"]').click(); await esperar(p, 600);
  ok(T("Suspender em lote marca os dois"), await ev(p, () => window.app.store.get().flashcards.filter((c) => c.suspenso).length) === 2);
  await p.locator('[data-action="fc-sel-todos"]').click(); await esperar(p, 300);
  await p.locator('[data-action="fc-sel-remover"]').click(); await esperar(p, 500);
  await p.locator('.modal-overlay [data-c="ok"]').last().click(); await esperar(p, 700);
  ok(T("Remover em lote pede confirmação e remove"), await ev(p, () => window.app.store.get().flashcards.length) === 0);
  const d2 = p.locator(".toast button", { hasText: "Desfazer" });
  if (await d2.count()) { await d2.first().click(); await esperar(p, 600); }
  ok(T("Desfazer do lote devolve todos"), await ev(p, () => window.app.store.get().flashcards.length) === n0);
  ok(T("sem erro de página"), erros.length === 0, erros.join(" | "));
  await ctx.close();
}
fim();

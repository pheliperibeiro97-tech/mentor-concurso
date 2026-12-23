// Frente 74, E6: Mapas mentais (README §6.4). Lista em linhas (título, tópico, ramos, revisão, data),
// agrupada por disciplina, com busca e filtro do app; «Gerar mapa mental» como ação de IA; seleção para
// imprimir com o ✓ do app; na janela do mapa, «Revisar»/«Agendar revisão» como ação principal e Gerar ✦
// discreto. Uso: node dev/e2e/e2e-mapas-74.mjs [pastaCapturas]
import { CFGS, sessao, placar, ir, foto, ev, esperar, nativos, verdes } from "./f74-base.mjs";
const { ok, fim } = placar();
for (const cfg of CFGS) {
  const { ctx, p, erros } = await sessao("f74map-", cfg);
  const T = (s) => `[${cfg.n}] ${s}`;
  await ir(p, "mapas");
  const nv = await nativos(p);
  ok(T("sem select nem caixa nativa"), nv.select === 0 && nv.chk === 0, JSON.stringify(nv));
  const li = await ev(p, () => ({ n: document.querySelectorAll(".mapa-linha").length, cards: document.querySelectorAll(".mapa-card").length, grupos: [...document.querySelectorAll(".mapa-grupo-h")].map((h) => h.textContent.trim()), meta: document.querySelector(".mapa-linha .mapa-linha-meta")?.textContent || "" }));
  ok(T("mapas em linhas, agrupados por disciplina"), li.n === 2 && li.cards === 0 && li.grupos.length === 2, JSON.stringify(li));
  ok(T("a linha diz ramos, revisão e data"), await ev(p, () => [...document.querySelectorAll(".mapa-linha-meta")].some((m) => /ramos/.test(m.textContent) && /revisar/.test(m.textContent))));
  ok(T("«Gerar mapa mental» é a ação de IA"), await ev(p, () => document.querySelector('[data-action="gerar-mapa"]')?.classList.contains("btn-ia")));
  const vd = await verdes(p);
  ok(T("no máximo um verde forte"), vd.length <= 1, vd.join(" | "));
  await foto(p, cfg, "mapas");
  await p.locator("[data-mapa-busca]").click(); await p.keyboard.type("curto", { delay: 30 }); await esperar(p, 700);
  ok(T("busca filtra e mantém o cursor"), await ev(p, () => document.querySelectorAll(".mapa-linha").length === 1 && document.activeElement?.hasAttribute("data-mapa-busca")));
  await p.locator("[data-mapa-busca]").fill(""); await p.keyboard.press("Space"); await p.keyboard.press("Backspace"); await esperar(p, 700);
  await p.locator('.campo-escolha[data-action="mapa-filtro"]').click(); await esperar(p, 500);
  const dId = await ev(p, () => { const st = window.app.store.get(); const m = st.mapasMentais.find((x) => x.titulo === "Mapa sintético curto"); const t = st.topicos.find((x) => x.id === m.topicoId); return "disc:" + t.disciplinaId; });
  await p.locator(`.modal-overlay button[data-v="${dId}"]`).last().click(); await esperar(p, 700);
  ok(T("filtro por disciplina pelo campo do app"), await ev(p, () => document.querySelectorAll(".mapa-linha").length === 1 && !document.querySelector('.campo-escolha[data-action="mapa-filtro"]').classList.contains("is-vazio")));
  await p.locator('.campo-escolha[data-action="mapa-filtro"]').click(); await esperar(p, 500);
  await p.locator('.modal-overlay button[data-v=""]').last().click(); await esperar(p, 700);
  // Imprimir: modo seleção com o ✓ do app
  await p.locator('[data-action="imprimir-modo"]').first().click().catch(() => {}); await esperar(p, 500);
  const sel = await ev(p, () => ({ modo: !!document.querySelector(".mapas-sel"), chk: [...document.querySelectorAll(".mapa-chk")].filter((b) => b.checkVisibility()).length, role: document.querySelector(".mapa-chk")?.getAttribute("role") }));
  if (sel.modo) {
    await p.locator(".mapa-chk").first().click(); await esperar(p, 300);
    ok(T("Imprimir: o ✓ do app marca (role=checkbox)"), sel.role === "checkbox" && sel.chk === 2 && await ev(p, () => document.querySelector(".mapa-chk").getAttribute("aria-checked") === "true"), JSON.stringify(sel));
    await foto(p, cfg, "mapas-imprimir");
    await p.keyboard.press("Escape"); await esperar(p, 300);
    await ir(p, "mapas");
  } else ok(T("Imprimir: modo seleção"), false, JSON.stringify(sel));
  // janela do mapa
  await p.locator(".mapa-linha", { hasText: "Mapa sintético curto" }).locator(".mapa-linha-txt").click(); await esperar(p, 900);
  const ac = await ev(p, () => [...document.querySelectorAll(".mm-overlay .mm-acoes .mm-acao")].map((b) => ({ t: b.textContent.trim().slice(0, 30), c: b.className })));
  const rev = ac.find((a) => /^Revisar|Agendar revisão/.test(a.t));
  ok(T("janela do mapa: Revisar é a ação principal"), !!rev && /btn-primary/.test(rev.c), JSON.stringify(ac).slice(0, 300));
  ok(T("janela do mapa: Gerar flashcards/questões discretos com ✦"), ac.filter((a) => /Gerar/.test(a.t)).every((a) => /btn-ghost/.test(a.c) && /mm-acao-ia/.test(a.c)) && ac.some((a) => /Gerar/.test(a.t)), JSON.stringify(ac).slice(0, 300));
  await foto(p, cfg, "mapa-janela");
  ok(T("sem erro de página"), erros.length === 0, erros.join(" | "));
  await ctx.close();
}
fim();

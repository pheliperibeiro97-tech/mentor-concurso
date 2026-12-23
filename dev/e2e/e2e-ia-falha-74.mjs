// Frente 74, auditoria final (defeito 7, defeito 8 e melhoria 6): as funções de IA da E9 quando a IA falha.
// A IA simulada responde 503 em tudo: a janela tenta de novo sozinha («O Mentor está tentando de novo…») e, se
// ainda falhar, mostra o motivo e «Tentar de novo» ali mesmo. Com a IA de volta, o botão traz a resposta, sem
// refazer o caminho do menu. Fechar a janela no meio do pedido não dá erro de página.
// Também: «Explicar o artigo» com a conversa já começada pergunta de novo, e a janela leva o título da ação.
// Uso: node dev/e2e/e2e-ia-falha-74.mjs [pastaCapturas]
import { CFGS, sessao, placar, ir, foto, ev, esperar, escolha } from "./f74-base.mjs";
const { ok, fim } = placar();
const estado = { falhar: true, pedidos: 0 };
const ia = ({ sys, stream }) => {
  if (/embed/i.test(sys)) return null;
  estado.pedidos++;
  if (estado.falhar) return { status: 503 };
  if (/Você revisa UM flashcard/.test(sys)) return JSON.stringify({ cartoes: [{ frente: "Qual o prazo sintético?", verso: "Quinze dias (art. 1º da Lei Sintética)." }], motivo: "Frente mais direta.", manter: false });
  if (/revisor jurídico/.test(sys)) return JSON.stringify({ erros: [] });
  if (/análise do Caderno de Erros/.test(sys)) return "**Padrões**\n\nVocê troca prazo simples e prazo em dobro.";
  if (/Você completa o mapa mental/.test(sys)) return JSON.stringify({ acrescimos: [{ pai: "", titulo: "Ramo novo do Mentor", ramos: [] }] });
  if (/pediu a explicação de um ramo/.test(sys)) return "Explicação simulada do ramo.";
  if (stream) return "Explicação simulada do artigo, com a pegadinha.";
  return null;
};
const txtJanela = (p) => ev(p, () => [...document.querySelectorAll(".mm-overlay")].map((o) => o.textContent).join(" ").replace(/\s+/g, " "));
// Espera o botão «Tentar de novo» (depois da tentativa automática) com teto.
async function esperarBotao(p, teto = 60000) {
  const t0 = Date.now(); let viuTentando = false;
  while (Date.now() - t0 < teto) {
    const s = await txtJanela(p);
    if (/tentando de novo/i.test(s)) viuTentando = true;
    if (await p.locator(".mm-overlay [data-ia-tentar]").count()) return { ok: true, viuTentando, ms: Date.now() - t0, s };
    await esperar(p, 400);
  }
  return { ok: false, viuTentando, ms: Date.now() - t0, s: await txtJanela(p) };
}
async function falhaERecupera(p, T, nome, cfg, abrir, sucesso) {
  estado.falhar = true;
  await abrir();
  const r = await esperarBotao(p);
  ok(T(`${nome}: com a IA fora, tenta de novo sozinho e depois oferece «Tentar de novo» com o motivo`), r.ok && r.viuTentando && /A IA não respondeu|sobrecarregad|instável|indisponível|não respondeu/i.test(r.s), `${r.ms} ms · ${r.s.slice(0, 220)}`);
  await foto(p, cfg, `falha-${nome.toLowerCase().replace(/[^a-z]+/g, "-")}`);
  estado.falhar = false;
  await p.locator(".mm-overlay [data-ia-tentar]").last().click(); await esperar(p, 1500);
  const s = await txtJanela(p);
  ok(T(`${nome}: «Tentar de novo» traz a resposta na mesma janela`), sucesso.test(s), s.slice(0, 220));
}

for (const cfg of [CFGS[0], CFGS[2]]) {
  const { ctx, p, erros } = await sessao("f74iaf-", cfg, { ia });
  const T = (s) => `[${cfg.n}] ${s}`;
  // Sem as esperas longas da insistência do provedor (20 s e 45 s): o teste é da janela.
  await ev(p, () => { window.app.store.get().config._esperasInsistir = []; });

  // ---------- Flashcards: Melhorar este cartão ----------
  await ir(p, "flashcards");
  await p.locator('[data-action="toggle-lista"]').first().click(); await esperar(p, 600);
  await falhaERecupera(p, T, "Melhorar cartão", cfg, async () => {
    const linha = p.locator(".fc-linha").first();
    await linha.locator(".fc-mais > summary").click(); await esperar(p, 250);
    await linha.locator('[data-action="fc-melhorar"]').click(); await esperar(p, 300);
  }, /Qual o prazo sintético/);
  await p.keyboard.press("Escape"); await esperar(p, 400);

  // ---------- Erros: Analisar meus erros ----------
  await ir(p, "erros");
  await falhaERecupera(p, T, "Analisar erros", cfg, async () => {
    await p.locator('[data-action="erros-analisar"]').click(); await esperar(p, 300);
  }, /Padrões/);
  await p.keyboard.press("Escape"); await esperar(p, 400);

  // ---------- Mapas: Explicar um ramo e Completar o mapa ----------
  await ir(p, "mapas");
  await p.locator(".mapa-linha", { hasText: "Mapa sintético curto" }).locator(".mapa-linha-txt").click(); await esperar(p, 900);
  await falhaERecupera(p, T, "Explicar um ramo", cfg, async () => {
    await p.locator(".mm-overlay .mm-mais > summary").click(); await esperar(p, 250);
    await p.locator(".mm-overlay .mm-acao-menu", { hasText: "Explicar um ramo" }).click(); await esperar(p, 500);
    await escolha(p, "0"); await esperar(p, 300);
  }, /Explicação simulada do ramo/);
  await p.keyboard.press("Escape"); await esperar(p, 400);
  await falhaERecupera(p, T, "Completar o mapa", cfg, async () => {
    await p.locator(".mm-overlay .mm-mais > summary").first().click(); await esperar(p, 250);
    await p.locator(".mm-overlay .mm-acao-menu", { hasText: "Completar o mapa" }).click(); await esperar(p, 300);
  }, /Ramo novo do Mentor/);
  await p.keyboard.press("Escape"); await esperar(p, 300);

  // Fechar a janela no meio do pedido (IA fora): nada de erro de página, nada gravado.
  estado.falhar = true;
  await p.locator(".mm-overlay .mm-mais > summary").first().click(); await esperar(p, 250);
  await p.locator(".mm-overlay .mm-acao-menu", { hasText: "Completar o mapa" }).click(); await esperar(p, 400);
  await p.keyboard.press("Escape"); await esperar(p, 9000);
  ok(T("fechar a janela no meio do pedido: sem erro e sem janela de falha órfã"), erros.length === 0 && await p.locator(".mm-overlay [data-ia-tentar]").count() === 0, erros.join(" | "));
  for (let k = 0; k < 3; k++) { await p.keyboard.press("Escape"); await esperar(p, 200); }

  // ---------- Lei Seca: Explicar o artigo duas vezes (defeito 8) ----------
  estado.falhar = false;
  const id = await ev(p, () => { const st = window.app.store; const i = st.get().indicacoes.find((x) => x.tipo === "lei" && !x.metaLeitura); st.setIndicacaoPQ(i.id, true); return i.id; });
  await ir(p, "leiseca");
  const mais = p.locator("#content .ed-faixa .ed-faixa-mais > summary"); if (await mais.count()) { await mais.click(); await esperar(p, 250); }
  await p.locator('#content .ed-faixa [data-action="faixa-ler-pq"]').click(); await esperar(p, 1200);
  const art = p.locator(`.ler-art[data-id="${id}"]`);
  const explicar = async () => {
    await art.scrollIntoViewIfNeeded().catch(() => {});
    const bt = art.locator('[data-action="ls-explicar"]');
    for (let k = 0; k < 3 && !(await bt.isVisible()); k++) {
      await ev(p, () => document.querySelectorAll(".ler-mais[open], .ls-mais[open]").forEach((d) => d.removeAttribute("open"))); await esperar(p, 250);
      await ev(p, (id) => document.querySelector(`.ler-art[data-id="${id}"]`)?.scrollIntoView({ block: "center" }), id); await esperar(p, 300);
      await art.locator(".ler-mais > summary").click(); await esperar(p, 500);
    }
    if (!(await bt.isVisible())) {
      const diag = await ev(p, (id) => { const a = document.querySelector(`.ler-art[data-id="${id}"]`); const m = a && a.querySelector(".ler-mais"); const pop = m && m.querySelector(".ls-mais-pop"); const r = pop && pop.getBoundingClientRect(); return { art: !!a, open: !!(m && m.open), pop: !!pop, r: r && [r.x, r.y, r.width, r.height], overlays: document.querySelectorAll(".mm-overlay, .modal-overlay").length, disp: pop && getComputedStyle(pop).display }; }, id);
      await p.screenshot({ path: "../fix-logs/dbg-explicar.png" }); throw new Error("explicar invisível: " + JSON.stringify(diag));
    }
    await bt.click(); await esperar(p, 2200);
  };
  await explicar();
  const tit1 = await ev(p, () => document.querySelector(".mm-overlay .mm-titulo, .mm-overlay h2, .mm-overlay h3")?.textContent.trim() || "");
  ok(T("Explicar o artigo: a janela leva o título da ação"), /Explicar o artigo/.test(tit1), tit1);
  for (let k = 0; k < 2; k++) { await p.keyboard.press("Escape"); await esperar(p, 250); }
  await explicar();
  const n = await ev(p, () => (document.querySelector(".mm-overlay")?.textContent.match(/Explicação simulada do artigo/g) || []).length);
  ok(T("Explicar o artigo com a conversa já começada: pergunta de novo (duas explicações)"), n >= 2, `${n} explicações`);
  await foto(p, cfg, "leiseca-explicar-de-novo");
  for (let k = 0; k < 2; k++) { await p.keyboard.press("Escape"); await esperar(p, 200); }

  ok(T("sem erro de página"), erros.length === 0, erros.join(" | "));
  await ctx.close();
}
fim();

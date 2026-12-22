// Frente 73 (A20 / N29): medidor de alinhamento. Em cada barra, cabeçalho ou linha, mede o CENTRO
// VERTICAL DO TEXTO de cada item visível (não da caixa: um botão de 32 px e um rótulo de 18 px podem
// estar centrados e o texto não) e compara com a mediana dos itens do mesmo recipiente.
// Na E0b só registra; a partir da E1 os testes reprovam acima de `TOLERANCIA_PX`.
//
// Uso como módulo:  import { medirRegua } from "./regua.mjs"; const r = await medirRegua(page, [".ed-barra"]);
// Uso solto (Vite em 1420):  node dev/e2e/regua.mjs <saida.json>   (mede as vistas do Edital do `popular`)
import fs from "node:fs";

export const TOLERANCIA_PX = 1;
// Recipientes da tela Edital: as peças comuns (E1/E2) e o que ainda resta das vistas antigas (Dossiê, E3).
export const RECIPIENTES_EDITAL = [".ed-barra", ".ed-tab tbody tr", ".ed-faixa", ".cur-ctrl", ".cur-aula-head", ".ddx-disc-tit", ".ddx-head", ".ddx-topo", ".cur-disc-h", ".ed-cab", ".ed-cab-tog", ".ed-linha", ".ed-barra-73", ".ed-barra-esq", ".ed-barra-dir"];

// Devolve [{ recipiente, indice, itens: [{ txt, dy }], pior }] com dy em px (positivo = abaixo da mediana).
export async function medirRegua(page, seletores = RECIPIENTES_EDITAL) {
  return page.evaluate((seletores) => {
    const visivel = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"; };
    // Centro do texto: a união das caixas dos nós de texto não vazios (ícones e caixas vazias ficam fora).
    const centroTexto = (el) => {
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let top = Infinity, bot = -Infinity, n;
      while ((n = w.nextNode())) {
        if (!n.textContent.trim() || !n.parentElement || !visivel(n.parentElement)) continue;
        const r = document.createRange(); r.selectNodeContents(n);
        for (const q of r.getClientRects()) { if (q.height) { top = Math.min(top, q.top); bot = Math.max(bot, q.bottom); } }
      }
      return top === Infinity ? null : { c: (top + bot) / 2, linhas: bot - top };
    };
    const out = [];
    for (const sel of seletores) {
      document.querySelectorAll(sel).forEach((rec, indice) => {
        if (!visivel(rec)) return;
        const itens = [];
        for (const filho of rec.children) {
          if (!visivel(filho)) continue;
          const c = centroTexto(filho);
          // Item de várias linhas (nome longo) não entra: a régua vale para as linhas de uma linha só.
          const bx = filho.getBoundingClientRect();
          if (c && c.linhas < 30) itens.push({ txt: filho.textContent.trim().replace(/\s+/g, " ").slice(0, 30), c: c.c, top: bx.top, bot: bx.bottom });
        }
        // Barra que quebra (celular): cada LINHA VISUAL é medida à parte. Itens cujas caixas se
        // sobrepõem na vertical estão na mesma linha.
        itens.sort((a, b) => a.top - b.top);
        const linhas = [];
        for (const it of itens) { const l = linhas.at(-1); if (l && it.top < l.bot - 2) { l.itens.push(it); l.bot = Math.max(l.bot, it.bot); } else linhas.push({ bot: it.bot, itens: [it] }); }
        const lista = [];
        for (const l of linhas) {
          if (l.itens.length < 2) continue;
          const cs = l.itens.map((i) => i.c).sort((a, b) => a - b);
          const med = cs[Math.floor(cs.length / 2)];
          for (const i of l.itens) lista.push({ txt: i.txt, dy: Math.round((i.c - med) * 10) / 10 });
        }
        if (!lista.length) return;
        out.push({ recipiente: sel, indice, itens: lista, pior: Math.max(...lista.map((i) => Math.abs(i.dy))) });
      });
    }
    return out;
  }, seletores);
}

// Resumo: o pior desvio por recipiente (para registrar e, a partir da E1, reprovar).
export function resumoRegua(medidas) {
  const r = {};
  for (const m of medidas) if (!r[m.recipiente] || m.pior > r[m.recipiente].pior) r[m.recipiente] = { pior: m.pior, itens: m.itens };
  return r;
}

if (process.argv[1] && process.argv[1].endsWith("regua.mjs")) {
  const { abrirPerfil } = await import("./perfil.mjs"); const { popular } = await import("./popular.mjs");
  const APP = "http://localhost:1420"; const saida = process.argv[2] || "regua.json"; const tudo = {};
  for (const [w, h, n] of [[1366, 1000, "computador"], [390, 844, "celular"]]) {
    const movel = w <= 560;
    const ctx = await abrirPerfil("regua73-", { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
    await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
    const p = ctx.pages()[0]; await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
    await p.evaluate(() => { const st = window.app.store; const s = st.get(); const d = s.disciplinas[0]; st.addAula("Aula 00 - Introdução", d.id); const a = st.get().aulas.at(-1); st.setAulaTopicos(a.id, s.topicos.filter((t) => t.disciplinaId === d.id).map((t) => t.id)); });
    await p.evaluate(() => window.app.navigate("edital")); await p.waitForTimeout(1200);
    for (const vista of ["modo-estrutura", "modo-resumo", "modo-cursinho"]) {
      await p.locator(`[data-action="${vista}"]`).first().click(); await p.waitForTimeout(700);
      await p.evaluate(() => document.querySelectorAll("details.dossie-disc, details.cur-disc").forEach((d) => (d.open = true))); await p.waitForTimeout(300);
      const exp = p.locator('[data-action="ed-expandir"], [data-action="cur-tudo"], [data-action="dossie-expandir"]').first();
      if (await exp.count() && !/recolher/i.test(await exp.innerText())) { await exp.click(); await p.waitForTimeout(400); }
      tudo[`${n}-${vista}`] = resumoRegua(await medirRegua(p));
    }
    await ctx.close();
  }
  fs.writeFileSync(saida, JSON.stringify(tudo, null, 1));
  for (const [k, v] of Object.entries(tudo)) console.log(k, Object.entries(v).map(([s, x]) => `${s}: ${x.pior}px`).join(" · "));
}

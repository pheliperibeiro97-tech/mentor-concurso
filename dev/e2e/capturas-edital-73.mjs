// Frente 73 (tela Edital): capturas «antes» e «depois» dos MESMOS quadros.
// Uso, com o Vite ligado em 1420:  node dev/e2e/capturas-edital-73.mjs <pasta-de-saída> [p|g]
//   p = edital pequeno (popular + 6 aulas); g = edital grande sintético (400 tópicos de nomes longos, 60 aulas).
//   Sem o 2º argumento, faz os dois.
// Quadros: computador claro e escuro (1366×1000) e celular 390×844. A página rola dentro do `.content`
// (o `fullPage` do Playwright não o alcança): cada quadro sai em fatias r0, r1… rolando o `.content`.
// N3 (auditoria): o roteiro antigo chamava `st.toggleConcluido`, que não existe. Aqui é `toggleTopicoConcluido`.
import { abrirPerfil } from "./perfil.mjs"; import path from "node:path"; import fs from "node:fs";
import { popular } from "./popular.mjs";
import { montarPequeno, montarGrande } from "./editais-73.mjs";
const APP = "http://localhost:1420"; const SAIDA = process.argv[2]; const SO = process.argv[3] || "";
if (!SAIDA) { console.error("informe a pasta de saída"); process.exit(1); }
fs.mkdirSync(SAIDA, { recursive: true });

async function sessao({ w, h, tema }, edital) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("capedital73-", { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; await p.goto(APP + "/"); await p.waitForTimeout(2500);
  if (edital === "p") { await popular(p); await p.evaluate(montarPequeno); } else await p.evaluate(montarGrande);
  await p.evaluate((tema) => window.app.store.setConfig({ tema }), tema);
  await p.evaluate(() => window.app.navigate("edital")); await p.waitForTimeout(1200);
  return { ctx, p };
}
const clicar = async (p, sel) => { const l = p.locator(sel).first(); try { if (await l.count()) { await l.click({ timeout: 4000 }); await p.waitForTimeout(700); return true; } console.log("  sem", sel); } catch (e) { console.log("  falhou", sel); } return false; };
// «Expandir tudo» até abrir tudo: com mais de 40 aulas são dois cliques (D7). O código antigo usava «Tópicos: expandir».
const expandirTudo = async (p) => {
  for (let i = 0; i < 2; i++) {
    const b = p.locator('[data-action="cur-tudo"], [data-action="cur-tops-expandir"]').first();
    if (!(await b.count()) || /recolher/i.test(await b.innerText())) return;
    await clicar(p, '[data-action="cur-tudo"], [data-action="cur-tops-expandir"]');
  }
};
const fechar = async (p) => { await p.keyboard.press("Escape"); await p.waitForTimeout(300); await p.evaluate(() => document.querySelectorAll("details[open].doc-mais").forEach((d) => (d.open = false))); await p.waitForTimeout(200); };

for (const edital of ["p", "g"].filter((x) => !SO || x === SO)) {
  for (const cfg of [{ w: 1366, h: 1000, tema: "claro", n: "d-claro" }, { w: 1366, h: 1000, tema: "escuro", n: "d-escuro" }, { w: 390, h: 844, tema: "claro", n: "cel" }]) {
    const { ctx, p } = await sessao(cfg, edital);
    const pre = `${edital}-${cfg.n}`;
    // Fatias rolando o `.content`: no máximo `max` telas (o grande não precisa de todas as 30).
    const cap = async (x, max = edital === "g" ? 2 : 4) => {
      const alt = await p.evaluate(() => { const c = document.querySelector(".content"); c.scrollTop = 0; return { tot: c.scrollHeight, vis: c.clientHeight }; });
      const n = Math.min(max, Math.max(1, Math.ceil(alt.tot / alt.vis)));
      for (let i = 0; i < n; i++) {
        await p.evaluate((i) => { const c = document.querySelector(".content"); c.scrollTop = i * c.clientHeight; }, i); await p.waitForTimeout(250);
        await p.screenshot({ path: path.join(SAIDA, `${pre}-${x}-r${i}.png`) });
      }
      await p.evaluate(() => { document.querySelector(".content").scrollTop = 0; });
    };
    const capTela = (x) => p.screenshot({ path: path.join(SAIDA, `${pre}-${x}.png`) });
    await clicar(p, '[data-action="modo-estrutura"]'); await cap("1-estrutura");
    const abrirEst = async () => { if (await p.locator('[data-action="ed-recolher"]').count()) await clicar(p, '[data-action="ed-recolher"]'); await clicar(p, '[data-action="ed-expandir"]'); };
    const ordenarEst = async (v) => { if (await clicar(p, '[data-action="ed-ordenar"]')) await clicar(p, `.modal [data-v="${v}"]`); };
    await abrirEst(); await cap("1b-estrutura-aberta");
    await ordenarEst("relevancia"); await abrirEst(); await cap("1c-estrutura-relevancia", 2);
    await ordenarEst("custom");
    if (await clicar(p, '.ed-barra-est .ed-mais > summary')) { await capTela("1d-mais"); await fechar(p); }
    if (await clicar(p, '[data-action="toggle-selmode"]')) { await cap("1e-selecionar", 1); await clicar(p, '[data-action="toggle-selmode"]'); }
    // E4: o ▾ do filtro com as lacunas prontas, uma lacuna escolhida, a busca digitada e o foco de teclado na lista.
    if (await clicar(p, '.ed-barra-73 [data-ft="toggle"]')) {
      await capTela("1f-filtro-aberto");
      if (await clicar(p, '.ed-prontos [data-action="ed-pronto"]:not([disabled])')) { await clicar(p, '.ed-barra-73 [data-ft="toggle"]'); await cap("1g-lacuna-escolhida", 1); }
      await clicar(p, '.ed-barra-73 [data-ft="limpar"]');
    }
    if (await p.locator(".ed-barra-73 .ed-busca").count()) {
      await p.locator(".ed-barra-73 .ed-busca").click(); await p.keyboard.type(edital === "g" ? "decadencia" : "prescri", { delay: 30 }); await p.waitForTimeout(600);
      await capTela("1h-busca"); await p.keyboard.press("Escape"); await p.waitForTimeout(400);
    }
    if (cfg.w > 560) {
      await p.evaluate(() => document.querySelector(".ed-lista [tabindex='0']").focus()); await p.keyboard.press("ArrowDown"); await p.keyboard.press("ArrowRight"); await p.waitForTimeout(200);
      await capTela("1i-teclado");
    }
    await clicar(p, '[data-action="modo-cursinho"]'); await cap("2-cursinho-aula");
    await expandirTudo(p); await cap("2b-cursinho-aula-aberta");
    // E5: a janela «Concluir a Aula NN» da primeira aula com tópico pendente.
    {
      const id = await p.evaluate(() => { const s = window.app.store.get(); const a = s.aulas.find((x) => !x.concluida && (x.topicoIds || []).some((t) => !s.topicos.find((y) => y.id === t).concluido)); return a && a.id; });
      if (id && (await clicar(p, `.chk-concluir[data-action="done-aula"][data-id="${id}"]`))) { await capTela("2c-aula-janela"); await p.keyboard.press("Escape"); await p.waitForTimeout(400); }
    }
    await clicar(p, '[data-action="cur-view"][data-v="topico"]'); await cap("3-cursinho-topico");
    await expandirTudo(p); await cap("3b-cursinho-topico-aberta");
    await clicar(p, '[data-action="cur-view"][data-v="aula"]');
    await clicar(p, '[data-action="modo-resumo"]'); await cap("4-dossie");
    const densOutra = (await p.locator('[data-action="ed-densidade"].on').getAttribute("data-v").catch(() => "cards")) === "cards" ? "lista" : "cards";
    const densAtual = densOutra === "cards" ? "lista" : "cards";
    await clicar(p, `[data-action="ed-densidade"][data-v="${densOutra}"]`); await cap("4b-dossie-outra-densidade");
    await clicar(p, `[data-action="ed-densidade"][data-v="${densAtual}"]`);
    // N22: «Painel» no cabeçalho (computador) ou «Abrir painel» no ··· (celular, onde o botão fica oculto).
    const painelVisivel = await p.locator(".ed-cab-painel").first().isVisible().catch(() => false);
    if (!painelVisivel) await clicar(p, ".ed-grupo-dossie .ed-cab .ed-mais > summary");
    if (await clicar(p, painelVisivel ? ".ed-cab-painel" : '.ed-mais[open] [data-action="ir-dossie-disc"]')) await cap("5-painel-disc", 2);
    // A1: a barra lateral leva de volta ao Edital, não ao painel.
    // E4 (M2): o painel de uma disciplina que tem lacunas, com os chips no topo.
    await p.evaluate(() => { const st = window.app.store; const d = st.get().disciplinas.find((x) => st.get().topicos.some((t) => t.disciplinaId === x.id && !t.naoCai && ((t.peso || 0) >= 50 || t.maisCai))); if (d) window.app.navigate("edital", { dossieDiscId: d.id }); }); await p.waitForTimeout(900);
    await capTela("5c-painel-lacunas");
    await p.evaluate(() => window.app.navigate("edital")); await p.waitForTimeout(800); await cap("5b-edital-apos-painel", 1);
    if (!(await p.locator('[data-action="modo-resumo"]').count())) await clicar(p, '[data-action="ddx-voltar"]');
    await clicar(p, '[data-action="modo-resumo"]');
    if (await clicar(p, '.dossie-lista [data-action="ir-dossie"]')) await cap("6-dossie-topico", 2);
    // E6: o ··· do dossiê do tópico (Perguntar ao Mentor) e o ··· de uma seção (Subir e Descer).
    if (await clicar(p, ".ddx-titulo-linha .ed-mais > summary")) { await capTela("6b-dossie-mais"); await fechar(p); }
    if (await clicar(p, ".dossie-secoes .dossie-sec-mais > summary")) { await capTela("6c-secao-mais"); await fechar(p); }
    // E9: a janela «Relevância» com propostas vindas de uma lista colada (sem IA: a captura não sai para a
    // rede), o fim dela com as fontes, e «Dados do concurso» pelo menu do topo.
    await p.evaluate(async (n) => {
      const st = window.app.store; const s = st.get();
      const linhas = s.disciplinas.flatMap((d) => s.topicos.filter((t) => t.disciplinaId === d.id).slice(0, n).map((t, i) => `${t.nome}${i % 3 === 2 ? "" : `: ${30 - i * 4}%`}`));
      await st.guardarListaRelevancia(linhas.join("\n"));
      window.app.navigate("edital");
    }, edital === "g" ? 6 : 2);
    await p.waitForTimeout(900);
    if (!(await p.locator('[data-action="modo-estrutura"]').count())) await clicar(p, '[data-action="ddx-voltar"]');
    await clicar(p, '[data-action="modo-estrutura"]');
    if (await clicar(p, ".ed-barra-73 .ed-mais > summary") && (await clicar(p, '.doc-mais-pop [data-action="abrir-relevancia"]'))) {
      await capTela("7-relevancia");
      await p.evaluate(() => { const c = document.querySelector(".mm-corpo"); c.scrollTop = c.scrollHeight; }); await p.waitForTimeout(300);
      await capTela("7b-relevancia-fontes");
      await fechar(p);
    }
    if (cfg.w <= 560) await clicar(p, "[data-mbb-mais]"); // no celular, o menu do concurso fica no «Mais»
    if (await clicar(p, ".tb-perfil > summary:visible") && (await clicar(p, "[data-perfil-dados]:visible"))) { await capTela("7c-dados-concurso"); await fechar(p); }
    await ctx.close();
    console.log("ok", pre);
  }
}
console.log("fim");

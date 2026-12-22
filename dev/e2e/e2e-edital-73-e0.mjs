// Frente 73, etapa E0a (defeitos da tela Edital, sem mudar o desenho). node e2e-edital-73-e0.mjs <saida>
// N1  aproveitamento único: o mesmo tópico tem o mesmo % na Estrutura, no Dossiê, no painel e no dossiê
//     do tópico (tentativas do app + questões da sessão); o % desde a 1ª questão, a cor só com 3.
// A1  ir ao Edital pela navegação sai do painel da disciplina.
// A2  «Mais relevantes» ordena pela régua única (Altíssima > Alta > Média > Baixa > Sem classificação >
//     Não cai), com «mais cai» sem % como Alta; o mesmo no painel.
// A4  (superado por A7, E2) aviso dos sem classificação na faixa do Mentor, inteiro no celular.
// A23 o Dossiê imprime o Dossiê (e a Estrutura continua imprimindo a Estrutura).
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-73"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

async function sessao({ w = 1366, h = 900 } = {}) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("f73e0-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  // Cenário: Tutela provisória com tentativas do app (as de `popular`) + 4 questões registradas na
  // sessão (3 certas); um tópico novo só com 2 questões da sessão (% sem cor); relevâncias variadas.
  await p.evaluate(() => {
    const st = window.app.store; const s = st.get(); const T = (n) => s.topicos.find((t) => t.nome === n);
    const iso = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    st.registrarSessao({ fase: "Q", topicoId: T("Tutela provisória").id, tempoSeg: 1200, data: iso, qAcertos: 3, qErros: 1 });
    const novo = st.addTopico(T("Recursos").disciplinaId, "Tópico com duas questões", true);
    st.registrarSessao({ fase: "Q", topicoId: novo.id, tempoSeg: 600, data: iso, qAcertos: 1, qErros: 1 });
    // Direito Civil: Responsabilidade = Não cai; Contratos = Baixa; Prescrição = Sem classificação.
    st.setRelevancia(T("Responsabilidade civil").id, { peso: 0, maisCai: false, naoCai: true });
    st.setRelevancia(T("Contratos em espécie").id, { peso: 15, maisCai: true });
    // Direito Constitucional: Direitos fundamentais = «mais cai» sem % (Alta); Controle = Média (40).
    const df = T("Direitos fundamentais"); df.peso = 0; df.maisCai = true; T("Controle de constitucionalidade").peso = 40;
    T("Recursos").peso = 95; T("Tutela provisória").peso = 85; // as duas Altíssima: decide o peso
    st.setConfig({});
  });
  await p.evaluate(() => { window.print = () => {}; });
  return { ctx, p, erros };
}
const ir = async (p, rota, params) => { await p.evaluate(([r, x]) => window.app.navigate(r, x || {}), [rota, params]); await p.waitForTimeout(800); };
const clicar = async (p, sel) => { await p.locator(sel).first().click(); await p.waitForTimeout(600); };
const idDe = (p, nome) => p.evaluate((n) => window.app.store.get().topicos.find((t) => t.nome === n).id, nome);
// F73 (E2): a Estrutura usa grupos (section.ed-grupo[data-ed-grupo="e:<id>"]) e linhas (.ed-linha[data-id]).
async function abrirTudo(p) {
  if (await p.locator('[data-action="ed-recolher"]').count()) { await p.locator('[data-action="ed-recolher"]').first().click(); await p.waitForTimeout(400); }
  if (await p.locator('[data-action="ed-expandir"]').count()) { await p.locator('[data-action="ed-expandir"]').first().click(); await p.waitForTimeout(400); }
}
async function ordenar(p, v) { await p.locator('[data-action="ed-ordenar"]').first().click(); await p.waitForTimeout(300); await p.locator(`.modal [data-v="${v}"]`).last().click(); await p.waitForTimeout(500); }
const discDe = (p, nome) => p.evaluate((n) => window.app.store.get().disciplinas.find((d) => d.nome === n).id, nome);

{
  const { ctx, p, erros } = await sessao();
  const idTut = await idDe(p, "Tutela provisória"); const idNovo = await idDe(p, "Tópico com duas questões");
  const esperado = await p.evaluate((id) => window.app.store.aproveitamentoTopico(id), idTut);
  const appSo = await p.evaluate((id) => window.app.store.dossie(id), idTut);
  ok("N1: o índice soma tentativas do app e questões da sessão", esperado.feitas === appSo.totalTentativas + 4 && esperado.acertos === appSo.acertos + 3, JSON.stringify(esperado));
  const pct = `${esperado.pct}%`;

  // Estrutura
  await ir(p, "edital"); await clicar(p, '[data-action="modo-estrutura"]');
  await abrirTudo(p);
  const celEst = (id) => p.evaluate((id) => { const s = document.querySelector(`.ed-grupo-est .ed-linha[data-id="${id}"] .ed-d-ap .ed-sem`); return s ? { txt: s.textContent.trim(), cls: s.className } : null; }, id);
  const e1 = await celEst(idTut);
  ok("N1: Estrutura mostra o % do índice (não «Sem dado»)", e1 && e1.txt === pct, JSON.stringify(e1));
  const e2 = await celEst(idNovo);
  ok("N1: com 2 questões, o % aparece sem a cor do semáforo", e2 && e2.txt === "50%" && e2.cls.includes("ed-sem-na"), JSON.stringify(e2));

  // Dossiê (cards)
  await clicar(p, '[data-action="modo-resumo"]');
  await clicar(p, '[data-action="ed-densidade"][data-v="cards"]'); // F73 E3: «Cards | Lista»
  if (await p.locator('[data-action="dossie-recolher"]').count()) await clicar(p, '[data-action="dossie-recolher"]');
  await clicar(p, '[data-action="dossie-expandir"]');
  const card = await p.evaluate((id) => { const c = document.querySelector(`.ddx-card[data-id="${id}"] .ddx-card-ap .ed-sem`); return c ? c.textContent.trim() : null; }, idTut);
  ok("N1: card do Dossiê com o mesmo %", card === pct, String(card));
  const cardNovo = await p.evaluate((id) => { const c = document.querySelector(`.ddx-card[data-id="${id}"] .ddx-card-ap .ed-sem`); return c ? c.className : null; }, idNovo);
  ok("N1: card com 2 questões sem cor (ed-sem-na)", cardNovo && cardNovo.includes("ed-sem-na"), String(cardNovo));

  // A23: o Dossiê imprime o Dossiê
  await clicar(p, '[data-action="imprimir"]');
  const pr = await p.evaluate(() => { const a = document.getElementById("print-area"); return a ? { h1: a.querySelector("h1")?.textContent || "", tab: a.querySelectorAll("table.print-tab").length, txt: a.textContent } : null; });
  ok("A23: Imprimir no Dossiê imprime o Dossiê (tabela por disciplina)", pr && /Dossiê por tópico/.test(pr.h1) && pr.tab === 4, JSON.stringify({ h1: pr && pr.h1, tab: pr && pr.tab }));
  ok("A23: a tabela usa o mesmo aproveitamento", pr && pr.txt.includes(pct));
  await clicar(p, '[data-action="modo-estrutura"]'); await clicar(p, '[data-action="imprimir"]');
  const pr2 = await p.evaluate(() => { const a = document.getElementById("print-area"); return { h1: a.querySelector("h1")?.textContent || "", tab: a.querySelectorAll("table.print-tab").length }; });
  // F73 E7 (D22/N15): a Estrutura também imprime em tabela; o que vale é não imprimir o Dossiê.
  ok("A23: a Estrutura continua imprimindo a Estrutura", /^Edital/.test(pr2.h1) && !/Dossiê/.test(pr2.h1), JSON.stringify(pr2));

  // Painel da disciplina
  const discPC = await discDe(p, "Direito Processual Civil");
  await ir(p, "edital", { dossieDiscId: discPC });
  const pain = await p.evaluate((id) => { const l = document.querySelector(`.ddx-painel-lista .ed-linha[data-id="${id}"] .ddx-ap`); return l ? l.textContent.replace(/\s+/g, " ").trim() : null; }, idTut);
  ok("N1: painel mostra o mesmo % no tópico", pain !== null && pain.includes(String(esperado.pct)), String(pain));
  const painNovo = await p.evaluate((id) => { const l = document.querySelector(`.ddx-painel-lista .ed-linha[data-id="${id}"] .ddx-ap`); return l ? l.textContent.replace(/\s+/g, " ").trim() : null; }, idNovo);
  ok("N1: painel mostra o % desde a 1ª questão (sem «Resolva ≥3»)", painNovo !== null && painNovo.includes("50") && !/Resolva/.test(painNovo), String(painNovo));

  // A1: a navegação sai do painel
  await ir(p, "edital");
  ok("A1: Edital pela navegação sai do painel", (await p.locator(".ddx-topo").count()) === 0 && (await p.locator('[data-action="modo-resumo"]').count()) > 0);
  await clicar(p, '[data-action="modo-resumo"]'); await clicar(p, '[data-action="ir-dossie-disc"]');
  ok("A1: o «painel» do Dossiê ainda abre o painel", (await p.locator(".ddx-topo").count()) === 1);
  await ir(p, "hoje"); await ir(p, "edital");
  ok("A1: voltar ao Edital por outra tela também sai do painel", (await p.locator(".ddx-topo").count()) === 0);
  await ir(p, "edital", { dossieDiscId: discPC });
  ok("A1: a navegação que pede o painel abre o painel", (await p.locator(".ddx-topo").count()) === 1);

  // Dossiê do tópico
  await ir(p, "edital", { dossieTopicoId: idTut });
  const ds = await p.evaluate(() => (document.querySelector(".scorecard.ddx-cards3") || {}).textContent || ""); // E6: os cartões comuns
  ok("N1: dossiê do tópico com o mesmo % e as mesmas questões feitas", ds.includes(pct) && ds.includes(String(esperado.feitas)), ds.replace(/\s+/g, " ").slice(0, 120));

  // A2: ordenação pela régua única
  await ir(p, "edital"); await clicar(p, '[data-action="modo-estrutura"]');
  await ordenar(p, "relevancia");
  await abrirTudo(p);
  const ordem = (disc) => p.evaluate((dn) => { const s = window.app.store.get(); const d = s.disciplinas.find((x) => x.nome === dn); const el = document.querySelector(`[data-ed-grupo="e:${d.id}"]`); return [...el.querySelectorAll(".ed-linha[data-id]")].map((b) => s.topicos.find((t) => t.id === b.dataset.id).nome); }, disc);
  const oCivil = await ordem("Direito Civil");
  ok("A2: Baixa > Sem classificação > Não cai", JSON.stringify(oCivil) === JSON.stringify(["Contratos em espécie", "Prescrição e decadência", "Responsabilidade civil"]), oCivil.join(" | "));
  const oConst = await ordem("Direito Constitucional");
  ok("A2: «mais cai» sem % (Alta) antes de Média", oConst[0] === "Direitos fundamentais", oConst.join(" | "));
  const oPC = await ordem("Direito Processual Civil");
  ok("A2: dentro do nível, o maior peso primeiro", oPC[0] === "Recursos" && oPC[1] === "Tutela provisória", oPC.join(" | "));
  await ordenar(p, "custom");
  const discCivil = await discDe(p, "Direito Civil");
  await ir(p, "edital", { dossieDiscId: discCivil });
  const oPainel = await p.evaluate(() => { const s = window.app.store.get(); return [...document.querySelectorAll(".ddx-painel-lista .ed-linha[data-id]")].map((b) => s.topicos.find((t) => t.id === b.dataset.id).nome); });
  ok("A2: o painel ordena pela mesma régua", JSON.stringify(oPainel) === JSON.stringify(["Contratos em espécie", "Prescrição e decadência", "Responsabilidade civil"]), oPainel.join(" | "));
  await ir(p, "edital");
  ok("sem erro de página (computador)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// A4: celular 390
{
  const { ctx, p, erros } = await sessao({ w: 390, h: 844 });
  await ir(p, "edital"); await clicar(p, '[data-action="modo-estrutura"]');
  // A4 foi superado por A7 (E2): o aviso dos sem classificação vive na faixa do Mentor, com botões
  // de texto inteiro («Relevância» (E9), «Classificar por disciplina»), sem palavras coladas.
  const av = await p.evaluate(() => [...document.querySelectorAll(".ed-faixa button")].map((b) => ({ txt: b.innerText.replace(/\s+/g, " ").trim(), alt: Math.round(b.getBoundingClientRect().height), dentro: b.getBoundingClientRect().right <= innerWidth + 0.5 })));
  ok("A4/A7: botões da faixa com os nomes inteiros", av.some((x) => x.txt === "Relevância") && av.some((x) => x.txt === "Classificar por disciplina"), JSON.stringify(av));
  ok("A4/A7: botões da faixa dentro da tela, alvo ≥ 40 px", av.length >= 2 && av.every((x) => x.dentro && x.alt >= 40), JSON.stringify(av));
  await p.locator(".ed-faixa").first().screenshot({ path: path.join(OUT, "a4-faixa-390.png") });
  ok("sem erro de página (celular)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

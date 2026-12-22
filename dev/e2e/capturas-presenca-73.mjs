// Frente 73, E11: capturas do Mentor como presença. node capturas-presenca-73.mjs <saida> [p|g]
// p1 Estrutura (faixa, revisão vencida na linha) · p2 a faixa com os outros avisos abertos · p3 balão do anel
// (projeção) · p4 balão do cabeçalho da disciplina (números) · p5 o ··· da barra (Sortear ponto) · p6 Dados do
// concurso · p7 painel da disciplina (análise do Mentor) · p8 balão do cartão Concluídos · p9 a arguição no chat.
// Os balões só no computador. A IA é simulada: só a análise do painel responde texto.
import { abrirPerfil } from "./perfil.mjs"; import path from "node:path"; import fs from "node:fs";
import { popular } from "./popular.mjs";
import { montarPequeno, montarGrande } from "./editais-73.mjs";
const APP = "http://localhost:1420"; const SAIDA = process.argv[2]; const SO = process.argv[3] || "";
if (!SAIDA) { console.error("informe a pasta de saída"); process.exit(1); }
fs.mkdirSync(SAIDA, { recursive: true });
const ANALISE = "Direito Civil está no caminho: 1 de 4 tópicos concluídos e 75% de aproveitamento em 12 questões. Responsabilidade civil é o ponto fraco (50%). Próximo passo: uma rodada de 10 questões de Responsabilidade civil e a revisão de Prescrição, que venceu há 3 dias.";

// Estado comum do «antes» e do «depois»: prova em 90 dias, uma revisão vencida, tópicos concluídos em
// semanas diferentes (o «antes» ignora o concluidoEm), um par de tópicos parecidos em duas disciplinas e uma
// retificação já achada pelo Mentor (dados novos que só o «depois» lê).
export function prepararPresenca(edital) {
  const st = window.app.store; const s = st.get();
  const hoje = new Date(); const dia = (n) => new Date(hoje.getTime() + n * 86400000).toISOString().slice(0, 10);
  st.setConfig({ dataProva: dia(90), iaProvider: "gemini", iaKey: "chave-simulada", iaKeyReserva: "" });
  const civ = s.disciplinas.find((d) => /Civil/.test(d.nome) && !/Processual/.test(d.nome));
  const outra = s.disciplinas.find((d) => d.id !== civ.id);
  const topsCiv = s.topicos.filter((t) => t.disciplinaId === civ.id);
  // Revisão vencida há 3 dias no 2º tópico de Civil.
  const rev = topsCiv[1] || topsCiv[0];
  st.agendarRevisaoTopico(rev.id);
  const r = s.revisoesTopico.find((x) => x.topicoId === rev.id); if (r) r.proxima = dia(-3);
  // Concluídos com data nas últimas três semanas.
  let k = 0;
  for (const t of s.topicos) { if (!t.concluido && k < 12 && t.disciplinaId !== civ.id) { t.concluido = true; t.concluidoEm = new Date(hoje.getTime() - (2 + k * 3.5) * 86400000).toISOString(); k++; } else if (t.concluido && !t.concluidoEm) t.concluidoEm = new Date(hoje.getTime() - 20 * 86400000).toISOString(); }
  // Par repetido (dado novo da E11).
  const a = st.addTopico(civ.id, "Responsabilidade civil do Estado", true);
  const b = st.addTopico(outra.id, "Responsabilidade civil do Estado e dos agentes públicos", true);
  s.mentorRepetidos = [{ id: "rep_cap", a: a.id, b: b.id, ia: "sim", em: new Date().toISOString() }];
  s.concurso = { ...(s.concurso || {}), banca: "VUNESP", cargo: "Escrevente", ano: "2026" };
  const alvoRet = st._retificacaoAlvo ? (st._retificacaoAlvo() || {}).alvo || "" : "";
  s.mentorRetificacao = { em: new Date().toISOString(), alvo: alvoRet, achou: true, data: dia(-5), titulo: "Edital de retificação nº 2", url: "https://exemplo.org/retificacao.pdf" };
  st.setConfig({});
  return { disc: civ.id, rev: rev.id };
}

async function sessao({ w, h, tema }, edital) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("cappres73-", { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (u.startsWith("https://generativelanguage.googleapis.com/")) {
      const corpo = r.request().postData() || "";
      const texto = /desempenho na disciplina/i.test(corpo) ? ANALISE : JSON.stringify({ r: [] });
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: texto }] } }] }) });
    }
    return (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) ? r.continue() : r.abort();
  });
  const p = ctx.pages()[0]; await p.goto(APP + "/"); await p.waitForTimeout(2500);
  if (edital === "p") { await popular(p); await p.evaluate(montarPequeno); } else await p.evaluate(montarGrande);
  await p.evaluate((tema) => window.app.store.setConfig({ tema }), tema);
  const alvo = await p.evaluate(prepararPresenca, edital);
  await p.evaluate(() => window.app.navigate("edital")); await p.waitForTimeout(1500);
  return { ctx, p, alvo };
}
const clicar = async (p, sel) => { const l = p.locator(sel).first(); try { if (await l.count()) { await l.click({ timeout: 4000 }); await p.waitForTimeout(600); return true; } console.log("  sem", sel); } catch (e) { console.log("  falhou", sel); } return false; };
// O balão só abre com o mouse em movimento depois de um clique (N5).
const balao = async (p, sel) => { const l = p.locator(sel).first(); if (!(await l.count())) { console.log("  sem", sel); return false; } await p.mouse.move(700, 160); await p.mouse.move(650, 150); await l.scrollIntoViewIfNeeded(); await l.hover(); await p.waitForTimeout(900); return true; };

const CONFIGS = [
  { nome: "claro", w: 1366, h: 900, tema: "claro" },
  { nome: "escuro", w: 1366, h: 900, tema: "escuro" },
  { nome: "celular", w: 390, h: 844, tema: "claro" },
];
for (const edital of SO ? [SO] : ["p", "g"]) {
  for (const cfg of CONFIGS) {
    const pre = `${edital === "g" ? "grande" : "pequeno"}-${cfg.nome}`;
    const { ctx, p, alvo } = await sessao(cfg, edital);
    const pc = cfg.w > 560;
    const cap = async (n) => { await p.screenshot({ path: path.join(SAIDA, `${pre}-${n}.png`) }); };
    await clicar(p, '[data-action="modo-estrutura"]');
    await p.evaluate((d) => { const g = document.querySelector(`.ed-grupo[data-ed-grupo="e:${d}"]`); if (g && !g.hasAttribute("data-aberta")) g.querySelector("[data-ed-tog]")?.click(); }, alvo.disc);
    await p.waitForTimeout(500);
    await cap("p1-estrutura");
    if (await clicar(p, ".ed-faixa-mais > summary")) { await cap("p2-faixa-avisos"); await clicar(p, ".ed-faixa-mais > summary"); }
    if (pc) {
      if (await balao(p, ".ed-cob")) await cap("p3-anel");
      if (await balao(p, `.ed-grupo[data-ed-grupo="e:${alvo.disc}"] .ed-cab-conta`)) await cap("p4-cabecalho");
      if (await balao(p, `.ed-linha[data-id="${alvo.rev}"] .ed-l-sinal > *`)) await cap("p4b-revisao-vencida");
      await p.mouse.move(5, 5);
    }
    // M11: ligado só para esta captura (o padrão é desligado).
    await p.evaluate(() => { const st = window.app.store; st.get().concurso.provaOral = true; st.setConfig({}); window.app.refresh(); }); await p.waitForTimeout(500);
    if (await clicar(p, ".ed-barra-est .ed-mais > summary, .ed-barra .ed-mais > summary")) { await cap("p5-menu-barra"); await p.keyboard.press("Escape"); await p.waitForTimeout(300); }
    await p.evaluate(async () => { const m = await import("/src/screens/concurso-dados.js"); m.abrirDadosConcurso(window.app, {}); }); await p.waitForTimeout(700);
    await cap("p6-dados-concurso");
    await p.keyboard.press("Escape"); await p.waitForTimeout(400);
    await p.evaluate((d) => { const b = document.createElement("button"); b.setAttribute("data-action", "ir-dossie-disc"); b.setAttribute("data-id", d); b.hidden = true; document.querySelector(".content .ed-lista").appendChild(b); b.click(); }, alvo.disc);
    await p.waitForTimeout(2500); await cap("p7-painel");
    if (pc) { const card = '.sc-pilar:has(.sc-rot:text-is("Concluídos")) .sc-sub'; if (await balao(p, card)) await cap("p8-painel-concluidos"); await p.mouse.move(5, 5); }
    // A arguição: sorteio pelo ··· da barra do Edital.
    await p.evaluate(() => window.app.navigate("edital")); await p.waitForTimeout(900);
    await clicar(p, '[data-action="modo-estrutura"]');
    await p.waitForFunction(() => !window.app.store.statusMentorRelevancia().rodando, null, { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(600);
    if (await clicar(p, ".ed-barra-est .ed-mais > summary, .ed-barra .ed-mais > summary") && await clicar(p, '[data-action="sortear-ponto"]')) { await p.waitForTimeout(900); await cap("p9-arguicao"); }
    await ctx.close();
    console.log("ok", pre);
  }
}

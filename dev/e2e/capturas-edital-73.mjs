// Frente 73 (tela Edital): capturas «antes» e «depois» dos MESMOS quadros.
// Uso, com o Vite ligado em 1420:  node dev/e2e/capturas-edital-73.mjs <pasta-de-saída> [p|g]
//   p = edital pequeno (popular + 6 aulas); g = edital grande sintético (400 tópicos de nomes longos, 60 aulas).
//   Sem o 2º argumento, faz os dois.
// Quadros: computador claro e escuro (1366×1000) e celular 390×844. A página rola dentro do `.content`
// (o `fullPage` do Playwright não o alcança): cada quadro sai em fatias r0, r1… rolando o `.content`.
// N3 (auditoria): o roteiro antigo chamava `st.toggleConcluido`, que não existe. Aqui é `toggleTopicoConcluido`.
import { abrirPerfil } from "./perfil.mjs"; import path from "node:path"; import fs from "node:fs";
import { popular } from "./popular.mjs";
const APP = "http://localhost:1420"; const SAIDA = process.argv[2]; const SO = process.argv[3] || "";
if (!SAIDA) { console.error("informe a pasta de saída"); process.exit(1); }
fs.mkdirSync(SAIDA, { recursive: true });

// Edital pequeno: o de `popular` + 6 aulas, 2 tópicos concluídos e pesos variados (inclui «mais cai» sem %).
function montarPequeno() {
  const st = window.app.store; const s = st.get(); const T = (n) => s.topicos.find((t) => t.nome === n);
  const D = (n) => s.disciplinas.find((d) => d.nome === n);
  const mk = (disc, nome, tops) => { st.addAula(nome, D(disc).id); const a = st.get().aulas.at(-1); st.setAulaTopicos(a.id, tops.map((x) => T(x).id)); };
  mk("Direito Civil", "Aula 00 - Introdução e responsabilidade civil", ["Responsabilidade civil"]);
  mk("Direito Civil", "Aula 01 - Contratos em espécie I", ["Contratos em espécie", "Prescrição e decadência"]);
  mk("Direito Processual Civil", "Aula 01 - Tutela provisória", ["Tutela provisória"]);
  mk("Direito Processual Civil", "Aula 02 - Recursos e cumprimento", ["Recursos", "Cumprimento de sentença"]);
  mk("Direito Constitucional", "Aula 01 - Direitos fundamentais", ["Direitos fundamentais"]);
  mk("Direito Penal", "Aula 01 - Teoria do crime", ["Teoria do crime"]);
  st.toggleTopicoConcluido(T("Responsabilidade civil").id);
  st.toggleTopicoConcluido(T("Recursos").id);
  T("Recursos").peso = 95; T("Tutela provisória").peso = 85; T("Teoria do crime").peso = 60;
  T("Direitos fundamentais").maisCai = true; // «mais cai» sem %: o caso do A2
  st.setConfig({});
}

// Edital grande: 10 disciplinas × 40 tópicos de nomes longos (400), 6 aulas por disciplina (60),
// cada aula com 4 a 8 tópicos e o nome longo do cursinho; ~1/6 concluídos; relevância variada.
function montarGrande() {
  const st = window.app.store; const s = st.get();
  s.meta.onboarded = true;
  s.concurso = { nome: "Concurso sintético grande", dataProva: "2027-06-01" };
  const discs = ["Direito Civil", "Direito Processual Civil", "Direito Constitucional", "Direito Penal", "Direito Processual Penal",
    "Direito Administrativo", "Direito Tributário", "Direito Empresarial", "Direito do Consumidor", "Direito da Criança e do Adolescente"];
  const temas = ["Disposições gerais e princípios informadores", "Competência, atribuições e limites da atuação", "Prazos, prescrição, decadência e preclusão",
    "Responsabilidade, sanções e efeitos do descumprimento", "Procedimentos especiais previstos na legislação extravagante", "Jurisprudência consolidada dos tribunais superiores sobre o tema"];
  const tops = [];
  discs.forEach((dn, di) => {
    const d = st.addDisciplina(dn, true);
    for (let k = 0; k < 40; k++) {
      const nome = `${k + 1}. ${temas[k % temas.length]} em ${dn.replace("Direito ", "").toLowerCase()}: ${k % 3 ? "regime jurídico, hipóteses de cabimento, requisitos e consequências práticas" : "conceito"}${k % 5 === 0 ? " · natureza jurídica · classificação doutrinária · entendimento do STJ e do STF" : ""}`;
      const t = st.addTopico(d.id, nome, true); tops.push(t);
      const r = (di * 40 + k) % 9;
      if (r === 0) t.peso = 95; else if (r === 1) t.peso = 70; else if (r === 2) t.peso = 40; else if (r === 3) t.peso = 15; else if (r === 4) t.maisCai = true; else if (r === 5) t.naoCai = true;
      if ((di * 40 + k) % 6 === 0) t.concluido = true;
    }
  });
  // questões e tentativas em parte dos tópicos (aproveitamento real)
  tops.forEach((t, i) => { if (i % 4) return; for (let k = 0; k < 5; k++) { const q = st.addQuestao({ topicoId: t.id, enunciado: `Questão sintética G${i}-${k}`, alternativas: ["certo", "errado"], gabarito: 0 }); if (q && k < 4) st.registrarTentativa({ questaoId: q.id, escolha: (i + k) % 3 ? 0 : 1, tempoSeg: 60 }); } });
  const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  for (let dd = 0; dd < 8; dd++) { const d = new Date(); d.setDate(d.getDate() - dd); st.registrarSessao({ fase: "E", topicoId: tops[dd * 37].id, tempoSeg: 2700, data: iso(d) }); }
  const ds = st.get().disciplinas;
  ds.forEach((d, di) => {
    const dt = tops.filter((t) => t.disciplinaId === d.id);
    for (let a = 0; a < 6; a++) {
      st.addAula(`Aula ${String(a).padStart(2, "0")} - ${d.nome}: ${temas[a % temas.length].toLowerCase()} (parte ${a + 1} de 6, com exercícios comentados)`, d.id);
      const au = st.get().aulas.at(-1); const n = 4 + ((di + a) % 5);
      st.setAulaTopicos(au.id, dt.slice(a * 6, a * 6 + n).map((t) => t.id));
    }
  });
  st.setConfig({});
}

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
    await p.evaluate(() => document.querySelectorAll("details.ed-disc-acc").forEach((d) => (d.open = true))); await p.waitForTimeout(400); await cap("1b-estrutura-aberta");
    await p.selectOption("#ed-top-sort", "relevancia").catch(() => console.log("  sem ordenar")); await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelectorAll("details.ed-disc-acc").forEach((d) => (d.open = true))); await p.waitForTimeout(300); await cap("1c-estrutura-relevancia", 2);
    await p.selectOption("#ed-top-sort", "custom").catch(() => {}); await p.waitForTimeout(400);
    if (await clicar(p, '.ed-barra-mais > summary')) { await capTela("1d-mais"); await fechar(p); }
    if (await clicar(p, '[data-action="toggle-selmode"]')) { await cap("1e-selecionar", 1); await clicar(p, '[data-action="toggle-selmode"]'); }
    await clicar(p, '[data-action="modo-cursinho"]'); await cap("2-cursinho-aula");
    await clicar(p, '[data-action="cur-tops-expandir"]'); await cap("2b-cursinho-aula-aberta");
    await clicar(p, '[data-action="cur-view"][data-v="topico"]'); await cap("3-cursinho-topico");
    await clicar(p, '[data-action="cur-tops-expandir"]'); await cap("3b-cursinho-topico-aberta");
    await clicar(p, '[data-action="cur-view"][data-v="aula"]');
    await clicar(p, '[data-action="modo-resumo"]'); await cap("4-dossie");
    await clicar(p, '[data-action="ed-densidade"]'); await cap("4b-dossie-outra-densidade");
    await clicar(p, '[data-action="ed-densidade"]');
    if (await clicar(p, '[data-action="ir-dossie-disc"]')) await cap("5-painel-disc", 2);
    // A1: a barra lateral leva de volta ao Edital, não ao painel.
    await p.evaluate(() => window.app.navigate("edital")); await p.waitForTimeout(800); await cap("5b-edital-apos-painel", 1);
    if (!(await p.locator('[data-action="modo-resumo"]').count())) await clicar(p, '[data-action="ddx-voltar"]');
    await clicar(p, '[data-action="modo-resumo"]');
    if (await clicar(p, '.dossie-lista [data-action="ir-dossie"]')) await cap("6-dossie-topico", 2);
    await ctx.close();
    console.log("ok", pre);
  }
}
console.log("fim");

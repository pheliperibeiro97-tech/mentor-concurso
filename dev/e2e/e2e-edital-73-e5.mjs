// Frente 73, etapa E5 (aula concluída, dado novo). node e2e-edital-73-e5.mjs <saida>
// D2: ✓ da aula abre a janela pequena com os tópicos pendentes já marcados; «Concluir os marcados» e
//     «Só a aula»; Esc fecha sem mudar; aula sem tópico e aula com tudo concluído concluem direto.
// D3: reabrir a aula reabre só a aula; o aviso oferece desmarcar também os tópicos.
// D4: tópico concluído que completa a aula: o ✓ da aula fica «pronto» sem redesenhar a tela, e o aviso
//     discreto oferece «Concluir a aula». D20: a barra do cursinho conta aulas; os tópicos no balão.
// N13: o Hoje pula a aula concluída; o registro de sessão oferece «Concluí esta aula»; a revisão da
//     grade avisa quando sai aula concluída; o Mentor recebe «x/y aulas».
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
import { montarPequeno } from "./editais-73.mjs";
import { medirRegua, TOLERANCIA_PX } from "./regua.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-73e5"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const PECAS = [".ed-cab", ".ed-linha", ".ed-barra-73"];

async function sessao({ w = 1366, h = 900 } = {}) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("f73e5-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500);
  await popular(p); await p.evaluate(montarPequeno);
  return { ctx, p, erros };
}
const esperar = (p, ms = 500) => p.waitForTimeout(ms);
const cursinhoAula = async (p) => {
  await p.evaluate(() => window.app.navigate("edital")); await esperar(p, 800);
  await p.locator('[data-action="modo-cursinho"]').click(); await esperar(p);
  await p.locator('[data-action="cur-view"][data-v="aula"]').click(); await esperar(p);
};
const idAula = (p, prefixo) => p.evaluate((x) => window.app.store.get().aulas.find((a) => a.nome.startsWith(x)).id, prefixo);
const aulaSt = (p, id) => p.evaluate((i) => { const s = window.app.store.get(); const a = s.aulas.find((x) => x.id === i); return { concluida: !!a.concluida, em: a.concluidaEm || null, tops: (a.topicoIds || []).map((t) => !!s.topicos.find((y) => y.id === t).concluido) }; }, id);
const chkAula = (p, id) => p.locator(`.chk-concluir[data-action="done-aula"][data-id="${id}"]`);
const janela = (p) => p.locator(".mm-overlay .ac-janela");
const toastTxt = (p) => p.evaluate(() => [...document.querySelectorAll(".toast")].map((t) => t.textContent.trim()).join(" | "));

// ── Computador ─────────────────────────────────────────────────────────────────────────────
{
  const { ctx, p, erros } = await sessao();
  await cursinhoAula(p);
  const a01 = await idAula(p, "Aula 01 - Contratos");
  // D20: a barra conta aulas, com a unidade; os tópicos no balão.
  const cab = await p.evaluate(() => { const c = [...document.querySelectorAll(".ed-cab")].find((x) => x.textContent.includes("Direito Civil")).querySelector(".ed-cab-conta"); return { txt: c.querySelector(".ed-num").textContent + " " + (c.querySelector(".ed-cab-un") || {}).textContent, tip: c.getAttribute("data-tip") }; });
  ok("D20: o cabeçalho do cursinho conta aulas («0/2 aulas»)", cab.txt === "0/2 aulas", JSON.stringify(cab));
  ok("D20: os tópicos ficam no balão", /^0 de 2 aulas concluídas \(0%\)\. Tópicos: 1 de 3 concluídos \(33%\)$/.test(cab.tip), cab.tip);

  // D2: janela com os pendentes marcados; Esc fecha sem mudar.
  await chkAula(p, a01).click(); await esperar(p);
  const j = await p.evaluate(() => ({ titulo: document.querySelector(".mm-overlay .mm-titulo")?.textContent.trim(), linhas: [...document.querySelectorAll(".ac-top")].map((l) => ({ nome: l.querySelector(".ac-top-nome").textContent, on: l.querySelector(".chk-concluir").classList.contains("on"), role: l.querySelector(".chk-concluir").getAttribute("role") })), larg: document.querySelector(".mm-modal").getBoundingClientRect().width }));
  ok("D2: o ✓ da aula abre a janela «Concluir a Aula 01»", j.titulo === "Concluir a Aula 01", JSON.stringify(j.titulo));
  ok("D2: os tópicos pendentes vêm marcados, com o ✓ comum", j.linhas.length === 2 && j.linhas.every((l) => l.on && l.role === "checkbox"), JSON.stringify(j.linhas));
  ok("D2: janela pequena (discreta)", j.larg <= 520, String(j.larg));
  await p.screenshot({ path: path.join(OUT, "e5-janela-1366.png") });
  await p.keyboard.press("Escape"); await esperar(p);
  ok("D2: Esc fecha sem mudar nada", (await janela(p).count()) === 0 && JSON.stringify(await aulaSt(p, a01)) === JSON.stringify({ concluida: false, em: null, tops: [false, false] }));

  // D2: desmarca um e conclui os marcados.
  await chkAula(p, a01).click(); await esperar(p);
  await p.locator(".ac-top").nth(1).click(); await esperar(p, 200); // a linha inteira desmarca
  await p.locator('[data-action="ac-concluir"]').click(); await esperar(p, 800);
  let s = await aulaSt(p, a01);
  ok("D2: «Concluir os marcados» conclui a aula e só o tópico marcado", s.concluida && !!s.em && s.tops[0] === true && s.tops[1] === false, JSON.stringify(s));
  ok("D2: aviso curto do que foi feito", /Aula 01 concluída, com 1 tópico\./.test(await toastTxt(p)), await toastTxt(p));
  const cab2 = await p.evaluate(() => [...document.querySelectorAll(".ed-cab")].find((x) => x.textContent.includes("Direito Civil")).querySelector(".ed-num").textContent);
  ok("D20: a barra passa a 1/2 aulas", cab2 === "1/2", cab2);

  // D3: reabrir reabre só a aula; o aviso oferece desmarcar os tópicos.
  await chkAula(p, a01).click(); await esperar(p, 600);
  s = await aulaSt(p, a01);
  ok("D3: reabrir a aula reabre só a aula", !s.concluida && s.tops[0] === true, JSON.stringify(s));
  const t3 = await toastTxt(p);
  ok("D3: o aviso pergunta se desmarca também o tópico", /Aula 01 reaberta\. Desmarcar também o tópico dela\?/.test(t3), t3);
  await p.locator(".toast .toast-acao", { hasText: "Desmarcar" }).click(); await esperar(p, 600);
  s = await aulaSt(p, a01);
  ok("D3: «Desmarcar» desmarca o tópico da aula", !s.concluida && s.tops.every((x) => !x), JSON.stringify(s));

  // D2: «Só a aula».
  await chkAula(p, a01).click(); await esperar(p);
  await p.locator('[data-action="ac-so-aula"]').click(); await esperar(p, 700);
  s = await aulaSt(p, a01);
  ok("D2: «Só a aula» conclui a aula sem os tópicos", s.concluida && s.tops.every((x) => !x), JSON.stringify(s));
  await chkAula(p, a01).click(); await esperar(p, 600); // reabre (sem tópico concluído: sem aviso de desmarcar)
  ok("D3: reabrir sem tópico concluído não mostra oferta", !/Desmarcar também/.test(await toastTxt(p)));

  // Aula com todos os tópicos já concluídos («pronta», D4): ✓ com contorno e balão; conclui direto.
  const a00 = await idAula(p, "Aula 00");
  const pr = await p.evaluate((id) => { const b = document.querySelector(`.chk-concluir[data-action="done-aula"][data-id="${id}"]`); return { pronto: b.classList.contains("is-pronto"), tip: b.getAttribute("data-tip") }; }, a00);
  ok("D4: aula com tudo concluído fica «pronta» (contorno verde e balão)", pr.pronto && pr.tip === "Todos os tópicos concluídos: concluir a aula?", JSON.stringify(pr));
  await chkAula(p, a00).click(); await esperar(p, 600);
  ok("D2: aula pronta conclui direto, sem janela", (await janela(p).count()) === 0 && (await aulaSt(p, a00)).concluida);

  // Aula sem tópico: conclui direto.
  await p.evaluate(() => { const st = window.app.store; st.addAula("Aula 09 - Revisão geral", st.get().disciplinas.find((d) => d.nome === "Direito Civil").id); });
  await cursinhoAula(p);
  const a09 = await idAula(p, "Aula 09");
  await chkAula(p, a09).click(); await esperar(p, 600);
  ok("D2: aula sem tópico conclui direto, sem janela", (await janela(p).count()) === 0 && (await aulaSt(p, a09)).concluida);

  // D4: o tópico que completa a aula, no cursinho: «pronto» sem redesenhar, e o aviso «Concluir a aula».
  const tut = await idAula(p, "Aula 01 - Tutela");
  await p.locator(`.ed-linha[data-id="${tut}"] [data-ed-tog]`).first().click(); await esperar(p);
  await p.evaluate(() => { window.__marca = document.querySelector(".edital-cursinho, .content .ed-lista") ; window.__marca && (window.__marca.dataset.marca = "1"); });
  const topTut = await p.evaluate((id) => window.app.store.get().aulas.find((a) => a.id === id).topicoIds[0], tut);
  const tipAntes = await p.evaluate(() => [...document.querySelectorAll(".ed-cab")].find((x) => x.textContent.includes("Direito Processual Civil")).querySelector(".ed-cab-conta").getAttribute("data-tip"));
  await p.locator(`[data-ed-grupo="a:${tut}"] .chk-concluir[data-action="done-top"][data-id="${topTut}"]`).click(); await esperar(p, 500);
  const d4 = await p.evaluate((id) => { const b = document.querySelector(`.chk-concluir[data-action="done-aula"][data-id="${id}"]`); return { pronto: b.classList.contains("is-pronto"), mesmaTela: !!document.querySelector("[data-marca='1']"), tip: [...document.querySelectorAll(".ed-cab")].find((x) => x.textContent.includes("Direito Processual Civil")).querySelector(".ed-cab-conta").getAttribute("data-tip") }; }, tut);
  ok("D4: concluir o último tópico deixa o ✓ da aula «pronto», sem redesenhar a tela", d4.pronto && d4.mesmaTela, JSON.stringify(d4));
  ok("D20: o balão do cabeçalho atualiza os tópicos sem mexer nas aulas", /Tópicos: 1 de 3/.test(tipAntes) && /^0 de 2 aulas.*Tópicos: 2 de 3 concluídos \(67%\)$/.test(d4.tip), `${tipAntes} → ${d4.tip}`);
  ok("D4: aviso discreto «Todos os tópicos da Aula 01 concluídos»", /Todos os tópicos da Aula 01 concluídos\./.test(await toastTxt(p)), await toastTxt(p));
  ok("D4: nada de janela ao concluir o tópico", (await janela(p).count()) === 0);
  await p.locator(".toast .toast-acao", { hasText: "Concluir a aula" }).click(); await esperar(p, 700);
  ok("D4: «Concluir a aula» no aviso conclui a aula", (await aulaSt(p, tut)).concluida);
  // Desmarcar o tópico de novo: a aula concluída continua concluída (independente), sem «pronto».
  await p.locator(`.chk-concluir[data-action="done-top"][data-id="${topTut}"]`).first().click(); await esperar(p, 400);
  ok("Desmarcar o tópico não reabre a aula", (await aulaSt(p, tut)).concluida);

  // «também na Aula 03» na janela, para tópico compartilhado.
  await p.evaluate(() => { const st = window.app.store; const s = st.get(); const d = s.disciplinas.find((x) => x.nome === "Direito Civil"); st.addAula("Aula 03 - Contratos II", d.id); const a = st.get().aulas.at(-1); st.setAulaTopicos(a.id, [s.topicos.find((t) => t.nome === "Contratos em espécie").id]); });
  await cursinhoAula(p);
  await chkAula(p, a01).click(); await esperar(p);
  const tambem = await p.evaluate(() => [...document.querySelectorAll(".ac-top")].map((l) => (l.querySelector(".ac-tambem") || {}).textContent || ""));
  ok("D2: «também na Aula 03» em cinza na linha do tópico compartilhado", tambem.includes("também na Aula 03"), JSON.stringify(tambem));
  await p.keyboard.press("Escape"); await esperar(p, 300);

  await p.evaluate(() => window.app.store.setBaseEstudo("cursinho"));
  // N13: o Mentor recebe «x/y aulas» e a marca da aula.
  const ctxIA = await p.evaluate(() => { const st = window.app.store; const c = st.snapshotMentor(); return c ? { aulas: c.aulasConcluidas, alguma: (c.sequenciaCursinho || []).some((a) => a.concluida) } : null; });
  ok("N13: o contexto do Mentor leva «x/y aulas» e a marca da aula", ctxIA && /^\d+\/\d+$/.test(ctxIA.aulas) && ctxIA.alguma, JSON.stringify(ctxIA));

  // Régua e travessão no cursinho.
  await cursinhoAula(p);
  const m = (await medirRegua(p, PECAS)).filter((x) => x.pior > TOLERANCIA_PX);
  ok(`Régua do cursinho dentro de ${TOLERANCIA_PX} px`, m.length === 0, JSON.stringify(m.slice(0, 2)));
  await p.screenshot({ path: path.join(OUT, "e5-cursinho-1366.png") });
  ok("Sem erro de página (computador)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── Registro de sessão: «Concluí esta aula» ────────────────────────────────────────────────
{
  const { ctx, p, erros } = await sessao();
  await p.evaluate(() => window.app.store.setBaseEstudo("cursinho"));
  const a01 = await idAula(p, "Aula 01 - Contratos");
  // N13: o Hoje (ordem pelas aulas) pula a aula concluída; o tópico dela continua pendente.
  const hoje1 = await p.evaluate(() => { const t = window.app.store.planoHoje().topico; return t && t.id; });
  const aulaH = await p.evaluate((tid) => window.app.store.get().aulas.find((a) => (a.topicoIds || []).includes(tid)).id, hoje1);
  await p.evaluate((id) => window.app.store.concluirAula(id), aulaH);
  const hoje2 = await p.evaluate((id) => { const s = window.app.store.get(); const t = window.app.store.planoHoje().topico; const a = s.aulas.find((x) => x.id === id); return { id: t && t.id, daAula: (a.topicoIds || []).includes(t && t.id), pendente: !s.topicos.find((x) => x.id === a.topicoIds[0]).concluido }; }, aulaH);
  ok("N13: com a ordem pelas aulas, o Hoje pula a aula concluída", hoje1 && hoje2.id && !hoje2.daAula && hoje2.pendente, JSON.stringify({ hoje1, hoje2 }));
  await p.evaluate((id) => window.app.store.desconcluirAula(id), aulaH);

  const abrir = () => p.evaluate(async () => { const m = await import("/src/registro-sessao.js"); m.abrirRegistroSessao(window.app.store, window.app, { modo: "manual" }); });
  await abrir(); await esperar(p, 800);
  ok("N13: sem aula escolhida, «Concluí esta aula» não aparece", await p.locator("#rs-aula-concl-wrap").isHidden());
  await p.locator("#rs-aula-sel").selectOption(a01); await esperar(p, 300);
  ok("N13: escolhida a aula, aparece «Concluí esta aula»", await p.locator("#rs-aula-concl-wrap").isVisible());
  await p.locator(".rsx-fase").first().click();
  await p.locator("#rs-m").fill("40");
  await p.locator("#rs-aula-concl-wrap .rsx-check").click();
  await p.locator("[data-rs-registrar]").click(); await esperar(p, 1200);
  ok("N13: ao gravar, abre o mesmo caminho do ✓ da aula (a janela)", (await janela(p).count()) === 1);
  await p.locator('[data-action="ac-so-aula"]').click(); await esperar(p, 600);
  ok("N13: a aula fica concluída pelo registro de sessão", (await aulaSt(p, a01)).concluida);
  await abrir(); await esperar(p, 800);
  await p.locator("#rs-aula-sel").selectOption(a01); await esperar(p, 300);
  ok("N13: aula já concluída não oferece «Concluí esta aula» de novo", await p.locator("#rs-aula-concl-wrap").isHidden());
  await p.keyboard.press("Escape"); await esperar(p, 300);

  // N13: a revisão da grade avisa quando sai aula concluída (a linha que a revisão mostra).
  const grade = await p.evaluate(async (id) => {
    const st = window.app.store; const s = st.get(); const ed = await import("/src/screens/edital.js");
    const regua = st.disciplinaDePlano();
    const mantidas = s.aulas.filter((a) => a.id !== id).map((a) => ({ nome: a.nome, disciplina: (regua.get(a.id) || {}).nome, topicos: a.assuntos || [] }));
    const itens = ed.itensDiffAulas(st.diffAulasCursinho(mantidas), s);
    const rem = itens.findIndex((x) => x.grp === "rem");
    const html = rem >= 0 ? ed.adDiffAulas(itens).linha(itens[rem], rem, { modo: "ver", pv: { fora: new Set() } }) : "";
    const div = document.createElement("div"); div.innerHTML = html;
    return { n: itens.filter((x) => x.grp === "rem").length, txt: div.textContent.replace(/\s+/g, " ").trim() };
  }, a01);
  ok("N13: a revisão da grade avisa que sai uma aula concluída", grade.n === 1 && /aula concluída/.test(grade.txt) && /A marca de aula concluída sai junto\./.test(grade.txt), JSON.stringify(grade));
  ok("Sem erro de página (registro)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── Celular 390 ────────────────────────────────────────────────────────────────────────────
{
  const { ctx, p, erros } = await sessao({ w: 390, h: 844 });
  await p.evaluate(() => window.app.store.setConfig({ tema: "escuro" }));
  await cursinhoAula(p);
  const a01 = await idAula(p, "Aula 01 - Contratos");
  await chkAula(p, a01).tap(); await esperar(p, 700);
  const jc = await p.evaluate(() => { const m = document.querySelector(".mm-modal").getBoundingClientRect(); const l = [...document.querySelectorAll(".ac-top")].map((x) => Math.round(x.getBoundingClientRect().height)); return { dentro: m.left >= 0 && m.right <= innerWidth + 1, alturas: l, lado: document.documentElement.scrollWidth > innerWidth + 1 }; });
  ok("Celular: a janela cabe na tela, linhas com 44 px ou mais", jc.dentro && !jc.lado && jc.alturas.every((h) => h >= 44), JSON.stringify(jc));
  await p.screenshot({ path: path.join(OUT, "e5-janela-390.png") });
  await p.locator('[data-action="ac-concluir"]').tap(); await esperar(p, 700);
  ok("Celular: concluir pela janela funciona no toque", (await aulaSt(p, a01)).concluida);
  const tr = await p.evaluate(() => { const w = document.createTreeWalker(document.querySelector(".content"), NodeFilter.SHOW_TEXT); const r = []; let n; while ((n = w.nextNode())) { const t = n.textContent.trim(); if (t.includes("—") && t !== "—") r.push(t.slice(0, 60)); } return r; });
  ok("Sem travessão em texto", tr.length === 0, JSON.stringify(tr));
  ok("Sem erro de página (celular)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

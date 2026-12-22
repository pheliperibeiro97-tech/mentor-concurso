// Frente 73, etapa E0b (defeitos que valem para o app inteiro). node e2e-73-e0b.mjs <saida>
// A21 «lnk small» fica pequeno (--fs-xs) em toda tela.
// N5  o balão abre pelo foco do TECLADO, não pelo de um clique; no toque, um controle que faz algo não
//     mostra o balão, e o «i» continua mostrando.
// N2  nenhum texto visível igual a « a », «: », «()» nem «—» no meio de frase (só como célula vazia).
// A19 paleta das disciplinas sem repetir entre as presentes, determinística e estável.
// A24 faixa «Revise N classificações»: nome inteiro, tópico atual em cor neutra, tooltip no resumo.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-73b"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

async function sessao({ w = 1366, h = 900 } = {}) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("f73e0b-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  await p.evaluate(() => { const st = window.app.store; const s = st.get(); const d = s.disciplinas[0]; st.addAula("Aula 00 - Introdução", d.id); const a = st.get().aulas.at(-1); st.setAulaTopicos(a.id, s.topicos.filter((t) => t.disciplinaId === d.id).map((t) => t.id)); });
  // Os títulos de tarefa do `popular` têm «—»: é texto do USUÁRIO, não do app. Fora do teste do N2.
  await p.evaluate(() => { const st = window.app.store; [...(st.get().missoes || []), ...(st.get().rotinas || [])].forEach((m) => { m.titulo = String(m.titulo).replace(" — ", ": "); }); st.setConfig({}); });
  return { ctx, p, erros };
}
const ir = async (p, rota, params) => { await p.evaluate(([r, x]) => window.app.navigate(r, x || {}), [rota, params]); await p.waitForTimeout(900); };
const balao = (p) => p.evaluate(() => { const t = document.querySelector(".tip-portal"); return t && t.classList.contains("tip-on") ? t.textContent : ""; });
// N2: textos visíveis estragados. «—» só vale como o texto INTEIRO de um elemento (célula vazia).
const textosRuins = (p) => p.evaluate(() => {
  const ruins = []; const w = document.createTreeWalker(document.querySelector(".content") || document.body, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) {
    const el = n.parentElement; if (!el || !el.offsetParent || el.closest("script,style,textarea,.resumo-corpo,.chat-msgs")) continue;
    const t = n.textContent; const tt = t.trim(); if (!tt) continue;
    const inteiro = (el.textContent || "").trim();
    if (tt === "a" || tt === ":" || /\(\s*\)/.test(t)) ruins.push(tt.slice(0, 60));
    else if (tt.includes("—") && inteiro !== "—") ruins.push(inteiro.slice(0, 60));
  }
  return ruins;
});

{
  const { ctx, p, erros } = await sessao();
  // A21
  const fsXs = await p.evaluate(() => { const d = document.createElement("span"); d.style.fontSize = "var(--fs-xs)"; document.body.appendChild(d); const v = getComputedStyle(d).fontSize; d.remove(); return v; });
  for (const r of ["diagnostico", "mentor", "gravacoes"]) {
    await ir(p, r);
    const m = await p.evaluate(() => [...document.querySelectorAll(".lnk.small")].filter((e) => e.offsetParent).map((e) => getComputedStyle(e).fontSize));
    ok(`A21: ${r}: todo «lnk small» com ${fsXs}`, m.length > 0 && m.every((x) => x === fsXs), m.join(" "));
  }
  // N5: clique não deixa o balão aberto; teclado abre
  await ir(p, "edital");
  const alvo = p.locator('[data-action="modo-resumo"]').first();
  await alvo.click(); await p.mouse.move(5, 890); await p.waitForTimeout(700);
  ok("N5: depois do clique, com o mouse fora, nenhum balão", (await balao(p)) === "", await balao(p));
  await p.locator('[data-action="modo-estrutura"]').first().click(); await p.mouse.move(5, 890); await p.waitForTimeout(700);
  ok("N5: trocar de vista pelo clique não deixa o balão preso", (await balao(p)) === "", await balao(p));
  // Clique com o mouse parado em cima: a tela é refeita sob ele, e o hover não pode abrir o balão.
  await p.locator('[data-action="modo-cursinho"]').first().click(); await p.mouse.move(5, 890); await p.waitForTimeout(500);
  const bt = p.locator('[data-action="modo-estrutura"]').first();
  const bb = await bt.boundingBox(); const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
  await p.mouse.move(cx, cy); await p.waitForTimeout(500); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(900);
  ok("N5: clicar e deixar o mouse parado não abre o balão do botão usado", (await balao(p)) === "", await balao(p));
  await p.mouse.move(5, 890); await p.waitForTimeout(300);
  // F73 E2 (N20): os botões das vistas não têm mais tooltip; o hover é conferido no Imprimir, que tem.
  const bt2 = p.locator('[data-action="imprimir"]').first();
  const b2 = await bt2.boundingBox(); await p.mouse.move(b2.x + b2.width / 2, b2.y + b2.height / 2); await p.waitForTimeout(700);
  ok("N5: o hover volta a abrir o balão quando o mouse sai e volta", (await balao(p)) !== "");
  await p.mouse.move(5, 890); await p.locator('[data-action="modo-estrutura"]').first().click(); await p.mouse.move(5, 890); await p.waitForTimeout(400);
  // Foco que não vem do teclado (o app devolve o foco a um botão depois do clique): sem balão.
  await p.evaluate(() => { const b = document.createElement("button"); b.id = "t73"; b.textContent = "Teste"; b.setAttribute("data-tip", "Dica do teste"); b.setAttribute("data-action", "nada-73"); document.querySelector(".content").prepend(b); });
  await p.mouse.click(5, 890); await p.evaluate(() => document.getElementById("t73").focus()); await p.waitForTimeout(400);
  ok("N5: foco devolvido pelo app depois de um clique não abre o balão", (await balao(p)) === "", await balao(p));
  await p.evaluate(() => document.getElementById("t73").remove());
  await p.keyboard.press("Tab"); await p.waitForTimeout(250);
  let achou = false;
  for (let i = 0; i < 40 && !achou; i++) { const tem = await p.evaluate(() => !!(document.activeElement && document.activeElement.closest("[data-tip]"))); if (tem) achou = true; else { await p.keyboard.press("Tab"); await p.waitForTimeout(120); } }
  await p.waitForTimeout(300);
  ok("N5: o foco pelo teclado continua abrindo o balão", achou && (await balao(p)) !== "", await balao(p));
  // N2 nas telas
  for (const [r, params, vista] of [["edital", null, "modo-estrutura"], ["edital", null, "modo-resumo"], ["edital", null, "modo-cursinho"], ["hoje"], ["planejamento"], ["diagnostico"]]) {
    await ir(p, r, params);
    if (vista) { await p.locator(`[data-action="${vista}"]`).first().click(); await p.waitForTimeout(600); await p.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true))); await p.waitForTimeout(300); }
    const ruins = await textosRuins(p);
    ok(`N2: ${r}${vista ? " " + vista : ""}: nenhum « a », «: », «()» ou «—» em frase`, ruins.length === 0, ruins.slice(0, 4).join(" | "));
  }
  const tid = await p.evaluate(() => window.app.store.get().topicos[0].id);
  await ir(p, "edital", { dossieTopicoId: tid });
  ok("N2: dossiê do tópico sem texto estragado", (await textosRuins(p)).length === 0, (await textosRuins(p)).join(" | "));
  const did = await p.evaluate(() => window.app.store.get().disciplinas[0].id);
  await ir(p, "edital", { dossieDiscId: did });
  ok("N2: painel da disciplina sem texto estragado", (await textosRuins(p)).length === 0, (await textosRuins(p)).join(" | "));
  // A19
  const cores = await p.evaluate(() => {
    const st = window.app.store; for (let i = 0; i < 6; i++) st.addDisciplina(`Disciplina extra ${i + 1}`, true); st.setConfig({});
    const ids = st.get().disciplinas.map((d) => d.id); const antes = ids.map((id) => st.corDisciplina(id));
    st.addDisciplina("Disciplina décima primeira", true); st.setConfig({});
    const depois = ids.map((id) => st.corDisciplina(id));
    return { n: ids.length, antes, depois, de2: ids.map((id) => st.corDisciplina(id)) };
  });
  ok(`A19: ${cores.n} disciplinas, nenhuma cor repetida`, new Set(cores.antes).size === cores.n, cores.antes.join(" "));
  ok("A19: uma disciplina nova não muda a cor das que existiam", JSON.stringify(cores.antes) === JSON.stringify(cores.depois));
  ok("A19: determinística (a mesma lista dá as mesmas cores)", JSON.stringify(cores.depois) === JSON.stringify(cores.de2));
  // A24: a faixa com um vínculo suspeito de nome longo
  const fila = await p.evaluate(async () => {
    const { filaHTML } = await import("/src/fila-confirmar.js");
    const longo = "(II.h) Do Juiz, do Ministério Público, do Advogado e do Defensor Público: impedimentos, suspeição e deveres. Das medidas cautelares diversas da prisão.";
    const st = { disciplinas: [{ id: "d1", nome: "Direito Processual Penal" }], topicos: [{ id: "t1", nome: longo, disciplinaId: "d1" }, { id: "t2", nome: "(II.c) Da competência pelo lugar da infração e pelo domicílio do réu, conexão e continência.", disciplinaId: "d1" }] };
    const fake = { get: () => st, questoesSemTopicoRecentes: () => [], classificarConteudo: () => null, vinculosSuspeitosProntos: () => [{ docId: "x", idx: 0, titulo: "Competência", docTitulo: "Apostila 3", atual: "t2", sugerido: "t1" }, { docId: "x", idx: 1, titulo: "Cautelares", docTitulo: "Apostila 3", atual: "t1", sugerido: "t2" }] };
    const box = document.createElement("div"); box.innerHTML = filaHTML(fake, { onde: "edital" }); document.querySelector(".content").prepend(box);
    box.querySelector("details").open = true;
    const atual = box.querySelector(".fila-atual");
    const cor = getComputedStyle(atual).color; const txt = getComputedStyle(document.body).color;
    const r = { temLongo: box.textContent.includes(longo), quatroPontos: box.textContent.includes("…."), corAtual: cor, corTexto: txt, tip: box.querySelector("summary").getAttribute("data-tip") || "" };
    return r;
  });
  ok("A24: o nome do tópico aparece inteiro (sem corte nem «….»)", fila.temLongo && !fila.quatroPontos);
  ok("A24: o tópico atual em cor neutra (a do texto)", fila.corAtual === fila.corTexto, `${fila.corAtual} × ${fila.corTexto}`);
  ok("A24: o resumo recolhido tem tooltip", /vínculos de apostila/i.test(fila.tip), fila.tip);
  await p.locator(".fila-edital").first().screenshot({ path: path.join(OUT, "a24-faixa.png") }).catch(() => {});
  ok("sem erro de página (computador)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// N5 no toque (390)
{
  const { ctx, p, erros } = await sessao({ w: 390, h: 844 });
  await ir(p, "edital");
  await p.evaluate(() => { const b = document.createElement("button"); b.id = "t73"; b.textContent = "Teste"; b.setAttribute("data-tip", "Dica do teste"); b.setAttribute("data-action", "nada-73"); document.querySelector(".content").prepend(b); });
  await p.locator("#t73").tap(); await p.waitForTimeout(300);
  ok("N5 (toque): tocar num botão que faz algo não mostra o balão", (await balao(p)) === "", await balao(p));
  await ir(p, "diagnostico");
  const info = p.locator(".info-dica").first();
  if (await info.count()) { await info.scrollIntoViewIfNeeded(); await info.tap(); await p.waitForTimeout(300); ok("N5 (toque): o «i» continua mostrando a dica", (await balao(p)) !== "", await balao(p)); }
  else ok("N5 (toque): há um «i» para tocar no Acompanhamento", false);
  ok("sem erro de página (celular)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

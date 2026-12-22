// Frente 73, etapa E10 (subitens do ponto e progresso). IA simulada. node e2e-edital-73-e10.mjs <saida>
// M4: subitens pelo corte local do nome, sozinhos (sem clique); a linha mostra a 1ª parte e «0/6»; a lista
//     abre na própria linha e fica aberta enquanto o usuário marca; todos feitos deixam o ✓ do tópico em
//     «pronto» e um aviso oferece concluir (D4); o dossiê do tópico tem a seção «Subitens»; o painel e o
//     Dossiê mostram o mesmo «3/9»; «Dividir em subitens» com a IA para nome sem partes, e «Desfazer a
//     divisão»; unificar soma sem repetir; o estado sobrevive ao recarregar.
// F1: «estudados» (sessão ou questão respondida) no balão do anel e no cartão do painel.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
import { montarPequeno, montarGrande } from "./editais-73.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-73e10"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const esperar = (p, ms = 500) => p.waitForTimeout(ms);
const NOME = "(2) Pessoas naturais · Direitos da personalidade · Ausência · Domicílio · Bens · Fatos jurídicos";

function simularIA(ctx, dividir) {
  const pedidos = [];
  ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (!u.startsWith("https://generativelanguage.googleapis.com/")) return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
    let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (_) {}
    const sys = ((b.systemInstruction || {}).parts || []).map((x) => x.text).join("");
    const resp = (t) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] }) });
    if (/organiza o edital de um concurso/.test(sys)) { pedidos.push("dividir"); return resp(JSON.stringify({ r: dividir.r || [] })); }
    return resp(JSON.stringify({ r: [] }));
  });
  return pedidos;
}
async function sessao({ w = 1366, h = 900, ia = false, grande = false } = {}) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("f73e10-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  const dividir = { r: [] };
  const pedidos = simularIA(ctx, dividir);
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await esperar(p, 2500);
  if (grande) await p.evaluate(montarGrande); else { await popular(p); await p.evaluate(montarPequeno); }
  await p.evaluate((ia) => window.app.store.setConfig(ia ? { iaProvider: "gemini", iaKey: "chave-simulada", iaKeyReserva: "" } : { iaProvider: "gemini", iaKey: "" }), ia);
  // O tópico do edital do TJSP com as partes, no topo de Direito Civil, e um tópico sem partes.
  const ids = grande ? null : await p.evaluate((nome) => {
    const st = window.app.store; const s = st.get();
    const civ = s.disciplinas.find((d) => d.nome === "Direito Civil");
    const t = st.addTopico(civ.id, nome);
    s.topicos.splice(s.topicos.indexOf(t), 1); s.topicos.splice(s.topicos.findIndex((x) => x.disciplinaId === civ.id), 0, t);
    const outro = s.topicos.find((x) => x.nome === "Contratos em espécie");
    st.setConfig({});
    return { alvo: t.id, outro: outro.id, civ: civ.id };
  }, NOME);
  await p.evaluate(() => window.app.navigate("edital")); await esperar(p, 900);
  return { ctx, p, erros, pedidos, dividir, ids };
}
const abrirCivil = async (p, civ) => { await p.evaluate((d) => { const g = document.querySelector(`.ed-grupo[data-ed-grupo="e:${d}"]`); if (g && !g.hasAttribute("data-aberta")) g.querySelector("[data-ed-tog]")?.click(); }, civ); await esperar(p, 400); };
const toastTxt = (p) => p.evaluate(() => [...document.querySelectorAll(".toast")].map((t) => t.textContent.trim()).join(" | "));

// ── 1. Estrutura: a linha, a lista, o «pronto», o aviso ────────────────────────────────────────────
{
  const { ctx, p, erros, ids } = await sessao();
  await p.locator('[data-action="modo-estrutura"]').click(); await esperar(p, 400);
  await abrirCivil(p, ids.civ);
  const l = await p.evaluate((id) => { const L = document.querySelector(`.ed-grupo-est .ed-linha[data-id="${id}"]`); return { nome: L.querySelector(".ed-l-nome-txt")?.textContent.trim(), tip: L.querySelector(".ed-l-nome")?.getAttribute("data-tip") || "", cont: L.querySelector(".ed-sub-cont .ed-num")?.textContent.trim(), det: L.querySelector(".ed-l-det")?.textContent.replace(/\s+/g, " ").trim() }; }, ids.alvo);
  ok("M4: a linha mostra a 1ª parte do nome (com a numeração do edital)", l.nome === "(2) Pessoas naturais", l.nome);
  ok("M4: o balão do nome traz o nome inteiro", l.tip.includes(NOME), l.tip.slice(0, 90));
  ok("M4: «0/6» no detalhe, sem clique nenhum antes", l.cont === "0/6", JSON.stringify(l));
  ok("M4: o nome do tópico não muda", (await p.evaluate((id) => window.app.store.get().topicos.find((t) => t.id === id).nome, ids.alvo)) === NOME);
  ok("M4: nada gravado enquanto o usuário não marca", (await p.evaluate((id) => window.app.store.get().topicos.find((t) => t.id === id).subitens, ids.alvo)) === undefined);
  ok("M4: tópico sem partes não tem «3/9»", (await p.locator(`.ed-linha[data-id="${ids.outro}"] .ed-sub`).count()) === 0);

  await p.evaluate(() => { window.__linhaE10 = document.querySelector(".ed-grupo-est .ed-linha[data-id]"); });
  await p.locator(`.ed-sub[data-id="${ids.alvo}"] > summary`).click(); await esperar(p, 300);
  const itens = await p.evaluate((id) => [...document.querySelectorAll(`.ed-sub[data-id="${id}"] .ed-sub-item`)].map((b) => b.querySelector(".ed-sub-nome").textContent.trim()), ids.alvo);
  ok("M4: a lista abre na linha com as seis partes (a numeração fica só na linha)", itens.join("|") === "Pessoas naturais|Direitos da personalidade|Ausência|Domicílio|Bens|Fatos jurídicos", itens.join("|"));
  const caixa = await p.evaluate((id) => { const pop = document.querySelector(`.ed-sub[data-id="${id}"] .ed-sub-pop`).getBoundingClientRect(); return { dentro: pop.left >= 0 && pop.right <= innerWidth && pop.bottom <= innerHeight + 1, h: pop.height }; }, ids.alvo);
  ok("A lista aparece inteira (sai do grupo, que corta o que transborda)", caixa.dentro && caixa.h > 200, JSON.stringify(caixa));
  await p.locator(`.ed-sub[data-id="${ids.alvo}"] .ed-sub-item`).nth(1).click(); await esperar(p, 300);
  const d1 = await p.evaluate((id) => ({ aberta: document.querySelector(`.ed-sub[data-id="${id}"]`).open, cont: document.querySelector(`.ed-sub[data-id="${id}"] .ed-sub-cont .ed-num`).textContent, marcado: document.querySelectorAll(`.ed-sub[data-id="${id}"] .ed-sub-item.is-done`).length, mesma: window.__linhaE10 && window.__linhaE10.isConnected, gravado: (window.app.store.get().topicos.find((t) => t.id === id).subitens || []).map((x) => (x.feito ? 1 : 0)).join("") }), ids.alvo);
  ok("Marcar: a lista fica aberta, «1/6», sem redesenhar a tela", d1.aberta && d1.cont === "1/6" && d1.marcado === 1 && d1.mesma, JSON.stringify(d1));
  ok("Marcar grava a lista inteira, só o feito marcado", d1.gravado === "010000", d1.gravado);
  for (const i of [0, 2, 3, 4, 5]) { await p.locator(`.ed-sub[data-id="${ids.alvo}"] .ed-sub-item`).nth(i).click(); await esperar(p, 120); }
  await esperar(p, 400);
  const pr = await p.evaluate((id) => { const b = document.querySelector(`.ed-linha[data-id="${id}"] .chk-concluir[data-action="done-top"]`); return { pronto: b.classList.contains("is-pronto"), on: b.classList.contains("on"), tip: b.getAttribute("data-tip"), cont: document.querySelector(`.ed-sub[data-id="${id}"] .ed-sub-cont`).className }; }, ids.alvo);
  ok("D4: todos feitos deixam o ✓ do tópico em «pronto», sem concluir sozinho", pr.pronto && !pr.on && pr.tip === "Todos os subitens concluídos: concluir o tópico?", JSON.stringify(pr));
  ok("«6/6» na cor de concluído", /is-todos/.test(pr.cont));
  const t1 = await toastTxt(p);
  ok("Aviso discreto oferece concluir o tópico", /Todos os subitens de “\(2\) Pessoas naturais” concluídos\..*Concluir o tópico/.test(t1), t1);
  ok("Nenhuma janela abriu", (await p.locator(".mm-overlay, .modal-overlay").count()) === 0);
  await p.locator(".toast .toast-acao", { hasText: "Concluir o tópico" }).click(); await esperar(p, 700);
  const c = await p.evaluate((id) => { const b = document.querySelector(`.ed-linha[data-id="${id}"] .chk-concluir[data-action="done-top"]`); return { conc: window.app.store.get().topicos.find((t) => t.id === id).concluido, on: b.classList.contains("on"), pronto: b.classList.contains("is-pronto") }; }, ids.alvo);
  ok("«Concluir o tópico» conclui; o ✓ deixa de estar «pronto»", c.conc && c.on && !c.pronto, JSON.stringify(c));
  await p.locator(`.ed-linha[data-id="${ids.alvo}"] .chk-concluir[data-action="done-top"]`).click(); await esperar(p, 400);
  ok("Reaberto com tudo feito, o ✓ volta a ficar «pronto»", await p.evaluate((id) => document.querySelector(`.ed-linha[data-id="${id}"] .chk-concluir[data-action="done-top"]`).classList.contains("is-pronto"), ids.alvo));
  // Desmarcar um subitem tira o «pronto».
  await p.locator(`.ed-sub[data-id="${ids.alvo}"] > summary`).click(); await esperar(p, 300);
  await p.locator(`.ed-sub[data-id="${ids.alvo}"] .ed-sub-item`).nth(5).click(); await esperar(p, 300);
  ok("Desmarcar um subitem tira o «pronto» e volta a «5/6»", await p.evaluate((id) => !document.querySelector(`.ed-linha[data-id="${id}"] .chk-concluir[data-action="done-top"]`).classList.contains("is-pronto") && document.querySelector(`.ed-sub[data-id="${id}"] .ed-sub-cont .ed-num`).textContent === "5/6", ids.alvo));
  await p.keyboard.press("Escape"); await esperar(p, 200);
  ok("Esc fecha a lista", !(await p.evaluate((id) => document.querySelector(`.ed-sub[data-id="${id}"]`).open, ids.alvo)));

  // Selecionar: o clique seleciona; o «3/9» não aparece.
  await p.locator('[data-action="ed-selecionar"], [data-action="sel-modo"]').first().click().catch(() => {}); await esperar(p, 400);
  const emSel = await p.evaluate(() => !!document.querySelector(".ed-linha .chk-sel, .ed-linha [data-action='sel-top']"));
  if (emSel) ok("Modo Selecionar: sem a lista de subitens", (await p.locator(`.ed-linha[data-id="${ids.alvo}"] .ed-sub`).count()) === 0);

  // F1: o balão do anel.
  const tipAnel = await p.evaluate(() => document.querySelector(".ed-cob")?.getAttribute("data-tip") || "");
  const est = await p.evaluate(() => window.app.store.estudadosDeTopicos());
  ok("F1: «estudados» no balão do anel, pelo índice N1", tipAnel.includes(`${est.estudados} de ${est.total} tópicos estudados (com sessão de estudo ou questão respondida)`), tipAnel);

  // Recarregar: o estado fica.
  await p.reload(); await esperar(p, 2500);
  ok("Recarregar mantém os subitens marcados", (await p.evaluate((id) => (window.app.store.get().topicos.find((t) => t.id === id).subitens || []).filter((x) => x.feito).length, ids.alvo)) === 5);
  ok("Sem erro de página (Estrutura)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── 2. Dossiê, dossiê do tópico, painel, F1 no painel, estudados, unificar ─────────────────────────
{
  const { ctx, p, erros, ids } = await sessao();
  await p.locator('[data-action="modo-resumo"]').click(); await esperar(p, 400);
  await p.locator('[data-action="ed-densidade"][data-v="lista"]').click(); await esperar(p, 400);
  await p.evaluate(() => document.querySelectorAll("[data-action='dossie-expandir']").forEach((b) => b.click())); await esperar(p, 400);
  const dl = await p.evaluate((id) => { const L = document.querySelector(`.ddx-linha-73[data-id="${id}"]`) || document.querySelector(`.ed-linha[data-id="${id}"]`); return L ? { nome: L.querySelector(".ed-l-nome-txt")?.textContent.trim(), cont: L.querySelector(".ed-sub-cont .ed-num")?.textContent } : null; }, ids.alvo);
  ok("Dossiê (lista): a mesma 1ª parte e o mesmo «0/6»", dl && dl.nome === "(2) Pessoas naturais" && dl.cont === "0/6", JSON.stringify(dl));
  await p.locator('[data-action="ed-densidade"][data-v="cards"]').click(); await esperar(p, 400);
  const dc = await p.evaluate((id) => { const c = document.querySelector(`.ddx-card[data-id="${id}"]`); return c ? { nome: c.querySelector(".ed-l-nome-txt")?.textContent.trim(), cont: c.querySelector(".ed-sub-cont .ed-num")?.textContent } : null; }, ids.alvo);
  ok("Dossiê (cartões): a mesma 1ª parte e o mesmo «0/6»", dc && dc.nome === "(2) Pessoas naturais" && dc.cont === "0/6", JSON.stringify(dc));

  await p.evaluate((id) => document.querySelector(`[data-action="ir-dossie"][data-id="${id}"]`).click(), ids.alvo); await esperar(p, 900);
  const sec = await p.evaluate(() => { const s = document.querySelector(".ddx-subitens"); return s ? { h: s.querySelector(".ddx-subitens-h b")?.textContent, cont: s.querySelector(".ddx-sub-cont .ed-num")?.textContent, n: s.querySelectorAll(".ed-sub-item").length, info: !!s.querySelector(".info-dica"), titulo: document.querySelector(".ddx-titulo")?.textContent.trim() } : null; });
  ok("Dossiê do tópico: a seção «Subitens» com as seis partes e o «i»", sec && sec.h === "Subitens" && sec.cont === "0/6" && sec.n === 6 && sec.info, JSON.stringify(sec));
  ok("Dossiê do tópico: o título traz o nome inteiro", sec && sec.titulo.startsWith(NOME), sec && sec.titulo.slice(0, 60));
  for (let i = 0; i < 6; i++) { await p.locator(".ddx-subitens .ed-sub-item").nth(i).click(); await esperar(p, 120); }
  await esperar(p, 400);
  const tt = await p.evaluate(() => ({ cont: document.querySelector(".ddx-sub-cont .ed-num").textContent, pronto: document.querySelector(".ddx-titulo-chk").classList.contains("is-pronto"), tip: document.querySelector(".ddx-titulo-chk").getAttribute("data-tip") }));
  ok("Dossiê do tópico: «6/6» e o ✓ do título «pronto»", tt.cont === "6/6" && tt.pronto && tt.tip === "Todos os subitens concluídos: concluir o tópico?", JSON.stringify(tt));
  ok("Dossiê do tópico: o mesmo aviso de concluir", /Concluir o tópico/.test(await toastTxt(p)));

  await p.locator('[data-action="nav-disc"]').click(); await esperar(p, 900);
  const pn = await p.evaluate((id) => { const L = document.querySelector(`.ed-linha[data-id="${id}"]`); const card = [...document.querySelectorAll(".sc-pilar")].find((c) => /Concluídos/.test(c.textContent)); return { nome: L && L.querySelector(".ed-l-nome-txt")?.textContent.trim(), cont: L && L.querySelector(".ed-sub-cont .ed-num")?.textContent, pronto: L && L.querySelector(".chk-concluir").classList.contains("is-pronto"), sub: card && card.querySelector(".sc-sub")?.textContent.trim(), subTip: card && card.querySelector(".sc-sub")?.getAttribute("data-tip") }; }, ids.alvo);
  ok("Painel: a linha comum com a 1ª parte, «6/6» e o ✓ «pronto»", pn.nome === "(2) Pessoas naturais" && pn.cont === "6/6" && pn.pronto, JSON.stringify(pn));
  const estCiv = await p.evaluate((d) => window.app.store.estudadosDeTopicos(window.app.store.get().topicos.filter((t) => t.disciplinaId === d)), ids.civ);
  ok("F1: o cartão Concluídos do painel diz quantos foram estudados", new RegExp(`· ${estCiv.estudados} estudados?`).test(pn.sub) && /tópicos estudados \(com sessão de estudo ou questão respondida\)/.test(pn.subTip || ""), `${pn.sub} · ${pn.subTip}`);

  // F1: a definição (sessão OU questão respondida; «Não cai» fora).
  const f1 = await p.evaluate((ids) => {
    const st = window.app.store; const s = st.get();
    const tops = s.topicos.filter((t) => t.disciplinaId === ids.civ);
    const antes = st.estudadosDeTopicos(tops);
    const novo = st.addTopico(ids.civ, "Tópico só com questão respondida");
    st.addQuestao({ enunciado: "Q de teste F1", alternativas: ["a", "b"], gabarito: 0, topicoId: novo.id });
    const q = st.get().questoes.at(-1);
    s.tentativas.push({ id: "tent_f1", questaoId: q.id, acertou: true, data: new Date().toISOString() });
    const comQ = st.estudadosDeTopicos(st.get().topicos.filter((t) => t.disciplinaId === ids.civ));
    const nc = st.addTopico(ids.civ, "Tópico Não cai estudado"); nc.naoCai = true;
    s.sessoes.push({ id: "ses_nc", topicoId: nc.id, data: "2026-12-20", tempoSeg: 600 });
    const comNc = st.estudadosDeTopicos(st.get().topicos.filter((t) => t.disciplinaId === ids.civ));
    return { antes, comQ, comNc };
  }, ids);
  ok("F1: questão respondida conta como estudado", f1.comQ.estudados === f1.antes.estudados + 1 && f1.comQ.total === f1.antes.total + 1, JSON.stringify(f1));
  ok("F1: «Não cai» fica fora, como na cobertura", f1.comNc.estudados === f1.comQ.estudados && f1.comNc.total === f1.comQ.total, JSON.stringify(f1.comNc));

  // Unificar: o tópico com as partes some dentro de outro; os subitens se somam sem repetir.
  const u = await p.evaluate((ids) => {
    const st = window.app.store;
    const dest = st.addTopico(ids.civ, "Pessoas naturais · Domicílio · Capacidade");
    st.mesclarTopicos(ids.alvo, dest.id);
    const d = st.get().topicos.find((t) => t.id === dest.id);
    return { nomes: (d.subitens || []).map((x) => x.nome), feitos: (d.subitens || []).filter((x) => x.feito).map((x) => x.nome) };
  }, ids);
  ok("Unificar soma os subitens sem repetir", u.nomes.join("|") === "Pessoas naturais|Domicílio|Capacidade|Direitos da personalidade|Ausência|Bens|Fatos jurídicos", u.nomes.join("|"));
  ok("Unificar leva o feito do tópico que sumiu", u.feitos.length === 6 && !u.feitos.includes("Capacidade"), u.feitos.join("|"));
  ok("Sem erro de página (dossiê e painel)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── 3. «Dividir em subitens» com a IA; sem IA a opção some ──────────────────────────────────────────
{
  const { ctx, p, erros, ids, pedidos, dividir } = await sessao({ ia: true });
  await p.locator('[data-action="modo-estrutura"]').click(); await esperar(p, 400);
  await abrirCivil(p, ids.civ);
  const menu = async (id) => { await p.locator(`.ed-linha[data-id="${id}"] .ed-mais > summary`).click(); await esperar(p, 300); return p.evaluate((id) => [...document.querySelectorAll(`.ed-linha[data-id="${id}"] .doc-mais-pop .menu-item`)].map((b) => b.textContent.trim()), id); };
  const mAlvo = await menu(ids.alvo); await p.keyboard.press("Escape");
  ok("Tópico com partes no nome: sem «Dividir em subitens» (a divisão é o próprio edital)", !mAlvo.includes("Dividir em subitens"), mAlvo.join(" | "));
  const mOutro = await menu(ids.outro);
  ok("Tópico sem partes, com IA: «Dividir em subitens» no ···", mOutro.includes("Dividir em subitens"), mOutro.join(" | "));
  dividir.r = ["Compra e venda", "Troca", "Doação", "Troca"];
  await p.locator(`.ed-linha[data-id="${ids.outro}"] [data-action="sub-dividir"]`).click(); await esperar(p, 1500);
  const t = await toastTxt(p);
  const dv = await p.evaluate((id) => { const t = window.app.store.get().topicos.find((x) => x.id === id); const L = document.querySelector(`.ed-linha[data-id="${id}"]`); return { subs: (t.subitens || []).map((x) => `${x.nome}:${x.origem}`), nome: L.querySelector(".ed-l-nome-txt").textContent.trim(), cont: L.querySelector(".ed-sub-cont .ed-num")?.textContent }; }, ids.outro);
  ok("A IA divide; partes repetidas entram uma vez", pedidos.includes("dividir") && dv.subs.join("|") === "Compra e venda:ia|Troca:ia|Doação:ia", dv.subs.join("|"));
  ok("A linha mantém o nome e mostra «0/3»", dv.nome === "Contratos em espécie" && dv.cont === "0/3", JSON.stringify(dv));
  ok("Aviso com o número de subitens", /“Contratos em espécie” dividido em 3 subitens\./.test(t), t);
  const m2 = await menu(ids.outro);
  ok("Depois de dividir, «Desfazer a divisão» no ···", m2.includes("Desfazer a divisão") && !m2.includes("Dividir em subitens"), m2.join(" | "));
  await p.locator(`.ed-linha[data-id="${ids.outro}"] [data-action="sub-desfazer"]`).click(); await esperar(p, 700);
  ok("«Desfazer a divisão» volta o tópico a inteiro", (await p.evaluate((id) => window.app.store.get().topicos.find((x) => x.id === id).subitens, ids.outro)) === undefined && (await p.locator(`.ed-linha[data-id="${ids.outro}"] .ed-sub`).count()) === 0);
  // A IA diz que é um assunto só.
  dividir.r = [];
  await menu(ids.outro);
  await p.locator(`.ed-linha[data-id="${ids.outro}"] [data-action="sub-dividir"]`).click(); await esperar(p, 1500);
  const t2 = await toastTxt(p);
  ok("Assunto só: o tópico segue inteiro e o aviso diz por quê", /O nome deste tópico é um assunto só: não há o que dividir\./.test(t2) && (await p.evaluate((id) => window.app.store.get().topicos.find((x) => x.id === id).subitens, ids.outro)) === undefined, t2);
  // Sem IA, a opção some.
  await p.evaluate(() => window.app.store.setConfig({ iaKey: "" })); await esperar(p, 600);
  await abrirCivil(p, ids.civ);
  const m3 = await menu(ids.outro);
  ok("Sem IA, «Dividir em subitens» some (nada de erro)", !m3.includes("Dividir em subitens"), m3.join(" | "));
  ok("Sem erro de página (IA)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── 4. Celular 390, escuro ───────────────────────────────────────────────────────────────────────────
{
  const { ctx, p, erros, ids } = await sessao({ w: 390, h: 844 });
  await p.evaluate(() => window.app.store.setConfig({ tema: "escuro" })); await esperar(p, 400);
  await p.locator('[data-action="modo-estrutura"]').tap(); await esperar(p, 400);
  await abrirCivil(p, ids.civ);
  await p.locator(`.ed-sub[data-id="${ids.alvo}"] > summary`).tap(); await esperar(p, 400);
  const m = await p.evaluate((id) => { const pop = document.querySelector(`.ed-sub[data-id="${id}"] .ed-sub-pop`).getBoundingClientRect(); const alt = [...document.querySelectorAll(`.ed-sub[data-id="${id}"] .ed-sub-item`)].map((b) => Math.round(b.getBoundingClientRect().height)); return { dentro: pop.left >= 0 && pop.right <= 390 && pop.top >= 0 && pop.bottom <= 844, alt, lado: document.documentElement.scrollWidth > 390 }; }, ids.alvo);
  ok("Celular: a lista cabe na tela, itens de 44 px, sem rolagem lateral", m.dentro && m.alt.length === 6 && m.alt.every((h) => h >= 44) && !m.lado, JSON.stringify(m));
  await p.locator(`.ed-sub[data-id="${ids.alvo}"] .ed-sub-item`).nth(0).tap(); await esperar(p, 300);
  ok("Celular: marcar no toque, a lista fica aberta", await p.evaluate((id) => document.querySelector(`.ed-sub[data-id="${id}"]`).open && document.querySelector(`.ed-sub[data-id="${id}"] .ed-sub-cont .ed-num`).textContent === "1/6", ids.alvo));
  const tr = await p.evaluate(() => { const r = []; const w = document.createTreeWalker(document.querySelector(".ed-sub-pop"), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const t = n.textContent.trim(); if (t.includes("—")) r.push(t); } return r; });
  ok("Sem travessão na lista", tr.length === 0, JSON.stringify(tr));
  await p.screenshot({ path: path.join(OUT, "e10-celular.png") });
  ok("Sem erro de página (celular)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── 5. Edital grande: os tópicos com partes ganham «0/4», e o desenho segue rápido ──────────────────
{
  const { ctx, p, erros } = await sessao({ grande: true });
  await p.locator('[data-action="modo-estrutura"]').click(); await esperar(p, 400);
  const g = await p.evaluate(async () => {
    const st = window.app.store.get();
    const comPartes = st.topicos.filter((t) => / · /.test(t.nome)).length;
    // Com um grupo já aberto o botão é «Recolher tudo»: recolhe e então expande tudo.
    document.querySelector('[data-action="ed-recolher"]')?.click();
    await new Promise((r) => setTimeout(r, 600));
    document.querySelector('[data-action="ed-expandir"]')?.click();
    await new Promise((r) => setTimeout(r, 900));
    const t0 = performance.now(); window.app.refresh(); const ms = performance.now() - t0;
    await new Promise((r) => setTimeout(r, 400));
    return { comPartes, linhas: document.querySelectorAll(".ed-grupo-est .ed-sub").length, conts: [...new Set([...document.querySelectorAll(".ed-grupo-est .ed-sub-cont .ed-num")].map((x) => x.textContent))], ms: Math.round(ms) };
  });
  ok("Grande: cada tópico com partes tem a lista (e só eles)", g.comPartes > 0 && g.linhas === g.comPartes && g.conts.join() === "0/4", JSON.stringify(g));
  ok("Grande: redesenhar a Estrutura aberta segue abaixo de 600 ms", g.ms < 600, `${g.ms} ms`);
  ok("Sem erro de página (grande)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

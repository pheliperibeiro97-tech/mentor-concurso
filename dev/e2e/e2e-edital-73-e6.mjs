// Frente 73, etapa E6 (painel da disciplina e dossiê do tópico). node e2e-edital-73-e6.mjs <saida>
// A8: caminho «Edital › Disciplina › Tópico» clicável (Edital volta ao Edital; a disciplina abre o painel).
// A10/N17: três cartões comuns (Aproveitamento, Concluídos/Estudado, Último estudo), sem selos repetidos.
// A11: sem frase fixa de ajuda; a explicação vai no «i». A12: sem setas de reordenar; Subir e Descer no ···.
// A13/A14: «Ordenar» é o campo de escolha do app; as linhas do painel são as linhas comuns (✓, anel de 20 px).
// D19: o ✓ do título conclui o tópico. N19: «Fase» é campo de escolha; seta só na coluna ativa.
// M7: «Perguntar ao Mentor» abre o chat com a etiqueta do assunto.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
import { montarPequeno } from "./editais-73.mjs";
import { medirRegua, TOLERANCIA_PX } from "./regua.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-73e6"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

async function sessao({ w = 1366, h = 900 } = {}) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("f73e6-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500);
  await popular(p); await p.evaluate(montarPequeno);
  return { ctx, p, erros };
}
const esperar = (p, ms = 500) => p.waitForTimeout(ms);
const discDe = (p, nome) => p.evaluate((n) => window.app.store.get().disciplinas.find((d) => d.nome === n).id, nome);
const topDe = (p, nome) => p.evaluate((n) => window.app.store.get().topicos.find((t) => t.nome === n).id, nome);
const ir = async (p, rota, params) => { await p.evaluate(([r, x]) => window.app.navigate(r, x), [rota, params || {}]); await esperar(p, 800); };
const semTravessao = (p, sel) => p.evaluate((s) => { const r = []; document.querySelectorAll(s).forEach((el) => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const t = n.textContent.trim(); if (t.includes("—") && t !== "—") r.push(t.slice(0, 60)); } }); return r; }, sel);
const PECAS = [".ddx-topo", ".ed-linha", ".ed-barra-73"];

// ── Computador ─────────────────────────────────────────────────────────────────────────
{
  const { ctx, p, erros } = await sessao();
  const dPC = await discDe(p, "Direito Processual Civil");
  await ir(p, "edital", { dossieDiscId: dPC });

  // A8: caminho do painel.
  const cam = await p.evaluate(() => { const n = document.querySelector(".ddx-topo nav.ed-caminho"); return n ? { itens: [...n.querySelectorAll(".ed-caminho-item")].map((b) => b.textContent.trim()), atual: n.querySelector(".ed-caminho-atual")?.textContent.trim(), aria: n.querySelector('[aria-current="page"]') !== null } : null; });
  ok("A8: o painel mostra o caminho «Edital › Direito Processual Civil»", cam && JSON.stringify(cam.itens) === '["Edital"]' && cam.atual === "Direito Processual Civil" && cam.aria, JSON.stringify(cam));

  // A10/N17: três cartões comuns, sem selos repetidos.
  const cards = await p.evaluate(() => { const c = document.querySelector(".scorecard.ddx-cards3"); return c ? { n: c.querySelectorAll(".sc-pilar").length, rot: [...c.querySelectorAll(".sc-rot")].map((x) => x.textContent.trim()), sub: [...c.querySelectorAll(".sc-sub")].map((x) => x.textContent.trim()), selos: document.querySelectorAll(".ddx-topo .ddx-selo, .ddx-head").length } : null; });
  ok("A10: três cartões (Aproveitamento, Concluídos, Estudado)", cards && cards.n === 3 && cards.rot.join("|") === "Aproveitamento|Concluídos|Estudado", JSON.stringify(cards));
  ok("N17: o cartão diz de quantas questões vem o %", cards && /^\d+ de \d+ questões$/.test(cards.sub[0]), JSON.stringify(cards && cards.sub));
  ok("A10: sem os selos antigos repetindo os números", cards && cards.selos === 0);

  // A11: «i» no título da lista, sem parágrafo fixo de ajuda.
  const ajuda = await p.evaluate(() => ({ info: [...document.querySelectorAll("h2")].some((h) => /Desempenho por tópico/.test(h.textContent) && h.querySelector(".info-dica")), paragrafo: document.querySelectorAll(".dossie-ajuda, .ddx-ajuda").length }));
  ok("A11: explicação no «i», sem frase fixa", ajuda.info && ajuda.paragrafo === 0, JSON.stringify(ajuda));

  // A13/A14: linhas comuns e «Ordenar» como campo de escolha.
  const lin = await p.evaluate(() => { const ls = [...document.querySelectorAll(".ddx-painel-lista .ed-linha[data-id]")]; return { n: ls.length, chk: ls.every((l) => l.querySelector('[data-action="done-top"][role="checkbox"]')), anel: ls.map((l) => { const a = l.querySelector("svg.ed-anel"); return a ? Math.round(a.getBoundingClientRect().width) : 0; }), nomesX: [...new Set(ls.map((l) => Math.round(l.querySelector(".ed-l-nome").getBoundingClientRect().left)))].length, seg: document.querySelectorAll(".ddx-ord, .ddx-painel-lista ~ .seg").length, campo: !!document.querySelector('.campo-escolha[data-action="ddx-ordenar"]') }; });
  ok("A14: as linhas do painel são as linhas comuns, com ✓", lin.n === 3 && lin.chk, JSON.stringify(lin));
  ok("A14: anel de 20 px nos dados", lin.anel.every((x) => x === 20), JSON.stringify(lin.anel));
  ok("A14: nomes alinhados", lin.nomesX === 1);
  ok("A13: «Ordenar» é o campo de escolha do app", lin.campo && lin.seg === 0, JSON.stringify(lin));
  await p.locator('.campo-escolha[data-action="ddx-ordenar"]').click(); await esperar(p);
  await p.locator(".modal button", { hasText: "Tempo" }).first().click(); await esperar(p, 700);
  const ordTempo = await p.evaluate(() => ({ txt: document.querySelector('.campo-escolha[data-action="ddx-ordenar"]').textContent.trim(), nomes: [...document.querySelectorAll(".ddx-painel-lista .ed-linha .ed-l-nome")].map((x) => x.textContent.trim()) }));
  ok("A13: escolher «Tempo» reordena e o campo mostra a escolha", /Tempo/.test(ordTempo.txt) && ordTempo.nomes[0] === "Cumprimento de sentença", JSON.stringify(ordTempo));

  // ✓ do painel conclui sem sair da tela.
  const idCS = await topDe(p, "Cumprimento de sentença");
  await p.locator(`.ddx-painel-lista .ed-linha[data-id="${idCS}"] [data-action="done-top"]`).click(); await esperar(p);
  const cs = await p.evaluate((id) => ({ st: !!window.app.store.get().topicos.find((t) => t.id === id).concluido, cob: document.querySelectorAll(".scorecard.ddx-cards3 .sc-num")[1].textContent.trim(), topo: !!document.querySelector(".ddx-topo") }), idCS);
  ok("A14: o ✓ do painel conclui e o cartão Concluídos acompanha", cs.st && cs.cob === "2/3" && cs.topo, JSON.stringify(cs));
  await p.locator(`.ddx-painel-lista .ed-linha[data-id="${idCS}"] [data-action="done-top"]`).click(); await esperar(p);

  const rp = (await medirRegua(p, PECAS)).filter((x) => x.pior > TOLERANCIA_PX);
  ok("Régua: peças do painel na mesma grade", rp.length === 0, JSON.stringify(rp).slice(0, 200));
  ok("Painel sem travessão em texto do app", (await semTravessao(p, ".ddx-topo, .scorecard, .ddx-painel-lista")).length === 0);
  await p.screenshot({ path: path.join(OUT, "e6-painel-1366.png") });

  // A8: «Edital» no caminho volta ao Edital.
  await p.locator('.ddx-topo .ed-caminho-item[data-action="ddx-voltar"]').click(); await esperar(p, 800);
  ok("A8: «Edital» no caminho volta ao Edital", (await p.locator(".ddx-topo").count()) === 0 && (await p.locator('[data-action="modo-resumo"]').count()) > 0);

  // Dossiê do tópico.
  const idRec = await topDe(p, "Recursos");
  await ir(p, "edital", { dossieTopicoId: idRec });
  const camT = await p.evaluate(() => ({ itens: [...document.querySelectorAll(".ddx-topo .ed-caminho-item")].map((b) => b.dataset.action + ":" + b.textContent.trim()), atual: document.querySelector(".ddx-topo .ed-caminho-atual")?.textContent.trim() }));
  ok("A8: dossiê com «Edital › Direito Processual Civil › Recursos»", camT.itens.join("|") === "nav-edital:Edital|nav-disc:Direito Processual Civil" && camT.atual === "Recursos", JSON.stringify(camT));
  const velhos = await p.evaluate(() => ({ voltar: [...document.querySelectorAll(".content button")].some((b) => /Todos os tópicos/.test(b.textContent)), chip: document.querySelectorAll('.chip[data-action="concluir"]').length, ajuda: document.querySelectorAll(".dossie-ajuda").length, setas: document.querySelectorAll(".toque-reord").length, select: document.querySelectorAll(".content select").length }));
  ok("A11/A12/N19: sem «← Todos os tópicos», chip Concluir, frase fixa, setas e select nativo", Object.values(velhos).every((v) => !v), JSON.stringify(velhos));
  const cardsT = await p.evaluate(() => [...document.querySelectorAll(".scorecard.ddx-cards3 button.sc-pilar")].map((b) => b.querySelector(".sc-rot").textContent.trim() + "=" + b.dataset.sec));
  ok("A10: três cartões clicáveis no dossiê", cardsT.length === 3 && /^Aproveitamento=/.test(cardsT[0]) && /^Estudado=/.test(cardsT[1]) && /^Último estudo=/.test(cardsT[2]), JSON.stringify(cardsT));

  // Título longo no computador: ✓, Imprimir e ··· na altura da primeira linha, sem linhas próprias.
  const nomeRec = await p.evaluate((id) => window.app.store.get().topicos.find((x) => x.id === id).nome, idRec);
  await p.evaluate((id) => { const t = window.app.store.get().topicos.find((x) => x.id === id); t.nome = "Recursos: apelação, agravo de instrumento, embargos de declaração, recurso especial, recurso extraordinário e reclamação"; window.app.refresh(); }, idRec); await esperar(p, 600);
  const tlD = await p.evaluate(() => { const l = document.querySelector(".ddx-titulo-linha"); const h = l.querySelector(".ddx-titulo").getBoundingClientRect(); const c = l.querySelector(".ddx-titulo-chk").getBoundingClientRect(); const i = l.querySelector(':scope > [data-action="imprimir"]').getBoundingClientRect(); const lh = parseFloat(getComputedStyle(l.querySelector(".ddx-titulo")).lineHeight); return { linhas: Math.round(h.height / lh), chk: Math.round(c.top + c.height / 2 - (h.top + lh / 2)), imp: Math.round(i.top + i.height / 2 - (h.top + lh / 2)), chkAEsq: c.right <= h.left, impADir: i.left >= h.right }; });
  ok("Título longo: ✓ e Imprimir na altura da 1ª linha, na mesma linha do título", tlD.linhas >= 2 && Math.abs(tlD.chk) <= 2 && Math.abs(tlD.imp) <= 2 && tlD.chkAEsq && tlD.impADir, JSON.stringify(tlD));
  await p.evaluate(([id, n]) => { window.app.store.get().topicos.find((x) => x.id === id).nome = n; window.app.refresh(); }, [idRec, nomeRec]); await esperar(p, 600);

  // D19: ✓ do título.
  const chk = p.locator('.ddx-titulo-linha [data-action="concluir"]');
  const antes = await p.evaluate((id) => !!window.app.store.get().topicos.find((t) => t.id === id).concluido, idRec);
  await chk.click(); await esperar(p);
  const depois = await p.evaluate((id) => ({ st: !!window.app.store.get().topicos.find((t) => t.id === id).concluido, aria: document.querySelector('.ddx-titulo-linha [data-action="concluir"]').getAttribute("aria-checked") }), idRec);
  ok("D19: o ✓ do título alterna o concluído", depois.st === !antes && depois.aria === String(!antes), JSON.stringify({ antes, depois }));
  await p.locator('.ddx-titulo-linha [data-action="concluir"]').click(); await esperar(p);

  // A12: Subir e Descer no ··· da seção.
  const ordem = () => p.evaluate(() => [...document.querySelectorAll(".dossie-secoes > .dossie-secao[data-sec]")].map((s) => s.dataset.sec));
  const o1 = await ordem();
  await p.locator(".dossie-secoes .dossie-secao").nth(0).locator(".dossie-sec-mais > summary").click(); await esperar(p, 300);
  const temSubir = await p.locator('.dossie-secoes .dossie-secao').nth(0).locator('[data-action="dossie-sobe"]').count();
  await p.locator('.dossie-secoes .dossie-secao').nth(0).locator('[data-action="dossie-desce"]').click(); await esperar(p, 700);
  const o2 = await ordem();
  ok("A12: «Descer» no ··· troca a seção de lugar (e a primeira não tem «Subir»)", temSubir === 0 && o2[0] === o1[1] && o2[1] === o1[0], JSON.stringify({ o1: o1.slice(0, 3), o2: o2.slice(0, 3) }));
  await p.locator(".dossie-secoes .dossie-secao").nth(1).locator(".dossie-sec-mais > summary").click(); await esperar(p, 300);
  await p.locator('.dossie-secoes .dossie-secao').nth(1).locator('[data-action="dossie-sobe"]').click(); await esperar(p, 700);
  ok("A12: «Subir» desfaz", JSON.stringify(await ordem()) === JSON.stringify(o1));

  // N19: Fase como campo de escolha; seta só na coluna ativa.
  const sess = p.locator('.dossie-secao[data-sec="sessoes"]');
  if (await sess.count()) await sess.scrollIntoViewIfNeeded();
  const setas = await p.evaluate(() => [...document.querySelectorAll(".tabela-sessoes th.sortavel")].map((th) => ({ ativo: th.classList.contains("ativo"), vis: th.querySelector(".sort-ar") ? getComputedStyle(th.querySelector(".sort-ar")).visibility : "sem" })));
  ok("N19: seta de ordenação só na coluna ativa", setas.length >= 3 && setas.filter((s) => s.vis === "visible").length === 1 && setas.find((s) => s.ativo)?.vis === "visible", JSON.stringify(setas));
  await p.locator('.campo-escolha[data-action="sess-fase"]').click(); await esperar(p);
  await p.locator(".modal button", { hasText: "Prática" }).first().click(); await esperar(p, 700);
  const fase = await p.evaluate(() => ({ txt: document.querySelector('.campo-escolha[data-action="sess-fase"]')?.textContent.trim(), linhas: document.querySelectorAll(".tabela-sessoes tbody tr.sess-row").length }));
  ok("N19: escolher a fase filtra e o campo mostra «Fase: Prática»", fase.txt === "Fase: Prática", JSON.stringify(fase));
  await p.locator('.campo-escolha[data-action="sess-fase"]').click(); await esperar(p);
  await p.locator(".modal button", { hasText: "Todas" }).first().click(); await esperar(p, 700);

  // M7: «Perguntar ao Mentor» pelo ···.
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.locator(".ddx-titulo-linha .ed-mais > summary").click(); await esperar(p, 300);
  await p.screenshot({ path: path.join(OUT, "e6-dossie-mais-1366.png") });
  await p.locator('[data-action="dossie-perguntar"]').click(); await esperar(p, 900);
  const chat = await p.evaluate(() => ({ etiqueta: document.querySelector(".chat-assunto-txt")?.textContent.trim() || "", envia: document.querySelector(".chat-assunto-envia")?.textContent.trim() || "" }));
  ok("M7: o chat abre «Conversando sobre: o tópico Recursos»", /Conversando sobre: o tópico Recursos/.test(chat.etiqueta), JSON.stringify(chat).slice(0, 200));
  await p.keyboard.press("Escape"); await esperar(p);

  // A8: a disciplina no caminho abre o painel.
  await p.locator('.ddx-topo .ed-caminho-item[data-action="nav-disc"]').click(); await esperar(p, 800);
  ok("A8: a disciplina no caminho abre o painel", (await p.locator(".ddx-painel-lista").count()) === 1);
  await ir(p, "edital", { dossieTopicoId: idRec });
  await p.locator('.ddx-topo .ed-caminho-item[data-action="nav-edital"]').click(); await esperar(p, 800);
  ok("A8: «Edital» no caminho do dossiê volta ao Edital", (await p.locator(".ddx-topo").count()) === 0 && (await p.locator('[data-action="modo-resumo"]').count()) > 0);
  ok("Sem erro de página (computador)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── Celular 390, escuro ────────────────────────────────────────────────────────────────
{
  const { ctx, p, erros } = await sessao({ w: 390, h: 844 });
  await p.evaluate(() => window.app.store.setConfig({ tema: "escuro" }));
  const dPC = await discDe(p, "Direito Processual Civil");
  await ir(p, "edital", { dossieDiscId: dPC });
  const larg = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cards: [...document.querySelectorAll(".scorecard.ddx-cards3 .sc-pilar")].map((c) => { const n = c.querySelector(".sc-num").getBoundingClientRect(), r = c.querySelector(".sc-rot").getBoundingClientRect(), s = c.querySelector(".sc-sub").getBoundingClientRect(); return n.right <= r.left + 1 && n.right <= s.left + 1 && r.bottom <= s.top + 1; }) }));
  ok("Celular: sem rolagem lateral no painel", larg.sw <= 390, String(larg.sw));
  ok("Celular: nos cartões, número, rótulo e subtítulo não se sobrepõem", larg.cards.length === 3 && larg.cards.every(Boolean), JSON.stringify(larg.cards));
  const alvo = await p.evaluate(() => [".ddx-painel-lista [data-action='done-top']", ".ed-caminho-item"].map((sel) => {
    const b = document.querySelector(sel); if (!b) return { sel, v: 0, h: 0 };
    b.scrollIntoView({ block: "center" }); const r = b.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const acerta = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && (e === b || b.contains(e)); };
    let v = 0, h = 0; for (let d = -30; d <= 30; d++) { if (acerta(cx, cy + d)) v++; if (acerta(cx + d, cy)) h++; }
    return { sel, v, h };
  }));
  ok("Celular: ✓ e caminho com alvo de toque de 44 px ou mais", alvo.every((a) => a.v >= 44 && a.h >= 44), JSON.stringify(alvo));
  await p.screenshot({ path: path.join(OUT, "e6-painel-390.png") });
  const idRec = await topDe(p, "Recursos");
  await ir(p, "edital", { dossieTopicoId: idRec });
  const lt = await p.evaluate(() => { const c = [...document.querySelectorAll(".scorecard.ddx-cards3 .sc-pilar")].map((c) => { const n = c.querySelector(".sc-num").getBoundingClientRect(), r = c.querySelector(".sc-rot").getBoundingClientRect(); return n.right <= r.left + 1; }); return { sw: document.documentElement.scrollWidth, c }; });
  ok("Celular: dossiê sem rolagem lateral e cartões sem sobreposição", lt.sw <= 390 && lt.c.every(Boolean), JSON.stringify(lt));
  await p.screenshot({ path: path.join(OUT, "e6-dossie-390.png") });
  // Título longo no celular: o título usa a largura toda (o Imprimir vai para o ···).
  await p.evaluate((id) => { const st = window.app.store; const t = st.get().topicos.find((x) => x.id === id); t.nome = "Recursos: apelação, agravo de instrumento, embargos de declaração e recursos aos tribunais superiores"; window.app.refresh(); }, idRec); await esperar(p, 600);
  const tl = await p.evaluate(() => { const l = document.querySelector(".ddx-titulo-linha"); const h = l.querySelector(".ddx-titulo").getBoundingClientRect(); const imp = l.querySelector(':scope > [data-action="imprimir"]'); return { larg: Math.round(h.width), imp: imp ? getComputedStyle(imp).display : "sem" }; });
  ok("Celular: título longo com a largura toda, Imprimir fora da linha do título", tl.larg >= 260 && tl.imp === "none", JSON.stringify(tl));
  await p.locator(".ddx-titulo-linha .ed-mais > summary").tap(); await esperar(p, 300);
  ok("Celular: «Imprimir» aparece no ···", await p.locator(".ddx-titulo-linha .ddx-imprimir-menu").isVisible());
  await p.locator(".ddx-titulo-linha .ed-mais > summary").tap(); await esperar(p, 300);
  await p.locator(".ddx-titulo-linha .ed-mais > summary").tap(); await esperar(p, 300);
  await p.locator('[data-action="dossie-perguntar"]').tap(); await esperar(p, 900);
  ok("Celular: «Perguntar ao Mentor» abre o chat com o assunto", /Recursos/.test(await p.evaluate(() => document.querySelector(".chat-assunto-txt")?.textContent || "")));
  ok("Sem erro de página (celular)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

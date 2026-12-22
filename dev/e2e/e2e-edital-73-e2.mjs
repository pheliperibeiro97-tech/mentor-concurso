// Frente 73, etapa E2 (Estrutura com as peças comuns). node e2e-edital-73-e2.mjs <saida>
// Estrutura e cursinho com as MESMAS peças (barra, cabeçalho, linha); sem tabela nem controle nativo;
// pílula de relevância em menu de itens marcados («—» para sem classificação); «Não cai» fora da contagem
// e dito no tooltip; ✓ sem redesenhar a tela (N14) e em menos de 50 ms no celular; remover com «Desfazer»
// que devolve o tópico e os vínculos; «Sair da seleção» como saída única (A5); Mover pela janela de escolha;
// Ordenar pelo campo de escolha; faixa do Mentor com «Hoje | Sugestão» (A24); rótulos curtos no celular
// (D12) e ícone de imprimir na linha do título (N21); régua de 1 px; sem travessão; sem erro de página.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
import { montarPequeno, montarGrande } from "./editais-73.mjs";
import { medirRegua, TOLERANCIA_PX } from "./regua.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-73e2"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const PECAS = [".ed-cab", ".ed-cab-tog", ".ed-linha", ".ed-barra-73", ".ed-barra-esq", ".ed-barra-dir", ".ed-faixa"];

async function sessao({ w = 1366, h = 900, edital = "p" } = {}) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("f73e2-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500);
  if (edital === "p") { await popular(p); await p.evaluate(montarPequeno); } else await p.evaluate(montarGrande);
  return { ctx, p, erros };
}
const ir = async (p, rota) => { await p.evaluate((r) => window.app.navigate(r), rota); await p.waitForTimeout(800); };
const clicar = async (p, sel) => { await p.locator(sel).first().click(); await p.waitForTimeout(500); };
const estrutura = async (p) => { await ir(p, "edital"); await clicar(p, '[data-action="modo-estrutura"]'); };
async function abrirTudo(p) {
  if (await p.locator('[data-action="ed-recolher"]').count()) await clicar(p, '[data-action="ed-recolher"]');
  if (await p.locator('[data-action="ed-expandir"]').count()) await clicar(p, '[data-action="ed-expandir"]');
}
const idDe = (p, nome) => p.evaluate((n) => window.app.store.get().topicos.find((t) => t.nome === n).id, nome);
const travessoes = (p) => p.evaluate(() => { const w = document.createTreeWalker(document.querySelector(".content"), NodeFilter.SHOW_TEXT); const r = []; let n; while ((n = w.nextNode())) { const t = n.textContent.trim(); if (t.includes("—") && t !== "—") r.push(t.slice(0, 60)); } return r; });
// Clica o ✓ de um tópico e mede, no mesmo quadro, quanto tempo a linha leva para mudar.
const clicarCheck = (p, id) => p.evaluate((id) => {
  const b = document.querySelector(`.ed-linha[data-id="${id}"] [data-action="done-top"]`);
  const linha = b.closest(".ed-linha"); linha.__marca = 1;
  const t0 = performance.now(); b.click(); const dt = performance.now() - t0;
  return { dt, done: linha.classList.contains("is-done"), aria: b.getAttribute("aria-checked") };
}, id);
const mesmaLinha = (p, id) => p.evaluate((id) => { const l = document.querySelector(`.ed-linha[data-id="${id}"]`); return !!l && l.__marca === 1; }, id);

// ── Edital pequeno, computador ───────────────────────────────────────────────────────────────
{
  const { ctx, p, erros } = await sessao();
  await estrutura(p);
  ok("Estrutura: barra única com as peças comuns", (await p.locator(".ed-barra-73.ed-barra-est").count()) === 1);
  await abrirTudo(p);
  const est = await p.evaluate(() => ({ grupos: document.querySelectorAll("section.ed-grupo-est[data-ed-grupo^='e:']").length, cab: document.querySelectorAll(".ed-grupo-est .ed-cab").length, linhas: document.querySelectorAll(".ed-grupo-est .ed-linha").length, tab: document.querySelectorAll(".content table").length, nativos: document.querySelectorAll(".content select").length, discs: window.app.store.get().disciplinas.length, tops: window.app.store.get().topicos.length }));
  ok("Estrutura: um grupo e um cabeçalho comum por disciplina; uma linha por tópico", est.grupos === est.discs && est.cab === est.discs && est.linhas === est.tops, JSON.stringify(est));
  ok("Estrutura: sem tabela e sem controle nativo", est.tab === 0 && est.nativos === 0, JSON.stringify(est));
  const sums = await p.evaluate(() => [...document.querySelectorAll(".ed-mais-sum")].map((s) => ({ txt: s.textContent.trim(), aria: s.getAttribute("aria-label") || "" })));
  ok("Menus só com «···»", sums.length > 0 && sums.every((s) => !s.txt && s.aria));
  let m = (await medirRegua(p, PECAS)).filter((x) => x.pior > TOLERANCIA_PX);
  ok(`Régua da Estrutura dentro de ${TOLERANCIA_PX} px (computador)`, m.length === 0, JSON.stringify(m.slice(0, 2)));
  const trav = await travessoes(p);
  ok("Sem travessão em texto na Estrutura", trav.length === 0, JSON.stringify(trav.slice(0, 3)));
  ok("Sem «tente de novo»", !/tente de novo/i.test(await p.locator(".content").innerText()));
  await p.screenshot({ path: path.join(OUT, "e2-estrutura-1366.png") });

  // Pílula de relevância: menu de itens marcados; «—» para sem classificação.
  const idCum = await idDe(p, "Cumprimento de sentença");
  const pil = p.locator(`details.ed-rel[data-id="${idCum}"]`);
  ok("Pílula «Sem classificação» é «—»", (await pil.locator("summary").innerText()).trim() === "—");
  await pil.locator("summary").click(); await p.waitForTimeout(250);
  const itens = await pil.locator('[data-action="rel-set"]').evaluateAll((els) => els.map((e) => ({ v: e.dataset.v, role: e.getAttribute("role"), on: e.getAttribute("aria-checked") })));
  ok("Menu da pílula: itens marcados, o atual marcado", itens.length === 6 && itens.every((i) => i.role === "menuitemradio") && itens.find((i) => i.v === "sem").on === "true", JSON.stringify(itens));
  await pil.locator('[data-action="rel-set"][data-v="alta"]').click(); await p.waitForTimeout(500);
  ok("Escolher no menu grava e fecha", (await p.locator(`details.ed-rel[data-id="${idCum}"] summary`).innerText()).trim() === "Alta" && !(await p.locator(`details.ed-rel[data-id="${idCum}"]`).evaluate((d) => d.open)));

  // «Não cai» fora da contagem e dito no tooltip do cabeçalho (R2-16).
  const antes = await p.evaluate(() => window.app.store.coberturaEdital());
  await pil.locator("summary").click(); await p.waitForTimeout(250);
  await p.locator(`details.ed-rel[data-id="${idCum}"] [data-action="rel-set"][data-v="nd"]`).click(); await p.waitForTimeout(500);
  const depois = await p.evaluate(() => window.app.store.coberturaEdital());
  ok("«Não cai» sai do total da cobertura", depois.total === antes.total - 1 && depois.foraNaoCai === antes.foraNaoCai + 1, `${antes.total} → ${depois.total}`);
  const tipDisc = await p.evaluate((id) => { const t = window.app.store.get().topicos.find((x) => x.id === id); const c = document.querySelector(`[data-ed-grupo="e:${t.disciplinaId}"] .ed-cab [data-tip]`); return c ? c.getAttribute("data-tip") : ""; }, idCum);
  ok("Tooltip do cabeçalho diz quantos «Não cai» ficam fora", /1 tópico marcado como Não cai fica fora/.test(tipDisc), tipDisc);
  const tipCob = await p.locator(".ed-cob").getAttribute("data-tip");
  ok("Cobertura no subtítulo, com o tooltip do «Não cai»", (await p.locator(".cobertura-edital").count()) === 0 && /Não cai fic/.test(tipCob), tipCob);

  // ✓ (N14): troca a linha, a contagem e o anel sem redesenhar a tela.
  const idPresc = await idDe(p, "Prescrição e decadência");
  const pctAntes = (await p.locator(".ed-cob .ed-num").innerText()).trim();
  const r1 = await clicarCheck(p, idPresc);
  await p.waitForTimeout(900);
  ok("✓ marca a linha no mesmo quadro", r1.done && r1.aria === "true", JSON.stringify(r1));
  ok("✓ não redesenha a tela (a mesma linha continua no DOM)", await mesmaLinha(p, idPresc));
  ok("✓ grava no store", await p.evaluate((id) => !!window.app.store.get().topicos.find((t) => t.id === id).concluido, idPresc));
  ok("✓ atualiza o anel da cobertura", (await p.locator(".ed-cob .ed-num").innerText()).trim() !== pctAntes, `${pctAntes} → ${await p.locator(".ed-cob .ed-num").innerText()}`);
  const contaOk = await p.evaluate((id) => { const s = window.app.store; const t = s.get().topicos.find((x) => x.id === id); const el = document.querySelector(`[data-ed-grupo="e:${t.disciplinaId}"] [data-conta-tops]`); const c = s.coberturaEdital({ disciplinaId: t.disciplinaId }); return { txt: el && el.textContent.replace(/\s+/g, " "), esp: `${c.cobertos}/${c.total}` }; }, idPresc);
  ok("✓ atualiza a contagem do cabeçalho", contaOk.txt && contaOk.txt.includes(contaOk.esp), JSON.stringify(contaOk));
  await clicarCheck(p, idPresc); await p.waitForTimeout(300);

  // Remover com «Desfazer»: o tópico volta no mesmo lugar, com a aula e os links.
  const idTut = await idDe(p, "Tutela provisória");
  await p.evaluate((id) => { const t = window.app.store.get().topicos.find((x) => x.id === id); t.links = [{ url: "https://exemplo.org/tutela", titulo: "Link" }]; window.app.store.setConfig({}); }, idTut);
  const pos0 = await p.evaluate((id) => window.app.store.get().topicos.findIndex((t) => t.id === id), idTut);
  await p.locator(`.ed-linha[data-id="${idTut}"] .ed-mais > summary`).click(); await p.waitForTimeout(300);
  await p.locator(`.ed-linha[data-id="${idTut}"] [data-action="del-top"]`).click(); await p.waitForTimeout(300);
  await p.locator('.modal [data-c="ok"]').last().click(); await p.waitForTimeout(600);
  const sumiu = await p.evaluate((id) => ({ top: !!window.app.store.get().topicos.find((t) => t.id === id), aula: window.app.store.get().aulas.some((a) => (a.topicoIds || []).includes(id)) }), idTut);
  ok("Remover tira o tópico e o vínculo com a aula", !sumiu.top && !sumiu.aula, JSON.stringify(sumiu));
  const acao = p.locator(".toast .toast-acao", { hasText: "Desfazer" });
  ok("Aviso com «Desfazer»", (await acao.count()) === 1);
  await acao.click(); await p.waitForTimeout(700);
  const volta = await p.evaluate((id) => { const s = window.app.store.get(); const t = s.topicos.find((x) => x.id === id); return { pos: s.topicos.findIndex((x) => x.id === id), links: t ? (t.links || []).length : 0, aula: s.aulas.some((a) => (a.topicoIds || []).includes(id)), linha: !!document.querySelector(`.ed-linha[data-id="${id}"]`) }; }, idTut);
  ok("«Desfazer» devolve o tópico no mesmo lugar, com o link e a aula", volta.pos === pos0 && volta.links === 1 && volta.aula && volta.linha, JSON.stringify(volta));

  // Ordenar pelo campo de escolha (sem <select>).
  const ord = p.locator('[data-action="ed-ordenar"]');
  ok("Ordenar é um campo de escolha", (await ord.innerText()).replace(/\s+/g, " ").trim() === "Ordenar: Como cadastrei", await ord.innerText());
  await ord.click(); await p.waitForTimeout(300); await p.locator('.modal [data-v="relevancia"]').last().click(); await p.waitForTimeout(500);
  ok("Escolher a ordem troca o rótulo do campo", /Ordenar: Mais relevantes/.test(await p.locator('[data-action="ed-ordenar"]').innerText()));
  await p.locator('[data-action="ed-ordenar"]').click(); await p.waitForTimeout(300); await p.locator('.modal [data-v="custom"]').last().click(); await p.waitForTimeout(500);

  // Seleção (A5/A16): «Sair da seleção» é a saída única; Mover pela janela de escolha.
  await clicar(p, '[data-action="toggle-selmode"]');
  ok("Selecionar vira «Sair da seleção»", /Sair da seleção/.test(await p.locator('[data-action="toggle-selmode"]').innerText()));
  ok("Caixas de seleção no lugar do ✓", (await p.locator(".ed-grupo-est .chk-sel[role=checkbox]").count()) > 0 && (await p.locator('.ed-grupo-est [data-action="done-top"]').count()) === 0);
  await abrirTudo(p);
  const ids2 = await p.evaluate(() => { const s = window.app.store.get(); const d = s.disciplinas.find((x) => x.nome === "Direito Civil"); return s.topicos.filter((t) => t.disciplinaId === d.id).slice(0, 2).map((t) => t.id); });
  for (const id of ids2) { await p.locator(`.chk-sel[data-id="${id}"]`).click(); await p.waitForTimeout(300); }
  const bar = await p.evaluate(() => { const b = document.querySelector(".ed-sel-73"); return b ? [...b.querySelectorAll("button")].map((x) => x.innerText.trim()) : []; });
  ok("Barra da seleção: Mover, Nova disciplina, Unificar e Desmarcar; nenhuma outra saída", bar.some((t) => /Mover/.test(t)) && bar.includes("Unificar") && bar.includes("Desmarcar") && !bar.some((t) => /Sair|Cancelar|Fechar/.test(t)), JSON.stringify(bar));
  await clicar(p, '[data-action="sel-mover"]');
  ok("Mover abre a janela de escolha (lista)", (await p.locator(".modal .escolha-item").count()) >= 3);
  await p.locator(".modal .escolha-item", { hasText: "Direito Penal" }).first().click(); await p.waitForTimeout(600);
  const mov = await p.evaluate((ids) => { const s = window.app.store.get(); const d = s.disciplinas.find((x) => x.nome === "Direito Penal"); return ids.every((id) => s.topicos.find((t) => t.id === id).disciplinaId === d.id); }, ids2);
  ok("Mover grava a nova disciplina", mov);
  await clicar(p, '[data-action="toggle-selmode"]');
  ok("«Sair da seleção» volta ao ✓", (await p.locator('[data-action="toggle-selmode"]').innerText()).trim() === "Selecionar" && (await p.locator(".chk-sel").count()) === 0);

  // Faixa do Mentor (A24): «Hoje | Sugestão» lado a lado, trecho recolhido, três saídas.
  await p.evaluate(() => {
    const s = window.app.store; const st = s.get(); const [a, b] = st.topicos;
    s.vinculosSuspeitosProntos = () => [{ docId: "doc-x", idx: 0, titulo: "Seção 3: prazos", docTitulo: "Apostila sintética", atual: a.id, sugerido: b.id }];
    s.trechoDoVinculo = () => "Começo do texto da seção, para o aluno decidir.";
  });
  await estrutura(p);
  const fx = await p.evaluate(() => { const f = document.querySelector(".ed-faixa .fila-edital-73"); if (!f) return null; f.querySelector("details.fila-resto").open = true; const cols = [...f.querySelectorAll(".fila-col")].map((c) => c.getBoundingClientRect()); return { rot: [...f.querySelectorAll(".fila-rot")].map((x) => x.textContent), lado: cols.length === 2 && Math.abs(cols[0].top - cols[1].top) < 2 && cols[1].left > cols[0].left, trecho: !!f.querySelector("details.fila-trecho:not([open])"), bts: [...f.querySelectorAll(".fila-acoes button")].map((x) => x.innerText.trim()) }; });
  ok("A24: «Hoje» e «Sugestão» lado a lado", fx && fx.rot.join() === "Hoje,Sugestão" && fx.lado, JSON.stringify(fx));
  ok("A24: trecho recolhido e as três saídas com nome inteiro", fx && fx.trecho && ["Usar a sugestão", "Deixar como está", "Escolher outro"].every((t) => fx.bts.includes(t)), JSON.stringify(fx && fx.bts));
  await p.locator(".ed-faixa").first().screenshot({ path: path.join(OUT, "e2-faixa-a24-1366.png") });

  // O cursinho usa as mesmas peças.
  await clicar(p, '[data-action="modo-cursinho"]');
  ok("Cursinho com as mesmas peças", (await p.locator(".ed-barra-73").count()) === 1 && (await p.locator(".ed-cab").count()) > 0);
  ok("Sem erro de página (computador)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── Celular 390, edital pequeno ──────────────────────────────────────────────────────────────
{
  const { ctx, p, erros } = await sessao({ w: 390, h: 844 });
  await estrutura(p); await abrirTudo(p);
  const cel = await p.evaluate(() => {
    const vis = (e) => !!e && getComputedStyle(e).display !== "none" && e.getBoundingClientRect().width > 0;
    const segL = [...document.querySelectorAll(".ed-modos .seg-longo")], segC = [...document.querySelectorAll(".ed-modos .seg-curto")];
    const rotL = [...document.querySelectorAll(".ed-barra-est .rot-longo")], rotC = [...document.querySelectorAll(".ed-barra-est .rot-curto")];
    const h1 = document.querySelector(".page-head h1").getBoundingClientRect(), imp = document.querySelector(".ed-imprimir").getBoundingClientRect();
    return { seg: segC.length > 0 && segC.every(vis) && !segL.some(vis), rot: rotC.length > 0 && rotC.every(vis) && !rotL.some(vis), impLinha: imp.top < h1.bottom && imp.bottom > h1.top, impTxt: vis(document.querySelector(".ed-imprimir-txt")), lado: document.documentElement.scrollWidth > innerWidth + 1, segTip: [...document.querySelectorAll(".ed-modos [data-action]")].some((b) => b.hasAttribute("data-tip")) };
  });
  ok("D12: rótulos curtos no seletor de vista e na barra", cel.seg && cel.rot, JSON.stringify(cel));
  ok("D12: o seletor de vista sem tooltip repetindo o rótulo", !cel.segTip);
  ok("N21: imprimir só com o ícone, na linha do título", cel.impLinha && !cel.impTxt, JSON.stringify(cel));
  ok("Celular: sem rolagem lateral", !cel.lado);
  const m = (await medirRegua(p, PECAS)).filter((x) => x.pior > TOLERANCIA_PX);
  ok(`Régua da Estrutura dentro de ${TOLERANCIA_PX} px (celular)`, m.length === 0, JSON.stringify(m.slice(0, 2)));
  // Alvo real de toque, medido ponto a ponto na vertical (a área ampliada pelo ::after conta).
  const alvos = await p.evaluate(() => [...document.querySelectorAll(".ed-grupo-est .ed-linha [data-action='done-top'], .ed-grupo-est .ed-rel > summary")].slice(0, 6).map((b) => {
    b.scrollIntoView({ block: "center" }); const r = b.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const acerta = (y) => { const e = document.elementFromPoint(cx, y); return !!e && (e === b || b.contains(e)); };
    let px = 0; for (let d = -30; d <= 30; d++) if (acerta(cy + d)) px++;
    return { cls: b.className.split(" ")[0], px };
  }));
  ok("Celular: ✓ e pílula com alvo de toque ≥ 40 px", alvos.length > 0 && alvos.every((a) => a.px >= 40), JSON.stringify(alvos));
  await p.screenshot({ path: path.join(OUT, "e2-estrutura-390.png") });
  ok("Sem erro de página (celular)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── Celular 390, edital grande (400 tópicos): ✓ em menos de 50 ms, sem redesenhar ─────────────
{
  const { ctx, p, erros } = await sessao({ w: 390, h: 844, edital: "g" });
  await estrutura(p); await abrirTudo(p);
  const ids = await p.evaluate(() => [...document.querySelectorAll(".ed-grupo-est .ed-linha[data-id]")].slice(0, 5).map((l) => l.dataset.id));
  const tempos = [];
  for (const id of ids) { const r = await clicarCheck(p, id); tempos.push(r.dt); await p.waitForTimeout(150); }
  await p.waitForTimeout(900);
  const med = [...tempos].sort((a, b) => a - b)[2];
  ok("Celular grande: ✓ em menos de 50 ms (mediana de 5)", med < 50, `${med.toFixed(1)} ms ${JSON.stringify(tempos.map((x) => Math.round(x)))}`);
  ok("Celular grande: nenhum ✓ redesenhou a tela", (await Promise.all(ids.map((id) => mesmaLinha(p, id)))).every(Boolean));
  // Desenho no estado de abertura (como o cursinho na E1); com as 10 disciplinas abertas (400 linhas), só registra.
  const medir = async () => { const d = []; for (let i = 0; i < 5; i++) d.push(await p.evaluate(() => { const t0 = performance.now(); window.app.refresh(); return performance.now() - t0; })); return [...d].sort((a, b) => a - b)[2]; };
  const medAberto = await medir();
  await clicar(p, '[data-action="ed-recolher"]');
  const medD = await medir();
  ok("Celular grande: a Estrutura desenha em menos de 150 ms (mediana de 5)", medD < 150, `${medD.toFixed(0)} ms; com as 400 linhas abertas: ${medAberto.toFixed(0)} ms`);
  ok("Sem erro de página (grande)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

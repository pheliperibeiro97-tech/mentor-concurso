// Frente 74, E4: Lei Seca e Jurisprudência (README da frente, §4; D-74h, D-74i, D-74j).
// - abas Ler · Treinar · Plano de leitura;
// - «O que mais cai» separado: ★ no item, chip «Só o que mais cai» (filtro) e «Incidência ▾» (Sugerir com a IA,
//   Importar estatística, Limpar com confirmação e Desfazer);
// - lei aberta: índice lateral (Livro › Título › Capítulo, lidos/total), clique vai até a parte, recolhe e lembra,
//   folha de baixo no celular; barra com rótulo curto no computador (Foco, Índice, Texto, Filtrar);
// - Jurisprudência: o lido é o ✓ comum; o «Estudar» de cada item foi para o ⋯;
// - Treinar: sem o ▶ do navegador («Números do dia» é o expansível do app).
// Uso: node dev/e2e/e2e-leiseca-74.mjs [pastaCapturas]   (Vite em E2E_APP, padrão http://localhost:1420)
import fs from "node:fs";
import path from "node:path";
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";
import { popularCheio } from "./popular-cheio.mjs";
const APP = process.env.E2E_APP || "http://localhost:1420";
const SAIDA = process.argv[2] || "";
if (SAIDA) fs.mkdirSync(SAIDA, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const esperar = (p, ms) => p.waitForTimeout(ms);
const ev = (p, f, a) => p.evaluate(f, a);

async function sessao(cfg) {
  const movel = cfg.w <= 560;
  const ctx = await abrirPerfil("f74lei-", { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: cfg.w, height: cfg.h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await esperar(p, 2500);
  await popular(p); await popularCheio(p);
  await ev(p, (tema) => { window.app.store.setConfig({ tema }); }, cfg.tema);
  await esperar(p, 400);
  return { ctx, p, erros, movel };
}
const foto = async (p, cfg, nome) => { if (SAIDA) await p.screenshot({ path: path.join(SAIDA, `${cfg.n}-${nome}.png`) }); };
const ir = async (p, r) => { for (let k = 0; k < 2; k++) { await p.keyboard.press("Escape"); await esperar(p, 100); } await ev(p, (r) => window.app.navigate(r), r); await esperar(p, 900); };
const abas = (p) => ev(p, () => [...document.querySelectorAll('#content .seg [data-action="modo"]')].map((b) => b.querySelector(".seg-txt")?.textContent.trim()));

for (const cfg of [{ w: 1366, h: 900, tema: "claro", n: "d-claro" }, { w: 1366, h: 900, tema: "escuro", n: "d-escuro" }, { w: 390, h: 844, tema: "claro", n: "cel" }]) {
  const { ctx, p, erros, movel } = await sessao(cfg);
  const T = (s) => `[${cfg.n}] ${s}`;

  // ---------- Lei Seca ----------
  await ir(p, "leiseca");
  ok(T("Lei Seca: abas Ler · Treinar · Plano de leitura"), JSON.stringify(await abas(p)) === JSON.stringify(["Ler", "Treinar", "Plano de leitura"]), (await abas(p)).join(" | "));
  await p.locator(".lb-card").first().click(); await esperar(p, 1000);
  const barra = await ev(p, () => [...document.querySelectorAll(".ler-tool")].map((b) => ({ rot: b.querySelector(".ler-tool-rot")?.textContent || "", vis: !!b.querySelector(".ler-tool-rot")?.checkVisibility(), aria: b.getAttribute("aria-label") || "" })));
  const rots = barra.map((b) => b.rot).filter(Boolean);
  ok(T("barra da lei: Foco, Índice, Texto, Filtrar"), ["Foco", "Índice", "Texto", "Filtrar"].every((r) => rots.includes(r)), rots.join(" | "));
  ok(T(movel ? "celular: só ícone, com nome para leitor de tela" : "computador: o rótulo aparece"), movel ? barra.every((b) => !b.vis && b.aria) : barra.filter((b) => b.rot).every((b) => b.vis), JSON.stringify(barra).slice(0, 160));
  const idx = await ev(p, () => { const a = document.querySelector('.idx-lat[data-idx="lei"]'); return { existe: !!a, vis: !!a?.checkVisibility(), nos: a ? a.querySelectorAll(".li-no").length : 0, n: a?.querySelector(".idx-lat-n")?.textContent || "" }; });
  ok(T("índice lateral da lei com a estrutura e lidos/total"), idx.existe && idx.nos >= 3 && /\d+\/\d+ lidos/.test(idx.n) && idx.vis === !movel, JSON.stringify(idx));
  await foto(p, cfg, "lei-aberta");
  if (movel) {
    await p.locator(".ler-tool-idx").click(); await esperar(p, 500);
    ok(T("celular: «Índice» abre a folha de baixo"), await p.locator(".idx-lat.is-folha").count() === 1);
    await foto(p, cfg, "lei-indice-folha");
  }
  await p.locator(".li-no").last().click(); await esperar(p, 900);
  const foi = await ev(p, () => { const b = [...document.querySelectorAll(".li-no")].pop(); const k = b.getAttribute("data-li-key"); const s = document.querySelector(`details.ls-estr[data-estr-key="${CSS.escape(k)}"] > summary`); const r = s?.getBoundingClientRect(); return { top: r ? Math.round(r.top) : null, on: b.classList.contains("on"), folha: !!document.querySelector(".idx-lat.is-folha") }; });
  ok(T("clicar numa parte vai até ela e marca no índice"), foi.top !== null && foi.top >= 0 && foi.top < 320 && foi.on && !foi.folha, JSON.stringify(foi));
  if (!movel) {
    await p.locator('.idx-lat[data-idx="lei"] .idx-lat-recolher').click(); await esperar(p, 400);
    const r1 = await ev(p, () => ({ rec: document.querySelector('.idx-lat[data-idx="lei"]').classList.contains("is-recolhido"), cfg: !!(window.app.store.get().config.idxRecolhido || {}).lei, aria: document.querySelector(".ler-tool-idx").getAttribute("aria-pressed") }));
    ok(T("recolher o índice: some, lembra no aparelho e o «Índice» da barra fica desligado"), r1.rec && r1.cfg && r1.aria === "false", JSON.stringify(r1));
    await foto(p, cfg, "lei-indice-recolhido");
    await p.locator(".ler-tool-idx").click(); await esperar(p, 400);
    ok(T("«Índice» da barra mostra de novo"), await ev(p, () => !document.querySelector('.idx-lat[data-idx="lei"]').classList.contains("is-recolhido") && !(window.app.store.get().config.idxRecolhido || {}).lei));
  }
  await p.locator(".ler-mais-tool > summary").click(); await esperar(p, 300);
  ok(T("⋯ da lei: «Recolher tudo (só os títulos)» e «Incidência»"), await ev(p, () => { const t = document.querySelector(".ler-mais-tool .ls-mais-pop").textContent; return /Recolher tudo/.test(t) && /Incidência/.test(t); }));
  await p.keyboard.press("Escape"); await esperar(p, 200);

  // Treinar
  await ev(p, () => document.querySelector('[data-action="modo"][data-modo="estudar"]').click()); await esperar(p, 800);
  const tr = await ev(p, () => ({ edAjuda: document.querySelectorAll("#content details.ed-ajuda").length, mais: !!document.querySelector(".est-mais > summary .est-chev"), marcador: getComputedStyle(document.querySelector(".est-mais > summary") || document.body).display }));
  ok(T("Treinar: sem ▶ do navegador; «Números do dia» com a seta do app"), tr.edAjuda === 0 && tr.mais && tr.marcador === "flex", JSON.stringify(tr));
  await foto(p, cfg, "lei-treinar");
  await ev(p, () => document.querySelector('[data-action="modo"][data-modo="metas"]').click()); await esperar(p, 700);
  ok(T("Plano de leitura abre"), await ev(p, () => document.querySelector('[data-modo="metas"]').classList.contains("on")));

  // ---------- Jurisprudência ----------
  await ir(p, "jurisprudencia");
  await ev(p, () => document.querySelector('[data-action="modo"][data-modo="ler"]')?.click()); await esperar(p, 700);
  ok(T("Jurisprudência: abas Ler · Treinar · Plano de leitura"), JSON.stringify(await abas(p)) === JSON.stringify(["Ler", "Treinar", "Plano de leitura"]));
  let j = await ev(p, () => ({ estudar: document.querySelectorAll(".ls-estudar-menu").length, nativo: document.querySelectorAll('.ls-item input[type="checkbox"]').length, chk: document.querySelectorAll(".ls-item .ls-chk-lido").length, botaoAntigo: [...document.querySelectorAll("#content button")].some((b) => b.textContent.trim() === "O que mais cai") }));
  ok(T("sem «Estudar» por item, sem caixa nativa, com o ✓ comum"), j.estudar === 0 && j.nativo === 0 && j.chk > 0, JSON.stringify(j));
  ok(T("o botão solto «O que mais cai» saiu (virou «Incidência ▾»)"), !j.botaoAntigo && await p.locator(".ls-inc-menu > summary").count() === 1);
  // ✓ lido
  const id0 = await ev(p, () => document.querySelector(".ls-item .ls-chk-lido").getAttribute("data-id"));
  await p.locator(`.ls-chk-lido[data-id="${id0}"]`).click(); await esperar(p, 600);
  ok(T("✓ marca como lido"), await ev(p, (id) => !!window.app.store.get().indicacoes.find((i) => i.id === id).lido && document.querySelector(`.ls-chk-lido[data-id="${id}"]`).getAttribute("aria-checked") === "true", id0));
  await p.locator(`.ls-chk-lido[data-id="${id0}"]`).click(); await esperar(p, 600);
  // ⋯ com «Estudar esta tese»
  await p.locator(".ls-item .ls-acoes .ls-mais > summary").first().click(); await esperar(p, 300);
  const menu = await ev(p, () => document.querySelector(".ls-item .ls-acoes .ls-mais[open] .ls-mais-pop")?.textContent || "");
  ok(T("⋯ da súmula começa com «Estudar esta tese» (Certo/Errado, Flashcards, Questões, Ler em foco)"), /Estudar esta tese/.test(menu) && /Certo\/Errado/.test(menu) && /Flashcards/.test(menu) && /Ler em foco/.test(menu), menu.slice(0, 120));
  await foto(p, cfg, "juris-menu-item");
  await p.keyboard.press("Escape"); await ev(p, () => document.querySelectorAll("details[open]").forEach((d) => d.removeAttribute("open"))); await esperar(p, 200);
  // ★ + chip
  const ids = await ev(p, () => [...document.querySelectorAll('.ls-item [data-action="toggle-pq"]')].slice(0, 2).map((b) => b.getAttribute("data-id")));
  await ev(p, () => window.app.store.get().indicacoes.filter((i) => i.tipo === "juris").forEach((i) => window.app.store.setIndicacaoPQ(i.id, false)));
  await esperar(p, 300);
  await p.locator(`[data-action="toggle-pq"][data-id="${ids[0]}"]`).click(); await esperar(p, 600);
  const total = await p.locator(".ls-item").count();
  const chip = p.locator(".ls-chip-pq");
  ok(T("★ num item faz aparecer o chip «Só o que mais cai 1»"), await chip.count() === 1 && /Só o que mais cai\s*1/.test(await chip.textContent()));
  await chip.click(); await esperar(p, 600);
  ok(T("o chip filtra: só o item com ★"), await p.locator(".ls-item").count() === 1 && await ev(p, () => document.querySelector(".ls-chip-pq").getAttribute("aria-pressed")) === "true", `${total} → ${await p.locator(".ls-item").count()}`);
  await foto(p, cfg, "juris-so-mais-cai");
  await p.locator(".ls-chip-pq").click(); await esperar(p, 600);
  ok(T("de novo: mostra tudo"), await p.locator(".ls-item").count() === total);
  // Incidência ▾
  await p.locator(".ls-inc-menu > summary").click(); await esperar(p, 300);
  const inc = await ev(p, () => [...document.querySelectorAll(".ls-inc-menu .ls-mais-pop button")].map((b) => b.textContent.trim()));
  ok(T("Incidência ▾: Sugerir com a IA, Importar estatística, Limpar as marcas"), JSON.stringify(inc) === JSON.stringify(["Sugerir com a IA", "Importar estatística", "Limpar as marcas"]), inc.join(" | "));
  await foto(p, cfg, "juris-incidencia");
  await p.locator('.ls-inc-menu [data-action="pq-importar"]').click(); await esperar(p, 700);
  ok(T("«Importar estatística» abre a janela já na aba da estatística"), await p.locator("#pq-texto").count() === 1);
  await p.keyboard.press("Escape"); await esperar(p, 500);
  await p.locator(".ls-inc-menu > summary").click(); await esperar(p, 300);
  await p.locator('.ls-inc-menu [data-action="pq-limpar"]').click(); await esperar(p, 500);
  const pergunta = await ev(p, () => document.querySelector(".modal-overlay .modal-msg")?.textContent || "");
  ok(T("Limpar pergunta antes"), /Tirar a marca/.test(pergunta), pergunta.slice(0, 80));
  await p.locator('.modal-overlay [data-c="ok"]').click(); await esperar(p, 600);
  ok(T("Limpar tira a ★"), await ev(p, (id) => !window.app.store.get().indicacoes.find((i) => i.id === id).pq, ids[0]));
  const desf = p.locator(".toast-acao", { hasText: "Desfazer" }).last();
  if (await desf.count()) { await desf.click(); await esperar(p, 600); }
  ok(T("Desfazer devolve a ★"), await ev(p, (id) => !!window.app.store.get().indicacoes.find((i) => i.id === id).pq, ids[0]));
  await foto(p, cfg, "juris-ler");
  // D-74c (sugestão aceita em 23/12): o Auto grifa as restritivas em laranja; os vermelhos antigos dele só mudam com o OK.
  const auto = await ev(p, () => { const st = window.app.store; const ind = st.get().indicacoes.find((i) => i.tipo === "lei" && (i.texto || "").length > 20);
    const n = st.autoMarcar("indicacao", ind.id, "O prazo é de 15 dias, salvo disposição em contrário.");
    const novas = st.get().marcacoes.filter((m) => m.alvoId === ind.id && m.origem === "auto");
    st.get().marcacoes.push({ id: "mk_auto_antigo", alvoTipo: "indicacao", alvoId: ind.id, cor: "vermelho", inicio: 0, fim: 2, texto: "O ", origem: "auto", criadoEm: "2026-11-01T10:00:00Z" });
    st.get().marcacoes.push({ id: "mk_meu_vermelho", alvoTipo: "indicacao", alvoId: ind.id, cor: "vermelho", inicio: 3, fim: 8, texto: "prazo", criadoEm: "2026-11-01T10:00:00Z" });
    st.setConfig({});
    return { n, cores: novas.map((m) => m.cor).sort().join(",") }; });
  ok(T("D-74c: o Auto grifa prazo em azul e restritiva em laranja"), /azul/.test(auto.cores) && /laranja/.test(auto.cores) && !/vermelho/.test(auto.cores), JSON.stringify(auto));
  await ir(p, "leiseca");
  await p.locator('[data-action="modo"][data-modo="ler"]').first().click(); await esperar(p, 600);
  // A faixa fica fora da lei aberta (o leitor da lei esconde as faixas): volta à lista de leis.
  for (let k = 0; k < 3 && await p.locator('[data-action="voltar-biblioteca"]').count(); k++) { await p.locator('[data-action="voltar-biblioteca"]').first().click(); await esperar(p, 500); }
  const dbg = await ev(p, () => ({ antigos: window.app.store.autoVermelhosAntigos().length, faixa: !!document.querySelector(".ed-faixa"), rota: window.app.rotaAtual, abas: [...document.querySelectorAll('[data-action="modo"].on, [data-action="modo"][aria-pressed="true"]')].map((b) => b.dataset.modo).join(","), h1: document.querySelector("#content h1, #content h2")?.textContent }));
  const btnTroca = p.locator('[data-action="auto-laranja"]');
  if (!(await btnTroca.isVisible())) { const mais = p.locator(".ed-faixa-mais > summary"); if (await mais.count()) { await mais.click(); await esperar(p, 200); } }
  ok(T("D-74c: a faixa pergunta se troca os vermelhos antigos do Auto"), await btnTroca.isVisible(), JSON.stringify(dbg));
  if (!(await btnTroca.isVisible())) throw new Error("faixa ausente " + JSON.stringify(dbg));
  await foto(p, cfg, "auto-laranja-faixa");
  await btnTroca.click(); await esperar(p, 600);
  let cs = await ev(p, () => { const ms = window.app.store.get().marcacoes; return { auto: ms.find((m) => m.id === "mk_auto_antigo").cor, meu: ms.find((m) => m.id === "mk_meu_vermelho").cor }; });
  ok(T("D-74c: «Trocar para laranja» muda só o grifo do Auto; o seu vermelho fica"), cs.auto === "laranja" && cs.meu === "vermelho", JSON.stringify(cs));
  await p.locator(".toast-acao", { hasText: "Desfazer" }).last().click(); await esperar(p, 500);
  cs = await ev(p, () => window.app.store.get().marcacoes.find((m) => m.id === "mk_auto_antigo").cor);
  ok(T("D-74c: Desfazer devolve o vermelho"), cs === "vermelho", cs);
  await ev(p, () => { const st = window.app.store; st.get().marcacoes = st.get().marcacoes.filter((m) => !["mk_auto_antigo", "mk_meu_vermelho"].includes(m.id)); st.setConfig({}); });
  ok(T("sem erro de página"), erros.length === 0, erros.join(" | "));
  await ctx.close();
}
const falhas = res.filter((l) => l.startsWith("FALHA"));
console.log(`\n${res.length - falhas.length}/${res.length} ok`);
process.exit(falhas.length ? 1 : 0);

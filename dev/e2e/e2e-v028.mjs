// Ponta a ponta v0.28 (relato do usuário de 07/12/2026: Hoje + Planejamento). node e2e-v028.mjs <saida>
// 1. Hoje: «Ver semana», «Adicionar ao dia», «Adicionar lembrete» e «Ver acompanhamento completo»
//    com a mesma letra (tamanho e peso).
// 2. Editor único de tarefa: avulsa em edição sem o quadradinho de concluir e sem Agendar/Editar/
//    Remover soltos; Salvar e Cancelar no rodapé; Enter salva, Esc cancela; tempo em pílula.
// 3. Tarefa com dia: editar categoria/tempo/observação; «Adicionar tarefa» do dia com o mesmo editor.
// 4. Rotina semanal: adicionar com o dia em pílulas, editar (inclusive o tempo) e remover.
// 5. Um editor por vez.
// 6. «Mentor» ao lado de «Adicionar tarefas» nas duas visões (Semana | Lista), com «Montar a
//    semana» e «Sugerir avulsas»; o cabeçalho da página não tem mais «Montar a semana».
import { chromium } from "playwright-core"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

async function sessao({ w = 1366, h = 768 } = {}) {
  const movel = w <= 560;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "v28-")), { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  return { ctx, p, erros };
}
const ir = async (p, rota) => { await p.evaluate((r) => window.app.navigate(r), rota); await p.waitForTimeout(600); };
const clicar = async (p, sel) => { await p.locator(sel).first().click(); await p.waitForTimeout(350); };
const st = (p, f, a) => p.evaluate(f, a);

{
  const { ctx, p, erros } = await sessao();
  // ---------- 1. Hoje ----------
  await ir(p, "hoje");
  const medidas = await p.evaluate(() => ['.plano-h [data-rota="planejamento"]', ".hl-add", "[data-lem-novo].lnk", '.hoje-rodape [data-rota="diagnostico"]'].map((s) => {
    const e = document.querySelector(s); if (!e) return null; const c = getComputedStyle(e); return `${c.fontSize}/${c.fontWeight}`;
  }));
  ok("Hoje: os quatro links com a mesma letra", medidas.every(Boolean) && new Set(medidas).size === 1, medidas.join(" "));

  // ---------- 6. Cabeçalho e menu do Mentor ----------
  await ir(p, "planejamento");
  ok("Cabeçalho sem «Montar a semana»", (await p.locator('.page-head [data-action="pedir-plano"], .plan-acoes [data-action="pedir-plano"]').count()) === 0);
  const rot = await p.locator('.cronograma-card > .seg button').allInnerTexts();
  ok("Visões chamam-se Semana e Lista", rot.map((t) => t.trim()).join("|") === "Semana|Lista", rot.join("|"));
  ok("Semana: «Mentor» ao lado de «Adicionar tarefas»", (await p.locator('.add-toolbar [data-action="abrir-import"] + .mentor-menu').count()) === 1);
  await clicar(p, ".mentor-menu > summary");
  ok("Menu do Mentor com as duas propostas", (await p.locator('.mentor-menu[open] [data-action="pedir-plano"]').count()) === 1 && (await p.locator('.mentor-menu[open] [data-action="toggle-replan"]').count()) === 1);
  await clicar(p, '.mentor-menu[open] [data-action="toggle-replan"]');
  ok("«Sugerir avulsas» a partir da Semana abre a Lista com as sugestões", (await p.locator(".replan-panel").count()) === 1 && (await p.locator('.cronograma-card > .seg button.on').innerText()).includes("Lista"));
  await clicar(p, '[data-action="cancelar-replan"]');
  ok("Lista: «Mentor» ao lado de «Adicionar tarefas»", (await p.locator('.add-toolbar [data-action="toggle-extrair"] + .mentor-menu').count()) === 1);
  await clicar(p, ".mentor-menu > summary");
  await clicar(p, '.mentor-menu[open] [data-action="pedir-plano"]');
  ok("«Montar a semana» a partir da Lista volta à Semana com a proposta", (await p.locator('.cronograma-card > .seg button.on').innerText()).includes("Semana") && (await p.locator('[data-action="aceitar-plano"]').count()) >= 1);
  await clicar(p, '[data-action="descartar-plano"]');

  // ---------- 2. Avulsa em edição ----------
  await clicar(p, '[data-action="ver-soltas"]');
  const idAv = await p.locator(".lista-missoes .missao-item").first().getAttribute("data-id");
  await clicar(p, `.missao-item[data-id="${idAv}"] [data-action="edit-titulo"]`);
  const li = p.locator(`.missao-item[data-id="${idAv}"]`);
  ok("Avulsa em edição: sem quadradinho de concluir", (await li.locator('input[type="checkbox"]').count()) === 0);
  ok("Avulsa em edição: sem Agendar/Editar soltos", (await li.locator('[data-action="agendar-miss"], [data-action="edit-titulo"]').count()) === 0);
  const ordem = await li.locator(".ted-rodape button").allInnerTexts();
  ok("Rodapé: Remover à esquerda, Cancelar e Salvar à direita", ordem.map((t) => t.trim()).join("|") === "Remover|Cancelar|Salvar", ordem.join("|"));
  ok("Foco no título ao abrir", await p.evaluate(() => document.activeElement && document.activeElement.classList.contains("ted-titulo")));
  await li.locator(".ted-titulo").fill("Ler súmulas novas do STJ (Corte Especial)");
  await li.locator(".ted-obs").fill("Informativos 800 a 805");
  await li.locator(".ted-cat").selectOption("Revisão");
  await li.locator(".ted-estim").selectOption("45");
  await li.locator(".ted-titulo").press("Enter"); await p.waitForTimeout(400);
  const av = await st(p, (id) => { const m = window.app.store.get().missoes.find((x) => x.id === id); return m && { t: m.titulo, c: m.categoria, e: m.estimMin, o: m.comentario, f: m.concluida }; }, idAv);
  ok("Enter salva título, categoria, tempo e observação", av && av.t === "Ler súmulas novas do STJ (Corte Especial)" && av.c === "Revisão" && av.e === 45 && av.o === "Informativos 800 a 805" && !av.f, JSON.stringify(av));
  ok("Depois de salvar, o editor fecha (o foco não segura o redesenho)", (await p.locator(".ted").count()) === 0 && (await p.locator(`.missao-item[data-id="${idAv}"] .missao-titulo`).innerText()).includes("Corte Especial"));
  await clicar(p, `.missao-item[data-id="${idAv}"] [data-action="edit-titulo"]`);
  await p.locator(`.missao-item[data-id="${idAv}"] .ted-titulo`).fill("NÃO DEVE GRAVAR");
  await p.keyboard.press("Escape"); await p.waitForTimeout(400);
  ok("Esc cancela sem gravar", (await st(p, (id) => window.app.store.get().missoes.find((x) => x.id === id).titulo, idAv)) === "Ler súmulas novas do STJ (Corte Especial)" && (await p.locator(".ted").count()) === 0);

  // ---------- 3. Tarefa com dia ----------
  await clicar(p, '[data-action="ver-semana"]');
  const idDia = await p.locator(".dia-item.arrastavel").first().getAttribute("data-id");
  await clicar(p, `.dia-item[data-id="${idDia}"] .dia-edit`);
  const ed = p.locator(`.ted[data-ted="edit:${idDia}"]`);
  ok("Tarefa com dia: editor aberto, sem quadradinho", (await ed.count()) === 1 && (await p.locator(`.dia-item[data-id="${idDia}"] input[type="checkbox"]`).count()) === 0);
  await ed.locator(".ted-estim").selectOption("");
  await ed.locator(".ted-cat").selectOption("Prática");
  ok("A barra do editor acompanha a categoria", await ed.evaluate((e) => getComputedStyle(e).getPropertyValue("--ted-cor").includes("accent-green") || !!e.querySelector(".cd-pratica")));
  await clicar(p, `.ted[data-ted="edit:${idDia}"] .ted-ok`);
  const md = await st(p, (id) => { const m = window.app.store.get().missoes.find((x) => x.id === id); return { c: m.categoria, e: m.estimMin }; }, idDia);
  ok("Salvar grava categoria e «Sem tempo»", md.c === "Prática" && md.e == null, JSON.stringify(md));
  const diaData = await p.locator(".dia-linha[data-dia-data]").nth(1).getAttribute("data-dia-data");
  await clicar(p, `.dia-linha[data-dia-data="${diaData}"] .dia-add`);
  const edDia = p.locator(`.ted[data-ted="dia:${diaData}"]`);
  await edDia.locator(".ted-titulo").fill("Questões de Recursos");
  await edDia.locator(".ted-obs").fill("Só CESPE");
  await edDia.locator(".ted-cat").selectOption("Prática");
  await edDia.locator(".ted-estim").selectOption("60");
  await clicar(p, `.ted[data-ted="dia:${diaData}"] .ted-ok`);
  const nova = await st(p, (d) => { const m = window.app.store.get().missoes.find((x) => x.titulo === "Questões de Recursos"); return m && { d: m.data === d, c: m.categoria, e: m.estimMin, o: m.comentario }; }, diaData);
  ok("«Adicionar tarefa» do dia grava dia, categoria, tempo e observação", nova && nova.d && nova.c === "Prática" && nova.e === 60 && nova.o === "Só CESPE", JSON.stringify(nova));

  // ---------- 5. Um editor por vez ----------
  await clicar(p, ".dia-item.arrastavel .dia-edit");
  await clicar(p, `.dia-linha[data-dia-data="${diaData}"] .dia-add`);
  ok("Um editor por vez", (await p.locator(".ted").count()) === 1);
  await clicar(p, '.ted [data-action="cancelar-add-dia"]');

  // ---------- 4. Rotina ----------
  await clicar(p, '[data-action="toggle-rotina-painel"]');
  ok("Rotina: lista sem campos abertos", (await p.locator(".rot-painel .ted").count()) === 0 && (await p.locator('.rot-painel [data-action="rotina-nova"]').count()) === 1);
  await clicar(p, '[data-action="rotina-nova"]');
  const edR = p.locator('.ted[data-ted="rotina:nova"]');
  await edR.locator(".ted-titulo").fill("Revisar flashcards da semana");
  await clicar(p, '.ted[data-ted="rotina:nova"] .ted-dia-btn[data-dia="3"]');
  ok("Dia escolhido em pílula sem perder o texto", (await edR.locator(".ted-titulo").inputValue()) === "Revisar flashcards da semana" && (await edR.locator('.ted-dia-btn[data-dia="3"]').getAttribute("aria-checked")) === "true");
  await edR.locator(".ted-estim").selectOption("30");
  await clicar(p, '.ted[data-ted="rotina:nova"] .ted-ok');
  const r = await st(p, () => { const r = window.app.store.get().rotinas.find((x) => x.titulo === "Revisar flashcards da semana"); return r && { id: r.id, dia: r.dia, e: r.estimMin }; });
  ok("Rotina adicionada na quarta com 30 min", r && r.dia === 3 && r.e === 30, JSON.stringify(r));
  await clicar(p, `.rot-item [data-action="rotina-editar"][data-id="${r.id}"]`);
  await p.locator(`.ted[data-ted="rotina:${r.id}"] .ted-estim`).selectOption("45");
  await clicar(p, `.ted[data-ted="rotina:${r.id}"] .ted-ok`);
  ok("Editar a rotina grava o tempo", (await st(p, (id) => window.app.store.get().rotinas.find((x) => x.id === id).estimMin, r.id)) === 45);
  await clicar(p, `.rot-item [data-action="del-rotina"][data-id="${r.id}"]`);
  await clicar(p, ".modal-overlay .btn-danger, .modal-overlay .btn-primary");
  ok("Remover a rotina", (await st(p, (id) => !window.app.store.get().rotinas.some((x) => x.id === id), r.id)));

  await p.screenshot({ path: path.join(OUT, "v028-planejamento.png") });
  ok("Sem erro de página", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ---------- Celular: editor cabe e mantém os alvos de toque ----------
{
  const { ctx, p, erros } = await sessao({ w: 390, h: 844 });
  await ir(p, "planejamento");
  await clicar(p, '[data-action="ver-soltas"]');
  await clicar(p, '.missao-item [data-action="edit-titulo"]');
  const m = await p.evaluate(() => { const e = document.querySelector(".ted"); const b = e.getBoundingClientRect(); const ok = [...e.querySelectorAll(".ted-rodape .btn")].map((x) => Math.round(x.getBoundingClientRect().height)); return { dentro: b.right <= innerWidth && b.left >= 0, rolagem: document.documentElement.scrollWidth > innerWidth, alturas: ok }; });
  ok("Celular: editor dentro da tela, sem rolagem lateral", m.dentro && !m.rolagem, JSON.stringify(m));
  ok("Celular: botões do rodapé com 44 px", m.alturas.every((h) => h >= 44), m.alturas.join(","));
  await p.screenshot({ path: path.join(OUT, "v028-celular.png") });
  ok("Sem erro de página (celular)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

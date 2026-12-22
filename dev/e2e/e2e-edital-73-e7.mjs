// Frente 73, etapa E7 (janelas restantes, estados vazios e impressão). node e2e-edital-73-e7.mjs <saida>
// N11: título da janela = texto do menu, sem título repetido, «Importar arquivo», sem controle nativo, opção
// indisponível some. A18: o app detecta os itens numerados e a escolha fica na revisão, com as contagens
// (texto numerado, corrido e misto). A22: «Ordem do estudo» em Configurações. N31: vazio com ação.
// A23/D22/N15/N28: cada vista imprime o que mostra (filtro e ordem), com quebra por disciplina.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
import { montarPequeno, montarGrande, TEXTO_NUMERADO, TEXTO_CORRIDO, TEXTO_MISTO, TEXTO_OFICIAL } from "./editais-73.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-73e7"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const esperar = (p, ms = 500) => p.waitForTimeout(ms);
async function sessao({ w = 1366, h = 900, grande = false } = {}) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("f73e7-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await esperar(p, 2500);
  if (grande) await p.evaluate(montarGrande); else { await popular(p); await p.evaluate(montarPequeno); }
  await p.evaluate(() => { window.print = () => {}; });
  return { ctx, p, erros };
}
const ir = async (p, modo) => {
  await p.evaluate(() => window.app.navigate("edital")); await esperar(p, 700);
  if (!(await p.locator(`[data-action="modo-${modo}"]`).count())) { await p.locator('[data-action="ddx-voltar"]').first().click(); await esperar(p, 600); }
  await p.locator(`[data-action="modo-${modo}"]`).first().click(); await esperar(p, 600);
};
const fechar = async (p) => { for (let i = 0; i < 3 && (await p.locator(".mm-overlay, .modal-overlay").count()); i++) { await p.keyboard.press("Escape"); await esperar(p, 300); } };
const titulo = (p) => p.evaluate(() => document.querySelector(".mm-overlay:last-of-type .mm-titulo")?.textContent.trim() || "");
const repetido = (p) => p.evaluate(() => { const t = document.querySelector(".mm-titulo")?.textContent.trim(); return [...document.querySelectorAll(".mm-corpo h1, .mm-corpo h2, .mm-corpo h3")].some((h) => h.textContent.trim() === t); });
const nativos = (p) => p.evaluate(() => document.querySelectorAll(".mm-corpo select, .mm-corpo input[type=checkbox], .mm-corpo input[type=radio]").length);
const abrirMais = async (p, acao) => { await p.locator(".ed-barra-73 .ed-mais > summary:visible").first().click(); await esperar(p, 300); const it = p.locator(`.doc-mais-pop [data-action="${acao}"]:visible`).first(); const txt = (await it.innerText()).trim(); await it.click(); await esperar(p, 700); return txt; };
const textoRevisao = (p) => p.evaluate(() => ({ modo: document.querySelector(".pv-modo")?.innerText.replace(/\s+/g, " ").trim() || "", on: document.querySelector('.pv-modo [data-action="ed-modo"].on')?.dataset.modo || "", tops: [...document.querySelectorAll(".pv-arv-top-txt")].map((x) => x.textContent.trim()), total: document.querySelector(".pv-total")?.textContent.replace(/\s+/g, " ").trim() }));
const lerImpressao = (p) => p.evaluate(() => { const a = document.getElementById("print-area"); return { html: a ? a.innerHTML : "", txt: a ? a.innerText : "", h2: [...(a ? a.querySelectorAll(".print-disc > h2") : [])].map((h) => h.childNodes[0].textContent.trim()), linhas: [...(a ? a.querySelectorAll("table.print-tab tbody tr") : [])].map((tr) => [...tr.children].map((td) => td.innerText.trim())), th: [...(a && a.querySelector("table.print-tab") ? a.querySelector("table.print-tab").querySelectorAll("thead th") : [])].map((x) => x.textContent.trim()), recorte: a?.querySelector(".print-recorte")?.textContent || "" }; });
const imprimir = async (p) => { await p.locator('[data-action="imprimir"]:visible').first().click(); await esperar(p, 400); return lerImpressao(p); };

// ── 1. Adicionar ao edital (N11 + A18) ──────────────────────────────────────────────────────────
{
  const { ctx, p, erros } = await sessao();
  await ir(p, "estrutura");
  await p.locator('[data-action="toggle-add-disc"]:visible').first().click(); await esperar(p, 600);
  const ent = await p.evaluate(() => ({ h: [...document.querySelectorAll(".mm-corpo h3")].length, ajuda: document.querySelectorAll(".mm-corpo .ed-ajuda").length, seg: document.querySelectorAll(".mm-corpo .ed-modo-seg").length, arq: document.querySelector(".mm-corpo .btn-file")?.textContent.trim(), info: !!document.querySelector(".mm-corpo .add-edital-desc .info-dica") }));
  ok("N11: «Adicionar ao edital» sem título repetido, explicação no «i», «Importar arquivo»", (await titulo(p)) === "Adicionar ao edital" && !ent.h && !ent.ajuda && ent.arq === "Importar arquivo" && ent.info, JSON.stringify(ent));
  ok("A18: a escolha «por frase · por item» saiu da entrada", ent.seg === 0);
  // Numerado.
  await p.locator("#ed-texto").fill(TEXTO_NUMERADO); await p.locator('[data-action="separar"]').click(); await esperar(p, 600);
  let r = await textoRevisao(p);
  ok("A18: texto numerado abre em «um tópico por item numerado», com as duas contagens", r.on === "item" && /Um tópico por frase \(20\)/.test(r.modo) && /Um tópico por item numerado \(7\)/.test(r.modo) && r.tops.length === 7 && /^\(1\) Pessoas naturais/.test(r.tops[0]), JSON.stringify(r));
  ok("A18: a escolha tem o «i»", (await p.locator(".pv-modo .info-dica").count()) === 1);
  await p.screenshot({ path: path.join(OUT, "e7-revisao-numerado.png") });
  await p.locator('.pv-modo [data-modo="frase"]').click(); await esperar(p, 500);
  r = await textoRevisao(p);
  ok("A18: trocar para «por frase» refaz a lista (20 tópicos), sem pergunta se nada mudou", r.on === "frase" && r.tops.length === 20 && !(await p.locator(".modal").count()), JSON.stringify(r.on));
  // Mexeu na lista: trocar pergunta antes.
  await p.locator('[data-action="ed-inc-top"]').first().click(); await esperar(p, 300);
  await p.locator('.pv-modo [data-modo="item"]').click(); await esperar(p, 500);
  const perg = await p.locator(".modal").count();
  ok("A18: com a lista mexida, trocar a forma de separar pergunta antes", perg === 1);
  if (perg) { await p.locator(".modal button", { hasText: "Trocar" }).click(); await esperar(p, 500); }
  ok("A18: confirmado, volta a um tópico por item", (await textoRevisao(p)).tops.length === 7);
  // Corrido: sem a escolha.
  await p.locator('[data-action="voltar-ed"]').click(); await esperar(p, 500);
  await p.locator("#ed-texto").fill(TEXTO_CORRIDO); await p.locator('[data-action="separar"]').click(); await esperar(p, 600);
  r = await textoRevisao(p);
  ok("A18: texto corrido vai por frase, e a opção indisponível (por item) nem aparece", !r.modo && r.tops.length === 7, JSON.stringify(r));
  // Misto: a disciplina numerada por item, a corrida por frase.
  await p.locator('[data-action="voltar-ed"]').click(); await esperar(p, 500);
  await p.locator("#ed-texto").fill(TEXTO_MISTO); await p.locator('[data-action="separar"]').click(); await esperar(p, 600);
  r = await textoRevisao(p);
  ok("A18: texto misto: a disciplina numerada vira um tópico por item e a corrida segue por frase", r.on === "item" && r.tops.length === 6 && r.tops.includes("Sistema tributário nacional") && r.tops.some((t) => /^\(2\) Sociedades/.test(t)) && /por frase \(12\)/.test(r.modo), JSON.stringify(r));
  await fechar(p);
  ok("Sem erro de página (adicionar)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── 2. As outras janelas (N11) e os vazios (N31) ───────────────────────────────────────────────
{
  const { ctx, p, erros } = await sessao();
  await ir(p, "estrutura");
  // Comparar com o edital oficial.
  let menu = await abrirMais(p, "toggle-oficial");
  ok("N11: «Comparar com o edital oficial» abre a janela com o mesmo nome, sem título repetido", (await titulo(p)) === menu && !(await repetido(p)), `${menu} / ${await titulo(p)}`);
  ok("N11: «Importar arquivo» também aqui", (await p.locator(".mm-corpo .btn-file").innerText()).trim() === "Importar arquivo");
  await p.locator("#oficial-texto").fill(TEXTO_OFICIAL); await p.locator('[data-action="conferir-oficial"]').click(); await esperar(p, 700);
  const lac0 = await p.locator(".oficial-lac").count();
  ok("N11: lacunas sem <select> nativo, com «Vincular a um tópico» e «Dispensar»", lac0 > 0 && (await nativos(p)) === 0 && (await p.locator('.oficial-lac [data-action="oficial-vincular"]').count()) === lac0 && (await p.locator('.oficial-lac [data-action="oficial-dispensar"]').first().innerText()).trim() === "Dispensar", String(lac0));
  const alinh = await p.evaluate(() => [...document.querySelectorAll(".oficial-lac")].map((li) => { const a = li.querySelector(".oficial-lac-acoes").getBoundingClientRect(); return Math.round(li.getBoundingClientRect().right - a.right); }));
  ok("N11: os botões das lacunas ficam alinhados à direita, todos iguais", new Set(alinh).size === 1, JSON.stringify(alinh));
  await p.locator('.oficial-lac [data-action="oficial-vincular"]').first().click(); await esperar(p, 500);
  const temEscolha = await p.locator(".modal").count();
  if (temEscolha) {
    await p.evaluate(() => document.querySelectorAll(".modal .escolha-grupo").forEach((d) => (d.open = true)));
    await p.locator(".modal .escolha-grupo-itens button", { hasText: "Responsabilidade civil" }).first().click(); await esperar(p, 600);
  }
  ok("N11: vincular pelo escolhedor de tópico do app tira a lacuna", temEscolha === 1 && (await p.locator(".oficial-lac").count()) === lac0 - 1, `${lac0} → ${await p.locator(".oficial-lac").count()}`);
  await fechar(p);
  menu = await abrirMais(p, "semclass-revisar");
  ok("N11: «Classificar por disciplina» abre a janela com o mesmo nome", (await titulo(p)) === menu, `${menu} / ${await titulo(p)}`);
  await fechar(p);
  // Cursinho: Adicionar aulas (com plano) e Trazer a grade (sem plano).
  await ir(p, "cursinho");
  await p.locator('[data-action="aulas-adicionar"]:visible').first().click(); await esperar(p, 600);
  ok("N11: «Adicionar aulas»: nome igual, «Acrescentar · Atualizar grade», «Importar arquivo», ajuda no «i»", (await titulo(p)) === "Adicionar aulas" && (await p.locator('.mm-corpo [data-modo="atualizar"]').count()) === 1 && (await p.locator(".mm-corpo .btn-file").innerText()).trim() === "Importar arquivo" && (await p.locator(".mm-corpo .ed-ajuda").count()) === 0 && (await p.locator(".mm-corpo .info-dica").count()) >= 1);
  // Arquivo .txt: lê e põe o texto na caixa.
  const txt = path.join(OUT, "grade.txt"); fs.writeFileSync(txt, "DIREITO CIVIL\nAula 01: Pessoas naturais; Bens\nAula 02: Contratos\n");
  await p.locator("#aulas-file").setInputFiles(txt); await esperar(p, 1500);
  ok("N31: depois de ler o arquivo, o texto fica na caixa", /Aula 01: Pessoas naturais/.test(await p.locator("#aulas-texto").inputValue()));
  await fechar(p);
  // Filtro sem resultado: o vazio do app com «Limpar filtro», nas três vistas.
  for (const modo of ["estrutura", "resumo", "cursinho"]) {
    await ir(p, modo);
    if (modo === "cursinho") { await p.locator('[data-action="cur-view"][data-v="topico"]').click(); await esperar(p, 500); }
    await p.locator(".ed-barra-73 .ed-busca:visible").first().fill("zzzz sem nada"); await esperar(p, 700);
    const v = await p.evaluate(() => ({ titulo: document.querySelector(".ed-lista .empty .empty-titulo")?.textContent.trim(), botao: document.querySelector('.ed-lista .empty [data-ft="limpar"]')?.textContent.trim() }));
    ok(`N31: filtro sem resultado (${modo}): o vazio do app com «Limpar filtro»`, v.titulo === "Nenhum tópico no filtro" && v.botao === "Limpar filtro", JSON.stringify(v));
    await p.locator('.ed-lista .empty [data-ft="limpar"]').click(); await esperar(p, 700);
    ok(`N31: «Limpar filtro» (${modo}) volta a lista`, (await p.locator(".ed-lista .empty").count()) === 0 && (await p.locator(".ed-barra-73 .ed-busca:visible").first().inputValue()) === "");
    if (modo === "cursinho") { await p.locator('[data-action="cur-view"][data-v="aula"]').click(); await esperar(p, 400); }
  }
  // Sem aulas: o vazio com «Trazer a grade do cursinho», e a janela com o mesmo nome, sem «Atualizar grade».
  await p.evaluate(() => { const s = window.app.store; s.get().aulas.splice(0); s.setConfig({}); });
  await ir(p, "cursinho");
  const vz = await p.evaluate(() => ({ t: document.querySelector(".empty .empty-titulo")?.textContent.trim(), b: document.querySelector('.empty [data-action="importar-aulas-mais"]')?.textContent.trim() }));
  ok("N31: cursinho sem aulas: o vazio do app com «Trazer a grade do cursinho»", vz.t === "Plano do cursinho (opcional)" && vz.b === "Trazer a grade do cursinho", JSON.stringify(vz));
  await p.locator('.empty [data-action="importar-aulas-mais"]').click(); await esperar(p, 600);
  ok("N11: a janela se chama «Trazer a grade do cursinho» e não oferece «Atualizar grade» sem plano", (await titulo(p)) === "Trazer a grade do cursinho" && (await p.locator('.mm-corpo [data-modo="atualizar"]').count()) === 0);
  await fechar(p);
  ok("Sem erro de página (janelas)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── 3. A22: Ordem do estudo em Configurações ───────────────────────────────────────────────────
{
  const { ctx, p, erros } = await sessao();
  await p.evaluate(() => window.app.navigate("config")); await esperar(p, 900);
  const sec = p.locator("section.card", { hasText: "Ordem do estudo" }).first();
  const c = await sec.evaluate((s) => ({ sel: s.querySelectorAll("select").length, bts: [...s.querySelectorAll('[data-action="cfg-ordem-estudo"]')].map((b) => `${b.textContent.trim()}${b.classList.contains("on") ? "*" : ""}`), info: !!s.querySelector(".info-dica") }));
  ok("A22: «Ordem do estudo» em Configurações, «Pelo edital · Pelas aulas do cursinho», sem <select>, com «i»", c.sel === 0 && c.bts.join("|") === "Pelo edital*|Pelas aulas do cursinho" && c.info, JSON.stringify(c));
  await sec.locator('[data-v="cursinho"]').click(); await esperar(p, 500);
  ok("A22: escolher em Configurações grava e vale no ··· do cursinho", (await p.evaluate(() => window.app.store.get().config.baseEstudo)) === "cursinho");
  await ir(p, "cursinho");
  await p.locator(".ed-barra-73 .ed-mais > summary:visible").first().click(); await esperar(p, 300);
  const marcado = await p.evaluate(() => [...document.querySelectorAll('.doc-mais-pop [data-action="cur-ordem"]')].map((b) => `${b.textContent.trim()}:${b.getAttribute("aria-checked") || (b.classList.contains("on") ? "true" : "false")}`));
  ok("A22: o ··· do cursinho mostra «Pelas aulas do cursinho» marcado", marcado.some((x) => /Pelas aulas do cursinho:true/.test(x)), JSON.stringify(marcado));
  ok("Sem erro de página (config)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── 4. Impressão por vista ──────────────────────────────────────────────────────────────────────
{
  const { ctx, p, erros } = await sessao();
  await ir(p, "estrutura");
  let im = await imprimir(p);
  ok("Estrutura: uma seção por disciplina, colunas ✓, Tópico, Relevância, Aproveitamento", im.h2.length === 4 && im.th.join("|") === "|Tópico|Relevância|Aproveitamento", JSON.stringify(im.th));
  const nTops = await p.evaluate(() => window.app.store.get().topicos.length);
  ok("Estrutura sem filtro: todos os tópicos, com ✓ e aproveitamento", im.linhas.length === nTops && im.linhas.some((l) => l[0] === "✓") && im.linhas.some((l) => /^\d+% \(\d+ de \d+\)$/.test(l[3])), String(im.linhas.length));
  // Ordem por relevância: igual à tela.
  await p.locator('.campo-escolha[data-action="ed-ordenar"]').click(); await esperar(p, 300);
  await p.locator('.modal [data-v="relevancia"]').click(); await esperar(p, 600);
  await p.locator('[data-action="ed-expandir"]').first().click().catch(() => {}); await esperar(p, 500);
  const tela = await p.evaluate(() => [...document.querySelectorAll('.ed-grupo:first-of-type .ed-linha .ed-l-nome')].map((x) => x.textContent.trim()));
  im = await imprimir(p);
  const papel = im.linhas.slice(0, tela.length).map((l) => l[1]);
  ok("Estrutura: a ordem do papel é a da tela, e o papel diz a ordem", JSON.stringify(papel) === JSON.stringify(tela) && /Ordem: Mais relevantes/.test(im.recorte), `${JSON.stringify(tela)} / ${JSON.stringify(papel)}`);
  // Filtro de busca.
  await p.locator(".ed-barra-73 .ed-busca:visible").first().fill("prescri"); await esperar(p, 700);
  im = await imprimir(p);
  ok("Estrutura com busca: só o que casa, só a disciplina dele, e o papel diz a busca", im.linhas.length === 1 && /Prescrição/.test(im.linhas[0][1]) && im.h2.join() === "Direito Civil" && /Busca: “prescri”/.test(im.recorte), JSON.stringify({ l: im.linhas, h: im.h2, r: im.recorte }));
  // Dossiê, com o mesmo filtro.
  await ir(p, "resumo");
  im = await imprimir(p);
  ok("Dossiê: a tabela com os números, respeitando o filtro", im.th.join("|") === "|Tópico|Relevância|Aproveitamento|Materiais|Questões|Flashcards|Tempo" && im.linhas.length === 1, JSON.stringify(im.th));
  await p.locator(".ed-barra-73 .ed-busca:visible").first().fill(""); await esperar(p, 600);
  // Cursinho por aula e por tópico.
  await ir(p, "cursinho");
  im = await imprimir(p);
  const nAulas = await p.evaluate(() => window.app.store.get().aulas.length);
  ok("Cursinho por aula: cada aula com o ✓ e os tópicos do edital", im.linhas.length === nAulas && im.th.join("|") === "|Aula|Tópicos" && /No edital:/.test(im.txt), `${im.linhas.length}/${nAulas}`);
  await p.locator('[data-action="cur-view"][data-v="topico"]').click(); await esperar(p, 500);
  im = await imprimir(p);
  ok("Cursinho por tópico: os tópicos com as aulas de cada um", im.th.join("|") === "|Tópico|Relevância|Aulas" && im.linhas.length === nTops, JSON.stringify(im.th));
  await p.locator('[data-action="cur-view"][data-v="aula"]').click(); await esperar(p, 400);
  // Painel da disciplina.
  await p.evaluate(() => { const d = window.app.store.get().disciplinas.find((x) => x.nome === "Direito Civil"); window.app.navigate("edital", { dossieDiscId: d.id }); }); await esperar(p, 900);
  ok("Painel: «Imprimir» no título", (await p.locator('.ddx-titulo-linha [data-action="imprimir"]').count()) === 1);
  im = await imprimir(p);
  const cartoes = await p.evaluate(() => [...document.querySelectorAll("#print-area .print-cartao span:not(.print-meta)")].map((x) => x.textContent.trim()));
  ok("Painel: os três cartões e a tabela por tópico", cartoes.join("|") === "Aproveitamento|Concluídos|Estudado" && im.linhas.length === 3 && im.th.join("|") === "|Tópico|Relevância|Aproveitamento|Tempo|Último estudo", JSON.stringify({ cartoes, n: im.linhas.length }));
  // Quebra por disciplina (CSS de impressão).
  await p.evaluate(() => window.app.navigate("edital")); await esperar(p, 600); await ir(p, "estrutura");
  await imprimir(p);
  await p.emulateMedia({ media: "print" });
  const br = await p.evaluate(() => { const tb = document.querySelector("#print-area tbody.print-ini"); const h2 = document.querySelector("#print-area .print-disc > h2"); return { tb: tb && getComputedStyle(tb).breakInside, h2: h2 && getComputedStyle(h2).breakAfter, n: tb ? tb.rows.length : 0 }; });
  await p.pdf({ path: path.join(OUT, "e7-estrutura.pdf"), format: "A4", printBackground: true });
  await p.emulateMedia({ media: "screen" });
  ok("N28: o título e as cinco primeiras linhas de cada disciplina não se separam", br.tb === "avoid" && br.h2 === "avoid" && br.n <= 5, JSON.stringify(br));
  const tr = await p.evaluate(() => { const r = []; const w = document.createTreeWalker(document.getElementById("print-area"), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const t = n.textContent.trim(); if (t.includes("—") && t !== "—") r.push(t.slice(0, 60)); if (/:\s*$/.test(t) && n.parentElement.tagName === "H2") r.push("«: » " + t); } return r; });
  ok("Sem travessão em texto nem «: » solto na impressão", tr.length === 0, JSON.stringify(tr));
  ok("Sem erro de página (impressão)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── 5. Edital grande: impressão longa e celular ────────────────────────────────────────────────
{
  const { ctx, p, erros } = await sessao({ grande: true });
  await ir(p, "estrutura");
  const im = await imprimir(p);
  ok("Edital grande: 10 disciplinas e 400 linhas no papel", im.h2.length === 10 && im.linhas.length === 400, `${im.h2.length} / ${im.linhas.length}`);
  await p.emulateMedia({ media: "print" });
  await p.pdf({ path: path.join(OUT, "e7-grande.pdf"), format: "A4", printBackground: true });
  await p.emulateMedia({ media: "screen" });
  ok("Sem erro de página (grande)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}
{
  const { ctx, p, erros } = await sessao({ w: 390, h: 844 });
  await ir(p, "estrutura");
  await p.locator('[data-action="toggle-add-disc"]:visible').first().tap(); await esperar(p, 600);
  await p.locator("#ed-texto").fill(TEXTO_NUMERADO); await p.locator('[data-action="separar"]').tap(); await esperar(p, 700);
  const m = await p.evaluate(() => { const c = document.querySelector(".mm-corpo"); const bs = [...document.querySelectorAll(".pv-modo .seg button")].map((b) => { const r = b.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), h: Math.round(r.height) }; }); return { lado: c.scrollWidth > c.clientWidth + 1, bs }; });
  ok("Celular: a escolha da revisão cabe, sem rolagem lateral, botões de 40 px ou mais", !m.lado && m.bs.length === 2 && m.bs.every((b) => b.l >= 0 && b.r <= 390 && b.h >= 40), JSON.stringify(m));
  await p.screenshot({ path: path.join(OUT, "e7-revisao-390.png") });
  await fechar(p);
  await p.locator(".ed-barra-73 .ed-mais > summary:visible").first().tap(); await esperar(p, 300);
  await p.locator('.doc-mais-pop [data-action="toggle-oficial"]:visible').first().tap(); await esperar(p, 600);
  await p.locator("#oficial-texto").fill(TEXTO_OFICIAL); await p.locator('[data-action="conferir-oficial"]').tap(); await esperar(p, 700);
  const o = await p.evaluate(() => { const c = document.querySelector(".mm-corpo"); return { lado: c.scrollWidth > c.clientWidth + 1, fora: [...document.querySelectorAll(".oficial-lac button")].filter((b) => b.getBoundingClientRect().right > 390).length }; });
  ok("Celular: as lacunas da comparação cabem", !o.lado && o.fora === 0, JSON.stringify(o));
  ok("Sem erro de página (celular)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

// Ponta a ponta (Frente 68, Etapa B: Caderno e Materiais). node e2e-caderno-68b.mjs <saida>
// Sem IA real (chave fictícia só para o seletor mostrar as formas; nenhuma geração é pedida) e sem rede externa
// (perfil isolado; só localhost). Dados sintéticos. Cliques, toques e teclado reais.
//  B1  busca: 32 px no mouse; acha o CADERNO pelo nome (com as páginas dele e dos subcadernos, sem repetir);
//      clicar no caderno limpa a busca e o abre na árvore; título e conteúdo continuam achados.
//  B2  «Índice da página» com dica.
//  B3  «Importar arquivo» pergunta a origem (clique e teclado): «Do computador» abre a janela de arquivos; o PDF
//      só oferece «Extrair» e «Anexar aos Materiais» (o PDF nunca é descartado); «Dos Materiais» põe o atalho.
//  B4  clique no atalho: menu «Ler e anotar» / «Gerar a partir deste material» (material já escolhido); Alt+Enter
//      abre o leitor direto.
//  B5  «Gerar» da página: 1 atalho → «Um material» com ele; 2 atalhos → várias fontes, os 2 marcados; sem atalho,
//      como antes; atalho de material excluído não entra.
//  G   guia: cores do Destaque, linhas e colunas da tabela, importação e busca por caderno.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const PDF = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "../fixtures-office/misto.pdf");
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

async function sessao(w, h, toque) {
  const ctx = await abrirPerfil("e68b-", { channel: CANAL, headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, ...(toque ? { hasTouch: true, isMobile: true } : {}) });
  const rede = [];
  await ctx.route("**/*", (r) => { const u = r.request().url(); if (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) return r.continue(); rede.push(u); return r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  const ids = await p.evaluate(async () => {
    const s = window.app.store;
    for (const r of [...s.get().resumos]) s.removerResumo(r.id);
    s.setConfig({ iaProvider: "gemini", iaKey: "ficticia-sem-uso" });
    const civil = s.addCaderno("Direito Civil", null), obrig = s.addCaderno("Obrigações", civil.id), penal = s.addCaderno("Direito Penal", null);
    const d1 = s.addDocumento({ titulo: "Código Civil — obrigações (sintético)", texto: "Art. 412. O valor da cominação não pode exceder o da obrigação principal.", paginas: [{ n: 1, texto: "Art. 412. O valor da cominação não pode exceder o da obrigação principal." }] });
    const d2 = s.addDocumento({ titulo: "CDC — práticas abusivas (sintético)", texto: "Art. 39. É vedado ao fornecedor condicionar o fornecimento.", paginas: [{ n: 1, texto: "Art. 39. É vedado ao fornecedor condicionar o fornecimento." }] });
    const chip = (d) => `<span class="rt-doc-link" data-doc-id="${d.id}">${d.titulo}</span>`;
    const pCivil = s.addResumo({ titulo: "Parte geral", cadernoId: civil.id, conteudoHTML: "<p>Pessoa natural e capacidade.</p>" });
    const pObrig = s.addResumo({ titulo: "Cláusula penal", cadernoId: obrig.id, conteudoHTML: "<p>Pacto acessório que prefixa as perdas e danos.</p>" });
    const pPenal = s.addResumo({ titulo: "Dolo eventual", cadernoId: penal.id, conteudoHTML: "<p>Teoria do consentimento; o Direito Civil não se aplica aqui.</p>" });
    const p1 = s.addResumo({ titulo: "Um atalho", cadernoId: penal.id, conteudoHTML: `<p>Leia: ${chip(d1)} antes.</p>` });
    const p2 = s.addResumo({ titulo: "Dois atalhos", cadernoId: penal.id, conteudoHTML: `<p>${chip(d1)} e ${chip(d2)} e de novo ${chip(d1)}.</p><p><span class="rt-doc-link" data-doc-id="doc_excluido">Material apagado</span></p>` });
    const p0 = s.addResumo({ titulo: "Sem atalho", cadernoId: penal.id, conteudoHTML: "<h2>Natureza</h2><p>Texto.</p><h2>Redução</h2><p>Art. 413.</p><h3>Exemplo</h3><p>Multa.</p>" });
    localStorage.setItem("mentor_caderno_abertos_v1", JSON.stringify([civil.id, obrig.id, penal.id])); localStorage.setItem("mentor_resumos_visao", "caderno");
    await s.gravarAgora();
    return { civil: civil.id, obrig: obrig.id, penal: penal.id, d1: d1.id, d2: d2.id, pCivil: pCivil.id, pObrig: pObrig.id, pPenal: pPenal.id, p1: p1.id, p2: p2.id, p0: p0.id };
  });
  await p.reload(); await p.waitForTimeout(2000);
  return { ctx, p, erros, rede, ids };
}
const ir = async (p, rota) => { await p.evaluate((r) => { window.app.navigate("hoje"); window.app.navigate(r); }, rota); await p.waitForTimeout(600); };
async function abrir(p, id) {
  await ir(p, "resumos"); await p.waitForSelector(".cad-app");
  await p.evaluate((rid) => document.querySelector(`.cad-no-pag[data-id="${rid}"]`).click(), id);
  await p.waitForSelector("[data-cad-editor]"); await p.waitForTimeout(400);
}
const opcoesModal = (p) => p.evaluate(() => [...document.querySelectorAll(".modal-overlay .escolha-item, .modal-overlay button")].map((b) => b.textContent.replace(/\s+/g, " ").trim()).filter(Boolean));
const fecharModais = async (p) => { for (let i = 0; i < 3 && (await p.locator(".modal-overlay").count()); i++) { await p.keyboard.press("Escape"); await p.waitForTimeout(250); } };
const arvore = (p) => p.evaluate(() => document.querySelector(".cad-arvore").textContent.replace(/\s+/g, " ").trim());

// ===================== 1366 (mouse) =====================
{
  const { ctx, p, erros, rede, ids } = await sessao(1366, 860, false);
  await ir(p, "resumos"); await p.waitForSelector(".cad-app");
  // ---- B1
  const hB = await p.evaluate(() => Math.round(document.querySelector(".cad-busca").getBoundingClientRect().height));
  ok("B1 busca com 32 px no mouse", hB === 32, String(hB));
  ok("B1 rótulo da busca fala de cadernos", /cadernos/.test(await p.getAttribute(".cad-busca", "placeholder")));
  await p.fill(".cad-busca", "direito civil"); await p.waitForTimeout(300);
  const r1 = await p.evaluate(() => ({ cads: [...document.querySelectorAll(".cad-res-cad")].map((b) => b.textContent.replace(/\s+/g, " ").trim()), pags: [...document.querySelectorAll(".cad-res:not(.cad-res-cad)")].map((b) => b.querySelector("b").textContent) }));
  ok("B1 acha o caderno pelo nome, com as páginas dele e do subcaderno", r1.cads.length === 1 && /Direito Civil/.test(r1.cads[0]) && /2 páginas/.test(r1.cads[0]) && r1.pags.includes("Parte geral") && r1.pags.includes("Cláusula penal"), JSON.stringify(r1));
  ok("B1 página achada pelo conteúdo continua aparecendo (Dolo eventual cita «Direito Civil»), sem repetir", r1.pags.includes("Dolo eventual") && r1.pags.length === new Set(r1.pags).size, JSON.stringify(r1.pags));
  await p.fill(".cad-busca", "obriga"); await p.waitForTimeout(300);
  const r2 = await p.evaluate(() => ({ cads: [...document.querySelectorAll(".cad-res-cad")].map((b) => b.textContent.replace(/\s+/g, " ").trim()), pags: [...document.querySelectorAll(".cad-res:not(.cad-res-cad)")].map((b) => b.querySelector("b").textContent) }));
  ok("B1 subcaderno achado pelo nome", r2.cads.length === 1 && /Obrigações/.test(r2.cads[0]) && r2.pags.includes("Cláusula penal") && r2.pags.filter((x) => x === "Cláusula penal").length === 1, JSON.stringify(r2));
  // fecha o Direito Civil na árvore e abre pela busca
  await p.evaluate((id) => { localStorage.setItem("mentor_caderno_abertos_v1", "[]"); }, ids.civil);
  await p.fill(".cad-busca", "Direito Civil"); await p.waitForTimeout(300);
  await p.locator(".cad-res-cad").first().click(); await p.waitForTimeout(300);
  const r3 = await p.evaluate(() => ({ busca: document.querySelector(".cad-busca").value, emResultados: !!document.querySelector(".cad-res"), arvore: document.querySelector(".cad-arvore").textContent.replace(/\s+/g, " ") }));
  ok("B1 clicar no caderno limpa a busca e mostra as páginas dele na árvore", r3.busca === "" && !r3.emResultados && /Parte geral/.test(r3.arvore), JSON.stringify(r3).slice(0, 200));
  // a busca some de verdade (não só do campo): ao abrir uma página, a tela é redesenhada e a busca antiga não volta
  await p.evaluate(() => [...document.querySelectorAll(".cad-arvore .cad-no-pag")].find((b) => /Parte geral/.test(b.textContent)).click()); await p.waitForTimeout(500);
  const r3b = await p.evaluate(() => ({ busca: document.querySelector(".cad-busca").value, emResultados: !!document.querySelector(".cad-arvore .cad-res") }));
  ok("B1 depois de abrir uma página a busca continua limpa", r3b.busca === "" && !r3b.emResultados, JSON.stringify(r3b));
  await p.fill(".cad-busca", "prefixa"); await p.waitForTimeout(300);
  ok("B1 busca no conteúdo das páginas continua", /Cláusula penal/.test(await arvore(p)));
  await p.fill(".cad-busca", "zzzqqq"); await p.waitForTimeout(300);
  ok("B1 sem resultado: aviso", /Nada encontrado/.test(await arvore(p)));
  await p.fill(".cad-busca", ""); await p.waitForTimeout(200);
  // ---- B2
  await abrir(p, ids.p0);
  const ind = await p.evaluate(() => { const s = document.querySelector("details.cad-indice > summary"); return s ? { t: s.textContent.replace(/\s+/g, " ").trim(), tip: s.getAttribute("data-tip") } : null; });
  ok("B2 «Índice da página» com dica", ind && /^Índice da página \d+$/.test(ind.t) && /títulos e quadros/.test(ind.tip || ""), JSON.stringify(ind));
  // ---- B3: clique em «Importar arquivo»
  await p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); ed.focus(); const r = document.createRange(); r.selectNodeContents(ed.lastElementChild); r.collapse(false); const g = getSelection(); g.removeAllRanges(); g.addRange(r); });
  let escolheuArquivo = false; p.once("filechooser", () => { escolheuArquivo = true; });
  await p.locator(".cad-pagina [data-rt-arquivo-btn]").click(); await p.waitForTimeout(400);
  const o1 = await opcoesModal(p);
  ok("B3 «Importar arquivo» pergunta: Dos Materiais / Do computador (sem abrir a janela antes)", o1.some((x) => /^Dos Materiais/.test(x)) && o1.some((x) => /^Do computador/.test(x)) && !escolheuArquivo, JSON.stringify(o1));
  const [fc] = await Promise.all([p.waitForEvent("filechooser", { timeout: 5000 }).catch(() => null), p.locator(".modal-overlay .escolha-item", { hasText: "Do computador" }).click()]);
  ok("B3 «Do computador» abre a janela de arquivos", !!fc);
  const nDocs0 = await p.evaluate(() => window.app.store.get().documentos.length);
  if (fc) { await fc.setFiles(PDF); await p.waitForTimeout(700); }
  const o2 = await opcoesModal(p);
  ok("B3 PDF: só «Extrair» e «Anexar aos Materiais» (sem «Vincular»)", o2.some((x) => /^Extrair o texto/.test(x)) && o2.some((x) => /^Anexar aos Materiais/.test(x)) && !o2.some((x) => /Vincular/i.test(x)), JSON.stringify(o2));
  await p.locator(".modal-overlay .escolha-item", { hasText: "Anexar aos Materiais" }).click();
  await p.waitForFunction((n) => window.app.store.get().documentos.length > n, nDocs0, { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(800); await fecharModais(p);
  const anex = await p.evaluate((n0) => { const ds = window.app.store.get().documentos; const novo = ds.find((d) => /misto/i.test(d.titulo || "")); return { n0, n: ds.length, novo: !!novo, chip: !!(novo && document.querySelector(`[data-cad-editor] .rt-doc-link[data-doc-id="${novo.id}"]`)) }; }, nDocs0);
  ok("B3 «Anexar aos Materiais»: o PDF vira material e a página ganha o atalho", anex.n === anex.n0 + 1 && anex.novo && anex.chip, JSON.stringify(anex));
  // B3 pelo teclado + «Dos Materiais»
  await p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); ed.focus(); const r = document.createRange(); r.selectNodeContents(ed.firstElementChild); r.collapse(false); const g = getSelection(); g.removeAllRanges(); g.addRange(r); });
  await p.locator(".cad-pagina [data-rt-arquivo-btn]").focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(400);
  ok("B3 pelo teclado (Enter) a pergunta também aparece", (await opcoesModal(p)).some((x) => /^Dos Materiais/.test(x)));
  await p.locator(".modal-overlay .escolha-item", { hasText: "Dos Materiais" }).click(); await p.waitForTimeout(400);
  const nDocs1 = await p.evaluate(() => window.app.store.get().documentos.length);
  await p.locator(".modal-overlay .escolha-item", { hasText: "CDC" }).first().click(); await p.waitForTimeout(500);
  const dm = await p.evaluate((d2) => ({ chip: !!document.querySelector(`[data-cad-editor] .rt-doc-link[data-doc-id="${d2}"]`), n: window.app.store.get().documentos.length, primeiro: document.querySelector("[data-cad-editor]").firstElementChild.innerHTML.includes(d2) }), ids.d2);
  ok("B3 «Dos Materiais»: atalho no ponto do cursor, sem criar material", dm.chip && dm.primeiro && dm.n === nDocs1, JSON.stringify(dm));
  await fecharModais(p);
  // ---- B4
  await abrir(p, ids.p1);
  await p.locator("[data-cad-editor] .rt-doc-link").first().click(); await p.waitForTimeout(400);
  const o4 = await opcoesModal(p);
  ok("B4 clique no atalho: «Ler e anotar» e «Gerar a partir deste material»", o4.some((x) => /^Ler e anotar/.test(x)) && o4.some((x) => /^Gerar a partir deste material/.test(x)), JSON.stringify(o4));
  await p.locator(".modal-overlay .escolha-item", { hasText: "Ler e anotar" }).click(); await p.waitForTimeout(900);
  ok("B4 «Ler e anotar» abre o leitor do material", await p.evaluate((t) => { const l = document.querySelector(".leitor"); return !!l && (l.getAttribute("aria-label") || "").includes(t); }, "Código Civil"));
  await p.keyboard.press("Escape"); await p.waitForTimeout(400); await p.evaluate(() => document.querySelectorAll(".leitor-overlay, .modal-overlay").forEach((o) => o.remove()));
  await abrir(p, ids.p1);
  await p.locator("[data-cad-editor] .rt-doc-link").first().click(); await p.waitForTimeout(400);
  await p.locator(".modal-overlay .escolha-item", { hasText: "Gerar a partir deste material" }).click(); await p.waitForTimeout(900);
  const g4 = await p.evaluate(() => { const m = document.querySelector(".mm-corpo"); return m ? { modo: (m.querySelector('[data-se="modo"].on') || {}).textContent, doc: (m.querySelector("#escopo-mat") || {}).value } : null; });
  ok("B4 «Gerar a partir deste material»: seletor com o material já escolhido", g4 && /Um material/i.test(g4.modo || "") && g4.doc === ids.d1, JSON.stringify(g4));
  await fecharModais(p); await p.evaluate(() => document.querySelectorAll(".modal-overlay").forEach((o) => o.remove()));
  // Alt+Enter abre direto
  await abrir(p, ids.p1);
  await p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); ed.focus(); const c = ed.querySelector(".rt-doc-link"); const r = document.createRange(); r.setStartAfter(c); r.collapse(true); const g = getSelection(); g.removeAllRanges(); g.addRange(r); });
  await p.keyboard.press("Alt+Enter"); await p.waitForTimeout(900);
  ok("B4 Alt+Enter abre o leitor direto, sem menu", await p.evaluate(() => !!document.querySelector(".leitor") && !document.querySelector(".modal-overlay .escolha-item")));
  await p.keyboard.press("Escape"); await p.waitForTimeout(300); await p.evaluate(() => document.querySelectorAll(".leitor-overlay, .modal-overlay").forEach((o) => o.remove()));
  // ---- B5
  const gerarNa = async (id) => {
    await abrir(p, id);
    await p.locator('.cad-app [data-action="cad-gerar"]:visible').first().click(); await p.waitForTimeout(900);
    const r = await p.evaluate(() => { const m = document.querySelector(".mm-corpo"); if (!m) return null; return { modo: ((m.querySelector('[data-se="modo"].on') || {}).textContent || "").trim(), marcadas: [...m.querySelectorAll('[data-se="fonte"]:checked')].map((c) => c.value), doc: (m.querySelector("#escopo-mat") || {}).value || "" }; });
    await fecharModais(p); await p.evaluate(() => document.querySelectorAll(".modal-overlay").forEach((o) => o.remove()));
    return r;
  };
  // (o seletor lembra a última escolha do usuário; por isso a página sem atalho vem primeiro: antes de qualquer
  // pré-seleção, o seletor abre como na main)
  // Página sem atalho: o seletor abre exatamente como sem página aberta (o seletor lembra a última escolha do
  // usuário; isso é de antes e não muda).
  const g0 = await gerarNa(ids.pPenal);
  await ir(p, "resumos");
  await p.evaluate(() => { const b = document.querySelector('[data-action="cad-fechar"]'); if (b) b.click(); }); await p.waitForTimeout(400);
  await p.locator('.cad-app .cad-lado [data-action="cad-gerar"]').first().click(); await p.waitForTimeout(900);
  const gSem = await p.evaluate(() => { const m = document.querySelector(".mm-corpo"); return m ? { modo: ((m.querySelector('[data-se="modo"].on') || {}).textContent || "").trim(), marcadas: [...m.querySelectorAll('[data-se="fonte"]:checked')].map((c) => c.value), doc: (m.querySelector("#escopo-mat") || {}).value || "" } : null; });
  await fecharModais(p); await p.evaluate(() => document.querySelectorAll(".modal-overlay").forEach((o) => o.remove()));
  ok("B5 página sem atalho: o seletor abre igual a sem página aberta", g0 && gSem && JSON.stringify(g0) === JSON.stringify(gSem), JSON.stringify({ g0, gSem }));
  const g1 = await gerarNa(ids.p1);
  ok("B5 página com 1 atalho: «Um material» com ele", g1 && /Um material/i.test(g1.modo) && g1.doc === ids.d1, JSON.stringify(g1));
  const g2 = await gerarNa(ids.p2);
  ok("B5 página com 2 atalhos: várias fontes com os 2 marcados (o excluído não entra)", g2 && g2.marcadas.length === 2 && g2.marcadas.includes("doc:" + ids.d1) && g2.marcadas.includes("doc:" + ids.d2), JSON.stringify(g2 && { modo: g2.modo, marcadas: g2.marcadas }));
  // ---- G: guia
  const guia = await p.evaluate(async () => { const g = await import("/src/guia.js"); const s = (g.GUIA || []).find((x) => x.id === "resumos"); return s ? s.html : ""; });
  ok("G guia: cores do Destaque, linhas e colunas da tabela, importação e busca por caderno", /7 cores/.test(guia) && /inserir ou excluir linha e coluna/.test(guia) && /Dos Materiais/.test(guia) && /nome dos cadernos/.test(guia) && /Índice da página/.test(guia), guia.length + " c");
  ok("1366: sem erro de página e sem rede externa", !erros.length && !rede.length, JSON.stringify(erros).slice(0, 200));
  await ctx.close();
}
// ===================== 390 (toque) =====================
{
  const { ctx, p, erros, rede, ids } = await sessao(390, 844, true);
  for (const tema of ["claro", "escuro"]) {
    await p.evaluate((t) => window.app.store.setConfig({ tema: t }), tema); await p.waitForTimeout(250);
    await abrir(p, ids.p1);
    await p.locator(".cad-pagina [data-rt-arquivo-btn]").tap(); await p.waitForTimeout(400);
    const o = await opcoesModal(p);
    const caixa = await p.evaluate(() => { const m = document.querySelector(".modal-overlay .modal, .modal-overlay [role=dialog]"); const r = m && m.getBoundingClientRect(); return r ? { cabe: r.left >= 0 && r.right <= innerWidth, transborda: document.documentElement.scrollWidth > innerWidth } : null; });
    ok(`B3 390 ${tema}: toque em «Importar arquivo» pergunta a origem, a janela cabe na tela`, o.some((x) => /^Dos Materiais/.test(x)) && caixa && caixa.cabe && !caixa.transborda, JSON.stringify(caixa));
    await fecharModais(p);
    await p.locator("[data-cad-editor] .rt-doc-link").first().tap(); await p.waitForTimeout(400);
    const o4 = await opcoesModal(p);
    ok(`B4 390 ${tema}: toque no atalho abre o menu`, o4.some((x) => /^Ler e anotar/.test(x)) && o4.some((x) => /^Gerar a partir/.test(x)), JSON.stringify(o4));
    await fecharModais(p);
    await ir(p, "resumos");
    const hB = await p.evaluate(() => { const b = document.querySelector(".cad-busca"); return b ? Math.round(b.getBoundingClientRect().height) : null; });
    ok(`B1 390 ${tema}: busca mantém a altura de toque (≥ 40 px) quando visível`, hB === null || hB === 0 || hB >= 40, String(hB));
  }
  ok("390: sem erro de página e sem rede externa", !erros.length && !rede.length, JSON.stringify(erros).slice(0, 200));
  await ctx.close();
}
const falhas = res.filter((l) => l.startsWith("FALHA")).length;
fs.writeFileSync(path.join(OUT, "e2e-caderno-68b.txt"), res.join("\n") + "\n");
console.log(`\n${res.length - falhas} OK, ${falhas} FALHA`);
process.exitCode = falhas ? 1 : 0;

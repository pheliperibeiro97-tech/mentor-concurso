// E2E Etapa 2 — navegação e apresentação do Caderno.
// Critérios do pacote da Etapa 2 (nos dois temas): barra lateral recolhível (foco, teclado,
// largura do texto, estado após recarregar, só com página aberta); «⋯» por página na árvore e as
// ações sobre OUTRA página com texto recém-digitado na página aberta (gravado ANTES da ação);
// excluir/gerar a própria página pela árvore; alvos de 44 × 44 px no celular e no tablet com toque
// (D13/D21) e lateral de 320 px no tablet; D12 (fonte excluída, com uma e com duas fontes); barra
// inferior; topo do celular numa linha; «Vincular» discreto com foco visível.
// IA SIMULADA: as funções de geração do store são trocadas no teste (nenhuma chamada real).
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";

const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";

let certos = 0, falhas = 0;
const ok = (nome, cond, det = "") => {
  if (cond) { certos++; console.log(`OK    ${nome}${det ? " · " + det : ""}`); }
  else { falhas++; console.log(`FALHA ${nome}${det ? " · " + det : ""}`); }
};
const errosPag = [];

async function sessao(prefixo, opcoes) {
  const ctx = await abrirPerfil(prefixo, { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", ...opcoes });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0];
  p.on("pageerror", (e) => errosPag.push(String(e)));
  await p.goto(APP + "/");
  await p.waitForTimeout(2500);
  await popular(p);
  return { ctx, p };
}

// Semeadura: caderno «Direito Civil» (com subcaderno) + «Processo Civil», páginas com títulos longos.
const semear = (p) => p.evaluate(() => {
  const st = window.app.store;
  for (const r of [...st.get().resumos]) st.removerResumo(r.id);
  for (const c of [...(st.get().cadernos || [])]) if (!c.entrada) st.removerCaderno(c.id);
  localStorage.removeItem("mentor_caderno_lado_v1");
  const civ = st.addCaderno("Direito Civil", null), sub = st.addCaderno("Contratos", civ.id), pc = st.addCaderno("Processo Civil", null);
  const ids = {};
  ids.aberta = st.addResumo({ titulo: "Página aberta", cadernoId: civ.id, conteudoHTML: "<p>Texto inicial.</p>" }).id;
  for (const t of ["Para mover", "Para excluir", "Para imprimir", "Para gerar", "Responsabilidade objetiva"]) ids[t] = st.addResumo({ titulo: t, cadernoId: civ.id, conteudoHTML: `<p>Conteúdo de ${t}.</p>` }).id;
  for (const t of ["Compra e venda", "Doação"]) st.addResumo({ titulo: t, cadernoId: sub.id, conteudoHTML: `<p>${t}.</p>` });
  for (const t of ["Cumprimento de sentença", "Embargos de declaração"]) st.addResumo({ titulo: t, cadernoId: pc.id, conteudoHTML: `<p>${t}.</p>` });
  ids.civ = civ.id; ids.pc = pc.id;
  window.app.navigate("hoje"); window.app.navigate("resumos");
  return ids;
});
const expandir = async (p) => { for (let i = 0; i < 6; i++) { const f = p.locator('.cad-seta[aria-expanded="false"]'); if (!(await f.count())) break; await f.first().click(); await p.waitForTimeout(100); } };
const abrir = async (p, tit) => { await expandir(p); await p.locator(".cad-no-pag", { hasText: tit }).first().click(); await p.waitForSelector("[data-cad-editor]"); await p.waitForTimeout(250); };
const tema = (p, t) => p.evaluate((x) => { window.app.store.setConfig({ tema: x }); window.app.refresh(); }, t);
const conteudo = (p, id) => p.evaluate((id) => (window.app.store.get().resumos.find((r) => r.id === id) || {}).conteudoHTML || null, id);
// digita no fim do editor e, SEM esperar a gravação automática (600 ms), segue
async function digitarNaAberta(p, txt) {
  await p.locator("[data-cad-editor]").click();
  await p.keyboard.press("Control+End");
  await p.keyboard.type(txt);
}
const menuArvore = async (p, tit) => { const l = p.locator(".cad-no-linha", { hasText: tit }).first(); await l.hover(); await l.locator('[data-action="cad-pag-arvore"]').click(); await p.waitForSelector(".modal-overlay .escolha-item"); };
const escolherItem = (p, txt) => p.locator(".modal-overlay .escolha-item", { hasText: txt }).first().click();

// ======================= Desktop 1366 =======================
{
  const { ctx, p } = await sessao("e2e-2-1366-", { viewport: { width: 1366, height: 860 } });
  for (const t of ["claro", "escuro"]) {
    await tema(p, t);
    let ids = await semear(p);
    await p.waitForSelector(".cad-app");

    // 1. sem página aberta: árvore visível, sem botão de recolher
    const semPag = await p.evaluate(() => ({ lado: getComputedStyle(document.querySelector(".cad-lado")).display !== "none", botoes: document.querySelectorAll('[data-action="cad-lado"]').length }));
    ok(`[${t}] Recolher: sem página aberta a árvore aparece e não há botão de recolher`, semPag.lado && semPag.botoes === 0, JSON.stringify(semPag));

    // 1. recolher por teclado: foco vai ao botão do topo; texto ≤ 820 px centralizado
    await abrir(p, "Página aberta");
    await p.locator(".cad-lado-ocultar").focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(250);
    const rec = await p.evaluate(() => { const a = document.activeElement, pg = document.querySelector(".cad-pagina").getBoundingClientRect(), ed = document.querySelector("[data-cad-editor]").getBoundingClientRect(); return { foco: a.getAttribute("aria-label"), focoVisivel: !!a.offsetParent, lado: getComputedStyle(document.querySelector(".cad-lado")).display, ladoLargura: Math.round(document.querySelector(".cad-lado").getBoundingClientRect().width), editor: Math.round(ed.width), esq: Math.round(ed.left - pg.left), dir: Math.round(pg.right - ed.right), exp: document.querySelector(".cad-lado-mostrar").getAttribute("aria-expanded") }; });
    ok(`[${t}] Recolher (Enter): lateral oculta e fora do Tab; foco no «Mostrar cadernos» do topo`, rec.lado === "none" && rec.ladoLargura === 0 && rec.foco === "Mostrar cadernos" && rec.focoVisivel && rec.exp === "false", JSON.stringify(rec));
    ok(`[${t}] Recolher: coluna do texto ≤ 820 px e centralizada`, rec.editor <= 820 && Math.abs(rec.esq - rec.dir) <= 2, `${rec.editor} px · margens ${rec.esq}/${rec.dir}`);
    const tabNaoEntraNaLateral = await p.evaluate(() => { const foc = [...document.querySelectorAll(".cad-lado button, .cad-lado input")].filter((e) => e.offsetParent !== null); return foc.length; });
    ok(`[${t}] Recolher: nenhum controle da lateral alcançável`, tabNaoEntraNaLateral === 0, `${tabNaoEntraNaLateral}`);
    // estado após recarregar
    await p.evaluate(() => { window.app.navigate("hoje"); window.app.navigate("resumos"); }); await p.waitForTimeout(300);
    const aposRec = await p.evaluate(() => document.querySelector(".cad-app").classList.contains("lado-recolhido"));
    ok(`[${t}] Recolher: o estado volta depois de recarregar a tela`, aposRec);
    // reabrir pelo teclado (Espaço): foco volta ao botão da lateral
    await p.locator(".cad-lado-mostrar").focus(); await p.keyboard.press(" "); await p.waitForTimeout(250);
    const reab = await p.evaluate(() => ({ foco: document.activeElement.getAttribute("aria-label"), visivel: !!document.activeElement.offsetParent, lado: getComputedStyle(document.querySelector(".cad-lado")).display !== "none", chave: localStorage.getItem("mentor_caderno_lado_v1") }));
    ok(`[${t}] Reabrir (Espaço): lateral volta e o foco vai ao «Ocultar cadernos»`, reab.lado && reab.foco === "Ocultar cadernos" && reab.visivel && reab.chave === "0", JSON.stringify(reab));
    // fechar a página com a lateral recolhida: a árvore volta
    await p.locator(".cad-lado-ocultar").click(); await p.waitForTimeout(150);
    await p.evaluate(() => document.querySelector('[data-action="cad-fechar"]').click()); await p.waitForTimeout(250);
    ok(`[${t}] Recolher só vale com página aberta: ao fechar a página a árvore aparece`, await p.evaluate(() => getComputedStyle(document.querySelector(".cad-lado")).display !== "none"));
    await p.evaluate(() => localStorage.setItem("mentor_caderno_lado_v1", "0"));

    // 2. «⋯» por página: todas têm; opacidade 0 sem hover, 1 no hover e no foco por teclado
    await abrir(p, "Página aberta");
    const vis = await p.evaluate(() => { const ls = [...document.querySelectorAll(".cad-no-pag")]; const com = ls.filter((b) => b.closest(".cad-no-linha")?.querySelector('[data-action="cad-pag-arvore"]')).length; const m = document.querySelector('.cad-no-linha [data-action="cad-pag-arvore"]'); return { total: ls.length, com, opac: getComputedStyle(m).opacity }; });
    await p.mouse.move(1, 1); await p.waitForTimeout(200);
    const op0 = await p.evaluate(() => getComputedStyle([...document.querySelectorAll(".cad-no-linha")].find((l) => /Para mover/.test(l.textContent)).querySelector(".cad-mini")).opacity);
    await p.locator(".cad-no-linha", { hasText: "Para mover" }).hover(); await p.waitForTimeout(250);
    const op1 = await p.evaluate(() => getComputedStyle([...document.querySelectorAll(".cad-no-linha")].find((l) => /Para mover/.test(l.textContent)).querySelector(".cad-mini")).opacity);
    await p.mouse.move(1, 1);
    await p.locator(".cad-no-pag", { hasText: "Para mover" }).focus(); await p.keyboard.press("Tab"); await p.waitForTimeout(250);
    const opF = await p.evaluate(() => ({ acao: document.activeElement.getAttribute("data-action"), op: getComputedStyle(document.activeElement).opacity, fv: document.activeElement.matches(":focus-visible") }));
    ok(`[${t}] «⋯» da árvore: ${vis.com} de ${vis.total} páginas; 0 sem hover, 1 no hover e no foco por teclado`, vis.com === vis.total && vis.total >= 10 && op0 === "0" && op1 === "1" && opF.acao === "cad-pag-arvore" && opF.op === "1" && opF.fv, JSON.stringify({ op0, op1, opF }));
    const corte = await p.evaluate(() => [...document.querySelectorAll(".cad-no-pag .cad-no-txt")].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent));
    ok(`[${t}] Desktop com mouse: o «⋯» não corta títulos (fica sobre o fim da linha)`, corte.length === 0, JSON.stringify(corte));

    // impressão interceptada
    await p.evaluate(() => { window.__impressoes = []; window.print = () => window.__impressoes.push(document.getElementById("print-area")?.innerHTML || ""); });

    // 3.0 clique no «⋯» que NÃO tira o foco do editor (como botões no WebKit): sem o focusout, só a
    // gravação imediata da ação garante o texto no store no instante em que o menu abre.
    await digitarNaAberta(p, " SEMFOCO-1");
    const semFoco = await p.evaluate(() => {
      const st = window.app.store, ab = st.get().resumos.find((r) => r.titulo === "Página aberta");
      const antes = ab.conteudoHTML.includes("SEMFOCO-1");
      const m = [...document.querySelectorAll(".cad-no-linha")].find((l) => /Para imprimir/.test(l.textContent)).querySelector('[data-action="cad-pag-arvore"]');
      const foco = document.activeElement.hasAttribute("data-cad-editor"); // antes do clique: ainda no editor
      m.click(); // clique sem mover o foco (o diálogo é quem tira o foco depois)
      return { antes, foco, depois: st.get().resumos.find((r) => r.titulo === "Página aberta").conteudoHTML.includes("SEMFOCO-1") };
    });
    await p.waitForSelector(".modal-overlay .escolha-item"); await p.keyboard.press("Escape"); await p.waitForTimeout(200);
    ok(`[${t}] Clique no «⋯» sem tirar o foco do editor: o texto recém-digitado é gravado na hora da ação`, !semFoco.antes && semFoco.foco && semFoco.depois, JSON.stringify(semFoco));

    // 3.0b indicador: depois de abrir e CANCELAR o menu, volta a «Salvo às…» (não fica em «Salvando…»)
    const indicador = () => p.evaluate(() => (document.querySelector("[data-cad-salvo]")?.textContent || "").trim());
    const casosIndicador = [
      ["menu da árvore, clique sem mudar o foco", async () => p.evaluate(() => [...document.querySelectorAll(".cad-no-linha")].find((l) => /Para imprimir/.test(l.textContent)).querySelector('[data-action="cad-pag-arvore"]').click())],
      ["menu da árvore, clique real", async () => { const l = p.locator(".cad-no-linha", { hasText: "Para imprimir" }).first(); await l.hover(); await l.locator('[data-action="cad-pag-arvore"]').click(); }],
      ["menu do topo, clique sem mudar o foco", async () => p.evaluate(() => document.querySelector('.cad-pag-topo [data-action="cad-pag-menu"]').click())],
      ["menu do topo, clique real", async () => p.locator('.cad-pag-topo [data-action="cad-pag-menu"]').click()],
    ];
    for (const [rot, abrirMenu] of casosIndicador) {
      await digitarNaAberta(p, " IND");
      const durante = await indicador();
      await abrirMenu();
      await p.waitForSelector(".modal-overlay .escolha-item"); await p.keyboard.press("Escape"); await p.waitForTimeout(900);
      const depois = await indicador();
      ok(`[${t}] Indicador após abrir e cancelar (${rot}): «Salvando…» → «Salvo às…»`, /Salvando/.test(durante) && /^Salvo/.test(depois), JSON.stringify({ durante, depois }));
    }

    // 3.0c «⋯» do TOPO sem mudar o foco: o texto recém-digitado está no store quando o menu abre
    await digitarNaAberta(p, " TOPO-SEMFOCO");
    const topoSemFoco = await p.evaluate(() => {
      const st = window.app.store, ab = () => st.get().resumos.find((r) => r.titulo === "Página aberta").conteudoHTML;
      const antes = ab().includes("TOPO-SEMFOCO"), foco = document.activeElement.hasAttribute("data-cad-editor");
      document.querySelector('.cad-pag-topo [data-action="cad-pag-menu"]').click();
      return { antes, foco, depois: ab().includes("TOPO-SEMFOCO") };
    });
    await p.waitForSelector(".modal-overlay .escolha-item"); await p.keyboard.press("Escape"); await p.waitForTimeout(200);
    ok(`[${t}] «⋯» do topo sem tirar o foco do editor: texto recém-digitado gravado ao abrir o menu`, !topoSemFoco.antes && topoSemFoco.foco && topoSemFoco.depois, JSON.stringify(topoSemFoco));

    // 3a. mover OUTRA página com texto recém-digitado na aberta
    await digitarNaAberta(p, " MOVER-1");
    await menuArvore(p, "Para mover");
    const gravadoAntesMover = (await conteudo(p, ids.aberta)).includes("MOVER-1");
    await escolherItem(p, "Mover para outro caderno"); await p.waitForTimeout(200);
    await escolherItem(p, "Processo Civil"); await p.waitForTimeout(400);
    const mov = await p.evaluate((ids) => ({ cad: window.app.store.get().resumos.find((r) => r.id === ids["Para mover"]).cadernoId, aberta: document.querySelector("[data-cad-titulo]")?.value, editor: document.querySelector("[data-cad-editor]")?.textContent }), ids);
    ok(`[${t}] Mover outra página: texto digitado gravado ANTES; página movida; a aberta continua aberta`, gravadoAntesMover && mov.cad === ids.pc && mov.aberta === "Página aberta" && /MOVER-1/.test(mov.editor), JSON.stringify({ gravadoAntesMover, ...mov }));

    // 3b. excluir OUTRA página
    await digitarNaAberta(p, " EXCLUIR-1");
    await menuArvore(p, "Para excluir");
    await escolherItem(p, "Excluir página"); await p.waitForSelector('.modal-overlay [data-c="ok"]');
    const gravadoAntesExcluir = (await conteudo(p, ids.aberta)).includes("EXCLUIR-1");
    await p.locator('.modal-overlay [data-c="ok"]').click(); await p.waitForTimeout(400);
    const exc = await p.evaluate((ids) => ({ existe: window.app.store.get().resumos.some((r) => r.id === ids["Para excluir"]), aberta: document.querySelector("[data-cad-titulo]")?.value }), ids);
    ok(`[${t}] Excluir outra página: texto gravado ANTES; página excluída; a aberta continua aberta`, gravadoAntesExcluir && !exc.existe && exc.aberta === "Página aberta", JSON.stringify({ gravadoAntesExcluir, ...exc }));

    // 3c. imprimir OUTRA página
    await digitarNaAberta(p, " IMPRIMIR-1");
    await menuArvore(p, "Para imprimir");
    const gravadoAntesImprimir = (await conteudo(p, ids.aberta)).includes("IMPRIMIR-1");
    await escolherItem(p, "Imprimir ou salvar em PDF"); await p.waitForTimeout(300);
    const imp = await p.evaluate(() => window.__impressoes.slice(-1)[0] || "");
    ok(`[${t}] Imprimir outra página: texto gravado ANTES; imprime o conteúdo da página escolhida`, gravadoAntesImprimir && /Conteúdo de Para imprimir/.test(imp) && !/IMPRIMIR-1/.test(imp), JSON.stringify({ gravadoAntesImprimir, imp: imp.slice(0, 120) }));

    // 3d/3e. gerar flashcards e questões de OUTRA página (IA simulada)
    await p.evaluate(() => {
      const st = window.app.store; window.__ger = [];
      st.iaDisponivel = () => true;
      const reg = (tipo) => async (id, n) => { const aberta = st.get().resumos.find((r) => r.titulo === "Página aberta"); window.__ger.push({ tipo, id, n, abertaNaHora: aberta && aberta.conteudoHTML, alvoNaHora: (st.get().resumos.find((r) => r.id === id) || {}).conteudoHTML }); return []; };
      st.gerarFlashcardsDeResumo = reg("flash"); st.gerarQuestoesDeResumo = reg("quest"); st.gerarQuestoesCEDeResumo = reg("ce");
    });
    for (const [op, rot, marca] of [["flash", "Gerar flashcards", "GERAR-F"], ["quest", "Gerar questões", "GERAR-Q"]]) {
      await digitarNaAberta(p, ` ${marca}`);
      await menuArvore(p, "Para gerar");
      await escolherItem(p, rot); await p.waitForSelector(".modal-overlay .num-input");
      await p.locator(".modal-overlay .num-input").fill("3"); await p.locator('.modal-overlay [data-c="ok"]').click(); await p.waitForTimeout(500);
      const g = await p.evaluate(() => window.__ger.slice(-1)[0]);
      ok(`[${t}] Gerar ${op === "flash" ? "flashcards" : "questões"} de outra página (IA simulada): id e quantidade certos; texto da aberta gravado antes`, g && g.tipo === op && g.id === ids["Para gerar"] && g.n === 3 && g.abertaNaHora.includes(marca) && (await p.evaluate(() => document.querySelector("[data-cad-titulo]")?.value)) === "Página aberta", JSON.stringify({ tipo: g && g.tipo, n: g && g.n, gravado: g && g.abertaNaHora.includes(marca) }));
    }

    // 4a. gerar da PRÓPRIA página aberta pela árvore: usa o texto mais recente
    await digitarNaAberta(p, " PROPRIA-G");
    await menuArvore(p, "Página aberta");
    await escolherItem(p, "Gerar flashcards"); await p.waitForSelector(".modal-overlay .num-input");
    await p.locator('.modal-overlay [data-c="ok"]').click(); await p.waitForTimeout(500);
    const gp = await p.evaluate(() => window.__ger.slice(-1)[0]);
    ok(`[${t}] Gerar da própria página pela árvore: usa o texto digitado por último`, gp && gp.id === ids.aberta && gp.alvoNaHora.includes("PROPRIA-G"), JSON.stringify({ id: gp && gp.id === ids.aberta }));

    // 4b. excluir a PRÓPRIA página aberta pela árvore com gravação pendente: fecha e não volta
    await digitarNaAberta(p, " PROPRIA-X");
    await menuArvore(p, "Página aberta");
    await escolherItem(p, "Excluir página"); await p.waitForSelector('.modal-overlay [data-c="ok"]');
    await p.locator('.modal-overlay [data-c="ok"]').click(); await p.waitForTimeout(1200);
    const ex2 = await p.evaluate((ids) => ({ existe: window.app.store.get().resumos.some((r) => r.id === ids.aberta), editor: !!document.querySelector("[data-cad-editor]") }), ids);
    ok(`[${t}] Excluir a página aberta pela árvore: fecha e não é recriada depois de 1 s`, !ex2.existe && !ex2.editor, JSON.stringify(ex2));

    // menu do topo continua com os 4 itens
    await abrir(p, "Para gerar");
    await p.locator('.cad-pag-topo [data-action="cad-pag-menu"]').click(); await p.waitForSelector(".modal-overlay .escolha-item");
    const itensTopo = await p.evaluate(() => [...document.querySelectorAll(".modal-overlay .escolha-item")].map((b) => b.textContent.trim()));
    await p.keyboard.press("Escape"); await p.waitForTimeout(150);
    ok(`[${t}] Menu «⋯» do topo mantém os 4 itens`, itensTopo.length === 4 && /Mover/.test(itensTopo[0]) && /Excluir/.test(itensTopo[3]), JSON.stringify(itensTopo));

    // 8. desktop: «Imprimir» com ícone de impressora; 8b. «Vincular» discreto sem tópico, foco visível
    const topoD = await p.evaluate(() => { const b = document.querySelector('.cad-pag-topo [data-action="cad-pdf"]'); const c = document.querySelector(".cad-chip-vinc"); return { texto: b.textContent.trim(), ico: !!b.querySelector(".lucide-printer"), nome: b.getAttribute("aria-label"), chipVazio: c.classList.contains("vazio"), borda: getComputedStyle(c).borderTopColor }; });
    ok(`[${t}] Desktop: botão «Imprimir» com ícone de impressora e nome «Imprimir ou salvar em PDF»`, topoD.texto === "Imprimir" && topoD.ico && topoD.nome === "Imprimir ou salvar em PDF", JSON.stringify(topoD));
    await p.keyboard.press("Shift"); await p.evaluate(() => document.querySelector(".cad-chip-vinc").focus({ focusVisible: true })); await p.waitForTimeout(150);
    const fv = await p.evaluate(() => { const c = document.querySelector(".cad-chip-vinc"), s = getComputedStyle(c); return { fv: c.matches(":focus-visible"), w: parseFloat(s.outlineWidth), st: s.outlineStyle }; });
    ok(`[${t}] «Vincular a um tópico» sem tópico: sem borda e com anel de foco visível`, topoD.chipVazio && /rgba\(0, 0, 0, 0\)|transparent/.test(topoD.borda) && fv.fv && fv.w >= 2 && fv.st !== "none", JSON.stringify({ borda: topoD.borda, ...fv }));

    // 6. D12: (a) uma fonte excluída; (b) duas fontes, uma excluída e uma existente
    const idsD = await p.evaluate(() => {
      const st = window.app.store;
      const viva = st.addResumo({ titulo: "Fonte viva", cadernoId: null, conteudoHTML: "<p>viva</p>" });
      const morta = st.addResumo({ titulo: "Fonte morta", cadernoId: null, conteudoHTML: "<p>morta</p>" });
      const um = st.addResumo({ titulo: "Resumo uma fonte", cadernoId: null, conteudoHTML: "<p>1</p>", origem: { tipo: "organizado", fontes: [{ id: `res:${morta.id}`, titulo: "Fonte morta" }] } });
      const dois = st.addResumo({ titulo: "Resumo duas fontes", cadernoId: null, conteudoHTML: "<p>2</p>", origem: { tipo: "organizado", fontes: [{ id: `res:${morta.id}`, titulo: "Fonte morta" }, { id: `res:${viva.id}`, titulo: "Fonte viva" }] } });
      st.removerResumo(morta.id);
      window.app.navigate("hoje"); window.app.navigate("resumos");
      return { viva: viva.id };
    });
    await abrir(p, "Resumo uma fonte");
    await p.locator('[data-action="cad-fontes"]').click(); await p.waitForSelector(".modal-overlay .escolha-item");
    await escolherItem(p, "Fonte morta"); await p.waitForTimeout(400);
    const d12a = await p.evaluate(() => ({ toast: [...document.querySelectorAll(".toast")].map((x) => x.textContent).join(" | "), aberta: document.querySelector("[data-cad-titulo]")?.value }));
    ok(`[${t}] D12 (uma fonte excluída): aviso «excluída» e a página atual continua aberta`, /exclu[íi]da/.test(d12a.toast) && d12a.aberta === "Resumo uma fonte", JSON.stringify(d12a));
    await abrir(p, "Resumo duas fontes");
    await p.locator('[data-action="cad-fontes"]').click(); await p.waitForSelector(".modal-overlay .escolha-item");
    const lista = await p.evaluate(() => [...document.querySelectorAll(".modal-overlay .escolha-item")].map((b) => b.textContent.trim()));
    await escolherItem(p, "Fonte morta"); await p.waitForTimeout(400);
    const d12b1 = await p.evaluate(() => document.querySelector("[data-cad-titulo]")?.value);
    await p.locator('[data-action="cad-fontes"]').click(); await p.waitForSelector(".modal-overlay .escolha-item");
    await escolherItem(p, "Fonte viva"); await p.waitForTimeout(400);
    const d12b2 = await p.evaluate(() => document.querySelector("[data-cad-titulo]")?.value);
    ok(`[${t}] D12 (duas fontes): a excluída aparece como «excluída» e não fecha a página; a existente abre`, /Fonte morta.*exclu[íi]da/.test(lista[0]) && !/exclu/.test(lista[1]) && d12b1 === "Resumo duas fontes" && d12b2 === "Fonte viva", JSON.stringify({ lista, d12b1, d12b2 }));
  }
  await ctx.close();
}

// ======================= Celular 390 (toque) =======================
{
  const { ctx, p } = await sessao("e2e-2-390-", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  for (const t of ["claro", "escuro"]) {
    await tema(p, t); await semear(p); await p.waitForSelector(".cad-app"); await expandir(p);
    const alv = await p.evaluate(() => {
      const box = (e) => e.getBoundingClientRect();
      const bts = [...document.querySelectorAll(".cad-seta, .cad-mini")];
      const tam = bts.map((b) => [Math.round(box(b).width), Math.round(box(b).height)]);
      const ico = bts.map((b) => Math.round(box(b.querySelector("svg")).width));
      let sob = 0; const rs = bts.map(box);
      for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i], b = rs[j]; if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) sob++; }
      const corte = [...document.querySelectorAll(".cad-no-txt")].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent);
      return { n: bts.length, min: [Math.min(...tam.map((x) => x[0])), Math.min(...tam.map((x) => x[1]))], icoMax: Math.max(...ico), sob, opac: [...new Set(bts.map((b) => getComputedStyle(b).opacity))], corte, botaoLado: document.querySelectorAll('[data-action="cad-lado"]').length };
    });
    ok(`[${t}] 390: seta, «+» e «⋯» com ≥ 44 × 44 px, ícone ≤ 16 px, visíveis e sem sobreposição`, alv.min[0] >= 44 && alv.min[1] >= 44 && alv.icoMax <= 16 && alv.sob === 0 && alv.opac.join() === "1", JSON.stringify(alv));
    ok(`[${t}] 390: nenhum título cortado na árvore`, alv.corte.length === 0, JSON.stringify(alv.corte));
    // barra inferior: fim da árvore
    const fimArv = await p.evaluate(() => { const c = document.getElementById("content"); c.scrollTop = c.scrollHeight; const b = document.querySelector(".mobile-bottombar").getBoundingClientRect(), a = document.querySelector(".cad-lado-acoes").getBoundingClientRect(); return Math.round(b.top - a.bottom); });
    ok(`[${t}] 390: fim da árvore não fica sob a barra inferior`, fimArv >= 0, `${fimArv} px de folga`);
    await p.evaluate(() => { document.getElementById("content").scrollTop = 0; });
    await p.locator(".cad-no-pag", { hasText: "Página aberta" }).first().click(); await p.waitForSelector("[data-cad-editor]"); await p.waitForTimeout(250);
    const topo = await p.evaluate(() => {
      const itens = [...document.querySelector(".cad-pag-topo").children].filter((e) => getComputedStyle(e).display !== "none" && !e.matches(".cad-salvo, .cad-caminho"));
      const bs = itens.map((e) => { const b = e.getBoundingClientRect(); return { a: e.getAttribute("data-action"), w: Math.round(b.width), h: Math.round(b.height), cy: Math.round(b.top + b.height / 2) }; });
      const imp = document.querySelector('.cad-pag-topo [data-action="cad-pdf"]');
      return { bs, umaLinha: Math.max(...bs.map((b) => b.cy)) - Math.min(...bs.map((b) => b.cy)) <= 2, todos: bs.every((b) => b.w >= 44 && b.h >= 44), textoImp: imp.innerText.trim(), nome: imp.getAttribute("aria-label"), botaoLado: document.querySelectorAll('[data-action="cad-lado"]:not([hidden])').length && [...document.querySelectorAll('[data-action="cad-lado"]')].some((b) => b.offsetParent) };
    });
    ok(`[${t}] 390: Cadernos, Gerar, impressora e «⋯» numa linha, cada um ≥ 44 × 44 px`, topo.umaLinha && topo.todos && topo.bs.length === 4, JSON.stringify(topo.bs));
    ok(`[${t}] 390: impressora só com o ícone, nome «Imprimir ou salvar em PDF»; sem botão de recolher`, topo.textoImp === "" && topo.nome === "Imprimir ou salvar em PDF" && !topo.botaoLado, JSON.stringify({ texto: topo.textoImp, nome: topo.nome, lado: topo.botaoLado }));
    const fimPag = await p.evaluate(() => { const c = document.getElementById("content"); c.scrollTop = c.scrollHeight; const b = document.querySelector(".mobile-bottombar").getBoundingClientRect(), a = document.querySelector("[data-cad-editor]").getBoundingClientRect(); return Math.round(b.top - a.bottom); });
    ok(`[${t}] 390: fim da página não fica sob a barra inferior`, fimPag >= 0, `${fimPag} px de folga`);
    // «⋯» de outra página por toque, com a página aberta (no celular a árvore aparece ao voltar)
    await p.evaluate(() => { document.getElementById("content").scrollTop = 0; document.querySelector('[data-action="cad-fechar"]').click(); }); await p.waitForTimeout(250);
    const l = p.locator(".cad-no-linha", { hasText: "Doação" }).first(); const bb = await l.locator(".cad-mini").boundingBox();
    await p.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(300);
    const menu = await p.evaluate(() => [...document.querySelectorAll(".modal-overlay .escolha-item")].map((b) => b.textContent.trim()));
    await p.keyboard.press("Escape"); await p.waitForTimeout(150);
    ok(`[${t}] 390: tocar no «⋯» de uma página abre o menu com as 5 ações`, menu.length === 5 && /Imprimir/.test(menu[0]) && /Excluir/.test(menu[4]), JSON.stringify(menu));
  }
  await ctx.close();
}

// ======================= Tablet 1024 com toque =======================
{
  const { ctx, p } = await sessao("e2e-2-1024-", { viewport: { width: 1024, height: 768 }, hasTouch: true });
  for (const t of ["claro", "escuro"]) {
    await tema(p, t); await semear(p); await p.waitForSelector(".cad-app"); await expandir(p);
    const tb = await p.evaluate(() => {
      const bts = [...document.querySelectorAll(".cad-seta, .cad-mini")];
      const tam = bts.map((b) => b.getBoundingClientRect());
      return { hoverNone: matchMedia("(hover: none)").matches, lado: Math.round(document.querySelector(".cad-lado").getBoundingClientRect().width), min: [Math.round(Math.min(...tam.map((r) => r.width))), Math.round(Math.min(...tam.map((r) => r.height)))], opac: [...new Set(bts.map((b) => getComputedStyle(b).opacity))], cadCortados: [...document.querySelectorAll(".cad-no-cad .cad-no-txt")].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent) };
    });
    ok(`[${t}] Tablet com toque (D21): «+»/«⋯» visíveis com ≥ 44 × 44 px; lateral de 320 px; nenhum caderno cortado`, tb.hoverNone && tb.opac.join() === "1" && tb.min[0] >= 44 && tb.min[1] >= 44 && Math.abs(tb.lado - 320) <= 2 && tb.cadCortados.length === 0, JSON.stringify(tb));
  }
  await ctx.close();
}

ok("Sem erros de página (pageerror)", errosPag.length === 0, errosPag[0] || "");
console.log(`\n${certos} OK, ${falhas} FALHA`);
process.exit(falhas ? 1 : 0);

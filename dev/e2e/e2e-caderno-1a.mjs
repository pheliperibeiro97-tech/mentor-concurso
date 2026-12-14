// E2E Etapa 1A — Correções funcionais do Editor Rico e Tab em tabelas.
// Cobre: D1 (rolagem do menu «/» + respeito à .mobile-bottombar), D2 (recuo preservado na Citação),
// D3 («! » não vira destaque), D4 (Tab / Shift+Tab / nova linha / Ctrl+Z em tabela),
// Defeito D5 (Ctrl+K no editor abre só diálogo de link, sem paleta global), D6 (dicas da barra),
// «---» + Enter sem <p> órfão e alcance por teclado/rolagem na .rt-toolbar mobile (390 px).
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";

const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";

let certos = 0, falhas = 0;
const ok = (nome, cond, det = "") => {
  if (cond) { certos++; console.log(`OK    ${nome}${det ? " · " + det : ""}`); }
  else { falhas++; console.log(`FALHA ${nome}${det ? " · " + det : ""}`); }
};

const ctx = await abrirPerfil("e2e-1a-", {
  ...(CANAL === "chromium" ? {} : { channel: CANAL }),
  headless: true,
  serviceWorkers: "block",
  viewport: { width: 1366, height: 860 },
});
await ctx.route("**/*", (r) => {
  const u = r.request().url();
  if (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) return r.continue();
  return r.abort();
});

const p = ctx.pages()[0];
const errosPag = [];
p.on("pageerror", (e) => errosPag.push(String(e)));

await p.goto(APP + "/");
await p.waitForTimeout(2500);
await popular(p);

await p.evaluate(() => {
  const st = window.app.store;
  const pg = st.addResumo({ titulo: "Teste Etapa 1A", conteudoHTML: "<p><br></p>" });
  window.app.navigate("resumos", { abrirPagina: pg.id });
});
await p.waitForSelector("[data-cad-editor]");
const ed = p.locator("[data-cad-editor]");
const limpar = async (h = "<p><br></p>") => {
  await ed.evaluate((e, html) => {
    e.innerHTML = html;
    e.focus();
    const r = document.createRange();
    r.selectNodeContents(e);
    r.collapse(false);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
  }, h);
};

// 1. D6 — Dicas da barra
{
  const tips = await p.evaluate(() => ({
    ul: document.querySelector('.rt-toolbar [data-rt="ul"]')?.getAttribute("data-tip"),
    callout: document.querySelector('.rt-toolbar [data-rt="callout"]')?.getAttribute("data-tip"),
  }));
  ok("D6: dica de lista indica ( * )", tips.ul === "Lista com tópicos  ( * )", tips.ul);
  ok("D6: dica de destaque sem ( ! )", tips.callout === "Destaque", tips.callout);
}

// 2. D1 — Rolagem do menu «/» por teclado até o último item e de volta ao topo
{
  await limpar();
  await ed.click();
  await p.keyboard.type("/");
  await p.waitForSelector(".rt-slash-menu");
  for (let i = 0; i < 13; i++) await p.keyboard.press("ArrowDown");
  const fim = await p.evaluate(() => {
    const m = document.querySelector(".rt-slash-menu");
    const on = m?.querySelector(".rt-slash-item.on");
    if (!m || !on) return null;
    const mr = m.getBoundingClientRect(), or = on.getBoundingClientRect();
    return { txt: on.textContent.trim(), scrollTop: m.scrollTop, visivel: or.bottom <= mr.bottom + 1 && or.top >= mr.top - 1 };
  });
  ok("D1: ArrowDown até o 14º item rola o menu e mantém item visível", !!(fim && /Expressão matemática/.test(fim.txt) && fim.scrollTop > 0 && fim.visivel), JSON.stringify(fim));

  for (let i = 0; i < 13; i++) await p.keyboard.press("ArrowUp");
  const topo = await p.evaluate(() => {
    const m = document.querySelector(".rt-slash-menu");
    const on = m?.querySelector(".rt-slash-item.on");
    if (!m || !on) return null;
    const mr = m.getBoundingClientRect(), or = on.getBoundingClientRect();
    return { txt: on.textContent.trim(), scrollTop: m.scrollTop, visivel: or.bottom <= mr.bottom + 1 && or.top >= mr.top - 1 };
  });
  ok("D1: ArrowUp volta ao 1º item e mantém visível", !!(topo && topo.txt === "Texto" && topo.scrollTop === 0 && topo.visivel), JSON.stringify(topo));
  await p.keyboard.press("Escape");
}

// 3. D2 — Citação preserva recuo (Tab / rt-ind-* e rt-recuo1) na ida e na volta
{
  await limpar();
  await ed.click();
  await p.keyboard.type("Citação com recuo");
  await p.keyboard.press("Tab");
  await p.locator('.rt-toolbar [data-rt="recuo1"]').dispatchEvent("mousedown");
  await p.locator(".rt-toolbar [data-rt-bloco]").selectOption("quote");
  const htmlQuote = await ed.evaluate((e) => e.innerHTML);
  ok("D2: converter para Citação preserva rt-ind-1 e rt-recuo1", /<blockquote[^>]*class="[^"]*rt-ind-1[^"]*"/.test(htmlQuote) && /rt-recuo1/.test(htmlQuote), htmlQuote);

  await p.locator(".rt-toolbar [data-rt-bloco]").selectOption("p");
  const htmlVolta = await ed.evaluate((e) => e.innerHTML);
  ok("D2: voltar de Citação para Texto preserva rt-ind-1 e rt-recuo1", /<p[^>]*class="[^"]*rt-ind-1[^"]*"/.test(htmlVolta) && /rt-recuo1/.test(htmlVolta), htmlVolta);
}

// 4. D3 — «! » não vira destaque; «/destaque» continua funcionando
{
  await limpar();
  await ed.click();
  await p.keyboard.type("! Atenção importante");
  const h1 = await ed.evaluate((e) => e.innerHTML);
  ok("D3: «! Atenção importante» permanece parágrafo comum", !/rt-callout|<blockquote/.test(h1) && /! Atenção importante/.test(h1), h1);

  await limpar();
  await ed.click();
  await p.keyboard.type("/destaque");
  await p.waitForSelector(".rt-slash-menu");
  await p.keyboard.press("Enter");
  await p.keyboard.type("Caixa intencional");
  const h2 = await ed.evaluate((e) => e.innerHTML);
  ok("D3: «/destaque» cria bloco rt-callout normalmente", /blockquote[^>]*rt-callout/.test(h2) && /Caixa intencional/.test(h2), h2);
}

// 5. D4 — Tab / Shift+Tab / nova linha na última célula / Ctrl+Z em tabela
{
  await limpar();
  await p.locator('.rt-toolbar [data-rt="table"]').dispatchEvent("mousedown");
  await ed.evaluate((e) => {
    const th = e.querySelector("table th");
    const r = document.createRange();
    r.selectNodeContents(th);
    const s = getSelection();
    e.focus();
    s.removeAllRanges();
    s.addRange(r);
  });
  await p.keyboard.type("Instituto");
  await p.keyboard.press("Tab"); // vai para 2º th já preenchido ("Coluna 2") com cursor colapsado no fim
  const colapsadoTh = await p.evaluate(() => getSelection().isCollapsed);
  await p.keyboard.type(" (Prazo)");
  await p.keyboard.press("Tab");
  await p.keyboard.type("Prescrição");
  await p.keyboard.press("Tab");
  await p.keyboard.type("10 anos");
  await p.keyboard.press("Tab");
  await p.keyboard.type("Decadência");
  await p.keyboard.press("Tab");
  await p.keyboard.type("Convencional");

  const estado1 = await ed.evaluate((e) => ({
    linhas: e.querySelectorAll("table tr").length,
    temInd: !!e.querySelector("table [class*='rt-ind-']"),
    textos: [...e.querySelectorAll("table th, table td")].map((c) => c.textContent.trim()),
  }));
  ok("D4: Tab em célula preenchida mantém cursor colapsado e preserva texto ao digitar", colapsadoTh && estado1.textos[1] === "Coluna 2 (Prazo)", JSON.stringify({ colapsadoTh, th1: estado1.textos[1] }));
  ok("D4: Tab percorre todas as células sem adicionar rt-ind-*", estado1.linhas === 3 && !estado1.temInd && estado1.textos.join("|") === "Instituto|Coluna 2 (Prazo)|Prescrição|10 anos|Decadência|Convencional", JSON.stringify(estado1));

  await p.keyboard.press("Shift+Tab");
  const estadoVolta = await p.evaluate(() => {
    const s = getSelection();
    const c = (s.anchorNode.nodeType === 3 ? s.anchorNode.parentElement : s.anchorNode).closest("td, th");
    return { colapsado: s.isCollapsed, txtAntes: c ? c.textContent.trim() : "" };
  });
  await p.keyboard.type(" legal");
  const txtAposDigitar = await ed.evaluate(() => {
    const s = getSelection();
    const c = (s.anchorNode.nodeType === 3 ? s.anchorNode.parentElement : s.anchorNode).closest("td, th");
    return c ? c.textContent.trim() : "";
  });
  ok("D4: Shift+Tab volta com cursor colapsado e digitar preserva conteúdo existente", estadoVolta.colapsado && estadoVolta.txtAntes === "Decadência" && txtAposDigitar === "Decadência legal", JSON.stringify({ estadoVolta, txtAposDigitar }));

  await p.keyboard.press("Tab"); // volta para última célula ("Convencional")
  await p.keyboard.press("Tab"); // na última célula → cria 4ª linha
  await p.keyboard.type("Novo item");
  const linhasApos = await ed.evaluate((e) => ({
    n: e.querySelectorAll("table tr").length,
    ultPrimeira: e.querySelector("table tr:last-child td")?.textContent.trim(),
  }));
  ok("D4: Tab na última célula cria nova linha e foca sua 1ª célula", linhasApos.n === 4 && linhasApos.ultPrimeira === "Novo item", JSON.stringify(linhasApos));

  await p.keyboard.press("Control+z"); // desfaz digitação "Novo item" ou linha
  await p.waitForTimeout(100);
  const aposUndo = await ed.evaluate((e) => {
    // Se desfez só o texto, mais um Ctrl+Z desfaz a criação da linha
    return e.querySelectorAll("table tr").length;
  });
  if (aposUndo === 4) await p.keyboard.press("Control+z");
  const linhasUndo = await ed.evaluate((e) => e.querySelectorAll("table tr").length);
  ok("D4: Ctrl+Z desfaz a linha criada pelo Tab", linhasUndo === 3, `linhas=${linhasUndo}`);
}

// 6. Defeito D5 (atalho Ctrl+K) — link no editor sem abrir paleta global, e paleta global preservada fora
{
  await limpar("<p>Consultar lei federal vigente</p>");
  await ed.evaluate((e) => {
    const t = e.querySelector("p").firstChild;
    const i = t.nodeValue.indexOf("lei federal");
    const r = document.createRange();
    r.setStart(t, i);
    r.setEnd(t, i + "lei federal".length);
    const s = getSelection();
    e.focus();
    s.removeAllRanges();
    s.addRange(r);
  });
  await p.keyboard.press("Control+k");
  await p.waitForSelector(".modal-overlay .num-input");
  const paletaDuranteEditor = await p.locator(".paleta-overlay").count();
  await p.locator(".modal-overlay .num-input").fill("https://www.planalto.gov.br");
  await p.locator('.modal-overlay [data-c="ok"]').click();
  await p.waitForTimeout(200);
  const htmlLink = await ed.evaluate((e) => e.innerHTML);
  ok("Defeito D5 (atalho Ctrl+K): no editor não abre paleta global e cria link", paletaDuranteEditor === 0 && /<a href="https:\/\/www\.planalto\.gov\.br">lei federal<\/a>/.test(htmlLink), `paleta=${paletaDuranteEditor} html=${htmlLink}`);

  await p.locator("[data-cad-busca]").click();
  await p.keyboard.press("Control+k");
  await p.waitForTimeout(200);
  const paletaFora = await p.locator(".paleta-overlay").count();
  ok("Defeito D5 (atalho Ctrl+K): fora do editor Ctrl+K continua abrindo a paleta global", paletaFora === 1, `paleta=${paletaFora}`);
  await p.keyboard.press("Escape");
  await p.waitForTimeout(200);
}

// 7. «---» + Enter sem parágrafo vazio órfão
{
  await limpar();
  await ed.click();
  await p.keyboard.type("---");
  await p.keyboard.press("Enter");
  const hHr = await ed.evaluate((e) => e.innerHTML);
  ok("Divisória «---» + Enter cria <hr><p><br></p> sem <p></p> órfão", hHr === "<hr><p><br></p>", hHr);
}

// 8. Mobile (390x844): menu «/» acima da .mobile-bottombar + alcance por teclado na .rt-toolbar
{
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(250);
  await limpar("<p>Linha 1</p><p>Linha 2</p><p>Linha 3</p><p>Linha 4</p><p><br></p>");
  await p.locator("[data-cad-editor] p").last().click();
  await p.keyboard.type("/");
  await p.waitForSelector(".rt-slash-menu");
  for (let i = 0; i < 13; i++) await p.keyboard.press("ArrowDown");
  const mobSlash = await p.evaluate(() => {
    const m = document.querySelector(".rt-slash-menu");
    const on = m?.querySelector(".rt-slash-item.on");
    const bb = document.querySelector(".mobile-bottombar");
    if (!m || !on || !bb) return null;
    const mr = m.getBoundingClientRect(), or = on.getBoundingClientRect(), br = bb.getBoundingClientRect();
    return {
      menuBottom: Math.round(mr.bottom),
      barraTop: Math.round(br.top),
      itemVisivel: or.bottom <= mr.bottom + 1 && or.top >= mr.top - 1,
      acimaDaBarra: mr.bottom <= br.top,
    };
  });
  ok("Mobile 390 px: menu «/» fica acima da .mobile-bottombar e rola até o fim", !!(mobSlash && mobSlash.acimaDaBarra && mobSlash.itemVisivel), JSON.stringify(mobSlash));
  await p.keyboard.press("Escape");

  // Alcance por teclado na .rt-toolbar com overflow-x
  await limpar("<p>termo importante</p>");
  await ed.evaluate((e) => {
    const t = e.querySelector("p").firstChild;
    const r = document.createRange();
    r.selectNodeContents(t);
    const s = getSelection();
    e.focus();
    s.removeAllRanges();
    s.addRange(r);
  });
  // Simular saída do foco para a barra e focar botão à direita (removeFormat) + acionar bold por Enter
  const tbReach = await p.evaluate(() => {
    const tb = document.querySelector(".rt-toolbar");
    const btnFim = tb.querySelector('[data-rt="removeFormat"]');
    btnFim.focus();
    const tr = tb.getBoundingClientRect(), br = btnFim.getBoundingClientRect();
    return { scrollLeft: Math.round(tb.scrollLeft), visivelNaBarra: br.right <= tr.right + 2 && br.left >= tr.left - 2 };
  });
  ok("Mobile 390 px: focar botão à direita da .rt-toolbar rola horizontalmente até exibi-lo", tbReach.scrollLeft > 0 && tbReach.visivelNaBarra, JSON.stringify(tbReach));

  await p.evaluate(() => document.querySelector('.rt-toolbar [data-rt="bold"]').focus());
  await p.keyboard.press("Enter");
  const htmlBoldTeclado = await ed.evaluate((e) => e.innerHTML);
  ok("Teclado na .rt-toolbar: Enter em botão aplica comando preservando seleção do editor", /<b>termo importante<\/b>/.test(htmlBoldTeclado), htmlBoldTeclado);
}

ok("Sem erros de página (pageerror)", errosPag.length === 0, errosPag[0] || "");
console.log(`\n${certos} OK, ${falhas} FALHA`);
await ctx.close();
process.exit(falhas ? 1 : 0);

// E2E Frente 60, Etapa A1 (polimento do Caderno), nos dois temas:
// P1 título em várias linhas (sem corte; cresce ao digitar e ao colar; quebra colada vira espaço com
//    o cursor no lugar; Enter e Tab vão ao texto; salvo/árvore iguais; 20 px no celular; reajusta ao
//    recolher/mostrar a lateral e ao mudar a janela, sem corte vertical);
// P2 barra do celular com alvos de 44 × 44 px (botões 44; amostras desenhadas em 24 × 24 com cantos;
//    alvos sem sobreposição; toque na MARGEM do alvo, fora do desenho, aplica a cor/grifo certos;
//    altura da barra igual; computador sem mudança);
// P3 vermelho do claro ≥ 4,5:1 na lista e no Caderno; escuro igual ao de antes.
// Sem IA, sem rede externa, sem sincronização.
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";

const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
let certos = 0, falhas = 0;
const ok = (nome, cond, det = "") => { if (cond) { certos++; console.log(`OK    ${nome}${det ? " · " + det : ""}`); } else { falhas++; console.log(`FALHA ${nome}${det ? " · " + det : ""}`); } };
const errosPag = [], hosts = new Set();

const TITULO = "Inadimplemento das obrigações: mora do devedor e do credor, perdas e danos, juros legais, cláusula penal e arras (arts. 389 a 420 do CC)";
const CONTEUDO = `<h3>Mora</h3><p>Considera-se em mora o devedor que não efetuar o pagamento (art. 394).</p>
<p><span class="rt-tx-vermelho">Prazo decisivo: a mora ex re dispensa interpelação.</span> Texto comum.</p>
<p>Trecho para grifar com toque.</p><p>Trecho para pintar com toque.</p>`;

async function sessao(prefixo, w, h) {
  const movel = w <= 560;
  const ctx = await abrirPerfil(prefixo, { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); if (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) return r.continue(); hosts.add(new URL(u).hostname); return r.abort(); });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: APP }).catch(() => {});
  const p = ctx.pages()[0];
  p.on("pageerror", (e) => errosPag.push(String(e)));
  await p.goto(APP + "/");
  await p.waitForTimeout(2500);
  await popular(p);
  return { ctx, p };
}
const tema = async (p, t) => { await p.evaluate((t) => { window.app.store.setConfig({ tema: t }); window.app.refresh(); }, t); await p.waitForTimeout(300); };
const semear = (p) => p.evaluate(({ titulo, html }) => {
  const st = window.app.store;
  for (const r of [...st.get().resumos]) st.removerResumo(r.id);
  for (const c of [...(st.get().cadernos || [])]) if (!c.entrada) st.removerCaderno(c.id);
  localStorage.removeItem("mentor_caderno_lado_v1");
  const c = st.addCaderno("Direito Civil", null);
  const r = st.addResumo({ titulo, cadernoId: c.id, conteudoHTML: html });
  localStorage.setItem("mentor_caderno_abertos_v1", JSON.stringify([c.id]));
  return r.id;
}, { titulo: TITULO, html: CONTEUDO });
async function abrirPagina(p, id) {
  await p.evaluate(async (id) => { (await import("/src/screens/caderno.js")).abrirPaginaNoCaderno(id); window.app.navigate("hoje"); window.app.navigate("resumos"); }, id);
  await p.waitForSelector("[data-cad-editor]");
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  await p.waitForTimeout(400);
}
const medirTitulo = (p) => p.evaluate(() => {
  const t = document.querySelector("[data-cad-titulo]"), cs = getComputedStyle(t);
  return { tag: t.tagName, alt: Math.round(t.getBoundingClientRect().height), larg: t.clientWidth, sw: t.scrollWidth, sh: t.scrollHeight, ch: t.clientHeight, fonte: cs.fontSize, valor: t.value };
});
const semCorte = (m) => m.sw <= m.larg + 1 && m.sh <= m.ch + 1;
// Altura natural do título na largura atual (clone fora da tela): a altura real tem de ser igual (±1),
// senão sobrou espaço vazio (altura velha) ou cortou.
const alturaNatural = (p) => p.evaluate(() => {
  const t = document.querySelector("[data-cad-titulo]"), c = t.cloneNode(); c.value = t.value;
  c.style.cssText = `position:absolute;visibility:hidden;left:-9999px;top:0;width:${t.getBoundingClientRect().width}px;height:auto`;
  t.parentElement.appendChild(c); const n = c.scrollHeight + (c.offsetHeight - c.clientHeight); c.remove();
  return { real: Math.round(t.getBoundingClientRect().height), natural: Math.round(n) };
});
const naMedida = (a) => Math.abs(a.real - a.natural) <= 1;
const salvo = (p, id) => p.evaluate((id) => window.app.store.get().resumos.find((r) => r.id === id).titulo, id);

// Alvos da barra: caixa do ::after nas amostras, a própria caixa nos botões.
const medirBarra = (p) => p.evaluate(() => {
  const tb = document.querySelector(".cad-pagina .rt-toolbar"), tr = tb.getBoundingClientRect();
  const alvo = (el) => {
    const r = el.getBoundingClientRect(), a = getComputedStyle(el, "::after");
    if (a.content && a.content !== "none" && a.position === "absolute") { const cs = getComputedStyle(el); const L = r.left + parseFloat(cs.borderLeftWidth) + parseFloat(a.left), T = r.top + parseFloat(cs.borderTopWidth) + parseFloat(a.top); return { left: L, top: T, right: L + parseFloat(a.width), bottom: T + parseFloat(a.height) }; }
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  };
  const ctrls = [...tb.querySelectorAll(".rt-btn, .rt-swatch")].filter((x) => x.getBoundingClientRect().width);
  const alvos = ctrls.map(alvo);
  let sob = 0;
  for (let i = 0; i < alvos.length; i++) for (let j = i + 1; j < alvos.length; j++) { const a = alvos[i], b = alvos[j]; if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) sob++; }
  const bts = [...tb.querySelectorAll(".rt-btn")].map((b) => b.getBoundingClientRect()).filter((r) => r.width);
  const sw = [...tb.querySelectorAll(".rt-swatch")];
  return {
    menorBotao: [Math.round(Math.min(...bts.map((r) => r.width))), Math.round(Math.min(...bts.map((r) => r.height)))],
    desenhos: [...new Set(sw.map((x) => { const r = x.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}`; }))],
    raio: getComputedStyle(sw[1]).borderTopLeftRadius,
    bordaNenhum: [...tb.querySelectorAll(".rt-swatch-nenhum")].map((x) => { const c = getComputedStyle(x); return `${c.borderTopWidth} ${c.borderTopStyle} ${c.borderTopColor}`; }),
    menorAlvo: [Math.round(Math.min(...alvos.map((a) => a.right - a.left))), Math.round(Math.min(...alvos.map((a) => a.bottom - a.top)))],
    sobrepostos: sob, altura: Math.round(tr.height),
  };
});

// Seleciona o parágrafo que contém o texto e devolve nada; a seleção fica no editor.
const selecionar = (p, txt) => p.evaluate((txt) => {
  const ed = document.querySelector("[data-cad-editor]"); ed.focus();
  const par = [...ed.querySelectorAll("p")].find((x) => x.textContent.includes(txt));
  const rg = document.createRange(); rg.selectNodeContents(par); const s = getSelection(); s.removeAllRanges(); s.addRange(rg);
}, txt);
// Toca 18 px à direita do centro da amostra: fora do desenho de 24 px (12 px), dentro do alvo (22 px).
async function tocarMargem(p, sel) {
  const pt = await p.evaluate((sel) => {
    const tb = document.querySelector(".cad-pagina .rt-toolbar"), el = tb.querySelector(sel);
    tb.scrollLeft += el.getBoundingClientRect().left - tb.getBoundingClientRect().left - 60;
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2 + 18, y = r.top + r.height / 2;
    return { x, y, foraDoDesenho: x > r.right, quem: document.elementFromPoint(x, y) === el };
  }, sel);
  await p.touchscreen.tap(pt.x, pt.y);
  await p.waitForTimeout(300);
  return pt;
}
const L = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const contraste = (a, b) => { const x = L(a), y = L(b); return +((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)).toFixed(2); };
const corDe = (p, raiz) => p.evaluate((raiz) => {
  const el = document.querySelector(raiz + " .rt-tx-vermelho:not(mark *)");
  const n = (s) => (s.match(/[\d.]+/g) || []).slice(0, 4).map(Number);
  let f = null; for (let x = el; x; x = x.parentElement) { const b = n(getComputedStyle(x).backgroundColor); if ((b[3] ?? 1) === 1 && b.length >= 3) { f = b.slice(0, 3); break; } }
  return { cor: n(getComputedStyle(el).color).slice(0, 3), fundo: f || [255, 255, 255] };
}, raiz);

for (const [w, h] of [[1366, 860], [390, 844]]) {
  const movel = w <= 560;
  const { ctx, p } = await sessao(`polA1-${w}-`, w, h);
  for (const t of ["claro", "escuro"]) {
    const T = `[${w} ${t}]`;
    await tema(p, t);
    const id = await semear(p);
    await abrirPagina(p, id);
    // ---------- P1 ----------
    let m = await medirTitulo(p);
    ok(`${T} P1 título é campo de várias linhas e aparece inteiro (sem corte horizontal nem vertical)`, m.tag === "TEXTAREA" && semCorte(m) && m.valor === TITULO, JSON.stringify(m).slice(0, 160));
    if (movel) ok(`${T} P1 título com 20 px no celular`, m.fonte === "20px", m.fonte);
    else ok(`${T} P1 título no computador com o tamanho de antes (32 px)`, m.fonte === "32px", m.fonte);
    const alt0 = m.alt;
    // digitar no fim: cresce sem corte
    await p.locator("[data-cad-titulo]").click();
    await p.evaluate(() => { const t = document.querySelector("[data-cad-titulo]"); t.setSelectionRange(t.value.length, t.value.length); });
    await p.keyboard.type(" e mais um complemento longo para ocupar outra linha do título da página");
    m = await medirTitulo(p);
    ok(`${T} P1 ao digitar, o título cresce e continua sem corte`, m.alt > alt0 && semCorte(m), `${alt0} → ${m.alt}`);
    // colar com quebra de linha no meio: vira espaço na hora, cursor logo depois do colado
    await p.evaluate(() => { const t = document.querySelector("[data-cad-titulo]"); t.setSelectionRange(14, 14); });
    await p.keyboard.insertText("X\r\nY\nZ");
    const col = await p.evaluate(() => { const t = document.querySelector("[data-cad-titulo]"); return { v: t.value, s: t.selectionStart, e: t.selectionEnd }; });
    ok(`${T} P1 quebra de linha colada vira espaço na hora, com o cursor logo depois do texto colado`, !/[\r\n]/.test(col.v) && col.v.slice(14, 19) === "X Y Z" && col.s === 19 && col.e === 19, JSON.stringify({ trecho: col.v.slice(10, 24), s: col.s }));
    // colar de verdade (Ctrl+V) um texto com quebras
    await p.evaluate(async () => { await navigator.clipboard.writeText("Q\r\nR"); const t = document.querySelector("[data-cad-titulo]"); t.focus(); t.setSelectionRange(5, 5); });
    await p.keyboard.press("Control+v");
    const cv = await p.evaluate(() => { const t = document.querySelector("[data-cad-titulo]"); return { v: t.value, s: t.selectionStart }; });
    ok(`${T} P1 Ctrl+V de texto com quebra: entra como «Q R», cursor logo depois`, cv.v.slice(5, 8) === "Q R" && cv.s === 8 && !/[\r\n]/.test(cv.v), JSON.stringify({ trecho: cv.v.slice(2, 12), s: cv.s }));
    // desfazer a colagem volta ao texto anterior (o desfazer do campo continua funcionando)
    await p.keyboard.press("Control+z");
    const dz = await p.evaluate(() => document.querySelector("[data-cad-titulo]").value);
    ok(`${T} P1 Ctrl+Z desfaz a colagem`, dz === col.v, dz.slice(2, 12));
    // Enter e Tab vão para o texto, sem mudar o título
    const antesEnter = dz;
    await p.keyboard.press("Enter");
    const e1 = await p.evaluate(() => ({ foco: document.activeElement.hasAttribute("data-cad-editor"), v: document.querySelector("[data-cad-titulo]").value }));
    await p.locator("[data-cad-titulo]").focus();
    await p.keyboard.press("Tab");
    const e2 = await p.evaluate(() => ({ foco: document.activeElement.hasAttribute("data-cad-editor"), v: document.querySelector("[data-cad-titulo]").value }));
    ok(`${T} P1 Enter e Tab no título levam ao texto e não quebram a linha`, e1.foco && e2.foco && e1.v === antesEnter && e2.v === antesEnter);
    await p.waitForTimeout(900);
    const sv = await salvo(p, id);
    const arv = await p.evaluate((id) => { const x = document.querySelector(`[data-tit-pag="${CSS.escape(id)}"]`); return x ? x.textContent : null; }, id);
    ok(`${T} P1 título salvo e o da árvore iguais ao campo (uma linha)`, sv === antesEnter.trim() && (arv === null || arv === antesEnter.trim()) && !/[\r\n]/.test(sv), sv.slice(0, 40));
    // reabrir: aparece inteiro
    await abrirPagina(p, id);
    m = await medirTitulo(p);
    ok(`${T} P1 ao reabrir, título inteiro`, semCorte(m) && m.valor === sv);
    ok(`${T} P1 altura do título igual à natural (sem sobra nem corte)`, naMedida(await alturaNatural(p)), JSON.stringify(await alturaNatural(p)));
    // largura muda SEM resize da janela (o ResizeObserver tem de reagir): estreita o título por CSS
    await p.evaluate(() => { document.querySelector("[data-cad-titulo]").style.maxWidth = "70%"; });
    await p.waitForTimeout(300);
    const an = await alturaNatural(p), mn = await medirTitulo(p);
    await p.evaluate(() => { document.querySelector("[data-cad-titulo]").style.maxWidth = ""; });
    await p.waitForTimeout(300);
    const av = await alturaNatural(p);
    ok(`${T} P1 largura muda sem resize da janela: a altura acompanha (e volta), sem corte`, an.real > m.alt && naMedida(an) && semCorte(mn) && naMedida(av) && av.real === m.alt, `${m.alt} → ${an.real} → ${av.real}`);
    if (!movel) {
      // recolher e mostrar a lateral (cad-lado, não dispara resize)
      await p.locator(".cad-lado-ocultar").click(); await p.waitForTimeout(400);
      const ar = await alturaNatural(p), mr = await medirTitulo(p);
      await p.locator(".cad-lado-mostrar").click(); await p.waitForTimeout(400);
      const am = await alturaNatural(p);
      ok(`${T} P1 recolher e mostrar a lateral: altura na medida e sem corte nos dois estados`, naMedida(ar) && semCorte(mr) && naMedida(am), `${JSON.stringify(ar)} → ${JSON.stringify(am)} (largura ${m.larg} → ${mr.larg})`);
      // janela mais estreita (a fonte também diminui pelo clamp)
      await p.setViewportSize({ width: 900, height: 860 }); await p.waitForTimeout(500);
      const aj = await alturaNatural(p), mj = await medirTitulo(p);
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(500);
      const ab = await alturaNatural(p);
      ok(`${T} P1 janela de 900 px e de volta: altura na medida e sem corte`, naMedida(aj) && semCorte(mj) && naMedida(ab) && ab.real === m.alt, `${m.alt} → ${aj.real} → ${ab.real}`);
    }
    // ---------- P2 ----------
    const b = await medirBarra(p);
    if (movel) {
      ok(`${T} P2 botões da barra com 44 × 44 px`, b.menorBotao[0] >= 44 && b.menorBotao[1] >= 44, JSON.stringify(b.menorBotao));
      ok(`${T} P2 amostras desenhadas em 24 × 24 px, cantos arredondados, com alvo de 44 × 44 px e 0 sobreposição`, b.desenhos.length === 1 && b.desenhos[0] === "24x24" && b.raio === "6px" && b.menorAlvo[0] >= 44 && b.menorAlvo[1] >= 44 && b.sobrepostos === 0, JSON.stringify(b));
      ok(`${T} P2 «Sem grifo» e «Cor padrão» com borda visível`, b.bordaNenhum.length === 2 && b.bordaNenhum.every((x) => /^1px solid/.test(x)), b.bordaNenhum.join(" | "));
      ok(`${T} P2 altura da barra igual à de antes (61 px)`, b.altura === 61, String(b.altura));
      await selecionar(p, "grifar com toque");
      const g = await tocarMargem(p, '.rt-swatch[data-rt="marca"][data-val="amarelo"]');
      const temGrifo = await p.evaluate(() => [...document.querySelectorAll("[data-cad-editor] mark, [data-cad-editor] .rt-mk-amarelo")].some((x) => x.textContent.includes("grifar com toque")));
      ok(`${T} P2 toque na margem do alvo (fora do desenho) aplica o grifo amarelo`, g.foraDoDesenho && g.quem && temGrifo, JSON.stringify(g));
      await selecionar(p, "pintar com toque");
      const c = await tocarMargem(p, '.rt-swatch[data-rt="cor"][data-val="azul"]');
      const temCor = await p.evaluate(() => [...document.querySelectorAll("[data-cad-editor] .rt-tx-azul")].some((x) => x.textContent.includes("pintar com toque")));
      ok(`${T} P2 toque na margem do alvo (fora do desenho) aplica a cor azul`, c.foraDoDesenho && c.quem && temCor, JSON.stringify(c));
    } else {
      ok(`${T} P2 computador sem mudança: botões 30 px e amostras 17 px`, b.menorBotao[0] === 30 && b.menorBotao[1] === 30 && b.desenhos.length === 1 && b.desenhos[0] === "17x17", JSON.stringify(b));
    }
    // ---------- P3 ----------
    const cc = await corDe(p, "[data-cad-editor]");
    await p.evaluate(() => { window.app.navigate("hoje"); window.app.navigate("resumos"); });
    await p.waitForTimeout(300);
    const bt = p.locator('[data-action="res-visao"][data-v="lista"]').first();
    if ((await bt.getAttribute("aria-pressed")) !== "true") await bt.click();
    await p.waitForTimeout(500);
    await p.evaluate((id) => { const d = document.querySelector(`.resumo-item[data-foco-id="${id}"] .resumo-leia`); if (d) d.open = true; }, id);
    await p.waitForTimeout(250);
    const cl = await corDe(p, `.resumo-item[data-foco-id="${id}"] .resumo-corpo`);
    const crC = contraste(cc.cor, cc.fundo), crL = contraste(cl.cor, cl.fundo);
    if (t === "claro") ok(`${T} P3 vermelho do claro rgb(211 36 36), ≥ 4,5:1 na lista e no Caderno`, cc.cor.join() === "211,36,36" && crC >= 4.5 && crL >= 4.5, `Caderno ${crC} · lista ${crL}`);
    else ok(`${T} P3 vermelho do escuro sem mudança (rgb 248 113 113)`, cc.cor.join() === "248,113,113" && cl.cor.join() === "248,113,113", `Caderno ${crC} · lista ${crL}`);
    await p.evaluate(() => { window.app.navigate("hoje"); window.app.navigate("resumos"); });
    const bc = p.locator('[data-action="res-visao"][data-v="caderno"]').first();
    if ((await bc.getAttribute("aria-pressed")) !== "true") await bc.click();
    await p.waitForTimeout(300);
  }
  await ctx.close();
}
ok("sem erro de página", !errosPag.length, errosPag[0] || "");
ok("sem acesso a host externo", !hosts.size, [...hosts].join(", "));
console.log(`\n${certos} OK, ${falhas} FALHA`);
process.exit(falhas ? 1 : 0);

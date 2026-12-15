// E2E da Etapa 5 (tela e conteúdo dos Resumos). 1366 e 390, claro e escuro.
// IA SIMULADA: a chamada ao Gemini é respondida localmente com dev/fixtures-office/saida-ia-sintetica-resumo.txt
// (resposta sintética, com desvios de propósito). O resumo é gerado pelo caminho real do store
// (gerarResumoDeEscopo → sintetizarResumo → limparHTMLResumo → addResumo).
// Uso: node dev/e2e/e2e-resumos-5.mjs   (servidor de desenvolvimento em http://localhost:1420)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";

const APP = "http://localhost:1420";
const aqui = dirname(fileURLToPath(import.meta.url));
const SAIDA_IA = readFileSync(resolve(aqui, "../fixtures-office/saida-ia-sintetica-resumo.txt"), "utf8");
const MATERIAL = "Art. 408. Incorre de pleno direito o devedor na cláusula penal, desde que, culposamente, deixe de cumprir a obrigação ou se constitua em mora.\n\nArt. 412. O valor da cominação imposta na cláusula penal não pode exceder o da obrigação principal.";

const res = [], errosPag = [], externos = [], chamadasIA = [];
const ok = (nome, cond, det = "") => { res.push({ nome, ok: !!cond }); console.log(`${cond ? "OK   " : "FALHA"} ${nome}${det ? " · " + String(det).slice(0, 300) : ""}`); };

async function sessao(w, h) {
  const movel = w <= 560;
  const ctx = await abrirPerfil(`e2e-resumos-5-${w}`, { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: APP }).catch(() => {});
  await ctx.route("**/*", (r) => {
    const req = r.request(), u = req.url();
    if (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) return r.continue();
    const host = new URL(u).hostname;
    if (host !== "generativelanguage.googleapis.com") { externos.push(host); return r.abort(); }
    if (req.method() === "OPTIONS") return r.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "*" } });
    chamadasIA.push(new URL(u).pathname);
    return r.fulfill({ status: 200, headers: { "content-type": "application/json", "access-control-allow-origin": "*" }, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: SAIDA_IA }], role: "model" }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10, totalTokenCount: 20 } }) });
  });
  const p = ctx.pages()[0];
  p.on("pageerror", (e) => errosPag.push(String(e.message || e)));
  await p.goto(APP + "/");
  await p.waitForTimeout(2500);
  await popular(p);
  return { ctx, p };
}
const tema = (p, t) => p.evaluate((t) => { window.app.store.setConfig({ tema: t }); window.app.refresh(); }, t);
async function visao(p, v) {
  await p.evaluate(() => { window.app.navigate("hoje"); window.app.navigate("resumos"); });
  await p.waitForTimeout(300);
  const bt = p.locator(`[data-action="res-visao"][data-v="${v}"]`).first();
  if ((await bt.getAttribute("aria-pressed")) !== "true") await bt.click();
  await p.waitForTimeout(400);
}
async function semear(p) {
  return p.evaluate(async (material) => {
    const st = window.app.store;
    for (const r of [...st.get().resumos]) st.removerResumo(r.id);
    for (const c of [...(st.get().cadernos || [])]) if (!c.entrada) st.removerCaderno(c.id);
    const c = st.addCaderno("Direito Civil (sintético)", null);
    const top = (st.get().topicos || [])[0] || null;
    const disc = (st.get().disciplinas || [])[0] || null;
    const semVinc = st.addResumo({ titulo: "Página sem vínculo", cadernoId: c.id, conteudoHTML: "<p>Sem tópico e sem disciplina.</p>" });
    const comTop = top ? st.addResumo({ titulo: "Página com tópico", cadernoId: c.id, topicoId: top.id, conteudoHTML: "<p>Com tópico.</p>" }) : null;
    const comDisc = disc ? st.addResumo({ titulo: "Página com disciplina", cadernoId: c.id, disciplinaId: disc.id, conteudoHTML: "<p>Só com disciplina.</p>" }) : null;
    // disciplina real cujo nome é literalmente «Sem disciplina»: o selo tem de aparecer
    const discHom = st.addDisciplina("Sem disciplina");
    const comDiscHom = st.addResumo({ titulo: "Página com disciplina homônima", cadernoId: c.id, disciplinaId: discHom.id, conteudoHTML: "<p>Disciplina chamada Sem disciplina.</p>" });
    const destino = st.addResumo({ titulo: "Destino da colagem", cadernoId: c.id, conteudoHTML: "<p><br></p>" });
    st.setConfig({ iaProvider: "gemini", iaKey: "chave-ficticia-teste" });
    const r = await st.gerarResumoDeEscopo({ modo: "material", texto: material, contexto: "Direito Civil", fonte: { titulo: "Material sintético" }, resumoOpts: { profundidade: "equilibrado" } });
    st.setConfig({ iaProvider: "offline", iaKey: "" });
    if (r) st.moverResumoParaCaderno(r.id, c.id);
    localStorage.setItem("mentor_caderno_abertos_v1", JSON.stringify([c.id]));
    return { gerado: r && r.id, destino: destino.id, semVinc: semVinc.id, comTop: comTop && comTop.id, comDisc: comDisc && comDisc.id, nomeDisc: disc && disc.nome, comDiscHom: comDiscHom.id };
  }, MATERIAL);
}
// contraste WCAG de cada <mark> e Destaque dentro de um contêiner (fundo efetivo composto)
const contrastes = (p, sel) => p.evaluate((rs) => {
  const raiz = document.querySelector(rs); if (!raiz) return null;
  const pr = (s) => { const m = (s.match(/[\d.]+/g) || []).map(Number); return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
  const L = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const fundo = (el) => { const cs = []; for (let x = el; x; x = x.parentElement) { const b = pr(getComputedStyle(x).backgroundColor); if (b.a > 0) cs.push(b); if (b.a === 1) break; } let base = { r: 255, g: 255, b: 255 }; for (const c of cs.reverse()) base = { r: c.r * c.a + base.r * (1 - c.a), g: c.g * c.a + base.g * (1 - c.a), b: c.b * c.a + base.b * (1 - c.a) }; return base; };
  return [...raiz.querySelectorAll("mark, blockquote.rt-callout, [class*='rt-tx-']")].map((el) => { const a = L(pr(getComputedStyle(el).color)), b = L(fundo(el)); return { el: el.tagName.toLowerCase() + "." + el.className, c: +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2) }; });
}, sel);
const estrutura = (p, html) => p.evaluate((h) => {
  const d = document.createElement("div"); d.innerHTML = h;
  const sec = []; let n = 0;
  for (const el of d.querySelectorAll("h3, mark")) { if (el.tagName === "H3") { sec.push(n); n = 0; } else n++; }
  sec.push(n);
  return { blocos: [...d.children].map((x) => x.tagName.toLowerCase() + (x.className ? "." + x.className : "")), grifos: sec, classes: [...new Set([...d.querySelectorAll("[class]")].flatMap((x) => [...x.classList]))].sort() };
}, html);

async function rodada(w, h) {
  const T0 = String(w);
  const { ctx, p } = await sessao(w, h);
  const s = await semear(p);
  ok(`[${T0}] geração pelo store cria a página (IA simulada)`, !!s.gerado, JSON.stringify(s));

  // 5 e 6: sanitize e previaTexto no navegador (precisam do DOM).
  const u = await p.evaluate(async (fix) => {
    const { limparHTMLResumo } = await import("/src/ia-provider.js");
    const { sanitize, previaTexto } = await import("/src/screens/resumos.js");
    const san = sanitize(limparHTMLResumo(fix));
    const d = document.createElement("div"); d.innerHTML = san;
    const classes = [...new Set([...d.querySelectorAll("[class]")].flatMap((x) => [...x.classList]))].sort();
    // previaTexto da main (cópia literal), para comparar a saída padrão
    const antiga = (html) => { const t = document.createElement("template"); t.innerHTML = String(html || "").replace(/<\/(p|h[1-6]|li|div|blockquote|summary|tr|td|th|pre)>|<br\s*\/?>/gi, (m) => m + " "); return (t.content.textContent || "").replace(/\s+/g, " ").trim(); };
    const casos = [san, "<h3>Conceito</h3><p>A prescrição</p>", "<p>· começa com ponto</p><h4>Fim</h4>", "<h3></h3><h3>Dois</h3><p>x</p>", ""];
    return { classes, style: d.querySelectorAll("[style]").length, padraoIgual: casos.every((c) => previaTexto(c) === antiga(c)), separada: previaTexto("<h3>Cláusula penal</h3><p>A cláusula penal é…</p>", { separarTitulos: true }), duplos: previaTexto("<h3></h3><h3>Dois</h3><p>x</p><h4>Fim</h4>", { separarTitulos: true }) };
  }, SAIDA_IA);
  ok(`[${T0}] 5 sanitize(limparHTMLResumo): só rt-mk-amarelo, rt-callout e rt-tabela; nenhum style`, u.classes.every((c) => ["rt-mk-amarelo", "rt-callout", "rt-tabela"].includes(c)) && u.style === 0, JSON.stringify(u.classes));
  ok(`[${T0}] 6 previaTexto sem a opção = saída da main (5 entradas)`, u.padraoIgual);
  ok(`[${T0}] 6 previaTexto com separarTitulos: «Cláusula penal · A cláusula penal é…»`, u.separada === "Cláusula penal · A cláusula penal é…", u.separada);
  ok(`[${T0}] 6 sem « · » repetido nem no fim`, u.duplos === "Dois · x Fim", u.duplos);

  for (const t of ["claro", "escuro"]) {
    const T = `[${T0} ${t}]`;
    await tema(p, t);
    await visao(p, "lista");
    const item = `.resumo-item[data-foco-id="${s.gerado}"]`;
    // 6 (na tela): prévia com separador
    const prev = await p.locator(item + " .resumo-previa").textContent();
    ok(`${T} 6 prévia do cartão começa por «Cláusula penal · »`, prev.startsWith("Cláusula penal · A cláusula penal"), prev.slice(0, 60));
    // 10: «⋯»
    const m = await p.evaluate((sel) => {
      const c = document.querySelector(sel), head = c.querySelector(".resumo-head"), ac = c.querySelector(".resumo-acoes"), data = [...head.querySelectorAll(".muted.small")].pop();
      const a = ac.getBoundingClientRect(), hd = head.getBoundingClientRect(), cr = c.getBoundingClientRect(), dr = data.getBoundingClientRect();
      return { dentroDoHead: head.contains(ac), pos: getComputedStyle(ac).position, mesmaLinhaDaData: Math.abs((a.top + a.bottom) / 2 - (dr.top + dr.bottom) / 2) < 14, cantoDireito: cr.right - a.right < 24 && a.top - cr.top < 24, abaixoDoHead: a.top >= hd.bottom - 1 };
    }, item);
    if (w > 560) ok(`${T} 10 «⋯» na linha do cabeçalho, junto da data`, m.dentroDoHead && m.mesmaLinhaDaData && !m.abaixoDoHead, JSON.stringify(m));
    else ok(`${T} 10 «⋯» no canto do cartão (celular)`, m.pos === "absolute" && m.cantoDireito, JSON.stringify(m));
    await p.locator(item + " .resumo-menu > summary").click();
    ok(`${T} 10 o menu abre`, await p.locator(item + " .resumo-menu-pop").isVisible());
    const pop = await p.evaluate((sel) => { const r = document.querySelector(sel + " .resumo-menu-pop").getBoundingClientRect(); const c = (document.getElementById("content") || document.body).getBoundingClientRect(); return { esq: Math.round(r.left), dir: Math.round(r.right), topo: Math.round(r.top), base: Math.round(r.bottom), vw: innerWidth, vh: innerHeight, cTopo: Math.round(c.top) }; }, item);
    ok(`${T} 10 menu aberto inteiro dentro da tela`, pop.esq >= 0 && pop.dir <= pop.vw && pop.topo >= pop.cTopo && pop.base <= pop.vh, JSON.stringify(pop));
    await p.locator(item + " .resumo-menu > summary").click();
    // 10b: selos de vínculo
    const sel = await p.evaluate((ids) => {
      const tag = (id) => { const c = document.querySelector(`.resumo-item[data-foco-id="${id}"]`); if (!c) return "ausente"; const t = c.querySelector(".tag-topico"); return t ? `${t.tagName.toLowerCase()}:${t.textContent.trim()}` : "nenhum"; };
      return { comDiscHom: tag(ids.comDiscHom), semVinc: tag(ids.semVinc), comTop: ids.comTop ? tag(ids.comTop) : "sem tópico na semeadura", comDisc: ids.comDisc ? tag(ids.comDisc) : "sem disciplina na semeadura", gerado: tag(ids.gerado) };
    }, s);
    ok(`${T} 10b sem tópico nem disciplina: nenhum selo de vínculo`, sel.semVinc === "nenhum" && sel.gerado === "nenhum", JSON.stringify(sel));
    ok(`${T} 10b com tópico: botão do tópico`, sel.comTop.startsWith("button:"), sel.comTop);
    ok(`${T} 10b só com disciplina: o nome dela`, sel.comDisc === `span:${s.nomeDisc}`, sel.comDisc);
    ok(`${T} 10b disciplina real chamada «Sem disciplina»: o selo aparece`, sel.comDiscHom === "span:Sem disciplina", sel.comDiscHom);
    // 7: prévia some com o item aberto e volta ao fechar
    await p.locator(item + " .resumo-leia > summary").click();
    await p.waitForTimeout(200);
    const aberto = await p.evaluate((sel) => { const pr = document.querySelector(sel + " .resumo-previa"); return { previaVisivel: pr.getBoundingClientRect().height > 0, corpo: !!document.querySelector(sel + " .resumo-leia[open] .resumo-corpo") }; }, item);
    ok(`${T} 7 com «Ler resumo» aberto, a prévia some`, aberto.corpo && !aberto.previaVisivel, JSON.stringify(aberto));
    // 8: contraste na lista aberta
    const cl = await contrastes(p, item + " .resumo-corpo");
    ok(`${T} 8 contraste ≥ 4,5:1 nos destaques da lista aberta`, cl.length >= 3 && cl.every((x) => x.c >= 4.5), JSON.stringify(cl));
    ok(`${T} 2 conteúdo gerado sem texto colorido nem grifo de outra cor`, !cl.some((x) => /rt-tx-|rt-mk-(?!amarelo)/.test(x.el)), JSON.stringify(cl));
    // 9: cópia real da lista
    await p.evaluate((sel) => { const c = document.querySelector(sel + " .resumo-corpo"); const r = document.createRange(); r.selectNodeContents(c); const g = getSelection(); g.removeAllRanges(); g.addRange(r); }, item);
    await p.keyboard.press("Control+c");
    await p.evaluate(() => getSelection().removeAllRanges());
    await p.locator(item + " .resumo-leia > summary").click();
    await p.waitForTimeout(200);
    ok(`${T} 7 ao fechar, a prévia volta`, await p.evaluate((sel) => document.querySelector(sel + " .resumo-previa").getBoundingClientRect().height > 0, item));
    // 8: página gerada no Caderno
    await p.evaluate(async (id) => { (await import("/src/screens/caderno.js")).abrirPaginaNoCaderno(id); }, s.gerado);
    await visao(p, "caderno");
    await p.waitForSelector("[data-cad-editor]");
    const cc = await contrastes(p, "[data-cad-editor]");
    ok(`${T} 8 contraste ≥ 4,5:1 na página do Caderno`, cc.length >= 3 && cc.every((x) => x.c >= 4.5), JSON.stringify(cc));
    // 9: colar no destino
    await p.evaluate(async (id) => { (await import("/src/screens/caderno.js")).abrirPaginaNoCaderno(id); window.app.navigate("hoje"); window.app.navigate("resumos"); }, s.destino);
    await p.waitForSelector("[data-cad-editor]");
    await p.waitForTimeout(300);
    await p.evaluate(() => { const e = document.querySelector("[data-cad-editor]"); e.innerHTML = "<p><br></p>"; e.focus(); const r = document.createRange(); r.selectNodeContents(e.querySelector("p")); r.collapse(true); const g = getSelection(); g.removeAllRanges(); g.addRange(r); });
    await p.keyboard.press("Control+v");
    await p.waitForTimeout(400);
    const colado = await p.evaluate(() => document.querySelector("[data-cad-editor]").innerHTML);
    const origem = await p.evaluate((id) => window.app.store.get().resumos.find((r) => r.id === id).conteudoHTML, s.gerado);
    const eo = await estrutura(p, origem), ec = await estrutura(p, colado);
    ok(`${T} 9 colagem lista → Caderno: blocos iguais`, JSON.stringify(eo.blocos) === JSON.stringify(ec.blocos), JSON.stringify({ eo: eo.blocos, ec: ec.blocos }));
    ok(`${T} 9 colagem: grifos por seção iguais`, JSON.stringify(eo.grifos) === JSON.stringify(ec.grifos), JSON.stringify({ eo: eo.grifos, ec: ec.grifos }));
    ok(`${T} 9 colagem: classes iguais`, JSON.stringify(eo.classes) === JSON.stringify(ec.classes), JSON.stringify({ eo: eo.classes, ec: ec.classes }));
    const cp = await contrastes(p, "[data-cad-editor]");
    ok(`${T} 8 contraste ≥ 4,5:1 no colado`, cp.length >= 3 && cp.every((x) => x.c >= 4.5), JSON.stringify(cp));
    await p.evaluate(() => { const e = document.querySelector("[data-cad-editor]"); e.innerHTML = "<p><br></p>"; e.dispatchEvent(new Event("input", { bubbles: true })); });
    await p.waitForTimeout(900);
  }
  await ctx.close();
}

await rodada(1366, 860);
await rodada(390, 844);
ok("11 nenhum erro de página", errosPag.length === 0, errosPag.join(" | "));
ok("11 nenhuma requisição externa (fora a IA simulada, respondida localmente)", externos.length === 0, [...new Set(externos)].join(", "));
console.log(`      chamadas à IA simulada: ${chamadasIA.length}`);
const f = res.filter((x) => !x.ok).length;
console.log(`\n${res.length - f} OK · ${f} FALHA`);
process.exit(f ? 1 : 0);

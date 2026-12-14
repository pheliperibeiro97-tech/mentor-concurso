// E2E Etapa 1B — cor do texto e grifo de ponta a ponta, contraste no escuro e colagem fiel.
// Cobre os critérios de aceite do pacote da 1B: D10 (contraste logo após aplicar), D7 (cor + grifo
// sobrevivem a salvar/reabrir), D8 (cursor no início/meio/fim após «Cor padrão»/«Sem grifo»),
// D8/D9 (remoção em seleção inteira, parcial, atravessando trechos e aninhada), Undo/Redo de um
// passo, nenhum U+200B salvo/reaberto/copiado, colagem interna fiel (D17–D19) e colagem externa
// com fixtures SINTÉTICAS (não provam compatibilidade com Word/Docs reais), mais preservação de
// <a href>, <code>, <sub>, <sup> e <b>. Nos dois temas.
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";

const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";

let certos = 0, falhas = 0;
const ok = (nome, cond, det = "") => {
  if (cond) { certos++; console.log(`OK    ${nome}${det ? " · " + det : ""}`); }
  else { falhas++; console.log(`FALHA ${nome}${det ? " · " + det : ""}`); }
};

const ctx = await abrirPerfil("e2e-1b-", {
  ...(CANAL === "chromium" ? {} : { channel: CANAL }),
  headless: true,
  serviceWorkers: "block",
  viewport: { width: 1366, height: 860 },
});
await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: APP });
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

const ORIGEM = `<h3>Cláusula penal</h3><p>A <mark class="rt-mk-amarelo">multa compensatória</mark> substitui as perdas e danos; a <span class="rt-tx-vermelho">moratória</span> se soma a elas.</p>`
  + `<blockquote class="rt-callout"><b>Atenção:</b> o juiz reduz a multa manifestamente excessiva.</blockquote>`
  + `<ul class="rt-check"><li class="rt-ok">Ler o art. 408</li><li>Revisar o art. 413</li></ul>`;
await p.evaluate((ORIGEM) => {
  const st = window.app.store;
  for (const r of [...st.get().resumos]) st.removerResumo(r.id);
  st.addResumo({ titulo: "Cores 1B", conteudoHTML: "<p>x</p>" });
  st.addResumo({ titulo: "Origem 1B", conteudoHTML: ORIGEM });
  st.addResumo({ titulo: "Destino 1B", conteudoHTML: "<p><br></p>" });
  window.app.navigate("resumos");
}, ORIGEM);
await p.waitForSelector(".cad-app");

const ed = p.locator("[data-cad-editor]");
async function abrir(titulo) {
  const voltar = p.locator('.cad-voltar[data-action="cad-fechar"]');
  if (await voltar.isVisible().catch(() => false)) { await voltar.click(); await p.waitForTimeout(250); }
  for (const b of await p.locator('.cad-seta[aria-expanded="false"]').all()) await b.click().catch(() => {});
  const no = p.locator(".cad-no-pag", { hasText: titulo }).first();
  if (!(await no.isVisible().catch(() => false))) { const sem = p.locator(".cad-no-nome", { hasText: "Sem caderno" }); if (await sem.count()) await sem.first().click(); await p.waitForTimeout(200); }
  await no.click();
  await p.waitForSelector("[data-cad-editor]");
  await p.waitForTimeout(250);
}
async function tema(t) { await p.evaluate((x) => { window.app.store.setConfig({ tema: x }); window.app.refresh(); }, t); await p.waitForTimeout(300); }
const definir = (h) => ed.evaluate((e, h) => { e.innerHTML = h; e.focus(); }, h);
const html = () => ed.evaluate((e) => e.innerHTML);
const salvo = (t) => p.evaluate((x) => (window.app.store.get().resumos.find((r) => r.titulo === x) || {}).conteudoHTML || "", t);
const barra = (cmd, val = null) => p.locator(`.rt-toolbar [data-rt="${cmd}"]${val != null ? `[data-val="${val}"]` : ""}`).dispatchEvent("mousedown");
// seleciona `len` caracteres a partir do caractere `de` do texto `alvo` (de = 0 → início)
const selecionar = (alvo, de = 0, len = null) => ed.evaluate((e, [alvo, de, len]) => {
  const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); const nos = []; let n, txt = "";
  while ((n = w.nextNode())) { nos.push([n, txt.length]); txt += n.nodeValue; }
  const i0 = txt.indexOf(alvo); if (i0 < 0) return false;
  const a = i0 + de, b = a + (len == null ? alvo.length - de : len);
  const pos = (k, fim) => { for (const [no, ini] of nos) if (k < ini + no.length || (fim && k === ini + no.length)) return [no, k - ini]; const [u, i] = nos[nos.length - 1]; return [u, u.length]; };
  const [sa, oa] = pos(a, false), [sb, ob] = b === a ? [sa, oa] : pos(b, true); // seleção vazia = cursor no mesmo ponto
  const r = document.createRange(); r.setStart(sa, oa); r.setEnd(sb, ob);
  e.focus(); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return true;
}, [alvo, de, len]);
const cursor = (alvo, off) => selecionar(alvo, off, 0);
// ancestrais rt-tx/rt-mk/b de um texto digitado
const estiloDe = (txt) => ed.evaluate((e, txt) => {
  const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) if (n.nodeValue.includes(txt)) {
    const out = { tx: null, mk: null, b: false };
    for (let x = n.parentElement; x && x !== e; x = x.parentElement) {
      const c = [...x.classList];
      out.tx ||= c.find((k) => k.startsWith("rt-tx-")) || null;
      out.mk ||= c.find((k) => k.startsWith("rt-mk-")) || null;
      if (x.tagName === "B" || x.tagName === "STRONG") out.b = true;
    }
    return out;
  }
  return null;
}, txt);
const contraste = (txt) => ed.evaluate((e, alvo) => {
  const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n, el = null;
  while ((n = w.nextNode())) if (n.nodeValue.includes(alvo)) { el = n.parentElement; break; }
  if (!el) return null;
  const p = (s) => { const m = (s.match(/[\d.]+/g) || []).map(Number); return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
  const camadas = []; for (let x = el; x; x = x.parentElement) { const b = p(getComputedStyle(x).backgroundColor); if (b.a > 0) camadas.push(b); if (b.a === 1) break; }
  let base = { r: 255, g: 255, b: 255 };
  for (const c of camadas.reverse()) base = { r: c.r * c.a + base.r * (1 - c.a), g: c.g * c.a + base.g * (1 - c.a), b: c.b * c.a + base.b * (1 - c.a) };
  const L = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const a = L(p(getComputedStyle(el).color)), b = L(base);
  return { tag: el.tagName.toLowerCase() + "." + el.className, contraste: +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2) };
}, txt);
const semSel = () => ed.evaluate(() => getSelection().removeAllRanges());
// resumo estrutural: blocos e trechos coloridos
const estrutura = (h) => p.evaluate((h) => {
  const d = document.createElement("div"); d.innerHTML = h;
  return JSON.stringify({
    blocos: [...d.children].map((x) => x.tagName.toLowerCase() + (x.className ? "." + x.className : "") + (x.tagName === "UL" ? `[${[...x.children].map((li) => "li" + (li.className ? "." + li.className : "")).join(",")}]` : "")),
    trechos: [...d.querySelectorAll("[class*='rt-tx-'], [class*='rt-mk-']")].map((x) => `${x.tagName.toLowerCase()}.${x.className}: ${x.textContent.trim()}`),
  });
}, h);
const ESTR_ORIGEM = await estrutura(ORIGEM);
const TXT = "<p>A cláusula penal tem natureza acessória e segue a obrigação principal.</p>";

for (const t of ["claro", "escuro"]) {
  await tema(t);
  await p.setViewportSize({ width: 1366, height: 860 });
  await abrir("Cores 1B");

  // 1. D10 — contraste logo após aplicar cada grifo, sem salvar
  for (const g of ["amarelo", "verde", "azul", "rosa"]) {
    await definir(TXT); await selecionar("natureza acessória"); await barra("marca", g); await semSel();
    const c = await contraste("natureza acessória");
    ok(`[${t}] D10 grifo ${g} recém-aplicado: classe na hora e contraste ≥ 4,5:1`, c && c.tag === `mark.rt-mk-${g}` && c.contraste >= 4.5, JSON.stringify(c));
  }

  // 1b. D20 — texto colorido com grifo: as 16 combinações, nas duas estruturas (cor por fora e grifo por fora), ≥ 4,5:1
  {
    const TX = ["vermelho", "azul", "verde", "roxo"], MK = ["amarelo", "verde", "azul", "rosa"];
    let h = ""; for (const tx of TX) for (const mk of MK) h += `<p><span class="rt-tx-${tx}"><mark class="rt-mk-${mk}">cf ${tx} ${mk}</mark></span> <mark class="rt-mk-${mk}"><span class="rt-tx-${tx}">gf ${tx} ${mk}</span></mark></p>`;
    await definir(h);
    const medidas = [];
    for (const tx of TX) for (const mk of MK) for (const pre of ["cf", "gf"]) { const c = await contraste(`${pre} ${tx} ${mk}`); medidas.push([`${pre} ${tx}/${mk}`, c.contraste]); }
    const pior = medidas.reduce((a, b) => (b[1] < a[1] ? b : a));
    console.log(`  [${t}] D20 medições: ` + medidas.map((m) => `${m[0]}=${m[1]}`).join(" · "));
    ok(`[${t}] D20 cor + grifo: as 32 medições (16 combinações × 2 estruturas) ≥ 4,5:1`, medidas.every((m) => m[1] >= 4.5), `pior ${pior[0]} ${pior[1]}:1`);
  }

  // 2. D7 — negrito + vermelho + amarelo, troca para azul, salva e reabre
  await definir(TXT); await selecionar("obrigação principal"); await barra("bold"); await barra("cor", "vermelho"); await barra("marca", "amarelo");
  await selecionar("obrigação principal"); await barra("cor", "azul");
  await p.waitForTimeout(1300);
  await abrir("Destino 1B"); await abrir("Cores 1B");
  {
    const sv = await salvo("Cores 1B"), re = await html(), est = await estiloDe("obrigação principal");
    const nTx = await ed.evaluate((e) => [...e.querySelectorAll("[class*='rt-tx-']")].filter((x) => x.textContent.includes("obrigação")).length);
    ok(`[${t}] D7 salvo e reaberto com <b>, rt-tx-azul e rt-mk-amarelo, sem rt-tx-vermelho, 1 span de cor`,
      /<b>/.test(sv) && /rt-tx-azul/.test(sv) && /rt-mk-amarelo/.test(sv) && !/rt-tx-vermelho/.test(sv) && est && est.b && est.tx === "rt-tx-azul" && est.mk === "rt-mk-amarelo" && nTx === 1, `salvo: ${sv} | reaberto: ${re}`);
  }

  // 3. D8 — cursor colapsado (início, meio, fim) em trechos com cor+grifo, só cor e só grifo
  const CASOS = [
    ["cor+grifo, Cor padrão", ["vermelho", "amarelo"], "cor", { tx: null, mk: "rt-mk-amarelo" }],
    ["cor+grifo, Sem grifo", ["vermelho", "amarelo"], "marca", { tx: "rt-tx-vermelho", mk: null }],
    ["só cor, Cor padrão", ["vermelho", null], "cor", { tx: null, mk: null }],
    ["só grifo, Sem grifo", [null, "amarelo"], "marca", { tx: null, mk: null }],
  ];
  for (const [nome, [cor, mk], neutro, esp] of CASOS) {
    for (const [pos, off] of [["início", 0], ["meio", 8], ["fim", "natureza acessória".length]]) {
      await definir(TXT); await selecionar("natureza acessória");
      if (cor) await barra("cor", cor);
      if (mk) await barra("marca", mk);
      await cursor("natureza acessória", off);
      await barra(neutro, "");
      await p.keyboard.type("QQ");
      const e = await estiloDe("QQ");
      const resto = await estiloDe(off === 0 ? "acessória" : "natureza");
      const restoOk = resto && resto.tx === (cor ? "rt-tx-" + cor : null) && resto.mk === (mk ? "rt-mk-" + mk : null);
      ok(`[${t}] D8 ${nome}, cursor no ${pos}: texto novo sem o atributo removido; o trecho original intacto`,
        e && e.tx === esp.tx && e.mk === esp.mk && restoOk && !(await html()).includes("​"), JSON.stringify({ novo: e, trecho: resto, html: await html() }));
    }
  }

  // 4. D8/D9 — remoção em seleção: inteira, metade inicial, metade final, meio, dois trechos, aninhado
  const SEL = [
    ["(a) trecho inteiro", () => selecionar("natureza acessória"), { dentro: "natureza", fora: null }],
    ["(b) metade inicial", () => selecionar("natureza acessória", 0, 8), { dentro: "natureza", fora: "acessória" }],
    ["(c) metade final", () => selecionar("natureza acessória", 9), { dentro: "acessória", fora: "natureza" }],
    ["(d) meio", () => selecionar("natureza acessória", 3, 10), { dentro: "ureza ace", fora: "nat" }],
  ];
  for (const tipo of ["cor", "marca"]) {
    for (const [nome, sel, { dentro, fora }] of SEL) {
      await definir(`<p>A cláusula penal tem <b><span class="rt-fs-g"><a href="https://exemplo.com/">natureza acessória</a></span></b> e segue.</p>`);
      await selecionar("natureza acessória"); await barra("cor", "vermelho"); await barra("marca", "amarelo");
      await sel(); await barra(tipo, "");
      const h = await html();
      const d = await estiloDe(dentro), f = fora ? await estiloDe(fora) : null;
      const k = tipo === "cor" ? "tx" : "mk", outro = tipo === "cor" ? "mk" : "tx";
      const preserva = /<b>/.test(h) && /rt-fs-g/.test(h) && /href="https:\/\/exemplo.com\/"/.test(h);
      ok(`[${t}] D9 tirar ${tipo === "cor" ? "cor" : "grifo"} ${nome}: some só na seleção; negrito, tamanho e link ficam`,
        d && d[k] === null && d[outro] !== null && d.b && (!f || (f[k] !== null && f[outro] !== null)) && preserva, h);
    }
    // (e) seleção que atravessa dois trechos de cores/grifos diferentes
    await definir(`<p>um <span class="rt-tx-vermelho"><mark class="rt-mk-verde">alfa beta</mark></span> meio <span class="rt-tx-azul"><mark class="rt-mk-rosa">gama delta</mark></span> fim</p>`);
    await ed.evaluate((e) => { const a = e.querySelectorAll("mark")[0].firstChild, b = e.querySelectorAll("mark")[1].firstChild; const r = document.createRange(); r.setStart(a, 5); r.setEnd(b, 4); e.focus(); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
    await barra(tipo, "");
    {
      const k = tipo === "cor" ? "tx" : "mk";
      const alfa = await estiloDe("alfa"), beta = await estiloDe("beta"), gama = await estiloDe("gama"), delta = await estiloDe("delta");
      ok(`[${t}] D9 tirar ${tipo === "cor" ? "cor" : "grifo"} (e) atravessando dois trechos: só «beta … gama» perdem`,
        alfa[k] && !beta[k] && !gama[k] && delta[k], JSON.stringify({ alfa, beta, gama, delta }));
    }
    // (f) aninhado <b><mark><span>
    await definir(`<p>x <b><mark class="rt-mk-amarelo"><span class="rt-tx-roxo">aninhado aqui</span></mark></b> y</p>`);
    await selecionar("aninhado aqui", 0, 8); await barra(tipo, "");
    {
      const k = tipo === "cor" ? "tx" : "mk", outro = tipo === "cor" ? "mk" : "tx";
      const a = await estiloDe("aninhado"), b = await estiloDe("aqui");
      ok(`[${t}] D9 tirar ${tipo === "cor" ? "cor" : "grifo"} (f) aninhado: «aninhado» perde, «aqui» mantém; negrito fica`,
        a && !a[k] && a[outro] && a.b && b[k] && b[outro] && b.b, await html());
    }
  }

  // 5. Undo/Redo: cada aplicação ou remoção é um passo
  for (const [nome, acao] of [["aplicar grifo", () => barra("marca", "verde")], ["tirar cor", () => barra("cor", "")]]) {
    await definir(`<p>texto <span class="rt-tx-vermelho">colorido</span> fim</p>`);
    await p.keyboard.press("End"); await p.waitForTimeout(600);
    await selecionar("colorido");
    const h0 = await html(); await acao(); const h1 = await html();
    await p.keyboard.press("Control+z"); const hz = await html();
    await p.keyboard.press("Control+y"); const hy = await html();
    ok(`[${t}] Undo/Redo (${nome}): Ctrl+Z volta idêntico e Ctrl+Y refaz idêntico`, h0 !== h1 && hz === h0 && hy === h1, JSON.stringify({ h0, h1, hz, hy }));
  }

  // 6. Nenhum U+200B salvo, reaberto ou copiado
  await definir(`<p>antes <span class="rt-tx-vermelho">vermelho</span> depois</p>`);
  await cursor("vermelho", 4); await barra("cor", "");
  const comZ = (await html()).includes("​");
  await p.waitForTimeout(1300);
  const sv = await salvo("Cores 1B");
  await ed.evaluate((e) => { e.focus(); const r = document.createRange(); r.selectNodeContents(e); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
  await p.keyboard.press("Control+c");
  const clip = await p.evaluate(async () => { const it = await navigator.clipboard.read(); const o = {}; for (const i of it) for (const ty of i.types) o[ty] = await (await i.getType(ty)).text(); return o; });
  await abrir("Destino 1B"); await abrir("Cores 1B");
  const re = await html();
  ok(`[${t}] U+200B: existe no editor logo após «Cor padrão», some no salvo, no reaberto e na cópia (html e texto)`,
    comZ && !sv.includes("​") && !re.includes("​") && !(clip["text/html"] || "").includes("​") && !(clip["text/plain"] || "x​").includes("​"),
    JSON.stringify({ comZ, salvo: sv, reaberto: re, clip }));

  // 7. Colagem interna (Ctrl+C / Ctrl+V reais), 1366 e 390, também após salvar e reabrir
  for (const vw of [1366, 390]) {
    await p.setViewportSize({ width: vw, height: vw === 1366 ? 860 : 844 });
    await abrir("Origem 1B");
    await ed.evaluate((e) => { e.focus(); const r = document.createRange(); r.selectNodeContents(e); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
    await p.keyboard.press("Control+c");
    await abrir("Destino 1B"); await definir("<p><br></p>");
    await ed.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e.querySelector("p")); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
    await p.keyboard.press("Control+v"); await p.waitForTimeout(1300);
    const colado = await estrutura(await html());
    await abrir("Origem 1B"); await abrir("Destino 1B");
    const reaberto = await estrutura(await html());
    ok(`[${t}] ${vw}px colagem interna fiel (blocos e trechos iguais à origem), também após salvar e reabrir`, colado === ESTR_ORIGEM && reaberto === ESTR_ORIGEM, `origem ${ESTR_ORIGEM} | colado ${colado} | reaberto ${reaberto}`);
  }
  await p.setViewportSize({ width: 1366, height: 860 });

  // 8 e 9. Colagem externa — FIXTURES SINTÉTICAS (evento paste com DataTransfer)
  await abrir("Destino 1B");
  const colar = async (h) => {
    await definir("<p><br></p>");
    await ed.evaluate((e, h) => { const r = document.createRange(); r.selectNodeContents(e.querySelector("p")); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); const dt = new DataTransfer(); dt.setData("text/html", h); dt.setData("text/plain", h.replace(/<[^>]+>/g, "")); e.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })); }, h);
    await p.waitForTimeout(150);
    return html();
  };
  {
    const h = await colar(`<p>Texto <span style="background-color: rgba(250, 204, 21, 0.32); color: rgb(233, 238, 232)">grifo do escuro</span> e <span style="color: rgb(248, 113, 113)">vermelho do escuro</span>.</p>`);
    const a = await estiloDe("grifo do escuro"), b = await estiloDe("vermelho do escuro");
    ok(`[${t}] F1 (sintética) grifo do escuro → rt-mk-amarelo; vermelho do escuro → rt-tx-vermelho`, a.mk === "rt-mk-amarelo" && !a.tx && b.tx === "rt-tx-vermelho", h);
  }
  {
    const h = await colar(`<p><span style="color: #f97316">laranja</span>, <span style="background-color: #22d3ee">fundo ciano</span>, <font color="#808080">cinza</font>, <span style="color: rgb(20, 20, 20)">quase preto</span>.</p>`);
    ok(`[${t}] F2 (sintética) fora da paleta: 0 rt-tx e 0 rt-mk (laranja não vira vermelho)`, !/rt-tx-|rt-mk-/.test(h) && /laranja/.test(h), h);
  }
  {
    const h = await colar(`<p class="MsoNormal"><span style="color:#FF0000;mso-highlight:yellow;background:yellow">Word vermelho grifado</span> e <b><span style="color:#0070C0">azul Word em negrito</span></b></p>`);
    const a = await estiloDe("Word vermelho grifado"), b = await estiloDe("azul Word em negrito");
    ok(`[${t}] F3 (sintética) Word: vermelho + amarelo reconhecidos; azul dentro de <b>`, a.tx === "rt-tx-vermelho" && a.mk === "rt-mk-amarelo" && b.b && b.tx === "rt-tx-azul", h);
  }
  {
    const h = await colar(`<p><a href="https://exemplo.com/x" style="color:#ef4444">link</a> <code style="background:#fff3a0">cod</code> H<sub style="color:#3b82f6">2</sub>O x<sup style="background:yellow">2</sup> <b style="color:#16a34a; background:#bbf7d0">neg</b></p>`);
    await p.waitForTimeout(1300);
    await abrir("Origem 1B"); await abrir("Destino 1B");
    const sv2 = await salvo("Destino 1B");
    const fica = (x) => /<a [^>]*href="https:\/\/exemplo.com\/x"[^>]*>/.test(x) && /<code>/.test(x) && /<sub>/.test(x) && /<sup>/.test(x) && /<b>/.test(x);
    const lk = await estiloDe("link"), sb = await estiloDe("neg");
    ok(`[${t}] Semântica: <a href>, <code>, <sub>, <sup> e <b> ficam ao colar e ao salvar; cores viram classe dentro deles`, fica(h) && fica(sv2) && lk.tx === "rt-tx-vermelho" && sb.b && sb.tx === "rt-tx-verde" && sb.mk === "rt-mk-verde", `colado ${h} | salvo ${sv2}`);
  }
}

ok("Sem erros de página (pageerror)", errosPag.length === 0, errosPag[0] || "");
console.log(`\n${certos} OK, ${falhas} FALHA`);
await ctx.close();
process.exit(falhas ? 1 : 0);

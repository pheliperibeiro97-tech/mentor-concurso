// Ponta a ponta (Frente 67: pendências antes da v0.36.0). node e2e-pendencias-67.mjs <saida>
// Sem IA real: a «IA» é uma rota local que responde ao pedido (nenhuma chamada sai da máquina; o resto da rede
// externa é abortado). Chave fictícia. Dados só sintéticos, gerados aqui.
//  E  D-66f (b)/D-67a: o espelho da banca vai no pedido e substitui o prévio; etiqueta «Corrigida pelo espelho
//     da banca» só nessa correção; registro antigo e correção sem espelho, sem etiqueta; aviso novo no campo.
//  K  D-67g: nota «também está no seu material» (singular e plural) abaixo do complemento, sem mexer no rótulo,
//     em 1366 e 390 nos dois temas; sobrevive à gravação; atributo forjado não passa; fora da impressão.
//  F  D-67h: aviso das formas com 4 marcadas, ausente com 3.
//  O  D-67i: colar vários blocos no fim de um parágrafo abre parágrafo novo (HTML e fórmula), sem <span> solto;
//     no meio do texto e com um bloco só, junta como antes; um passo de desfazer; cursor ao fim; chip e
//     bloco de fórmula preservados.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

const ESP_IA = { itens: [{ titulo: "Natureza", situacao: "ENFRENTADO", observacao: "ok" }, { titulo: "Redução", situacao: "PARCIAL", observacao: "falta o cumprimento parcial" }],
  mesoestrutura: "ok", microestrutura: "sem erros relevantes", nota: 7, veredito: "Bom", memoriaCalculo: "-", pontosFortes: ["Conceito."], comoMelhorar: ["Cumprimento parcial."] };
// P-67c: campos no estilo da C1 da Etapa B (título repetido em markdown, \\n literal) e da C2 (quebra real).
const CRU = { itens: [{ titulo: "Item 1 — Natureza acessória", situacao: "ENFRENTADO", observacao: "ok" }],
  mesoestrutura: "**2. Mesoestrutura (arquitetura textual)**\\n• Introdução: Conforme.\\n• Encadeamento: Conforme.\\n**3. Microestrutura (rigor gramatical)**\\nSem erros relevantes.",
  microestrutura: "**3. Microestrutura (rigor gramatical)**\nSem erros relevantes de ortografia.",
  nota: 7, veredito: "Bom", memoriaCalculo: "**4. Nota e memória de cálculo**\n• Item 1: 3,0 / 3,0.\n• Item 2: 2,0 / 3,0.", pontosFortes: ["Clareza."], comoMelhorar: ["Cite o art. 413."] };
const P67C = { id: "red_p67c", tipo: "discursiva", enunciado: "Enunciado P-67c.", texto: "Resposta P-67c.", data: "2026-12-09T14:00:00.000Z",
  correcao: { palavras: 2, paragrafos: 1, frases: 1, comIA: true, itensPct: 100, espelho: CRU, criterios: [], nota: "Correção de mérito pela IA (confira) + métricas estruturais.",
    feedbackIA: { texto: "**Itens do espelho**: você enfrentou **100%** deles.\n\n**Mesoestrutura (arquitetura textual)**\n" + CRU.mesoestrutura + "\n\n**Nota**: 7 · Bom\n" + CRU.memoriaCalculo, fontesWeb: [] } } };
const ANTIGA = { id: "red_antiga67", tipo: "discursiva", enunciado: "Enunciado antigo sem base.", texto: "Resposta antiga.", data: "2026-12-10T14:00:00.000Z",
  correcao: { palavras: 2, paragrafos: 1, frases: 1, comIA: true, itensPct: null, criterios: [], nota: "Correção de mérito pela IA (confira) + métricas estruturais.", feedbackIA: { texto: "Texto antigo.", fontesWeb: [] } } };
const FONTE = "Art. 399. O devedor em mora responde pela impossibilidade da prestação.\nArt. 412. O valor da cominação não pode exceder o da obrigação principal.\nArt. 413. A penalidade deve ser reduzida equitativamente pelo juiz.";
const PAG_K = "<h3>Cláusula penal</h3><p>O valor da pena não pode exceder o da obrigação principal (art. 412).</p>" +
  '<blockquote class="rt-complemento" data-artigos-fonte="413"><p><b>Contexto:</b> a redução é dever do juiz no cumprimento parcial (art. 413).</p></blockquote>' +
  '<blockquote class="rt-complemento rt-compl-fonte-varios" data-artigos-fonte="399 e 413"><p><b>Por quê:</b> a mora (art. 399) e a redução (art. 413) se combinam.</p></blockquote>' +
  '<blockquote class="rt-complemento"><p><b>Exemplo:</b> sem artigo da fonte.</p></blockquote>' +
  '<blockquote class="rt-complemento" data-artigos-fonte="1&quot; onclick=&quot;x"><p><b>Contexto:</b> atributo forjado.</p></blockquote>';

async function sessao(w, h, toque, ia) {
  const ctx = await abrirPerfil("e67-", { channel: CANAL, headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, ...(toque ? { hasTouch: true, isMobile: true } : {}) });
  const corpos = []; const rede = [];
  await ctx.route("**/*", (r) => {
    const u = r.request().url();
    if (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) return r.continue();
    if (ia && u.includes("generativelanguage.googleapis.com")) {
      const corpo = r.request().postData() || ""; corpos.push(corpo);
      const txt = /avaliando CADA item do ESPELHO/.test(corpo) ? JSON.stringify(ESP_IA) : "**Avaliação.** Texto livre sintético.";
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: txt }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } }) });
    }
    rede.push(new URL(u).hostname); return r.abort();
  });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2000); await popular(p);
  const ids = await p.evaluate(async ([antiga, fonte, pagK, ia, p67c]) => {
    const s = window.app.store; s.get().redacoes = [p67c, antiga];
    if (ia) s.get().config = { ...(s.get().config || {}), iaProvider: "gemini", iaKey: "chave-sintetica-67", iaModelo: "gemini-3.1-flash-lite" };
    for (const r of [...s.get().resumos]) s.removerResumo(r.id);
    const c = s.addCaderno("Obrigações 67 (sintético)", null);
    const doc = s.addDocumento({ titulo: "CC arts. 399-413 (sintético)", texto: fonte });
    const o = s.addResumo({ titulo: "Colagem 67", cadernoId: c.id, conteudoHTML: "<p>Anotações de fórmulas.</p>" });
    const k = s.addResumo({ titulo: "Complemento 67", cadernoId: c.id, conteudoHTML: pagK });
    localStorage.setItem("mentor_caderno_abertos_v1", JSON.stringify([c.id]));
    localStorage.setItem("mentor_resumos_visao", "caderno");
    await s.gravarAgora();
    return { o: o.id, k: k.id, doc: doc.id };
  }, [ANTIGA, FONTE, PAG_K, ia, P67C]);
  await p.reload(); await p.waitForTimeout(1800);
  return { ctx, p, erros, corpos, rede, ids };
}
const ir = async (p, rota) => { await p.evaluate((r) => { window.app.navigate("hoje"); window.app.navigate(r); }, rota); await p.waitForTimeout(600); };
const tema = async (p, t) => { await p.evaluate((x) => window.app.store.setConfig({ tema: x }), t); await p.waitForTimeout(300); };
async function abrirPagina(p, id) {
  await ir(p, "resumos");
  const aba = p.locator('[data-action="res-visao"][data-v="caderno"]');
  if (!(await p.locator(".cad-app").count()) && (await aba.count())) { await aba.first().click(); await p.waitForTimeout(300); }
  await p.waitForSelector(".cad-app");
  await p.evaluate((x) => document.querySelector(`.cad-no-pag[data-id="${x}"]`).click(), id);
  await p.waitForSelector("[data-cad-editor]"); await p.waitForTimeout(400);
}

// ---------------- E: correção pelo espelho da banca (1366 mouse e 390 toque) ----------------
for (const [w, h, toque] of [[1366, 860, false], [390, 844, true]]) {
  const { ctx, p, erros, corpos, rede } = await sessao(w, h, toque, true);
  const id = `${w}`;
  await ir(p, "correcao");
  await p.click(".cor-esp-usuario-campo > summary"); await p.waitForTimeout(200);
  const aviso = await p.evaluate(() => document.querySelector(".cor-esp-usuario-campo p")?.textContent.trim());
  ok(`E ${id}: aviso novo no campo`, aviso === "Se preenchido, a IA corrige por este espelho, no lugar do espelho gerado. Ela pode interpretá-lo de outro jeito: confira. Fica salvo com a correção.", aviso);
  const BANCA = "Padrão de resposta: 1. Natureza: pacto acessório (3 pontos). 2. Redução pelo juiz, art. 413 do CC (4 pontos).";
  await p.fill("#cor-esp-usuario", BANCA);
  await p.fill("#cor-enun", "Explique a cláusula penal e quando o juiz a reduz.");
  await p.fill("#cor-texto", "A cláusula penal é pacto acessório que prefixa as perdas e danos; o juiz a reduz quando excessiva.");
  const n0 = await p.evaluate(() => window.app.store.get().redacoes.length);
  await p.click('[data-action="corrigir"]');
  await p.waitForFunction((n) => window.app.store.get().redacoes.length === n + 1, n0, { timeout: 30000 });
  await p.waitForTimeout(800);
  const pedido = corpos.find((c) => /ESPELHO DA BANCA/.test(c)) || "";
  ok(`E ${id}: o pedido leva o espelho da banca (e não o prévio)`, /fornecido pelo candidato/.test(pedido) && /pacto acess/.test(pedido) && !/ESPELHO PR[ÉE]VIO/.test(pedido), `${corpos.length} pedido(s)`);
  const g = await p.evaluate(() => { const rs = window.app.store.get().redacoes; const r = rs[rs.length - 1]; return { base: r.correcao.espelhoBase, eu: !!r.espelhoUsuario, comIA: !!r.correcao.comIA }; });
  ok(`E ${id}: a correção grava espelhoBase = banca`, g.base === "banca" && g.eu && g.comIA, JSON.stringify(g));
  const tag = await p.evaluate(() => {
    const cards = [...document.querySelectorAll(".correcao-item")];
    const nova = cards.find((c) => /cláusula penal e quando/.test(c.textContent)), antiga = cards.find((c) => /Enunciado antigo sem base/.test(c.textContent));
    const t = nova?.querySelector(".cor-tag-banca"); const r = t?.getBoundingClientRect();
    return { nova: !!t && t.checkVisibility(), texto: t?.textContent.trim(), cabe: !!r && r.right <= document.documentElement.clientWidth && r.left >= 0, antiga: !!antiga?.querySelector(".cor-tag-banca"), total: document.querySelectorAll(".cor-tag-banca").length, transborda: document.documentElement.scrollWidth > document.documentElement.clientWidth };
  });
  ok(`E ${id}: etiqueta «Corrigida pelo espelho da banca» só na correção nova, visível e dentro da tela`, tag.nova && tag.texto === "Corrigida pelo espelho da banca" && tag.cabe && !tag.antiga && tag.total === 1 && !tag.transborda, JSON.stringify(tag));
  if (w === 390) for (const t of ["claro", "escuro"]) { await tema(p, t); await p.locator(".correcao-item").first().screenshot({ path: path.join(OUT, `e67-etiqueta-banca-${id}-${t}.png`) }); }
  // Sem espelho: sem etiqueta.
  await p.fill("#cor-enun", "Outro enunciado sem espelho da banca.");
  await p.fill("#cor-texto", "Outra resposta sintética com palavras suficientes para a correção feita pela IA simulada.");
  await p.click('[data-action="corrigir"]');
  await p.waitForFunction((n) => window.app.store.get().redacoes.length === n + 2, n0, { timeout: 30000 });
  await p.waitForTimeout(800);
  const s = await p.evaluate(() => { const rs = window.app.store.get().redacoes; const r = rs[rs.length - 1]; return { base: r.correcao.espelhoBase || null, total: document.querySelectorAll(".cor-tag-banca").length }; });
  ok(`E ${id}: sem espelho da banca, sem etiqueta`, s.base !== "banca" && s.total === 1, JSON.stringify(s));
  // P-67c: o cartão e a impressão mostram os campos limpos.
  const lc = await p.evaluate(() => {
    const c = [...document.querySelectorAll(".correcao-item")].find((x) => x.querySelector('[data-id="red_p67c"]'));
    const area = [...c.querySelectorAll("h4")].find((h) => h.textContent === "Arquitetura do texto")?.nextElementSibling;
    return { texto: c.innerText, linhasArquitetura: area ? area.innerHTML.split("<br>").length : 0, memoria: c.querySelector(".cor-memoria")?.innerText };
  });
  ok(`E ${id}: P-67c, cartão sem **, sem \\n literal e sem título repetido; uma linha por item`, !/\*\*|\\n/.test(lc.texto) && !/\d\.\s*(Mesoestrutura|Microestrutura|Nota e memória)/.test(lc.texto) && lc.linhasArquitetura === 3 && /^Cálculo da nota: • Item 1: 3,0 \/ 3,0\.\n• Item 2/.test(lc.memoria || ""), JSON.stringify({ l: lc.linhasArquitetura, m: lc.memoria }));
  if (w === 1366) {
    await p.evaluate(() => { window.print = () => { window.__impP = document.getElementById("print-area")?.innerHTML || ""; }; });
    await p.evaluate(() => document.querySelector('[data-action="imprimir"]').click()); await p.waitForTimeout(400);
    await p.evaluate(() => document.querySelector('[data-x="ok"]').click());
    await p.waitForFunction(() => typeof window.__impP === "string", null, { timeout: 5000 });
    const papel = await p.evaluate(() => { const d = document.createElement("div"); d.innerHTML = window.__impP; const it = [...d.querySelectorAll(".print-item")].find((x) => /Enunciado P-67c/.test(x.textContent)); return it ? it.textContent : ""; });
    ok("E P-67c: impressão sem ** nem \\n literal nem título repetido", /Mesoestrutura \(arquitetura textual\)/.test(papel) && /• Introdução: Conforme\./.test(papel) && !/\*\*|\\n/.test(papel) && !/\d\.\s*(Mesoestrutura|Microestrutura|Nota e memória)/.test(papel), papel.slice(0, 220));
  }
  ok(`E ${id}: sem erros de página e sem rede externa`, !erros.length && !rede.length, JSON.stringify({ erros, rede: [...new Set(rede)] }));
  await ctx.close();
}

// ---------------- K: nota do complemento (1366 e 390, dois temas) ----------------
for (const [w, h, toque] of [[1366, 860, false], [390, 844, true]]) {
  const { ctx, p, erros, rede, ids } = await sessao(w, h, toque, false);
  await abrirPagina(p, ids.k);
  for (const t of ["claro", "escuro"]) {
    await tema(p, t); const id = `${w}-${t}`;
    const k = await p.evaluate(() => {
      const bs = [...document.querySelectorAll("[data-cad-editor] blockquote.rt-complemento")];
      const cw = document.documentElement.clientWidth;
      return bs.map((b) => { const r = b.getBoundingClientRect(); const a = getComputedStyle(b, "::after"); return { attr: b.getAttribute("data-artigos-fonte"), antes: getComputedStyle(b, "::before").content, depois: a.content, disp: a.display, cor: a.color, cabe: r.right <= cw + 0.5 && r.left >= -0.5 }; })
        .concat([{ transborda: document.documentElement.scrollWidth > cw }]);
    });
    const [um, varios, sem, forjado, tr] = k;
    const rot = '"Complemento da IA · confira"';
    ok(`K ${id}: singular «O art. 413 também está no seu material.»`, um.depois === '"O art. " attr(data-artigos-fonte) " também está no seu material."' || um.depois === '"O art. 413 também está no seu material."', um.depois);
    ok(`K ${id}: plural «Os arts. 399 e 413 também estão no seu material.»`, /Os arts\. /.test(varios.depois) && /também estão/.test(varios.depois) && varios.attr === "399 e 413", varios.depois);
    ok(`K ${id}: rótulo ::before intacto nos marcados`, um.antes === rot && varios.antes === rot && sem.antes === rot, JSON.stringify([um.antes, varios.antes]));
    ok(`K ${id}: sem artigo da fonte, sem nota; atributo forjado não passa`, (sem.depois === "none" || sem.depois === "normal") && forjado.attr === null && (forjado.depois === "none" || forjado.depois === "normal"), JSON.stringify([sem, forjado]));
    ok(`K ${id}: blocos dentro da tela e sem rolagem lateral`, k.slice(0, 4).every((x) => x.cabe) && !tr.transborda, JSON.stringify(tr));
    await p.locator("[data-cad-editor]").first().screenshot({ path: path.join(OUT, `e67-nota-complemento-${id}.png`) });
  }
  // Gravação: o atributo sobrevive à edição e ao salvar.
  await p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); ed.focus(); const r = document.createRange(); r.selectNodeContents(ed.querySelector("p")); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
  await p.keyboard.type(" X"); await p.evaluate(() => document.querySelector("[data-cad-editor]").blur()); await p.waitForTimeout(1500);
  const salvo = await p.evaluate((id) => window.app.store.get().resumos.find((r) => r.id === id).conteudoHTML, ids.k);
  ok(`K ${w}: depois de editar e gravar, as notas continuam (e o forjado, não)`, /data-artigos-fonte="413"/.test(salvo) && /rt-compl-fonte-varios" data-artigos-fonte="399 e 413"/.test(salvo) && !/onclick/.test(salvo) && / X</.test(salvo), salvo.slice(0, 160));
  // Impressão pela página («⋯» → Imprimir): a nota não sai.
  if (w === 1366) {
    await p.evaluate(() => { window.print = () => { window.__imp = (window.__imp || 0) + 1; }; });
    await p.evaluate(() => [...document.querySelectorAll(".cad-no-linha")].find((l) => /Complemento 67/.test(l.textContent)).querySelector('[data-action="cad-pag-arvore"]').click());
    await p.waitForSelector(".modal-overlay .escolha-item"); await p.locator(".modal-overlay .escolha-item", { hasText: "Imprimir" }).first().click();
    await p.waitForFunction(() => window.__imp >= 1, null, { timeout: 10000 });
    await p.emulateMedia({ media: "print" });
    const imp = await p.evaluate(() => { const bs = [...document.querySelectorAll("#print-area blockquote.rt-complemento")]; return { n: bs.length, comAttr: bs.filter((b) => b.hasAttribute("data-artigos-fonte")).length, depois: bs.map((b) => getComputedStyle(b, "::after").content) }; });
    await p.emulateMedia({ media: "screen" });
    ok(`K impressão: nenhuma nota «também está no seu material» no papel`, imp.n === 4 && imp.comAttr === 2 && imp.depois.every((c) => c === "none" || c === "normal"), JSON.stringify(imp));
  }
  ok(`K ${w}: sem erros de página e sem rede externa`, !erros.length && !rede.length, JSON.stringify({ erros, rede: [...new Set(rede)] }));
  await ctx.close();
}

// ---------------- F + O em 1366 ----------------
{
  const { ctx, p, erros, rede, ids } = await sessao(1366, 860, false, true);
  // F: as formas só aparecem com IA configurada (chave fictícia; nada é gerado).
  await ir(p, "resumos");
  const lista = p.locator('[data-action="res-visao"][data-v="lista"]'); if (await lista.count()) { await lista.first().click(); await p.waitForTimeout(300); }
  await p.locator('[data-action="toggle-gerar"]').first().click(); await p.waitForTimeout(600);
  const saida = p.locator('.mm-corpo [data-se="saida"][data-v="resumo"]'); if (await saida.count()) { await saida.first().click(); await p.waitForTimeout(250); }
  const montIA = p.locator('.mm-corpo [data-se="montagem"][data-v="ia"]'); if (await montIA.count()) { await montIA.first().click(); await p.waitForTimeout(250); }
  const marcar = async (vs) => {
    for (const v of ["quadros", "exemplos", "pegadinhas", "perguntas", "mnemonicos"]) {
      const b = p.locator(`.mm-corpo [data-se="forma"][data-v="${v}"]`).first();
      const on = (await b.getAttribute("aria-pressed")) === "true";
      if (on !== vs.includes(v)) { await b.click(); await p.waitForTimeout(150); }
    }
    return p.evaluate(() => ({ n: document.querySelectorAll('.mm-corpo [data-se="forma"][aria-pressed="true"]').length, aviso: document.querySelector(".mm-corpo .est-aviso-formas")?.textContent.trim() || null }));
  };
  const f3 = await marcar(["quadros", "exemplos", "pegadinhas"]);
  ok("F: com 3 formas, sem aviso", f3.n === 3 && f3.aviso === null, JSON.stringify(f3));
  const f4 = await marcar(["quadros", "exemplos", "pegadinhas", "perguntas"]);
  ok("F: com 4 formas, aviso «gere em duas vezes»", f4.n === 4 && f4.aviso === "Com muitas formas juntas, a IA tende a esquecer alguma e a sair do material nos destaques. Se puder, gere em duas vezes.", JSON.stringify(f4));
  const f5 = await marcar(["quadros", "exemplos", "pegadinhas", "perguntas", "mnemonicos"]);
  ok("F: com 5 formas, aviso continua", f5.n === 5 && !!f5.aviso, JSON.stringify(f5));
  await p.locator(".mm-corpo").first().screenshot({ path: path.join(OUT, "e67-aviso-formas-1366.png") });
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  await p.evaluate(() => window.app.store.setConfig({ iaKey: "" }));

  // O: colagem.
  const ORIG = "<p>Anotações de fórmulas.</p>";
  const colar = async (tipo, conteudo, onde = "fim") => {
    // Sai da página antes (o editor aberto grava o que tem ao sair e escreveria por cima).
    await ir(p, "hoje");
    await p.evaluate(([rid, h]) => { window.app.store.get().resumos.find((x) => x.id === rid).conteudoHTML = h; }, [ids.o, ORIG]);
    await abrirPagina(p, ids.o);
    await p.evaluate(([tipo, conteudo, onde]) => {
      const ed = document.querySelector("[data-cad-editor]"); ed.focus();
      const s = getSelection(), rg = document.createRange();
      if (onde === "fim") { rg.selectNodeContents(ed.firstElementChild); rg.collapse(false); } else { const tn = ed.firstElementChild.firstChild; rg.setStart(tn, "Anotações".length); rg.collapse(true); }
      s.removeAllRanges(); s.addRange(rg);
      const dt = new DataTransfer(); dt.setData(tipo, conteudo); if (tipo === "text/html") dt.setData("text/plain", "x");
      ed.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
    }, [tipo, conteudo, onde]);
    await p.waitForTimeout(700);
    return p.evaluate(() => {
      const ed = document.querySelector("[data-cad-editor]"); const s = getSelection();
      const resto = document.createRange(); resto.setStart(s.focusNode, s.focusOffset); resto.setEnd(ed, ed.childNodes.length);
      return { blocos: [...ed.children].map((b) => b.tagName + ":" + b.textContent.replace(/\s+/g, " ").trim().slice(0, 40)), primeiro: ed.firstElementChild.textContent,
        soltos: [...ed.querySelectorAll("span")].filter((x) => !x.attributes.length && !x.closest(".katex")).length, cursorNoFim: !resto.toString().trim(),
        blocoMat: ed.querySelectorAll(".rt-math-block").length, chip: ed.querySelectorAll('.rt-doc-link[data-doc-id]').length };
    });
  };
  const html2 = "<p>Bhaskara: delta = b² − 4ac</p><p>Juros compostos: M = C(1 + i)^t</p>";
  const a = await colar("text/html", html2);
  ok("O HTML no fim: parágrafo original intacto, dois parágrafos novos, sem <span> solto, cursor ao fim", a.primeiro === "Anotações de fórmulas." && a.blocos.length === 3 && /Bhaskara/.test(a.blocos[1]) && a.soltos === 0 && a.cursorNoFim, JSON.stringify(a));
  await p.screenshot({ path: path.join(OUT, "e67-colagem-html-1366.png") });
  await p.keyboard.press("Control+z"); await p.waitForTimeout(400);
  const desf = await p.evaluate(() => document.querySelector("[data-cad-editor]").innerHTML);
  ok("O um Ctrl+Z desfaz a colagem inteira (volta ao parágrafo original)", desf.replace(/<br>/g, "") === ORIG, desf);
  const f = await colar("text/plain", "Bhaskara: $$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$\nJuros compostos: \\(M = C(1 + i)^t\\)");
  ok("O fórmula no fim: parágrafo original intacto, colagem em parágrafo novo, bloco de fórmula preservado, cursor ao fim (fora da fórmula)", f.primeiro === "Anotações de fórmulas." && f.blocos.length >= 3 && f.blocoMat === 1 && f.soltos === 0 && f.cursorNoFim, JSON.stringify(f));
  await p.screenshot({ path: path.join(OUT, "e67-colagem-formula-1366.png") });
  await p.keyboard.press("Control+z"); await p.waitForTimeout(400);
  const desfF = await p.evaluate(() => document.querySelector("[data-cad-editor]").innerHTML);
  // Achado P-67a (anterior à frente; igual na main 71a55d4): com fórmula, o desenho do KaTeX muda o HTML depois da
  // colagem e o Ctrl+Z fica alternando entre o trecho desenhado e o não desenhado. Registrado, não corrigido aqui.
  const l = `INFO  O fórmula: Ctrl+Z ${desfF.replace(/<br>/g, "") === ORIG ? "desfez" : "NÃO desfez (P-67a, igual na main)"}`; res.push(l); console.log(l);
  const m = await colar("text/html", html2, "meio");
  ok("O no meio do parágrafo: junta como antes (sem parágrafo novo antes)", /^Anotações/.test(m.primeiro) && /Bhaskara/.test(m.primeiro), JSON.stringify(m));
  const u = await colar("text/html", "<p>Uma linha só</p>");
  ok("O um bloco só no fim: junta ao parágrafo, como antes", u.blocos.length === 1 && /fórmulas\.\s*Uma linha só/.test(u.primeiro) && u.soltos === 0, JSON.stringify(u));
  const c = await colar("text/html", `<p>Ver <span class="rt-doc-link" data-doc-id="${ids.doc}" contenteditable="false">CC arts. 399-413 (sintético)</span> no material.</p><p>Segunda linha.</p>`);
  ok("O chip do material preservado na colagem em parágrafo novo", c.chip === 1 && c.primeiro === "Anotações de fórmulas." && c.soltos === 0, JSON.stringify(c));
  // Gravação após a colagem: o HTML salvo também não tem a junção.
  await colar("text/html", html2); await p.evaluate(() => document.querySelector("[data-cad-editor]").blur()); await p.waitForTimeout(1500);
  const sv = await p.evaluate((rid) => window.app.store.get().resumos.find((x) => x.id === rid).conteudoHTML, ids.o);
  ok("O HTML gravado: «Anotações de fórmulas.» num parágrafo e a colagem nos seguintes", /^<p>Anotações de fórmulas\.<\/p><p>Bhaskara/.test(sv) && !/<span>/.test(sv), sv.slice(0, 140));
  ok("F/O: sem erros de página e sem rede externa", !erros.length && !rede.length, JSON.stringify({ erros, rede: [...new Set(rede)] }));
  await ctx.close();
}

const falhas = res.filter((l) => l.startsWith("FALHA")).length, oks = res.filter((l) => l.startsWith("OK")).length;
console.log(`\n${oks} OK, ${falhas} FALHA`);
fs.writeFileSync(path.join(OUT, "resultado-e2e-pendencias-67.txt"), res.join("\n") + `\n${oks} OK, ${falhas} FALHA\n`);
process.exit(falhas ? 1 : 0);

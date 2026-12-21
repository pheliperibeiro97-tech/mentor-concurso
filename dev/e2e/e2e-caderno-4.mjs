// E2E Etapa 4 — importar arquivo para a página do Caderno e vincular Materiais.
// Critérios §5 do pacote: 1 (sanitize, no navegador), 4, 4b, 5–13; 1366 nos dois temas e 390 (toque)
// nos dois temas. Rede externa abortada; a IA da transcrição de PDF escaneado é SIMULADA (rota local
// com chave fictícia: nada sai da máquina); sem sync (a flag do aviso é simulada: conectarNuvem nunca
// é chamado). O gesto real de arrastar do sistema não roda aqui: o soltar é sintético (D14).
// Uso: node dev/e2e/e2e-caderno-4.mjs   (SO_TEMA=claro|escuro, SO_PARTE=desk|cel)
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const FX = path.resolve(AQUI, "..", "fixtures-office");
const ARQ = {
  txt: path.join(FX, "notas-sinteticas.txt"),
  docx: path.join(FX, "aula-sintetica.docx"),
  num: path.join(FX, "aula-numerada.docx"),
  pdf: path.join(FX, "prescricao.pdf"),
  escaneado: path.join(FX, "escaneado.pdf"),
};

let certos = 0, falhas = 0;
const ok = (nome, cond, det = "") => {
  if (cond) { certos++; console.log(`OK    ${nome}${det ? " · " + det : ""}`); }
  else { falhas++; console.log(`FALHA ${nome}${det ? " · " + det : ""}`); }
};
const errosPag = [], externos = [];
let modoIA = "sucesso"; // resposta simulada do Gemini à transcrição: sucesso | vazio | erro
const chamadasIA = [];

async function sessao(prefixo, { w = 1366, h = 860 } = {}) {
  const movel = w <= 560;
  const ctx = await abrirPerfil(prefixo, { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: APP }).catch(() => {});
  await ctx.route("**/*", (route) => {
    const req = route.request(), u = req.url();
    if (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) return route.continue();
    const host = new URL(u).hostname;
    if (host !== "generativelanguage.googleapis.com") { externos.push(host); return route.abort(); }
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "*" } });
    chamadasIA.push({ modo: modoIA, caminho: new URL(u).pathname });
    const cab = { "content-type": "application/json", "access-control-allow-origin": "*" };
    if (modoIA === "erro") return route.fulfill({ status: 500, headers: cab, body: JSON.stringify({ error: { code: 500, message: "erro simulado" } }) });
    const texto = modoIA === "vazio" ? "" : "Texto transcrito pela IA simulada.\n\nMarcador OCR-SIM.";
    return route.fulfill({ status: 200, headers: cab, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: texto }], role: "model" }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10, totalTokenCount: 20 } }) });
  });
  const p = ctx.pages()[0];
  p.on("pageerror", (e) => errosPag.push(String(e.message || e)));
  await p.goto(APP + "/");
  await p.waitForTimeout(2500);
  await popular(p);
  return { ctx, p };
}
const tema = (p, t) => p.evaluate((t) => { window.app.store.setConfig({ tema: t }); window.app.refresh(); }, t);

const HTML_PAG = "<p>Primeiro parágrafo da página.</p><p>Segundo parágrafo, onde fica o cursor.</p><p>Terceiro parágrafo, o último.</p>";
async function semear(p) {
  return p.evaluate((html) => {
    const st = window.app.store;
    for (const r of [...st.get().resumos]) st.removerResumo(r.id);
    for (const c of [...(st.get().cadernos || [])]) if (!c.entrada) st.removerCaderno(c.id);
    for (const d of [...st.get().documentos]) st.removerDocumento(d.id);
    const c = st.addCaderno("Direito Civil (sintético)", null);
    localStorage.setItem("mentor_caderno_abertos_v1", JSON.stringify([c.id]));
    localStorage.setItem("mentor_resumos_visao", "caderno");
    localStorage.removeItem("mentor_mat_aviso_sync_v1");
    localStorage.removeItem("mentor_compat_aviso_sync_v2");
    localStorage.removeItem("mentor_leitor_aviso_pdf_v1");
    return { cad: c.id };
  }, HTML_PAG);
}
const novaPagina = (p, titulo, html) => p.evaluate(([t, h, base]) => {
  const st = window.app.store;
  const c = (st.get().cadernos || []).find((x) => x.nome === "Direito Civil (sintético)");
  return st.addResumo({ titulo: t, cadernoId: c ? c.id : null, conteudoHTML: h || base }).id;
}, [titulo, html || null, HTML_PAG]);
async function abrirPagina(p, id) {
  await p.evaluate(async (id) => { (await import("/src/screens/caderno.js")).abrirPaginaNoCaderno(id); window.app.navigate("hoje"); window.app.navigate("resumos"); }, id);
  await p.waitForSelector("[data-cad-editor]");
  await p.waitForTimeout(350);
}
const limparToasts = (p) => p.evaluate(() => document.querySelectorAll(".toast").forEach((x) => x.remove()));
const toasts = (p) => p.evaluate(() => [...document.querySelectorAll(".toast")].map((x) => x.textContent.replace(/\s+/g, " ").trim()));
async function esperarToast(p, re, ms = 8000) {
  for (let i = 0; i < ms / 100; i++) { const t = await toasts(p); const a = t.find((x) => re.test(x)); if (a) return a; await p.waitForTimeout(100); }
  return null;
}
// Clique REAL no fim do 2º parágrafo (põe o cursor lá).
async function clicarFimDoSegundo(p) {
  const pt = await p.evaluate(() => {
    const ed = document.querySelector("[data-cad-editor]");
    const p2 = [...ed.children].find((n) => n.textContent.includes("Segundo parágrafo"));
    p2.scrollIntoView({ block: "center" });
    // à direita do fim da última linha (área vazia do parágrafo): o cursor vai para o fim, mesmo
    // quando o parágrafo termina num chip (clicar no chip abriria o material)
    const rg = document.createRange(); rg.selectNodeContents(p2);
    const linhas = [...rg.getClientRects()]; const ult = linhas[linhas.length - 1]; const bp = p2.getBoundingClientRect();
    return { x: Math.min(bp.right - 2, ult.right + 30), y: ult.top + ult.height / 2 };
  });
  await p.mouse.click(pt.x, pt.y);
  await p.waitForTimeout(150);
  return pt;
}
const posicao = (p, marca) => p.evaluate((marca) => {
  const ed = document.querySelector("[data-cad-editor]");
  const f = [...ed.children];
  const iSeg = f.findIndex((n) => n.textContent.includes("Segundo parágrafo"));
  const iTer = f.findIndex((n) => n.textContent.includes("Terceiro parágrafo"));
  const iM = f.findIndex((n) => n.textContent.toLowerCase().includes(marca.toLowerCase()));
  return { iSeg, iTer, iM, aposCursor: iM === iSeg + 1, noFim: iM > iTer, blocos: f.length, vazios: f.filter((n) => n.tagName === "P" && !n.textContent.trim() && !n.querySelector("*:not(br)")).length };
}, marca);
const htmlEditor = (p) => p.evaluate(() => document.querySelector("[data-cad-editor]").innerHTML);
const noStore = (p, id, marca) => p.evaluate(([id, m]) => (window.app.store.get().resumos.find((r) => r.id === id)?.conteudoHTML || "").toLowerCase().includes(m.toLowerCase()), [id, marca]);
async function esperarSalvo(p) {
  for (let i = 0; i < 40; i++) { if (await p.evaluate(() => /Salvo/.test(document.querySelector(".cad-pagina [data-cad-salvo]")?.textContent || ""))) return true; await p.waitForTimeout(100); }
  return false;
}
const lab = (p) => p.locator(".cad-pagina label[data-rt-arquivo-btn]");
// Importa pelo clique real no botão (seletor de arquivo do navegador). `pdf`: ação na janela de escolha.
// Frente 68 (B3): «Importar arquivo» primeiro pergunta a origem (Dos Materiais | Do computador).
async function doComputador(p) {
  const b = p.locator(".modal .escolha-item", { hasText: "Do computador" });
  await b.waitFor({ timeout: 5000 });
  await b.click();
}
async function abrirSeletorPeloBotao(p) {
  const esp = p.waitForEvent("filechooser", { timeout: 8000 }).catch(() => null);
  await lab(p).click();
  await doComputador(p).catch(() => {});
  return esp;
}
async function importarClique(p, arq, { pdf = null, tap = null } = {}) {
  await limparToasts(p);
  const esp = p.waitForEvent("filechooser", { timeout: 8000 }).catch(() => null);
  if (tap) await p.touchscreen.tap(tap.x, tap.y); else await lab(p).click();
  await doComputador(p).catch(() => {});
  const fc = await esp;
  if (!fc) return false;
  await fc.setFiles(arq);
  if (pdf) await escolherNaJanela(p, pdf);
  return true;
}
// Frente 68 (D-68c): a janela do PDF tem 2 opções; «vincular material já existente» virou «Dos Materiais» no botão.
const ROT_PDF = { extrair: "Extrair o texto para a página", anexar: "Anexar aos Materiais" };
async function escolherNaJanela(p, acao) {
  const b = p.locator(".modal .escolha-item", { hasText: ROT_PDF[acao] });
  await b.waitFor({ timeout: 5000 });
  await b.click();
}
// Persistência (critério 4): leitura imediata, depois de «Salvo às», ao reabrir a página e ao recarregar.
async function persistencia(p, id, marca) {
  const imediato = await noStore(p, id, marca);
  const salvo = await esperarSalvo(p);
  const aposSalvo = await noStore(p, id, marca);
  await abrirPagina(p, id);
  const reaberta = (await posicao(p, marca)).iM >= 0;
  await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(2500);
  await abrirPagina(p, id);
  const pos = await posicao(p, marca);
  return { imediato, salvo, aposSalvo, reaberta, recarregada: pos.iM >= 0, posRecarregada: pos };
}

// ------------------------------------------------------------------ computador (1366), por tema
async function rodadaDesk(t) {
  const { ctx, p } = await sessao(`e2e4-desk-${t}-`);
  await tema(p, t);
  await semear(p);
  const T = `[${t}]`;

  // ---- 1. sanitize (no navegador)
  const san = await p.evaluate(async () => {
    const { sanitize } = await import("/src/screens/resumos.js");
    const s = (h) => sanitize(h);
    return {
      valido: s('<span class="rt-doc-link" data-doc-id="doc_abc123" contenteditable="false" role="link" aria-label="x">Título <b>forte</b></span>'),
      outraTag: s('<div class="rt-doc-link" data-doc-id="doc_abc123">x</div><a href="https://a.b" data-doc-id="doc_abc123">y</a>'),
      invalido: s('<span class="rt-doc-link" data-doc-id="doc abc<">x</span>'),
      longo: s(`<span class="rt-doc-link" data-doc-id="${"a".repeat(65)}">x</span>`),
      curto: s('<span class="rt-doc-link" data-doc-id="abc">x</span>'),
      semId: s('<span class="rt-doc-link">x</span>'),
      semClasse: s('<span data-doc-id="doc_abc123">x</span>'),
      ce: s('<p contenteditable="true">a</p><span class="rt-math" data-tex="x^2" contenteditable="false">x</span>'),
    };
  });
  ok(`${T} 1 chip válido: data-doc-id fica, conteúdo vira só texto`, /^<span class="rt-doc-link" data-doc-id="doc_abc123">Título forte<\/span>$/.test(san.valido), san.valido);
  ok(`${T} 1 contenteditable/role/aria nunca sobrevivem`, !/contenteditable|role=|aria-label/.test(san.valido + san.ce), san.valido + " · " + san.ce);
  ok(`${T} 1 data-doc-id some em outra tag`, !/data-doc-id/.test(san.outraTag), san.outraTag);
  ok(`${T} 1 id inválido, longo (65) ou curto (3): atributo e classe saem`, [san.invalido, san.longo, san.curto].every((x) => !/data-doc-id|rt-doc-link/.test(x)), [san.invalido, san.longo, san.curto].join(" · "));
  ok(`${T} 1 classe sem atributo válido sai; atributo sem classe sai`, !/rt-doc-link/.test(san.semId) && !/data-doc-id/.test(san.semClasse), san.semId + " · " + san.semClasse);

  // ---- 4b. botão pelo teclado: Tab, foco visível, Enter e Espaço (cada um num teste), papel e nome
  let idK = await novaPagina(p, "Teclado");
  await abrirPagina(p, idK);
  const kb = await p.evaluate(() => {
    const l = document.querySelector(".cad-pagina label[data-rt-arquivo-btn]");
    const foc = [...document.querySelectorAll(".cad-pagina .rt-toolbar button, .cad-pagina .rt-toolbar select, .cad-pagina .rt-toolbar [tabindex='0']")].filter((x) => !x.disabled && x.offsetParent);
    const i = foc.indexOf(l);
    if (i > 0) foc[i - 1].focus();
    return { i, antes: i > 0 ? foc[i - 1].getAttribute("aria-label") || foc[i - 1].textContent.trim() : null };
  });
  await p.keyboard.press("Tab");
  const foco = await p.evaluate(() => {
    const l = document.querySelector(".cad-pagina label[data-rt-arquivo-btn]");
    const cs = getComputedStyle(l);
    const rgb = (c) => (c.match(/[\d.]+/g) || []).slice(0, 4).map(Number);
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    let fundoEl = l.closest(".rt-toolbar"), fundo = getComputedStyle(fundoEl).backgroundColor;
    while (fundoEl && (rgb(fundo)[3] === 0 || fundo === "transparent")) { fundoEl = fundoEl.parentElement; fundo = fundoEl ? getComputedStyle(fundoEl).backgroundColor : "rgb(255,255,255)"; }
    const a = lum(rgb(cs.outlineColor)), b = lum(rgb(fundo));
    return { ativo: document.activeElement === l, visivel: l.matches(":focus-visible"), estilo: cs.outlineStyle, largura: cs.outlineWidth, cor: cs.outlineColor, fundo, contraste: Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100, role: l.getAttribute("role"), tabindex: l.getAttribute("tabindex") };
  });
  ok(`${T} 4b Tab chega ao «Importar arquivo»`, foco.ativo, JSON.stringify(kb));
  ok(`${T} 4b foco visível com contraste ≥ 3:1 sobre a barra`, foco.visivel && foco.estilo !== "none" && parseFloat(foco.largura) >= 2 && foco.contraste >= 3, JSON.stringify(foco));
  const nomeAcess = await p.getByRole("button", { name: "Importar arquivo" }).count();
  ok(`${T} 4b role="button" e nome acessível «Importar arquivo»`, foco.role === "button" && foco.tabindex === "0" && nomeAcess >= 1, `role=${foco.role} · encontrados=${nomeAcess}`);
  for (const tecla of ["Enter", "Space"]) {
    await lab(p).focus();
    // A interceptação do seletor é ligada de forma assíncrona: registra a espera ANTES da tecla
    // (com Promise.all, o Enter às vezes chegava antes e o seletor não era visto: log 25).
    const esp = p.waitForEvent("filechooser", { timeout: 3000 }).catch(() => null);
    await p.waitForTimeout(150);
    await p.keyboard.press(tecla);
    const origem = await p.locator(".modal .escolha-item", { hasText: "Do computador" }).waitFor({ timeout: 3000 }).then(() => true).catch(() => false);
    if (origem) await doComputador(p);
    const fc = await esp;
    ok(`${T} 4b ${tecla} abre a escolha da origem e «Do computador» abre o seletor`, origem && !!fc);
    if (fc) await fc.setFiles([]);
  }

  // ---- 4. cursor no meio (2º parágrafo): clique real, .txt / .docx / .pdf (extrair), com persistência
  const casos = [["txt", ARQ.txt, "Notas importadas", null], ["docx", ARQ.docx, "Prescrição (texto sintético", null], ["pdf", ARQ.pdf, "prescri", "extrair"]];
  for (const [k, arq, marca, acao] of casos) {
    const id = await novaPagina(p, `Clique ${k}`);
    await abrirPagina(p, id);
    await clicarFimDoSegundo(p);
    const abriu = await importarClique(p, arq, { pdf: acao });
    const aviso = await esperarToast(p, /ponto do cursor|fim da página|Não/i);
    const pos = await posicao(p, marca);
    ok(`${T} 4 clique ${k}: entra logo depois do parágrafo do cursor`, abriu && pos.aposCursor, JSON.stringify(pos));
    ok(`${T} 4 clique ${k}: aviso «Inserido no ponto do cursor»`, /^Inserido no ponto do cursor/.test(aviso || ""), aviso);
    if (k === "docx") {
      const est = await p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); return { ul: ed.querySelectorAll("ul > li").length, tabela: !!ed.querySelector("table"), h1: !!ed.querySelector("h1") }; });
      ok(`${T} 4/M7 .docx: lista de marcadores, tabela e título`, est.ul === 2 && est.tabela && est.h1, JSON.stringify(est));
    }
    const per = await persistencia(p, id, marca);
    ok(`${T} 4 ${k}: persistência (depois de «Salvo às», ao reabrir e ao recarregar)`, per.salvo && per.aposSalvo && per.reaberta && per.recarregada && per.posRecarregada.aposCursor, JSON.stringify(per));
    console.log(`      ${T} ${k}: leitura imediata no store = ${per.imediato} (antes do salvamento de 600 ms); depois de «Salvo às» = ${per.aposSalvo}`);
  }
  // .docx numerado (M7) e desfazer a importação
  {
    const id = await novaPagina(p, "Numerada");
    await abrirPagina(p, id);
    await clicarFimDoSegundo(p);
    await importarClique(p, ARQ.num);
    await esperarToast(p, /ponto do cursor/);
    const ol = await p.evaluate(() => [...document.querySelectorAll("[data-cad-editor] ol > li")].map((x) => x.textContent.split(":")[0]));
    ok(`${T} M7 .docx numerado vira <ol> com Primeiro, Segundo, Terceiro`, ol.join(",") === "Primeiro,Segundo,Terceiro", ol.join(","));
    await p.keyboard.press("Control+z");
    await p.waitForTimeout(200);
    ok(`${T} 4 Ctrl+Z desfaz a importação inteira`, (await posicao(p, "NUM-FIM")).iM < 0 && (await htmlEditor(p)) === HTML_PAG.replace(/\n/g, ""), await htmlEditor(p));
  }
  // ---- 4. pelo teclado (o foco vai à barra por código, porque Tab no editor recua o parágrafo)
  {
    const id = await novaPagina(p, "Teclado txt");
    await abrirPagina(p, id);
    await clicarFimDoSegundo(p);
    await p.evaluate(() => { const l = document.querySelector(".cad-pagina label[data-rt-arquivo-btn]"); const foc = [...document.querySelectorAll(".cad-pagina .rt-toolbar button")].filter((x) => x.offsetParent); foc[foc.length - 1].focus(); });
    await p.keyboard.press("Tab");
    await limparToasts(p);
    const esp = p.waitForEvent("filechooser", { timeout: 8000 }).catch(() => null);
    await p.waitForTimeout(150);
    await p.keyboard.press("Enter");
    await doComputador(p).catch(() => {}); // Frente 68 (B3): a origem
    const fc = await esp;
    if (fc) await fc.setFiles(ARQ.txt);
    const aviso = await esperarToast(p, /ponto do cursor|fim da página/);
    const pos = await posicao(p, "Notas importadas");
    ok(`${T} 4 teclado: Enter no botão e o .txt entra depois do parágrafo do cursor`, !!fc && pos.aposCursor && /ponto do cursor/.test(aviso || ""), JSON.stringify(pos) + " · " + aviso);
  }

  // ---- 5. sem seleção válida → fim, com aviso próprio
  {
    const id = await novaPagina(p, "Sem cursor");
    await abrirPagina(p, id);
    await importarClique(p, ARQ.txt);
    const aviso = await esperarToast(p, /ponto do cursor|fim da página/);
    const pos = await posicao(p, "Notas importadas");
    ok(`${T} 5 página recém-aberta, sem clique: entra no fim com «Adicionado ao fim da página»`, pos.noFim && /^Adicionado ao fim da página/.test(aviso || ""), JSON.stringify(pos) + " · " + aviso);
    const id2 = await novaPagina(p, "Cursor no título");
    await abrirPagina(p, id2);
    await clicarFimDoSegundo(p);
    await p.locator("[data-cad-titulo]").click();
    await importarClique(p, ARQ.txt);
    const aviso2 = await esperarToast(p, /ponto do cursor|fim da página/);
    const pos2 = await posicao(p, "Notas importadas");
    ok(`${T} 5 cursor saiu para o título: entra no fim`, pos2.noFim && /^Adicionado ao fim da página/.test(aviso2 || ""), JSON.stringify(pos2) + " · " + aviso2);
  }

  // ---- 6. seletor cancelado
  {
    const id = await novaPagina(p, "Cancelar");
    await abrirPagina(p, id);
    await clicarFimDoSegundo(p);
    const antes = await htmlEditor(p);
    await limparToasts(p);
    const fc = await abrirSeletorPeloBotao(p);
    if (fc) await fc.setFiles([]);
    await p.waitForTimeout(800);
    const depois = await htmlEditor(p), ts6 = await toasts(p);
    ok(`${T} 6 seletor cancelado: a página não muda e nenhum aviso`, !!fc && depois === antes && !ts6.length, JSON.stringify({ fc: !!fc, igual: depois === antes, antes, depois, ts6 }));
  }

  // ---- 7. PDF escaneado: sem chave (erro, nada inserido); com chave fictícia e Gemini simulado
  {
    const id = await novaPagina(p, "Escaneado");
    await abrirPagina(p, id);
    await clicarFimDoSegundo(p);
    const antes = await htmlEditor(p);
    await importarClique(p, ARQ.escaneado, { pdf: "extrair" });
    const aviso = await esperarToast(p, /Não achei texto|ponto do cursor|fim da página/);
    ok(`${T} 7 escaneado sem chave: aviso de erro e nada inserido (D26)`, /^Não achei texto em [«“]escaneado\.pdf[»”]\. Se for escaneado, anexe aos Materiais\./.test(aviso || "") && (await htmlEditor(p)) === antes, aviso);
    await p.evaluate(() => window.app.store.setConfig({ iaProvider: "gemini", iaKey: "chave-ficticia-teste" }));
    await p.evaluate(() => { window.app.store.get().config._esperasInsistir = [100, 100]; }); // Onda 5: insiste sozinho; aqui, esperas curtas
    for (const modo of ["sucesso", "vazio", "erro"]) {
      modoIA = modo;
      const n0 = chamadasIA.length;
      const idm = await novaPagina(p, `Escaneado ${modo}`);
      await abrirPagina(p, idm);
      await clicarFimDoSegundo(p);
      const h0 = await htmlEditor(p);
      await importarClique(p, ARQ.escaneado, { pdf: "extrair" });
      const av = await esperarToast(p, /Não achei texto|ponto do cursor|fim da página|Não consegui/, 90000);
      const chamou = chamadasIA.length > n0;
      if (modo === "sucesso") { const pos = await posicao(p, "Texto transcrito"); ok(`${T} 7 IA simulada (sucesso): o texto transcrito entra no cursor`, chamou && pos.aposCursor && /ponto do cursor/.test(av || ""), JSON.stringify(pos) + " · " + av); }
      else ok(`${T} 7 IA simulada (${modo}): erro e nada inserido`, chamou && /^Não achei texto/.test(av || "") && (await htmlEditor(p)) === h0, av);
    }
    await p.evaluate(() => window.app.store.setConfig({ iaProvider: "offline", iaKey: "" }));
  }

  // ---- 8. janela do PDF, anexar e vincular, deduplicação (a), (b), (b2), (b3), (c)
  const docs = () => p.evaluate(() => window.app.store.get().documentos.map((d) => ({ id: d.id, titulo: d.titulo, sha256: d.sha256 || null, temPdf: !!d.temPdf, nPag: Array.isArray(d.paginas) ? d.paginas.length : null, pdfNaoGuardado: d.pdfNaoGuardado || null })));
  const chipsDaPagina = () => p.evaluate(() => [...document.querySelectorAll("[data-cad-editor] .rt-doc-link")].map((c) => ({ id: c.getAttribute("data-doc-id"), texto: c.textContent, ce: c.getAttribute("contenteditable"), role: c.getAttribute("role"), noSegundo: !!c.closest("p") && c.closest("p").textContent.includes("Segundo parágrafo") })));
  const limparDocs = () => p.evaluate(() => { const st = window.app.store; for (const d of [...st.get().documentos]) st.removerDocumento(d.id); });
  const ver = await p.evaluate(async () => { const b = await (await fetch("/dev/fixtures-office/prescricao.pdf")).arrayBuffer(); const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map((x) => x.toString(16).padStart(2, "0")).join(""); const { extrairPdfPaginas } = await import("/src/pdf.js"); const { numPaginas, paginas } = await extrairPdfPaginas(new Uint8Array(b.slice(0))); return { h, n: numPaginas || paginas.length }; });
  const HPDF = "83ba3e078be0d5ae2d217c5ce993c153bb3f2d4282a6d8b98fea65515ada6c57";
  ok(`${T} 2 SHA-256 calculado no navegador = referência`, ver.h === HPDF, ver.h);
  let idChip;
  {
    await limparDocs();
    idChip = await novaPagina(p, "Chip");
    await abrirPagina(p, idChip);
    await clicarFimDoSegundo(p);
    await limparToasts(p);
    const fc = await abrirSeletorPeloBotao(p);
    await fc.setFiles(ARQ.pdf);
    await p.locator(".modal .escolha-item", { hasText: ROT_PDF.extrair }).waitFor();
    const opcoes = await p.evaluate(() => { const ms = [...document.querySelectorAll(".modal")].filter((m) => m.querySelector(".escolha-item")); return [...(ms.at(-1) || document).querySelectorAll(".escolha-item")].map((x) => x.textContent.trim()); });
    ok(`${T} 8 a janela do PDF oferece as 2 opções (Extrair | Anexar)`, opcoes.length === 2 && Object.values(ROT_PDF).every((r) => opcoes.some((o) => o.includes(r))), opcoes.join(" | "));
    await escolherNaJanela(p, "anexar");
    const av = await esperarToast(p, /vinculad|vinculei|criado|atalho/i, 15000);
    const ds = await docs();
    const ch = await chipsDaPagina();
    ok(`${T} 8 anexar: 1 material com sha256 e com o PDF guardado`, ds.length === 1 && ds[0].sha256 === HPDF && ds[0].temPdf && ds[0].nPag === ver.n, JSON.stringify(ds));
    ok(`${T} 8 anexar: 1 chip no ponto do cursor (2º parágrafo), desenhado pelo editor`, ch.length === 1 && ch[0].id === ds[0].id && ch[0].noSegundo && ch[0].ce === "false" && ch[0].role === "link", JSON.stringify(ch) + " · " + av);
    ok(`${T} 8 anexar: aviso diz criado e onde entrou`, /criado nos Materiais, com atalho na página\. Inserido no ponto do cursor\./.test(av || ""), av);
    // (a) repetir o mesmo arquivo
    await clicarFimDoSegundo(p);
    await importarClique(p, ARQ.pdf, { pdf: "anexar" });
    const avA = await esperarToast(p, /vinculad|vinculei|criado|atalho/i, 15000);
    ok(`${T} 8 (a) mesmo arquivo de novo: vincula o existente, 0 material novo`, (await docs()).length === 1 && (await chipsDaPagina()).length === 2 && /já está nos Materiais/.test(avA || ""), avA);
    // vincular material existente pela janela
    await clicarFimDoSegundo(p);
    await limparToasts(p);
    await lab(p).click();
    await p.locator(".modal .escolha-item", { hasText: "Dos Materiais" }).click();
    await p.locator(".modal .escolha-item", { hasText: ds[0].titulo }).first().click();
    const avV = await esperarToast(p, /vinculado/i);
    const chV = await chipsDaPagina();
    ok(`${T} 8 vincular existente: insere o chip do escolhido`, chV.length === 3 && chV.every((c) => c.id === ds[0].id) && (await docs()).length === 1, avV);
  }
  // (b), (b2), (b3): material antigo sem sha256, com o PDF neste aparelho
  for (const [caso, nPag] of [["b", ver.n], ["b2", null], ["b3", ver.n + 5]]) {
    await limparDocs();
    const antigo = await p.evaluate(async ([nPag, caso]) => {
      const st = window.app.store;
      const b = await (await fetch("/dev/fixtures-office/prescricao.pdf")).blob();
      const dataUrl = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
      const paginas = nPag == null ? null : Array.from({ length: nPag }, (_, i) => ({ n: i + 1, texto: `pág ${i + 1}` }));
      const d = st.addDocumento({ titulo: `Antigo ${caso} (sintético)`, origem: "pdf", pdfData: dataUrl, paginas });
      window.__binLidos = [];
      if (!st.__binOrig) st.__binOrig = st.binarioDoc;
      st.binarioDoc = function (id) { window.__binLidos.push(id); return st.__binOrig.call(this, id); };
      return d.id;
    }, [nPag, caso]);
    await p.waitForTimeout(300); // o binário é guardado de forma assíncrona
    const id = await novaPagina(p, `Dedup ${caso}`);
    await abrirPagina(p, id);
    await clicarFimDoSegundo(p);
    await importarClique(p, ARQ.pdf, { pdf: "anexar" });
    const av = await esperarToast(p, /vinculad|vinculei|criado|atalho/i, 15000);
    const ds = await docs();
    const lidos = await p.evaluate(() => window.__binLidos);
    const ch = await chipsDaPagina();
    if (caso === "b3") ok(`${T} 8 (b3) páginas conhecidas e diferentes: descartado sem calcular o hash; cria outro`, ds.length === 2 && !lidos.includes(antigo) && ch[0].id !== antigo, JSON.stringify({ ds, lidos, av }));
    else ok(`${T} 8 (${caso}) ${caso === "b2" ? "sem número de páginas: não descartado, " : ""}vincula o antigo, 0 novo, e o sha256 passa a existir nele`, ds.length === 1 && ds[0].id === antigo && ds[0].sha256 === HPDF && lidos.includes(antigo) && ch[0].id === antigo, JSON.stringify({ ds, lidos, av }));
  }
  await p.evaluate(() => { const st = window.app.store; if (st.__binOrig) { st.binarioDoc = st.__binOrig; delete st.__binOrig; } });
  // (c) sem sha256 e sem PDF neste aparelho, mesmo título: só sugestão
  {
    await limparDocs();
    const antigo = await p.evaluate(() => { const d = window.app.store.addDocumento({ titulo: "Prescricao", origem: "pdf", paginas: null }); d.conteudo = { n: 3, pendente: true }; return d.id; });
    const id = await novaPagina(p, "Dedup c");
    await abrirPagina(p, id);
    await clicarFimDoSegundo(p);
    await importarClique(p, ARQ.pdf, { pdf: "anexar" });
    const conf = p.locator(".modal", { hasText: /Já existe [«“]Prescricao[»”]/ });
    const apareceu = await conf.waitFor({ timeout: 10000 }).then(() => true).catch(() => false);
    if (apareceu) await conf.locator("[data-c='cancel']").click();
    const av = await esperarToast(p, /criado/i, 15000);
    const ds = await docs();
    const ch = await chipsDaPagina();
    ok(`${T} 8 (c) mesmo título sem binário: sugestão; recusada → material novo, nenhum vínculo automático`, apareceu && ds.length === 2 && ch.length === 1 && ch[0].id !== antigo && !ds.find((d) => d.id === antigo).sha256, JSON.stringify({ ds, ch, av }));
  }

  // (c2) marcado temPdf (como chega pelo sync) mas sem o binário neste aparelho: sugestão, sem vínculo automático
  {
    await limparDocs();
    const antigo = await p.evaluate(async () => {
      const st = window.app.store;
      const d = st.addDocumento({ titulo: "Prescricao", origem: "pdf", paginas: [{ n: 1, texto: "a" }, { n: 2, texto: "b" }] });
      d.temPdf = true; // a marca existe; o arquivo não está guardado aqui
      const bin = await st.binarioDoc(d.id);
      return { id: d.id, temPdfDoc: st.temPdfDoc(d), binario: !!bin.pdfData };
    });
    const id = await novaPagina(p, "Dedup c2");
    await abrirPagina(p, id);
    await clicarFimDoSegundo(p);
    await importarClique(p, ARQ.pdf, { pdf: "anexar" });
    const conf = p.locator(".modal", { hasText: /Já existe [«“]Prescricao[»”]/ });
    const apareceu = await conf.waitFor({ timeout: 10000 }).then(() => true).catch(() => false);
    if (apareceu) await conf.locator("[data-c='cancel']").click();
    const av = await esperarToast(p, /criado|vinculad|vinculei|atalho/i, 15000);
    const ds = await docs();
    const ch = await chipsDaPagina();
    ok(`${T} 8 (c2) temPdf marcado sem binário local: sugestão; recusada → material novo, nenhum vínculo automático`, antigo.temPdfDoc && !antigo.binario && apareceu && ds.length === 2 && ch.length === 1 && ch[0].id !== antigo.id && !ds.find((d) => d.id === antigo.id).sha256, JSON.stringify({ antigo, ds, ch, av }));
  }

  // ---- 8b. tetos reduzidos (só no teste)
  {
    await limparDocs();
    await p.evaluate(() => { window.__IMPORT_TETOS = { copia: 1000 }; });
    const id = await novaPagina(p, "Teto cópia");
    await abrirPagina(p, id);
    await clicarFimDoSegundo(p);
    await limparToasts(p);
    const fc = await abrirSeletorPeloBotao(p);
    await fc.setFiles(ARQ.pdf);
    const op = p.locator(".modal .escolha-item", { hasText: ROT_PDF.anexar });
    await op.waitFor();
    const desc = await op.textContent();
    ok(`${T} 8b acima do teto da cópia: a janela avisa antes de confirmar`, /Este PDF tem [\d,]+ (MB|KB): neste aparelho o Mentor guarda só o texto, não o arquivo original\./.test(desc), desc);
    await op.click();
    const av = await esperarToast(p, /criado/i, 15000);
    const ds = await docs();
    ok(`${T} 8b material criado só com o texto (sem binário, com as páginas)`, ds.length === 1 && !ds[0].temPdf && ds[0].pdfNaoGuardado === "grande" && ds[0].nPag === ver.n && /^Material criado só com o texto \(o PDF original não foi guardado neste aparelho\)/.test(av || ""), JSON.stringify(ds) + " · " + av);
    await p.locator("[data-cad-editor] .rt-doc-link").first().click();
    await p.locator(".modal .escolha-item", { hasText: "Ler e anotar" }).click({ timeout: 5000 }).catch(() => {}); // Frente 68 (B4): menu do atalho
    await p.locator(".leitor-ov").waitFor({ timeout: 8000 }).catch(() => {});
    const leit = await p.evaluate(() => { const b = document.querySelector('.leitor [data-modo="pdf"]'); return { aberto: !!document.querySelector(".leitor-ov"), pdfDesab: !!(b && b.disabled), dica: b && b.getAttribute("data-tip") }; });
    ok(`${T} 8b o leitor abre em texto com «PDF» indisponível e a dica do tamanho`, leit.aberto && leit.pdfDesab && leit.dica === "O PDF original não foi guardado (arquivo grande demais)", JSON.stringify(leit));
    await p.keyboard.press("Escape"); await p.waitForTimeout(400);
    await p.evaluate(() => document.querySelectorAll(".leitor-ov").forEach((x) => x.remove()));
    await p.evaluate(() => { window.__IMPORT_TETOS = { copia: 1000, hash: 1000 }; });
    await abrirPagina(p, id);
    await clicarFimDoSegundo(p);
    await importarClique(p, ARQ.pdf, { pdf: "anexar" });
    const av2 = await esperarToast(p, /criado/i, 15000);
    ok(`${T} 8b acima do teto do hash: sem deduplicação (cria outro) e a mensagem diz isso`, (await docs()).length === 2 && /Sem verificação de duplicado \(arquivo grande demais\)\./.test(av2 || ""), av2);
    await p.evaluate(() => { window.__IMPORT_TETOS = null; });
  }

  // ---- 9. chip: salvar, reabrir, recarregar; abrir (clique e Alt+Enter); apagar e desfazer; mover; copiar
  {
    await limparDocs();
    const id = await novaPagina(p, "Chip 9");
    await abrirPagina(p, id);
    await clicarFimDoSegundo(p);
    await importarClique(p, ARQ.pdf, { pdf: "anexar" });
    await esperarToast(p, /criado/i, 15000);
    const docId = (await docs())[0].id;
    await esperarSalvo(p);
    const gravado = await p.evaluate((id) => window.app.store.get().resumos.find((r) => r.id === id).conteudoHTML, id);
    ok(`${T} 9 gravado na forma leve (sem contenteditable, role ou aria)`, new RegExp(`<span class="rt-doc-link" data-doc-id="${docId}">prescricao</span>`).test(gravado) && !/contenteditable|role=|aria-label/.test(gravado), gravado);
    await abrirPagina(p, id);
    const ch1 = await chipsDaPagina();
    await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(2500);
    await abrirPagina(p, id);
    const ch2 = await chipsDaPagina();
    ok(`${T} 9 reaberto e recarregado: data-doc-id mantido e contenteditable=false posto pelo editor`, [ch1, ch2].every((c) => c.length === 1 && c[0].id === docId && c[0].ce === "false"), JSON.stringify([ch1, ch2]));
    // clique abre o leitor
    await p.locator("[data-cad-editor] .rt-doc-link").click();
    await p.locator(".modal .escolha-item", { hasText: "Ler e anotar" }).click({ timeout: 5000 }).catch(() => {}); // Frente 68 (B4): menu do atalho
    const abriuClique = await p.locator(".leitor-ov").waitFor({ timeout: 8000 }).then(() => true).catch(() => false);
    await p.keyboard.press("Escape"); await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelectorAll(".leitor-ov").forEach((x) => x.remove()));
    ok(`${T} 9 clicar no chip abre o leitor`, abriuClique);
    // Alt+Enter com o cursor logo depois do chip
    const colocarDepois = () => p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); ed.focus(); const c = ed.querySelector(".rt-doc-link"); const rg = document.createRange(); rg.setStartAfter(c); rg.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(rg); });
    await colocarDepois();
    await p.keyboard.press("Alt+Enter");
    const abriuTecla = await p.locator(".leitor-ov").waitFor({ timeout: 8000 }).then(() => true).catch(() => false);
    await p.keyboard.press("Escape"); await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelectorAll(".leitor-ov").forEach((x) => x.remove()));
    ok(`${T} 9 Alt+Enter com o cursor junto ao chip abre o leitor`, abriuTecla);
    const rotulo = await p.evaluate(() => document.querySelector("[data-cad-editor] .rt-doc-link").getAttribute("aria-label"));
    ok(`${T} 9 rótulo acessível com o atalho`, rotulo === "Material: prescricao (Alt+Enter para abrir)", rotulo);
    // Backspace remove num passo; Ctrl+Z devolve
    await colocarDepois();
    await p.keyboard.press("Backspace");
    const sumiu = (await chipsDaPagina()).length === 0;
    await p.keyboard.press("Control+z"); await p.waitForTimeout(150);
    const voltou = await chipsDaPagina();
    ok(`${T} 9 Backspace remove o chip num passo e Ctrl+Z o devolve`, sumiu && voltou.length === 1 && voltou[0].id === docId && voltou[0].ce === "false", JSON.stringify(voltou));
    // copiar: o texto é o título
    await p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); ed.focus(); const c = ed.querySelector(".rt-doc-link"); const rg = document.createRange(); rg.selectNode(c); const s = getSelection(); s.removeAllRanges(); s.addRange(rg); });
    await p.keyboard.press("Control+c");
    const txtCopiado = await p.evaluate(() => navigator.clipboard.readText().catch((e) => "ERRO " + e.message));
    ok(`${T} 9 o texto copiado do chip é o título`, txtCopiado.trim() === "prescricao", JSON.stringify(txtCopiado));
    // recortar e colar move (área de transferência real)
    await p.keyboard.press("Control+x"); await p.waitForTimeout(150);
    const area = await p.evaluate(async () => { try { const it = await navigator.clipboard.read(); const o = {}; for (const i of it) for (const ty of i.types) o[ty] = await (await i.getType(ty)).text(); return o; } catch (e) { return { erro: e.message }; } });
    const aposCorte = (await chipsDaPagina()).length;
    await p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); ed.focus(); const p3 = [...ed.children].find((n) => n.textContent.includes("Terceiro parágrafo")); const rg = document.createRange(); rg.selectNodeContents(p3); rg.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(rg); });
    await p.keyboard.press("Control+v"); await p.waitForTimeout(300);
    const movido = await p.evaluate(() => [...document.querySelectorAll("[data-cad-editor] .rt-doc-link")].map((c) => ({ id: c.getAttribute("data-doc-id"), ce: c.getAttribute("contenteditable"), noTerceiro: c.closest("p")?.textContent.includes("Terceiro parágrafo") })));
    ok(`${T} 9 recortar e colar move o chip (mesmo material, desenhado de novo)`, aposCorte === 0 && movido.length === 1 && movido[0].id === docId && movido[0].noTerceiro && movido[0].ce === "false", JSON.stringify({ aposCorte, movido, area, html: await htmlEditor(p) }));
    // título renomeado em Materiais: o chip mostra o atual
    await p.evaluate((d) => window.app.store.renomearDocumento(d, "Prescrição renomeada"), docId);
    await abrirPagina(p, id);
    ok(`${T} 9 título renomeado aparece no chip ao desenhar`, (await chipsDaPagina())[0]?.texto === "Prescrição renomeada");
    // ---- 9/M6 aviso de versão: sem sync nenhum; com sync no 1º chip; quem viu o da fórmula vê uma vez no 1º chip
    const temAviso = async () => (await toasts(p)).filter((x) => /materiais vinculados: atualize todos os seus aparelhos/.test(x)).length;
    const inserirChipDireto = () => p.evaluate((d) => { const ed = document.querySelector("[data-cad-editor]"); ed.focus(); const rg = document.createRange(); rg.selectNodeContents(ed.lastElementChild); rg.collapse(false); ed._rtImport.inserirChip(d, "x", rg); }, docId);
    await limparToasts(p);
    await clicarFimDoSegundo(p);
    await importarClique(p, ARQ.pdf, { pdf: "anexar" });
    await esperarToast(p, /vinculad|vinculei|criado|atalho/i, 15000); await p.waitForTimeout(300);
    ok(`${T} 9/M6 sem sync: nenhum aviso de versão`, (await temAviso()) === 0);
    await p.evaluate(() => { window.__MAT_TESTE_SYNC = true; localStorage.removeItem("mentor_mat_aviso_sync_v1"); localStorage.removeItem("mentor_compat_aviso_sync_v2"); });
    await limparToasts(p);
    await clicarFimDoSegundo(p);
    await importarClique(p, ARQ.pdf, { pdf: "anexar" });
    await esperarToast(p, /vinculad|vinculei|criado|atalho/i, 15000); await p.waitForTimeout(400);
    ok(`${T} 9/M6 com sync: aviso no 1º chip, citando fórmulas e materiais`, (await temAviso()) === 1, (await toasts(p)).join(" | "));
    await p.locator(".toast", { hasText: "materiais vinculados" }).locator("button", { hasText: "Entendi" }).click().catch(() => {});
    await limparToasts(p);
    await clicarFimDoSegundo(p);
    await importarClique(p, ARQ.pdf, { pdf: "anexar" });
    await esperarToast(p, /vinculad|vinculei|criado|atalho/i, 15000); await p.waitForTimeout(400);
    ok(`${T} 9/M6 depois de «Entendi», não volta`, (await temAviso()) === 0);
    // quem só viu o aviso antigo (da fórmula): fórmula não avisa; 1º chip avisa uma vez
    await p.evaluate(() => { localStorage.setItem("mentor_mat_aviso_sync_v1", "1"); localStorage.removeItem("mentor_compat_aviso_sync_v2"); });
    await limparToasts(p);
    await p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); ed.focus(); const rg = document.createRange(); rg.selectNodeContents(ed.lastElementChild); rg.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(rg); const dt = new DataTransfer(); dt.setData("text/plain", "Nova: \\(y = x^2\\)"); ed.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })); });
    await p.waitForTimeout(500);
    const avisoFormula = await temAviso();
    await clicarFimDoSegundo(p);
    await importarClique(p, ARQ.pdf, { pdf: "anexar" });
    await esperarToast(p, /vinculad|vinculei|criado|atalho/i, 15000); await p.waitForTimeout(400);
    const avisoChip = await temAviso();
    await p.locator(".toast", { hasText: "materiais vinculados" }).locator("button", { hasText: "Entendi" }).click().catch(() => {});
    await limparToasts(p);
    await inserirChipDireto(); await p.waitForTimeout(400);
    ok(`${T} 9/M6 quem viu o da fórmula: a fórmula não avisa; o 1º chip avisa uma vez`, avisoFormula === 0 && avisoChip === 1 && (await temAviso()) === 0, `fórmula=${avisoFormula} chip=${avisoChip}`);
    await p.evaluate(() => { window.__MAT_TESTE_SYNC = null; });
  }

  // ---- 10. soltar arquivo (sintético) e arrasto de texto não interceptado
  {
    const id = await novaPagina(p, "Soltar");
    await abrirPagina(p, id);
    const r = await p.evaluate(async () => {
      const ed = document.querySelector("[data-cad-editor]");
      const p2 = [...ed.children].find((n) => n.textContent.includes("Segundo parágrafo"));
      const rc = p2.getBoundingClientRect();
      const x = rc.left + 20, y = rc.top + rc.height / 2;
      const txt = await (await fetch("/dev/fixtures-office/notas-sinteticas.txt")).text();
      const dtTexto = new DataTransfer(); dtTexto.setData("text/plain", "trecho");
      const ovTexto = new DragEvent("dragover", { dataTransfer: dtTexto, bubbles: true, cancelable: true, clientX: x, clientY: y });
      ed.dispatchEvent(ovTexto);
      const dt = new DataTransfer(); dt.items.add(new File([txt], "solto.txt", { type: "text/plain" }));
      const ov = new DragEvent("dragover", { dataTransfer: dt, bubbles: true, cancelable: true, clientX: x, clientY: y });
      ed.dispatchEvent(ov);
      const drop = new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true, clientX: x, clientY: y });
      ed.dispatchEvent(drop);
      return { textoCancelado: ovTexto.defaultPrevented, arquivoCancelado: ov.defaultPrevented, dropCancelado: drop.defaultPrevented };
    });
    const aviso = await esperarToast(p, /ponto do cursor|fim da página/);
    const pos = await posicao(p, "Notas importadas");
    ok(`${T} 10 dragover só com texto NÃO é cancelado (arrasto de texto livre)`, !r.textoCancelado, JSON.stringify(r));
    ok(`${T} 10 soltar arquivo (sintético) no 2º parágrafo: entra no ponto`, r.arquivoCancelado && r.dropCancelado && pos.aposCursor && /ponto do cursor/.test(aviso || ""), JSON.stringify(pos) + " · " + aviso);
  }

  // ---- 11. leitor: as quatro situações, uma mensagem por vez; aviso do PDF uma vez por material
  {
    await limparDocs();
    const ids = await p.evaluate(() => {
      const st = window.app.store;
      const pags = [1, 2].map((n) => ({ n, texto: `Página ${n} sintética.` }));
      const pend = st.addDocumento({ titulo: "Pendente (sintético)", origem: "pdf", paginas: null }); pend.conteudo = { n: 2, chars: 100, pendente: true };
      const vazio = st.addDocumento({ titulo: "Sem texto (sintético)", origem: "pdf", paginas: [] });
      const outro = st.addDocumento({ titulo: "Do outro aparelho (sintético)", origem: "pdf", paginas: pags }); outro.conteudo = { n: 2, chars: 40, hash: "h", pendente: false, baixadoHash: "h" };
      return { pend: pend.id, vazio: vazio.id, outro: outro.id };
    });
    const abrirL = async (id) => { await limparToasts(p); await p.evaluate(async (id) => { (await import("/src/leitor.js")).abrirLeitor(window.app, id); }, id); await p.waitForTimeout(1500); const t = (await toasts(p)).filter((x) => !/^Baixando/.test(x)); const ab = await p.evaluate(() => !!document.querySelector(".leitor-ov")); await p.keyboard.press("Escape"); await p.waitForTimeout(300); await p.evaluate(() => document.querySelectorAll(".leitor-ov").forEach((x) => x.remove())); return { t, ab }; };
    const rP = await abrirL(ids.pend), rE = await abrirL("doc_inexistente_1"), rV = await abrirL(ids.vazio), rO = await abrirL(ids.outro), rO2 = await abrirL(ids.outro);
    ok(`${T} 11 pendente: uma mensagem só, a de baixar`, rP.t.length === 1 && rP.t[0] === "O conteúdo deste material ainda não foi baixado neste aparelho. Conecte a sincronização e tente de novo.", rP.t.join(" | "));
    ok(`${T} 11 excluído: «Este material foi excluído.»`, rE.t.length === 1 && rE.t[0] === "Este material foi excluído.", rE.t.join(" | "));
    ok(`${T} 11 sem texto por página: mensagem própria`, rV.t.length === 1 && rV.t[0] === "Este material não tem texto por página para ler aqui (PDF escaneado sem transcrição?).", rV.t.join(" | "));
    ok(`${T} 11 páginas sem o PDF neste aparelho: abre em texto e avisa uma vez`, rO.ab && rO.t.filter((x) => x === "O PDF original fica no aparelho onde foi importado.").length === 1 && rO2.ab && !rO2.t.some((x) => /PDF original fica/.test(x)), JSON.stringify([rO, rO2]));
  }

  // ---- 12. material excluído a partir do chip
  {
    await limparDocs();
    const id = await novaPagina(p, "Excluído");
    await abrirPagina(p, id);
    await clicarFimDoSegundo(p);
    await importarClique(p, ARQ.pdf, { pdf: "anexar" });
    await esperarToast(p, /criado/i, 15000);
    await esperarSalvo(p);
    const docId = (await docs())[0].id;
    await p.evaluate((d) => window.app.store.removerDocumento(d), docId);
    await abrirPagina(p, id);
    await limparToasts(p);
    await p.locator("[data-cad-editor] .rt-doc-link").click();
    const av = await esperarToast(p, /excluído/);
    const est = await p.evaluate((id) => ({ pagina: !!document.querySelector("[data-cad-editor]"), leitor: !!document.querySelector(".leitor-ov"), marcado: document.querySelector("[data-cad-editor] .rt-doc-link")?.hasAttribute("data-excluido"), aindaGravado: window.app.store.get().resumos.find((r) => r.id === id).conteudoHTML.includes("rt-doc-link") }), id);
    ok(`${T} 12 chip de material excluído: mensagem e a página continua aberta`, av === "Este material foi excluído." && est.pagina && !est.leitor && est.marcado && est.aindaGravado, JSON.stringify(est) + " · " + av);
  }

  // ---- 13 (computador). A área estendida não muda a altura da barra
  {
    const id = await novaPagina(p, "Toque desk");
    await abrirPagina(p, id);
    const m = await medirAlvo(p);
    ok(`${T} 13 área de 44 px (±21 px do centro acerta o botão) sem mudar a altura da barra`, m.acertaCima && m.acertaBaixo && m.alturaBarra === m.alturaSemAlvo, JSON.stringify(m));
  }
  await ctx.close();
}

// Área de toque: elementFromPoint a ±21 px do centro; altura da barra com e sem o pseudo-elemento.
function medirAlvo(p) {
  return p.evaluate(() => {
    const l = document.querySelector(".cad-pagina label[data-rt-arquivo-btn]");
    l.scrollIntoView({ block: "nearest", inline: "nearest" });
    const tb = l.closest(".rt-toolbar");
    const r = l.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const em = (y) => { const e = document.elementFromPoint(cx, y); return !!(e && (e === l || l.contains(e))); };
    const alturaBarra = Math.round(tb.getBoundingClientRect().height);
    const st = document.createElement("style"); st.textContent = ".rt-toolbar .btn-file::after { display: none !important; }"; document.head.appendChild(st);
    const alturaSemAlvo = Math.round(tb.getBoundingClientRect().height); st.remove();
    return { botao: [Math.round(r.width), Math.round(r.height)], acertaCima: em(cy - 21), acertaBaixo: em(cy + 21), alturaBarra, alturaSemAlvo };
  });
}

// ------------------------------------------------------------------ celular (390, toque), por tema
async function rodadaCel(t) {
  const { ctx, p } = await sessao(`e2e4-cel-${t}-`, { w: 390, h: 844 });
  await tema(p, t);
  await semear(p);
  const T = `[cel ${t}]`;
  const id = await novaPagina(p, "Toque");
  await abrirPagina(p, id);
  const cdp = await ctx.newCDPSession(p);
  // toque no fim do 2º parágrafo
  const pt = await p.evaluate(() => { const ed = document.querySelector("[data-cad-editor]"); const p2 = [...ed.children].find((n) => n.textContent.includes("Segundo parágrafo")); const t = p2.lastChild; const rg = document.createRange(); rg.setStart(t, t.length - 1); rg.setEnd(t, t.length); const r = rg.getBoundingClientRect(); return { x: r.right - 1, y: r.top + r.height / 2 }; });
  await p.touchscreen.tap(pt.x, pt.y);
  await p.waitForTimeout(300);
  // rolar a barra por toque até «Importar arquivo»
  const tb0 = await p.evaluate(() => { const tb = document.querySelector(".cad-pagina .rt-toolbar"); const r = tb.getBoundingClientRect(); return { y: r.top + r.height / 2, x0: r.right - 30 }; });
  let arrastos = 0;
  for (; arrastos < 12; arrastos++) {
    const vis = await p.evaluate(() => { const tb = document.querySelector(".cad-pagina .rt-toolbar"); const l = tb.querySelector("label[data-rt-arquivo-btn]"); const b = l.getBoundingClientRect(), r = tb.getBoundingClientRect(); return b.left >= r.left - 1 && b.right <= r.right + 1; });
    if (vis) break;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: tb0.x0, y: tb0.y }] });
    for (let i = 1; i <= 15; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: tb0.x0 - i * 18, y: tb0.y }] }); await p.waitForTimeout(16); }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await p.waitForTimeout(350);
  }
  const alvo = await p.evaluate(() => { const l = document.querySelector(".cad-pagina label[data-rt-arquivo-btn]"); const b = l.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  const abriu = await importarClique(p, ARQ.txt, { tap: alvo });
  const aviso = await esperarToast(p, /ponto do cursor|fim da página/);
  const pos = await posicao(p, "Notas importadas");
  ok(`${T} 4 toque: rolar a barra por toque (${arrastos} arrastos), tocar no botão e o .txt entra depois do parágrafo do cursor`, abriu && pos.aposCursor && /ponto do cursor/.test(aviso || ""), JSON.stringify(pos) + " · " + aviso);
  const per = await persistencia(p, id, "Notas importadas");
  ok(`${T} 4 toque: persistência`, per.salvo && per.aposSalvo && per.reaberta && per.recarregada, JSON.stringify(per));
  // 13: área de toque e altura da barra (61 px na linha de base)
  const id2 = await novaPagina(p, "Toque 13");
  await abrirPagina(p, id2);
  const m = await medirAlvo(p);
  ok(`${T} 13 área de 44 px (±21 px do centro acerta o botão); a barra continua com 61 px`, m.acertaCima && m.acertaBaixo && m.alturaBarra === 61 && m.alturaSemAlvo === 61, JSON.stringify(m));
  await ctx.close();
}

const temas = process.env.SO_TEMA ? [process.env.SO_TEMA] : ["claro", "escuro"];
if (process.env.SO_PARTE !== "cel") for (const t of temas) await rodadaDesk(t);
if (process.env.SO_PARTE !== "desk") for (const t of temas) await rodadaCel(t);
ok("sem erros de página", errosPag.length === 0, errosPag.slice(0, 3).join(" | "));
ok("nenhuma requisição externa (fora a IA simulada, respondida localmente)", externos.length === 0, [...new Set(externos)].join(", "));
console.log(`      chamadas à IA simulada: ${chamadasIA.length} (${chamadasIA.map((c) => c.modo).join(", ")})`);
console.log(`\n${certos} OK · ${falhas} FALHA`);
process.exit(falhas ? 1 : 0);

// Ponta a ponta (Frente 64: escopo por tópico, anexos no chat, guia, barra do tablet). node e2e-escopo-64.mjs <saida>
// IA simulada (Gemini interceptado, respostas sintéticas; nenhuma chave real, nenhuma chamada sai da máquina).
// Dados só sintéticos, gerados aqui (os anexos .txt são gravados na pasta de saída).
//  A  D-64a/D-64b: lote do tópico «Usucapião» (100 seções, 3 do tópico) leva só as 3 e as questões saem delas;
//     material pequeno (até 24 mil) com tópico «Cláusula penal» leva só o capítulo dela.
//  B  D-64c/D-64d: anexo de 9 mil + material: o rodapé lista exatamente o que foi, sem corte «[...]», anexos
//     até 5.000 e tudo até 8.000; anexo de 20 mil entra em trechos; gerar de um anexo de 60 mil chega à IA.
//  G  D-64f: «E se a dívida… onde…» sem guia; pergunta sobre o app com o guia na frente.
//  T  D-64e: barra do editor com toque em 820×1180, 1180×820 e 1024×768 (40 px, amostras 22 px com alvo de
//     40 px sem sobreposição); 1366 com mouse e 390 com toque sem mudança; claro e escuro.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

// ---- dados sintéticos ---------------------------------------------------------------------------------
const SIL = ["ba", "ce", "di", "fo", "gu", "la", "me", "ni", "po", "ru", "sa", "te", "vi", "zo"];
const nome = (n) => { let x = n + 200, s = ""; while (x > 0) { s += SIL[x % 14]; x = Math.floor(x / 14); } return s + "ndra"; };
const frase = (i, j) => `O instituto ${nome(i * 40 + j)} exige ${nome(5000 + i * 40 + j)} e ${nome(9000 + i * 40 + j)}, salvo quando o contrato de ${nome(13000 + i)} dispõe de modo diverso.`;
const titulo = (i) => `${Math.floor(i / 10) + 1}.${(i % 10) + 1} Tema ${nome(13000 + i)}`;
const APOSTILA = Array.from({ length: 100 }, (_, i) => [titulo(i), ...Array.from({ length: 12 }, (_, j) => frase(i, j)), ...(i >= 60 && i <= 62 ? ["A usucapião aparece nesta seção."] : [])].join("\n")).join("\n\n");
const onde = (t) => Math.round((APOSTILA.indexOf(t) / APOSTILA.length) * 100);
const PEQUENO = [
  "CAPÍTULO I Do Pagamento\n" + Array.from({ length: 6 }, (_, j) => frase(200, j)).join("\n"),
  "CAPÍTULO II Da Mora\n" + Array.from({ length: 6 }, (_, j) => frase(201, j)).join("\n"),
  "CAPÍTULO III Da Cláusula Penal\nA cláusula penal é pacto acessório.\n" + Array.from({ length: 6 }, (_, j) => frase(202, j)).join("\n"),
].join("\n\n");
const tema = (n) => (n % 3 === 0 ? "pagamento" : n % 3 === 1 ? "mora do devedor" : "perdas e danos");
const MATERIAL = Array.from({ length: 31 }, (_, k) => {
  const n = 400 + k;
  if (n === 413) return "Art. 413. A penalidade da cláusula penal deve ser reduzida equitativamente pelo juiz se a obrigação principal tiver sido cumprida em parte, ou se o montante da penalidade for manifestamente excessivo.";
  if (n === 412) return "Art. 412. O valor da cominação imposta na cláusula penal não pode exceder o da obrigação principal.";
  return `Art. ${n}. Regra sintética número ${n} sobre ${tema(n)}, com texto de enchimento para dar ao dispositivo o tamanho de um artigo comum de lei na apostila de estudo.`;
}).join("\n");
const nota = (i) => `Nota sintética ${i} sobre cláusula penal. A cláusula penal é pacto acessório pelo qual as partes prefixam as perdas e danos; o juiz pode reduzir a penalidade quando ela for manifestamente excessiva, segundo esta nota sintética de número ${i}. Texto de apoio ${i}: a redução é equitativa e considera a natureza e a finalidade do negócio.`;
const anexo = (arq, alvo) => { let t = "", i = 1; while (t.length < alvo) t += (t ? "\n\n" : "") + nota(i++); fs.writeFileSync(path.join(OUT, arq), t); return path.join(OUT, arq); };
const A9 = anexo("anexo-9mil.txt", 9000), A20 = anexo("anexo-20mil.txt", 20000), A60 = anexo("anexo-60mil.txt", 60000);

// ---- navegador e IA simulada ------------------------------------------------------------------------------
async function abrir(opts) {
  const ctx = await abrirPerfil("e64-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", ...opts });
  const pedidos = [];
  await ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (!u.startsWith("https://generativelanguage.googleapis.com/")) return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
    let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (_) {}
    const sys = ((b.systemInstruction || {}).parts || []).map((p) => p.text).join("");
    const user = (b.contents || []).map((c) => (c.parts || []).map((p) => p.text || "").join("")).join("\n");
    const json = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: typeof o === "string" ? o : JSON.stringify(o) }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10 } }) });
    if (/ROTEADOR de comandos/.test(sys)) return json(/Crie \d+ questões/.test(user) ? { acao: "criar_questoes", params: { origem: "anexos", alvo: "", n: 3, formato: "mc" }, resumo: "Criar 3 questões a partir do arquivo anexado." } : { acao: null });
    if (u.includes("streamGenerateContent")) {
      pedidos.push({ tipo: "chat", sys, user });
      const ev = JSON.stringify({ candidates: [{ content: { parts: [{ text: "Resposta simulada apoiada nos trechos [1] e [2]." }] } }] });
      return r.fulfill({ status: 200, contentType: "text/event-stream", body: `data: ${ev}\n\n` });
    }
    const conteudo = (user.match(/CONTEÚDO:\n"""\n([\s\S]*?)\n"""/) || ["", ""])[1];
    pedidos.push({ tipo: conteudo ? "gerar" : "outro", sys, user, conteudo });
    // A IA simulada «pior possível» da e2e-partes-material: cobra as primeiras frases «O instituto …» recebidas.
    const n = Number((user.match(/(?:Gere|Crie) (\d+)/) || [0, 1])[1]);
    const frases = (conteudo.match(/O instituto [^.]*\./g) || []).slice(0, n);
    const partes = (f) => f.match(/^O instituto (\S+) exige (\S+) e (\S+?),/);
    if (!frases.length && conteudo) { const s = (conteudo.match(/[^.\n]{40,}\./g) || []).slice(0, n); return json({ questoes: s.map((f, i) => ({ trecho: f.trim(), enunciado: `Sobre a nota sintética, o que se afirma no item ${i + 1}?`, alternativas: [{ texto: f.trim().slice(0, 60), certa: true }, ...["primeira", "segunda", "terceira"].map((x) => ({ texto: `Afirmação ${x}, alheia à nota: ${f.trim().slice(30, 60)}`.slice(0, 60), certa: false }))], justificativa: "Está na nota." })) }); }
    return json({ questoes: frases.map((f) => ({ trecho: f, enunciado: `O que se exige no instituto ${partes(f)[1]}?`, alternativas: [{ texto: `${partes(f)[2]} e ${partes(f)[3]}`, certa: true }, ...["Um", "Dois", "Três"].map((x) => ({ texto: `Distrator ${x} de ${partes(f)[1]}`, certa: false }))], justificativa: `Exige ${partes(f)[2]}.` })) });
  });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  await p.evaluate(() => window.app.store.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "", mentorPlano: null }));
  return { ctx, p, pedidos, erros };
}
const tirar = async (p, nomeArq) => p.screenshot({ path: path.join(OUT, nomeArq) });
const temas = async (p, base) => { for (const tema of ["claro", "escuro"]) { await p.evaluate((x) => window.app.store.setConfig({ tema: x }), tema); await p.waitForTimeout(350); await tirar(p, `${base}-${tema}.png`); } await p.evaluate(() => window.app.store.setConfig({ tema: "claro" })); };

// ---- A: tópico -----------------------------------------------------------------------------------------
{
  const s = await abrir({ viewport: { width: 1366, height: 860 } });
  const ids = await s.p.evaluate(([a, peq]) => {
    const st = window.app.store, id = (x) => (x && x.id) || x, d0 = st.get().disciplinas[0].id;
    const usu = id(st.addTopico(d0, "Usucapião")), cp = id(st.addTopico(d0, "Cláusula penal"));
    st.addDocumento({ titulo: "Apostila sintética com usucapião", texto: a, topicoId: usu });
    st.addDocumento({ titulo: "Código sintético pequeno", texto: peq, topicoId: cp });
    return { usu, cp };
  }, [APOSTILA, PEQUENO]);
  const gerar = async (topicoId, rot) => {
    const k0 = s.pedidos.length;
    await s.p.evaluate(([t, r]) => { window.__q = null; window.__lote = window.app.store.iniciarLoteGeracao(r); const st = window.app.store; st.gerarQuestoesDeEscopo(st.resolverEscopo({ topicoIds: [t] }), 3).then((x) => { window.__q = { qs: (x || []).map((q) => q.trecho || "") }; }, (e) => { window.__q = { erro: String(e) }; }); }, [topicoId, rot]);
    for (let k = 0; k < 3; k++) {
      await s.p.waitForFunction(() => window.__q || document.querySelector(".fc-decisao"), null, { timeout: 60000 });
      if (await s.p.evaluate(() => !!window.__q)) break;
      const b = s.p.locator('.fc-decisao [data-v="criar"]'); await ((await b.count()) ? b : s.p.locator('.fc-decisao [data-v="cancelar"]')).click(); await s.p.waitForTimeout(200);
    }
    await s.p.evaluate(() => window.app.store.encerrarLoteGeracao());
    return { r: await s.p.evaluate(() => window.__q), g: s.pedidos.slice(k0).find((x) => x.tipo === "gerar") || { conteudo: "" } };
  };
  const U = await gerar(ids.usu, "do tópico Usucapião");
  const secU = [...new Set(U.g.conteudo.match(/\[Seção: [^\]]+\]/g) || [])];
  ok("A D-64a: pedido do tópico «Usucapião» leva só as 3 seções dele", secU.length === 3 && (U.g.conteudo.match(/A usucapião aparece nesta seção/g) || []).length === 3, secU.join(" "));
  const pos = (U.r.qs || []).map(onde);
  ok("A D-64a: as questões saem das seções do tópico (60–63% do material)", pos.length > 0 && pos.every((x) => x >= 60 && x <= 63), pos.map((x) => x + "%").join(", "));
  await s.p.evaluate(() => window.app.navigate("pratica", { lote: window.__lote, loteRotulo: "do tópico Usucapião" }));
  await s.p.waitForSelector(".lote-banner"); await s.p.waitForTimeout(400);
  if (!(await s.p.locator(".lote-detalhe").count())) { await s.p.click('.lote-banner [data-action="lote-toggle-detalhe"]'); await s.p.waitForSelector(".lote-detalhe"); await s.p.waitForTimeout(200); }
  const faixa = await s.p.evaluate(() => document.querySelector(".lote-banner").innerText.replace(/\s+/g, " "));
  ok("A: a faixa diz «3 de 100 capítulos»", /saíram de 3 de 100 capítulos/.test(faixa), faixa.slice(0, 160));
  await temas(s.p, "A-lote-topico-cobertura");
  const C = await gerar(ids.cp, "do tópico Cláusula penal");
  ok("A D-64b: material pequeno com tópico leva só o capítulo da cláusula penal", /Cláusula Penal/.test(C.g.conteudo) && !/Do Pagamento|Da Mora/.test(C.g.conteudo), `${C.g.conteudo.length} caracteres`);
  ok("A: sem erro de página", !s.erros.length, s.erros.join(" | "));
  await s.ctx.close();
}

// ---- B e G: chat ----------------------------------------------------------------------------------------
const cab = (u) => [...u.matchAll(/^\[\d+\] \((.*)\)$/gm)].map((m) => m[1]);
const blocoTrechos = (u) => { const i = u.indexOf("TRECHOS DO MATERIAL DO USUÁRIO:\n"); if (i < 0) return ""; const r = u.slice(i + 32); const f = r.search(/\n\n[A-ZÁÉÍÓÚ ]{8,}:/); return f >= 0 ? r.slice(0, f) : r; };
{
  const s = await abrir({ viewport: { width: 1366, height: 860 } });
  await s.p.evaluate((M) => { const st = window.app.store; st.chatLimpar(); for (const d of [...(st.get().documentos || [])]) st.removerDocumento(d.id); st.addDocumento({ titulo: "Apostila sintética de obrigações (arts. 400 a 430)", texto: M, origem: "texto" }); }, MATERIAL);
  const abrirChat = async () => { await s.p.evaluate(() => window.app.store.chatLimpar()); await s.p.evaluate(() => window.app.navigate("hoje")); await s.p.waitForTimeout(300); await s.p.evaluate(() => window.app.perguntarNoChat()); await s.p.waitForTimeout(500); };
  const anexar = async (arq) => { if (await s.p.locator(".chat-anexo").count()) { await s.p.click(".chat-anexo .chat-anexo-x"); await s.p.waitForTimeout(200); } await s.p.setInputFiles(".chat-clip input", [arq]); await s.p.waitForFunction(() => document.querySelectorAll(".chat-anexo:not(.lendo)").length === 1 && !document.querySelector(".chat-anexo.lendo"), null, { timeout: 20000 }); };
  async function perguntar(q) {
    const n0 = await s.p.locator(".chat-msg.bot").count(), k0 = s.pedidos.length;
    await s.p.fill("#chat-in", q); await s.p.keyboard.press("Enter");
    await s.p.waitForFunction((n) => { const b = [...document.querySelectorAll(".chat-msg.bot")]; return b.length > n && !document.querySelector(".chat-parar") && b[b.length - 1].querySelector(".chat-nota, .chat-origem-det"); }, n0, { timeout: 20000 });
    await s.p.waitForTimeout(300);
    const ped = s.pedidos.slice(k0).find((x) => x.tipo === "chat") || { user: "" };
    ped.nRodape = await s.p.evaluate(() => [...document.querySelectorAll(".chat-msg.bot")].pop().querySelectorAll(".chat-fonte").length);
    ped.cab = cab(ped.user); ped.cortado = /\n\[\.\.\.\]/.test(ped.user); ped.bloco = blocoTrechos(ped.user);
    return ped;
  }
  const abrirRodape = async () => { await s.p.click(".chat-msg.bot:last-child .chat-origem-det summary").catch(() => {}); await s.p.waitForTimeout(300); };
  await abrirChat();
  await anexar(A9);
  const B2 = await perguntar("Quando o juiz pode reduzir a cláusula penal?");
  const anexosB2 = B2.cab.filter((c) => /^anexo-9mil\.txt/.test(c)), matB2 = B2.cab.filter((c) => /^Material/.test(c));
  ok("B D-64c: anexo de 9 mil + material — rodapé = trechos no pedido, sem corte", !B2.cortado && B2.nRodape === B2.cab.length && B2.cab.length > 0, `rodapé ${B2.nRodape} · pedido ${B2.cab.length} · corte ${B2.cortado}`);
  ok("B D-64c: entram anexo E material", anexosB2.length > 0 && matB2.length > 0, `anexo ${anexosB2.length} · material ${matB2.length}`);
  ok("B D-64c: o art. 413 do material vai ao pedido", /Art\. 413\. A penalidade/.test(B2.user));
  ok("B D-64c: o bloco de trechos cabe no orçamento único (≤ 40.000; Onda 3c, eram 8.000)", B2.bloco.length > 0 && B2.bloco.length <= 40000, `${B2.bloco.length} caracteres`);
  const custoAnexos = (u) => { const partes = u.split(/^(?=\[\d+\] \()/m).filter((x) => /^\[\d+\] \(anexo-/.test(x)); return partes.reduce((a, x) => a + x.length, 0); };
  ok("B D-64c: anexo de 9 mil vai inteiro (teto com material: 24.000; eram 5.000)", custoAnexos(B2.bloco) > 9000 && custoAnexos(B2.bloco) <= 24000, `${custoAnexos(B2.bloco)} caracteres`);
  await abrirRodape(); await temas(s.p, "B2-chat-anexo-9mil-rodape");
  await abrirChat(); await anexar(A20);
  const B1 = await perguntar("Quando o juiz pode reduzir a cláusula penal?");
  ok("B D-64d: anexo .txt de 20 mil entra em trechos no pedido", B1.cab.some((c) => /^anexo-20mil\.txt \(parte \d+ de \d+\)$/.test(c)) && !B1.cortado && B1.nRodape === B1.cab.length, B1.cab.map((c) => c.slice(0, 30)).join(" ; "));
  await abrirRodape(); await tirar(s.p, "B1-chat-anexo-20mil-claro.png");
  // G: guia
  await abrirChat(); if (await s.p.locator(".chat-anexo").count()) await s.p.click(".chat-anexo .chat-anexo-x");
  await perguntar("Em regra, onde deve ser feito o pagamento?");
  const G2 = await perguntar("E se a dívida for a entrega de um imóvel?");
  ok("G D-64f: a continuação «E se a dívida…» não leva o guia", !/Guia do sistema/.test(G2.user) && G2.nRodape === G2.cab.length, G2.cab.map((c) => c.slice(0, 25)).join(" ; "));
  await abrirRodape(); await tirar(s.p, "G-sem-guia-claro.png");
  const GA = await perguntar("Como faço para sincronizar meus dados com a nuvem em outro aparelho?");
  ok("G: pergunta sobre o app leva o guia na frente", /^Guia do sistema/.test(GA.cab[0] || ""), GA.cab[0]);
  // B3: gerar a partir de anexo de 60 mil
  await abrirChat(); await anexar(A60);
  const k0 = s.pedidos.length;
  await s.p.fill("#chat-in", "Crie 3 questões deste arquivo"); await s.p.keyboard.press("Enter");
  await s.p.waitForSelector(".chat-acao-ok", { timeout: 20000 }); await s.p.waitForTimeout(300);
  await s.p.click(".chat-acao-ok");
  // Espera o FIM: «✓ …» (.chat-acao-feito) ou o aviso de erro; a janela de decisão, se abrir, é confirmada.
  for (let k = 0; k < 120; k++) {
    if (await s.p.evaluate(() => { const b = [...document.querySelectorAll(".chat-msg.bot")].pop(); return !!b && !b.querySelector(".chat-gerando") && (!!b.querySelector(".chat-acao-feito") || /Não fiz nada/.test(b.innerText)); })) break;
    // janela de decisão: «Criar» se houver; senão fecha (o teste então falha pelo «✓» ausente, sem travar).
    if (await s.p.locator(".fc-decisao").count()) { const c = s.p.locator('.fc-decisao [data-v="criar"]'); await ((await c.count()) ? c : s.p.locator('.fc-decisao [data-v="cancelar"]')).click().catch(() => {}); }
    await s.p.waitForTimeout(500);
  }
  const final = await s.p.evaluate(() => ([...document.querySelectorAll(".chat-msg.bot")].pop() || {}).innerText.replace(/\s+/g, " "));
  const ger = s.pedidos.slice(k0).filter((x) => x.tipo === "gerar");
  const feito = await s.p.evaluate(() => (([...document.querySelectorAll(".chat-msg.bot")].pop() || document).querySelector(".chat-acao-feito") || {}).textContent || "");
  ok("B D-64d: gerar de um anexo de 60 mil chega à IA e termina (sem «Não fiz nada»)", ger.length > 0 && !/Não fiz nada/.test(final) && !!feito.trim() && ger[0].conteudo.length <= 60000 + 2000, `${ger.length} pedido(s) · ${ger[0] ? ger[0].conteudo.length : 0} caracteres · ${final.slice(-120)}`);
  await tirar(s.p, "B3-gerar-60mil-resultado-claro.png");
  ok("B/G: sem erro de página", !s.erros.length, s.erros.join(" | "));
  await s.ctx.close();
}

// ---- T: barra do editor --------------------------------------------------------------------------------
const RESUMO = "<h2>Cláusula penal</h2>" + Array.from({ length: 30 }, (_, i) => `<p>Parágrafo ${i + 1} do resumo sintético: a cláusula penal prefixa as perdas e danos e pode ser reduzida pelo juiz (art. 413).</p>`).join("");
for (const [w, h, toque, alvo] of [[820, 1180, true, 40], [1180, 820, true, 40], [1024, 768, true, 40], [1366, 860, false, 30], [390, 844, true, 44], [360, 780, true, 44]]) {
  const s = await abrir({ viewport: { width: w, height: h }, ...(toque ? { hasTouch: true, isMobile: true } : {}) });
  await s.p.evaluate((html) => { const st = window.app.store; const pg = st.addResumo({ titulo: "Resumo sintético da barra", conteudoHTML: html }); window.app.navigate("resumos", { abrirPagina: pg.id }); }, RESUMO);
  await s.p.waitForSelector("[data-cad-editor]"); await s.p.waitForTimeout(500);
  const m = await s.p.evaluate(() => {
    const tb = document.querySelector(".cad-pagina .rt-toolbar") || document.querySelector(".rt-toolbar"), r = (b) => b.getBoundingClientRect();
    const bts = [...tb.querySelectorAll(".rt-btn")].filter((b) => b.offsetParent);
    const sw = [...tb.querySelectorAll(".rt-swatch")].filter((b) => b.offsetParent);
    const alvo = (b) => { const a = getComputedStyle(b, "::after"); const x = r(b); const ins = a.content && a.content !== "none" ? -parseFloat(a.top) : 0; return { l: x.left - ins, r: x.right + ins, t: x.top - ins, b: x.bottom + ins }; };
    const as = sw.map(alvo);
    let sobrepoe = 0;
    for (let i = 0; i < as.length; i++) for (let j = i + 1; j < as.length; j++) { const a = as[i], b = as[j]; if (a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5) sobrepoe++; }
    return { coarse: matchMedia("(pointer:coarse)").matches, botao: [Math.min(...bts.map((b) => Math.round(r(b).height))), Math.min(...bts.map((b) => Math.round(r(b).width)))], swatch: Math.round(r(sw[0]).width), alvoSwatch: Math.round(as[0].r - as[0].l), sobrepoe, barraAlt: Math.round(r(tb).height), rola: tb.scrollWidth > tb.clientWidth + 1, visiveis: bts.filter((b) => r(b).right <= r(tb).right + 1 && r(b).left >= r(tb).left - 1).length, total: bts.length };
  });
  const rot = `${w}×${h} ${toque ? "toque" : "mouse"}`;
  ok(`T ${rot}: botões de ${alvo} px`, m.botao[0] === alvo && m.botao[1] >= alvo, JSON.stringify(m));
  if (w > 700 && toque) {
    ok(`T ${rot}: amostras de 22 px com alvo de 40 px, sem alvos sobrepostos`, m.swatch === 22 && m.alvoSwatch === 40 && m.sobrepoe === 0);
    ok(`T ${rot}: os 23 botões à vista, sem rolagem`, !m.rola && m.visiveis === m.total);
  }
  if (w === 1366) ok("T 1366 mouse: amostras de 17 px como antes", m.swatch === 17);
  if (w <= 700) {
    ok(`T ${rot}: celular sem mudança no desenho (amostras 24 px, rolagem)`, m.swatch === 24 && m.rola);
    // Frente 65 (D-65a): alvo das amostras de 44 × 44 exatos, sem sobreposição (com inset −11 eram 46 px e 2 px sobrepostos).
    ok(`T ${rot}: alvo das amostras de 44 px, sem alvos sobrepostos`, m.alvoSwatch === 44 && m.sobrepoe === 0, `alvo ${m.alvoSwatch} · sobreposições ${m.sobrepoe}`);
  }
  if (w > 700) await temas(s.p, `T-barra-${w}x${h}-${toque ? "toque" : "mouse"}`);
  // D-64e (pedido da auditora): no tablet com toque a barra não fica fixa; rola com a página. Com mouse e no
  // celular continua fixa (sticky), como antes.
  const fixa = !(w > 700 && toque);
  await s.p.evaluate(() => document.querySelector("[data-cad-editor] p:last-child").scrollIntoView({ block: "end" })); await s.p.waitForTimeout(400);
  const rol = await s.p.evaluate(() => { const tb = document.querySelector(".cad-pagina .rt-toolbar"), r = tb.getBoundingClientRect(); return { position: getComputedStyle(tb).position, top: Math.round(r.top), bottom: Math.round(r.bottom) }; });
  ok(`T ${rot}: barra ${fixa ? "fixa (sticky) ao rolar" : "rola com a página (static)"}`, fixa ? rol.position === "sticky" && rol.bottom > 0 : rol.position === "static" && rol.bottom <= 0, JSON.stringify(rol));
  if (w > 700) await tirar(s.p, `T-barra-${w}x${h}-${toque ? "toque" : "mouse"}-rolado-claro.png`);
  ok(`T ${rot}: sem erro de página`, !s.erros.length, s.erros.join(" | "));
  await s.ctx.close();
}

const falhas = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - falhas} OK, ${falhas} FALHA`);
fs.writeFileSync(path.join(OUT, "resultado-e2e-escopo-64.txt"), res.join("\n") + `\n${res.length - falhas} OK, ${falhas} FALHA\n`);
process.exit(falhas ? 1 : 0);

// Ponta a ponta, modo foco:
// 1) Lei Seca em tela de toque: a barra de ações aparece inteira, cada ação responde ao toque, o
//    painel «Aa» cabe na tela; «Anotar» com trecho selecionado liga a nota ao trecho; «Completar o artigo» mostra os níveis e as ações.
// 2) Aviso passageiro: nunca cobre a questão, as alternativas, o rodapé nem os botões flutuantes, no
//    início, no meio e no fim da rolagem; curto, longo, com botão, dois juntos e «carregando».
// 3) Cabeçalho do foco: «Próximo» e «Fechar» não se sobrepõem.
// 320, 360, 390, celular deitado (toque) e computador; claro e escuro. E2E_FOTOS=<pasta> grava capturas.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import path from "node:path";
import { popularMentor } from "./popular-mentor.mjs";
import { popularCheio, medirCorte } from "./popular-cheio.mjs";
const CANAL = process.env.E2E_CANAL || "msedge", APP = process.env.E2E_APP || "http://localhost:1420", FOTOS = process.env.E2E_FOTOS;
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const CURTO = "Aviso sintético.", LONGO = "Aviso sintético longo, para conferir a quebra em várias linhas: não consegui concluir a operação agora; confira a conexão e tente de novo em instantes.";

// Elementos (seletor) que o retângulo do aviso, do rodapé ou dos botões flutuantes encobre.
const cobertos = () => {
  const palco = document.querySelector(".fq-palco"), cx = palco.getBoundingClientRect(), vis = (e) => e?.checkVisibility();
  const cruza = (a, b) => a.width > 0 && b.width > 0 && a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
  const avisos = [...document.querySelectorAll("#toasts .toast")].map((e) => e.getBoundingClientRect());
  const fabs = ["#chat-fab", "#lem-fab .lf-btn", "#crono-fab .cf-btn"].map((s) => document.querySelector(s)).filter(vis);
  const dica = document.querySelector(".tip-portal.tip-on"); const rd = dica ? [dica.getBoundingClientRect()] : []; // não recebe toque: só importa sobre o texto
  const out = new Set();
  // No palco vale a parte visível (o que passou da borda está fora da tela, não coberto).
  for (const e of palco.querySelectorAll(".fq-stage > *, .fq-qenun, .alt, .btn")) {
    const r = e.getBoundingClientRect(), t = Math.max(r.top, cx.top), b = Math.min(r.bottom, cx.bottom); if (b <= t) continue;
    for (const a of [...avisos, ...rd, ...fabs.map((f) => f.getBoundingClientRect())]) if (cruza(a, { left: r.left, right: r.right, top: t, bottom: b, width: r.width })) out.add("palco ." + String(e.className).split(" ")[0]);
  }
  const rod = [...document.querySelectorAll(".fq-rodape button, .fq-rodape summary, .fq-rodape kbd")].filter(vis);
  for (const a of avisos) for (const e of [...rod, ...fabs, ...document.querySelectorAll(".fq-top button")]) if (cruza(a, e.getBoundingClientRect())) out.add("aviso sobre " + (e.id || e.className || e.tagName));
  for (const f of fabs) for (const e of rod) if (cruza(f.getBoundingClientRect(), e.getBoundingClientRect())) out.add("flutuante sobre " + (e.className || e.tagName));
  const fora = avisos.some((a) => a.left < 0 || a.right > innerWidth + 0.5 || a.top < 0 || a.bottom > innerHeight);
  return { dica: dica?.textContent, avisos: avisos.length, fora, cobre: [...out], palco: Math.round(cx.height), top: palco.scrollTop, resto: Math.round(palco.scrollHeight - palco.clientHeight - palco.scrollTop), restoCartao: (() => { const c = palco.querySelector(".fq-qcard"); return c && /auto|scroll/.test(getComputedStyle(c).overflowY) ? Math.round(c.scrollHeight - c.clientHeight - c.scrollTop) : 0; })() };
};

for (const [w, h, movel] of [[320, 640, true], [360, 780, true], [390, 844, true], [844, 390, true], [1024, 768, false], [1366, 860, false]]) {
  const cx = await abrirPerfil("avisos-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, ignoreDefaultArgs: ["--hide-scrollbars"], serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await cx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  await cx.clock.install({ time: new Date("2026-12-09T10:00:00") });
  const p = cx.pages()[0]; p.setDefaultTimeout(5000); const errs = []; p.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popularMentor(p, {}); await popularCheio(p);
  await p.evaluate(() => { for (const i of window.app.store.get().indicacoes) if (i.tipo === "lei" && i.modo === "memoria") i.texto = "Art. 1º " + "O texto sintético do artigo ocupa a tela inteira, sem relação com lei real, para conferir a leitura. ".repeat(14); });
  await p.evaluate(() => window.app.store.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa-sintetica" })); // a rede está bloqueada
  const tocar = async (sel) => { const l = p.locator(sel).first(); await (movel ? l.tap() : l.click()); await p.waitForTimeout(200); };
  const foto = async (n) => { if (FOTOS) await p.screenshot({ path: path.join(FOTOS, `${n}.png`) }); };
  const limpar = () => p.evaluate(() => document.querySelector("#toasts")?.replaceChildren()).then(() => p.waitForTimeout(80));
  const sair = async () => { await p.evaluate(() => document.querySelector('[data-action="sair-foco"]')?.click()); await p.waitForTimeout(200); };
  const js = async (...ss) => { for (const s of ss) { await p.evaluate((x) => { const e = document.querySelector(x); if (!e) throw new Error("sem " + x); e.click(); }, s); await p.waitForTimeout(450); } };
  // Mesmo elemento e mesmas classes do toast() do app: na versão compilada não há como importar o módulo.
  const avisar = async (lista) => { await p.evaluate((l) => { let c = document.querySelector("#toasts"); for (const [m, acao, carga] of l) { const t = document.createElement("div"); t.className = `toast show ${carga ? "toast-load" : "toast-ok"}`; t.innerHTML = `${carga ? '<span class="mini-spin"></span>' : ""}<span class="toast-msg"></span>${acao ? '<button class="toast-acao">Desfazer</button>' : ""}`; t.querySelector(".toast-msg").textContent = m; c.append(t); } }, lista); await p.waitForTimeout(450); };

  // Cabeçalho: «Próximo», «Fechar» e os demais não se encostam, e cada um recebe o próprio toque.
  const cabecalho = async (nome, T, tema) => {
    const medir = (txt) => p.evaluate((txt) => {
      const e = document.querySelector(".fq-prog-txt"), antes = e.innerHTML; if (txt) e.innerHTML = txt;
      const bs = [...document.querySelectorAll(".fq-top button")].filter((b) => b.checkVisibility()), es = [...bs, e], chave = (b) => b.matches(".fq-nav, .fq-sair, .fq-prog-txt"), rs = es.map((b) => b.getBoundingClientRect()); let folga = 99; const ruins = [];
      rs.forEach((a, i) => rs.forEach((b, j) => { if (j > i && (chave(es[i]) || chave(es[j]))) folga = Math.min(folga, Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom)); }));
      for (const b of bs) { const r = b.getBoundingClientRect(); for (const f of [0.15, 0.5, 0.85]) if (!b.disabled && !b.contains(document.elementFromPoint(r.left + r.width * f, r.top + r.height / 2))) ruins.push(b.dataset.action); if (r.left < 0 || r.right > innerWidth) ruins.push("fora " + b.dataset.action); }
      const o = { folga: Math.round(folga * 10) / 10, barra: Math.round(document.querySelector(".fq-prog-bar").getBoundingClientRect().width), ruins, tem: !!document.querySelector('.fq-top [data-action="foco-proximo"]') && !!document.querySelector('.fq-top [data-action="sair-foco"]') }; e.innerHTML = antes; return o;
    }, txt);
    const m = [await medir(), await medir("<b>188</b><i>/</i>200")];
    ok(`${nome} ${T}: «Próximo» e «Fechar» separados no cabeçalho, também com contagem de três dígitos`, m.every((x) => x.tem && x.folga >= 8 && x.barra >= 20 && !x.ruins.length), JSON.stringify(m)); await foto(`topo-${nome.replace(/ /g, "-").toLowerCase()}-${w}-${tema}`);
  };
  // «Anotar» com trecho selecionado. O navegador de teste não seleciona por toque longo (nem em página
  // neutra): a seleção vem por script, que dispara os mesmos eventos; os toques nos botões são reais.
  const anotarTrecho = async (T, tema) => {
    const TRECHO = "conferir a leitura", NOTA = `Nota sintética ${tema}`; let erro = "", s0, s1, s2, s3, s4, m, fim, pop;
    const ver = () => p.evaluate(() => { const cx = document.querySelector(".fq-palco").getBoundingClientRect(), b = document.querySelector(".grifo-fut"), c = b?.querySelector(".gf-nota"), q = b?.getBoundingClientRect(), h = [...(CSS.highlights?.get("gf-trecho") || [])][0], r = h?.getBoundingClientRect(); const alvos = [...(b?.querySelectorAll("button") || [])].map((e) => e.getBoundingClientRect()); return { sel: getSelection().toString(), aberto: !!c && b.checkVisibility(), foco: !!c && document.activeElement === c, valor: c?.value, realce: h?.toString(), dentro: !!q && q.left >= 0 && q.right <= innerWidth && q.top >= 0 && q.bottom <= innerHeight, tapaTrecho: !!r && q.top < r.bottom && q.bottom > r.top, trechoVisivel: !!r && r.top >= cx.top && r.bottom <= cx.bottom, menor: alvos.length ? Math.round(Math.min(...alvos.flatMap((a) => [a.width, a.height]))) : 0 }; });
    // A 4ª ocorrência: o texto se repete, e a nota tem de ficar NESTA, não na primeira igual.
    const selecionar = () => p.evaluate((t) => { const w = document.createTreeWalker(document.querySelector(".fc-foco [data-art-corpo]"), NodeFilter.SHOW_TEXT); let n, k = 0; while ((n = w.nextNode())) for (let i = n.textContent.indexOf(t); i >= 0; i = n.textContent.indexOf(t, i + 1)) if (++k === 4) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + t.length); const palco = document.querySelector(".fq-palco"), c = palco.getBoundingClientRect(); palco.scrollTop += r.getBoundingClientRect().top - c.top - c.height / 2; getSelection().removeAllRanges(); getSelection().addRange(r); return; } throw new Error("sem trecho"); }, TRECHO);
    try {
      await selecionar(); if (!movel) await p.evaluate(() => document.dispatchEvent(new MouseEvent("mouseup"))); await p.waitForTimeout(600); s0 = await ver(); await foto(`anotar-1selecao-${w}-${tema}`);
      await tocar('[data-action="lf-anotar"]'); await p.waitForTimeout(700); s1 = await ver(); await foto(`anotar-2campo-${w}-${tema}`);
      // Navegador que mantém a seleção viva: os eventos atrasados do toque não podem fechar o campo.
      if (movel) { await p.evaluate(() => { const h = [...(CSS.highlights?.get("gf-trecho") || [])][0]; if (h) { const r = document.createRange(); r.setStart(h.startContainer, h.startOffset); r.setEnd(h.endContainer, h.endOffset); getSelection().removeAllRanges(); getSelection().addRange(r); } document.dispatchEvent(new Event("touchend")); }); await p.waitForTimeout(500); s2 = await ver(); await tocar(".gf-nota"); }
      await p.keyboard.type(NOTA);
      if (movel && h > w) { await p.setViewportSize({ width: w, height: h - 290 }); await p.waitForTimeout(400); s3 = await ver(); await foto(`anotar-3teclado-${w}-${tema}`); await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(300); }
      s4 = await ver(); await tocar('[data-gf="nota-ok"]'); await p.waitForTimeout(400);
      const marca = () => p.evaluate((n) => { const st = window.app.store.get(), ms = st.marcacoes.filter((x) => x.nota === n), x = ms[0]; if (!x) return null; const ind = st.indicacoes.find((i) => i.id === x.alvoId), e = document.querySelector(`.fc-foco mark.mk[data-mid="${x.id}"]`); let pos = -1; for (let k = 0; k < 4; k++) pos = ind.texto.indexOf(x.texto, pos + 1); return { n: ms.length, texto: x.texto, cru: ind.texto.slice(x.inicio, x.fim), quarta: pos === x.inicio, artigo: document.querySelector(".fc-foco [data-art-corpo]")?.getAttribute("data-art-corpo") === x.alvoId, marcado: e?.textContent, id: x.id }; }, NOTA);
      m = await marca();
      // Sai do artigo e volta: a ligação vem dos dados, não da tela.
      await js('[data-action="foco-proximo"]'); const fora = await marca(); await js('[data-action="foco-anterior"]'); fim = { ...(await marca()), noOutro: fora?.marcado };
      await p.evaluate((id) => document.querySelector(`mark.mk[data-mid="${id}"]`).scrollIntoView({ block: "center" }), m.id); await p.waitForTimeout(300);
      await tocar(`.fc-foco mark.mk[data-mid="${m.id}"]`); pop = await p.evaluate(() => { const e = document.querySelector(".marca-pop"); return e?.checkVisibility() ? e.querySelector(".marca-pop-nota")?.textContent : null; }); await foto(`anotar-4ligada-${w}-${tema}`);
    } catch (e) { erro = String(e.message).split("\n")[0]; }
    const bom = (s) => s?.aberto && s.trechoVisivel && s.realce === TRECHO && s.dentro && !s.tapaTrecho;
    ok(`Anotar ${T}: com trecho selecionado, o campo abre e o trecho continua realçado`, !erro && s0.sel === TRECHO && bom(s1) && s1.foco && (!movel || s1.menor >= 40), erro || JSON.stringify({ s0, s1 }));
    if (movel) ok(`Anotar ${T}: os eventos atrasados do toque não fecham o campo`, !erro && bom(s2), JSON.stringify(s2));
    if (movel && h > w) ok(`Anotar ${T}: com o teclado aberto, trecho e campo continuam à vista`, !erro && bom(s3) && s3.trechoVisivel && s3.valor === NOTA, JSON.stringify(s3));
    ok(`Anotar ${T}: a nota fica ligada ao trecho escolhido, e só a ele`, !erro && s4.valor === NOTA && m.n === 1 && m.texto === TRECHO && m.cru === TRECHO && m.quarta && m.artigo && m.marcado === TRECHO, erro || JSON.stringify({ s4, m }));
    ok(`Anotar ${T}: trocar de artigo e voltar mantém a ligação; tocar no trecho mostra a nota`, !erro && fim.marcado === TRECHO && !fim.noOutro && pop === NOTA, erro || JSON.stringify({ fim, pop }));
    await p.evaluate((n) => { document.body.click(); const st = window.app.store; for (const x of st.get().marcacoes.filter((y) => y.nota === n)) st.removerMarca(x.id); }, NOTA);
    await js('[data-action="foco-proximo"]', '[data-action="foco-anterior"]'); await limpar();
  };

  for (const tema of ["claro", "escuro"]) {
    const T = `${w}×${h} ${tema}`; await p.evaluate((t) => window.app.store.setConfig({ tema: t }), tema);
    // ---------- 1) Lei Seca: leitura em foco
    await p.evaluate(() => window.app.navigate("leiseca")); await p.waitForTimeout(300);
    await js('[data-action="modo"][data-modo="ler"]'); if (await p.locator('[data-action="abrir-lei"]').count()) await js('[data-action="abrir-lei"]');
    await js('[data-action="ler-foco-art"], [data-action="ler-foco"]');
    // O primeiro aviso é do próprio app: sem trecho selecionado, «Anotar» ensina o gesto.
    if (tema === "claro") { await js('[data-action="lf-anotar"]'); const m = await p.evaluate(cobertos); ok(`Lei Seca ${T}: aviso do app não cobre nada`, m.avisos >= 1 && !m.fora && !m.cobre.length, JSON.stringify(m)); }
    await limpar(); await p.evaluate(() => { document.querySelector(".fq-palco").scrollTop = 200; }); await p.waitForTimeout(400);
    const bar = await p.evaluate(() => { const bs = [...document.querySelectorAll(".lf-barra button, .lf-barra summary")].filter((e) => e.checkVisibility()), r = bs.map((e) => e.getBoundingClientRect()); return { n: bs.length, dentro: r.every((q) => q.left >= 0 && q.right <= innerWidth && q.bottom <= innerHeight), linhas: new Set(r.map((q) => Math.round(q.top))).size, menor: r.length ? Math.round(Math.min(...r.flatMap((q) => [q.width, q.height]))) : 0, semNome: bs.filter((e) => !(e.getAttribute("aria-label") || e.textContent.trim())).length, legenda: !!document.querySelector(".lf-legenda")?.checkVisibility() }; });
    ok(`Lei Seca ${T}: sete ações à vista, numa linha, com nome e alvo de pelo menos 40 px`, bar.n === 7 && bar.dentro && bar.linhas === 1 && bar.menor >= 40 && !bar.semNome && bar.legenda === !movel, JSON.stringify(bar));
    const livre = await p.evaluate(cobertos), lat = await p.evaluate(medirCorte);
    ok(`Lei Seca ${T}: barra e flutuantes não cobrem o texto nem um ao outro; nada rola para o lado`, !livre.cobre.length && lat.lateral <= 0 && livre.palco >= h * 0.5, JSON.stringify({ ...livre, lat }));
    await foto(`leiseca-${w}-${tema}`);
    await cabecalho("Lei Seca", T, tema);
    try { const n = () => p.evaluate(() => Number(document.querySelector(".fq-prog-txt b").textContent)), a = await n(); await tocar('[data-action="foco-proximo"]'); const b = await n(); await tocar('[data-action="foco-anterior"]'); ok(`Lei Seca ${T}: tocar em «Próximo» avança, sem fechar`, b === a + 1 && (await n()) === a, `${a} → ${b}`); } catch (e) { ok(`Lei Seca ${T}: tocar em «Próximo» avança, sem fechar`, false, String(e.message).split("\n")[0]); }
    await anotarTrecho(T, tema);
    let falhou = ""; const dicas = []; const estado = () => p.evaluate(() => { const i = window.app.store.get().indicacoes.filter((x) => x.tipo === "lei" && x.modo === "memoria"); return [i.filter((x) => x.favorito).length, i.filter((x) => x.dificil).length, i.filter((x) => x.pq).length, i.filter((x) => x.lido).length, Number(document.querySelector(".fq-prog-txt b").textContent)]; });
    try {
      const a = await estado(); for (const x of ["lf-fav", "lf-dif", "lf-pq"]) { await tocar(`[data-action="${x}"]`); if (movel) { const m = await p.evaluate(cobertos); if (m.cobre.some((c) => c.startsWith("palco"))) dicas.push(x, m.dica); } }
      const b = await estado(); if (movel) ok(`Lei Seca ${T}: a dica do toque não cobre o artigo`, !dicas.length, JSON.stringify(dicas)); ok(`Lei Seca ${T}: favorito, difícil e «o que mais cai» respondem`, [0, 1, 2].every((k) => Math.abs(b[k] - a[k]) === 1), `${a} → ${b}`);
      for (const x of ["lf-fav", "lf-dif", "lf-pq"]) await tocar(`[data-action="${x}"]`);
      await tocar(".lf-cfg > summary"); await p.waitForTimeout(200);
      const pop = await p.evaluate(() => { const e = document.querySelector(".lf-cfg-pop"), r = e.getBoundingClientRect(); const bs = [...e.querySelectorAll("button")]; return { l: r.left, t: r.top, r: innerWidth - r.right, b: innerHeight - r.bottom, dica: !!document.querySelector(".tip-portal.tip-on"), topo: Math.round(r.top - document.querySelector(".fq-top").getBoundingClientRect().bottom), botoes: bs.length, tapado: bs.slice(0, 3).filter((x) => { const q = x.getBoundingClientRect(), t = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return !x.contains(t); }).length }; });
      ok(`Lei Seca ${T}: painel «Aa» inteiro na tela`, [pop.l, pop.t, pop.r, pop.b].every((v) => v >= 0) && pop.botoes > 3 && !pop.tapado && (!movel || (!pop.dica && pop.topo >= 0)), JSON.stringify(pop)); await foto(`leiseca-aa-${w}-${tema}`);
      await tocar('.lf-cfg-pop [data-k="tamanho"][data-v="grande"]'); ok(`Lei Seca ${T}: mudar o tamanho da letra pelo painel`, (await p.getAttribute(".fc-foco", "data-ler-tam")) === "grande");
      await tocar('.lf-cfg-pop [data-k="tamanho"][data-v="media"]'); await tocar(".lf-cfg > summary");
      const c = await estado(); await tocar('[data-action="lf-lido"]'); const d = await estado();
      ok(`Lei Seca ${T}: «lido» marca e avança`, d[4] === c[4] + 1 && d[3] === c[3] + 1, `${c} → ${d}`);
      await limpar(); await tocar('[data-action="lf-ia"]'); await p.waitForTimeout(500);
      const ia = await p.evaluate(() => { const e = document.querySelector(".mm-overlay .pr-campo"), b = document.querySelector('.mm-overlay [data-action="pr-enviar"]'); if (!e || !b) return null; b.scrollIntoView({ block: "nearest" }); const q = b.getBoundingClientRect(); return { porCima: b.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)), dentro: q.left >= 0 && q.right <= innerWidth && q.bottom <= innerHeight }; });
      ok(`Lei Seca ${T}: «perguntar à IA» abre a janela por cima do foco`, !!ia?.porCima && ia.dentro, JSON.stringify(ia)); await foto(`leiseca-ia-${w}-${tema}`);
      await p.keyboard.press("Escape"); await p.waitForTimeout(350);
      ok(`Lei Seca ${T}: fechar a janela volta à leitura em foco`, await p.evaluate(() => !document.querySelector(".mm-overlay") && !!document.querySelector(".fc-foco .lf-artigo")));
    } catch (e) { falhou = String(e.message).split("\n")[0]; }
    ok(`Lei Seca ${T}: todas as ações puderam ser tocadas`, !falhou, falhou);
    await p.evaluate(() => { for (const i of window.app.store.get().indicacoes) i.lido = false; });
    await limpar(); await avisar([[LONGO]]); const avl = await p.evaluate(cobertos); ok(`Lei Seca ${T}: aviso não cobre o artigo nem as ações`, avl.avisos === 1 && !avl.fora && !avl.cobre.length, JSON.stringify(avl)); await foto(`leiseca-aviso-${w}-${tema}`);
    await limpar(); await sair();
    // Completar o artigo
    falhou = ""; let cl = {};
    try {
      await p.evaluate(() => window.app.navigate("leiseca")); await p.waitForTimeout(300);
      await js('[data-action="modo"][data-modo="estudar"]', '[data-action="estudar-cloze"]'); await limpar();
      await tocar('[data-action="cl-nivel"][data-nivel="dificil"]'); await p.waitForTimeout(400);
      cl = await p.evaluate(() => { const r = [...document.querySelectorAll(".cl-barra button")].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect()); return { n: r.length, dentro: r.every((q) => q.left >= 0 && q.right <= innerWidth && q.bottom <= innerHeight), nivel: document.querySelector(".cl-nivel.on")?.dataset.nivel }; });
      cl.cobre = (await p.evaluate(cobertos)).cobre; await foto(`completar-${w}-${tema}`);
      await tocar('[data-action="cl-revelar"]'); cl.revelou = await p.evaluate(() => !document.querySelector(".cl-hide:not(.on)"));
    } catch (e) { falhou = String(e.message).split("\n")[0]; }
    ok(`Completar o artigo ${T}: níveis e ações à vista e respondendo`, !falhou && cl.n === 7 && cl.dentro && cl.nivel === "dificil" && cl.revelou && !cl.cobre.length, falhou || JSON.stringify(cl));
    await sair();

    // ---------- 2) Avisos sobre a questão
    for (const [nome, rota] of [["questao", "pratica"], ["certo-errado", "pratica-ce"], ["flashcard", "flashcards"]]) {
      await p.evaluate((r) => { window.app.store.get().tentativas.length = 0; window.app.navigate(r, { topicoId: window.__topicoExtenso }); }, rota); await p.waitForTimeout(400);
      await js('[data-action="praticar-agora"], [data-action="entrar-foco"]'); await p.evaluate(() => document.body.classList.remove("fabs-ocultos")); await limpar(); await p.waitForTimeout(300);
      await cabecalho(nome, T, tema);
      const antes = await p.evaluate(cobertos);
      for (const [rot, lista] of [["curto", [[CURTO]]], ["longo com botão", [[LONGO, true]]], ["dois juntos", [[CURTO], [LONGO]]], ["carregando", [["Consultando a IA…", false, true]]]]) {
        const ruins = [];
        for (const [pos, f] of [["início", 0], ["meio", 0.5], ["fim", 1]]) {
          await p.evaluate((v) => { const e = document.querySelector(".fq-palco"); e.scrollTop = Math.round((e.scrollHeight - e.clientHeight) * v); const c = document.querySelector(".fq-qcard"); if (c) c.scrollTop = (c.scrollHeight - c.clientHeight) * v; }, f);
          await avisar(lista); const m = await p.evaluate(cobertos);
          if (m.avisos !== lista.length || m.fora || m.cobre.length || (f === 1 && nome !== "flashcard" && (m.resto > 2 || m.restoCartao > 2))) ruins.push({ pos, ...m });
          if (rot === "longo com botão" || (rot === "curto" && f === 0.5)) await foto(`${nome}-${rot.split(" ")[0]}-${w}-${tema}-${["1inicio", "2meio", "3fim"][f * 2]}`);
          await limpar();
        }
        ok(`${nome} ${T}, aviso ${rot}: não cobre nada no início, no meio nem no fim`, !ruins.length, JSON.stringify(ruins));
      }
      await p.evaluate(() => { document.querySelector(".fq-palco").scrollTop = 0; }); const dep = await p.evaluate(cobertos);
      ok(`${nome} ${T}: sem aviso, a área de leitura volta ao tamanho`, dep.palco === antes.palco, `${antes.palco} → ${dep.palco}`);
      if (movel && nome === "questao") { await p.evaluate(() => document.querySelector(".fq-qcard .alt-riscar").scrollIntoView({ block: "center" })); await tocar(".fq-qcard .alt-riscar"); const m = await p.evaluate(cobertos); ok(`questao ${T}: riscar funciona e a dica do toque não cobre a alternativa`, !m.dica && (await p.locator(".fq-qcard .alt.riscada").count()) === 1, JSON.stringify(m)); await tocar(".fq-qcard .alt-riscar"); }
      // Aviso que já estava na tela quando a questão muda (o palco é recriado).
      if (nome === "questao") { await avisar([[LONGO]]); await p.evaluate(() => document.querySelectorAll(".fq-qcard .alt-btn")[1].click()); await js('[data-action="confirmar-resposta"]'); const m = await p.evaluate(cobertos); ok(`questao ${T}: aviso continua sem cobrir depois de responder`, m.avisos >= 1 && !m.cobre.length, JSON.stringify(m)); await limpar(); }
      await sair();
    }
  }
  ok(`${w}×${h}: sem erros de página`, !errs.length, errs[0] || "");
  await cx.close();
}
const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - f} OK, ${f} FALHA`); process.exit(f ? 1 : 0);

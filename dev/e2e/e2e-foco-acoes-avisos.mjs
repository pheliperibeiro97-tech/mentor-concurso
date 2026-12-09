// Ponta a ponta, modo foco:
// 1) Lei Seca em tela de toque: a barra de ações aparece inteira, cada ação responde ao toque, o
//    painel «Aa» cabe na tela; «Completar o artigo» mostra os níveis e as ações.
// 2) Aviso passageiro: nunca cobre a questão, as alternativas, o rodapé nem os botões flutuantes, no
//    início, no meio e no fim da rolagem; curto, longo, com botão, dois juntos e «carregando».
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
      const ia = await p.evaluate(() => { const e = document.querySelector(".mm-overlay #ia-pergunta"), b = document.querySelector('.mm-overlay [data-ia="perguntar"]'); if (!e || !b) return null; b.scrollIntoView({ block: "nearest" }); const q = b.getBoundingClientRect(); return { porCima: b.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)), dentro: q.left >= 0 && q.right <= innerWidth && q.bottom <= innerHeight }; });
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

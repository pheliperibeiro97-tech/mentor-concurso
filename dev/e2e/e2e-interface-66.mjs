// Ponta a ponta (Frente 66: interface pré-v0.36.0). node e2e-interface-66.mjs <saida>
// Sem IA (nenhuma chave real, nenhuma chamada sai da máquina). Dados só sintéticos, gerados aqui.
//  C  D-66a/D-66a-q: cartão da correção com espelho estruturado (placar, critérios «heurística» à vista,
//     selos por item, rodapé, sem blockquote, 0 «»), Comparar lado a lado; correção SEM espelho (texto
//     livre: área limpa, 0 «»); SENTENÇA (eixos e base legal); só métricas offline (aviso à vista).
//  G  D-66b: abas «Materiais | Aulas gravadas», rota gravacoes fora da barra com Materiais aceso, paleta,
//     «ouvir neste ponto» (evento mentor:ouvir-aula) ainda abre Aulas gravadas.
//  T  D-66c (revisto pelo usuário): tema → Mentor → cronômetro no topo, mesma altura, mesmo vão, centros
//     alinhados, parado e contando, 1366/390/360 com toque/1920; acompanha o recolher da barra lateral;
//     painel abre abaixo da pílula; no modo foco o cronômetro volta a ser botão flutuante.
//  F  D-66d: nenhum maximize-2 na página; o chat alterna maximize ↔ minimize.
//  E  D-66f (a): espelho da banca colado pelo usuário: campo recolhido, gravação aparada, pílula no histórico,
//     ausência quando vazio, recarga, impressão com aspas comuns; o campo não aparece na sentença.
//  M  D-66e: compositor em pílula (clipe dentro; microfone e enviar fora; enviar suave com o campo vazio;
//     placeholder em uma linha; 16 px no celular).
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

// ---- dados sintéticos ---------------------------------------------------------------------------------
const ESPELHO = {
  itens: [
    { titulo: "Natureza", situacao: "ENFRENTADO", observacao: "afirma que a cláusula é «pacto acessório»." },
    { titulo: "Redução", situacao: "PARCIAL", observacao: "cita «manifestamente excessiva», mas não o «cumprimento parcial»." },
    { titulo: "Espécies", situacao: "AUSENTE", observacao: "não distingue as espécies." },
  ],
  mesoestrutura: "Três parágrafos, sem conclusão.", microestrutura: "Evite repetir «cláusula».",
  nota: 6.5, veredito: "Regular", memoriaCalculo: "3 + 2 + 1,5.",
  pontosFortes: ["Conceito correto."], comoMelhorar: ["Enfrente o «cumprimento parcial»."],
};
const CRIT = [
  { criterio: "Estrutura", nota: "boa", obs: "3 parágrafos." }, { criterio: "Coesão", nota: "baixa", obs: "Poucos conectivos." },
  { criterio: "Coerência / clareza", nota: "boa", obs: "Frases adequadas." }, { criterio: "Vocabulário / repetição", nota: "média", obs: "cláusula (4x)." },
];
const base = (id, extra) => ({ id, tipo: "discursiva", enunciado: `Enunciado sintético ${id}.`, texto: "Resposta sintética do aluno.\n\nSegundo parágrafo.", data: "2026-12-15T14:00:00.000Z", ...extra });
const REDACOES = [
  base("red_com_espelho", { correcao: { palavras: 46, paragrafos: 3, frases: 3, comIA: true, itensPct: 50, espelho: ESPELHO, criterios: CRIT, nota: "Correção de mérito pela IA (confira) + métricas estruturais.", feedbackIA: { texto: "texto salvo (não exibido quando há espelho)", fontesWeb: [] } },
    espelhoPrevio: { itens: [{ titulo: "Natureza", esperado: "Pacto acessório." }, { titulo: "Redução", esperado: "Art. 413." }] } }),
  base("red_texto_livre", { correcao: { palavras: 10, paragrafos: 2, frases: 2, comIA: true, itensPct: null, criterios: CRIT, nota: "Correção da IA com busca na web (confira a fonte oficial).", feedbackIA: { texto: "**Avaliação.** O aluno escreve «pacto acessório».\n\n- Falta «cumprimento parcial».", fontesWeb: [] } } }),
  base("red_sentenca", { tipo: "sentenca", correcao: { palavras: 300, paragrafos: 9, frases: 20, comIA: true, itensPct: 75, criterios: CRIT, nota: "Correção de mérito pela IA (confira) + métricas estruturais.", feedbackIA: { texto: "x", fontesWeb: [] },
    espelho: { itens: [{ titulo: "Relatório", situacao: "ENFRENTADO", observacao: "completo" }], eixos: [{ nome: "Estrutura", situacao: "Conforme", observacao: "ok" }], baseLegal: [{ dispositivo: "art. 413 do CC", veredito: "correto" }], nota: 8, veredito: "Bom", comoMelhorar: ["Dispositivo mais claro."] } } }),
  base("red_offline", { correcao: { palavras: 10, paragrafos: 2, frases: 2, criterios: CRIT, nota: "Métricas estruturais offline. Falha ao consultar a IA: sem conexão." } }),
];

async function sessao(w, h, toque = false) {
  const ctx = await abrirPerfil("e66-", { channel: CANAL, headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, ...(toque ? { hasTouch: true, isMobile: true } : {}) });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2000); await popular(p);
  await p.evaluate(async (reds) => {
    const s = window.app.store; s.get().redacoes = reds;
    s.novaGravacao({ titulo: "Aula sintética", origem: "importada" });
    await s.gravarAgora();
  }, REDACOES);
  await p.reload(); await p.waitForTimeout(1800);
  return { ctx, p, erros };
}
const ir = async (p, rota) => { await p.evaluate((r) => window.app.navigate(r), rota); await p.waitForTimeout(600); };
const tema = async (p, t) => { await p.evaluate((x) => window.app.store.setConfig({ tema: x }), t); await p.waitForTimeout(300); };

// ---------------- C + G + F + M em 1366 (mouse) e 390 (toque), dois temas ----------------
for (const [w, h, toque] of [[1366, 860, false], [390, 844, true]]) {
  const { ctx, p, erros } = await sessao(w, h, toque);
  for (const t of ["claro", "escuro"]) {
    await tema(p, t); const id = `${w}-${t}`;
    // C
    await ir(p, "correcao");
    // O texto livre é o único cartão com texto corrido: é nele que roda o «digitando» da 1ª pintura.
    await p.waitForFunction(() => !!document.querySelector(".correcao-item .cor-feedback-txt li"), null, { timeout: 30000 });
    const c = await p.evaluate(() => {
      const card = (id) => [...document.querySelectorAll(".correcao-item")].find((x) => x.querySelector(`[data-id="${id}"]`));
      const vis = (el) => !!el && el.checkVisibility();
      const r = (el) => el.getBoundingClientRect();
      const e = card("red_com_espelho"), l = card("red_texto_livre"), s = card("red_sentenca"), o = card("red_offline");
      const ordem = [".cor-placar", ".cor-criterios", ".cor-mentor", ".cor-rodape"].map((q) => r(e.querySelector(q)).top);
      return {
        bq: document.querySelectorAll(".correcao-item blockquote").length,
        guil: [...document.querySelectorAll(".correcao-item")].reduce((a, x) => a + (x.textContent.match(/[«»]/g) || []).length, 0),
        nota: e.querySelector(".cor-kpi-nota b")?.textContent, veredito: e.querySelector(".cor-veredito")?.textContent, pct: e.querySelector(".cor-kpi-itens b")?.textContent,
        crit: [...e.querySelectorAll(".criterio")].filter(vis).length, heur: /heurística/.test(e.textContent),
        selos: [...e.querySelectorAll(".cor-itens .cor-sit")].map((x) => x.textContent + ":" + x.className.split(" ").pop()),
        ordem: ordem.every((v, i) => i === 0 || v > ordem[i - 1]), salvoEscondido: !/texto salvo/.test(e.textContent),
        rodape: !!e.querySelector(".cor-rodape .cor-resposta") && !!e.querySelector(".cor-rodape .cor-espelho") && /46 palavras · 3 parágrafos · 3 frases/.test(e.querySelector(".cor-metricas")?.textContent || ""),
        enun: vis(e.querySelector(".cor-enun-txt")),
        livre: !!l.querySelector(".cor-mentor .cor-feedback-txt li") && !l.querySelector(".cor-placar .cor-kpi-nota") && /busca na web/.test(l.textContent),
        sentenca: /Estrutura da sentença/.test(s.textContent) && /Base legal/.test(s.textContent) && /art\. 413 do CC/.test(s.textContent),
        offline: !o.querySelector(".cor-mentor") && vis(o.querySelector(".cor-aviso .cor-nota-tag")) && /Falha ao consultar a IA/.test(o.textContent),
        fora: [...document.querySelectorAll(".correcao-item *")].filter((x) => { const cc = x.closest(".correcao-item"); return r(x).right > r(cc).right + 1 && x.checkVisibility(); }).length,
      };
    });
    ok(`C ${id}: sem blockquote e sem «» na tela (4 cartões)`, c.bq === 0 && c.guil === 0, JSON.stringify({ bq: c.bq, guil: c.guil }));
    ok(`C ${id}: placar com nota, veredito e % dos itens`, c.nota === "6,5" && c.veredito === "Regular" && c.pct === "50%", JSON.stringify([c.nota, c.veredito, c.pct]));
    ok(`C ${id}: 4 critérios à vista, rotulados heurística`, c.crit === 4 && c.heur);
    ok(`C ${id}: selos por item com a cor da situação`, JSON.stringify(c.selos) === JSON.stringify(["Enfrentado:cor-sit-ok", "Parcial:cor-sit-parcial", "Ausente:cor-sit-falta"]), JSON.stringify(c.selos));
    ok(`C ${id}: ordem placar → critérios → correção → rodapé; enunciado à vista; rodapé com resposta, espelho e métricas`, c.ordem && c.enun && c.rodape && c.salvoEscondido);
    ok(`C ${id}: sem espelho = texto livre na área limpa; sentença com eixos e base legal; só offline com o aviso`, c.livre && c.sentenca && c.offline, JSON.stringify({ l: c.livre, s: c.sentenca, o: c.offline }));
    ok(`C ${id}: nada sai da largura do cartão`, c.fora === 0, `${c.fora}`);
    if (t === "claro") {
      const sel = '.correcao-item:has([data-id="red_com_espelho"])';
      await p.evaluate((s) => document.querySelector(s).querySelector('[data-action="cor-comparar"]').click(), sel); await p.waitForTimeout(250);
      const cmp = await p.evaluate((s) => { const e = document.querySelector(s); const a = e.querySelector(".cor-resposta-lado").getBoundingClientRect(), b = e.querySelector(".cor-mentor").getBoundingClientRect(); return { lado: a.right <= b.left + 1 && a.width > 100, empilha: a.bottom <= b.top + 1, vis: e.querySelector(".cor-resposta-lado").checkVisibility() }; }, sel);
      ok(`C ${id}: Comparar mostra sua resposta ${w > 700 ? "ao lado" : "acima"} da correção`, cmp.vis && (w > 700 ? cmp.lado : cmp.empilha), JSON.stringify(cmp));
      await p.evaluate((s) => document.querySelector(s).querySelector('[data-action="cor-comparar"]').click(), sel);
      await p.screenshot({ path: path.join(OUT, `e66-correcao-${id}.png`), fullPage: false });
    }
    // G
    await ir(p, "documentos");
    const g1 = await p.evaluate(() => ({ abas: [...document.querySelectorAll(".materiais-abas button")].map((b) => b.textContent + (b.classList.contains("on") ? "*" : "")), barra: !!document.querySelector('.sidebar .nav-item[data-rota="gravacoes"]') }));
    await p.click('[data-materiais-aba="gravacoes"]'); await p.waitForTimeout(600);
    const g2 = await p.evaluate(() => ({ rota: document.querySelector(".content")?.dataset.rota, h1: document.querySelector(".content h1")?.textContent, on: document.querySelector(".materiais-abas .on")?.textContent, acesa: document.querySelector(".sidebar .nav-item.ativo")?.dataset.rota }));
    ok(`G ${id}: abas nas duas telas; «Aulas gravadas» navega e a barra não tem mais a entrada`, JSON.stringify(g1.abas) === JSON.stringify(["Materiais*", "Aulas gravadas"]) && !g1.barra && g2.rota === "gravacoes" && g2.on === "Aulas gravadas" && g2.h1 === "Aulas gravadas", JSON.stringify({ g1, g2 }));
    if (!toque) ok(`G ${id}: em Aulas gravadas a barra acende Materiais`, g2.acesa === "documentos", g2.acesa);
    await p.click('[data-materiais-aba="documentos"]'); await p.waitForTimeout(500);
    await p.evaluate(() => window.dispatchEvent(new CustomEvent("mentor:ouvir-aula", { detail: { id: window.app.store.gravacoes()[0].id, t: 0 } }))); await p.waitForTimeout(800);
    ok(`G ${id}: «ouvir neste ponto» do chat ainda abre Aulas gravadas`, await p.evaluate(() => document.querySelector(".content")?.dataset.rota === "gravacoes"));
    // F + M
    await ir(p, "documentos");
    await p.evaluate(() => window.app.perguntarNoChat()); await p.waitForTimeout(700);
    const m = await p.evaluate(() => {
      const ci = document.querySelector("#chat-panel .chat-input"), campo = ci.querySelector(".chat-campo"), ta = ci.querySelector("#chat-in"), R = (e) => e.getBoundingClientRect(), cs = (e) => getComputedStyle(e);
      const dentro = (a) => R(a).left >= R(campo).left - 0.5 && R(a).right <= R(campo).right + 0.5;
      return { raio: parseFloat(cs(campo).borderRadius), clip: dentro(ci.querySelector(".chat-clip")), mic: !dentro(ci.querySelector(".chat-mic")), env: !dentro(ci.querySelector("#chat-send")),
        semCaixa: cs(ci.querySelector("#chat-send")).backgroundColor === "rgba(0, 0, 0, 0)", corVazio: cs(ci.querySelector("#chat-send")).color, fonte: cs(ta).fontSize, umaLinha: ta.scrollHeight <= ta.clientHeight + 1, ph: ta.placeholder };
    });
    await p.fill("#chat-in", "Pergunta sintética"); await p.waitForTimeout(150);
    const corCheio = await p.evaluate(() => getComputedStyle(document.querySelector("#chat-send")).color);
    ok(`M ${id}: pílula com o clipe dentro; microfone e enviar fora e sem caixa`, m.raio >= 20 && m.clip && m.mic && m.env && m.semCaixa, JSON.stringify(m));
    ok(`M ${id}: enviar mais suave com o campo vazio`, m.corVazio !== corCheio && /\/ 0\.5\)/.test(m.corVazio), `${m.corVazio} → ${corCheio}`);
    ok(`M ${id}: placeholder em uma linha («${m.ph}»)${toque ? " e letra de 16 px" : ""}`, m.umaLinha && (!toque || m.fonte === "16px"), JSON.stringify([m.umaLinha, m.fonte]));
    await p.fill("#chat-in", "");
    // No celular o chat já ocupa a tela e o botão de expandir não aparece: a alternância é conferida no computador.
    if (await p.locator("#chat-panel .chat-exp").isVisible()) {
      const f1 = await p.evaluate(() => document.querySelector("#chat-panel .chat-exp").innerHTML.includes("M8 3H5"));
      await p.click("#chat-panel .chat-exp"); await p.waitForTimeout(200);
      const f2 = await p.evaluate(() => ({ min: document.querySelector("#chat-panel .chat-exp").innerHTML.includes("M8 3v3"), pressed: document.querySelector("#chat-panel .chat-exp").getAttribute("aria-pressed") }));
      await p.click("#chat-panel .chat-exp"); await p.waitForTimeout(200);
      ok(`F ${id}: o chat mostra maximize e alterna para minimize ao expandir`, f1 && f2.min && f2.pressed === "true", JSON.stringify({ f1, f2 }));
    }
    await p.screenshot({ path: path.join(OUT, `e66-chat-${id}.png`) });
    await p.evaluate(() => document.querySelector("#chat-panel .chat-x")?.click()); await p.waitForTimeout(250);
    await p.evaluate(() => document.querySelector("#crono-fab .cf-btn").click()); await p.waitForTimeout(300);
    await p.evaluate(async () => { const ui = await import("/src/ui.js"); ui.abrirJanela({ titulo: "Janela sintética", corpoHTML: "<p>x</p>" }); }); await p.waitForTimeout(400);
    const velho = await p.evaluate(() => [...document.querySelectorAll("svg")].filter((s) => s.innerHTML.includes("m21 3-7 7")).length);
    ok(`F ${id}: nenhum ícone maximize-2 na página (cronômetro e janela abertos)`, velho === 0, `${velho}`);
    await p.keyboard.press("Escape"); await p.waitForTimeout(200);
    await p.evaluate(() => { const pop = document.querySelector("#crono-fab .cf-pop"); if (pop && !pop.hidden) document.querySelector("#crono-fab .cf-btn").click(); });
  }
  ok(`${w}: sem erro de página`, !erros.length, erros.join(" | "));
  await ctx.close();
}

// ---------------- T: topo ----------------
const medirTopo = (p) => p.evaluate(() => {
  const R = (q) => document.querySelector(q).getBoundingClientRect();
  const t = R(".tb-tema"), m = R(".tb-mentor"), c = R("#crono-fab .cf-btn"), b = R(".cmdbar");
  const cy = (x) => x.top + x.height / 2;
  return { alt: [t.height, m.height, c.height].map(Math.round), vao: [m.left - t.right, c.left - m.right].map((x) => Math.round(x * 10) / 10), dCentro: Math.max(...[t, m, c, b].map(cy)) - Math.min(...[t, m, c, b].map(cy)),
    sobre: b.right > t.left + 0.5 || t.right > m.left + 0.5 || m.right > c.left + 0.5, direita: Math.round(innerWidth - c.right), dentro: c.right <= innerWidth && c.left >= 0, larg: Math.round(c.width),
    rotulo: [...document.querySelectorAll(".cmdbar-ph > span")].filter((x) => x.checkVisibility()).map((x) => x.textContent).join("") };
});
for (const [w, h, toque] of [[1366, 860, false], [390, 844, true], [360, 780, true], [1920, 1000, false]]) {
  const { ctx, p, erros } = await sessao(w, h, toque);
  for (const t of w === 1920 || w === 360 ? ["claro"] : ["claro", "escuro"]) {
    await tema(p, t); await ir(p, "documentos"); const id = `${w}-${t}`;
    const a = await medirTopo(p);
    ok(`T ${id} parado: tema, Mentor e cronômetro com a mesma altura, mesmo vão, alinhados e sem sobreposição`, a.alt.every((x) => x === a.alt[0]) && Math.abs(a.vao[0] - a.vao[1]) <= 0.5 && a.vao[0] >= 6 && a.dCentro <= 1 && !a.sobre && a.dentro, JSON.stringify(a));
    if (w <= 420) ok(`T ${id}: busca com o rótulo curto`, a.rotulo === "Ir para…", a.rotulo);
    await p.evaluate(() => document.querySelector("#crono-fab .cf-btn").click()); await p.waitForTimeout(300);
    const pop = await p.evaluate(() => { const b = document.querySelector("#crono-fab .cf-btn").getBoundingClientRect(), q = document.querySelector("#crono-fab .cf-pop").getBoundingClientRect(); return { abaixo: q.top >= b.bottom - 1, dentro: q.left >= 0 && q.right <= innerWidth + 0.5 }; });
    ok(`T ${id}: o painel do cronômetro abre abaixo da pílula, dentro da tela`, pop.abaixo && pop.dentro, JSON.stringify(pop));
    await p.evaluate(() => { const b = document.querySelector("#crono-fab .cf-play, #crono-fab [data-cf-toggle]"); b && b.click(); }); await p.waitForTimeout(1300);
    await p.evaluate(() => document.querySelector("#crono-fab .cf-btn").click()); await p.waitForTimeout(400);
    const b = await medirTopo(p);
    ok(`T ${id} contando: o cronômetro alarga e o trio continua alinhado, com o mesmo vão`, b.larg > a.larg && b.alt.every((x) => x === b.alt[0]) && Math.abs(b.vao[0] - b.vao[1]) <= 0.5 && b.dCentro <= 1 && !b.sobre && b.dentro, JSON.stringify(b));
    if (t === "claro") await p.screenshot({ path: path.join(OUT, `e66-topo-contando-${id}.png`), clip: { x: 0, y: 0, width: w, height: 72 } });
    await p.evaluate(() => { document.querySelector("#crono-fab .cf-btn").click(); }); await p.waitForTimeout(250);
    await p.evaluate(() => { document.querySelector("#crono-fab [data-cf-zerar]")?.click(); document.querySelector("#crono-fab .cf-btn").click(); }); await p.waitForTimeout(400);
  }
  if (w === 1920) {
    const a = await medirTopo(p);
    ok(`T 1920: o cronômetro acompanha o topo (longe da borda da janela)`, a.direita > 100 && Math.abs(a.vao[0] - a.vao[1]) <= 0.5, JSON.stringify(a));
    // Em tela larga o topo é centralizado (max-width): recolher a barra lateral o DESLOCA, e o cronômetro
    // tem de ir junto (em 1366 o topo ocupa a largura toda e a borda direita não se move).
    await p.click("[data-toggle-sidebar]"); await p.waitForTimeout(900);
    const b = await medirTopo(p);
    ok(`T 1920: recolher a barra lateral desloca o topo e o cronômetro vai junto`, b.direita !== a.direita && Math.abs(b.vao[0] - b.vao[1]) <= 0.5 && b.dCentro <= 1 && !b.sobre, JSON.stringify({ antes: a.direita, depois: b }));
    await p.click("[data-toggle-sidebar]"); await p.waitForTimeout(500);
  }
  if (w === 1366) {
    await p.click("[data-tb-mentor]"); await p.waitForTimeout(500);
    ok(`T 1366: o Mentor do topo abre a conversa`, await p.evaluate(() => !document.querySelector("#chat-panel").classList.contains("oculto")));
    await p.click("[data-tb-mentor]"); await p.waitForTimeout(400);
    ok(`T 1366: e fecha ao tocar de novo`, await p.evaluate(() => document.querySelector("#chat-panel").classList.contains("oculto")));
    await p.evaluate(() => { const d = document.createElement("div"); d.className = "fc-foco"; d.id = "foco-sintetico"; document.body.appendChild(d); }); await p.waitForTimeout(300);
    const f = await p.evaluate(() => { const c = document.querySelector("#crono-fab").getBoundingClientRect(); return { baixo: c.bottom > innerHeight / 2 }; });
    ok(`T 1366: no modo foco o cronômetro volta a ser botão flutuante (fora do topo)`, f.baixo, JSON.stringify(f));
    await p.evaluate(() => document.getElementById("foco-sintetico").remove());
  }
  ok(`T ${w}: sem erro de página`, !erros.length, erros.join(" | "));
  await ctx.close();
}

// ---------------- E: D-66f (a) espelho da banca colado pelo usuário ----------------
// Sem IA: a correção cai nas métricas offline, pelo caminho real do botão «Corrigir resposta».
for (const [w, h, toque] of [[1366, 860, false], [390, 844, true]]) {
  const { ctx, p, erros } = await sessao(w, h, toque);
  const id = `${w}`;
  await ir(p, "correcao");
  const f0 = await p.evaluate(() => { const d = document.querySelector(".cor-esp-usuario-campo"); return { existe: !!d, aberto: !!d?.open, campoVisivel: !!document.querySelector("#cor-esp-usuario")?.checkVisibility(), rotulo: d?.querySelector("summary")?.textContent.trim() }; });
  ok(`E ${id}: discursiva tem «Espelho da banca (opcional)» recolhido por padrão`, f0.existe && !f0.aberto && !f0.campoVisivel && f0.rotulo === "Espelho da banca (opcional)", JSON.stringify(f0));
  await p.click(".cor-esp-usuario-campo > summary"); await p.waitForTimeout(200);
  const ESP = "  1. Natureza: «pacto acessório» (2 pontos).\n2. Redução: art. 413, dever do juiz.  ";
  await p.fill("#cor-esp-usuario", ESP);
  await p.fill("#cor-enun", "Enunciado da prova E com espelho da banca.");
  await p.fill("#cor-texto", "A cláusula penal é pacto acessório pelo qual as partes prefixam as perdas e danos, reduzível pelo juiz.");
  const larg = await p.evaluate(() => { const t = document.querySelector("#cor-esp-usuario").getBoundingClientRect(), c = document.querySelector("#cor-texto").getBoundingClientRect(); return { t: t.width, c: c.width, dentro: t.right <= document.documentElement.clientWidth }; });
  ok(`E ${id}: o campo aberto tem a largura da resposta e cabe na tela`, Math.abs(larg.t - larg.c) <= 1 && larg.dentro, JSON.stringify(larg));
  if (w === 1366) await p.screenshot({ path: path.join(OUT, `e66-espelho-banca-campo-${id}.png`) });
  const n0 = await p.evaluate(() => window.app.store.get().redacoes.length);
  await p.click('[data-action="corrigir"]');
  await p.waitForFunction((n) => window.app.store.get().redacoes.length === n + 1, n0, { timeout: 15000 });
  await p.waitForTimeout(500);
  const g = await p.evaluate(() => { const rs = window.app.store.get().redacoes; const r = rs[rs.length - 1]; return { eu: r.espelhoUsuario, comIA: !!r.correcao.comIA, limpo: document.querySelector("#cor-esp-usuario")?.value === "" && !document.querySelector(".cor-esp-usuario-campo")?.open }; });
  ok(`E ${id}: grava r.espelhoUsuario aparado, sem IA, e o formulário volta limpo e recolhido`, g.eu === ESP.trim() && !g.comIA && g.limpo, JSON.stringify(g));
  const cartao = async () => p.evaluate(() => {
    const c = document.querySelector(".correcao-item"); const d = c.querySelector(".cor-esp-banca");
    if (d && !d.open) d.querySelector("summary").click();
    const txt = d?.querySelector(".cor-resposta-txt");
    return { pilulas: document.querySelectorAll(".cor-esp-banca").length, rotulo: d?.querySelector("summary")?.textContent.trim(), noRodape: !!d?.closest(".cor-rodape"),
      texto: txt?.textContent, visivel: !!txt?.checkVisibility(), enun: c.querySelector(".cor-enun-txt")?.textContent, resposta: !!c.querySelector(".cor-rodape .cor-resposta") };
  });
  const c1 = await cartao();
  const ESP_TELA = "1. Natureza: “pacto acessório” (2 pontos).\n2. Redução: art. 413, dever do juiz.";
  ok(`E ${id}: o cartão mostra a pílula «Espelho da banca» no rodapé, com o texto e aspas comuns`, c1.pilulas === 1 && c1.rotulo === "Espelho da banca" && c1.noRodape && c1.texto === ESP_TELA && c1.visivel, JSON.stringify(c1));
  ok(`E ${id}: enunciado e resposta continuam no mesmo cartão`, c1.enun === "Enunciado da prova E com espelho da banca." && c1.resposta);
  if (w === 1366) await p.screenshot({ path: path.join(OUT, `e66-espelho-banca-cartao-${id}.png`) });
  // Sem espelho: nada gravado, nenhuma pílula nova.
  await p.fill("#cor-enun", "Enunciado da prova E sem espelho.");
  await p.fill("#cor-texto", "Outra resposta sintética com palavras suficientes para a correção offline do aplicativo.");
  await p.click('[data-action="corrigir"]');
  await p.waitForFunction((n) => window.app.store.get().redacoes.length === n + 2, n0, { timeout: 15000 });
  await p.waitForTimeout(500);
  const v = await p.evaluate(() => { const rs = window.app.store.get().redacoes; const r = rs[rs.length - 1]; const c = document.querySelector(".correcao-item"); return { chave: "espelhoUsuario" in r, pilulaNoRecente: !!c.querySelector(".cor-esp-banca"), total: document.querySelectorAll(".cor-esp-banca").length }; });
  ok(`E ${id}: sem espelho, não grava o campo nem desenha a pílula`, !v.chave && !v.pilulaNoRecente && v.total === 1, JSON.stringify(v));
  // Só espaços: também não grava.
  await p.click(".cor-esp-usuario-campo > summary"); await p.fill("#cor-esp-usuario", "   \n  ");
  await p.fill("#cor-texto", "Terceira resposta sintética com palavras suficientes para a correção offline do aplicativo.");
  await p.click('[data-action="corrigir"]');
  await p.waitForFunction((n) => window.app.store.get().redacoes.length === n + 3, n0, { timeout: 15000 });
  const sp = await p.evaluate(() => { const rs = window.app.store.get().redacoes; return "espelhoUsuario" in rs[rs.length - 1]; });
  ok(`E ${id}: espelho só com espaços não é gravado`, !sp);
  // Reabrir: o espelho continua no histórico.
  await p.reload(); await p.waitForTimeout(1800); await ir(p, "correcao");
  const c2 = await p.evaluate((enun) => { const c = [...document.querySelectorAll(".correcao-item")].find((x) => x.querySelector(".cor-enun-txt")?.textContent === enun); const d = c?.querySelector(".cor-esp-banca"); d?.querySelector("summary").click(); return { pilulas: document.querySelectorAll(".cor-esp-banca").length, texto: d?.querySelector(".cor-resposta-txt")?.textContent }; }, "Enunciado da prova E com espelho da banca.");
  ok(`E ${id}: depois de recarregar, o espelho da banca aparece no histórico`, c2.pilulas === 1 && c2.texto === ESP_TELA, JSON.stringify(c2));
  // Impressão: window.print substituído para ler o que seria impresso.
  await p.evaluate(() => { window.print = () => { window.__impresso = document.getElementById("print-area")?.innerHTML || ""; }; });
  await p.evaluate(() => document.querySelector('[data-action="imprimir"]').click()); await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('[data-x="ok"]').click());
  await p.waitForFunction(() => typeof window.__impresso === "string", null, { timeout: 5000 });
  const im = await p.evaluate(() => { const d = document.createElement("div"); d.innerHTML = window.__impresso; const itens = [...d.querySelectorAll(".print-item")]; const com = itens.filter((x) => /Espelho da banca:/.test(x.textContent)); return { n: com.length, aspas: com.map((x) => x.textContent).join(" "), guil: (window.__impresso.match(/[«»]/g) || []).length, comEnun: com.every((x) => /Enunciado da prova E com espelho da banca\./.test(x.textContent)) }; });
  ok(`E ${id}: a impressão traz «Espelho da banca» só na correção que o tem, com aspas comuns`, im.n === 1 && im.comEnun && /“pacto acessório”/.test(im.aspas) && im.guil === 0, JSON.stringify({ n: im.n, comEnun: im.comEnun, guil: im.guil }));
  // Sentença: o campo não aparece.
  await p.selectOption("#gen-tipo", "sentenca-civel"); await p.waitForTimeout(500);
  ok(`E ${id}: na sentença o campo não aparece`, !(await p.$(".cor-esp-usuario-campo")));
  await p.selectOption("#gen-tipo", "discursiva"); await p.waitForTimeout(300);
  ok(`E ${id}: sem erro de página`, !erros.length, erros.join(" | "));
  await ctx.close();
}

const falhas = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - falhas} OK, ${falhas} FALHA`);
fs.writeFileSync(path.join(OUT, "resultado-e2e-interface-66.txt"), res.join("\n") + `\n${res.length - falhas} OK, ${falhas} FALHA\n`);
process.exit(falhas ? 1 : 0);

// Frente 74, E2: Materiais (README da frente, §3; D-74f, D-74g e os acréscimos D9).
// - topo: um só verde forte («Gerar com IA»); a faixa «Em Gerar com IA, junte…» virou o «i» do título;
// - «Gerar ▾» do cartão: Resumo, Questões, Flashcards, Mapa mental e «Com outros materiais…» (Estúdio com o material marcado);
// - ···: Extrair do material, Abrir, Corrigir o texto (✦), Sumário, Organizar, Grifos e notas, Perguntar ao Mentor, Arquivo;
//   cada ação de antes continua lá (menos «Ler e anotar», que é o botão Ler); o menu cabe inteiro em 1366 × 900;
// - chip «N grifos» abre Grifos e notas; «parou na pág. N» abre o leitor; Ordenar; Selecionar com ações em lote.
// Uso: node dev/e2e/e2e-materiais-74.mjs [pastaCapturas]   (Vite em E2E_APP, padrão http://localhost:1420)
import fs from "node:fs";
import path from "node:path";
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";
import { popularCheio } from "./popular-cheio.mjs";
const APP = process.env.E2E_APP || "http://localhost:1420";
const SAIDA = process.argv[2] || "";
if (SAIDA) fs.mkdirSync(SAIDA, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const esperar = (p, ms) => p.waitForTimeout(ms);

// Ações que o cartão tinha antes da E2 (Gerar com IA ▾ + ···), menos «ler-anotar» do ··· (é o botão Ler).
const ACOES_ANTES = ["doc-estudio", "doc-extrair", "abrir", "menu-texto-corrido", "menu-reprocessar-pagina", "extrair-citacoes", "menu-revisar-estrutura", "redetectar-estrutura", "editar-topicos", "doc-disciplina", "doc-renomear", "atualizar-doc", "del-doc"];

async function sessao(cfg) {
  const movel = cfg.w <= 560;
  const ctx = await abrirPerfil("f74mat-", { channel: "msedge", headless: true, serviceWorkers: "block", viewport: { width: cfg.w, height: cfg.h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return (u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:")) ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await esperar(p, 2500);
  await popular(p); await popularCheio(p);
  // Um material com sumário (para os grupos Sumário/Abrir) e grifos; o último lido na pág. 2.
  await p.evaluate((tema) => {
    const st = window.app.store; st.setConfig({ tema, materialOrdem: "titulo", materialAgrupamento: "disciplina" });
    const s = st.get(); const d = s.documentos[0];
    if (d && !(d.estrutura && d.estrutura.blocos && d.estrutura.blocos.length)) d.estrutura = { blocos: [{ numero: "1", titulo: "Parte um", pIni: 1, pFim: 2, nivel: 1 }, { numero: "2", titulo: "Parte dois", pIni: 3, pFim: 3, nivel: 1 }] };
    if (d && (d.paginas || []).length) { const t = d.paginas[0].texto || ""; st.addAnotacao({ docId: d.id, pagina: d.paginas[0].n, inicio: 0, fim: Math.min(12, t.length || 12), cor: "amarelo" }); st.addAnotacao({ docId: d.id, pagina: d.paginas[0].n, inicio: 14, fim: Math.min(30, t.length || 30), cor: "vermelho" }); }
    try { localStorage.setItem("mentor_leitor_ultima_v1", JSON.stringify({ [d.id]: { n: 2, em: Date.now() } })); } catch (_) {}
    st.setConfig({});
    window.__docGrifos = d.id;
  }, cfg.tema);
  await p.addStyleTag({ content: ".toast, .toasts, #toasts { display:none !important }" });
  await esperar(p, 500);
  return { ctx, p, erros, movel };
}
const ir = async (p, r) => { for (let k = 0; k < 2; k++) { await p.keyboard.press("Escape"); await esperar(p, 100); } await p.evaluate((r) => window.app.navigate(r), r); await esperar(p, 900); };
const foto = async (p, cfg, nome) => { if (SAIDA) await p.screenshot({ path: path.join(SAIDA, `${cfg.n}-${nome}.png`) }); };
const fecharTudo = async (p) => { for (let k = 0; k < 3; k++) { await p.keyboard.press("Escape"); await esperar(p, 120); } };

for (const cfg of [{ w: 1366, h: 900, tema: "claro", n: "d-claro" }, { w: 1366, h: 900, tema: "escuro", n: "d-escuro" }, { w: 390, h: 844, tema: "claro", n: "cel" }]) {
  const { ctx, p, erros, movel } = await sessao(cfg);
  const T = (s) => `[${cfg.n}] ${s}`;
  const docId = await p.evaluate(() => window.__docGrifos);
  await ir(p, "documentos");
  const card = `.doc-item[data-foco-id="${docId}"]`;

  // Topo
  const topo = await p.evaluate(() => ({
    fortes: [...document.querySelectorAll("#content .btn-ia, #content .btn-primary")].filter((b) => b.checkVisibility()).map((b) => b.textContent.trim()),
    faixa: !!document.querySelector('#content [data-faixa-key="materiais-gerar-v024"], #content .faixa-ia'),
    i: !!document.querySelector(".page-head .ajuda-tit .info-dica"), guia: !!document.querySelector(".page-head [data-ajuda-guia]"),
  }));
  ok(T("topo: um só verde forte («Gerar com IA»)"), topo.fortes.length === 1 && /Gerar com IA/.test(topo.fortes[0]), topo.fortes.join(" | "));
  ok(T("topo: a faixa fixa saiu e a ajuda está no «i» com «Guia»"), !topo.faixa && topo.i && topo.guia, JSON.stringify(topo));
  await foto(p, cfg, "materiais");

  // Cartão: chip de grifos, parou na pág.
  const c = await p.evaluate((sel) => { const el = document.querySelector(sel); return { grifos: el?.querySelector(".doc-chip-grifos")?.textContent.trim() || "", parou: el?.querySelector(".doc-parou")?.textContent.trim() || "", gerar: el?.querySelector(".doc-gerar-menu > summary")?.textContent.trim() || "" }; }, card);
  ok(T("cartão: chip «2 grifos»"), /2 grifos/.test(c.grifos), c.grifos);
  ok(T("cartão: «parou na pág. 2»"), /parou na pág\. 2/.test(c.parou), c.parou);
  ok(T("cartão: o menu do item chama «Gerar» (o do topo é «Gerar com IA»)"), c.gerar === "Gerar", c.gerar);

  // Gerar ▾
  await p.locator(`${card} .doc-gerar-menu > summary`).click(); await esperar(p, 400);
  const g = await p.evaluate((sel) => [...document.querySelectorAll(`${sel} .doc-gerar-menu .menu-item`)].map((b) => b.textContent.trim()), card);
  ok(T("Gerar ▾: Resumo, Questões, Flashcards, Mapa mental, Com outros materiais…"), JSON.stringify(g) === JSON.stringify(["Resumo", "Questões", "Flashcards", "Mapa mental", "Com outros materiais…"]), g.join(" | "));
  await foto(p, cfg, "menu-gerar");
  await p.locator(`${card} .doc-gerar-menu .menu-item`, { hasText: "Com outros materiais" }).click(); await esperar(p, 900);
  const est = await p.evaluate((id) => { const b = document.querySelector('.est-origem button[data-v="varias"]'); const chk = document.querySelector(`input[data-se="fonte"][value="doc:${id}"]`); return { varias: !!(b && b.classList.contains("on")), marcado: !!(chk && chk.checked) }; }, docId);
  ok(T("«Com outros materiais…» abre o Estúdio em Várias fontes com o material marcado"), est.varias && est.marcado, JSON.stringify(est));
  await foto(p, cfg, "estudio-com-outros");
  await fecharTudo(p); await ir(p, "documentos");

  // ···
  await p.locator(`${card} details.doc-mais:not(.doc-gerar-menu) > summary`).click(); await esperar(p, 500);
  const m = await p.evaluate(({ sel, movel }) => {
    const pop = document.querySelector(`${sel} details.doc-mais[open]:not(.doc-gerar-menu) .doc-mais-pop`);
    if (!pop) return null;
    const r = pop.getBoundingClientRect();
    const barra = document.querySelector(".mobile-bottombar"); const rb = barra && getComputedStyle(barra).display !== "none" ? barra.getBoundingClientRect() : null;
    const fundo = rb && rb.height ? Math.min(innerHeight, rb.top) : innerHeight;
    const cont = document.querySelector("#content").getBoundingClientRect();
    return {
      grupos: [...pop.querySelectorAll(".menu-rotulo")].map((x) => x.textContent.trim()),
      acoes: [...pop.querySelectorAll("[data-action]")].map((b) => b.getAttribute("data-action")),
      itens: [...pop.querySelectorAll(".menu-item:not(.menu-sub .menu-item)")].map((b) => b.textContent.trim().replace(/\s+/g, " ")),
      ia: [...pop.querySelectorAll(".menu-item")].filter((b) => b.querySelector(".menu-ia")).map((b) => b.textContent.trim()),
      cabe: r.top >= Math.max(0, movel ? 0 : cont.top) - 1 && r.bottom <= fundo + 1 && (movel || pop.scrollHeight <= pop.clientHeight + 1), // no celular é uma folha de baixo, com rolagem própria
      dim: [Math.round(r.top), Math.round(r.bottom), Math.round(r.width), fundo],
    };
  }, { sel: card, movel });
  // F75 (D5): o ⋯ enxuto. Até 8 itens (9 com a Visão, só em material escaneado); o resto em «Organizar…» e «Gerenciar…».
  ok(T("···: enxuto, até 9 itens, com Organizar, Gerenciar arquivo e sumário e Remover por último"), m && m.itens.length <= 9 && m.itens.includes("Organizar") && m.itens.includes("Gerenciar arquivo e sumário") && m.itens[m.itens.length - 1] === "Remover", m && m.itens.join(" | "));
  // Pedido do usuário: os grupos expandem dentro do ⋯ (sem janela), um de cada vez; o item é a própria ação.
  const abrirGrupo = async (g) => {
    if (!(await p.locator(`${card} details.doc-mais[open]:not(.doc-gerar-menu)`).count())) { await p.locator(`${card} details.doc-mais:not(.doc-gerar-menu) > summary`).click(); await esperar(p, 400); }
    await p.locator(`${card} .doc-mais-pop .menu-grupo[data-g="${g}"]`).click(); await esperar(p, 300);
  };
  await abrirGrupo("gerenciar");
  const grG = await p.evaluate((sel) => { const pop = document.querySelector(`${sel} details.doc-mais[open] .doc-mais-pop`); const vis = (x) => x && !x.closest("[hidden]");
    return { aberto: vis(pop.querySelector('.menu-sub[data-sub="gerenciar"]')), outro: vis(pop.querySelector('.menu-sub[data-sub="organizar"]')), janela: !!document.querySelector(".mm-overlay"),
      visaoIA: [...pop.querySelectorAll('.menu-sub[data-sub="gerenciar"] .menu-item')].some((b) => /Visão/.test(b.textContent) && b.querySelector(".menu-ia")),
      botoesExtras: pop.querySelectorAll(".menu-sub .btn").length }; }, card);
  ok(T("Gerenciar abre dentro do ⋯, sem janela e sem botão repetido"), grG.aberto && !grG.outro && !grG.janela && grG.botoesExtras === 0, JSON.stringify(grG));
  ok(T("Gerenciar: Ler página com a Visão marcada com ✦"), grG.visaoIA);
  const caber = await p.evaluate((sel) => { const pop = document.querySelector(`${sel} details.doc-mais[open] .doc-mais-pop`); const r = pop.getBoundingClientRect(); const nav = document.querySelector(".mobile-bottombar"); const fundo = nav && getComputedStyle(nav).display !== "none" ? nav.getBoundingClientRect().top : innerHeight; const u = pop.querySelector('.menu-sub:not([hidden]) .menu-item:last-child').getBoundingClientRect(); return { ok: u.bottom <= fundo + 1 && u.top >= 0, u: Math.round(u.bottom), fundo: Math.round(fundo) }; }, card);
  ok(T("Gerenciar aberto: o último item fica à vista, acima da borda"), caber.ok, JSON.stringify(caber));
  await foto(p, cfg, "menu-gerenciar");
  await abrirGrupo("organizar");
  const um = await p.evaluate((sel) => { const pop = document.querySelector(`${sel} details.doc-mais[open] .doc-mais-pop`); return [...pop.querySelectorAll(".menu-sub")].filter((x) => !x.hidden).map((x) => x.dataset.sub); }, card);
  ok(T("um grupo de cada vez: abrir Organizar fecha Gerenciar"), um.length === 1 && um[0] === "organizar", um.join(","));
  await foto(p, cfg, "menu-organizar");
  // O item é a própria ação: Renomear abre o pedido do nome.
  await p.locator(`${card} .menu-sub[data-sub="organizar"] [data-action="doc-renomear"]`).click(); await esperar(p, 700);
  const ren = await p.evaluate(() => !!document.querySelector(".modal-overlay input[type=text], .modal-overlay input:not([type]), .modal-overlay textarea"));
  ok(T("Organizar › Renomear abre o pedido do nome novo"), ren);
  await p.keyboard.press("Escape"); await esperar(p, 400);
  // Auditoria R6-3: com o material aberto no cartão, o item diz «Fechar material».
  await abrirGrupo("gerenciar");
  await p.locator(`${card} .menu-sub[data-sub="gerenciar"] [data-action="abrir"]`).click(); await esperar(p, 700);
  await abrirGrupo("gerenciar");
  const rotAbrir = await p.evaluate((sel) => document.querySelector(`${sel} .menu-sub[data-sub="gerenciar"] [data-action="abrir"]`)?.textContent.trim() || "", card);
  ok(T("R6-3: com o material aberto, o item vira «Fechar material»"), rotAbrir === "Fechar material", rotAbrir);
  await p.locator(`${card} .menu-sub[data-sub="gerenciar"] [data-action="abrir"]`).click(); await esperar(p, 700);
  // Auditoria R6-2: fechar o ⋯ com um grupo aberto e reabrir: volta enxuto.
  const sumMais = `${card} details.doc-mais:not(.doc-gerar-menu) > summary`;
  await abrirGrupo("organizar");
  await p.locator(sumMais).click(); await esperar(p, 300); await p.locator(sumMais).click(); await esperar(p, 400);
  const reab = await p.evaluate((sel) => { const pop = document.querySelector(`${sel} details.doc-mais[open] .doc-mais-pop`); return pop ? [...pop.querySelectorAll(".menu-sub")].filter((x) => !x.hidden).length + [...pop.querySelectorAll('.menu-grupo[aria-expanded="true"]')].length : -1; }, card);
  ok(T("R6-2: fechar e reabrir o ⋯ recolhe os grupos"), reab === 0, String(reab));
  await p.locator(sumMais).click(); await esperar(p, 300);
  const nasJanelas = [];
  const todas = new Set([...(m ? m.acoes : []), ...nasJanelas]);
  const faltam = ACOES_ANTES.filter((a) => a !== "doc-estudio" && !todas.has(a));
  ok(T("···: toda ação de antes continua no ⋯ ou numa das duas janelas (menos «Ler e anotar», que é o botão Ler)"), !faltam.length && !todas.has("ler-anotar"), faltam.length ? "faltam " + faltam.join(", ") : `${todas.size} ações`);
  ok(T("···: Grifos e notas (com a contagem) e Perguntar ao Mentor"), m && m.itens.some((x) => /^Grifos e notas 2$/.test(x)) && m.itens.includes("Perguntar ao Mentor"), m && m.itens.filter((x) => /Grifos|Mentor/.test(x)).join(" | "));
  await p.locator(`${card} details.doc-mais:not(.doc-gerar-menu) > summary`).click(); await esperar(p, 400);
  ok(T("···: o menu cabe inteiro na tela, sem rolagem"), m && m.cabe, m && JSON.stringify(m.dim));
  await foto(p, cfg, "menu-mais");
  // Grifos e notas pelo ···
  await p.locator(`${card} .doc-mais-pop .menu-item[data-action="doc-grifos"]`).click(); await esperar(p, 1400);
  const gr = await p.evaluate(() => ({ camada: !!document.querySelector(".leitor-ov .leitor-resumo"), leitor: !!document.querySelector(".leitor-ov") }));
  ok(T("«Grifos e notas» abre o leitor já na camada dos grifos"), gr.leitor && gr.camada, JSON.stringify(gr));
  await foto(p, cfg, "grifos");
  await fecharTudo(p); await ir(p, "documentos");
  // Chip de grifos
  await p.locator(`${card} .doc-chip-grifos`).click(); await esperar(p, 1400);
  ok(T("chip «2 grifos» abre Grifos e notas"), await p.evaluate(() => !!document.querySelector(".leitor-ov .leitor-resumo")));
  ok(T("abrir o leitor pelo cartão não fecha o grupo da disciplina atrás"), await p.evaluate((sel) => { const g = document.querySelector(sel)?.closest("details.doc-grupo"); return !g || g.open; }, card));
  await fecharTudo(p); await ir(p, "documentos");
  // parou na pág.
  await p.locator(`${card} .doc-parou`).click(); await esperar(p, 1400);
  const pg = await p.evaluate(() => { const ov = document.querySelector(".leitor-ov"); return ov ? (ov.textContent.match(/(\d+)\s*\/\s*\d+/) || [])[1] || ov.querySelector("[data-pag-atual], .leitor-pag-n")?.textContent || "aberto" : ""; });
  ok(T("«parou na pág. 2» abre o leitor"), !!pg, pg);
  await fecharTudo(p); await ir(p, "documentos");
  // Perguntar ao Mentor
  await p.locator(`${card} details.doc-mais:not(.doc-gerar-menu) > summary`).click(); await esperar(p, 400);
  await p.locator(`${card} .doc-mais-pop .menu-item[data-action="doc-mentor"]`).click(); await esperar(p, 900);
  const ch = await p.evaluate(() => { const a = document.querySelector(".chat-assunto"); return { visivel: !!(a && !a.hidden), txt: a ? a.textContent.trim().slice(0, 80) : "" }; });
  ok(T("«Perguntar ao Mentor» abre o chat com a etiqueta do material"), ch.visivel && /material/.test(ch.txt), ch.txt);
  await foto(p, cfg, "mentor-material");
  await p.evaluate(() => window.app.fecharChat && window.app.fecharChat()); await esperar(p, 300);
  await ir(p, "documentos");

  // Ordenar
  const ordem = async () => p.evaluate(() => [...document.querySelectorAll(".doc-item .doc-titulo")].map((x) => x.getAttribute("data-tip")));
  await p.locator('.doc-barra-74 [data-action="doc-agrupar"][data-v="nenhum"]').click(); await esperar(p, 700);
  const antes = await ordem();
  await p.evaluate(() => { const s = window.app.store.get(); const d = s.documentos.find((x) => /Aula 3/.test(x.titulo)) || s.documentos[s.documentos.length - 1]; d.criadoEm = d.atualizadoEm = new Date(Date.now() + 864e5).toISOString(); window.__recente = d.titulo; });
  await p.locator('.doc-barra-74 [data-action="doc-ordenar"]').click(); await esperar(p, 400);
  await p.locator(".modal-overlay button", { hasText: "Mais recentes" }).click(); await esperar(p, 700);
  const depois = await ordem();
  const recente = await p.evaluate(() => window.__recente);
  ok(T("Ordenar › Mais recentes põe o material mais novo primeiro"), depois[0] === recente && JSON.stringify(antes) !== JSON.stringify(depois), `${depois[0]} (esperado ${recente})`);
  const lembrou = await p.evaluate(() => window.app.store.get().config.materialOrdem);
  ok(T("Ordenar: a escolha fica gravada"), lembrou === "recentes", lembrou);
  await p.locator('.doc-barra-74 [data-action="doc-ordenar"]').click(); await esperar(p, 400);
  await p.locator(".modal-overlay button", { hasText: "Título" }).click(); await esperar(p, 600);
  await p.locator('.doc-barra-74 [data-action="doc-agrupar"][data-v="disciplina"]').click(); await esperar(p, 700);

  // Selecionar
  await p.locator('.doc-barra-74 [data-action="doc-selmode"]').click(); await esperar(p, 600);
  const chks = p.locator(".doc-item .chk-sel");
  const nChk = await chks.count();
  await chks.nth(0).click(); await esperar(p, 200); await chks.nth(1).click(); await esperar(p, 300);
  const sb = await p.evaluate(() => ({ conta: document.querySelector(".doc-sel-74 .ed-sel-conta")?.textContent.trim() || "", acoes: [...document.querySelectorAll(".doc-sel-74 [data-action]")].map((b) => b.textContent.trim()) }));
  ok(T("Selecionar: caixas nos cartões e barra com as ações em lote"), nChk >= 2 && /2 materiais selecionados/.test(sb.conta) && ["Vincular ao edital", "Definir disciplina"].every((x) => sb.acoes.includes(x)) && sb.acoes.some((x) => /Remover/.test(x)), `${nChk} caixas · ${sb.conta} · ${sb.acoes.join(" | ")}`);
  await foto(p, cfg, "selecionar");
  // Definir disciplina em lote
  const alvo = await p.evaluate(() => { const s = window.app.store.get(); return s.disciplinas[s.disciplinas.length - 1]; });
  const selIds = await p.evaluate(() => [...document.querySelectorAll(".doc-item.is-sel")].map((x) => x.getAttribute("data-foco-id")));
  await p.locator('.doc-sel-74 [data-action="docsel-disciplina"]').click(); await esperar(p, 500);
  await p.locator(".escolha-item", { hasText: alvo.nome }).first().click(); await esperar(p, 700);
  const discOk = await p.evaluate(({ ids, dId }) => ids.every((id) => (window.app.store.get().documentos.find((d) => d.id === id) || {}).disciplinaId === dId), { ids: selIds, dId: alvo.id });
  ok(T("Selecionar › Definir disciplina vale para os marcados"), selIds.length === 2 && discOk, `${selIds.length} · ${alvo.nome}`);
  // Remover em lote (com confirmação)
  const nDocs = await p.evaluate(() => window.app.store.get().documentos.length);
  const selIds2 = await p.evaluate(() => [...document.querySelectorAll(".doc-item.is-sel")].map((x) => x.getAttribute("data-foco-id")));
  if (selIds2.length < 2) { const cx = p.locator(".doc-item:not(.is-sel) .chk-sel"); await cx.nth(0).click(); await esperar(p, 200); }
  const nSel = await p.evaluate(() => document.querySelectorAll(".doc-item.is-sel").length);
  await p.locator('.doc-sel-74 [data-action="docsel-remover"]').click(); await esperar(p, 400);
  const temConf = await p.evaluate(() => !!document.querySelector(".modal-overlay .modal"));
  await p.locator(".modal-overlay .modal button", { hasText: /^Remover/ }).click(); await esperar(p, 700);
  const nDepois = await p.evaluate(() => window.app.store.get().documentos.length);
  ok(T("Selecionar › Remover pede confirmação e remove os marcados"), temConf && nDepois === nDocs - nSel && nSel > 0, `${nDocs} → ${nDepois} (marcados ${nSel})`);
  await p.locator('.doc-barra-74 [data-action="doc-selmode"]').click(); await esperar(p, 500);
  ok(T("Sair da seleção tira as caixas"), await p.evaluate(() => !document.querySelector(".doc-item .chk-sel") && !document.querySelector(".doc-sel-74")));

  // Menu do último material também cabe (abre para cima ou desliza)
  const ult = p.locator(".doc-item details.doc-mais:not(.doc-gerar-menu) > summary").last();
  await ult.scrollIntoViewIfNeeded(); await ult.click(); await esperar(p, 500);
  const mu = await p.evaluate(() => { const pop = document.querySelector("details.doc-mais[open] .doc-mais-pop"); if (!pop) return null; const r = pop.getBoundingClientRect(); const barra = document.querySelector(".mobile-bottombar"); const rb = barra && getComputedStyle(barra).display !== "none" ? barra.getBoundingClientRect() : null; const fundo = rb && rb.height ? Math.min(innerHeight, rb.top) : innerHeight; return { ok: r.top >= 0 && r.bottom <= fundo + 1 && (innerWidth <= 560 || pop.scrollHeight <= pop.clientHeight + 1), dim: [Math.round(r.top), Math.round(r.bottom), fundo] }; });
  ok(T("··· do último material cabe inteiro na tela"), mu && mu.ok, mu && JSON.stringify(mu.dim));
  await foto(p, cfg, "menu-mais-ultimo");
  await fecharTudo(p);

  ok(T("sem erro de página"), !erros.length, erros.join(" / "));
  await ctx.close();
}
const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`\n${res.length - f}/${res.length} OK`);
process.exit(f ? 1 : 0);

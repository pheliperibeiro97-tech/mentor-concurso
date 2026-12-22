// Frente 73, etapa E9 (o Mentor na relevância). IA simulada. node e2e-edital-73-e9.mjs <saida>
// M1: janela única «Relevância» (fontes usadas e as que faltam, proposta por disciplina, efeito, «i»);
//     sem IA, as fontes locais funcionam e nenhuma mensagem de erro; nada aplicado sem clique; a escolha
//     manual vence; divergência forte mostrada; descartada não volta; reabrir a tela não repete chamada;
//     questões de prova classificadas uma vez em `topicoSugerido` (o `topicoId` não muda); internet por
//     disciplina; o pedido do usuário durante a rodada não espera; dois perfis sem misturar.
// M12: peso das disciplinas na tabela. M3: «Prioridade do Mentor» no Ordenar. M5: a IA confirma o vínculo
// suspeito antes de a faixa mostrá-lo. R2-19: «Dados do concurso» pelo menu do topo e pela Relevância.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
import { montarPequeno } from "./editais-73.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-73e9"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const esperar = (p, ms = 500) => p.waitForTimeout(ms);

// IA simulada: classificação, disciplina, internet, vínculos e o chat do painel. `atraso` segura as
// respostas de fundo para medir o pedido do usuário no meio da rodada.
function simularIA(ctx, { atraso = 0, vinc = {}, estat = {} } = {}) {
  const pedidos = [];
  ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (!u.startsWith("https://generativelanguage.googleapis.com/")) return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
    let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (_) {}
    const sys = ((b.systemInstruction || {}).parts || []).map((x) => x.text).join("");
    const txt = (b.contents || []).map((c) => (c.parts || []).map((x) => x.text).join("")).join("\n");
    const resp = (t) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] }) });
    const fundo = async () => { if (atraso) await new Promise((ok) => setTimeout(ok, atraso)); };
    if (/lista de tópicos de UMA disciplina/.test(sys)) {
      pedidos.push({ t: "classif", em: Date.now() }); await fundo();
      const n = (txt.match(/^Q\d+:/gm) || []).length;
      // Tudo no tópico 1 da disciplina (assim a contagem dele cresce com as provas).
      return resp(JSON.stringify({ r: Array.from({ length: n }, (_, i) => ({ q: i + 1, t: 1, c: "alta" })) }));
    }
    // A estatística do cursinho lida pela IA: `estat.modo` = "ok" (devolve `estat.r`), "falha" ou "vazio".
    if (/estatística de incidência da banca/.test(sys)) {
      pedidos.push({ t: "estat", em: Date.now() });
      if (estat.modo === "falha") return r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: 500, message: "interno" } }) });
      return resp(JSON.stringify({ r: estat.modo === "vazio" ? [] : estat.r || [] }));
    }
    if (/disciplinas de um edital/.test(sys)) { pedidos.push({ t: "disc", em: Date.now() }); return resp(JSON.stringify({ r: [] })); }
    if (/BUSCA WEB/.test(sys)) {
      pedidos.push({ t: "web", em: Date.now() }); await fundo();
      const n = (txt.match(/^\d+\. /gm) || []).length;
      return resp("Pesquisa.\n```json\n" + JSON.stringify({ r: Array.from({ length: n }, (_, i) => ({ t: i + 1, nota: i === n - 1 ? 0 : 60 - i * 10, confianca: "media" })) }) + "\n```");
    }
    if (/confere a organização de um material/.test(sys)) {
      pedidos.push({ t: "vinc", em: Date.now() });
      const n = (txt.match(/^#\d+$/gm) || []).length;
      return resp(JSON.stringify({ r: Array.from({ length: n }, (_, i) => ({ i: i + 1, v: vinc.v || "sugerido" })) }));
    }
    pedidos.push({ t: "tela", em: Date.now() });
    return resp("Análise do Mentor: o aproveitamento está concentrado em poucos tópicos.");
  });
  return pedidos;
}
async function sessao({ w = 1366, h = 900, ia = false, atraso = 0, vinc, estat = {} } = {}) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("f73e9-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  const pedidos = simularIA(ctx, { atraso, vinc, estat });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await esperar(p, 2500);
  await popular(p); await p.evaluate(montarPequeno);
  await p.evaluate((ia) => { if (ia) window.app.store.setConfig({ iaProvider: "gemini", iaKey: "chave-simulada", iaKeyReserva: "" }); else window.app.store.setConfig({ iaProvider: "gemini", iaKey: "" }); }, ia);
  return { ctx, p, erros, pedidos, estat };
}
// Uma prova com N questões sem tópico, todas de Direito Civil.
const criarProva = (p, { id, n, ano = "2023" }) => p.evaluate(({ id, n, ano }) => {
  const s = window.app.store; const st = s.get();
  st.provas.push({ id, banca: "VUNESP", ano, criadoEm: new Date().toISOString() });
  const civ = st.disciplinas.find((d) => d.nome === "Direito Civil");
  const tc = st.topicos.filter((t) => t.disciplinaId === civ.id);
  for (let i = 0; i < n; i++) s.addQuestao({ enunciado: `Questão ${id}-${i}: sobre ${tc[0].nome}, contratos, responsabilidade civil e obrigações, assinale a correta.`, alternativas: ["a", "b", "c", "d"], gabarito: 0, provaId: id, topicoId: null, selo: "oficial" });
}, { id, n, ano });
const toastTxt = (p) => p.evaluate(() => [...document.querySelectorAll(".toast")].map((t) => t.textContent.trim()).join(" | "));
const abrirRel = async (p) => { await p.evaluate(() => window.app.navigate("edital")); await esperar(p, 700); await p.locator(".ed-barra-73 .ed-mais > summary").last().click(); await esperar(p, 300); await p.locator('.doc-mais-pop [data-action="abrir-relevancia"]').click(); await esperar(p, 700); };

// ── 1. Sem IA: fontes locais, nada de erro, nada aplicado sem clique ─────────────────────────────
{
  const { ctx, p, erros } = await sessao();
  // A rodada de fundo sem novidade (e o cálculo dos vínculos suspeitos) não redesenha o Edital: a linha
  // embaixo do clique continua a mesma.
  await p.evaluate(() => window.app.navigate("edital")); await esperar(p, 400);
  await p.evaluate(() => { window.__linha = document.querySelector(".ed-lista .ed-linha[data-id]"); });
  await esperar(p, 6000);
  ok("A rodada de fundo sem novidade não redesenha o Edital", await p.evaluate(() => !!window.__linha && window.__linha.isConnected));
  await abrirRel(p);
  const j = await p.evaluate(() => ({ titulo: document.querySelector(".mm-titulo")?.textContent.trim(), fontes: [...document.querySelectorAll(".rj-fonte-nome")].map((x) => x.textContent.trim()), semia: document.querySelector(".rj-semia")?.textContent.trim() || "", info: !!document.querySelector(".rj-topo .info-dica"), infoTxt: document.querySelector(".rj-topo .info-dica")?.getAttribute("data-tip") || "" }));
  ok("M1: janela única «Relevância» abre pelo ··· da barra", j.titulo === "Relevância", JSON.stringify(j.titulo));
  ok("M1: as cinco fontes, das mais fortes às mais fracas", j.fontes.join("|") === "Provas anteriores|Estatística do cursinho|Lista colada|Internet|Peso das disciplinas", j.fontes.join("|"));
  ok("R2-11: sem IA, uma linha diz o que a IA acrescentaria", j.semia === "Com a IA ligada, as provas e a internet também entram.", j.semia);
  ok("R2-5: a finalidade da relevância no «i»", j.info && /decide o que o Hoje sugere primeiro, o que entra na reta final e nos simulados/.test(j.infoTxt));
  ok("Sem IA, nenhuma mensagem de erro", !(await toastTxt(p)) && (await p.locator(".rj .erro, .toast-erro").count()) === 0, await toastTxt(p));
  const menu = await p.evaluate(() => [...document.querySelectorAll(".ed-barra-73 .doc-mais-pop .menu-item")].map((b) => b.textContent.trim()));
  ok("As janelas antigas saíram do ···", !menu.some((x) => /Sugerir com IA|Importar temas/.test(x)) && menu.some((x) => x === "Relevância"), JSON.stringify(menu));

  // Lista colada: um tema sem % (Alta, N12) e um com %; um tópico já marcado à mão (vence).
  const ids = await p.evaluate(() => { const st = window.app.store.get(); const civ = st.disciplinas.find((d) => d.nome === "Direito Civil"); return st.topicos.filter((t) => t.disciplinaId === civ.id).map((t) => ({ id: t.id, nome: t.nome })); });
  await p.evaluate((id) => window.app.store.setRelevancia(id, { peso: 15, maisCai: true }), ids[2].id);
  const antes = await p.evaluate(() => window.app.store.get().topicos.map((t) => [t.id, t.peso || 0, !!t.maisCai]));
  await p.locator('[data-action="rj-lista"]').click(); await esperar(p, 300);
  await p.locator(".rj-lista-txt").fill(`${ids[0].nome}\n${ids[1].nome}: 30%\n${ids[2].nome}: 90%\nTema que não existe no edital`);
  await p.locator('[data-action="rj-lista-usar"]').click(); await esperar(p, 900);
  const t1 = await toastTxt(p);
  ok("Lista colada: diz quantos casaram e o que não está no edital", /3 temas casaram com o seu edital; 1 não está nele: Tema que não existe no edital\./.test(t1), t1);
  const props = await p.evaluate(() => window.app.store.propostasRelevancia().map((x) => ({ id: x.topicoId, nivel: x.nivel, fonte: x.fonte, motivo: x.motivo })));
  const de = (id) => props.find((x) => x.id === id);
  ok("N12: tema da lista sem percentual entra como Alta", de(ids[0].id)?.nivel === "alta" && /sem percentual/.test(de(ids[0].id).motivo), JSON.stringify(de(ids[0].id)));
  ok("A escolha manual vence: o tópico marcado à mão não recebe proposta", !de(ids[2].id), JSON.stringify(props));
  const depois = await p.evaluate(() => window.app.store.get().topicos.map((t) => [t.id, t.peso || 0, !!t.maisCai]));
  ok("Nada aplicado sem clique", JSON.stringify(antes) === JSON.stringify(depois));
  const linhas = await p.evaluate(() => [...document.querySelectorAll(".rj-linha")].map((l) => ({ nome: l.querySelector(".rj-nome").textContent, de: l.querySelector(".rj-de").textContent, para: l.querySelector(".rj-prop summary").textContent.trim(), tip: l.querySelector(".rj-prop summary").getAttribute("data-tip") })));
  ok("A proposta mostra o nível de hoje, o proposto e o motivo no balão", linhas.length === 2 && linhas.every((l) => l.de === "Sem classificação" && /^Por quê: /.test(l.tip)), JSON.stringify(linhas));
  const ef = await p.evaluate(() => document.querySelector(".rj-efeito")?.textContent.trim());
  ok("R2-5: o efeito de aceitar", /^Com isso, o Hoje passa a priorizar mais/.test(ef || ""), ef);
  await p.screenshot({ path: path.join(OUT, "e9-janela-semia-1366.png") });

  // Ajustar um nível, desmarcar outro, aceitar os marcados.
  const l0 = p.locator(`.rj-linha[data-id]`).filter({ hasText: ids[1].nome });
  await l0.locator(".rj-prop > summary").click(); await esperar(p, 200);
  await l0.locator('[data-action="rj-nivel"][data-v="media"]').click(); await esperar(p, 300);
  await p.locator(".rj-linha").filter({ hasText: ids[0].nome }).locator('[data-action="rj-marca"]').click(); await esperar(p, 300);
  const btn = (await p.locator('[data-action="rj-aceitar"]').innerText()).trim();
  ok("Desmarcar muda o botão para «Aceitar 1 marcado»", btn === "Aceitar 1 marcado", btn);
  await p.locator('[data-action="rj-aceitar"]').click(); await esperar(p, 700);
  const t = await p.evaluate((ids) => ids.map((x) => { const t = window.app.store.get().topicos.find((y) => y.id === x.id); return { peso: t.peso || 0, origem: t.relOrigem || null }; }), ids);
  ok("Aceitar aplica só o marcado, com o nível ajustado (vira escolha sua)", t[1].peso === 40 && t[1].origem === "manual" && t[0].peso === 0, JSON.stringify(t));
  // Descartar: a proposta não volta.
  await p.locator(".rj-linha").filter({ hasText: ids[0].nome }).locator('[data-action="rj-marca"]').click(); await esperar(p, 300);
  await p.locator('[data-action="rj-descartar"]').click(); await esperar(p, 500);
  await p.evaluate(() => window.app.store.recalcularPropostasRelevancia()); await esperar(p, 300);
  ok("Descartada não volta enquanto as fontes não mudam", (await p.evaluate(() => window.app.store.propostasRelevancia().length)) === 0);
  await p.keyboard.press("Escape"); await esperar(p);

  // M12: peso das disciplinas (tabela, sem IA).
  await abrirRel(p);
  await p.locator('[data-action="rj-pesos"]').click(); await esperar(p, 300);
  const nIn = await p.locator(".rj-peso-in").count();
  ok("M12: tabela de peso com uma linha por disciplina; sem IA, sem «Ler do edital»", nIn === 4 && (await p.locator('[data-action="rj-pesos-ler"]').count()) === 0, String(nIn));
  await p.locator(".rj-peso-in").nth(0).fill("40"); await p.locator(".rj-peso-in").nth(1).fill("2");
  await p.locator('[data-action="rj-pesos-salvar"]').click(); await esperar(p, 600);
  const pesos = await p.evaluate(() => window.app.store.get().disciplinas.map((d) => d.pesoProva || 0));
  ok("M12: os pesos confirmados ficam na disciplina", pesos[0] === 40 && pesos[1] === 2, JSON.stringify(pesos));
  const det = await p.evaluate(() => [...document.querySelectorAll(".rj-fonte")].find((f) => /Peso das disciplinas/.test(f.textContent)).querySelector(".rj-fonte-det").textContent);
  ok("M12: a linha da fonte diz quantas têm peso", det === "2 de 4 disciplinas com o número de questões", det);
  await p.keyboard.press("Escape"); await esperar(p);

  // R2-19: «Dados do concurso» pelo menu do topo.
  await p.locator(".tb-perfil > summary:visible").first().click(); await esperar(p, 300);
  const itens = await p.evaluate(() => [...document.querySelectorAll(".tb-perfil-pop .menu-item")].map((b) => b.textContent.trim()));
  ok("R2-19: o menu do concurso tem «Dados do concurso» (no lugar de «Renomear»)", itens.includes("Dados do concurso") && !itens.some((x) => /Renomear/.test(x)), JSON.stringify(itens));
  await p.locator("[data-perfil-dados]:visible").first().click(); await esperar(p, 500);
  ok("R2-19: a janela tem nome, banca, cargo, órgão e ano", JSON.stringify(await p.evaluate(() => [...document.querySelectorAll(".cd-input")].map((i) => i.dataset.k))) === '["nome","banca","cargo","orgao","ano"]');
  ok("R2-19: o foco vai ao primeiro campo que falta (Banca), não ao nome", (await p.evaluate(() => document.activeElement && document.activeElement.dataset.k)) === "banca");
  await p.locator('.cd-input[data-k="banca"]').fill("FCC"); await p.locator('.cd-input[data-k="ano"]').fill("26");
  await p.locator('[data-action="cd-salvar"]').click(); await esperar(p, 300);
  ok("R2-19: ano com dois dígitos não passa e o campo fica marcado", (await p.locator('.cd-input[data-k="ano"].is-error').count()) === 1);
  await p.locator('.cd-input[data-k="ano"]').fill("2026"); await p.locator('[data-action="cd-salvar"]').click(); await esperar(p, 500);
  const c = await p.evaluate(() => window.app.store.dadosConcurso());
  ok("R2-19: banca e ano gravados", c.banca === "FCC" && c.ano === "2026", JSON.stringify(c));
  await p.screenshot({ path: path.join(OUT, "e9-concurso-1366.png") });
  ok("Sem erro de página (sem IA)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── 2. Com IA simulada: provas, internet, divergência, uma vez só ─────────────────────────────────
{
  const { ctx, p, erros, pedidos } = await sessao({ ia: true });
  await p.evaluate(() => { globalThis.__MENTOR_RITMO_MS = 30; window.app.store.atualizarConcurso({ banca: "VUNESP", cargo: "Escrevente" }); });
  // Divergência: o tópico 1 de Civil marcado Baixa à mão; 4 provas com questões nele.
  const alvo = await p.evaluate(() => { const st = window.app.store.get(); const civ = st.disciplinas.find((d) => d.nome === "Direito Civil"); const t = st.topicos.find((x) => x.disciplinaId === civ.id); window.app.store.setRelevancia(t.id, { peso: 15, maisCai: true }); return t.id; });
  for (const [i, ano] of ["2019", "2020", "2021", "2022"].entries()) await criarProva(p, { id: `prova_${i}`, n: 3, ano });
  await p.evaluate(() => window.app.navigate("edital")); await esperar(p, 6000);
  const r = await p.evaluate(() => { const st = window.app.store.get(); const qs = st.questoes.filter((q) => /^prova_/.test(q.provaId)); return { sug: qs.filter((q) => q.topicoSugerido).length, total: qs.length, topicoId: qs.filter((q) => q.topicoId).length, web: Object.keys(st.relWeb || {}).length }; });
  ok("R2-9: as questões de prova são classificadas em `topicoSugerido`", r.sug === r.total && r.total === 12, JSON.stringify(r));
  ok("R2-9: o `topicoId` das questões não muda (o aproveitamento não mexe)", r.topicoId === 0);
  ok("Internet: uma pesquisa por disciplina", r.web === 4 && pedidos.filter((x) => x.t === "web").length === 4, JSON.stringify(r));
  const div = await p.evaluate((id) => window.app.store.propostasRelevancia().find((x) => x.topicoId === id), alvo);
  ok("R2-12: divergência forte aparece («Você marcou Baixa; 12 questões em 4 provas indicam Altíssima»)", div && div.divergencia && /Você marcou Baixa; 12 questões em 4 provas indicam Altíssima/.test(div.motivo), JSON.stringify(div));
  ok("Com divergência, a escolha manual continua valendo até o clique", (await p.evaluate((id) => window.app.store.get().topicos.find((t) => t.id === id).peso, alvo)) === 15);
  const faixa = await p.evaluate(() => document.querySelector(".ed-faixa")?.textContent.replace(/\s+/g, " ") || "");
  ok("M1: a faixa (ou o «+N avisos») diz «O Mentor tem uma proposta de relevância para N tópicos · Revisar»", /O Mentor tem uma proposta de relevância para \d+ tópicos?\./.test(faixa) && /Revisar/.test(faixa), faixa.slice(0, 200));
  ok("Decisão do usuário: a fila «Questão sem tópico» não pergunta pelas questões de prova", (await p.evaluate(() => window.app.store.questoesSemTopicoRecentes(50).filter((q) => q.provaId).length)) === 0 && !/prova_\d-/.test(faixa));
  ok("No máximo um aviso visível na faixa (os outros em «+N avisos»)", (await p.locator(".ed-faixa > .ed-faixa-corpo > .ed-faixa-item").count()) === 1);
  // Reabrir não repete chamada.
  const n0 = pedidos.length;
  await p.evaluate(() => window.app.navigate("hoje")); await esperar(p, 500);
  await p.evaluate(() => window.app.navigate("edital")); await esperar(p, 4000);
  await abrirRel(p); await esperar(p, 3000);
  ok("Reabrir a tela e a janela não repete nenhuma chamada", pedidos.length === n0, `${n0} → ${pedidos.length}`);
  const lin = await p.evaluate(() => [...document.querySelectorAll(".rj-linha")].map((l) => l.querySelector(".rj-diverg")?.textContent || "").filter(Boolean));
  ok("A divergência aparece escrita na linha da proposta", lin.some((x) => /Você marcou Baixa/.test(x)), JSON.stringify(lin));
  const fonte = await p.evaluate(() => [...document.querySelectorAll(".rj-fonte")].map((f) => f.querySelector(".rj-fonte-det").textContent));
  ok("As fontes dizem o que foi usado (4 provas, 12 questões, internet pronta)", /4 provas · 12 questões · todas classificadas/.test(fonte[0]) && /4 de 4 disciplinas pesquisadas · VUNESP · Escrevente/.test(fonte[3]), JSON.stringify(fonte));
  await p.screenshot({ path: path.join(OUT, "e9-janela-ia-1366.png") });
  // Aceitar tudo.
  const nProps = await p.evaluate(() => window.app.store.propostasRelevancia().length);
  await p.locator('[data-action="rj-aceitar"]').click(); await esperar(p, 700);
  const aceitos = await p.evaluate((id) => { const t = window.app.store.get().topicos.find((x) => x.id === id); return { peso: t.peso, origem: t.relOrigem, motivo: t.relMotivo }; }, alvo);
  ok("«Aceitar tudo» aplica, com a origem e o motivo guardados", aceitos.peso === 95 && aceitos.origem === "provas" && /12 questões em 4 provas/.test(aceitos.motivo), JSON.stringify(aceitos));
  ok("Depois de aceitar, não sobra proposta", (await p.evaluate(() => window.app.store.propostasRelevancia().length)) === 0, String(nProps));
  await p.keyboard.press("Escape"); await esperar(p);

  // M3: Prioridade do Mentor no Ordenar.
  await p.locator('[data-action="modo-estrutura"]').click(); await esperar(p);
  await p.locator('.campo-escolha[data-action="ed-ordenar"]').click(); await esperar(p, 300);
  await p.locator(".modal button", { hasText: "Prioridade do Mentor" }).click(); await esperar(p, 700);
  const prio = await p.evaluate(() => ({ campo: document.querySelector('.campo-escolha[data-action="ed-ordenar"]').textContent.trim(), tip: document.querySelector(".ed-linha .ed-l-nome")?.getAttribute("data-tip") || "" }));
  ok("M3: «Prioridade do Mentor» ordena e explica no balão do nome", prio.campo === "Ordenar: Prioridade do Mentor" && /^Prioridade do Mentor: relevância /.test(prio.tip), JSON.stringify(prio));
  ok("Sem erro de página (com IA)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── 3. O pedido do usuário durante a rodada não espera; dois perfis sem misturar ─────────────────
{
  const { ctx, p, erros, pedidos } = await sessao({ ia: true, atraso: 2500 });
  await p.evaluate(() => { globalThis.__MENTOR_RITMO_MS = 1500; window.app.store.setConfig({ iaPlano: "gratuito" }); });
  for (let i = 0; i < 4; i++) await criarProva(p, { id: `pr_${i}`, n: 40 });
  await p.evaluate(() => window.app.navigate("edital")); await esperar(p, 4500);
  const rodando = await p.evaluate(() => window.app.store.statusMentorRelevancia());
  ok("A rodada de fundo está em curso, com progresso na faixa", rodando.rodando && (await p.evaluate(() => /Classificando as provas: \d+ de 160 questões/.test(document.querySelector(".ed-faixa")?.textContent || ""))), JSON.stringify(rodando));
  // Pedido do usuário: «Explicar meu desempenho» no painel.
  const disc = await p.evaluate(() => window.app.store.get().disciplinas.find((d) => d.nome === "Direito Civil").id);
  await p.evaluate((id) => window.app.navigate("edital", { dossieDiscId: id }), disc); await esperar(p, 800);
  const t0 = Date.now();
  await p.locator('[data-action="ddx-explicar"]').click();
  await p.waitForSelector(".ddx-analise-txt", { timeout: 20000 }).catch(() => {});
  const dt = Date.now() - t0;
  ok("O pedido do usuário no meio da rodada não espera mais que alguns segundos", dt < 5000 && (await p.locator(".ddx-analise-txt").count()) === 1, `${dt} ms`);
  // Dois perfis: troca no meio; o outro não recebe nada.
  const pA = await p.evaluate(() => window.app.store.get().perfilAtivo);
  const pB = await p.evaluate(() => window.app.store.criarPerfil("Outro concurso"));
  await esperar(p, 5000);
  const b = await p.evaluate(() => ({ props: (window.app.store.get().relPropostas || []).length, q: window.app.store.get().questoes.filter((q) => q.topicoSugerido !== undefined).length, web: Object.keys(window.app.store.get().relWeb || {}).length }));
  ok("R2-18: o outro perfil não recebe propostas nem classificações", b.props === 0 && b.q === 0 && b.web === 0, JSON.stringify(b));
  const parou = await p.evaluate(() => window.app.store.statusMentorRelevancia().rodando);
  ok("R2-18: trocar de concurso para a rodada", !parou);
  const feitosAntes = await p.evaluate((pa) => { const st = window.app.store.get(); const perf = st.perfis.find((x) => x.id === pa); return perf.questoes.filter((q) => q.topicoSugerido !== undefined).length; }, pA);
  await p.evaluate((id) => window.app.store.trocarPerfil(id), pA);
  await p.evaluate(() => { globalThis.__MENTOR_RITMO_MS = 30; window.app.navigate("edital"); });
  await p.waitForFunction(() => window.app.store.get().questoes.filter((q) => /^pr_/.test(q.provaId) && q.topicoSugerido === undefined).length === 0, null, { timeout: 60000 }).catch(() => {});
  const feitos = await p.evaluate(() => window.app.store.get().questoes.filter((q) => /^pr_/.test(q.provaId) && q.topicoSugerido !== undefined).length);
  ok("R2-18: ao voltar, retoma de onde parou e termina sozinha", feitos === 160 && feitosAntes > 0 && feitosAntes < 160, `${feitosAntes} → ${feitos}`);
  const classifs = pedidos.filter((x) => x.t === "classif").length;
  ok("Cada questão classificada uma vez (5 lotes de 35 para 160 questões, sem repetir)", classifs === 5, String(classifs));
  ok("Sem erro de página (rodada)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── 4. M5: a IA confirma o vínculo suspeito antes de a faixa mostrar ──────────────────────────────
for (const v of ["sugerido", "atual"]) {
  const { ctx, p, erros } = await sessao({ ia: true, vinc: { v } });
  await p.evaluate(() => {
    globalThis.__MENTOR_RITMO_MS = 30;
    const s = window.app.store; const st = s.get();
    const civ = st.disciplinas.find((d) => d.nome === "Direito Civil");
    const tc = st.topicos.filter((t) => t.disciplinaId === civ.id);
    const pres = tc.find((t) => /Prescri/.test(t.nome)), contr = tc.find((t) => /Contratos/.test(t.nome));
    const txt = "Prescrição e decadência. A prescrição extingue a pretensão; a decadência extingue o direito potestativo. Prazo prescricional, interrupção da prescrição, suspensão da prescrição, prazo decadencial, decadência legal e convencional. ".repeat(6);
    st.documentos.push({ id: "doc_m5", titulo: "Apostila de Civil", criadoEm: new Date().toISOString(), texto: txt, paginas: [{ n: 1, texto: txt }, { n: 2, texto: txt }], estrutura: { blocos: [{ titulo: "Prescrição e decadência", pIni: 1, pFim: 2, topicoId: contr.id }] } });
    s.setConfig({});
  });
  await p.evaluate(() => window.app.store.calcularVinculosSuspeitos()); await esperar(p, 300);
  const cand = await p.evaluate(() => { const s = window.app.store; const ia = s.iaDisponivel; s.iaDisponivel = () => false; const r = (s.vinculosSuspeitosProntos(5) || []).length; s.iaDisponivel = ia; return r; });
  await p.evaluate(() => window.app.navigate("edital")); await esperar(p, 5000);
  const vis = await p.evaluate(() => (window.app.store.vinculosSuspeitosProntos(5) || []).length);
  if (v === "sugerido") ok("M5: o classificador acha o candidato e a faixa mostra depois de a IA confirmar", cand === 1 && vis === 1, `${cand} candidato(s), ${vis} visível(is)`);
  else ok("M5: vínculo que a IA mantém não aparece na faixa", cand === 1 && vis === 0, `${cand} candidato(s), ${vis} visível(is)`);
  ok(`Sem erro de página (M5 ${v})`, erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── 5. Celular 390, escuro ────────────────────────────────────────────────────────────────────────
{
  const { ctx, p, erros } = await sessao({ w: 390, h: 844 });
  await p.evaluate(() => window.app.store.setConfig({ tema: "escuro" }));
  const nomes = await p.evaluate(() => window.app.store.get().topicos.slice(0, 3).map((t) => t.nome));
  await p.evaluate((txt) => window.app.store.guardarListaRelevancia(txt), nomes.join("\n"));
  await p.evaluate(() => window.app.navigate("edital")); await esperar(p, 800);
  await p.locator('.ed-faixa [data-action="abrir-relevancia"]').first().tap(); await esperar(p, 800);
  const m = await p.evaluate(() => { const md = document.querySelector(".mm-modal").getBoundingClientRect(); const c = document.querySelector(".mm-corpo"); return { dentro: md.left >= 0 && md.right <= 390, lado: c.scrollWidth > c.clientWidth + 1, alturas: [...document.querySelectorAll(".rj-linha")].map((l) => Math.round(l.getBoundingClientRect().height)) }; });
  ok("Celular: a janela cabe, sem rolagem lateral, linhas de 44 px ou mais", m.dentro && !m.lado && m.alturas.length === 3 && m.alturas.every((h) => h >= 44), JSON.stringify(m));
  const tr = await p.evaluate(() => { const r = []; const w = document.createTreeWalker(document.querySelector(".mm-modal"), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const t = n.textContent.trim(); if (t.includes("—") && t !== "—") r.push(t.slice(0, 60)); } return r; });
  ok("Sem travessão em texto na janela", tr.length === 0, JSON.stringify(tr));
  await p.screenshot({ path: path.join(OUT, "e9-janela-390.png") });
  await p.locator('[data-action="rj-aceitar"]').tap(); await esperar(p, 600);
  ok("Celular: «Aceitar tudo» no toque", (await p.evaluate(() => window.app.store.propostasRelevancia().length)) === 0);
  ok("Sem erro de página (celular)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── 6. Estatística do cursinho: achada sozinha, «Não usar», escolhida na Biblioteca, arquivo, IA ─────────
{
  const { ctx, p, erros } = await sessao();
  const civ = await p.evaluate(() => { const st = window.app.store.get(); const d = st.disciplinas.find((x) => x.nome === "Direito Civil"); const pc = st.disciplinas.find((x) => x.nome === "Direito Processual Civil"); return { civ: st.topicos.filter((t) => t.disciplinaId === d.id).map((t) => t.nome), pc: st.topicos.filter((t) => t.disciplinaId === pc.id).map((t) => t.nome) }; });
  await p.evaluate((c) => {
    const st = window.app.store.get();
    const raiox = `1. DIREITO CIVIL\n| ${c.civ[0]} | 41,50% |\n| ${c.civ[1]} | 20,00% |\n\n2. DIREITO PROCESSUAL CIVIL\n| ${c.pc[0]} | 35,10% |\n| ${c.pc[1]} | 12,40% |`;
    st.documentos.push({ id: "doc_raiox", titulo: "Raio-x da banca", criadoEm: new Date().toISOString(), texto: raiox, paginas: [{ n: 1, texto: raiox }] });
    const outro = "Apostila de revisão.\nCapítulo 1. Conceitos iniciais.";
    st.documentos.push({ id: "doc_sem", titulo: "Apostila de revisão", criadoEm: new Date().toISOString(), texto: outro, paginas: [{ n: 1, texto: outro }] });
  }, civ);
  await abrirRel(p);
  const linhaEstat = () => p.evaluate(() => { const l = [...document.querySelectorAll(".rj-fonte")].find((x) => /Estatística/.test(x.textContent)); return { det: l.querySelector(".rj-fonte-det").textContent.trim(), acao: l.querySelector(".rj-fonte-acao")?.textContent.trim() || "", info: l.querySelector(".info-dica")?.getAttribute("data-tip") || "" }; });
  const l0 = await linhaEstat();
  ok("Estatística: o material da Biblioteca é achado sozinho e aparece pelo título", l0.det === "“Raio-x da banca”", l0.det);
  ok("Estatística: a linha tem ação e o «i» explica o formato", l0.acao === "Editar" && /Sem a IA, ele lê um título numerado por disciplina/.test(l0.info), JSON.stringify(l0));
  await p.locator('[data-action="rj-estat"]').click(); await esperar(p, 300);
  const it0 = await p.evaluate(() => [...document.querySelectorAll(".rj-estat-item")].map((x) => [x.querySelector(".rj-estat-nome"), x.querySelector(".rj-estat-det"), x.querySelector("button")].map((e) => e.textContent.trim()).join(" ")));
  ok("Painel: o achado mostra quantas disciplinas e de onde veio", it0.length === 1 && /“Raio-x da banca” 2 disciplinas · achado pelo Mentor Não usar/.test(it0[0]), JSON.stringify(it0));
  await p.locator('[data-action="rj-estat-usar"]').click(); await esperar(p, 500);
  const nUsadas = await p.evaluate(() => window.app.store.materiaisComIncidencia().length);
  const l1 = await linhaEstat();
  ok("«Não usar» tira o material das fontes (a escolha do usuário vence)", nUsadas === 0 && /^Nenhum material/.test(l1.det), `${nUsadas} · ${l1.det}`);
  await p.locator('[data-action="rj-estat-usar"]').click(); await esperar(p, 500);
  ok("«Usar» devolve o material", (await p.evaluate(() => window.app.store.materiaisComIncidencia().length)) === 1);

  // Da Biblioteca, sem IA, um material sem estatística: nada guardado, e o painel diz o formato.
  await p.locator('[data-action="rj-estat-biblioteca"]').click(); await esperar(p, 400);
  await p.evaluate(() => document.querySelectorAll(".modal .escolha-grupo").forEach((d) => (d.open = true)));
  await p.locator('.modal [data-v="doc_sem"]').click(); await esperar(p, 900);
  const msg = await p.evaluate(() => document.querySelector(".rj-estat-msg")?.textContent.trim() || "");
  ok("Sem IA e sem formato reconhecido: diz o formato que lê, sem erro nem «tente de novo»", /^Não reconheci a estatística em “Apostila de revisão”\. Sem a IA, eu leio um título numerado/.test(msg) && !/tente/i.test(msg), msg);
  ok("Nada guardado quando não reconheceu", (await p.evaluate(() => (window.app.store.get().relEstatisticas || []).length)) === 0);

  // Um arquivo .txt com percentual inteiro e «Tema: 30%», uma disciplina só (escolha do usuário entra).
  const arq = path.join(os.tmpdir(), "estatistica-civil.txt");
  fs.writeFileSync(arq, `1. DIREITO CIVIL\n${civ.civ[2]}: 30%\n${civ.civ[3] || civ.civ[1]}: 18%\n`);
  await p.locator(".rj-estat-arq").setInputFiles(arq); await esperar(p, 1500);
  const t = await toastTxt(p);
  ok("Arquivo importado: lido sem a IA, com o percentual inteiro", /Li a estatística de “estatistica-civil”: 1 disciplina, 2 temas\./.test(t), t);
  const it1 = await p.evaluate(() => [...document.querySelectorAll(".rj-estat-item")].map((x) => [x.querySelector(".rj-estat-nome"), x.querySelector(".rj-estat-det"), x.querySelector("button")].map((e) => e.textContent.trim()).join(" ")));
  ok("Painel: o arquivo aparece como importado, com «Remover»", it1.some((x) => /“estatistica-civil” 1 disciplina · arquivo importado Remover/.test(x)), JSON.stringify(it1));
  const ev = await p.evaluate(async (nome) => { const st = window.app.store; const e = await st.evidenciasRelevancia(); const t = st.get().topicos.find((x) => x.nome === nome); return e.material.get(t.id) || null; }, civ.civ[2]);
  ok("O arquivo vira evidência para a proposta do Mentor", ev && ev.titulo === "estatistica-civil", JSON.stringify(ev));
  const idArq = await p.evaluate(() => window.app.store.get().relEstatisticas[0].id);
  await p.locator(`[data-action="rj-estat-remover"][data-id="${idArq}"]`).click(); await esperar(p, 500);
  ok("«Remover» tira o arquivo", (await p.evaluate(() => (window.app.store.get().relEstatisticas || []).length)) === 0);
  ok("Sem erro de página (estatística sem IA)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}
{
  const { ctx, p, erros, pedidos, estat } = await sessao({ ia: true });
  await p.evaluate(() => { globalThis.__MENTOR_RITMO_MS = 50; });
  const nomes = await p.evaluate(() => { const st = window.app.store.get(); const d = st.disciplinas.find((x) => x.nome === "Direito Civil"); return st.topicos.filter((t) => t.disciplinaId === d.id).map((t) => t.nome); });
  estat.modo = "ok"; estat.r = [{ disciplina: "Direito Civil", temas: [{ tema: nomes[0], pct: 40 }, { tema: nomes[1], pct: "25,5" }] }];
  await p.evaluate(() => {
    const st = window.app.store.get();
    const t = "Gráfico de incidência. Os temas mais cobrados em Civil aparecem na figura da página 3.";
    st.documentos.push({ id: "doc_graf", titulo: "Raio-x em gráfico", criadoEm: new Date().toISOString(), texto: t, paginas: [{ n: 1, texto: t }] });
  });
  await abrirRel(p);
  const rot = await p.locator('[data-action="rj-estat"]').textContent();
  ok("Sem estatística: o botão da linha é «Escolher material»", rot.trim() === "Escolher material", rot);
  await p.locator('[data-action="rj-estat"]').click(); await esperar(p, 300);
  const vazio = await p.evaluate(() => document.querySelector(".rj-estat-vazio")?.textContent.trim() || "");
  ok("Painel vazio diz o que fazer", vazio === "Nenhuma estatística ainda. Escolha o material na Biblioteca ou importe o arquivo.", vazio);
  const escolherDoc = async (id) => { await p.locator('[data-action="rj-estat-biblioteca"]').click(); await esperar(p, 400); await p.evaluate(() => document.querySelectorAll(".modal .escolha-grupo").forEach((d) => (d.open = true))); await p.locator(`.modal [data-v="${id}"]`).click(); };
  await escolherDoc("doc_graf"); await esperar(p, 1500);
  const t = await toastTxt(p);
  ok("Formato não reconhecido + IA: a IA lê a estatística", pedidos.some((x) => x.t === "estat") && /Li a estatística de “Raio-x em gráfico”: 1 disciplina, 2 temas\./.test(t), t);
  const it = await p.evaluate(() => [...document.querySelectorAll(".rj-estat-item")].map((x) => [x.querySelector(".rj-estat-nome"), x.querySelector(".rj-estat-det"), x.querySelector("button")].map((e) => e.textContent.trim()).join(" ")));
  ok("Painel: «lido pela IA»", it.some((x) => /“Raio-x em gráfico” 1 disciplina · da Biblioteca · lido pela IA/.test(x)), JSON.stringify(it));
  const sec = await p.evaluate(() => window.app.store.get().relEstatisticas[0].secoes[0].temas.map((x) => x.pct));
  ok("O percentual com vírgula da IA vira número", sec.join(",") === "40,25.5", JSON.stringify(sec));

  // A IA não acha nada: nada guardado, o painel diz por quê.
  estat.modo = "vazio";
  await p.evaluate(() => { const st = window.app.store.get(); const t = "Cronograma de estudos da semana."; st.documentos.push({ id: "doc_crono", titulo: "Cronograma", criadoEm: new Date().toISOString(), texto: t, paginas: [{ n: 1, texto: t }] }); });
  await escolherDoc("doc_crono"); await esperar(p, 1500);
  const m2 = await p.evaluate(() => document.querySelector(".rj-estat-msg")?.textContent.trim() || "");
  ok("A IA não achou: diz que o material não tem estatística, e nada fica na lista", /^Não achei estatística de incidência em “Cronograma”/.test(m2) && (await p.evaluate(() => window.app.store.get().relEstatisticas.map((e) => e.titulo).join("|"))) === "Raio-x em gráfico", m2);

  // A IA falha agora: a escolha fica pendente e a rodada de fundo lê sozinha depois.
  estat.modo = "falha";
  await p.evaluate(() => window.app.store.setConfig({ _esperasInsistir: [] }));
  await p.evaluate(() => { const st = window.app.store.get(); const t = "Material com a estatística só em imagem."; st.documentos.push({ id: "doc_img", titulo: "Raio-x em imagem", criadoEm: new Date().toISOString(), texto: t, paginas: [{ n: 1, texto: t }] }); });
  await escolherDoc("doc_img"); await esperar(p, 800);
  const lendo = await p.evaluate(() => document.querySelector(".rj-edit .rj-prog")?.textContent.trim() || "");
  ok("Enquanto a IA lê, o painel mostra o progresso", lendo === "Lendo “Raio-x em imagem”…", lendo);
  // A chamada insiste sozinha (o mesmo modelo, o modelo seguinte, três passadas com espera de 20 s e 45 s):
  // o teste encurta as esperas entre as passadas pelo ajuste que o app tem para isso.
  await p.waitForFunction(() => !!document.querySelector(".rj-estat-msg"), null, { timeout: 180000 }).catch(() => {});
  const m3 = await p.evaluate(() => document.querySelector(".rj-estat-msg")?.textContent.trim() || "");
  ok("A IA falhou: a escolha fica e o sistema lê sozinho depois (nada de «tente de novo»)", /fica na lista e eu leio sozinho assim que ela voltar/.test(m3) && !/tente/i.test(m3), m3);
  const det = await p.evaluate(() => { const l = [...document.querySelectorAll(".rj-fonte")].find((x) => /Estatística/.test(x.textContent)); return l.querySelector(".rj-fonte-det").textContent.trim(); });
  ok("A linha diz que um material aguarda a IA", /1 aguardando a IA$/.test(det), det);
  estat.modo = "ok"; estat.r = [{ disciplina: "Direito Civil", temas: [{ tema: nomes[2], pct: 33 }] }];
  await p.waitForFunction(async () => { await window.app.store.rodarMentorRelevancia(); return !window.app.store.estatisticasRelevancia().some((e) => e.pendente); }, null, { timeout: 60000, polling: 1500 }).catch(() => {});
  const pend = await p.evaluate(() => window.app.store.estatisticasRelevancia().filter((e) => e.titulo === "Raio-x em imagem").map((e) => ({ pendente: e.pendente, n: e.n, porIA: e.porIA })));
  ok("A rodada de fundo leu a estatística pendente", pend.length === 1 && !pend[0].pendente && pend[0].n === 1 && pend[0].porIA, JSON.stringify(pend));
  await p.screenshot({ path: path.join(OUT, "e9-estatistica.png") });
  ok("Sem erro de página (estatística com IA)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

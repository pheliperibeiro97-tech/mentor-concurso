// Ponta a ponta: ANÁLISE DO MENTOR (revisão 1 do #166, 09/12/2026). node e2e-mentor-analise.mjs <saida>
// Data fixa (quarta, 9/12/2026, 10h) e IA simulada que devolve, de propósito, o que o teste real
// com o Gemini mostrou: lembrete que vira consequência («para não perder a prova», com a prova sem
// data) e relevância que o panorama não traz («tópico de alta relevância»). A agenda tem tarefas
// FUTURAS já marcadas (quinta e sábado) e a proposta repete três delas e passa do tempo de quinta.
// Cobre: o que vai à IA (agenda dos 7 dias com o tempo livre; as regras novas), a conferência no
// app (cortes registrados e à vista), as tarefas repetidas tiradas com o motivo, o aviso de tempo
// do dia, e os três níveis de autonomia: o que entra sozinho, o que fica e o que a tela diz.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popularMentor } from "./popular-mentor.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-analise-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const DATA = "2026-12-09T10:00:00";

// O que a IA simulada devolve na análise (as frases ruins são as do teste real).
const RESPOSTA = {
  analise: "Controle de constitucionalidade, tópico de alta relevância, caiu para 55% nesta quinzena. Há três revisões vencidas.",
  atencao: [
    "Você anotou para hoje (09/12) o lembrete: Pagar inscrição do concurso; garanta a quitação para não perder a prova.",
    "Tópico de alta relevância com 83 questões e apenas 60% de aproveitamento",
    "Três revisões vencidas",
  ],
  melhorar: ["Alternar teoria e questões no mesmo bloco"],
  prioridades: [
    { titulo: "Reforçar Controle de constitucionalidade", motivo: "acerto caiu de 66% para 55% em 49 questões" },
    { titulo: "Pôr em dia as revisões", motivo: "3 vencidas, a mais antiga há 6 dias" },
  ],
  acoes: {
    metas: null,
    missoes: [
      { titulo: "Revisar Recursos", categoria: "Revisão", topico: "Recursos", dia: "sab", minutos: 30, porque: "Revisão vencida há 3 dias." },
      { titulo: "Bateria de questões de controle", categoria: "Prática", topico: "Controle de constitucionalidade", dia: "sex", minutos: 40, porque: "Acerto caiu nesta quinzena." },
      { titulo: "Questões de Teoria do crime", categoria: "Prática", topico: "Teoria do crime", dia: "qui", minutos: 40, porque: "Revisão vencida há 2 dias." },
      { titulo: "Leitura de Teoria do crime", categoria: "Materiais", topico: "Teoria do crime", dia: "sex", minutos: 50, porque: "Base para as questões." },
      { titulo: "Simulado de Penal", categoria: "Prática", topico: "", dia: "dom", minutos: 60, porque: "Medir Penal." },
    ],
    flashcards: [
      { frente: "Prescrição sintética A?", verso: "Resposta A.", topico: "Prescrição e decadência" },
      { frente: "Prescrição sintética B?", verso: "Resposta B.", topico: "Prescrição e decadência" },
    ],
    questoes: [], erros: [],
    resumos: [{ titulo: "Controle em uma página", conteudo: "Síntese sintética.", topico: "Controle de constitucionalidade" }],
    indicacoes: [],
  },
};

async function sessao(nivel, tipos) {
  const pedidos = [];
  const ctx = await abrirPerfil("ma-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 900 } });
  await ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (u.startsWith("https://generativelanguage.googleapis.com/")) {
      const corpo = r.request().postData() || "";
      pedidos.push(corpo);
      const json = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }] }) });
      if (/Recebe um PANORAMA/.test(corpo)) return json(RESPOSTA);
      if (/pediu OUTRA opção/.test(corpo)) return json({ titulo: "Leitura de Recursos", categoria: "Materiais", topico: "Recursos", dia: "seg", minutos: 30, porque: "Pague hoje para não perder a prova." });
      return json({});
    }
    return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
  });
  await ctx.clock.install({ time: new Date(DATA) });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2200);
  await popularMentor(p, { plano: false });
  await p.evaluate(({ nivel, tipos }) => {
    const st = window.app.store; const s = st.get();
    const top = (n) => s.topicos.find((t) => t.nome === n);
    // Agenda previsível: ficam as tarefas de hoje do populador geral; as dos outros dias e as
    // rotinas saem. Agenda FUTURA já marcada: quinta 10/12 (1h40) e sábado 12/12 (1h). Tempo diário: 2h.
    s.missoes.splice(0, s.missoes.length, ...s.missoes.filter((m) => !m.data || m.data <= "2026-12-09"));
    (s.rotinas || []).forEach((r) => { r.ativa = false; });
    st.addMissao({ titulo: "Questões — Controle de constitucionalidade", categoria: "Prática", topicoId: top("Controle de constitucionalidade").id, data: "2026-12-10", estimMin: 60 });
    st.addMissao({ titulo: "Leitura — Direitos fundamentais", categoria: "Materiais", topicoId: top("Direitos fundamentais").id, data: "2026-12-10", estimMin: 40 });
    st.addMissao({ titulo: "Simulado de Penal", categoria: "Prática", topicoId: null, data: "2026-12-12", estimMin: 60 });
    st.setConfig({ iaProvider: "gemini", iaKey: "chave-falsa-simulada", iaKeyReserva: "", metaDiariaMin: 120, dispDiariaMin: 120, mentorAutonomia: nivel, mentorAutoTipos: tipos || ["missoes"] });
  }, { nivel, tipos });
  return { ctx, p, erros, pedidos };
}
const st = (p, fn, arg) => p.evaluate(fn, arg);
const ir = async (p, rota) => { await p.evaluate((r) => window.app.navigate(r), rota); await p.waitForTimeout(500); };
const txt = (p, sel) => p.locator(sel).first().innerText().then((t) => t.replace(/\s+/g, " ").trim()).catch(() => "");
const doMentor = (p) => st(p, () => { const s = window.app.store.get(); return { m: s.missoes.filter((x) => x.origem === "mentor").map((x) => ({ t: x.titulo, d: x.data, min: x.estimMin })), f: s.flashcards.filter((x) => x.fonte && x.fonte.tipo === "mentor").length, r: s.resumos.filter((x) => x.origem && x.origem.tipo === "ia").length }; });
async function analisar(p) {
  await ir(p, "mentor");
  const antes = await st(p, () => window.app.store.get().config.mentorUltimaAnalise || "");
  await p.locator('[data-action="analisar"]').first().click(); // V3: sem proposta, o botão fica no card; com proposta, no topo
  await p.waitForFunction((a) => (window.app.store.get().config.mentorUltimaAnalise || "") !== a && !document.querySelector(".mt-prop .skeleton, .mt-prop .sk"), antes, { timeout: 20000 });
  await p.waitForTimeout(700);
}

// ---------- 1. Assistido: o que vai à IA, a conferência e a agenda ----------
{
  const { ctx, p, erros, pedidos } = await sessao("assistido");
  const antes = await doMentor(p);
  await analisar(p);
  const corpo = pedidos.find((c) => /Recebe um PANORAMA/.test(c)) || "";
  const pano = (() => { try { const u = JSON.parse(corpo).contents.map((x) => x.parts.map((y) => y.text).join("")).join(""); return JSON.parse(u.slice(u.indexOf("{"), u.lastIndexOf("}\n\nResponda") + 1)); } catch (_) { return null; } })();
  ok("a IA recebe a agenda dos 7 dias", !!(pano && pano.agenda && pano.agenda.dias.length === 7), pano ? JSON.stringify(pano.agenda.dias.map((d) => `${d.dia}:${d.tarefas.length}`)) : "sem panorama");
  const qui = pano && pano.agenda.dias.find((d) => d.data === "2026-12-10");
  ok("…com as tarefas FUTURAS de quinta e o tempo livre do dia", !!qui && qui.tarefas.map((t) => t.titulo).join("|") === "Questões — Controle de constitucionalidade|Leitura — Direitos fundamentais" && qui.marcadoMin === 100 && qui.livreMin === 20 && pano.agenda.tempoDiarioMin === 120, qui ? JSON.stringify(qui) : "");
  ok("…e não só a contagem da semana", !!pano && !("totalSemana" in (pano.planejado || {})));
  ok("a instrução proíbe consequência inventada e relevância sem dado", /NUNCA acrescente consequência/.test(corpo) && /FIDELIDADE AOS DADOS/.test(corpo) && /não repita tarefa já marcada/.test(corpo) && /livreMin/.test(corpo));
  ok("a prova está sem data no panorama", !!pano && pano.prova === null);

  const cartao = await txt(p, "#content");
  ok("tela: «para não perder a prova» não aparece", !/perder a prova/.test(cartao));
  ok("tela: «alta relevância» não aparece", !/alta relevância/.test(cartao));
  ok("análise completa avisa os trechos corrigidos", /3 trechos corrigidos pelo app/.test(await txt(p, ".mt-leve summary")), await txt(p, ".mt-leve summary"));
  await p.click(".mt-leve summary"); await p.waitForTimeout(200);
  const conf = await txt(p, ".mt-confere");
  ok("…e mostra cada corte com o motivo e o que ficou", /consequência que os seus dados não trazem/.test(conf) && /relevância que não está nos seus dados/.test(conf) && /ficou: Você anotou para hoje \(09\/12\) o lembrete: Pagar inscrição do concurso\./.test(conf), conf.slice(0, 300));
  ok("o lembrete continua na atenção, como está", /Você anotou para hoje \(09\/12\) o lembrete: Pagar inscrição do concurso\./.test(await txt(p, ".mt-leve-corpo")));
  ok("a análise fica sem o adjetivo", /Controle de constitucionalidade caiu para 55% nesta quinzena\./.test(await txt(p, ".mentor-analise-txt")), await txt(p, ".mentor-analise-txt"));

  ok("assistido: nada entrou nos destinos", JSON.stringify(await doMentor(p)) === JSON.stringify(antes));
  ok("cartão: o app tirou 3 tarefas que repetiam a agenda", /O app tirou 3 tarefas que repetiam a sua agenda/.test(await txt(p, ".mt-avisos")), await txt(p, ".mt-avisos"));
  ok("cartão conta 5 de 8 itens", /5 de 8 itens/.test(await txt(p, ".mt-prop-cab")), await txt(p, ".mt-prop-cab"));
  const dica = await p.locator('[data-action="analisar"]').first().getAttribute("data-tip");
  ok("«Reanalisar» diz que a proposta fica salva e só entra o que você aplicar", /fica salva para você revisar\. Nos destinos, só entra o que você aplicar/.test(dica), dica);

  await p.click('[data-action="mt-ajustar"]'); await p.waitForTimeout(300);
  ok("ajustar: diz o que é salvo e o que entra", /os ajustes ficam salvos na proposta; nos destinos, só entra o que você aplicar/.test(await txt(p, ".page-head .sub")) && (await txt(p, ".page-head .mt-modo")) === "Modo Assistido: o Mentor não aplica nada sozinho.");
  const it = async (k) => txt(p, `.mt-it[data-k="${k}"]`);
  ok("repete a de HOJE: tirada pelo app, com o motivo", /O app tirou: repete “Revisão — Recursos”, já agendada para qua 09\/12/.test(await it("missoes:0")) && (await p.locator('.mt-it.fora[data-k="missoes:0"]').count()) === 1, await it("missoes:0"));
  ok("repete a FUTURA de quinta: tirada, com o motivo", /repete “Questões — Controle de constitucionalidade”, já agendada para qui 10\/12/.test(await it("missoes:1")), await it("missoes:1"));
  ok("mesmo título no sábado: tirada", /repete “Simulado de Penal”, já agendada para sáb 12\/12/.test(await it("missoes:4")), await it("missoes:4"));
  ok("quinta passa do tempo: fica, com o aviso", (await p.locator('.mt-it.fora[data-k="missoes:2"]').count()) === 0 && /Passa do seu tempo do dia: qui 10\/12 fica com 2h20 de 2h/.test(await it("missoes:2")), await it("missoes:2"));
  ok("a que cabe e não repete: sem aviso", !/Passa|Repete|O app tirou/.test(await it("missoes:3")));
  // Desfazer a tirada pelo app: volta, e o aviso de repetição continua à vista.
  await p.click('.mt-it[data-k="missoes:1"] [data-action="mt-desfazer"]'); await p.waitForTimeout(250);
  ok("desfazer devolve a tarefa, com o aviso de que repete", (await p.locator('.mt-it.fora[data-k="missoes:1"]').count()) === 0 && /Repete “Questões — Controle de constitucionalidade”, já agendada para qui 10\/12/.test(await it("missoes:1")), await it("missoes:1"));
  // Mudar a de quinta para sexta tira o excesso.
  await p.click('.mt-it[data-k="missoes:2"] [data-action="mt-menu"]'); await p.click('[data-action="mt-dia"]'); await p.waitForTimeout(150);
  await p.click('.mt-it[data-k="missoes:2"] [data-dia="2026-12-13"]'); await p.waitForTimeout(250);
  ok("mudar o dia para domingo: o aviso de tempo some", !/Passa do seu tempo/.test(await it("missoes:2")), await it("missoes:2"));
  await p.click('.mt-it[data-k="missoes:2"] [data-action="mt-menu"]'); await p.click('[data-action="mt-dia"]'); await p.waitForTimeout(150);
  await p.click('.mt-it[data-k="missoes:2"] [data-dia="2026-12-10"]'); await p.waitForTimeout(250);

  await p.click('.mt-barra [data-action="mt-revisar"]'); await p.waitForTimeout(400);
  ok("confirmação: só a proposta fica salva; nos destinos, ao aplicar", (await txt(p, ".mt-conf-s")) === "Ao tocar em Aplicar, isto entra nos destinos abaixo. Até lá, só a proposta fica salva no app, com os seus ajustes.");
  ok("confirmação: o modo Assistido dito", (await txt(p, ".mt-conf .mt-modo")) === "Modo Assistido: o Mentor não aplica nada sozinho.");
  const plan = await txt(p, ".mt-conf-l li:first-child");
  ok("confirmação: Planejamento avisa a repetida e o dia que passa do tempo", /1 repete uma tarefa já agendada/.test(plan) && /qui 10\/12 passa do seu tempo do dia \(2h20 de 2h\)/.test(plan) && /Voltar e ajustar/.test(plan), plan);
  ok("nada gravado ao abrir a confirmação", JSON.stringify(await doMentor(p)) === JSON.stringify(antes));
  await p.click('.mt-conf [data-c="aplicar"]'); await p.waitForTimeout(600);
  const dep = await doMentor(p);
  ok("aplicar: entram as 3 tarefas que você deixou (a devolvida inclusive), 2 flashcards e 1 resumo", dep.m.length === 3 && dep.f === 2 && dep.r === 1 && dep.m.map((x) => x.d).join() === "2026-12-11,2026-12-10,2026-12-11", JSON.stringify(dep));
  ok("sem erros de página", !erros.length, erros.join(" | "));
  await p.screenshot({ path: path.join(OUT, "assistido.png"), fullPage: true });
  await ctx.close();
}

// ---------- 2. Colaborativo: só a tarefa sem conflito entra sozinha ----------
{
  const { ctx, p, erros } = await sessao("colaborativo");
  await ir(p, "mentor");
  const dica = await p.locator('[data-action="analisar"]').first().getAttribute("data-tip");
  ok("colaborativo: «Analisar» avisa que as tarefas entram direto, menos as com conflito", /No modo Colaborativo, tarefas na agenda entram direto nos destinos, menos o que repete a agenda ou passa do tempo do dia/.test(dica), dica);
  await analisar(p);
  const d = await doMentor(p);
  ok("colaborativo: entrou só a tarefa que cabe e não repete", d.m.length === 1 && d.m[0].t === "Leitura de Teoria do crime" && d.m[0].d === "2026-12-11" && d.m[0].min === 50 && d.f === 0 && d.r === 0, JSON.stringify(d));
  const av = await txt(p, ".mt-avisos");
  ok("cartão: diz o que entrou direto e o que ficou", /Modo Colaborativo: 1 tarefa já entrou direto nos destinos nesta análise \(desfazer em Quanto o Mentor faz sozinho\)\. 4 tarefas ficaram aqui porque repetem a agenda ou passam do tempo do dia\./.test(av), av);
  const pl = await st(p, () => window.app.store.get().config.mentorPlano);
  ok("a proposta guarda as 4 tarefas que ficaram, com as tiradas ainda marcadas", pl.acoes.missoes.length === 4 && pl.ajustes.fora["missoes:0"] && pl.ajustes.fora["missoes:1"] && !pl.ajustes.fora["missoes:2"] && pl.ajustes.fora["missoes:3"] && pl.acoes.missoes[3].titulo === "Simulado de Penal", JSON.stringify(pl.ajustes));
  await p.click('[data-action="mt-revisar"]'); await p.waitForTimeout(400);
  ok("confirmação repete o que o modo já aplicou", /^Modo Colaborativo: 1 tarefa já entrou direto nos destinos nesta análise/.test(await txt(p, ".mt-conf .mt-modo")));
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  // Desfazer pela seção «Quanto o Mentor faz sozinho».
  await p.click('.mentor-sec[data-sec="autonomia"] summary'); await p.waitForTimeout(200);
  await p.click('[data-action="aut-desfazer"]'); await p.waitForTimeout(400);
  ok("desfazer remove a tarefa aplicada", (await doMentor(p)).m.length === 0);
  ok("e o cartão diz que foi desfeito", /O que o modo Colaborativo aplicou sozinho nesta análise foi desfeito\./.test(await txt(p, ".mt-avisos")), await txt(p, ".mt-avisos"));
  ok("sem erros de página", !erros.length, erros.join(" | "));
  await p.screenshot({ path: path.join(OUT, "colaborativo.png"), fullPage: true });
  await ctx.close();
}

// ---------- 3. Autônomo (tarefas, flashcards e resumos autorizados) ----------
{
  const { ctx, p, erros } = await sessao("autonomo", ["missoes", "flashcards", "resumos"]);
  await analisar(p);
  const d = await doMentor(p);
  ok("autônomo: entram a tarefa sem conflito, os 2 flashcards e o resumo", d.m.length === 1 && d.f === 2 && d.r === 1, JSON.stringify(d));
  const av = await txt(p, ".mt-avisos");
  ok("cartão: lista o que entrou direto", /Modo Autônomo: 1 tarefa, 2 flashcards e 1 resumo já entraram direto nos destinos nesta análise/.test(av), av);
  const pl = await st(p, () => window.app.store.get().config.mentorPlano);
  ok("na proposta ficam só as 4 tarefas retidas", pl.acoes.missoes.length === 4 && pl.acoes.flashcards.length === 0 && pl.acoes.resumos.length === 0);
  await p.click('[data-action="mt-ajustar"]'); await p.waitForTimeout(300);
  ok("ajustar: o modo Autônomo dito no topo", /^Modo Autônomo: 1 tarefa, 2 flashcards e 1 resumo já entraram direto/.test(await txt(p, ".page-head .mt-modo")));
  ok("sem erros de página", !erros.length, erros.join(" | "));
  await ctx.close();
}

// ---------- 4. Nível mudado depois da análise: nada entrou sozinho nesta proposta ----------
{
  const { ctx, p, erros, pedidos } = await sessao("assistido");
  await analisar(p);
  await st(p, () => window.app.store.setConfig({ mentorAutonomia: "colaborativo" }));
  await ir(p, "mentor");
  await p.click('[data-action="mt-ajustar"]'); await p.waitForTimeout(300);
  // «Pedir outra» numa tarefa: a agenda vai junto, e o porquê novo também é conferido.
  await p.click('.mt-it[data-k="missoes:3"] [data-action="mt-menu"]'); await p.click('.mt-menu [data-action="mt-trocar"]');
  await p.waitForFunction(() => !document.querySelector(".mt-it.trocando"), null, { timeout: 15000 }); await p.waitForTimeout(300);
  const troca = pedidos.filter((c) => /pediu OUTRA opção/.test(c)).pop() || "";
  ok("pedir outra (tarefa): a agenda dos dias vai junto", /AGENDA dos próximos dias/.test(troca) && /Questões — Controle de constitucionalidade/.test(troca) && /livreMin/.test(troca));
  const novoIt = await txt(p, '.mt-it[data-k="missoes:3"]');
  ok("pedir outra (tarefa): o porquê sem a consequência inventada", novoIt.includes("Seg 14/12 · Leitura de Recursos · 30 min") && novoIt.includes("Pague hoje.") && !/perder a prova/.test(novoIt), novoIt);
  ok("proposta antiga com o nível novo: diz que nada entrou e quando passa a valer", (await txt(p, ".page-head .mt-modo")) === "Modo Colaborativo: nesta proposta, nada entrou sozinho. A partir da próxima análise, tarefas na agenda entram direto nos destinos, menos o que repete a agenda ou passa do tempo do dia.", await txt(p, ".page-head .mt-modo"));
  ok("sem erros de página", !erros.length, erros.join(" | "));
  await ctx.close();
}

// ---------- Auditoria F70–F72 (V14): dia de folga ----------
// A IA recebe os dias sem estudo; se ainda assim marcar tarefa num deles, ela vai ao próximo dia de estudo da semana.
{
  const { ctx, p, erros, pedidos } = await sessao("assistido");
  await p.evaluate(() => window.app.store.setConfig({ diasFolga: [6] })); // sábado
  await analisar(p);
  const corpo = pedidos.find((c) => /Recebe um PANORAMA/.test(c)) || "";
  const dias = await st(p, () => (window.app.store.get().config.mentorPlano.acoes.missoes || []).map((m) => m.dia));
  ok("folga: a IA recebe os dias sem estudo e a regra", /diasSemEstudo/.test(corpo) && /\\"sab\\"|\"sab\"/.test(corpo) && /NÃO marque tarefa nesses dias/.test(corpo));
  ok("folga: a tarefa que a IA pôs no sábado vai para o domingo", dias[0] === "dom" && !dias.includes("sab"), JSON.stringify(dias));
  ok("folga: sem erros de página", !erros.length, erros.join(" | "));
  await ctx.close();
}

const nOk = res.filter((l) => l.startsWith("OK")).length, nF = res.length - nOk;
fs.writeFileSync(path.join(OUT, "e2e-mentor-analise.txt"), res.join("\n"));
console.log(`\n${nOk} OK, ${nF} FALHA`);
process.exit(nF ? 1 : 0);

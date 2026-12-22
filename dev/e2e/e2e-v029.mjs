// Ponta a ponta v0.29 (auditoria de 07/12/2026). node e2e-v029.mjs <saida>
// 1. «Sem classificação» separado de «Não cai»: registro antigo (peso 0, sem marca) aparece como
//    Sem classificação; «Não cai» é escolha explícita (naoCai) e pode ser desfeita na pílula.
// 2. Edital: aviso na faixa do Mentor com a contagem, «Sugerir com IA» e «Classificar por disciplina»
//    (Frente 73, E2: a pílula é um menu de itens marcados; «Sem classificação» aparece como «—»).
// 3. Revisão em lote opcional: grupos recolhidos, nada marcado no início, «Marcar todos» por
//    disciplina; só o escolhido vira «Não cai»; decisão tomada no meio-tempo não é sobrescrita.
// 4. Sugestão de relevância: tópico «Não cai» começa de fora e a linha diz que foi escolha sua.
// 5. Reta final: tópico < 50 ou sem classificação só tem prática direcionada (refazer erros ou
//    aproveitamento < 60%); sem isso, fica fora; nunca «questões novas». Aviso descreve a regra.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

async function sessao({ w = 1366, h = 768 } = {}) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("v29-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort(); });
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await p.waitForTimeout(2500); await popular(p);
  return { ctx, p, erros };
}
const ir = async (p, rota) => { await p.evaluate((r) => window.app.navigate(r), rota); await p.waitForTimeout(700); };
const st = (p, f, a) => p.evaluate(f, a);
// F73 (E2): pílula = <details class="ed-rel" data-id data-rel> com menu de itens «rel-set».
const pilula = (p, id) => p.locator(id ? `details.ed-rel[data-id="${id}"]` : "details.ed-rel").first();
async function escolherRel(p, id, v) {
  await pilula(p, id).locator("summary").click(); await p.waitForTimeout(250);
  await p.locator(`details.ed-rel[data-id="${id}"] [data-action="rel-set"][data-v="${v}"]`).click(); await p.waitForTimeout(500);
}
async function abrirTudo(p) {
  if (await p.locator('[data-action="ed-recolher"]').count()) { await p.locator('[data-action="ed-recolher"]').first().click(); await p.waitForTimeout(400); }
  if (await p.locator('[data-action="ed-expandir"]').count()) { await p.locator('[data-action="ed-expandir"]').first().click(); await p.waitForTimeout(400); }
}
const isoMais = `(k) => { const x = new Date(); x.setDate(x.getDate() + k); return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }`;

{
  const { ctx, p, erros } = await sessao();
  // ---------- 1. Estados ----------
  const est = await st(p, () => {
    const s = window.app.store; const ts = s.get().topicos;
    return { total: ts.length, sem: s.topicosSemClassificacao().length, algumaMarca: ts.some((t) => "naoCai" in t) };
  });
  ok("Registros antigos (peso 0, sem marca) contam como sem classificação; nenhuma marca gravada", est.sem === est.total && !est.algumaMarca, JSON.stringify(est));
  await ir(p, "edital");
  await abrirTudo(p);
  const pil = pilula(p);
  const sum0 = pil.locator("summary");
  ok("Pílula mostra «Sem classificação» como «—» discreto, com a explicação no tooltip", (await sum0.innerText()).trim() === "—" && (await sum0.getAttribute("class")).includes("relp-sem") && /Sem classificação/.test(await sum0.getAttribute("data-tip")));
  const id0 = await pil.getAttribute("data-id");
  await sum0.click(); await p.waitForTimeout(250);
  const opcoes = await p.locator(`details.ed-rel[data-id="${id0}"] [data-action="rel-set"]`).evaluateAll((els) => els.map((e) => e.getAttribute("data-v")).join());
  ok("A pílula oferece «Sem classificação» e «Não cai» como opções distintas (na ordem da régua)", opcoes === "altissima,alta,media,baixa,sem,nd", opcoes);
  ok("O nível atual vem marcado no menu", (await p.locator(`details.ed-rel[data-id="${id0}"] [data-action="rel-set"][data-v="sem"]`).getAttribute("aria-checked")) === "true");
  await p.locator(`details.ed-rel[data-id="${id0}"] [data-action="rel-set"][data-v="nd"]`).click(); await p.waitForTimeout(500);
  ok("Escolher «Não cai» grava a marca explícita", await st(p, (id) => window.app.store.get().topicos.find((t) => t.id === id).naoCai === true, id0));
  ok("Pílula «Não cai» com contorno cheio", (await pilula(p, id0).locator("summary").getAttribute("class")).includes("relp-nd"));
  await escolherRel(p, id0, "alta");
  const t0 = await st(p, (id) => window.app.store.get().topicos.find((t) => t.id === id), id0);
  ok("Dar um nível apaga a marca «Não cai»", t0.peso === 70 && !("naoCai" in t0));
  await escolherRel(p, id0, "sem");
  const t1 = await st(p, (id) => window.app.store.get().topicos.find((t) => t.id === id), id0);
  ok("Voltar a «Sem classificação» limpa nível e marca", !t1.peso && !t1.maisCai && !("naoCai" in t1));

  // ---------- 2. Linha do Edital ----------
  const n = await st(p, () => window.app.store.topicosSemClassificacao().length);
  const linha = (await p.locator(".ed-faixa").innerText()).replace(/\s+/g, " ");
  ok("Edital mostra a contagem dos sem classificação na faixa do Mentor", linha.includes(`${n} tópicos sem classificação`), linha);
  ok("Dois caminhos, com os nomes iguais em todo lugar", (await p.locator('.ed-faixa [data-action="toggle-sug-ia"]').innerText()).trim() === "Sugerir com IA" && (await p.locator('.ed-faixa [data-action="semclass-revisar"]').innerText()).trim() === "Classificar por disciplina");
  await p.screenshot({ path: path.join(OUT, "v029-edital-1366.png") });

  // ---------- 3. Revisão em lote ----------
  await p.locator('.ed-faixa [data-action="semclass-revisar"]').click(); await p.waitForTimeout(600);
  const modal = p.locator(".mm-modal").last();
  ok("Revisão abre com grupos recolhidos (nenhum tópico à vista)", (await modal.locator(".pv-grupo-rec").count()) === 4 && (await modal.locator(".pv-item").count()) === 0);
  ok("Modo de revisão com tópicos: «Um por vez»", (await modal.locator('.pv-modos [data-action="pv-modo"][data-m="uma"]').innerText()).trim() === "Um por vez");
  ok("Sem «Marcar todos» geral; só por disciplina", (await modal.locator('[data-action="pv-todas"]').count()) === 0 && (await modal.locator('[data-action="pv-grupo"]').count()) === 4);
  const pe0 = (await modal.locator(".pv-pe .btn-primary").innerText()).trim();
  ok("Nada vem marcado: botão desligado", (await modal.locator(".pv-pe .btn-primary").isDisabled()) && /Marcar como Não cai/.test(pe0), pe0);
  await p.screenshot({ path: path.join(OUT, "v029-lote-recolhido-1366.png") });
  const g1 = modal.locator(".pv-grupo-rec").first();
  await g1.locator('[data-action="pv-grupo-abrir"]').click(); await p.waitForTimeout(300);
  ok("Abrir o grupo mostra os tópicos, desmarcados", (await modal.locator(".pv-item").count()) === 3 && (await g1.locator('[data-action="pv-grupo-abrir"]').getAttribute("aria-expanded")) === "true");
  await g1.locator('[data-action="pv-grupo"]').click(); await p.waitForTimeout(300);
  const pe1 = (await modal.locator(".pv-pe .btn-primary").innerText()).trim();
  ok("«Marcar todos» do grupo: 3 tópicos", /Marcar 3 tópicos como Não cai/.test(pe1), pe1);
  await p.screenshot({ path: path.join(OUT, "v029-lote-aberto-1366.png") });
  // Decisão tomada no meio-tempo (outra tela) não é sobrescrita.
  const idsGrupo = await st(p, () => { const s = window.app.store; const d = s.get().disciplinas[0]; return s.get().topicos.filter((t) => t.disciplinaId === d.id).map((t) => t.id); });
  await st(p, (id) => window.app.store.setRelevancia(id, { peso: 95, maisCai: true }), idsGrupo[0]);
  await modal.locator(".pv-pe .btn-primary").click(); await p.waitForTimeout(600);
  const pos = await st(p, (ids) => ids.map((id) => { const t = window.app.store.get().topicos.find((x) => x.id === id); return { peso: t.peso, naoCai: !!t.naoCai }; }), idsGrupo);
  ok("Só os que seguiam sem classificação viram «Não cai»; o que ganhou nível no meio-tempo fica", pos[0].peso === 95 && !pos[0].naoCai && pos[1].naoCai && pos[2].naoCai, JSON.stringify(pos));
  const n2 = await st(p, () => window.app.store.topicosSemClassificacao().length);
  ok("Contagem cai depois de aplicar", n2 === n - 3, `${n} → ${n2}`);
  const outrosIntactos = await st(p, (ids) => window.app.store.get().topicos.filter((t) => !ids.includes(t.id)).every((t) => !t.naoCai), idsGrupo);
  ok("Os demais tópicos ficaram sem classificação (nada automático)", outrosIntactos);

  // ---------- 4. Sugestão de relevância ----------
  await st(p, (ids) => {
    const s = window.app.store; s.iaDisponivel = () => true;
    s.sugerirRelevanciaPelaWeb = async () => ({ fonte: "web", fontesWeb: [], resumo: "", alvo: "", itens: [
      { topicoId: ids[1], nome: s.get().topicos.find((t) => t.id === ids[1]).nome, atual: 0, pesoSugerido: 70, confianca: "alta" },
      { topicoId: ids[3], nome: s.get().topicos.find((t) => t.id === ids[3]).nome, atual: 0, pesoSugerido: 70, confianca: "alta" } ] });
  }, [...idsGrupo, await st(p, () => window.app.store.topicosSemClassificacao()[0].id)]);
  await ir(p, "edital");
  await p.locator('.ed-faixa [data-action="toggle-sug-ia"]').click(); await p.waitForTimeout(500);
  await p.locator('[data-action="sug-web"]').click(); await p.waitForTimeout(800);
  const m2 = p.locator(".mm-modal").last();
  const linhas = await m2.locator(".pv-item").evaluateAll((els) => els.map((e) => ({ txt: e.innerText.replace(/\s+/g, " "), dentro: !e.classList.contains("is-fora") && !!e.querySelector('.pv-check[aria-pressed="true"], .pv-check:checked, [aria-checked="true"]') })));
  const naoCaiLinha = linhas.find((l) => /Você marcou este tópico como Não cai/.test(l.txt));
  const semLinha = linhas.find((l) => /Sobe de Sem classificação/.test(l.txt));
  ok("Sugestão: tópico «Não cai» começa de fora e a linha diz que foi escolha sua", !!naoCaiLinha && !naoCaiLinha.dentro, JSON.stringify(linhas).slice(0, 300));
  ok("Sugestão: tópico sem classificação vem marcado («Sobe de Sem classificação…»)", !!semLinha && semLinha.dentro);
  await p.screenshot({ path: path.join(OUT, "v029-sugestao-1366.png") });
  await p.keyboard.press("Escape"); await p.waitForTimeout(400);

  // ---------- 5. Reta final ----------
  const r = await st(p, (isoSrc) => {
    const iso = eval(isoSrc); const s = window.app.store;
    s.setConfig({ dataProva: iso(20) });
    s.get().topicos.forEach((t) => s.setRelevancia(t.id, { peso: 70, maisCai: true }));
    const d = s.addDisciplina("Direito Tributário", true);
    const A = s.addTopico(d.id, "Tópico A com erros", true), B = s.addTopico(d.id, "Tópico B fraco", true), C = s.addTopico(d.id, "Tópico C sem sinal", true), D = s.addTopico(d.id, "Tópico D média", true), E = s.addTopico(d.id, "Tópico E não cai", true);
    s.setRelevancia(D.id, { peso: 40, maisCai: true }); s.setRelevancia(E.id, { peso: 0, maisCai: false, naoCai: true });
    for (let k = 0; k < 3; k++) { const q = s.addQuestao({ topicoId: A.id, enunciado: "A" + k, alternativas: ["c", "e"], gabarito: 0 }); s.registrarTentativa({ questaoId: q.id, escolha: 1, tempoSeg: 60 }); }
    for (let k = 0; k < 4; k++) { const q = s.addQuestao({ topicoId: B.id, enunciado: "B" + k, alternativas: ["c", "e"], gabarito: 0 }); s.registrarTentativa({ questaoId: q.id, escolha: 1, tempoSeg: 60 }); s.registrarTentativa({ questaoId: q.id, escolha: 0, tempoSeg: 60 }); }
    const pl = s.gerarPlanoSemana(); const itens = pl.itens || pl;
    const de = (t) => itens.filter((i) => i.topicoId === t.id).map((i) => `${i.categoria}: ${i.titulo}`);
    const baixos = [A, B, C, D, E].flatMap(de);
    return { A: de(A), B: de(B), C: de(C), D: de(D), E: de(E), novas: baixos.some((x) => /novas?|Resolver/i.test(x)), mat: baixos.some((x) => /^Materiais/.test(x)) };
  }, isoMais);
  ok("Reta: tópico sem classificação com erros só refaz os erros", r.A.length === 1 && /^Prática: Refazer 3 erros de/.test(r.A[0]), JSON.stringify(r.A));
  ok("Reta: aproveitamento abaixo de 60% vira treino direcionado", r.B.length === 1 && /^Prática: Treinar .* \(aproveitamento de 50%\)/.test(r.B[0]), JSON.stringify(r.B));
  ok("Reta: sem erros e sem desempenho fraco, fica fora (sem classificação, Média e «Não cai»)", !r.C.length && !r.D.length && !r.E.length);
  ok("Reta: nenhum «questões novas» nem leitura para os de menor relevância", !r.novas && !r.mat);
  // Sugestões de avulsas: a MESMA regra.
  const sv = await st(p, () => {
    const s = window.app.store; const ts = s.get().topicos;
    const byNome = (n) => ts.find((t) => t.nome === n);
    // Um destaque de relevância Baixa sem conteúdo e um tópico Alta ainda não estudado.
    const d = s.get().disciplinas.find((x) => x.nome === "Direito Tributário");
    const F = s.addTopico(d.id, "Tópico F baixa destaque", true); s.setRelevancia(F.id, { peso: 15, maisCai: true });
    const G = s.addTopico(d.id, "Tópico G alta novo", true); s.setRelevancia(G.id, { peso: 95, maisCai: true });
    const H = s.addTopico(d.id, "Tópico H aula prevista", true); s.get().topicos.find((t) => t.id === H.id).previsaoAula = true;
    const sug = s.sugerirPlano().map((x) => `${x.categoria}: ${x.titulo}`);
    const de = (n) => sug.filter((x) => x.includes(n));
    return { sug, A: de("Tópico A"), B: de("Tópico B"), C: de("Tópico C"), D: de("Tópico D"), E: de("Tópico E"), F: de("Tópico F"), G: de("Tópico G"), H: de("Tópico H"), discGeral: sug.filter((x) => /^(Prática: Reforçar|Materiais: Cobrir) Direito /.test(x)) };
  });
  ok("Avulsas na reta: sem sugestão geral por disciplina (Cobrir/Reforçar disciplina)", !sv.discGeral.length, JSON.stringify(sv.discGeral));
  ok("Avulsas na reta: erros pendentes → só «Refazer N erros»", sv.A.length === 1 && /^Prática: Refazer 3 erros de Tópico A/.test(sv.A[0]), JSON.stringify(sv.A));
  ok("Avulsas na reta: aproveitamento < 60% → «Treinar»", sv.B.length === 1 && /^Prática: Treinar Tópico B fraco: 4 questões \(aproveitamento de 50%\)/.test(sv.B[0]), JSON.stringify(sv.B));
  ok("Avulsas na reta: sem classificação, Média e «Não cai» sem sinal ficam fora", !sv.C.length && !sv.D.length && !sv.E.length);
  ok("Avulsas na reta: destaque de relevância Baixa e aula prevista de tópico sem classificação ficam fora", !sv.F.length && !sv.H.length, JSON.stringify([sv.F, sv.H]));
  ok("Avulsas na reta: tópico Alta ainda não estudado recebe estudo, uma vez só", sv.G.length === 1 && /^Materiais: Estudar Tópico G alta novo \(relevância 95%\)/.test(sv.G[0]), JSON.stringify(sv.G));
  // Itens informativos fora da lista; cada erro do caderno conta UMA vez (por id, não por tópico).
  const cad = await st(p, () => {
    const s = window.app.store; const st0 = s.get();
    const d = st0.disciplinas.find((x) => x.nome === "Direito Tributário");
    const X = s.addTopico(d.id, "Tópico X erro corrigido", true);
    const q1 = s.addQuestao({ topicoId: X.id, enunciado: "X1", alternativas: ["c", "e"], gabarito: 0 });
    const q2 = s.addQuestao({ topicoId: X.id, enunciado: "X2", alternativas: ["c", "e"], gabarito: 0 });
    s.registrarTentativa({ questaoId: q1.id, escolha: 1, tempoSeg: 60 }); // errou…
    s.registrarTentativa({ questaoId: q1.id, escolha: 0, tempoSeg: 60 }); // …e acertou depois
    s.registrarTentativa({ questaoId: q2.id, escolha: 1, tempoSeg: 60 }); // errou e segue pendente
    s.addErroManual({ topicoId: X.id, descricao: "Erro anotado à mão em X", correto: "c" });
    const tent = s.get().tentativas;
    const q1Errada = tent.find((t) => t.questaoId === q1.id && !t.acertou).id;
    const q2Errada = tent.find((t) => t.questaoId === q2.id && !t.acertou).id;
    const manual = s.get().errosManuais.find((e) => e.descricao === "Erro anotado à mão em X").id;
    const sug = s.sugerirPlano();
    const todos = s.cadernoErros().map((e) => e.id);
    const ids = sug.flatMap((x) => x.cobreErros || []);
    const tarefaX = sug.find((x) => x.topicoId === X.id);
    const geral = sug.find((x) => /do caderno$/.test(x.titulo));
    const nGeral = geral ? +(/(\d+)/.exec(geral.titulo) || [0, 0])[1] : 0;
    return {
      info: sug.filter((x) => /^Reta final|Tudo em dia/.test(x.titulo)).length,
      tarefaX: tarefaX ? tarefaX.titulo : "", cobreX: tarefaX ? tarefaX.cobreErros : [],
      q1NoCaderno: todos.includes(q1Errada), q1Coberta: ids.includes(q1Errada), q2Coberta: ids.includes(q2Errada), manualCoberto: ids.includes(manual),
      semRepetir: new Set(ids).size === ids.length, todosNoCaderno: ids.every((id) => todos.includes(id)),
      total: todos.length, cobertos: ids.length, nGeral, geral: geral ? geral.titulo : "",
    };
  });
  ok("Avulsas: «Reta final…» e «Tudo em dia» não são itens selecionáveis", cad.info === 0);
  ok("Avulsas: «Refazer 2 erros de X» cobre a questão pendente e o erro manual, por id", /^Refazer 2 erros de Tópico X/.test(cad.tarefaX) && cad.q2Coberta && cad.manualCoberto && cad.cobreX.length === 2, JSON.stringify(cad));
  ok("Avulsas: a tentativa errada de questão acertada depois segue no caderno e fica na tarefa geral", cad.q1NoCaderno && !cad.q1Coberta);
  ok("Avulsas: cada erro do caderno aparece uma única vez (por tópico + geral = total)", cad.semRepetir && cad.todosNoCaderno && cad.cobertos + cad.nGeral === cad.total && /outros erros do caderno$/.test(cad.geral), `${cad.cobertos} + ${cad.nGeral} = ${cad.total}`);
  // Painel: linhas de leitura, sem campo permanente; edição sob demanda; adicionar.
  await ir(p, "planejamento");
  await p.evaluate(() => document.querySelector('[data-action="toggle-replan"]').click()); await p.waitForTimeout(700);
  const pan = p.locator(".replan-panel");
  const nSug = await st(p, () => window.app.store.sugerirPlano().length);
  ok("Painel de avulsas: uma linha de leitura por sugestão, sem campo de texto permanente", (await pan.locator(".pv-item").count()) === nSug && (await pan.locator('input[type="text"], textarea').count()) === 0, `${nSug}`);
  ok("Modo de revisão com sugestões: «Uma por vez»", (await pan.locator('.pv-modos [data-action="pv-modo"][data-m="uma"]').innerText()).trim() === "Uma por vez");
  ok("Painel de avulsas: a reta final é texto do painel, fora da lista", (await pan.locator(".replan-reta").count()) === 1 && (await pan.locator(".pv-item", { hasText: "Reta final" }).count()) === 0);
  await pan.locator('[data-action="pv-editar"]').first().click(); await p.waitForTimeout(300);
  ok("Editar é sob demanda: abre o campo só daquele item", (await pan.locator(".pv-editor textarea").count()) === 1);
  await pan.locator('.pv-editor textarea').fill("Refazer os erros de Tópico A, com calma");
  await pan.locator('[data-action="pv-concluir"]').click().catch(() => {}); await p.waitForTimeout(300);
  await pan.locator('[data-action="pv-incluir"]').nth(1).click(); await p.waitForTimeout(300);
  const antesN = await st(p, () => window.app.store.get().missoes.filter((m) => m.origem === "replan").length);
  const rot = (await pan.locator(".pv-pe .btn-primary").innerText()).trim();
  await pan.locator(".pv-pe .btn-primary").click(); await p.waitForTimeout(600);
  const add = await st(p, () => window.app.store.get().missoes.filter((m) => m.origem === "replan").map((m) => m.titulo));
  ok("Adicionar grava só as marcadas, com o texto editado", add.length - antesN === nSug - 1 && add.includes("Refazer os erros de Tópico A, com calma") && rot === `Adicionar ${nSug - 1} ${nSug - 1 === 1 ? "tarefa" : "tarefas"}`, `${rot} · ${add.length - antesN}`);
  // Proposta da semana (tarefas): «Uma por vez».
  await p.evaluate(() => document.querySelector('[data-action="pedir-plano"]').click()); await p.waitForTimeout(800);
  ok("Modo de revisão com tarefas (proposta da semana): «Uma por vez»", (await p.locator('.pv-card-pagina .pv-modos [data-action="pv-modo"][data-m="uma"]').first().innerText()).trim() === "Uma por vez");
  await p.evaluate(() => document.querySelector('[data-action="descartar-plano"]')?.click()); await p.waitForTimeout(400);
  // Fronteira: 50% é «Alta» na pílula, como na regra (pesoEfetivo >= 50).
  const fr = await st(p, () => { const s = window.app.store; const t = s.get().topicos.find((x) => x.nome === "Tópico D média"); s.setRelevancia(t.id, { peso: 50, maisCai: true }); const pl = s.gerarPlanoSemana(); return { id: t.id, entra: (pl.itens || pl).some((i) => i.topicoId === t.id) }; });
  await ir(p, "edital");
  await abrirTudo(p);
  const nome50 = (await pilula(p, fr.id).locator("summary").innerText().catch(() => "?")).trim();
  ok("Fronteira: relevância 50% aparece como «Alta» e conta como relevante na reta", nome50 === "Alta" && fr.entra, `${nome50} · entra=${fr.entra}`);
  await st(p, (id) => window.app.store.setRelevancia(id, { peso: 40, maisCai: true }), fr.id);
  await ir(p, "planejamento");
  const av = (await p.locator(".reta-aviso").innerText()).replace(/\s+/g, " ");
  ok("Aviso descreve a regra exata", /sem classificação não recebem leitura nem questões novas/.test(av) && /abaixo de 60%/.test(av), av.slice(0, 260));
  const nSem = await st(p, () => window.app.store.topicosSemClassificacao().length);
  const cls = p.locator('.reta-aviso [data-action="reta-classificar"]');
  ok("Aviso mostra quantos estão sem classificação", (await cls.innerText()).includes(`Classificar ${nSem} tópicos no Edital`));
  await p.locator(".reta-aviso").screenshot({ path: path.join(OUT, "v029-reta-1366.png") });
  ok("Acessibilidade: o atalho novo fica fora do status", (await p.locator("[role=status] button").count()) === 0);
  await cls.click(); await p.waitForTimeout(700);
  ok("«Classificar no Edital» abre o Edital", (await p.locator('.ed-faixa [data-action="semclass-revisar"]').count()) === 1);
  ok("Sem erro de página", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ---------- Celular 360 ----------
{
  const { ctx, p, erros } = await sessao({ w: 360, h: 780 });
  await ir(p, "edital");
  const fit = await p.evaluate(() => { const e = document.querySelector(".ed-faixa"); const r = e.getBoundingClientRect(); return { dentro: r.left >= 0 && r.right <= innerWidth + 0.5, rolagem: document.documentElement.scrollWidth > innerWidth + 1, alt: [...e.querySelectorAll("button")].map((b) => Math.round(b.getBoundingClientRect().height)) }; });
  ok("Celular: linha do Edital dentro da tela, links com alvo de toque ≥ 40 px", fit.dentro && !fit.rolagem && fit.alt.every((h) => h >= 40), JSON.stringify(fit));
  await p.locator(".ed-faixa").screenshot({ path: path.join(OUT, "v029-edital-360.png") });
  await p.locator('.ed-faixa [data-action="semclass-revisar"]').click(); await p.waitForTimeout(600);
  const m = p.locator(".mm-modal").last();
  await m.locator('[data-action="pv-grupo-abrir"]').first().click(); await p.waitForTimeout(300);
  const fm = await p.evaluate(() => { const g = document.querySelector(".pv-grupo-rec .pv-grupo-cab"); const r = g.getBoundingClientRect(); const bs = [...g.querySelectorAll("button")].map((b) => Math.round(b.getBoundingClientRect().height)); return { dentro: r.right <= innerWidth + 0.5, bs }; });
  ok("Celular: cabeçalho do grupo cabe, com alvos de toque ≥ 40 px", fm.dentro && fm.bs.every((h) => h >= 40), JSON.stringify(fm));
  ok("Começar sem nada marcado não mostra aviso de erro", (await m.locator(".pv-aviso-vazio").count()) === 0);
  ok("Rodapé sem «Voltar» redundante; «Fechar» no lugar de «Descartar»", (await m.locator(".pv-pe").innerText()).includes("Fechar") && !(await m.locator(".pv-pe").innerText()).includes("Voltar"));
  await p.screenshot({ path: path.join(OUT, "v029-lote-360.png") });
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  // Sugestões de avulsas na reta, no celular: texto inteiro legível, sem corte nem rolagem interna.
  await st(p, () => { const x = new Date(); x.setDate(x.getDate() + 20); window.app.store.setConfig({ dataProva: new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }); window.app.store.get().topicos.forEach((t, i) => window.app.store.setRelevancia(t.id, { peso: i % 2 ? 95 : 0, maisCai: !!(i % 2) })); });
  await ir(p, "planejamento");
  await p.evaluate(() => document.querySelector('[data-action="toggle-replan"]').click()); await p.waitForTimeout(700);
  const leg = await p.evaluate(() => [...document.querySelectorAll(".replan-panel .replan-txt-ler")].map((e) => { const cs = getComputedStyle(e); return { corta: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1, clamp: cs.webkitLineClamp, ellipsis: cs.textOverflow === "ellipsis" && cs.whiteSpace === "nowrap" }; }));
  ok("Celular: sugestões de avulsas com o texto inteiro (sem corte, recorte de linhas ou rolagem interna)", leg.length > 0 && leg.every((x) => !x.corta && (x.clamp === "none" || !x.clamp) && !x.ellipsis), JSON.stringify(leg.slice(0, 3)));
  const lado = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  ok("Celular: painel de avulsas sem rolagem lateral", !lado);
  await p.locator(".replan-panel").screenshot({ path: path.join(OUT, "v029-avulsas-360.png") });
  ok("Sem erro de página (celular)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ---------- Base sintética com 268 tópicos sem classificação (como a do usuário), celular ----------
for (const [w, h] of [[390, 844], [360, 740]]) {
  const { ctx, p, erros } = await sessao({ w, h });
  await st(p, () => {
    const s = window.app.store;
    const dist = [["Direito Civil", 50], ["Noções Gerais de Direito e Formação Humanística", 45], ["Direito Penal", 39], ["Direito Constitucional", 20], ["Direito Administrativo", 20], ["Direito Processual Civil", 19], ["Direito Empresarial", 17], ["Direito da Criança e do Adolescente", 16], ["Direitos Humanos", 11], ["Direito Eleitoral", 11], ["Direito Processual Penal", 7], ["Direito Ambiental", 7], ["Direito Tributário", 5], ["Direito do Consumidor", 1]];
    // A base do popular() vira toda classificada; os 268 sintéticos ficam sem classificação.
    s.get().topicos.forEach((t) => s.setRelevancia(t.id, { peso: 70, maisCai: true }));
    for (const [dn, n] of dist) { const d = s.addDisciplina(dn + " (sint.)", true); for (let i = 1; i <= n; i++) s.addTopico(d.id, `${dn}: tema sintético ${i} com um nome comprido como os do edital oficial`, true); }
    s.setConfig({});
  });
  await ir(p, "edital");
  const nS = await st(p, () => window.app.store.topicosSemClassificacao().length);
  ok(`268 (${w}): contagem`, nS === 268 && (await p.locator(".ed-faixa").innerText()).replace(/\s+/g, " ").includes("268 tópicos sem classificação"), String(nS));
  await p.locator('.ed-faixa [data-action="semclass-revisar"]').click(); await p.waitForTimeout(800);
  const m = p.locator(".mm-modal").last();
  ok(`268 (${w}): 14 disciplinas recolhidas, nenhum tópico renderizado`, (await m.locator(".pv-grupo-rec").count()) === 14 && (await m.locator(".pv-item").count()) === 0);
  ok(`268 (${w}): sem «Marcar todos» geral, e sem «Desmarcar» enquanto nada está marcado`, (await m.locator('[data-action="pv-todas"]').count()) === 0 && (await m.locator('[data-action="pv-nenhuma"]').count()) === 0);
  await p.screenshot({ path: path.join(OUT, `v029-268-recolhido-${w}.png`) });
  // Abre o maior grupo e rola até o fim: o rodapé continua visível e nada vaza para o lado.
  await m.locator('[data-action="pv-grupo-abrir"]').first().click(); await p.waitForTimeout(400);
  await m.locator('[data-action="pv-grupo"]').first().click(); await p.waitForTimeout(400);
  const medida = await p.evaluate(() => {
    const modal = [...document.querySelectorAll(".mm-modal")].pop();
    const rolavel = [...modal.querySelectorAll("*")].find((e) => e.scrollHeight > e.clientHeight + 20 && /(auto|scroll)/.test(getComputedStyle(e).overflowY));
    if (rolavel) rolavel.scrollTop = rolavel.scrollHeight;
    const pe = modal.querySelector(".pv-pe").getBoundingClientRect();
    const ult = [...modal.querySelectorAll(".pv-item")].pop().getBoundingClientRect();
    return { itens: modal.querySelectorAll(".pv-item").length, rolavel: !!rolavel, peVisivel: pe.top >= 0 && pe.bottom <= innerHeight + 0.5, ultimoAcimaDoRodape: ult.bottom <= pe.top + 1, lado: document.documentElement.scrollWidth > innerWidth + 1 || modal.scrollWidth > modal.clientWidth + 1 };
  });
  ok(`268 (${w}): grupo de 50 aberto rola dentro da janela, rodapé fixo e visível, sem vazar para o lado`, medida.itens === 50 && medida.rolavel && medida.peVisivel && medida.ultimoAcimaDoRodape && !medida.lado, JSON.stringify(medida));
  ok(`268 (${w}): com algo marcado, aparece «Desmarcar todos»`, (await m.locator('[data-action="pv-nenhuma"]').innerText()).includes("Desmarcar todos"));
  const peTxt = (await m.locator(".pv-pe .btn-primary").innerText()).trim();
  ok(`268 (${w}): rodapé diz quantos serão marcados (50)`, /Marcar 50 tópicos como Não cai/.test(peTxt), peTxt);
  await p.screenshot({ path: path.join(OUT, `v029-268-aberto-fim-${w}.png`) });
  ok(`268 (${w}): sem erro de página`, erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

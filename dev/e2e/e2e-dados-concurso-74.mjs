// Frente 74, decisões de 23/12/2026 (D-74o): a janela «Dados do concurso» reúne data da prova, número de
// questões, duração e regra de aprovação; o «Formato da prova» do Simulado usa número e duração (a prova
// importada é a reserva); os atalhos de Configurações e do Acompanhamento abrem a janela; «Quanto o Mentor
// faz sozinho» abre a seção certa. Clique real; sem nuvem.
// Uso: node dev/e2e/e2e-dados-concurso-74.mjs [pastaCapturas]
import { CFGS, sessao, placar, ir, foto, ev, esperar } from "./f74-base.mjs";
const { ok, fim } = placar();
const abrirPeloTopo = async (p) => {
  // O menu do concurso no topo (o mesmo cadastro da F73), com clique real. No celular ele fica na gaveta:
  // ali o caminho é Configurações › Dados › Dados do concurso.
  const sum = p.locator("summary.tb-cargo").filter({ visible: true }).first();
  const dentro = await sum.evaluate((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }).catch(() => false);
  if (dentro) {
    await sum.click(); await esperar(p, 300);
    await p.locator("[data-perfil-dados]").filter({ visible: true }).first().click(); await esperar(p, 700);
    return;
  }
  await ir(p, "config");
  await p.locator('[data-aba-btn="conta"]').click(); await esperar(p, 300);
  await p.locator('[data-action="abrir-dados-concurso"]').click(); await esperar(p, 700);
};

for (const cfg of CFGS) {
  const { ctx, p, erros, movel } = await sessao("f74dc-", cfg);
  const T = (s) => `[${cfg.n}] ${s}`;
  await ev(p, () => { window.app.store.setConfig({ dataProva: null }); const c = window.app.store.get().concurso; delete c.numQuestoes; delete c.duracaoMin; window.app.store.setRegraAprovacao({ minGrupo: "", minGeral: "" }); });
  await esperar(p, 300);

  // ---------- Simulado sem os campos: a reserva é a prova importada ----------
  await ir(p, "simulados");
  let card = await ev(p, () => [...document.querySelectorAll(".sim-escolha")].find((c) => /Formato da prova/.test(c.textContent))?.innerText.replace(/\s+/g, " ") || "");
  ok(T("Formato da prova sem os campos: usa a prova importada e oferece informar o tamanho"), /prova/.test(card) && /Informar o tamanho da sua prova/.test(card), card.slice(0, 200));

  // ---------- Janela ----------
  await abrirPeloTopo(p);
  const j = await ev(p, () => {
    const c = document.querySelector(".mm-corpo .cd-janela");
    if (!c) return null;
    return {
      data: !!c.querySelector("#cd-prova.campo-escolha"), nq: !!c.querySelector("#cd-num-questoes"), dur: !!c.querySelector("#cd-dur-h") && !!c.querySelector("#cd-dur-m"),
      regra: !!c.querySelector("details.cd-regra #cd-min-grupo"), nativos: c.querySelectorAll('select, input[type="date"], input[type="time"], input[type="number"]').length,
      fortes: [...c.querySelectorAll(".btn-primary")].filter((b) => b.offsetParent).length, aspas: /[«»]/.test(c.innerText), travessao: /—/.test(c.innerText),
      largura: c.scrollWidth <= c.clientWidth + 1,
    };
  });
  ok(T("a janela tem data da prova, número de questões, duração e regra de aprovação"), j && j.data && j.nq && j.dur && j.regra, JSON.stringify(j));
  ok(T("sem controle nativo, um verde forte, sem «» nem travessão, sem vazar na largura"), j && j.nativos === 0 && j.fortes === 1 && !j.aspas && !j.travessao && j.largura, JSON.stringify(j));
  await foto(p, cfg, "janela");
  await p.locator("#cd-prova").click(); await p.locator(".dp-dia:not([disabled])").nth(20).click(); await esperar(p, 300);
  await p.locator("#cd-num-questoes").fill("40");
  await p.locator("#cd-dur-h").fill("2"); await p.locator("#cd-dur-m").fill("30");
  await p.locator("details.cd-regra > summary").click(); await esperar(p, 200);
  await p.locator("#cd-min-geral").fill("60"); await p.locator("#cd-min-grupo").fill("30");
  await foto(p, cfg, "janela-preenchida");
  await p.locator('.mm-corpo [data-action="cd-salvar"]').click(); await esperar(p, 800);
  const g = await ev(p, () => { const s = window.app.store.get(); return { dp: s.config.dataProva, nq: s.concurso.numQuestoes, dur: s.concurso.duracaoMin, mg: s.concurso.regra?.minGeral, mgr: s.concurso.regra?.minGrupo }; });
  ok(T("Salvar grava data, número de questões, duração e regra"), !!g.dp && g.nq === 40 && g.dur === 150 && g.mg === 60 && g.mgr === 30, JSON.stringify(g));
  await p.reload(); await esperar(p, 2500);
  const g2 = await ev(p, () => { const s = window.app.store.get(); return { dp: s.config.dataProva, nq: s.concurso.numQuestoes, dur: s.concurso.duracaoMin }; });
  ok(T("continua depois de recarregar"), g2.dp === g.dp && g2.nq === 40 && g2.dur === 150, JSON.stringify(g2));

  // número inválido não grava
  await abrirPeloTopo(p);
  await p.locator("#cd-num-questoes").fill("4x"); await p.locator('.mm-corpo [data-action="cd-salvar"]').click(); await esperar(p, 500);
  ok(T("número de questões inválido: avisa e não fecha"), await ev(p, () => !!document.querySelector(".mm-corpo #cd-num-questoes.is-error")) && (await ev(p, () => window.app.store.get().concurso.numQuestoes)) === 40);
  await p.keyboard.press("Escape"); await esperar(p, 400);

  // ---------- Simulado com os campos ----------
  await ir(p, "simulados");
  card = await ev(p, () => [...document.querySelectorAll(".sim-escolha")].find((c) => /Formato da prova/.test(c.textContent))?.innerText.replace(/\s+/g, " ") || "");
  const disp = await ev(p, () => window.app.store.get().questoes.filter((q) => q.formato !== "ce" && !q.anulada).length);
  ok(T("Formato da prova usa o número de questões e a duração do concurso"), (/\b40 questões, como a sua prova/.test(card) && /2h30/.test(card)) || (/a sua prova tem 40/.test(card)), card.slice(0, 220) + ` (disp ${disp})`);
  await foto(p, cfg, "simulado-formato");
  await p.locator('[data-action="sim-formato"]').click(); await esperar(p, 900);
  ok(T("Começar inicia a prova"), await ev(p, () => !!document.querySelector('[data-action="finalizar"]')));
  await foto(p, cfg, "simulado-iniciado");
  await ir(p, "hoje");

  // ---------- Atalhos ----------
  await ir(p, "config");
  await p.locator('[data-aba-btn="estudo"]').click(); await esperar(p, 300);
  ok(T("Configurações › Estudo mostra a data e não tem mais o campo próprio"), (await p.locator("#cfg-prova-pre").count()) === 0 && /Alterar/.test(await p.locator("#cfg-prova").innerText()));
  await p.locator("#cfg-prova").click(); await esperar(p, 700);
  ok(T("«Data da prova» em Configurações abre a janela no campo da data"), await ev(p, () => !!document.querySelector(".mm-corpo #cd-prova") && document.activeElement?.id === "cd-prova"));
  await p.keyboard.press("Escape"); await esperar(p, 400);
  await p.locator('[data-aba-btn="conta"]').click(); await esperar(p, 300);
  ok(T("Configurações › Dados: a regra virou uma linha com o resumo"), (await p.locator("#cfg-regra-det").count()) === 0 && /60% de média, 30% em cada grupo/.test(await p.locator('.cfg-aba[data-aba="conta"]').innerText()));
  await foto(p, cfg, "config-dados");
  await p.locator('[data-aba-btn="ia"]').click(); await esperar(p, 300);
  await p.locator('[data-action="ir-autonomia"]').click(); await esperar(p, 1000);
  const aut = await ev(p, () => { const d = document.querySelector('details.mentor-sec[data-sec="autonomia"]'); if (!d) return null; const r = d.getBoundingClientRect(); return { open: d.open, top: Math.round(r.top), base: Math.round(r.bottom), h: innerHeight }; });
  ok(T("«Quanto o Mentor faz sozinho» abre a seção aberta e à vista"), aut && aut.open && aut.top >= -2 && (aut.top < aut.h / 2 || aut.base <= aut.h + 1), JSON.stringify(aut));
  await foto(p, cfg, "mentor-autonomia");
  await ev(p, () => window.app.store.setConfig({ dataProva: null })); await esperar(p, 300);
  await ir(p, "diagnostico");
  const lk = p.locator('.sc-prova [data-action="ir-config-prova"]');
  if (await lk.count()) {
    await lk.click(); await esperar(p, 800);
    ok(T("Acompanhamento: «Definir a data» abre a janela no campo da data"), await ev(p, () => !!document.querySelector(".mm-corpo #cd-prova")));
    await p.keyboard.press("Escape"); await esperar(p, 300);
  } else ok(T("Acompanhamento: «Definir a data» aparece sem data de prova"), false);
  // ---------- D3: o formato da prova objetiva ----------
  await abrirPeloTopo(p);
  await p.locator('.mm-corpo [data-cd-fmt="ce"]').click(); await esperar(p, 200);
  const aj = await ev(p, () => document.querySelector(".mm-corpo .cd-fmt-ajuda")?.textContent || "");
  await p.locator('.mm-corpo [data-action="cd-salvar"]').click(); await esperar(p, 800);
  ok(T("D3: «Formato da prova objetiva» grava Certo / errado e explica a outra aba"), (await ev(p, () => window.app.store.get().concurso.formatoProva)) === "ce" && /Certo \/ errado/.test(aj) && /outra aba/.test(aj), aj);
  await ir(p, "simulados");
  const cardMc = await ev(p, () => [...document.querySelectorAll(".sim-escolha")].find((c) => /Formato da prova/.test(c.textContent))?.innerText.replace(/\s+/g, " ") || "");
  ok(T("D3: na aba Múltipla escolha, o número da prova C/E não vale (usa a reserva)"), !/como a sua prova|a sua prova tem 40/.test(cardMc), cardMc.slice(0, 200));

  // ---------- D1: com pesos, o mínimo geral é sobre a nota ponderada ----------
  const d1 = await ev(p, async () => {
    const st = window.app.store; const ds = st.get().disciplinas;
    ds.forEach((d, i) => { d.grupo = i === 0 ? "Grupo A" : i === 1 ? "Grupo B" : null; });
    st.setRegraAprovacao({ minGeral: 60, minGrupo: "", pesoPorGrupo: { "Grupo A": 3, "Grupo B": 1 } });
    const m = await import("/src/screens/simulados.js");
    const sim = (a1, a2) => ({ formato: "mc", origem: "app", total: 20, acertos: a1 + a2, erros: 20 - a1 - a2, aproveitamento: Math.round(((a1 + a2) / 20) * 100),
      porDisciplina: [{ disciplinaId: ds[0].id, nome: ds[0].nome, acertos: a1, erros: 10 - a1, total: 10 }, { disciplinaId: ds[1].id, nome: ds[1].nome, acertos: a2, erros: 10 - a2, total: 10 }] });
    const baixo = m.vereditoRegra(st, sim(4, 9)); // aproveitamento 65%, ponderada (40×3 + 90)/4 = 53%
    const alto = m.vereditoRegra(st, sim(7, 5));  // aproveitamento 60%, ponderada (70×3 + 50)/4 = 65%
    const ext = m.vereditoRegra(st, { formato: "mc", origem: "externo", total: 20, acertos: 15, aproveitamento: 75 });
    // Rodada 4 (Antigravity): só o Grupo A caiu (70%); o B, com peso, ficou fora: não dá para dizer «aprovado».
    const soA = m.vereditoRegra(st, { formato: "mc", origem: "app", total: 10, acertos: 7, erros: 3, aproveitamento: 70, porDisciplina: [{ disciplinaId: ds[0].id, nome: ds[0].nome, acertos: 7, erros: 3, total: 10 }] });
    const dg = st.desempenhoPorGrupo();
    return { baixo, alto, ext, soA, pond: dg.notaGeralPonderada };
  });
  ok(T("D1: aproveitamento 65% mas ponderada 53% → reprovado pela nota ponderada"), d1.baixo && d1.baixo.ok === false && /nota ponderada 53%/.test(d1.baixo.det), JSON.stringify(d1.baixo));
  ok(T("D1: aproveitamento 60% e ponderada 65% → aprovado"), d1.alto && d1.alto.ok === true, JSON.stringify(d1.alto));
  ok(T("D1: externo sem nota por grupo não é ponderável → Regra em parte"), d1.ext && d1.ext.ok === null && /ponderar/.test(d1.ext.det), JSON.stringify(d1.ext));
  ok(T("D1: simulado só com um grupo, com pesos: Regra em parte, com o grupo de fora"), d1.soA && d1.soA.ok === null && /Grupo B/.test(d1.soA.det), JSON.stringify(d1.soA));
  ok(T("D1: o Acompanhamento também passa a medir pela ponderada"), d1.pond === true, JSON.stringify(d1));
  ok(T("sem erro de página"), erros.length === 0, erros.join(" | "));
  await ctx.close();
}
fim();

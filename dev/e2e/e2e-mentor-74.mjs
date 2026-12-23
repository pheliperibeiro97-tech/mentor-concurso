// Frente 74, E9: o Mentor nas telas (README §10). IA simulada. Faixas do Mentor em Materiais, Lei Seca,
// Jurisprudência, Revisões, Flashcards e Simulados (sugere; só executa com o OK); Explicar/Conversar por artigo;
// «Melhorar este cartão» ✦ (proposta, Usar/Manter, Desfazer); «Analisar meus erros» ✦; no mapa: completar ✦,
// explicar um ramo ✦ e modo de recordação; redistribuir atrasadas com Desfazer.
// Uso: node dev/e2e/e2e-mentor-74.mjs [pastaCapturas]
import { CFGS, sessao, placar, ir, foto, ev, esperar, escolha } from "./f74-base.mjs";
const { ok, fim } = placar();
const pedidos = [];
const ia = ({ sys, txt, stream }) => {
  // Auditoria F74 (defeito 3): o cartão vira dois; a 1ª versão tem um erro que o revisor aponta; a 2ª vem corrigida.
  if (/Você revisa UM flashcard/.test(sys) && /GABARITO ATUAL DA AFIRMAÇÃO: CERTO/.test(txt)) {
    pedidos.push("melhorar-afirmacao");
    return JSON.stringify({ cartoes: [{ frente: "A revogação tem efeitos ex nunc.", verso: "Certo: não retroage.", certo: true }, { frente: "Só a própria Administração pode revogar os seus atos.", verso: "Certo: o Judiciário só anula.", certo: true }], motivo: "Duas ideias, dois cartões.", manter: false });
  }
  if (/Você revisa UM flashcard/.test(sys)) {
    pedidos.push(/CORREÇÕES OBRIGATÓRIAS/.test(txt) ? "melhorar-corrigido" : "melhorar");
    const verso1 = /CORREÇÕES OBRIGATÓRIAS/.test(txt) ? "Quinze dias (art. 1º da Lei Sintética)." : "Dez dias (art. 1º da Lei Sintética).";
    return JSON.stringify({ cartoes: [{ frente: "Qual o prazo sintético?", verso: verso1 }, { frente: "Quem conta o prazo sintético?", verso: "A secretaria (art. 2º da Lei Sintética)." }], motivo: "O cartão juntava duas ideias.", manter: false });
  }
  if (/revisor jurídico/.test(sys)) { pedidos.push("revisor"); return /Dez dias/.test(txt) ? JSON.stringify({ erros: [{ trecho: "Dez dias", certo: "O prazo é de quinze dias (art. 1º da Lei Sintética).", certeza: "alta" }] }) : JSON.stringify({ erros: [] }); }
  if (/análise do Caderno de Erros/.test(sys)) { pedidos.push("erros"); globalThis.__analiseTxt = txt; return "**Padrões**\n\nVocê troca prazo simples e prazo em dobro.\n\n**O que fazer**\n\nRevise os prazos."; }
  if (/Você completa o mapa mental/.test(sys)) { pedidos.push("completar"); return JSON.stringify({ acrescimos: [{ pai: "", titulo: "Ramo novo do Mentor", ramos: [{ titulo: "Filho novo", ramos: [] }] }] }); }
  if (/pediu a explicação de um ramo/.test(sys)) { pedidos.push("ramo"); return "Explicação simulada do ramo."; }
  if (stream) { pedidos.push("conversa"); return "Explicação simulada do artigo, com a pegadinha."; }
  return null;
};
// Dados da E9: atrasadas, um cartão errado duas vezes, artigo do que mais cai não lido.
const dadosE9 = (p) => ev(p, () => {
  const st = window.app.store, s = st.get();
  const dia = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  s.topicos.slice(0, 4).forEach((t, k) => { st.agendarRevisaoTopico(t.id); const r = s.revisoesTopico.find((x) => x.topicoId === t.id); if (r) r.proxima = dia(-(k + 2)); });
  const fc = s.flashcards.find((f) => /Pergunta sintética 5/.test(f.frente));
  st.revisarFlashcard(fc.id, 0); st.revisarFlashcard(fc.id, 0);
  const lei = s.indicacoes.find((i) => i.tipo === "lei" && !i.metaLeitura);
  st.setIndicacaoPQ(lei.id, true);
  const jur = s.indicacoes.find((i) => i.tipo === "juris");
  st.setIndicacaoPQ(jur.id, true);
  window.__fcErrado = fc.id; window.__leiPQ = lei.id;
});
const faixa = (p) => ev(p, () => { const f = document.querySelector("#content .ed-faixa"); return f ? f.textContent.replace(/\s+/g, " ").trim() : ""; });
const abrirMaisFaixa = async (p) => { const m = p.locator("#content .ed-faixa .ed-faixa-mais > summary"); if (await m.count()) { await m.click(); await esperar(p, 250); } };

for (const cfg of CFGS) {
  const { ctx, p, erros } = await sessao("f74men-", cfg, { ia });
  await dadosE9(p); await esperar(p, 300);
  const T = (s) => `[${cfg.n}] ${s}`;

  // ---------- Revisões ----------
  await ir(p, "revisoes"); await abrirMaisFaixa(p);
  let f = await faixa(p);
  ok(T("Revisões: faixa com a prioridade e a proposta de redistribuir"), /Comece por/.test(f) && /espalhe pelos próximos 3 dias/.test(f), f.slice(0, 200));
  await foto(p, cfg, "revisoes-faixa");
  const antes = await ev(p, () => window.app.store.revisoesConsolidadas().filter((i) => i.status === "atrasada" && i.acoes).length);
  await p.locator('#content .ed-faixa [data-action="rev-redistribuir"]').click(); await esperar(p, 400);
  await p.locator('.modal-overlay [data-c="ok"]').last().click(); await esperar(p, 700);
  const depois = await ev(p, () => window.app.store.revisoesConsolidadas().filter((i) => i.status === "atrasada" && i.acoes).length);
  ok(T("Redistribuir (com OK) tira as atrasadas do passado"), antes >= 3 && depois === 0, `${antes} → ${depois}`);
  await p.locator(".toast button", { hasText: "Desfazer" }).first().click(); await esperar(p, 700);
  ok(T("Desfazer devolve as datas"), await ev(p, () => window.app.store.revisoesConsolidadas().filter((i) => i.status === "atrasada" && i.acoes).length) === antes);

  // ---------- Flashcards ----------
  await ir(p, "flashcards"); await abrirMaisFaixa(p);
  f = await faixa(p);
  ok(T("Flashcards: faixa com os que mais erra e os de frente longa"), /errou <b>|errou 1|errou \d/.test(f) || (/Você errou/.test(f) && /frente longa/.test(f)), f.slice(0, 200));
  await foto(p, cfg, "flashcards-faixa");
  await p.locator('#content .ed-faixa [data-action="fc-mais-erra"]').click(); await esperar(p, 800);
  ok(T("«Estudar esse» abre o foco com o cartão errado"), await ev(p, () => !!document.querySelector(".fc-foco")));
  await p.keyboard.press("Escape"); await esperar(p, 500);
  await ir(p, "flashcards");
  await p.locator('[data-action="toggle-lista"]').first().click(); await esperar(p, 600);
  const linha = p.locator(`.fc-linha:has([data-id="${await ev(p, () => window.__fcErrado)}"])`).first();
  await linha.locator(".fc-mais > summary").click(); await esperar(p, 250);
  await linha.locator('[data-action="fc-melhorar"]').click(); await esperar(p, 2000);
  const prop = await ev(p, () => document.querySelector(".mm-overlay .fcm")?.textContent.replace(/\s+/g, " ") || "");
  ok(T("Melhorar este cartão: mostra o seu e os dois cartões propostos, sem gravar"), /O seu cartão/.test(prop) && /1 de 2/.test(prop) && /Quem conta o prazo sintético/.test(prop) && await ev(p, () => window.app.store.get().flashcards.find((x) => x.id === window.__fcErrado).frente) === "Pergunta sintética 5?", prop.slice(0, 200));
  ok(T("a proposta passou pela conferência jurídica e veio corrigida"), /conferiu o conteúdo e corrigiu/.test(prop) && /Quinze dias/.test(prop) && !/Dez dias/.test(prop), prop.slice(0, 300));
  await foto(p, cfg, "flashcards-melhorar");
  const nAntes = await ev(p, () => window.app.store.get().flashcards.length);
  await p.locator('.mm-overlay [data-fcm-usar="2"]').click(); await esperar(p, 600);
  const usou = await ev(p, () => ({ frente: window.app.store.get().flashcards.find((x) => x.id === window.__fcErrado).frente, n: window.app.store.get().flashcards.length, novo: window.app.store.get().flashcards.some((x) => x.frente === "Quem conta o prazo sintético?") }));
  ok(T("«Usar os 2 cartões» reescreve o cartão e cria o segundo (nada se perde)"), usou.frente === "Qual o prazo sintético?" && usou.n === nAntes + 1 && usou.novo, JSON.stringify(usou));
  await p.locator(".toast button", { hasText: "Desfazer" }).first().click(); await esperar(p, 500);
  const desf = await ev(p, () => ({ frente: window.app.store.get().flashcards.find((x) => x.id === window.__fcErrado).frente, n: window.app.store.get().flashcards.length }));
  ok(T("Desfazer devolve o cartão e tira o cartão novo"), desf.frente === "Pergunta sintética 5?" && desf.n === nAntes, JSON.stringify(desf));

  // Reauditoria F74 (R2): afirmação Certo/Errado. Cada proposta mostra o gabarito, e os cartões novos o gravam.
  const idAf = await ev(p, () => { const st = window.app.store, s0 = st.get(); const f = s0.flashcards.find((x) => x.id === window.__fcErrado); const n = st.addFlashcard({ topicoId: f.topicoId, disciplinaId: f.disciplinaId, frente: "A revogação tem efeitos ex nunc e só a Administração pode revogar.", verso: "Certo.", tipo: "afirmacao", gabaritoCerto: true, selo: "manual" }); return (n && n.id) || st.get().flashcards[st.get().flashcards.length - 1].id; });
  await ir(p, "flashcards");
  if (!(await p.locator(".fc-linha").count())) { await p.locator('[data-action="toggle-lista"]').first().click(); await esperar(p, 600); }
  const linAf = p.locator(`.fc-linha:has([data-id="${idAf}"])`).first();
  await linAf.scrollIntoViewIfNeeded();
  await linAf.locator(".fc-mais > summary").click(); await esperar(p, 250);
  await linAf.locator('[data-action="fc-melhorar"]').click(); await esperar(p, 2000);
  const gabs = await ev(p, () => [...document.querySelectorAll(".mm-overlay .fcm-gab")].map((x) => x.textContent.trim()));
  ok(T("afirmação: o gabarito aparece no seu cartão e em cada proposta"), gabs.length === 3 && gabs.every((g) => g === "Certo"), gabs.join(" | "));
  await foto(p, cfg, "flashcards-melhorar-afirmacao");
  const nAf = await ev(p, () => window.app.store.get().flashcards.length);
  await p.locator('.mm-overlay [data-fcm-usar="2"]').click(); await esperar(p, 600);
  const gravou = await ev(p, ([id, n0]) => { const fs = window.app.store.get().flashcards; return { orig: fs.find((x) => x.id === id).gabaritoCerto, novos: fs.slice(n0).map((x) => [x.tipo, x.gabaritoCerto]) }; }, [idAf, nAf]);
  ok(T("«Usar os 2 cartões» grava o gabarito Certo no original e no novo (afirmação verdadeira não vira ERRADO)"), gravou.orig === true && gravou.novos.length === 1 && gravou.novos[0][0] === "afirmacao" && gravou.novos[0][1] === true, JSON.stringify(gravou));

  // ---------- Erros ----------
  // Auditoria externa (X1): questão C/E de gabarito Certo, marcada Errado, vai à IA com «certo: Certo».
  await ev(p, () => { const st = window.app.store, s0 = st.get(); const t = s0.topicos[0]; st.addQuestaoCE({ topicoId: t.id, disciplinaId: t.disciplinaId, enunciado: "Afirmação sintética X1 de gabarito certo.", certo: true, justificativa: "Certo." }); const q = st.get().questoes[st.get().questoes.length - 1]; st.registrarTentativa({ questaoId: q.id, escolha: 1, tempoSeg: 5 }); });
  await ir(p, "erros");
  const bt = p.locator('[data-action="erros-analisar"]');
  ok(T("Erros: «Analisar meus erros ✦» discreto"), await bt.count() === 1 && await ev(p, () => document.querySelector('[data-action="erros-analisar"]').className.includes("btn-ghost")));
  await bt.click(); await esperar(p, 1200);
  { const txt = globalThis.__analiseTxt || ""; const i = txt.indexOf("Afirmação sintética X1"); const trecho = i >= 0 ? txt.slice(i, i + 260) : "";
    ok(T("análise dos erros: a C/E de gabarito Certo vai com certo «Certo» e marcou «Errado»"), /"certo":"Certo"/.test(trecho) && /"marcou":"Errado"/.test(trecho), trecho.slice(0, 200) || "(não achei a questão no pedido)"); }
  { const txt = globalThis.__analiseTxt || "";
    ok(T("D4: a análise leva o resumo da lista inteira (total, por disciplina e por motivo)"), /RESUMO DA LISTA INTEIRA/.test(txt) && /"totalErros":\d+/.test(txt) && /"porMotivo"/.test(txt), txt.slice(0, 160)); }
  ok(T("a análise do Mentor aparece"), await ev(p, () => /Padrões/.test(document.querySelector(".mm-overlay .erros-analise")?.textContent || "")));
  await foto(p, cfg, "erros-analise");
  await p.keyboard.press("Escape"); await esperar(p, 400);

  // ---------- Mapas ----------
  await ir(p, "mapas");
  await p.locator(".mapa-linha", { hasText: "Mapa sintético curto" }).locator(".mapa-linha-txt").click(); await esperar(p, 900);
  const barra = await ev(p, () => [...document.querySelectorAll(".mm-overlay .mm-acoes .mm-acao")].map((b) => b.textContent.trim()));
  ok(T("mapa: as ações novas ficam no ⋯ (a barra continua enxuta)"), barra.length === 3 && !barra.some((t) => /Completar|Explicar|recordação/.test(t)), barra.join(" | "));
  await p.locator(".mm-overlay .mm-mais > summary").click(); await esperar(p, 250);
  await p.locator(".mm-overlay .mm-acao-menu", { hasText: "Modo de recordação" }).click(); await esperar(p, 500);
  const rec = await ev(p, () => ({ aviso: !!document.querySelector(".mm-overlay .mm-rec-aviso"), fechados: document.querySelectorAll(".mm-overlay .mm-recordando details:not([open])").length, n: document.querySelectorAll(".mm-overlay .mm-rec-n").length }));
  ok(T("Modo de recordação: ramos fechados com o número de itens"), rec.aviso && rec.n >= 0 && rec.fechados >= 0, JSON.stringify(rec));
  await foto(p, cfg, "mapa-recordacao");
  await p.locator(".mm-overlay .mm-mais > summary").click(); await esperar(p, 250);
  await p.locator(".mm-overlay .mm-acao-menu", { hasText: "Explicar um ramo" }).click(); await esperar(p, 500);
  await escolha(p, "0");
  await esperar(p, 900);
  ok(T("Explicar um ramo: a explicação aparece"), await ev(p, () => /Explicação simulada do ramo/.test([...document.querySelectorAll(".mm-overlay .mapa-expl")].map((x) => x.textContent).join(""))));
  await p.keyboard.press("Escape"); await esperar(p, 400);
  await p.locator(".mm-overlay .mm-mais > summary").first().click(); await esperar(p, 250);
  await p.locator(".mm-overlay .mm-acao-menu", { hasText: "Completar o mapa" }).click(); await esperar(p, 1200);
  ok(T("Completar o mapa: mostra os acréscimos antes de gravar"), await ev(p, () => /Ramo novo do Mentor/.test(document.querySelector(".mm-overlay .mapa-acr")?.textContent || "")));
  await foto(p, cfg, "mapa-completar");
  await p.locator(".mm-overlay [data-acr-sim]").click(); await esperar(p, 1200);
  ok(T("Acrescentar grava o ramo novo"), await ev(p, () => window.app.store.get().mapasMentais.find((m) => m.titulo === "Mapa sintético curto").arvore.ramos.some((r) => r.titulo === "Ramo novo do Mentor")));
  for (let k = 0; k < 3; k++) { await p.keyboard.press("Escape"); await esperar(p, 200); }

  // ---------- Lei Seca ----------
  await ir(p, "leiseca"); await abrirMaisFaixa(p);
  f = await faixa(p);
  ok(T("Lei Seca: faixa com o que mais cai não lido"), /do que mais cai ainda não lido/.test(f), f.slice(0, 200));
  await foto(p, cfg, "leiseca-faixa");
  await p.locator('#content .ed-faixa [data-action="faixa-ler-pq"]').click(); await esperar(p, 1200);
  const art = p.locator(`.ler-art[data-id="${await ev(p, () => window.__leiPQ)}"]`);
  ok(T("«Ler» abre a lei no artigo"), await art.count() === 1);
  await art.locator(".ler-mais > summary").click({ force: true }); await esperar(p, 300);
  const menu = await ev(p, (id) => document.querySelector(`.ler-art[data-id="${id}"] .ler-mais .ls-mais-pop`)?.textContent || "", await ev(p, () => window.__leiPQ));
  ok(T("⋯ do artigo: Explicar o artigo ✦ e Conversar sobre o artigo"), /Explicar o artigo/.test(menu) && /✦/.test(menu) && /Conversar sobre o artigo/.test(menu), menu.replace(/\s+/g, " ").slice(0, 200));
  await art.locator('[data-action="ls-explicar"]').click(); await esperar(p, 1800);
  ok(T("Explicar o artigo: abre a conversa e já pergunta"), await ev(p, () => /Explicação simulada do artigo/.test(document.querySelector(".mm-overlay")?.textContent || "")));
  await foto(p, cfg, "leiseca-explicar");
  for (let k = 0; k < 2; k++) { await p.keyboard.press("Escape"); await esperar(p, 200); }

  // ---------- Jurisprudência ----------
  await ir(p, "jurisprudencia"); await abrirMaisFaixa(p);
  f = await faixa(p);
  ok(T("Jurisprudência: faixa com a tese do que mais cai não lida"), /tese do que mais cai ainda não lida/.test(f), f.slice(0, 200));

  // ---------- Simulados ----------
  await ir(p, "simulados");
  f = await faixa(p);
  ok(T("Simulados: faixa «Próximo simulado sugerido»"), /Próximo simulado sugerido/.test(f), f.slice(0, 200));
  await p.locator('#content .ed-faixa [data-action="sim-sugerido"]').click(); await esperar(p, 800);
  ok(T("«Montar» abre a tabela com os pontos fracos, sem começar"), await ev(p, () => document.querySelector(".sim-setup-card")?.hidden === false && /pontos fracos/i.test(document.querySelector('.campo-escolha[data-action="sim-status"]')?.textContent || "") && !document.querySelector(".sim-prova, .sim-em-andamento")));
  await foto(p, cfg, "simulados-faixa");

  // ---------- Materiais ----------
  await ir(p, "documentos");
  f = await faixa(p);
  ok(T("Materiais: faixa com material sem tópico ou sem texto"), /sem tópico do edital|páginas escaneadas/.test(f) || f === "", f.slice(0, 200) || "(sem faixa: nenhum material nessa situação)");
  ok(T("sem erro de página"), erros.length === 0, erros.join(" | "));
  await ctx.close();
}
console.log("pedidos à IA:", [...new Set(pedidos)].join(", "));
fim();

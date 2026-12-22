// Frente 73, etapa E11 (o Mentor como presença). IA simulada. node e2e-edital-73-e11.mjs <saida>
// F4: ponto de revisão vencida na linha (Estrutura, Dossiê, cartões, painel), com o tooltip.
// M6: balão do cabeçalho da disciplina só com números (remontado depois do ✓); análise do Mentor no painel
//     feita sozinha ao abrir, guardada por dia, «Reanalisar» no ···; sem IA nada aparece; falha sem mensagem.
// M10: projeção no balão do anel e no cartão Concluídos; `concluidoEm` gravado no ✓ e apagado ao reabrir.
// M9: par repetido confirmado pela IA na faixa; «Não são iguais» some e não volta; «Unificar» abre o modo
//     Selecionar com os dois marcados; sem IA, nada.
// M8: retificação achada na faixa (Abrir, Comparar, Dispensar); a busca é semanal; sem banca e ano não roda.
// M11: desligado por padrão; o Mentor sugere ligar uma vez em edital numerado; ligado, «Sortear ponto» no ···
//      abre a arguição no chat (sem IA, o dossiê do ponto); o interruptor em Dados do concurso.
// Pronto do bloco: um aviso visível na faixa por vez; nada aplicado sem clique; sem IA, nenhum erro.
import { abrirPerfil } from "./perfil.mjs"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { popular } from "./popular.mjs";
import { montarPequeno, montarGrande } from "./editais-73.mjs";
const CANAL = process.env.E2E_CANAL || "msedge";
const APP = process.env.E2E_APP || "http://localhost:1420";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-73e11"); fs.mkdirSync(OUT, { recursive: true });
const res = []; const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };
const esperar = (p, ms = 500) => p.waitForTimeout(ms);
const DIA = 86400000;

// IA simulada. `cfg.analise`: "ok" | "falha"; `cfg.ret`: a retificação que a busca devolve (null = nenhuma).
function simularIA(ctx, cfg) {
  const pedidos = [];
  ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (!u.startsWith("https://generativelanguage.googleapis.com/")) return u.startsWith(APP) || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : r.abort();
    let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (_) {}
    const sys = ((b.systemInstruction || {}).parts || []).map((x) => x.text).join("");
    const txt = (b.contents || []).map((c) => (c.parts || []).map((x) => x.text).join("")).join("\n");
    const resp = (t) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] }) });
    if (/Cada par traz dois tópicos/.test(sys)) {
      pedidos.push("repetidos");
      const linhas = txt.split("\n").filter((l) => /^P\d+:/.test(l));
      return resp(JSON.stringify({ r: linhas.map((l, i) => ({ p: i + 1, v: (l.match(/do Estado/g) || []).length === 2 ? "sim" : "nao" })) }));
    }
    if (/teve RETIFICAÇÃO publicada/.test(sys)) {
      pedidos.push("retificacao");
      return resp("Busca feita.\n```json\n" + JSON.stringify(cfg.ret ? { achou: true, ...cfg.ret } : { achou: false }) + "\n```");
    }
    if (/desempenho na disciplina/.test(txt)) {
      pedidos.push("analise");
      if (cfg.analise === "falha") return r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: 500, message: "interno" } }) });
      return resp("Direito Civil está no caminho. Próximo passo: questões de Responsabilidade civil.");
    }
    pedidos.push("outro");
    return resp(/BUSCA WEB/.test(sys) ? "```json\n{\"r\":[]}\n```" : JSON.stringify({ r: [] }));
  });
  return pedidos;
}
async function sessao({ w = 1366, h = 900, ia = false, grande = false, analise = "ok", ret = null, concurso = true } = {}) {
  const movel = w <= 560;
  const ctx = await abrirPerfil("f73e11-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: w, height: h }, isMobile: movel, hasTouch: movel });
  const cfg = { analise, ret };
  const pedidos = simularIA(ctx, cfg);
  const p = ctx.pages()[0]; const erros = []; p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
  await p.goto(APP + "/"); await esperar(p, 2500);
  await p.evaluate(() => { globalThis.__MENTOR_RITMO_MS = 30; try { localStorage.removeItem("mentor.analisePainel.v1"); } catch (_) {} });
  if (grande) await p.evaluate(montarGrande); else { await popular(p); await p.evaluate(montarPequeno); }
  const ids = await p.evaluate(({ ia, concurso }) => {
    const st = window.app.store; const s = st.get();
    const dia = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
    st.setConfig(ia ? { iaProvider: "gemini", iaKey: "chave-simulada", iaKeyReserva: "", dataProva: dia(90) } : { iaProvider: "gemini", iaKey: "", dataProva: dia(90) });
    const civ = s.disciplinas.find((d) => /Civil/.test(d.nome) && !/Processual/.test(d.nome));
    const outra = s.disciplinas.find((d) => d.id !== civ.id);
    const topsCiv = s.topicos.filter((t) => t.disciplinaId === civ.id);
    const rev = topsCiv[1];
    st.agendarRevisaoTopico(rev.id);
    const r = s.revisoesTopico.find((x) => x.topicoId === rev.id); r.proxima = dia(-3);
    const a = st.addTopico(civ.id, "Responsabilidade civil do Estado", true);
    const b = st.addTopico(outra.id, "Responsabilidade civil do Estado e dos agentes públicos", true);
    if (concurso) s.concurso = { ...(s.concurso || {}), banca: "VUNESP", cargo: "Escrevente", ano: "2026" };
    st.setConfig({});
    return { civ: civ.id, outra: outra.id, rev: rev.id, a: a.id, b: b.id, sem: topsCiv[2].id };
  }, { ia, concurso });
  await p.evaluate(() => window.app.navigate("edital")); await esperar(p, 900);
  return { ctx, p, erros, pedidos, ids, cfg };
}
const estrutura = async (p, civ) => {
  await p.locator('[data-action="modo-estrutura"]').click(); await esperar(p, 400);
  await p.evaluate((d) => { const g = document.querySelector(`.ed-grupo[data-ed-grupo="e:${d}"]`); if (g && !g.hasAttribute("data-aberta")) g.querySelector("[data-ed-tog]")?.click(); }, civ); await esperar(p, 400);
};
const faixa = (p) => p.evaluate(() => { const f = document.querySelector(".ed-faixa"); if (!f) return null; const itens = [...f.querySelectorAll(".ed-faixa-item")]; const mais = f.querySelector(".ed-faixa-mais"); return { primeiro: itens[0]?.textContent.replace(/\s+/g, " ").trim() || "", todos: itens.map((i) => i.textContent.replace(/\s+/g, " ").trim()), visiveis: f.querySelectorAll(".ed-faixa-corpo > .ed-faixa-item").length + (mais && mais.open ? mais.querySelectorAll(".ed-faixa-item").length : 0), mais: mais ? mais.querySelector("summary").textContent : "" }; });
const rodadaTerminou = (p) => p.waitForFunction(() => !window.app.store.statusMentorRelevancia().rodando && window.app.store.statusMentorRelevancia().sigFeita !== undefined, null, { timeout: 30000 }).catch(() => {});
const toastTxt = (p) => p.evaluate(() => [...document.querySelectorAll(".toast")].map((t) => t.textContent.trim()).join(" | "));

// ── 1. Sem IA: F4, M6 (cabeçalho), M10, nada do Mentor que dependa de IA ─────────────────────────────
{
  const { ctx, p, erros, ids, pedidos } = await sessao();
  await estrutura(p, ids.civ);
  const f4 = await p.evaluate((ids) => ({ rev: document.querySelector(`.ed-linha[data-id="${ids.rev}"] .ed-sinal-rev`)?.getAttribute("data-tip"), outros: document.querySelectorAll(".ed-sinal-rev").length }), ids);
  ok("F4: ponto de revisão vencida na linha, com o tooltip", f4.rev === "Revisão vencida há 3 dias" && f4.outros === 1, JSON.stringify(f4));
  const caixa = await p.evaluate((id) => { const e = document.querySelector(`.ed-linha[data-id="${id}"] .ed-sinal-rev`).getBoundingClientRect(); const pt = getComputedStyle(document.querySelector(`.ed-linha[data-id="${id}"] .ed-sinal-rev`), "::before"); return { w: Math.round(e.width), dot: pt.width }; }, ids.rev);
  ok("F4: ponto de 6 px, área de 12 px", caixa.w === 12 && caixa.dot === "6px", JSON.stringify(caixa));
  const cab = await p.evaluate((d) => document.querySelector(`.ed-grupo[data-ed-grupo="e:${d}"] .ed-cab-conta`).getAttribute("data-tip"), ids.civ);
  const linhasCab = cab.split("\n");
  ok("M6: balão do cabeçalho só com números (concluídos, estudados e aproveitamento, revisões)", /^\d+ de \d+ tópicos concluídos \(\d+%\)$/.test(linhasCab[0]) && /^\d+ estudados? · (aproveitamento \d+% em \d+ questões?|nenhuma questão respondida)$/.test(linhasCab[1]) && linhasCab.includes("1 revisão vencida"), cab);
  // ✓ de um tópico Alta: o balão é remontado inteiro.
  await p.evaluate((id) => { const t = window.app.store.get().topicos.find((x) => x.id === id); t.peso = 70; window.app.store.setConfig({}); }, ids.sem); await esperar(p, 700);
  const cab2 = await p.evaluate((d) => document.querySelector(`.ed-grupo[data-ed-grupo="e:${d}"] .ed-cab-conta`).getAttribute("data-tip"), ids.civ);
  ok("M6: os Altos por concluir aparecem no balão", cab2.includes("1 de relevância Alta ou Altíssima por concluir"), cab2);
  await p.locator(`.ed-linha[data-id="${ids.sem}"] .chk-concluir[data-action="done-top"]`).click(); await esperar(p, 400);
  const cab3 = await p.evaluate((d) => document.querySelector(`.ed-grupo[data-ed-grupo="e:${d}"] .ed-cab-conta`).getAttribute("data-tip"), ids.civ);
  const conta = (t) => Number((t.match(/^(\d+) de/) || [])[1]);
  ok("M6: depois do ✓, o balão muda no lugar (conta e Altos)", conta(cab3) === conta(cab2) + 1 && !cab3.includes("por concluir"), cab3);
  const ce = await p.evaluate((id) => window.app.store.get().topicos.find((t) => t.id === id).concluidoEm, ids.sem);
  ok("M10: o ✓ grava o concluidoEm", typeof ce === "string" && Date.now() - Date.parse(ce) < 60000, String(ce));
  // M10: o anel.
  const anel = await p.evaluate(() => document.querySelector(".ed-cob").getAttribute("data-tip"));
  ok("M10: a projeção no balão do anel (sem histórico: o necessário por semana)", /Para concluir o edital até a prova \(\d{2}\/\d{2}\/\d{4}\), (é|são) \d+ tópicos? por semana\./.test(anel), anel);
  await p.locator(`.ed-linha[data-id="${ids.sem}"] .chk-concluir[data-action="done-top"]`).click(); await esperar(p, 400);
  ok("M10: reabrir apaga a data", (await p.evaluate((id) => window.app.store.get().topicos.find((t) => t.id === id).concluidoEm, ids.sem)) === null);
  // Com histórico: três semanas de conclusões.
  await p.evaluate(() => { const st = window.app.store; let k = 0; for (const t of st.get().topicos) { if (k >= 8) break; if (!t.concluido) { t.concluido = true; t.concluidoEm = new Date(Date.now() - (2 + k * 2.5) * 86400000).toISOString(); k++; } } st.setConfig({}); }); await esperar(p, 700);
  const anel2 = await p.evaluate(() => document.querySelector(".ed-cob").getAttribute("data-tip"));
  ok("M10: com histórico, o ritmo atual", /No ritmo atual \(\d+ tópicos? por semana\), você conclui o edital em \d{2}\/\d{2}\/\d{4}, antes da prova\./.test(anel2), anel2);
  // Sem IA: nada de faixa de repetidos, retificação ou sugestão oral; painel sem análise e sem ···.
  const fx = await faixa(p);
  ok("Sem IA: nenhum aviso de repetidos ou de retificação", !fx || !fx.todos.some((t) => /mesmo assunto|retificação/.test(t)), JSON.stringify(fx));
  await p.evaluate((d) => { const b = document.createElement("button"); b.dataset.action = "ir-dossie-disc"; b.dataset.id = d; b.hidden = true; document.querySelector(".content .ed-lista").appendChild(b); b.click(); }, ids.civ); await esperar(p, 1200);
  const pn = await p.evaluate(() => ({ analise: document.querySelectorAll(".ddx-analise").length, mais: document.querySelectorAll(".ddx-titulo-linha .ed-mais").length, sinal: document.querySelectorAll(".ed-sinal-rev").length, tip: [...document.querySelectorAll(".sc-pilar")].find((c) => /Concluídos/.test(c.textContent))?.querySelector(".sc-sub")?.getAttribute("data-tip") || "" }));
  ok("M6 sem IA: o painel não mostra análise, botão nem erro", pn.analise === 0 && pn.mais === 0 && !(await toastTxt(p)), JSON.stringify(pn));
  ok("F4 no painel: o mesmo ponto na linha", pn.sinal === 1);
  ok("M10 no painel: a projeção da disciplina no balão do cartão Concluídos", /(No ritmo atual|Para concluir o edital)/.test(pn.tip), pn.tip);
  ok("Sem IA: nenhum pedido à IA", pedidos.length === 0, pedidos.join(","));
  ok("Sem erro de página (sem IA)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── 2. Com IA: análise do painel, repetidos, retificação ──────────────────────────────────────────────
{
  const { ctx, p, erros, ids, pedidos } = await sessao({ ia: true, ret: { data: new Date(Date.now() - 5 * DIA).toISOString().slice(0, 10), titulo: "Edital de retificação nº 2", url: "https://exemplo.org/ret.pdf" } });
  await estrutura(p, ids.civ);
  await rodadaTerminou(p); await esperar(p, 3500); await rodadaTerminou(p); await esperar(p, 800);
  const rep = await p.evaluate(() => window.app.store.get().mentorRepetidos || []);
  ok("M9: a IA confirma o par e descarta os parecidos que não são o mesmo assunto", rep.some((r) => r.ia === "sim") && rep.some((r) => r.ia === "nao") && pedidos.includes("repetidos"), JSON.stringify(rep.map((r) => r.ia)));
  const fx = await faixa(p);
  ok("Pronto do bloco: um aviso visível por vez", fx && fx.visiveis === 1, JSON.stringify(fx));
  ok("M9 na faixa: o par, com Unificar e Não são iguais", fx.todos.some((t) => /“Responsabilidade civil do Estado” \(Direito Civil\) e “Responsabilidade civil do Estado e dos agentes públicos” \(.+\) parecem o mesmo assunto\.UnificarNão são iguais/.test(t)), fx.todos.join(" || "));
  ok("M8 na faixa: a retificação com Abrir, Comparar e Dispensar", fx.todos.some((t) => /^Saiu uma retificação do edital \(\d{2}\/\d{2}\/\d{4}\): Edital de retificação nº 2\.AbrirCompararDispensar$/.test(t)), fx.todos.join(" || "));
  ok("Nada aplicado sem clique: os dois tópicos seguem lá", (await p.evaluate((ids) => window.app.store.get().topicos.filter((t) => t.id === ids.a || t.id === ids.b).length, ids)) === 2);
  // M9: Unificar abre o modo Selecionar com os dois marcados.
  await p.evaluate(() => document.querySelector(".ed-faixa-mais")?.setAttribute("open", ""));
  await p.locator('[data-action="rep-unificar"]').first().click(); await esperar(p, 800);
  const sel = await p.evaluate((ids) => ({ a: document.querySelector(`.ed-linha[data-id="${ids.a}"] .chk-sel`)?.getAttribute("aria-checked"), b: document.querySelector(`.ed-linha[data-id="${ids.b}"] .chk-sel`)?.getAttribute("aria-checked"), unificar: !!document.querySelector('[data-action="sel-unificar"]') }), ids);
  ok("M9: «Unificar» abre o Selecionar com os dois marcados e o botão Unificar", sel.a === "true" && sel.b === "true" && sel.unificar, JSON.stringify(sel));
  await p.locator('[data-action="toggle-selmode"]').click(); await esperar(p, 500);
  // M9: Não são iguais.
  await p.evaluate(() => document.querySelector(".ed-faixa-mais")?.setAttribute("open", ""));
  await p.locator('[data-action="rep-nao"]').first().click(); await esperar(p, 700);
  const fx2 = await faixa(p);
  ok("M9: «Não são iguais» tira o aviso", !fx2.todos.some((t) => /mesmo assunto/.test(t)), JSON.stringify(fx2.todos));
  ok("M9: a resposta fica gravada no perfil", (await p.evaluate(() => (window.app.store.get().mentorRepetidos || []).filter((r) => r.resposta === "nao").length)) === 1);
  // M8: Dispensar.
  await p.evaluate(() => document.querySelector(".ed-faixa-mais")?.setAttribute("open", ""));
  await p.locator('[data-action="ret-dispensar"]').first().click(); await esperar(p, 700);
  ok("M8: «Dispensar» tira o aviso", !((await faixa(p))?.todos || []).some((t) => /retificação/.test(t)));
  // M8: semanal. Reabrir a tela e mudar algo não refaz a busca.
  const nRet = pedidos.filter((x) => x === "retificacao").length;
  await p.evaluate(() => { const st = window.app.store; st.addTopico(st.get().disciplinas[0].id, "Tópico novo qualquer", true); st.setConfig({}); window.app.navigate("hoje"); }); await esperar(p, 500);
  await p.evaluate(() => window.app.navigate("edital")); await esperar(p, 3500); await rodadaTerminou(p);
  ok("M8: a busca da retificação é semanal (uma só)", nRet === 1 && pedidos.filter((x) => x === "retificacao").length === 1, `${nRet} → ${pedidos.filter((x) => x === "retificacao").length}`);
  // M6: a análise do painel, sozinha.
  const n0 = pedidos.filter((x) => x === "analise").length;
  await p.evaluate((d) => { const b = document.createElement("button"); b.dataset.action = "ir-dossie-disc"; b.dataset.id = d; b.hidden = true; document.querySelector(".content .ed-lista").appendChild(b); b.click(); }, ids.civ);
  await esperar(p, 150); await p.evaluate(() => window.app.refresh()); // redesenho no meio do pedido (bug real: a análise não entrava)
  await p.waitForSelector(".ddx-analise-txt", { timeout: 15000 }).catch(() => {}); await esperar(p, 1500);
  const an = await p.evaluate(() => ({ txt: document.querySelector(".ddx-analise-txt")?.textContent || "", mais: !!document.querySelector(".ddx-titulo-linha .ed-mais") }));
  ok("M6: a análise do Mentor aparece sozinha ao abrir o painel", /Direito Civil está no caminho/.test(an.txt) && an.mais && pedidos.filter((x) => x === "analise").length === n0 + 1, JSON.stringify(an));
  await p.evaluate(() => window.app.navigate("hoje")); await esperar(p, 400);
  await p.evaluate(() => window.app.navigate("edital")); await esperar(p, 600);
  await p.evaluate((d) => { const b = document.createElement("button"); b.dataset.action = "ir-dossie-disc"; b.dataset.id = d; b.hidden = true; document.querySelector(".content .ed-lista").appendChild(b); b.click(); }, ids.civ); await esperar(p, 1200);
  ok("M6: guardada por dia: reabrir não pede de novo", pedidos.filter((x) => x === "analise").length === n0 + 1 && (await p.locator(".ddx-analise-txt").count()) === 1);
  await p.locator(".ddx-titulo-linha .ed-mais > summary").click(); await esperar(p, 300);
  await p.locator('[data-action="ddx-reanalisar"]').click(); await p.waitForSelector(".ddx-analise-txt", { timeout: 15000 }).catch(() => {}); await esperar(p, 1200);
  ok("M6: «Reanalisar» no ··· pede de novo", pedidos.filter((x) => x === "analise").length === n0 + 2);
  ok("Sem erro de página (com IA)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── 3. IA que falha na análise: nenhuma mensagem; tenta de novo sozinha ──────────────────────────────
{
  const { ctx, p, erros, ids, pedidos } = await sessao({ ia: true, analise: "falha", concurso: false });
  await p.evaluate(() => window.app.store.setConfig({ _esperasInsistir: [] })); // gancho de teste do provedor: sem as esperas de 20 e 45 s
  await p.evaluate((d) => { const b = document.createElement("button"); b.dataset.action = "ir-dossie-disc"; b.dataset.id = d; b.hidden = true; document.querySelector(".content .ed-lista").appendChild(b); b.click(); }, ids.civ);
  await p.waitForSelector(".ddx-analise", { timeout: 5000 }).catch(() => {});
  const redesenhos = setInterval(() => p.evaluate(() => window.app.refresh()).catch(() => {}), 2500); // a rodada de fundo redesenha a tela
  const t0 = Date.now();
  await p.waitForFunction(() => !document.querySelector(".ddx-analise"), null, { timeout: 300000 }).catch(() => {});
  const sumiu = Math.round((Date.now() - t0) / 1000);
  const n1 = pedidos.filter((x) => x === "analise").length;
  // As novas tentativas rodam sem esqueleto: o espaço fica vazio enquanto o sistema insiste.
  let reapareceu = false;
  const t1 = Date.now();
  while (Date.now() - t1 < 240000 && pedidos.filter((x) => x === "analise").length < n1 * 3) { if (await p.locator(".ddx-analise").count()) reapareceu = true; await esperar(p, 400); }
  await esperar(p, 1500); clearInterval(redesenhos); await esperar(p, 600);
  ok("M6: depois da primeira falha o espaço some logo, e as novas tentativas não mostram esqueleto (mesmo com redesenhos)", sumiu < 60 && !reapareceu, `${sumiu} s`);
  const t = await toastTxt(p);
  const n = pedidos.filter((x) => x === "analise").length;
  ok("M6: IA falhando, nenhuma mensagem de erro", !/(erro|Não consegui|tente)/i.test(t), t);
  ok("M6: tenta de novo sozinha (3 vezes) e, sem resposta, o espaço fica vazio", n >= n1 * 3 && (await p.locator(".ddx-analise").count()) === 0, `${n1} pedidos na 1ª, ${n} no total`);
  await p.evaluate(() => window.app.refresh()); await esperar(p, 1500);
  ok("M6: depois de três falhas, um redesenho não recomeça o ciclo", pedidos.filter((x) => x === "analise").length === n && (await p.locator(".ddx-analise").count()) === 0);
  ok("M8: sem banca e ano, a busca da retificação não roda", !pedidos.includes("retificacao"));
  ok("Sem erro de página (falha)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── 4. M11: edital numerado (grande); sugestão, Ligar, Sortear ponto, arguição; Dados do concurso ─────
{
  const { ctx, p, erros } = await sessao({ ia: true, grande: true });
  await p.locator('[data-action="modo-estrutura"]').click(); await esperar(p, 400);
  ok("M11: desligado por padrão (sem «Sortear ponto» no ···)", await p.evaluate(async () => { document.querySelector(".ed-barra-est .ed-mais > summary").click(); await new Promise((r) => setTimeout(r, 300)); const n = document.querySelectorAll('[data-action="sortear-ponto"]').length; document.querySelector(".ed-barra-est .ed-mais > summary").click(); return n === 0; }));
  await p.evaluate(() => document.querySelector(".ed-faixa-mais")?.setAttribute("open", ""));
  const fx = await faixa(p);
  ok("M11: o Mentor sugere ligar, uma vez, no edital numerado", fx.todos.some((t) => /^O edital é por itens numerados, como os pontos de uma prova oral\. Ligar o sorteio de ponto\?/.test(t)), fx.todos.join(" || "));
  await p.locator('[data-action="oral-ligar"]').click(); await esperar(p, 700);
  ok("M11: «Ligar» grava a escolha e tira a sugestão", (await p.evaluate(() => window.app.store.provaOral())) === true && !((await faixa(p))?.todos || []).some((t) => /prova oral/.test(t)));
  await p.locator(".ed-barra-est .ed-mais > summary").click(); await esperar(p, 400);
  await p.locator('[data-action="sortear-ponto"]').click(); await esperar(p, 1200);
  const chat = await p.evaluate(() => ({ et: document.querySelector(".chat-assunto-txt")?.textContent || "", saud: document.querySelector(".chat-ctx-t")?.textContent || "", chip: document.querySelector(".chat-ctx .chat-chip")?.textContent.trim() || "" }));
  ok("M11: «Sortear ponto» abre a arguição no chat, com o ponto", /^Conversando sobre: a arguição do ponto \d+\. /.test(chat.et) && /^Ponto sorteado: \d+\. /.test(chat.saud) && chat.chip === "Começar a arguição", JSON.stringify(chat));
  // Dados do concurso: o interruptor desliga.
  await p.evaluate(async () => { const m = await import("/src/screens/concurso-dados.js"); m.abrirDadosConcurso(window.app, {}); }); await esperar(p, 700);
  const ch = await p.evaluate(() => document.querySelector("[data-cd-oral]")?.getAttribute("aria-checked"));
  await p.locator("[data-cd-oral]").click(); await p.locator('[data-action="cd-salvar"]').click(); await esperar(p, 700);
  ok("M11: o interruptor em Dados do concurso mostra e desliga", ch === "true" && (await p.evaluate(() => window.app.store.provaOral())) === false);
  ok("M11: desligado, a sugestão não volta", !((await faixa(p))?.todos || []).some((t) => /prova oral/.test(t)));
  // Sem IA, o sorteio abre o dossiê do ponto.
  await p.evaluate(() => { window.app.store.definirProvaOral(true); window.app.store.setConfig({ iaKey: "" }); window.app.fecharChat && window.app.fecharChat(); window.app.navigate("edital"); }); await esperar(p, 800);
  await p.locator('[data-action="modo-estrutura"]').click(); await esperar(p, 400);
  await p.locator(".ed-barra-est .ed-mais > summary").click(); await esperar(p, 400);
  await p.locator('[data-action="sortear-ponto"]').click(); await esperar(p, 1200);
  const sem = await p.evaluate(() => ({ titulo: document.querySelector(".ddx-titulo")?.textContent.trim() || "", t: [...document.querySelectorAll(".toast")].map((x) => x.textContent.trim()).join(" | ") }));
  ok("M11 sem IA: o sorteio abre o dossiê do ponto", /^\d+\. /.test(sem.titulo) && /Ponto sorteado: \d+\. /.test(sem.t), JSON.stringify(sem).slice(0, 200));
  ok("Sem erro de página (M11)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── 5. Celular 390, escuro: faixa com avisos, ponto F4, Dados do concurso ─────────────────────────────
{
  const { ctx, p, erros, ids } = await sessao({ w: 390, h: 844, ia: true, ret: { data: new Date(Date.now() - 2 * DIA).toISOString().slice(0, 10), titulo: "Retificação", url: "https://exemplo.org/r.pdf" } });
  await p.evaluate(() => window.app.store.setConfig({ tema: "escuro" })); await esperar(p, 400);
  await p.locator('[data-action="modo-estrutura"]').tap(); await esperar(p, 400);
  await rodadaTerminou(p); await esperar(p, 3500); await rodadaTerminou(p); await esperar(p, 600);
  await p.evaluate(() => document.querySelector(".ed-faixa-mais")?.setAttribute("open", "")); await esperar(p, 300);
  const m = await p.evaluate(() => ({ lado: document.documentElement.scrollWidth > 390, barra: Math.round(document.querySelector(".ed-barra-73 .btn").getBoundingClientRect().height), botoes: [...document.querySelectorAll(".ed-faixa .btn")].map((b) => Math.round(b.getBoundingClientRect().height)), fora: [...document.querySelectorAll(".ed-faixa .btn")].filter((b) => b.getBoundingClientRect().right > 390).length }));
  ok("Celular: a faixa com os avisos cabe, botões na altura dos da barra (toque), sem rolagem lateral", !m.lado && m.fora === 0 && m.botoes.length >= 4 && m.botoes.every((h) => h === m.barra && h >= 40), JSON.stringify(m));
  await p.screenshot({ path: path.join(OUT, "e11-celular-faixa.png") });
  await p.evaluate(async () => { const m = await import("/src/screens/concurso-dados.js"); m.abrirDadosConcurso(window.app, {}); }); await esperar(p, 700);
  const sw = await p.evaluate(() => Math.round(document.querySelector("[data-cd-oral]").getBoundingClientRect().height));
  ok("Celular: o interruptor tem 44 px de toque", sw >= 44, String(sw));
  // Sem travessão nos textos novos.
  const tr = await p.evaluate(() => { const r = []; for (const el of document.querySelectorAll(".ed-faixa, .cd-janela, .mm-corpo")) { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const t = n.textContent.trim(); if (t.includes("—") && t !== "—") r.push(t); } } return r; });
  ok("Sem travessão nos textos da faixa e da janela", tr.length === 0, JSON.stringify(tr));
  ok("Sem erro de página (celular)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── 6. Rodada de fundo gravando com o ··· aberto: o menu não fecha; o redesenho vem ao fechar ──────────
{
  const { ctx, p, erros } = await sessao({ ia: true, grande: true });
  await p.locator('[data-action="modo-estrutura"]').click(); await esperar(p, 400);
  await p.evaluate(() => { globalThis.__MENTOR_RITMO_MS = 250; window.__fundo = 0; window.app.store.subscribe((_s, info) => { if (info && info.fundo) window.__fundo++; }); });
  await p.evaluate(() => { const st = window.app.store; st.get().mentorRepetidos = []; st.agendarMentorRelevancia(); });
  await p.waitForFunction(() => window.app.store.statusMentorRelevancia().fase === "repetidos", null, { timeout: 30000 }).catch(() => {});
  await p.locator(".ed-barra-est .ed-mais > summary").click();
  await p.evaluate(() => { window.__barra = document.querySelector(".ed-barra-73"); window.__f0 = window.__fundo; });
  await esperar(p, 4000);
  const r = await p.evaluate(() => ({ aberto: !!document.querySelector(".ed-barra-est details[open]"), mesmaBarra: window.__barra.isConnected, gravacoes: window.__fundo - window.__f0, fase: window.app.store.statusMentorRelevancia().fase }));
  ok("Fundo: com o ··· aberto, as gravações da rodada não redesenham a tela nem fecham o menu", r.gravacoes > 0 && r.aberto && r.mesmaBarra, JSON.stringify(r));
  await p.keyboard.press("Escape"); await esperar(p, 900);
  ok("Fundo: ao fechar o menu, o redesenho que esperava acontece", !(await p.evaluate(() => window.__barra.isConnected)));
  ok("Sem erro de página (fundo)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

// ── 7 a 10. Correções da auditoria independente (AUDITORIA_F73.md: M1, M2, M3, L2, V1) ───────────────
{
  const { ctx, p, erros } = await sessao({ ia: true, grande: true });
  await p.locator('[data-action="modo-estrutura"]').click(); await esperar(p, 400);
  await p.evaluate(() => { globalThis.__MENTOR_RITMO_MS = 1200; window.__fundo = 0; window.app.store.subscribe((_s, i) => { if (i && i.fundo) window.__fundo++; }); });
  // Uma rodada nova, do começo da fase «repetidos» (a anterior tem de terminar antes; senão ela acaba no meio da medida).
  // `faltam`: quantos pares ficam pendentes (os outros já respondidos), para a rodada durar uns 15 s.
  const reiniciarRodada = async (faltam = 240) => {
    await p.waitForFunction(() => !window.app.store.statusMentorRelevancia().rodando, null, { timeout: 120000 }).catch(() => {});
    await p.evaluate((n) => { const st = window.app.store; const c = st.candidatosRepetidos(); st.get().mentorRepetidos = c.slice(0, Math.max(0, c.length - n)).map((x) => ({ id: x.id, a: x.a, b: x.b, ia: "nao", em: "" })); st.rodarMentorRelevancia().catch(() => {}); }, faltam);
    await p.waitForFunction(() => { const s = window.app.store.statusMentorRelevancia(); return s.fase === "repetidos" && s.feito === 0; }, null, { timeout: 30000 }).catch(() => {});
  };
  // M3: sem o teto de 200 candidatos.
  const m3 = await p.evaluate(() => { const st = window.app.store; const c = st.candidatosRepetidos(); const salvo = st.get().mentorRepetidos; st.get().mentorRepetidos = c.slice(0, 200).map((x) => ({ id: x.id, a: x.a, b: x.b, ia: "nao", em: "" })); const pend = st._repetidosPendentes().length; st.get().mentorRepetidos = salvo; return { candidatos: c.length, pendentesDepoisDos200: pend }; });
  ok("M3 (auditoria): os pares além dos 200 primeiros continuam na fila", m3.candidatos > 200 && m3.pendentesDepoisDos200 === m3.candidatos - 200, JSON.stringify(m3));
  // M3 (b) e N3 da reauditoria: a rodada confere todos os pendentes na mesma fase, com o total real no progresso.
  await reiniciarRodada(260);
  const tot = await p.evaluate(() => window.app.store.statusMentorRelevancia().total);
  await p.waitForFunction(() => !window.app.store.statusMentorRelevancia().rodando, null, { timeout: 120000 }).catch(() => {});
  const m3b = await p.evaluate(() => ({ resta: window.app.store._repetidosPendentes().length, rodando: window.app.store.statusMentorRelevancia().rodando }));
  ok("M3 (auditoria) e N3: uma rodada confere os 260 pares pendentes, e o progresso mostra o total", tot === 260 && m3b.resta === 0 && !m3b.rodando, JSON.stringify({ total: tot, ...m3b }));
  // M1 (a): digitar no filtro durante a rodada não perde letra nem foco.
  await reiniciarRodada();
  await p.locator(".ed-busca").click(); await p.evaluate(() => { window.__f0 = window.__fundo; });
  const palavra = "jurisprudencia consolidada";
  for (const ch of palavra) { await p.keyboard.type(ch); await esperar(p, 150); }
  await esperar(p, 600);
  const fil = await p.evaluate(() => ({ v: document.querySelector(".ed-busca")?.value, foco: document.activeElement?.matches?.(".ed-busca"), gravacoes: window.__fundo - window.__f0 }));
  ok("M1 (auditoria): o filtro fica com o texto inteiro e o foco, com o Mentor gravando no fundo", fil.v === palavra && fil.foco && fil.gravacoes > 0, JSON.stringify(fil));
  await p.keyboard.press("Escape"); await esperar(p, 500);
  // M1 (b): andar pela lista no teclado durante a rodada.
  await reiniciarRodada();
  await p.evaluate(() => { document.querySelector(".ed-lista .chk-concluir")?.focus(); window.__f1 = window.__fundo; });
  const amostras = [];
  for (let i = 0; i < 6; i++) { await p.keyboard.press("ArrowDown"); await esperar(p, 900); amostras.push(await p.evaluate(() => !!document.activeElement?.closest?.(".ed-lista"))); }
  const g1 = await p.evaluate(() => window.__fundo - window.__f1);
  ok("M1 (auditoria): o foco do teclado fica na lista, com o Mentor gravando no fundo", amostras.every(Boolean) && g1 > 0, JSON.stringify({ amostras, gravacoes: g1 }));
  // Saiu da lista: o redesenho que esperava acontece.
  await p.mouse.click(5, 300); await esperar(p, 1500);
  // M2: em outras telas, as gravações do fundo não redesenham nem fecham o ···.
  for (const rota of ["planejamento", "documentos"]) {
    await reiniciarRodada();
    await p.evaluate((r) => window.app.navigate(r), rota); await esperar(p, 700);
    const abriu = await p.evaluate(() => { const d = [...document.querySelectorAll("#content details")].find((x) => x.offsetParent && x.querySelector(":scope > summary")); if (!d) return false; d.querySelector(":scope > summary").click(); window.__menu = d; window.__no = document.getElementById("content").firstElementChild; window.__f2 = window.__fundo; return d.open; });
    await esperar(p, 3500);
    const r = await p.evaluate(() => ({ gravacoes: window.__fundo - window.__f2, redesenhou: !window.__no.isConnected, aberto: !!(window.__menu && window.__menu.isConnected && window.__menu.open) }));
    ok(`M2 (auditoria): no ${rota}, o Mentor gravando no fundo não redesenha a tela nem fecha o ···`, abriu && r.gravacoes > 0 && !r.redesenhou && r.aberto, JSON.stringify(r));
    await p.keyboard.press("Escape");
    await p.evaluate(() => window.app.navigate("edital")); await esperar(p, 600);
    await p.locator('[data-action="modo-estrutura"]').click(); await esperar(p, 300);
  }
  ok("Sem erro de página (auditoria)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}
// L2 (auditoria): retificação «achada» sem link não vira aviso; V1: o par de repetidos com os nomes inteiros.
{
  const longo = "Responsabilidade civil do Estado por atos omissivos e comissivos dos seus agentes públicos no exercício da função";
  const { ctx, p, erros, ids, pedidos } = await sessao({ ia: true, ret: { data: new Date(Date.now() - 3 * DIA).toISOString().slice(0, 10), titulo: "Retificação sem fonte" } });
  await p.evaluate(({ ids, longo }) => { const st = window.app.store; const t = st.get().topicos.find((x) => x.id === ids.a); t.nome = longo; const u = st.get().topicos.find((x) => x.id === ids.b); u.nome = longo + " e da Administração"; st.get().mentorRepetidos = []; st.setConfig({}); st.agendarMentorRelevancia(); }, { ids, longo });
  await estrutura(p, ids.civ);
  await rodadaTerminou(p); await esperar(p, 3500); await rodadaTerminou(p); await esperar(p, 800);
  const ret = await p.evaluate(() => window.app.store.get().mentorRetificacao || null);
  const fx = await faixa(p);
  ok("L2 (auditoria): retificação sem link não vira aviso na faixa", pedidos.includes("retificacao") && ret && ret.achou === false && !fx?.todos.some((t) => /retificação/.test(t)), JSON.stringify({ ret, todos: fx?.todos }));
  const rep = (fx?.todos || []).find((t) => /mesmo assunto/.test(t)) || "";
  ok("V1 (auditoria): o par de repetidos aparece com os nomes inteiros, sem «…»", rep.includes(longo + " e da Administração") && !rep.includes("…"), rep.slice(0, 160));
  ok("Sem erro de página (L2, V1)", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

const f = res.filter((l) => l.startsWith("FALHA")).length;
console.log(`${res.length - f} OK, ${f} FALHA`);
process.exit(f ? 1 : 0);

// Ponta a ponta da Etapa 5: Simulado com «Gerar com IA» de mesmo peso, Estúdio com contexto
// exato (material + tópico sem puxar outros materiais), atalho dentro de «Adicionar questões»
// fechando o modal antes do Estúdio, revisão antes de incluir (gabarito oculto, extras desmarcadas,
// edição, cancelamento sem gravação, confirmação atualizando loteMeta.questoes e cotas, filtros
// incompatíveis, falha de persistência e C/E).
import { abrirPerfil } from "./perfil.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { popular } from "./popular.mjs";

const CANAL = process.env.E2E_CANAL || "msedge";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-sim");
const APP = process.argv[3] || process.env.E2E_APP || "http://localhost:1420";
fs.mkdirSync(OUT, { recursive: true });
const res = [];
const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

const TXT_A = [
  "MATERIAL_A_EXCLUSIVO. A pretensão de reparação civil prescreve em três anos a contar do conhecimento do dano.",
  "A responsabilidade civil objetiva dispensa a demonstração de culpa do agente em atividade de risco.",
  "O inadimplemento absoluto torna a prestação inútil ao credor e autoriza resolução contratual.",
].join(" ");
const TXT_B = "MATERIAL_B_PROIBIDO_NA_IA. O dano moral por abalo de crédito independe de prova específica de prejuízo patrimonial.";

const alts5 = (certa, tag) => [
  { texto: certa, certa: true },
  { texto: `Distrator concreto um (${tag}) com extensão equivalente.`, certa: false },
  { texto: `Distrator concreto dois (${tag}) com extensão equivalente.`, certa: false },
  { texto: `Distrator concreto três (${tag}) com extensão equivalente.`, certa: false },
  { texto: `Distrator concreto quatro (${tag}) com extensão equivalente.`, certa: false },
];
const q1 = { regras: ["A pretensão de reparação civil prescreve em três anos a contar do conhecimento do dano."], trecho: "A pretensão de reparação civil prescreve em três anos a contar do conhecimento do dano.", enunciado: "Qual o prazo prescricional da reparação civil?", alternativas: alts5("A reparação civil prescreve em três anos.", "1"), justificativa: "Prazo de três anos." };
const q2 = { regras: ["A responsabilidade civil objetiva dispensa a demonstração de culpa do agente em atividade de risco."], trecho: "A responsabilidade civil objetiva dispensa a demonstração de culpa do agente em atividade de risco.", enunciado: "Como funciona a responsabilidade objetiva em atividade de risco?", alternativas: alts5("Dispensa a demonstração de culpa do agente.", "2"), justificativa: "Dispensa culpa." };
const q3 = { regras: ["O inadimplemento absoluto torna a prestação inútil ao credor e autoriza resolução contratual."], trecho: "O inadimplemento absoluto torna a prestação inútil ao credor e autoriza resolução contratual.", enunciado: "Qual o efeito do inadimplemento absoluto da obrigação?", alternativas: alts5("Autoriza a resolução contratual por inutilidade.", "3"), justificativa: "Inutilidade da prestação." };

const ce1 = { regras: ["A pretensão de reparação civil prescreve em três anos a contar do conhecimento do dano."], trecho: "A pretensão de reparação civil prescreve em três anos a contar do conhecimento do dano.", afirmacao: "A pretensão de reparação civil prescreve em três anos.", gabarito: "certo", justificativa: "Prazo de três anos." };
const ce2 = { regras: ["A responsabilidade civil objetiva dispensa a demonstração de culpa do agente em atividade de risco."], trecho: "A responsabilidade civil objetiva dispensa a demonstração de culpa do agente em atividade de risco.", afirmacao: "A responsabilidade objetiva exige prova de culpa grave do agente.", gabarito: "errado", justificativa: "Dispensa demonstração de culpa." };

const ctx = await abrirPerfil("sim5-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
const corpos = [];
let modoMock = "normal";
let seq = 0;
await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (u.includes("generativelanguage.googleapis.com")) {
    const corpo = r.request().postData() || "";
    // Onda 2: a revisão da IA que corrige (A REVISAR) substituiu a resolução às cegas; confirma tudo, fora da sequência.
    if (/A REVISAR \(JSON\)/.test(corpo)) {
      let lista = [];
      try { const t = JSON.parse(corpo).contents.flatMap((c) => c.parts.map((x) => x.text || "")).join(""); lista = JSON.parse(t.slice(t.indexOf("A REVISAR (JSON):") + 17).trim()); } catch (_) {}
      return r.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ pareceres: lista.map((x) => ({ idx: x.idx, veredito: "ok", motivo: "confere (simulado)" })) }) }] } }], usageMetadata: { promptTokenCount: 200, candidatesTokenCount: 40 } }),
      });
    }
    corpos.push(corpo);
    seq++;
    const ehCE = /CERTO\/ERRADO/.test(corpo);
    let payload;
    if (ehCE) {
      payload = { itens: [ce1, ce2] };
    } else if (modoMock === "insuficiente") {
      payload = {
        questoes: [{
          ...q1,
          enunciado: `Insuficiente rodada ${seq}: qual o prazo aplicável à reparação civil?`,
          alternativas: alts5(`Prazo específico de três anos na rodada ${seq}.`, `ins-${seq}`),
        }],
      };
    } else if (seq >= 3) {
      payload = {
        questoes: [
          { ...q1, enunciado: `Lote ${seq} A: qual o prazo de prescrição para reparação civil?`, alternativas: alts5(`Prescrição trienal contada da ciência (${seq}).`, `a-${seq}`) },
          { ...q2, enunciado: `Lote ${seq} B: como opera a responsabilidade objetiva em atividade de risco?`, alternativas: alts5(`Independe de prova de culpa do agente (${seq}).`, `b-${seq}`) },
          { ...q3, enunciado: `Lote ${seq} C: qual a consequência jurídica do inadimplemento absoluto?`, alternativas: alts5(`Permite resolução do contrato por inutilidade (${seq}).`, `c-${seq}`) },
        ],
      };
    } else {
      payload = { questoes: [q1, q2, q3] };
    }
    return r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }], usageMetadata: { promptTokenCount: 550, candidatesTokenCount: 280 } }),
    });
  }
  return r.continue();
});

const p = ctx.pages()[0] || await ctx.newPage();
const erros = [];
p.on("pageerror", (e) => erros.push(e.message));

await p.goto(APP, { waitUntil: "networkidle" });
await popular(p);
const ids = await p.evaluate(({ TXT_A, TXT_B }) => {
  const s = window.app.store;
  const st = s.get();
  st.config = { ...(st.config || {}), iaProvider: "gemini", iaKey: "chave-sintetica", iaModelo: "gemini-3.1-flash-lite" };
  st.questoes = [];
  st.tentativas = [];
  const t1 = st.topicos[0];
  const t2 = st.topicos.find((x) => x.disciplinaId !== t1.disciplinaId) || st.topicos[1];
  const docA = s.addDocumento({ titulo: "Apostila A (Filtro)", texto: TXT_A, topicoId: t1.id });
  const docB = s.addDocumento({ titulo: "Apostila B (Outro)", texto: TXT_B, topicoId: t1.id });
  localStorage.removeItem("mentor_estudio_prefs_v1");
  return s.gravarAgora().then(() => ({ docA: docA.id, docB: docB.id, t1: t1.id, d1: t1.disciplinaId, t2: t2.id, d2: t2.disciplinaId }));
}, { TXT_A, TXT_B });
await p.reload({ waitUntil: "networkidle" });

// 1. Estado vazio do Simulado: CTAs únicos no bloco vazio (zero duplicação no cabeçalho) com mesmo peso
await p.evaluate(() => window.app.navigate("simulados"));
await p.waitForSelector(".sim-vazio-acoes");
const vazioCTAs = await p.evaluate(() => ({
  cabAdd: document.querySelectorAll(".sim-setup-head [data-action='toggle-addq']").length,
  cabIA: document.querySelectorAll(".sim-setup-head [data-action='sim-gerar-ia']").length,
  vazioAdd: document.querySelectorAll(".sim-vazio-acoes [data-action='toggle-addq']").length,
  vazioIA: document.querySelectorAll(".sim-vazio-acoes [data-action='sim-gerar-ia']").length,
}));
ok("Estado vazio exibe Adicionar e Gerar com IA apenas uma vez (sem duplicação)",
  vazioCTAs.cabAdd === 0 && vazioCTAs.cabIA === 0 && vazioCTAs.vazioAdd === 1 && vazioCTAs.vazioIA === 1, JSON.stringify(vazioCTAs));

// 2. Atalho dentro de «Adicionar questões» fecha o modal anterior antes de abrir o Estúdio
await p.click(".sim-vazio-acoes [data-action='toggle-addq']");
await p.waitForSelector('[data-action="gerar-escopo"]');
await p.click('[data-action="gerar-escopo"]');
await p.waitForSelector(".est-ajustes");
await p.waitForFunction(() => !document.querySelector("#q-add-texto"));
const aposAtalho = await p.evaluate(() => ({
  modaisAbertos: document.querySelectorAll(".mm-modal").length,
  temAddForm: !!document.querySelector("#q-add-texto"),
  temEstudio: !!document.querySelector(".est-ajustes"),
}));
ok("Atalho Gerar com IA dentro de Adicionar questões fecha modal anterior antes de abrir o Estúdio",
  aposAtalho.modaisAbertos === 1 && !aposAtalho.temAddForm && aposAtalho.temEstudio, JSON.stringify(aposAtalho));
await p.keyboard.press("Escape");
await p.waitForTimeout(100);

// 3. Setup preenchido + filtro material + tópico (com 2 materiais ligados ao mesmo tópico)
await p.evaluate(({ docA, t1 }) => {
  const s = window.app.store;
  s.addQuestao({
    topicoId: t1,
    enunciado: "Questão existente da Apostila A",
    alternativas: ["Correta existente", "Errada um", "Errada dois", "Errada três"],
    gabarito: 0,
    selo: "manual",
    fonte: { tipo: "documento", id: docA, titulo: "Apostila A (Filtro)" },
  });
  return s.gravarAgora();
}, ids);
await p.evaluate(() => window.app.refresh());
// F74 E6: a tabela abre pelo cartão «Personalizado».
if (await p.locator('[data-action="sim-personalizar"][aria-expanded="false"]').count()) { await p.click('[data-action="sim-personalizar"]'); await p.waitForTimeout(400); }
await p.waitForSelector(".sim-setup-acoes");

// Filtrar por Material A + Tópico t1 (campos do app, F74 E6)
await p.evaluate(() => { const d = document.querySelector(".sim-filtros"); if (d) d.open = true; });
await p.click('.campo-escolha[data-action="sim-material"]');
await p.click(`.mm-overlay button[data-v="${ids.docA}"], .modal-overlay button[data-v="${ids.docA}"]`);
await p.waitForSelector('.campo-escolha[data-action="sim-mat-topico"]');
await p.click('.campo-escolha[data-action="sim-mat-topico"]');
await p.click(`.mm-overlay button[data-v="${ids.t1}"], .modal-overlay button[data-v="${ids.t1}"]`);
await p.waitForTimeout(400);

await p.click('.sim-setup-acoes [data-action="sim-gerar-ia"]');
await p.waitForSelector(".est-ajustes");
await p.click('[data-se="ajustar"]');
const ctxEstudio = await p.evaluate(() => ({
  modoMaterialAtivo: !!document.querySelector('[data-se="modo"][data-v="material"].on'),
  matTexto: document.querySelector("#escopo-mat-btn")?.textContent.trim() || "",
  tipoTravado: document.querySelectorAll('[data-se="tipoq"]').length === 0,
}));
ok("Estúdio herda material + tópico no modo Um material (sem abrir Várias fontes) e trava formato MC",
  ctxEstudio.modoMaterialAtivo && /Apostila A/.test(ctxEstudio.matTexto) && ctxEstudio.tipoTravado, JSON.stringify(ctxEstudio));

// Gerar 2 questões (mock retorna 3: 2 principais + 1 extra) -> volta ao Simulado em revisão
await p.fill('[data-se="n"]', "2");
await p.dispatchEvent('[data-se="n"]', "input");
await p.click('[data-se="gerar"]');
await p.waitForSelector('[data-action="sim-rev-confirmar"]');

const revInfo = await p.evaluate(() => ({
  rota: window.app.currentRoute || document.querySelector(".nav-item.active")?.dataset.route || "",
  qtdBanco: window.app.store.get().questoes.length,
  gabaritoVisivelAntes: document.querySelectorAll(".pv-alts .is-certa").length,
  botoesEspiar: document.querySelectorAll('[data-action="pv-espiar"]').length,
  itensTotal: document.querySelectorAll(".pv-item").length,
  extrasDesmarcadas: [...document.querySelectorAll(".pv-item")].filter((el) => /extra/.test(el.textContent) && el.querySelector('[data-action="pv-incluir"]')?.getAttribute("aria-checked") === "false").length,
  payloadTemB: false,
}));
ok("Payload enviado à IA contém apenas Material A e não inclui Material B ligado ao mesmo tópico",
  corpos.length >= 1 && /MATERIAL_A_EXCLUSIVO/.test(corpos[corpos.length - 1]) && !/MATERIAL_B_PROIBIDO_NA_IA/.test(corpos[corpos.length - 1]));
ok("Volta ao Simulado em revisão sem gravar nada ainda, com gabarito oculto e extra desmarcada",
  revInfo.qtdBanco === 1 && revInfo.gabaritoVisivelAntes === 0 && revInfo.botoesEspiar === 3 && revInfo.itensTotal === 3 && revInfo.extrasDesmarcadas === 1,
  JSON.stringify(revInfo));

// Revelar gabarito de 1 questão para confirmar toggle
await p.locator('[data-action="pv-espiar"]').first().click();
const gabaritoRevelado = await p.evaluate(() => document.querySelectorAll(".pv-alts .is-certa").length);
ok("Clicar em «Ver alternativas e gabarito» revela o gabarito sob demanda", gabaritoRevelado === 1);

// 4. Cancelar revisão grava 0 questões e mantém simulado intacto
await p.click('[data-action="sim-rev-cancelar"]');
await p.waitForFunction(() => !document.querySelector('[data-action="sim-rev-confirmar"]'));
const aposCanc = await p.evaluate(() => ({
  qtdBanco: window.app.store.get().questoes.length,
  cotas: [...document.querySelectorAll(".sim-cota")].map((x) => Number(x.value)),
}));
ok("Cancelar revisão não grava questões nem altera cotas do simulado", aposCanc.qtdBanco === 1 && aposCanc.cotas.every((v) => v === 0), JSON.stringify(aposCanc));

// 5. Gerar novamente, desmarcar 1 principal, marcar 1 extra, testar falha de persistência e depois confirmar!
await p.click('.sim-setup-acoes [data-action="sim-gerar-ia"]');
await p.waitForSelector(".est-ajustes");
await p.click('[data-se="gerar"]');
await p.waitForSelector('[data-action="sim-rev-confirmar"]');

// Desmarcar item 0 (principal), editar enunciado do item 1 e marcar item 2 (extra) -> 2 selecionadas (1 principal editada + 1 extra)
await p.locator('.pv-item [data-action="pv-incluir"]').nth(0).click();
await p.locator('.pv-item[data-i="1"] [data-action="pv-editar"]').click();
await p.fill('.pv-editor [data-k="enunciado"]', "Questão editada na revisão do simulado");
await p.click('[data-action="pv-concluir"]');
await p.locator('.pv-item [data-action="pv-incluir"]').nth(2).click();

// Simular falha de gravarAgora() -> revisão permanece aberta e banco/simulado inalterados
await p.evaluate(() => {
  window.__origGravar = window.app.store.gravarAgora.bind(window.app.store);
  window.app.store.gravarAgora = async () => false;
});
await p.click('[data-action="sim-rev-confirmar"]');
await p.waitForTimeout(250);
const aposFalha = await p.evaluate(() => ({
  revisaoAberta: !!document.querySelector('[data-action="sim-rev-confirmar"]'),
  qtdBanco: window.app.store.get().questoes.length,
}));
ok("Falha de persistência mantém revisão aberta e banco intacto", aposFalha.revisaoAberta && aposFalha.qtdBanco === 1, JSON.stringify(aposFalha));

// Restaurar gravarAgora() e confirmar -> grava as 2 escolhidas vinculadas ao tópico t1 e atualiza cotas!
await p.evaluate(() => { window.app.store.gravarAgora = window.__origGravar; });
await p.click('[data-action="sim-rev-confirmar"]');
await p.waitForFunction(() => !document.querySelector('[data-action="sim-rev-confirmar"]'));

const aposConf = await p.evaluate(({ t1, d1 }) => {
  const qsGer = window.app.store.get().questoes.filter((q) => q.geracao);
  const cotaD1 = Number(document.querySelector(`.sim-cota[data-disc="${d1}"]`)?.value || 0);
  return {
    qtdGer: qsGer.length,
    todasNoT1: qsGer.every((q) => q.topicoId === t1 && q.disciplinaId === d1),
    temEditada: qsGer.some((q) => q.enunciado === "Questão editada na revisão do simulado"),
    loteQ: qsGer[0]?.geracao?.lote?.questoes,
    lotePed: qsGer[0]?.geracao?.lote?.pedidas,
    cotaD1,
  };
}, ids);
ok("Confirmar revisão grava só as 2 escolhidas (com edição e extra) vinculadas ao tópico filtrado, atualiza loteMeta.questoes e soma cota",
  aposConf.qtdGer === 2 && aposConf.todasNoT1 && aposConf.temEditada && aposConf.loteQ === 2 && aposConf.lotePed === 2 && aposConf.cotaD1 === 2,
  JSON.stringify(aposConf));

// 5b. Validações diretas no store real: adiarGravacao (sem tocar banco/extrasPorLote) e idempotência concorrente
const storeChecks = await p.evaluate(async ({ docA, t1 }) => {
  const s = window.app.store;
  const st = s.get();
  const qtdAntes = st.questoes.length;
  const modAntes = st.modificadoEm;
  const loteId = s.iniciarLoteGeracao("teste-adiar");
  const rOk = await s.gerarQuestoesDeEscopo({ texto: st.documentos.find((d) => d.id === docA).texto, docIds: [docA], topicoId: t1, contexto: "Civil", modo: "material", fonte: { tipo: "documento", id: docA, titulo: "Apostila A" } }, 2, "medio", { adiarGravacao: true, estilo: "narrativo_5", modalidades: ["lei_seca"] });
  s.encerrarLoteGeracao();
  const semEfeito = st.questoes.length === qtdAntes && st.modificadoEm === modAntes && s.extrasDoLote(loteId).length === 0;

  // Idempotência concorrente em confirmarQuestoesRevisadas
  const origG = s.gravarAgora.bind(s);
  let liberar = () => {};
  s.gravarAgora = () => new Promise((res) => { liberar = () => res(true); });
  const cand = { id: "q_idemp_sim", enunciado: "Questão idempotência simulado", alternativas: ["Certa", "Errada 1", "Errada 2", "Errada 3"], gabarito: 0, topicoId: t1 };
  const p1 = s.confirmarQuestoesRevisadas([cand, cand], { formato: "mc", loteMeta: { pedidas: 3, questoes: 3 } });
  const p2 = s.confirmarQuestoesRevisadas([cand], { formato: "mc" });
  await Promise.resolve();
  liberar();
  const [c1, c2] = await Promise.all([p1, p2]);
  s.gravarAgora = origG;
  const gravouSo1 = st.questoes.filter((x) => x.id === "q_idemp_sim").length === 1;
  return { adiado: !!rOk.adiado, semEfeito, c1Ok: c1.ok && c1.gravadas.length === 1 && c1.loteMeta.questoes === 1 && c1.loteMeta.pedidas === 3, c2Bloq: !c2.ok && !!c2.ocupado, gravouSo1 };
}, ids);
ok("store: adiarGravacao não altera state/modificadoEm/extrasPorLote e confirmarQuestoesRevisadas é idempotente",
  storeChecks.adiado && storeChecks.semEfeito && storeChecks.c1Ok && storeChecks.c2Bloq && storeChecks.gravouSo1,
  JSON.stringify(storeChecks));

// 5c. Insuficiência com adiarGravacao: janela de decisão aparece, «Manter» devolve revisão sem gravar nada ainda
modoMock = "insuficiente";
const qtdAntesInsuf = await p.evaluate(() => window.app.store.get().questoes.length);
await p.click('.sim-setup-acoes [data-action="sim-gerar-ia"]');
await p.waitForSelector(".est-ajustes");
await p.click('[data-se="ajustar"]');
await p.fill('[data-se="n"]', "3");
await p.dispatchEvent('[data-se="n"]', "input");
await p.click('[data-se="gerar"]');
await p.waitForSelector(".modal-overlay [data-v='criar']");
await p.click(".modal-overlay [data-v='criar']");
await p.waitForSelector('[data-action="sim-rev-confirmar"]');
const insufInfo = await p.evaluate((antes) => ({
  qtdBancoIgual: window.app.store.get().questoes.length === antes,
  itensRevisao: document.querySelectorAll(".pv-item").length,
}), qtdAntesInsuf);
await p.click('[data-action="sim-rev-cancelar"]');
await p.waitForFunction(() => !document.querySelector('[data-action="sim-rev-confirmar"]'));
modoMock = "normal";
ok("Insuficiência no fluxo adiado passa pela janela de decisão e abre revisão sem gravar automaticamente",
  insufInfo.qtdBancoIgual && insufInfo.itensRevisao >= 1, JSON.stringify(insufInfo));

// 6. C/E no Simulado: alternar para aba Certo / errado, gerar 2 itens, revisar com gabarito oculto e confirmar!
await p.click('[data-fmt="ce"]');
await p.waitForSelector(".sim-vazio-acoes");
await p.click('.sim-vazio-acoes [data-action="sim-gerar-ia"]');
await p.waitForSelector(".est-ajustes");
await p.click("#escopo-mat-btn");
await p.waitForSelector(".escolha-item");
await p.locator(".escolha-item", { hasText: "Apostila A" }).first().click();
await p.click('[data-se="ajustar"]');
const ceTravado = await p.evaluate(() => document.querySelectorAll('[data-se="tipoq"]').length === 0);
await p.fill('[data-se="n"]', "2");
await p.dispatchEvent('[data-se="n"]', "input");
await p.click('[data-se="gerar"]');
await p.waitForSelector('[data-action="sim-rev-confirmar"]');
const ceRev = await p.evaluate(() => ({
  gabVisivel: document.querySelectorAll(".pv-gab-ce").length,
  itens: document.querySelectorAll(".pv-item").length,
}));
await p.click('[data-action="sim-rev-confirmar"]');
await p.waitForFunction(() => !document.querySelector('[data-action="sim-rev-confirmar"]'));
const aposCE = await p.evaluate(({ d1 }) => ({
  qtdCE: window.app.store.get().questoes.filter((q) => q.formato === "ce").length,
  cotaCE: Number(document.querySelector(`.sim-cota[data-disc="${d1}"]`)?.value || 0),
}), ids);
ok("Simulado C/E trava formato, abre revisão com gabarito oculto e inclui itens nas cotas C/E",
  ceTravado && ceRev.gabVisivel === 0 && ceRev.itens === 2 && aposCE.qtdCE === 2 && aposCE.cotaCE === 2,
  JSON.stringify({ ceTravado, ceRev, aposCE }));

ok("sem erro de JavaScript", erros.length === 0, erros.join(" | "));
await ctx.close();

const falhas = res.filter((x) => x.startsWith("FALHA"));
console.log(`\n${res.length - falhas.length} OK, ${falhas.length} FALHA`);
if (falhas.length) process.exit(1);

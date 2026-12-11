// Ponta a ponta da Etapa 4: modalidades (Mista padrão recolhido, Jurisprudencial indisponível sem
// troca silenciosa), estilo genérico local (Preferência B + D5) e ciclo completo de 5 alternativas
// (gerar -> incluir extra -> exibir A-E -> responder E -> editar mantendo 5 alt. -> recarregar).
import { abrirPerfil } from "./perfil.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { popular } from "./popular.mjs";

const CANAL = process.env.E2E_CANAL || "msedge";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-mod");
const APP = process.argv[3] || process.env.E2E_APP || "http://localhost:1420";
fs.mkdirSync(OUT, { recursive: true });
const res = [];
const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

const T_LEI = [
  "A pretensão de reparação civil prescreve em três anos a contar do conhecimento do dano.",
  "A responsabilidade civil objetiva dispensa a demonstração de culpa do agente em atividade de risco.",
  "O inadimplemento absoluto torna a prestação inútil ao credor e autoriza resolução contratual.",
].join(" ");

const T_JURIS = [
  T_LEI,
  "Segundo a Súmula 479 do STJ, as instituições financeiras respondem objetivamente pelos danos gerados por fortuito interno em operações bancárias.",
].join(" ");

const alts5 = (certa, tag) => [
  { texto: certa, certa: true },
  { texto: `Distrator concreto um (${tag}) com extensão equilibrada.`, certa: false },
  { texto: `Distrator concreto dois (${tag}) com extensão equilibrada.`, certa: false },
  { texto: `Distrator concreto três (${tag}) com extensão equilibrada.`, certa: false },
  { texto: `Distrator concreto quatro (${tag}) com extensão equilibrada.`, certa: false },
];

const q5_1 = {
  regras: ["A pretensão de reparação civil prescreve em três anos a contar do conhecimento do dano."],
  trecho: "A pretensão de reparação civil prescreve em três anos a contar do conhecimento do dano.",
  enunciado: "Em ação indenizatória por dano material, qual o prazo prescricional aplicável?",
  alternativas: alts5("A pretensão de reparação civil prescreve em três anos.", "q1"),
  justificativa: "A reparação civil prescreve em três anos.",
};
const q5_2 = {
  regras: ["A responsabilidade civil objetiva dispensa a demonstração de culpa do agente em atividade de risco."],
  trecho: "A responsabilidade civil objetiva dispensa a demonstração de culpa do agente em atividade de risco.",
  enunciado: "Quando a atividade normalmente desenvolvida implica risco, como se dá a responsabilidade?",
  alternativas: alts5("É objetiva e dispensa a demonstração de culpa do agente.", "q2"),
  justificativa: "Na responsabilidade objetiva não se exige prova de culpa.",
};
const q5_3 = {
  regras: ["O inadimplemento absoluto torna a prestação inútil ao credor e autoriza resolução contratual."],
  trecho: "O inadimplemento absoluto torna a prestação inútil ao credor e autoriza resolução contratual.",
  enunciado: "Qual consequência jurídica decorre do inadimplemento absoluto da obrigação?",
  alternativas: alts5("Autoriza a resolução contratual por inutilidade da prestação.", "q3"),
  justificativa: "A inutilidade da prestação caracteriza inadimplemento absoluto.",
};

const ctx = await abrirPerfil("mb-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
const corpos = [];
await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (u.includes("generativelanguage.googleapis.com")) {
    const corpo = r.request().postData() || "";
    corpos.push(corpo);
    const pede4 = /"alternativas":\{"type":"ARRAY","minItems":4,"maxItems":4/.test(corpo);
    const ajustar = (q) => (pede4 ? { ...q, alternativas: q.alternativas.slice(0, 4) } : q);
    const payload = { questoes: [ajustar(q5_1), ajustar(q5_2), ajustar(q5_3)] };
    return r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }], usageMetadata: { promptTokenCount: 600, candidatesTokenCount: 300 } }),
    });
  }
  return r.continue();
});

const p = ctx.pages()[0] || await ctx.newPage();
const erros = [];
p.on("pageerror", (e) => erros.push(e.message));

await p.goto(APP, { waitUntil: "networkidle" });
await popular(p);
await p.evaluate(({ T_LEI, T_JURIS }) => {
  const s = window.app.store;
  const st = s.get();
  st.concurso = { ...(st.concurso || {}), cargo: "Juiz Estadual", banca: "VUNESP" };
  st.config = { ...(st.config || {}), iaProvider: "gemini", iaKey: "chave-sintetica", iaModelo: "gemini-3.1-flash-lite" };
  const top = st.topicos[0];
  s.addDocumento({ titulo: "Apostila Lei Pura", texto: T_LEI, topicoId: top ? top.id : null });
  s.addDocumento({ titulo: "Apostila Com Súmula", texto: T_JURIS, topicoId: top ? top.id : null });
  localStorage.removeItem("mentor_estudio_prefs_v1");
  return s.gravarAgora();
}, { T_LEI, T_JURIS });
await p.reload({ waitUntil: "networkidle" });

// 1. Abrir Estúdio a partir da tela de Prática — ajustes recolhidos no padrão (Mista + Geral)
await p.evaluate(() => window.app.navigate("pratica"));
await p.waitForSelector('button:has-text("Gerar com IA")');
await p.click('button:has-text("Gerar com IA")');
await p.waitForSelector(".est-ajustes");

const estadoRecolhido = await p.evaluate(() => {
  const pills = [...document.querySelectorAll(".est-aj-pill")].map((x) => x.textContent.trim());
  const painel = document.querySelector(".est-aj-painel");
  return { pills, oculto: painel ? painel.hidden : null };
});
ok("Estúdio abre recolhido no padrão (Mista + Narrativo 5 opções) sem pílula redundante", estadoRecolhido.oculto === true && estadoRecolhido.pills.length === 3 && !estadoRecolhido.pills.some((x) => /Mista|Narrativo|Geral/.test(x)), JSON.stringify(estadoRecolhido));

// Helper para escolher um material pelo campo real do Estúdio (#escopo-mat-btn -> escolherMaterial).
const escolherDoc = async (titulo) => {
  await p.click("#escopo-mat-btn");
  await p.waitForSelector(".escolha-item");
  await p.locator(".escolha-item", { hasText: titulo }).first().click();
  await p.waitForTimeout(100);
};

// Selecionar "Apostila Lei Pura" (sem jurisprudência) e abrir Ajustar
await escolherDoc("Apostila Lei Pura");
await p.click('[data-se="ajustar"]');
await p.waitForSelector('[data-se="modalidade"]');

const uiAjustar = await p.evaluate(() => {
  const mods = [...document.querySelectorAll('[data-se="modalidade"]')].map((b) => ({ v: b.dataset.v, on: b.classList.contains("on"), dis: b.disabled }));
  const ests = [...document.querySelectorAll('[data-se="estilo-q"]')].map((b) => ({ v: b.dataset.v, txt: b.textContent.trim(), on: b.classList.contains("on") }));
  const nota = document.querySelector(".est-estilo-nota")?.textContent.trim() || "";
  return { mods, ests, nota };
});
ok("Modalidade Mista ativa por padrão e Jurisprudencial desabilitada sem jurisprudência",
  uiAjustar.mods.find((m) => m.v === "mista")?.on === true && uiAjustar.mods.find((m) => m.v === "jurisprudencial")?.dis === true,
  JSON.stringify(uiAjustar.mods));
ok("Sem preferência salva, Narrativo (5 opções) vem ativo por padrão e sugestão local (Direto) não substitui automaticamente",
  uiAjustar.ests.length === 5
  && uiAjustar.ests.find((e) => e.v === "narrativo_5")?.on === true
  && uiAjustar.ests.every((e) => !/FGV|VUNESP|Cebraspe|FCC/i.test(e.txt))
  && /Sugestão para o seu concurso: Direto \(4 opções\)/.test(uiAjustar.nota) && !/VUNESP/.test(uiAjustar.nota),
  JSON.stringify({ ativo: uiAjustar.ests.find((e) => e.on)?.v, nota: uiAjustar.nota }));

// Clicar em Aplicar na sugestão local aplica Direto (4 opções) e exibe pílula; voltar a Narrativo oculta a pílula
await p.click('[data-se="estilo-sug"]');
const aposSug = await p.evaluate(() => ({
  ativo: document.querySelector('[data-se="estilo-q"].on')?.dataset.v,
  pills: [...document.querySelectorAll(".est-aj-pill")].map((x) => x.textContent.trim()),
}));
ok("Sugestão local é aplicável via clique e exibe pílula por diferir do padrão",
  aposSug.ativo === "direto_4" && aposSug.pills.includes("Direto (4 opções)"), JSON.stringify(aposSug));
await p.click('[data-se="estilo-q"][data-v="narrativo_5"]');
const voltouPadrao = await p.evaluate(() => [...document.querySelectorAll(".est-aj-pill")].map((x) => x.textContent.trim()));
ok("Voltar para Narrativo (5 opções) oculta a pílula de estilo", !voltouPadrao.some((x) => /Narrativo|Direto/.test(x)), JSON.stringify(voltouPadrao));

// 2. Trocar para "Apostila Com Súmula" -> Jurisprudencial habilita; marcar Jurisprudencial e voltar para "Apostila Lei Pura" -> bloqueia sem troca silenciosa!
await escolherDoc("Apostila Com Súmula");
await p.waitForFunction(() => !document.querySelector('[data-se="modalidade"][data-v="jurisprudencial"]')?.disabled);
await p.click('[data-se="modalidade"][data-v="jurisprudencial"]');
await escolherDoc("Apostila Lei Pura");

const bloqJuris = await p.evaluate(() => ({
  aviso: document.querySelector(".est-aviso-mod.is-bloq")?.textContent.trim() || "",
  gerarDis: !!document.querySelector('[data-se="gerar"]')?.disabled,
  mistaOn: !!document.querySelector('[data-se="modalidade"][data-v="mista"]')?.classList.contains("on"),
}));
ok("Jurisprudencial única indisponível bloqueia Gerar e avisa sem trocar silenciosamente para Mista",
  bloqJuris.gerarDis && !bloqJuris.mistaOn && /não está disponível/.test(bloqJuris.aviso),
  JSON.stringify(bloqJuris));

// Seleção múltipla (Caso prático + Jurisprudencial): mantém Gerar habilitado e avisa que Jurisprudencial foi retirada
await p.click('[data-se="modalidade"][data-v="caso"]');
const multJuris = await p.evaluate(() => ({
  aviso: document.querySelector(".est-aviso-mod")?.textContent.trim() || "",
  gerarDis: !!document.querySelector('[data-se="gerar"]')?.disabled,
}));
ok("Seleção múltipla com Jurisprudencial indisponível libera Gerar e avisa retirada parcial",
  !multJuris.gerarDis && /foi retirada/.test(multJuris.aviso) && /Caso prático/.test(multJuris.aviso),
  JSON.stringify(multJuris));

// 3. Gerar com padrão Narrativo (5 opções), n=2, modalidade Caso prático + Conceitual
await p.click('[data-se="modalidade"][data-v="jurisprudencial"]'); // desmarca jurisprudencial
await p.click('[data-se="modalidade"][data-v="conceitual"]');
await p.fill('[data-se="n"]', "2");
await p.dispatchEvent('[data-se="n"]', "input");
await p.click('[data-se="gerar"]');

await p.waitForSelector(".lote-banner");
await p.waitForSelector('[data-action="lote-incluir-extras"]');

ok("Payload enviado à IA pede 5 alternativas e não contém nome da banca (D5)",
  corpos.length === 1 && /"minItems":5,"maxItems":5/.test(corpos[0]) && !/FGV|Cebraspe|VUNESP|\bFCC\b/i.test(corpos[0]),
  `chamadas=${corpos.length}`);

// Incluir o extra (+1 extra de 5 alt.)
await p.click('[data-action="lote-incluir-extras"]');
await p.waitForFunction(() => !document.querySelector('[data-action="lote-incluir-extras"]'));

const aposExtras = await p.evaluate(() => {
  const qs = window.app.store.get().questoes.filter((q) => q.geracao && q.geracao.estiloAplicado === "narrativo_5");
  const letras = [...document.querySelectorAll(".card.questao")[0].querySelectorAll(".alt-letra")].map((x) => x.textContent.trim());
  return {
    qtd: qs.length,
    todas5: qs.every((q) => q.alternativas.length === 5),
    semBanca: qs.every((q) => !q.banca),
    comMod: qs.every((q) => !!q.geracao.modalidadePedido),
    letras,
    id0: qs[0]?.id,
  };
});
ok("Geração + inclusão de extra grava 3 questões de 5 alternativas (A–E), sem banca e com metadados",
  aposExtras.qtd === 3 && aposExtras.todas5 && aposExtras.semBanca && aposExtras.comMod && aposExtras.letras.join(",") === "A),B),C),D),E)",
  JSON.stringify(aposExtras));

// Responder alternativa E) (índice 4) na primeira questão
await p.click(`.card.questao .alt-btn[data-q="${aposExtras.id0}"][data-i="4"]`);
await p.waitForFunction((id) => {
  const t = window.app.store.get().tentativas;
  return t.some((x) => x.questaoId === id && x.escolha === 4);
}, aposExtras.id0);
ok("Responder alternativa E) (índice 4) registra tentativa corretamente", true);

// Editar a questão mantendo 5 alternativas e alterando gabarito para 5 (E)
await p.click(`[data-action="editar"][data-q="${aposExtras.id0}"]`);
await p.waitForSelector("#qe-alts");
const editInfo = await p.evaluate(() => ({
  rows: document.querySelector("#qe-alts")?.getAttribute("rows"),
  max: document.querySelector("#qe-gab")?.getAttribute("max"),
  linhas: document.querySelector("#qe-alts")?.value.split(/\r?\n/).length,
}));
ok("Modal de edição mostra 5 linhas e max=5 no gabarito", editInfo.rows === "5" && editInfo.max === "5" && editInfo.linhas === 5, JSON.stringify(editInfo));
await p.fill("#qe-gab", "5");
await p.click('[data-action="salvar-edicao"]');
await p.waitForFunction(() => !document.querySelector("#qe-alts"));
await p.evaluate(() => window.app.store.gravarAgora());

// Recarregar o app e confirmar persistência real de 5 alternativas e gabarito=4 (5ª opção)
await p.reload({ waitUntil: "networkidle" });
const persistido = await p.evaluate((id) => {
  const q = window.app.store.get().questoes.find((x) => x.id === id);
  return q ? { nAlts: q.alternativas.length, gab: q.gabarito, estilo: q.geracao?.estiloAplicado, mod: q.geracao?.modalidadePedido, banca: q.banca } : null;
}, aposExtras.id0);
ok("Após recarregar, questão preserva 5 alternativas, gabarito=4 (E), estilo e modalidade sem banca",
  persistido && persistido.nAlts === 5 && persistido.gab === 4 && persistido.estilo === "narrativo_5" && !!persistido.mod && !persistido.banca,
  JSON.stringify(persistido));

// 3b. Escolher Geral (4 opções): exibe pílula, envia esquema de 4 alternativas e preserva preferência salva ao reabrir
await p.evaluate(() => {
  // Limpa questões geradas para não cair em repetição no teste de 4 alternativas
  const s = window.app.store;
  const st = s.get();
  st.questoes = st.questoes.filter((q) => !q.geracao);
  return s.gravarAgora();
});
await p.evaluate(() => window.app.navigate("pratica"));
await p.waitForSelector('button:has-text("Gerar com IA")');
await p.click('button:has-text("Gerar com IA")');
await p.waitForSelector(".est-ajustes");
await escolherDoc("Apostila Lei Pura");
await p.click('[data-se="ajustar"]');
await p.click('[data-se="estilo-q"][data-v="geral"]');
const pillsGeral = await p.evaluate(() => [...document.querySelectorAll(".est-aj-pill")].map((x) => x.textContent.trim()));
ok("Escolher Geral (4 opções) exibe a pílula na linha resumo", pillsGeral.includes("Geral (4 opções)"), JSON.stringify(pillsGeral));
await p.fill('[data-se="n"]', "1");
await p.dispatchEvent('[data-se="n"]', "input");
const nCorposAntes = corpos.length;
await p.click('[data-se="gerar"]');
await p.waitForSelector(".lote-banner");
const corpo4 = corpos[nCorposAntes] || "";
ok("Escolher Geral envia esquema de 4 alternativas (sem nome de banca)",
  /"alternativas":\{"type":"ARRAY","minItems":4,"maxItems":4/.test(corpo4) && !/VUNESP|FGV|Cebraspe|\bFCC\b/i.test(corpo4),
  `chamadas=${corpos.length}`);

// Reabrir Estúdio e confirmar que a preferência salva "geral" é preservada (não volta para narrativo_5)
await p.click('button:has-text("Gerar com IA")');
await p.waitForSelector(".est-ajustes");
const prefPreservada = await p.evaluate(() => ({
  pills: [...document.querySelectorAll(".est-aj-pill")].map((x) => x.textContent.trim()),
  salvo: JSON.parse(localStorage.getItem("mentor_estudio_prefs_v1") || "{}")?.questoes?.estilo,
}));
ok("Preferência salva (geral) é preservada ao reabrir o Estúdio",
  prefPreservada.salvo === "geral" && prefPreservada.pills.includes("Geral (4 opções)"), JSON.stringify(prefPreservada));
await p.keyboard.press("Escape");
await p.waitForTimeout(100);

// 4. Mobile 390x844: abrir Ajustar, rolar até Estilo e Gerar e confirmar que são visíveis e clicáveis sem sobreposição
await p.setViewportSize({ width: 390, height: 844 });
await p.evaluate(() => window.app.navigate("pratica"));
await p.waitForSelector('button:has-text("Gerar com IA")');
await p.click('button:has-text("Gerar com IA")');
await p.waitForSelector(".est-ajustes");
await escolherDoc("Apostila Lei Pura");
await p.click('[data-se="ajustar"]');
await p.waitForSelector('[data-se="estilo-q"]');

const mobScroll = await p.evaluate(() => {
  const t = document.querySelector("#toasts");
  if (t) t.innerHTML = "";
  const estBtn = document.querySelector('[data-se="estilo-q"][data-v="conciso_5"]');
  const gerBtn = document.querySelector('[data-se="gerar"]');
  if (gerBtn) gerBtn.scrollIntoView({ block: "end" });
  const hit = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const topo = document.elementFromPoint(cx, cy);
    return r.top >= 0 && r.bottom <= window.innerHeight && (topo === el || el.contains(topo));
  };
  return { estVisivel: hit(estBtn), gerVisivel: hit(gerBtn) };
});
ok("Mobile 390x844 com Ajustar aberto: rolar expõe Estilo e Gerar clicáveis sem sobreposição",
  mobScroll.estVisivel && mobScroll.gerVisivel, JSON.stringify(mobScroll));
await p.click('[data-se="estilo-q"][data-v="conciso_5"]');
const mobEstOn = await p.evaluate(() => !!document.querySelector('[data-se="estilo-q"][data-v="conciso_5"]')?.classList.contains("on"));
ok("Mobile 390x844: clique em Estilo após rolagem altera seleção corretamente", mobEstOn);

ok("sem erro de JavaScript", erros.length === 0, erros.join(" | "));
await ctx.close();

const falhas = res.filter((x) => x.startsWith("FALHA"));
console.log(`\n${res.length - falhas.length} OK, ${falhas.length} FALHA`);
if (falhas.length) process.exit(1);

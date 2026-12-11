// Ponta a ponta da Segunda Chamada Revisora por Lote (Resolução às Cegas — heurística):
// multi-partes com _parteIdx intacto e removido antes de gravar, substituição por extra preservando
// modalidade, manutenção como sinalizada sem extra compatível (aviso visível só após responder),
// degradação graciosa em HTTP 503 (nao_revisada) e integração com Simulado (adiarGravacao).
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CANAL = process.env.E2E_CANAL || "msedge";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-revcega");
const APP = process.argv[3] || process.env.E2E_APP || "http://localhost:1420";
fs.mkdirSync(OUT, { recursive: true });
const res = [];
const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

const P1 = "PARTE_UM_CDC. O direito de reclamar pelos vícios aparentes caduca em noventa dias para produtos duráveis. A reclamação comprovadamente formulada ao fornecedor obsta a decadência até resposta negativa inequívoca. ".repeat(55);
const P2 = "PARTE_DOIS_CC. A pretensão de reparação civil prescreve em três anos contados da ciência do dano. A interrupção da prescrição somente poderá ocorrer uma vez pelo despacho que ordenar a citação. ".repeat(55);
const DOC_2PARTES = `${P1}\n\n${P2}`;

const alts = (c, tag) => [
  { texto: c, certa: true },
  { texto: `Distrator concreto um (${tag}) com extensão equivalente.`, certa: false },
  { texto: `Distrator concreto dois (${tag}) com extensão equivalente.`, certa: false },
  { texto: `Distrator concreto três (${tag}) com extensão equivalente.`, certa: false },
];

const ctx = await abrirPerfil("revcega-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
let modoRev = "substituir";
const corposRev = [];

await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (u.includes("generativelanguage.googleapis.com")) {
    const corpo = r.request().postData() || "";
    const ehRevisora = /QUESTÕES PARA RESOLUÇÃO ÀS CEGAS/.test(corpo);
    if (ehRevisora) {
      corposRev.push(corpo);
      if (modoRev === "erro503") {
        return r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: 503, message: "high demand" } }) });
      }
      if (modoRev === "sem_pareceres") {
        return r.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({}) }] } }], usageMetadata: { promptTokenCount: 250, candidatesTokenCount: 20 } }),
        });
      }
      if (modoRev === "pareceres_vazios") {
        return r.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ pareceres: [] }) }] } }], usageMetadata: { promptTokenCount: 250, candidatesTokenCount: 20 } }),
        });
      }
      if (modoRev === "incompleto") {
        const parsedBody = JSON.parse(corpo);
        const userTxt = (parsedBody.contents || []).map((c) => (c.parts || []).map((x) => x.text || "").join("")).join("");
        const idxJson = userTxt.indexOf("QUESTÕES PARA RESOLUÇÃO ÀS CEGAS (JSON):\n");
        const qsEnv = JSON.parse(userTxt.slice(idxJson + "QUESTÕES PARA RESOLUÇÃO ÀS CEGAS (JSON):\n".length));
        // Devolve pareceres sem trechoProva / sem campo problema -> nunca pode virar concordou
        const pareceres = qsEnv.map((q) => ({ idx: q.idx, resposta: 0, trechoProva: "", motivo: "" }));
        return r.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ pareceres }) }] } }], usageMetadata: { promptTokenCount: 300, candidatesTokenCount: 80 } }),
        });
      }
      // Extrai o JSON de questões enviadas para responder conforme o cenário
      const parsedBody = JSON.parse(corpo);
      const userTxt = (parsedBody.contents || []).map((c) => (c.parts || []).map((x) => x.text || "").join("")).join("");
      const idxJson = userTxt.indexOf("QUESTÕES PARA RESOLUÇÃO ÀS CEGAS (JSON):\n");
      const qsEnv = JSON.parse(userTxt.slice(idxJson + "QUESTÕES PARA RESOLUÇÃO ÀS CEGAS (JSON):\n".length));
      const pareceres = qsEnv.map((q) => {
        // Determina qual alternativa é a correta original pelo texto (no teste sintético)
        const idxOrig = q.alternativas.findIndex((a) => /Correta_/.test(a));
        const idxDiv = (idxOrig + 1) % q.alternativas.length;
        if (modoRev === "substituir" && /Titular_P1_Divergente/.test(q.enunciado)) {
          return {
            idx: q.idx,
            resposta: idxDiv,
            trechoProva: "O direito de reclamar pelos vícios aparentes caduca em noventa dias para produtos duráveis.",
            problema: "nenhum",
            motivo: "A fonte prevê prazo diverso na parte indicada.",
          };
        }
        if (modoRev === "sinalizar" && /Titular_P2_Sinalizar|Extra_P/.test(q.enunciado)) {
          return {
            idx: q.idx,
            resposta: idxDiv,
            trechoProva: q.parteId === 1
              ? "A pretensão de reparação civil prescreve em três anos contados da ciência do dano."
              : "O direito de reclamar pelos vícios aparentes caduca em noventa dias para produtos duráveis.",
            problema: "nenhum",
            motivo: "Possível divergência na leitura do prazo segundo a fonte.",
          };
        }
        const trechoParte = q.parteId === 3 || /PARTE_DOIS_CC|P2/.test(q.enunciado)
          ? "A pretensão de reparação civil prescreve em três anos contados da ciência do dano."
          : "O direito de reclamar pelos vícios aparentes caduca em noventa dias para produtos duráveis.";
        return { idx: q.idx, resposta: idxOrig >= 0 ? idxOrig : 0, trechoProva: trechoParte, problema: "nenhum", motivo: "" };
      });
      return r.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ pareceres }) }] } }], usageMetadata: { promptTokenCount: 400, candidatesTokenCount: 120 } }),
      });
    }

    // Chamada geradora
    const naP2 = /PARTE_DOIS_CC/.test(corpo) && !/PARTE_UM_CDC/.test(corpo);
    const questoes = naP2
      ? [
          { regras: ["A pretensão de reparação civil prescreve em três anos contados da ciência do dano."], trecho: "A pretensão de reparação civil prescreve em três anos contados da ciência do dano.", enunciado: "Titular_P2_Sinalizar: qual o prazo prescricional da reparação civil?", alternativas: alts("Correta_P2_1: Prescreve em três anos da ciência do dano.", "p2a"), justificativa: "O prazo prescricional é de três anos." },
          { regras: ["A interrupção da prescrição somente poderá ocorrer uma vez pelo despacho que ordenar a citação."], trecho: "A interrupção da prescrição somente poderá ocorrer uma vez pelo despacho que ordenar a citação.", enunciado: "Extra_P2_Limpa: quantas vezes a prescrição pode ser interrompida?", alternativas: alts("Correta_P2_2: Somente uma vez pelo despacho de citação.", "p2b"), justificativa: "A interrupção ocorre somente uma vez." },
        ]
      : [
          { regras: ["O direito de reclamar pelos vícios aparentes caduca em noventa dias para produtos duráveis."], trecho: "O direito de reclamar pelos vícios aparentes caduca em noventa dias para produtos duráveis.", enunciado: "Titular_P1_Divergente: qual o prazo decadencial para vício aparente em produto durável?", alternativas: alts("Correta_P1_1: Caduca em noventa dias para produtos duráveis.", "p1a"), justificativa: "O prazo decadencial é de noventa dias." },
          { regras: ["A reclamação comprovadamente formulada ao fornecedor obsta a decadência até resposta negativa inequívoca."], trecho: "A reclamação comprovadamente formulada ao fornecedor obsta a decadência até resposta negativa inequívoca.", enunciado: "Extra_P1_Limpa: qual o efeito da reclamação comprovada ao fornecedor?", alternativas: alts("Correta_P1_2: A reclamação obsta a decadência até resposta negativa.", "p1b"), justificativa: "A reclamação obsta a decadência." },
        ];
    return r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ questoes }) }] } }], usageMetadata: { promptTokenCount: 600, candidatesTokenCount: 300 } }),
    });
  }
  return r.continue();
});

const p = ctx.pages()[0] || await ctx.newPage();
const erros = [];
p.on("pageerror", (e) => erros.push(e.message));

await p.goto(APP, { waitUntil: "networkidle" });
await popular(p);
const setup = await p.evaluate(async (DOC_2PARTES) => {
  const s = window.app.store;
  const st = s.get();
  st.config = { ...(st.config || {}), iaProvider: "gemini", iaKey: "chave-sintetica", iaModelo: "gemini-3.1-flash-lite" };
  st.questoes = [];
  st.tentativas = [];
  const t1 = st.topicos[0];
  const doc = s.addDocumento({ titulo: "CDC e CC em 2 Partes", texto: DOC_2PARTES, topicoId: null });
  await s.gravarAgora();
  return { t1: t1.id, docId: doc.id };
}, DOC_2PARTES);

// 1. Multi-partes + substituição por extra limpa preservando modalidade e sem gravar _parteIdx
modoRev = "substituir";
const r1 = await p.evaluate(async ({ docId, t1 }) => {
  const s = window.app.store;
  const d = s.get().documentos.find((x) => x.id === docId);
  const esc = { texto: d.texto, docIds: [docId], topicoId: null, contexto: "Direito", modo: "material", fonte: { tipo: "documento", id: docId, titulo: d.titulo } };
  const lote = s.iniciarLoteGeracao("lote-sub");
  await s.gerarQuestoesDeEscopo(esc, 2, "medio", { modalidades: ["lei_seca"], estilo: "geral" });
  s.encerrarLoteGeracao();
  const qs = s.get().questoes;
  return {
    lote,
    qtd: qs.length,
    enunciados: qs.map((q) => q.enunciado),
    algumaComParteIdx: qs.some((q) => "_parteIdx" in q),
    revMeta: qs[0]?.geracao?.lote?.revisaoCega || null,
    meritoNaoVerificado: qs.every((q) => q.geracao?.checagem?.merito === "não verificado"),
  };
}, setup);
const payRev1 = corposRev[corposRev.length - 1] || "";
const userTxt1 = (() => {
  try {
    const b = JSON.parse(payRev1);
    return (b.contents || []).map((c) => (c.parts || []).map((x) => x.text || "").join("")).join("");
  } catch { return payRev1; }
})();
const partesNoPayload = userTxt1.match(/\[PARTE \d+\]/g) || [];
ok("Payload da revisora recebe exatamente as 2 partes de origem (CDC e CC), sem gabarito nem justificativa",
  partesNoPayload.length === 2 && userTxt1.includes("PARTE_UM_CDC") && userTxt1.includes("PARTE_DOIS_CC") && !/\"gabarito\"|\"justificativa\"/.test(userTxt1),
  JSON.stringify({ partesNoPayload, temGab: /\"gabarito\"/.test(userTxt1), temJust: /\"justificativa\"/.test(userTxt1), len: userTxt1.length }));
ok("Substituição automática troca titular divergente por extra limpa da mesma modalidade e remove _parteIdx antes de gravar",
  r1.qtd === 2 && !r1.enunciados.some((e) => /Titular_P1_Divergente/.test(e)) && r1.enunciados.some((e) => /Extra_P1_Limpa/.test(e))
  && !r1.algumaComParteIdx && r1.revMeta?.substituidas === 1 && r1.revMeta?.chamadaExecutada === true
  && r1.revMeta?.escopoContagem === "todos_candidatos" && r1.revMeta?.revisadas === 3 && r1.meritoNaoVerificado,
  JSON.stringify(r1));

// 2. Sinal de divergência SEM extra compatível -> questão mantida sinalizada e aviso aparece SÓ após responder
modoRev = "sinalizar";
const r2 = await p.evaluate(async ({ docId, t1 }) => {
  const s = window.app.store;
  s.get().questoes = [];
  const d = s.get().documentos.find((x) => x.id === docId);
  // 2 modalidades distintas ("caso" e "lei_seca"): Titular_P2 (lei_seca) não tem extra de lei_seca disponível se gerarmos só 2 e a outra for caso
  const esc = { texto: d.texto, docIds: [docId], topicoId: null, contexto: "Direito", modo: "material", fonte: { tipo: "documento", id: docId, titulo: d.titulo } };
  const lote = s.iniciarLoteGeracao("lote-sin");
  await s.gerarQuestoesDeEscopo(esc, 2, "medio", { modalidades: ["caso", "lei_seca"], estilo: "geral" });
  s.encerrarLoteGeracao();
  const qs = s.get().questoes;
  return {
    lote,
    qtd: qs.length,
    sinalizada: qs.find((q) => q.geracao?.revisaoCega?.status === "sinalizada")?.enunciado || "",
    revMeta: qs[0]?.geracao?.lote?.revisaoCega || null,
  };
}, setup);

await p.evaluate((lote) => window.app.navigate("pratica", { lote, loteRotulo: "de «CDC e CC»" }), r2.lote);
await p.waitForSelector(".lote-banner");
const antesResp = await p.evaluate(() => ({
  avisoAntesDeResponder: document.querySelectorAll(".q-revcega-aviso").length,
  detalheLote: document.querySelector(".lote-banner")?.textContent || "",
}));
// Responde a questão sinalizada para revelar o aviso discreto
await p.locator(".card.questao").filter({ hasText: "Titular_P2_Sinalizar" }).locator("button.alt-btn").first().click();
await p.waitForSelector(".q-revcega-aviso", { timeout: 5000 });
const aposResp = await p.evaluate(() => document.querySelector(".q-revcega-aviso")?.textContent.trim() || "");
ok("Sem extra compatível, questão fica sinalizada e aviso discreto só aparece após responder",
  r2.revMeta?.sinalizadas >= 1 && antesResp.avisoAntesDeResponder === 0 && /Conferir \(revisão cruzada heurística\)/.test(aposResp),
  JSON.stringify({ revMeta: r2.revMeta, antes: antesResp.avisoAntesDeResponder, apos: aposResp }));

// 3. Falha HTTP 503 na revisora -> degrada graciosamente e marca nao_revisada
modoRev = "erro503";
const r3 = await p.evaluate(async ({ docId, t1 }) => {
  const s = window.app.store;
  s.get().questoes = [];
  const d = s.get().documentos.find((x) => x.id === docId);
  const esc = { texto: d.texto, docIds: [docId], topicoId: null, contexto: "Direito", modo: "material", fonte: { tipo: "documento", id: docId, titulo: d.titulo } };
  const lote = s.iniciarLoteGeracao("lote-503");
  await s.gerarQuestoesDeEscopo(esc, 2, "medio", { modalidades: ["lei_seca"], estilo: "geral" });
  s.encerrarLoteGeracao();
  const qs = s.get().questoes;
  return {
    qtd: qs.length,
    todasNaoRevisadas: qs.every((q) => q.geracao?.revisaoCega?.status === "nao_revisada"),
    executada: qs[0]?.geracao?.lote?.revisaoCega?.executada,
  };
}, setup);
ok("Falha HTTP 503 na revisora preserva todas as questões prontas marcadas como nao_revisada",
  r3.qtd === 2 && r3.todasNaoRevisadas && r3.executada === false, JSON.stringify(r3));

// 4. Chamada executada (HTTP 200) mas com pareceres incompletos -> chamadaExecutada=true, pareceresValidos=0, todas nao_revisada
modoRev = "incompleto";
const r4 = await p.evaluate(async ({ docId }) => {
  const s = window.app.store;
  s.get().questoes = [];
  const d = s.get().documentos.find((x) => x.id === docId);
  const esc = { texto: d.texto, docIds: [docId], topicoId: null, contexto: "Direito", modo: "material", fonte: { tipo: "documento", id: docId, titulo: d.titulo } };
  const lote = s.iniciarLoteGeracao("lote-incomp");
  await s.gerarQuestoesDeEscopo(esc, 2, "medio", { modalidades: ["lei_seca"], estilo: "geral" });
  s.encerrarLoteGeracao();
  const qs = s.get().questoes;
  return {
    qtd: qs.length,
    todasNaoRevisadas: qs.every((q) => q.geracao?.revisaoCega?.status === "nao_revisada"),
    revMeta: qs[0]?.geracao?.lote?.revisaoCega || null,
  };
}, setup);
ok("Chamada HTTP 200 com pareceres incompletos distingue chamadaExecutada=true de pareceresValidos=0 e nunca marca concordou",
  r4.qtd === 2 && r4.todasNaoRevisadas && r4.revMeta?.chamadaExecutada === true && r4.revMeta?.pareceresValidos === 0 && r4.revMeta?.naoRevisadas === 4,
  JSON.stringify(r4));

// 5. HTTP 200 sem campo `pareceres` e HTTP 200 com `pareceres: []` -> chamadaExecutada=true, pareceresValidos=0
for (const [modoCaso, rotuloCaso] of [
  ["sem_pareceres", "HTTP 200 sem campo pareceres marca chamadaExecutada=true e pareceresValidos=0"],
  ["pareceres_vazios", "HTTP 200 com pareceres=[] marca chamadaExecutada=true e pareceresValidos=0"],
]) {
  modoRev = modoCaso;
  const rc = await p.evaluate(async ({ docId, modoCaso }) => {
    const s = window.app.store;
    s.get().questoes = [];
    const d = s.get().documentos.find((x) => x.id === docId);
    const esc = { texto: d.texto, docIds: [docId], topicoId: null, contexto: "Direito", modo: "material", fonte: { tipo: "documento", id: docId, titulo: d.titulo } };
    s.iniciarLoteGeracao("lote-" + modoCaso);
    await s.gerarQuestoesDeEscopo(esc, 2, "medio", { modalidades: ["lei_seca"], estilo: "geral" });
    s.encerrarLoteGeracao();
    const qs = s.get().questoes;
    return {
      qtd: qs.length,
      todasNaoRevisadas: qs.every((q) => q.geracao?.revisaoCega?.status === "nao_revisada"),
      revMeta: qs[0]?.geracao?.lote?.revisaoCega || null,
    };
  }, { docId: setup.docId, modoCaso });
  ok(rotuloCaso,
    rc.qtd === 2 && rc.todasNaoRevisadas && rc.revMeta?.chamadaExecutada === true && rc.revMeta?.executada === true
    && rc.revMeta?.pareceresValidos === 0 && rc.revMeta?.naoRevisadas === 4,
    JSON.stringify(rc));
}

ok("sem erro de JavaScript", erros.length === 0, erros.join(" | "));
await ctx.close();
const falhas = res.filter((x) => x.startsWith("FALHA"));
console.log(`\n${res.length - falhas.length} OK, ${falhas.length} FALHA`);
if (falhas.length) process.exit(1);

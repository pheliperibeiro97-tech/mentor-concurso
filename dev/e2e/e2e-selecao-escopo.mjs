// Ponta a ponta da Seleção de Escopo e Redução de Chamadas (P45):
// 1. Escopo <= 24.000 chars (16k) com questão real reconhecível (sentinela) + título com banca/ano:
//    exatamente 2 chamadas (1 geradora + 1 revisora), sentinela ausente nos 2 payloads, nome original
//    preservado na interface e faixa transparente informando retirada sem dizer "texto inteiro".
// 2. Material longo (~36k) com capítulos e foco: 2 chamadas, seleção de capítulos relevantes com
//    rótulo [Seção: ...] sanitizado por D5, marcador de omissão e faixa listando capítulos.
// 3. Material longo (~32k) sem títulos: fallback "amostra, não o material inteiro".
// 4. Várias fontes com bancas/anos nos títulos: 2 chamadas, [Fonte: ...] sanitizado preservando
//    referências legais e nomes salvos intactos na interface.
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CANAL = process.env.E2E_CANAL || "msedge";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-p45");
const APP = process.argv[3] || process.env.E2E_APP || "http://localhost:1420";
fs.mkdirSync(OUT, { recursive: true });
const res = [];
const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

const alts = (c, tag) => [
  { texto: c, certa: true },
  { texto: `Distrator concreto número um (${tag}) com extensão equivalente à correta.`, certa: false },
  { texto: `Distrator concreto número dois (${tag}) com extensão equivalente à correta.`, certa: false },
  { texto: `Distrator concreto número três (${tag}) com extensão equivalente à correta.`, certa: false },
];

const FRASES_5 = [
  ["Os fornecedores de produtos duráveis respondem solidariamente pelos vícios de qualidade.", "Como respondem os fornecedores pelos vícios de qualidade em produtos duráveis?", "Respondem solidariamente pelos vícios de qualidade em produtos duráveis."],
  ["Não sendo o vício sanado em trinta dias, o consumidor pode exigir a substituição do produto.", "Qual direito nasce ao consumidor quando o vício não é sanado em trinta dias?", "Pode exigir a substituição do produto por outro da mesma espécie."],
  ["O direito de reclamar pelos vícios aparentes caduca em noventa dias para produtos duráveis.", "Qual o prazo decadencial para reclamar de vícios aparentes em produtos duráveis?", "Caduca em noventa dias para produtos duráveis."],
  ["A reclamação comprovadamente formulada ao fornecedor obsta a decadência até resposta negativa.", "Qual efeito jurídico produz a reclamação comprovada formulada ao fornecedor?", "A reclamação comprovada obsta a decadência até resposta negativa."],
  ["Prescreve em três anos a pretensão de reparação civil contados da ciência do dano.", "Qual o prazo prescricional aplicável à pretensão de reparação civil?", "Prescreve em três anos a pretensão de reparação civil."],
];
const BLOCO_5 = FRASES_5.map((f) => f[0]).join(" ");

const DOC_16K_COM_SENTINELA = [
  "Apostila FGV 2024 - TJSP",
  "Lei 8.078/1990 — Dos Vícios e Decadência",
  BLOCO_5.repeat(32),
  "",
  "Questões de Concurso",
  "1. (FGV/2023 - TJSP) QUESTAO_REAL_SENTINELA_NAO_ENVIAR Assinale a opção correta sobre vícios:",
  "a) Prazo de dez dias.",
  "b) Prazo de trinta dias.",
  "c) Prazo de sessenta dias.",
  "d) Prazo de noventa dias.",
  "Gabarito: B",
].join("\n");

const DOC_36K_CAPS = [
  "1. Noções Introdutórias FGV 2024\n\n" + "A introdução aborda princípios gerais e conceitos básicos de direito privado. ".repeat(110),
  "2. Da Decadência na Lei 8.078/1990\n\n" + BLOCO_5.repeat(24),
  "3. Do Abatimento do Preço\n\n" + "O abatimento proporcional do preço permite equilibrar o contrato quando há defeito menor. ".repeat(110),
  "4. Da Prescrição Civil TJSP 2023\n\n" + BLOCO_5.repeat(24),
].join("\n\n");

const DOC_32K_SEM_TITULO = BLOCO_5.repeat(75);

const ctx = await abrirPerfil("p45-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
let chamadas = [];
let seqQ = 0;

await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (u.includes("generativelanguage.googleapis.com")) {
    const corpo = r.request().postData() || "";
    const ehRev = /QUESTÕES PARA RESOLUÇÃO ÀS CEGAS/.test(corpo);
    chamadas.push({ papel: ehRev ? "revisora" : "geradora", corpo });
    if (ehRev) {
      const parsed = JSON.parse(corpo);
      const userTxt = (parsed.contents || []).map((c) => (c.parts || []).map((x) => x.text || "").join("")).join("");
      const idxJson = userTxt.indexOf("QUESTÕES PARA RESOLUÇÃO ÀS CEGAS (JSON):\n");
      const qsEnv = JSON.parse(userTxt.slice(idxJson + "QUESTÕES PARA RESOLUÇÃO ÀS CEGAS (JSON):\n".length));
      const pareceres = qsEnv.map((q) => {
        const idxOrig = q.alternativas.findIndex((a) => /Correta_/.test(a));
        const fMatch = FRASES_5.find((f) => q.enunciado.includes(f[1])) || FRASES_5[0];
        return { idx: q.idx, resposta: idxOrig >= 0 ? idxOrig : 0, trechoProva: fMatch[0], problema: "nenhum", motivo: "" };
      });
      return r.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ pareceres }) }] } }], usageMetadata: { promptTokenCount: 500, candidatesTokenCount: 150 } }),
      });
    }

    // Geradora: devolve 5 questões válidas sobre 5 regras distintas presentes na fonte
    const questoes = FRASES_5.map(([trecho, enun, certa]) => {
      seqQ++;
      return {
        regras: [trecho],
        trecho,
        enunciado: `(${seqQ}) ${enun}`,
        alternativas: alts(`Correta_${seqQ}: ${certa}`, `q-${seqQ}`),
        justificativa: `${certa}`,
      };
    });
    return r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ questoes }) }] } }], usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 500 } }),
    });
  }
  return r.continue();
});

const p = ctx.pages()[0] || await ctx.newPage();
const erros = [];
p.on("pageerror", (e) => erros.push(e.message));

await p.goto(APP, { waitUntil: "networkidle" });
await popular(p);
const docs = await p.evaluate(async ({ DOC_16K_COM_SENTINELA, DOC_36K_CAPS, DOC_32K_SEM_TITULO, BLOCO_5 }) => {
  const s = window.app.store;
  const st = s.get();
  st.config = { ...(st.config || {}), iaProvider: "gemini", iaKey: "chave-sintetica", iaModelo: "gemini-3.1-flash-lite" };
  st.questoes = [];
  st.tentativas = [];
  const d1 = s.addDocumento({ titulo: "Apostila FGV 2024 — Lei 8.078/1990", texto: DOC_16K_COM_SENTINELA, topicoId: null });
  const d2 = s.addDocumento({ titulo: "Manual Completo com Capítulos", texto: DOC_36K_CAPS, topicoId: null });
  const d3 = s.addDocumento({ titulo: "Texto Contínuo Sem Títulos", texto: DOC_32K_SEM_TITULO, topicoId: null });
  const d4 = s.addDocumento({ titulo: "Caderno CESPE TJSP 2023 — Art. 206 CC", texto: BLOCO_5.repeat(4), topicoId: null });
  // Documento estruturado com doc.paginas + doc.estrutura.blocos (pIni/pFim) e ZERO títulos no corpo do texto!
  const pag1 = "BLOCO_ESTRUT_UM. " + BLOCO_5.repeat(26);
  const pag2 = "BLOCO_ESTRUT_DOIS. " + BLOCO_5.repeat(26);
  const pag3 = "BLOCO_ESTRUT_TRES. " + BLOCO_5.repeat(26);
  const d5 = s.addDocumento({ titulo: "Apostila Estruturada Sem Títulos no Corpo", texto: `${pag1}\n\n${pag2}\n\n${pag3}`, topicoId: null });
  d5.paginas = [{ n: 1, texto: pag1 }, { n: 2, texto: pag2 }, { n: 3, texto: pag3 }];
  d5.estrutura = {
    blocos: [
      { numero: "1", titulo: "Vícios FGV 2024", pIni: 1, pFim: 1 },
      { numero: "2", titulo: "Decadência na Lei 8.078/1990", pIni: 2, pFim: 2 },
      { numero: "3", titulo: "Prescrição TJSP 2023", pIni: 3, pFim: 3 },
    ],
  };
  await s.gravarAgora();
  return { d1: d1.id, d2: d2.id, d3: d3.id, d4: d4.id, d5: d5.id };
}, { DOC_16K_COM_SENTINELA, DOC_36K_CAPS, DOC_32K_SEM_TITULO, BLOCO_5 });

// 1. Escopo <= 24k com sentinela de questão real e título com banca/ano -> exatamente 2 chamadas
chamadas = [];
await p.evaluate((docId) => {
  const s = window.app.store;
  const d = s.get().documentos.find((x) => x.id === docId);
  const esc = { texto: d.texto, docIds: [docId], topicoId: null, contexto: "Direito", modo: "material", fonte: { tipo: "documento", id: docId, titulo: d.titulo } };
  const lote = s.iniciarLoteGeracao("p45-c1");
  window.__pR1 = s.gerarQuestoesDeEscopo(esc, 5, "medio", { modalidades: ["lei_seca"], estilo: "geral" }).then(() => {
    s.encerrarLoteGeracao();
    return { lote, tituloSalvo: d.titulo, reg: s.registroGeracao(lote), qtd: s.get().questoes.filter((q) => q.geracaoId === lote).length };
  });
}, docs.d1);
// Confirma o modal de aviso de retirada de questões de prova reconhecidas
await p.waitForSelector(".modal-overlay [data-v='criar']", { timeout: 6000 });
await p.click(".modal-overlay [data-v='criar']");
const r1 = await p.evaluate(() => window.__pR1);
await p.evaluate((l) => window.app.navigate("pratica", { lote: l, loteRotulo: "de «Apostila FGV 2024 — Lei 8.078/1990»" }), r1.lote);
await p.waitForSelector(".lote-banner");
const banner1Antes = await p.evaluate(() => ({
  visivel: document.querySelector(".lote-banner")?.innerText || "",
  tipCurto: document.querySelector(".lote-banner .lote-info-btn")?.getAttribute("data-tip") || "",
  temPainelAntes: Boolean(document.querySelector(".lote-banner .lote-detalhe")),
}));
await p.click(".lote-banner .lote-info-btn");
await p.waitForSelector(".lote-banner .lote-detalhe");
const banner1Detalhe = await p.evaluate(() => document.querySelector(".lote-banner .lote-detalhe")?.innerText || "");
const sentinelaEmAlgumPayload = chamadas.some((c) => /QUESTAO_REAL_SENTINELA_NAO_ENVIAR/.test(c.corpo));
const vazouCabD5C1 = chamadas.some((c) => /FGV 2024|TJSP/.test(c.corpo));
const preservouLeiC1 = /Lei 8\.078\/1990/.test(chamadas[0]?.corpo || "");
ok("Escopo <= 24k (16k) com n=5 faz exatamente 2 chamadas, bloqueia sentinela e cabeçalho D5 nos dois payloads preservando Lei 8.078/1990",
  chamadas.length === 2 && chamadas[0].papel === "geradora" && chamadas[1].papel === "revisora"
  && !sentinelaEmAlgumPayload && !vazouCabD5C1 && preservouLeiC1 && r1.qtd === 5 && r1.tituloSalvo === "Apostila FGV 2024 — Lei 8.078/1990",
  JSON.stringify({ nChamadas: chamadas.length, sentinela: sentinelaEmAlgumPayload, vazouCabD5C1, preservouLeiC1, qtd: r1.qtd }));
ok("Faixa do lote fica enxuta sem spoiler, tooltip do ⓘ é curto e painel recolhível exibe cobertura + retirada",
  !/Foi usada toda a teoria/.test(banner1Antes.visivel) && !banner1Antes.temPainelAntes
  && banner1Antes.tipCurto.length > 0 && banner1Antes.tipCurto.length <= 120
  && /Foi usada toda a teoria aproveitável deste escopo \(sem as questões de prova reconhecidas\)/.test(banner1Detalhe),
  JSON.stringify({ ...banner1Antes, detalhe: banner1Detalhe.slice(0, 140) }));

// Limpa questões gravadas antes dos próximos cenários para evitar descarte por repetição entre cenários independentes
await p.evaluate(() => { window.app.store.get().questoes = []; });
// 2. Material longo (~36k) com capítulos -> 2 chamadas, capítulos relevantes selecionados e [Seção: ...] sanitizado
chamadas = [];
const r2 = await p.evaluate(async (docId) => {
  const s = window.app.store;
  const d = s.get().documentos.find((x) => x.id === docId);
  const esc = { texto: d.texto, docIds: [docId], topicoId: null, contexto: "Direito", modo: "material", fonte: { tipo: "documento", id: docId, titulo: d.titulo } };
  const lote = s.iniciarLoteGeracao("p45-c2");
  await s.gerarQuestoesDeEscopo(esc, 5, "medio", { modalidades: ["lei_seca"], estilo: "geral" });
  s.encerrarLoteGeracao();
  return { lote, reg: s.registroGeracao(lote) };
}, docs.d2);
await p.evaluate((l) => window.app.navigate("pratica", { lote: l, loteRotulo: "de «Manual Completo»" }), r2.lote);
await p.waitForSelector(".lote-banner");
const det2 = await p.evaluate(() => {
  const btn = document.querySelector(".lote-banner .lote-info-btn");
  if (btn && btn.getAttribute("aria-expanded") !== "true") btn.click();
  return document.querySelector(".lote-banner .lote-detalhe")?.innerText || "";
});
const vazouBancaC2 = chamadas.some((c) => /FGV 2024|TJSP 2023/.test(c.corpo));
ok("Material longo (~36k) com capítulos faz 2 chamadas, usa [Seção: ...] sanitizado por D5 e expõe capítulos no ⓘ",
  chamadas.length === 2 && r2.reg?.cobertura?.modoCobertura === "capitulos" && !vazouBancaC2
  && /\[Seção:/.test(chamadas[0].corpo) && /capítulos:/.test(det2),
  JSON.stringify({ nChamadas: chamadas.length, cob: r2.reg?.cobertura, vazouBancaC2 }));

await p.evaluate(() => { window.app.store.get().questoes = []; });
// 3. Material longo (~32k) sem títulos -> 2 chamadas, modoCobertura='amostra' e faixa honesta
chamadas = [];
const r3 = await p.evaluate(async (docId) => {
  const s = window.app.store;
  const d = s.get().documentos.find((x) => x.id === docId);
  const esc = { texto: d.texto, docIds: [docId], topicoId: null, contexto: "Direito", modo: "material", fonte: { tipo: "documento", id: docId, titulo: d.titulo } };
  const lote = s.iniciarLoteGeracao("p45-c3");
  await s.gerarQuestoesDeEscopo(esc, 5, "medio", { modalidades: ["lei_seca"], estilo: "geral" });
  s.encerrarLoteGeracao();
  return { lote, reg: s.registroGeracao(lote) };
}, docs.d3);
await p.evaluate((l) => window.app.navigate("pratica", { lote: l, loteRotulo: "de «Texto Contínuo»" }), r3.lote);
await p.waitForSelector(".lote-banner");
const det3 = await p.evaluate(() => {
  const btn = document.querySelector(".lote-banner .lote-info-btn");
  if (btn && btn.getAttribute("aria-expanded") !== "true") btn.click();
  return document.querySelector(".lote-banner .lote-detalhe")?.innerText || "";
});
ok("Material longo sem títulos cai no fallback de amostra (2 chamadas) e informa 'amostra, não o material inteiro' no ⓘ",
  chamadas.length === 2 && r3.reg?.cobertura?.modoCobertura === "amostra" && /amostra, não o material inteiro/.test(det3),
  JSON.stringify({ nChamadas: chamadas.length, cob: r3.reg?.cobertura }));

await p.evaluate(() => { window.app.store.get().questoes = []; });
// 4. Várias fontes com bancas/anos nos títulos -> 2 chamadas, [Fonte: ...] sanitizado preservando referências legais
chamadas = [];
const r4 = await p.evaluate(async ({ d1, d4 }) => {
  const s = window.app.store;
  const doc1 = s.get().documentos.find((x) => x.id === d1);
  const doc4 = s.get().documentos.find((x) => x.id === d4);
  const esc = {
    modo: "multi",
    corte: false,
    texto: `[${doc1.titulo}]\n${doc1.texto.slice(0, 2000)}\n\n[${doc4.titulo}]\n${doc4.texto}`,
    _escolhidos: [
      { fonte: { id: "doc:" + d1, titulo: doc1.titulo }, texto: "O direito de reclamar pelos vícios aparentes caduca em noventa dias para produtos duráveis." },
      { fonte: { id: "doc:" + d4, titulo: doc4.titulo }, texto: doc4.texto },
    ],
    foco: "Prescrição e decadência",
    contexto: "Direito Civil e Consumidor",
    fonte: { tipo: "multi", titulo: `${doc1.titulo} + ${doc4.titulo}`, fontes: [doc1.titulo, doc4.titulo] },
    topicoId: null,
    docIds: [d1, d4],
  };
  const lote = s.iniciarLoteGeracao("p45-c4");
  await s.gerarQuestoesDeEscopo(esc, 5, "medio", { modalidades: ["lei_seca"], estilo: "geral" });
  s.encerrarLoteGeracao();
  return {
    lote,
    reg: s.registroGeracao(lote),
    titulosSalvos: [doc1.titulo, doc4.titulo],
  };
}, docs);
const vazouBancaC4 = chamadas.some((c) => /FGV|CESPE|TJSP|2024|2023/.test(c.corpo));
const preservouLeisC4 = /Lei 8\.078\/1990/.test(chamadas[0]?.corpo || "") && /Art\. 206 CC/.test(chamadas[0]?.corpo || "");
ok("Várias fontes consolida em 2 chamadas, sanitiza [Fonte: ...] por D5 preservando leis e mantendo nomes originais na interface",
  chamadas.length === 2 && !vazouBancaC4 && preservouLeisC4 && r4.reg?.cobertura?.modoCobertura === "multi"
  && r4.titulosSalvos[0] === "Apostila FGV 2024 — Lei 8.078/1990" && r4.titulosSalvos[1] === "Caderno CESPE TJSP 2023 — Art. 206 CC",
  JSON.stringify({ nChamadas: chamadas.length, vazouBancaC4, preservouLeisC4, cob: r4.reg?.cobertura }));

// 5. material-multi (3 blocos escolhidos do mesmo documento) -> consolida em exatamente 2 chamadas cobrindo os 3 blocos
await p.evaluate(() => { window.app.store.get().questoes = []; });
chamadas = [];
const r5 = await p.evaluate(async (docId) => {
  const s = window.app.store;
  const d = s.get().documentos.find((x) => x.id === docId);
  const esc = {
    modo: "material-multi",
    texto: d.texto,
    docIds: [docId],
    blocos: d.estrutura.blocos,
    topicoId: null,
    contexto: "Direito",
    fonte: { tipo: "documento", id: docId, titulo: d.titulo },
  };
  const lote = s.iniciarLoteGeracao("p45-c5-matmulti");
  await s.gerarQuestoesDeEscopo(esc, 5, "medio", { modalidades: ["lei_seca"], estilo: "geral" });
  s.encerrarLoteGeracao();
  return { lote, reg: s.registroGeracao(lote), qtd: s.get().questoes.filter((q) => q.geracaoId === lote).length };
}, docs.d5);
const gen5 = chamadas[0]?.corpo || "";
const todos3Blocos = gen5.includes("BLOCO_ESTRUT_UM") && gen5.includes("BLOCO_ESTRUT_DOIS") && gen5.includes("BLOCO_ESTRUT_TRES");
const vazouD5C5 = chamadas.some((c) => /FGV 2024|TJSP 2023/.test(c.corpo));
ok("material-multi (3 capítulos escolhidos) consolida em 2 chamadas cobrindo todos os 3 blocos com D5",
  chamadas.length === 2 && todos3Blocos && !vazouD5C5 && r5.qtd === 5 && r5.reg?.cobertura?.secoesUsadas === 3,
  JSON.stringify({ nChamadas: chamadas.length, todos3Blocos, vazouD5C5, qtd: r5.qtd, cob: r5.reg?.cobertura }));

// 6. Documento estruturado (doc.paginas + doc.estrutura.blocos pIni/pFim) SEM títulos no corpo -> usa modoCobertura='capitulos' (não amostra)
await p.evaluate(() => { window.app.store.get().questoes = []; });
chamadas = [];
const r6 = await p.evaluate(async (docId) => {
  const s = window.app.store;
  const d = s.get().documentos.find((x) => x.id === docId);
  const esc = { texto: d.texto, docIds: [docId], topicoId: null, contexto: "Direito", modo: "material", fonte: { tipo: "documento", id: docId, titulo: d.titulo } };
  const lote = s.iniciarLoteGeracao("p45-c6-estrut");
  await s.gerarQuestoesDeEscopo(esc, 5, "medio", { modalidades: ["lei_seca"], estilo: "geral" });
  s.encerrarLoteGeracao();
  return { lote, reg: s.registroGeracao(lote) };
}, docs.d5);
ok("Documento com doc.estrutura.blocos (pIni/pFim) e sem títulos no corpo usa capítulos (não amostra) em 2 chamadas",
  chamadas.length === 2 && r6.reg?.cobertura?.modoCobertura === "capitulos" && r6.reg?.cobertura?.totalSecoes === 3,
  JSON.stringify({ nChamadas: chamadas.length, cob: r6.reg?.cobertura }));

// 7. material-multi com 40 blocos (~48k chars) -> respeita teto de 24k sem truncamento silencioso;
// cobertura (nomesSecoes / nomesSecoesFora) corresponde exatamente ao enviado à geradora e à revisora
await p.evaluate(() => { window.app.store.get().questoes = []; });
chamadas = [];
const r7 = await p.evaluate(async (bloco5) => {
  const s = window.app.store;
  const paginas = Array.from({ length: 40 }, (_, i) => {
    const nn = String(i + 1).padStart(2, "0");
    return {
      n: i + 1,
      texto: `BLOCO40_MARCA_${nn}. ${bloco5} ${bloco5} ${bloco5}`,
    };
  });
  const blocos = paginas.map((pg, i) => ({
    titulo: `Capítulo ${String(i + 1).padStart(2, "0")} — Tema Civil`,
    pIni: pg.n,
    pFim: pg.n,
  }));
  const d40 = s.addDocumento({
    titulo: "Manual 40 Capítulos",
    texto: paginas.map((pg) => pg.texto).join("\n\n"),
    paginas,
    estrutura: { blocos },
    topicoId: null,
  });
  const esc = {
    modo: "material-multi",
    texto: d40.texto,
    docIds: [d40.id],
    blocos,
    topicoId: null,
    contexto: "Direito Civil",
    fonte: { tipo: "documento", id: d40.id, titulo: d40.titulo },
  };
  const lote = s.iniciarLoteGeracao("p45-c7-40blocos");
  await s.gerarQuestoesDeEscopo(esc, 5, "medio", { modalidades: ["lei_seca"], estilo: "geral" });
  s.encerrarLoteGeracao();
  return { lote, reg: s.registroGeracao(lote), qtd: s.get().questoes.filter((q) => q.geracaoId === lote).length };
}, BLOCO_5);
const gen7Parsed = chamadas[0]?.corpo ? JSON.parse(chamadas[0].corpo) : null;
const gen7User = ((gen7Parsed && gen7Parsed.contents) || []).map((c) => (c.parts || []).map((x) => x.text || "").join("")).join("");
const rev7Parsed = chamadas[1]?.corpo ? JSON.parse(chamadas[1].corpo) : null;
const rev7User = ((rev7Parsed && rev7Parsed.contents) || []).map((c) => (c.parts || []).map((x) => x.text || "").join("")).join("");
const cob7 = r7.reg?.cobertura || {};
const fonteMatch7 = gen7User.match(/CONTEÚDO:\n"""\n([\s\S]*?)\n"""/);
const fonteLen7 = fonteMatch7 ? fonteMatch7[1].length : 0;
const todosUsadosGen7 = (cob7.nomesSecoes || []).every((n) => gen7User.includes(`BLOCO40_MARCA_${n.match(/\d{2}/)[0]}`));
const todosUsadosRev7 = (cob7.nomesSecoes || []).every((n) => rev7User.includes(`BLOCO40_MARCA_${n.match(/\d{2}/)[0]}`));
const nenhumForaGen7 = (cob7.nomesSecoesFora || []).every((n) => !gen7User.includes(`BLOCO40_MARCA_${n.match(/\d{2}/)[0]}`));
const nenhumForaRev7 = (cob7.nomesSecoesFora || []).every((n) => !rev7User.includes(`BLOCO40_MARCA_${n.match(/\d{2}/)[0]}`));
ok("material-multi com 40 blocos respeita <= 24.000 chars e cobertura casa exatamente com geradora e revisora",
  chamadas.length === 2 && fonteLen7 > 0 && fonteLen7 <= 24000
  && (cob7.secoesUsadas || 0) + (cob7.secoesFora || 0) === 40
  && todosUsadosGen7 && todosUsadosRev7 && nenhumForaGen7 && nenhumForaRev7,
  JSON.stringify({ nChamadas: chamadas.length, fonteLen7, usadas: cob7.secoesUsadas, fora: cob7.secoesFora, todosUsadosGen7, todosUsadosRev7, nenhumForaGen7, nenhumForaRev7 }));

// 8. Sobrecarga (60 blocos em material-multi): encurta incluídos E deixa excedentes fora;
// detalhe ⓘ exibe ambas as informações com transparência
await p.evaluate(() => { window.app.store.get().questoes = []; });
chamadas = [];
const r8 = await p.evaluate(async (frases) => {
  const s = window.app.store;
  const blocoFull = frases.join(" ");
  const paginas = Array.from({ length: 60 }, (_, i) => {
    const nn = String(i + 1).padStart(2, "0");
    return {
      n: i + 1,
      texto: `BLOCO60_MARCA_${nn}. ${frases[i % frases.length]} ${blocoFull} ${blocoFull}`,
    };
  });
  const blocos = paginas.map((pg, i) => ({
    titulo: `Capítulo ${String(i + 1).padStart(2, "0")} — Obrigações`,
    pIni: pg.n,
    pFim: pg.n,
  }));
  const d60 = s.addDocumento({
    titulo: "Manual 60 Capítulos",
    texto: paginas.map((pg) => pg.texto).join("\n\n"),
    paginas,
    estrutura: { blocos },
    topicoId: null,
  });
  const esc = {
    modo: "material-multi",
    texto: d60.texto,
    docIds: [d60.id],
    blocos,
    topicoId: null,
    contexto: "Direito Civil",
    fonte: { tipo: "documento", id: d60.id, titulo: d60.titulo },
  };
  const lote = s.iniciarLoteGeracao("p45-c8-60blocos");
  await s.gerarQuestoesDeEscopo(esc, 5, "medio", { modalidades: ["lei_seca"], estilo: "geral" });
  s.encerrarLoteGeracao();
  window.app.navigate("pratica", { lote, loteRotulo: "de «Manual 60 Capítulos»" });
  await new Promise((res) => setTimeout(res, 150));
  const btn = document.querySelector(".lote-banner .lote-info-btn");
  const tipCurto = btn?.getAttribute("data-tip") || "";
  if (btn && btn.getAttribute("aria-expanded") !== "true") btn.click();
  await new Promise((res) => setTimeout(res, 100));
  const detalhe = document.querySelector(".lote-banner .lote-detalhe")?.innerText || "";
  return { lote, reg: s.registroGeracao(lote), tipCurto, detalhe };
}, FRASES_5.map((f) => f[0]));
const gen8Parsed = chamadas[0]?.corpo ? JSON.parse(chamadas[0].corpo) : null;
const gen8User = ((gen8Parsed && gen8Parsed.contents) || []).map((c) => (c.parts || []).map((x) => x.text || "").join("")).join("");
const rev8Parsed = chamadas[1]?.corpo ? JSON.parse(chamadas[1].corpo) : null;
const rev8User = ((rev8Parsed && rev8Parsed.contents) || []).map((c) => (c.parts || []).map((x) => x.text || "").join("")).join("");
const cob8 = r8.reg?.cobertura || {};
const fonteMatch8 = gen8User.match(/CONTEÚDO:\n"""\n([\s\S]*?)\n"""/);
const fonteLen8 = fonteMatch8 ? fonteMatch8[1].length : 0;
const todosUsadosGen8 = (cob8.nomesSecoes || []).every((n) => gen8User.includes(`BLOCO60_MARCA_${n.match(/\d{2}/)[0]}`));
const todosUsadosRev8 = (cob8.nomesSecoes || []).every((n) => rev8User.includes(`BLOCO60_MARCA_${n.match(/\d{2}/)[0]}`));
const nenhumForaGen8 = (cob8.nomesSecoesFora || []).every((n) => !gen8User.includes(`BLOCO60_MARCA_${n.match(/\d{2}/)[0]}`));
const nenhumForaRev8 = (cob8.nomesSecoesFora || []).every((n) => !rev8User.includes(`BLOCO60_MARCA_${n.match(/\d{2}/)[0]}`));
const tipCurtoOk8 = /incluídos reduzidos/i.test(r8.tipCurto) && /fora por limite/i.test(r8.tipCurto) && r8.tipCurto.length <= 120;
const detalheTemAmbos8 = /trechos principais dos capítulos incluídos/i.test(r8.detalhe) && /fora deste lote por limite de tamanho/i.test(r8.detalhe);
ok("Sobrecarga (60 blocos) respeita <= 24k, separa incluídos/fora nos 2 payloads e painel ⓘ informa ambas as situações",
  chamadas.length === 2 && fonteLen8 > 0 && fonteLen8 <= 24000
  && cob8.cortouCapitulo === true && (cob8.secoesFora || 0) > 0
  && (cob8.secoesUsadas || 0) + (cob8.secoesFora || 0) === 60
  && todosUsadosGen8 && todosUsadosRev8 && nenhumForaGen8 && nenhumForaRev8 && tipCurtoOk8 && detalheTemAmbos8,
  JSON.stringify({ nChamadas: chamadas.length, fonteLen8, usadas: cob8.secoesUsadas, fora: cob8.secoesFora, tipCurto: r8.tipCurto, detalheTemAmbos8 }));

// 9. Celular 390x844: painel estruturado em 3 blocos curtos, rolagem até o fim acima da barra inferior e fechamento funcional
await p.setViewportSize({ width: 390, height: 844 });
await p.waitForTimeout(150);
const mob9 = await p.evaluate(() => {
  const itens = document.querySelectorAll(".lote-banner .lote-detalhe-item").length;
  const fechar = document.querySelector(".lote-banner .lote-detalhe-fechar");
  if (fechar) fechar.scrollIntoView({ block: "center" });
  const fr = fechar ? fechar.getBoundingClientRect() : null;
  const nav = document.querySelector(".bottom-nav, nav.mobile-nav, .mob-nav, [data-mobile-nav]");
  const nr = nav ? nav.getBoundingClientRect() : { top: 844 };
  return { itens, fecharVisivel: Boolean(fr && fr.top >= 0 && fr.bottom <= nr.top), frBottom: fr ? Math.round(fr.bottom) : null, navTop: Math.round(nr.top) };
});
await p.click(".lote-banner .lote-detalhe-fechar");
await p.waitForTimeout(100);
const fechou9 = await p.evaluate(() => ({
  semPainel: !document.querySelector(".lote-banner .lote-detalhe"),
  expanded: document.querySelector(".lote-banner .lote-info-btn")?.getAttribute("aria-expanded") || "",
}));
ok("Celular 390px: painel em 3 blocos rola até o fim acima da barra inferior e fecha pelo botão Ocultar detalhes",
  mob9.itens === 3 && mob9.fecharVisivel && fechou9.semPainel && fechou9.expanded === "false",
  JSON.stringify({ ...mob9, ...fechou9 }));

ok("sem erro de JavaScript", erros.length === 0, erros.join(" | "));
await ctx.close();
const falhas = res.filter((x) => x.startsWith("FALHA"));
console.log(`\n${res.length - falhas.length} OK, ${falhas.length} FALHA`);
if (falhas.length) process.exit(1);

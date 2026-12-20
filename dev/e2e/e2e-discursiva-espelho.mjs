// Ponta a ponta da Etapa 7 — Discursivas com espelho:
// padrões iniciais (Médio / Dissertativa / 30 linhas), tópico com material sanitizado (D5),
// espelho oculto antes da correção, fluxo único de edição do enunciado (aviso + confirmação +
// desvinculação), correção guiada pelo espelho prévio (% dos itens + Ver espelho esperado),
// briefing curto legítimo em escrito, fallback texto livre sem %, falha técnica preservando
// rascunho/espelho, e regressões de redação, sentença e histórico legado.
import { abrirPerfil } from "./perfil.mjs";
import { popular } from "./popular.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CANAL = process.env.E2E_CANAL || "msedge";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-disc7");
const APP = process.argv[3] || process.env.E2E_APP || "http://localhost:1420";
fs.mkdirSync(OUT, { recursive: true });
const res = [];
const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

const DOC_MISTO = [
  "Banca: FGV - 2024 - TJSP",
  "A Lei 8.078/1990 estabelece que os fornecedores de produtos de consumo duráveis ou não duráveis respondem solidariamente pelos vícios de qualidade ou quantidade que os tornem impróprios ao consumo.",
  "Não sendo o vício sanado no prazo máximo de trinta dias, pode o consumidor exigir substituição do produto, restituição imediata da quantia paga ou abatimento proporcional do preço.",
  "Conforme a Súmula 479 do STJ, as instituições financeiras respondem objetivamente pelos danos gerados por fortuito interno.",
  "",
  "Questão 12. (FGV - 2024 - TJSP) Assinale a alternativa correta sobre o prazo de vício:",
  "A) Trinta dias para duráveis.",
  "B) Noventa dias para duráveis.",
  "C) Cinco anos para vício aparente.",
  "D) Dez anos para qualquer vício.",
  "Gabarito: B. Comentário: a assertiva está correta conforme o art. 26.",
].join("\n");

const ESP_MOCK = {
  enunciado: "Lucas adquiriu um eletrodoméstico que apresentou vício de qualidade logo após a entrega. Considerando a Lei 8.078/1990, responda: a) qual a natureza da responsabilidade dos fornecedores? b) quais medidas Lucas pode exigir se o vício não for sanado no prazo legal?",
  espelho: {
    itens: [
      {
        titulo: "Responsabilidade solidária dos fornecedores",
        esperado: "SEGREDO_ESPELHO_ITEM1: Os fornecedores respondem solidariamente pelos vícios de qualidade ou quantidade.",
        trecho: "os fornecedores de produtos de consumo duráveis ou não duráveis respondem solidariamente pelos vícios de qualidade ou quantidade",
      },
      {
        titulo: "Alternativas após trinta dias",
        esperado: "SEGREDO_ESPELHO_ITEM2: O consumidor pode exigir substituição, restituição da quantia paga ou abatimento proporcional.",
        trecho: "Não sendo o vício sanado no prazo máximo de trinta dias, pode o consumidor exigir substituição do produto, restituição imediata da quantia paga ou abatimento proporcional do preço.",
      },
    ],
    criteriosGerais: ["SEGREDO_CRITERIO_GERAL: Citar expressamente a escolha alternativa do consumidor."],
    observacoes: "SEGREDO_OBS_ESPELHO: Aceitar menção equivalente à atualização monetária na restituição.",
  },
};

const ctx = await abrirPerfil("disc7-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
const corpos = [];
let modoMock = "normal";

await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (u.includes("generativelanguage.googleapis.com")) {
    const corpo = r.request().postData() || "";
    corpos.push(corpo);
    if (modoMock === "erro503") {
      return r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: 503, message: "high demand" } }) });
    }
    const ehGerarDisc = /ESPELHO DE CORREÇÃO PRÉVIO/.test(corpo);
    const ehCorrJson = /avaliando CADA item do ESPELHO PRÉVIO/.test(corpo);
    const ehSentenca = /prova prática de SENTENÇA/.test(corpo);
    if (ehGerarDisc) {
      return r.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(ESP_MOCK) }] } }], usageMetadata: { promptTokenCount: 500, candidatesTokenCount: 250 } }),
      });
    }
    if (ehCorrJson) {
      if (modoMock === "fallback_texto") {
        return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: "{json quebrado" }] } }] }) });
      }
      return r.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          candidates: [{
            content: {
              parts: [{
                text: JSON.stringify({
                  itens: [
                    { titulo: "Responsabilidade solidária dos fornecedores", situacao: "ENFRENTADO", observacao: "Acertou a solidariedade." },
                    { titulo: "Alternativas após trinta dias", situacao: "PARCIAL", observacao: "Faltou mencionar o abatimento." },
                  ],
                  mesoestrutura: "Boa organização em dois parágrafos.",
                  microestrutura: "Sem erros relevantes.",
                  nota: 8.2,
                  veredito: "Bom",
                  memoriaCalculo: "Bom domínio do tema.",
                  pontosFortes: ["Clareza na resposta."],
                  comoMelhorar: ["Indicar todas as três alternativas do § 1º."],
                }),
              }],
            },
          }],
        }),
      });
    }
    if (ehSentenca) {
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: "PETIÇÃO INICIAL: autor pleiteia indenização. CONTESTAÇÃO: réu alega excludente. Proferir sentença." }] } }] }) });
    }
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: "**1. Macroestrutura**\nCorreção textual recebida." }] } }] }) });
  }
  return r.continue();
});

const p = ctx.pages()[0] || await ctx.newPage();
const erros = [];
p.on("pageerror", (e) => erros.push(e.message));

await p.goto(APP, { waitUntil: "networkidle" });
await popular(p);
const ids = await p.evaluate(async (DOC_MISTO) => {
  const s = window.app.store;
  const st = s.get();
  st.config = { ...(st.config || {}), iaProvider: "gemini", iaKey: "chave-sintetica", iaModelo: "gemini-3.1-flash-lite" };
  st.redacoes = [{
    id: "red_legada_1",
    tipo: "discursiva",
    enunciado: "Questão antiga sem espelho",
    texto: "Resposta antiga salva em versão anterior do aplicativo.",
    correcao: { palavras: 8, paragrafos: 1, frases: 1, criterios: [], nota: "Métricas offline" },
    data: new Date().toISOString(),
  }];
  const t1 = st.topicos[0];
  const doc = s.addDocumento({ titulo: "Apostila CDC (FGV 2024)", texto: DOC_MISTO, topicoId: t1.id });
  localStorage.removeItem("mentor_disc_prefs_v1");
  await s.gravarAgora();
  return { t1: t1.id, docId: doc.id };
}, DOC_MISTO);

await p.reload({ waitUntil: "networkidle" });
await p.evaluate(() => window.app.navigate("correcao"));
await p.waitForSelector("#cor-enun");

// 1. Padrões iniciais + histórico legado renderizado sem erro
await p.click('[data-action="toggle-gen"]');
await p.waitForSelector("#ia-gen-box:not([hidden])");
const ini = await p.evaluate(() => {
  const btnGer = document.querySelector('#ia-gen-box [data-action="gerar-pergunta"]');
  const selLinhas = document.querySelector("#gen-linhas");
  const botaoDepoisDasOpcoes = !!(btnGer && selLinhas && (selLinhas.compareDocumentPosition(btnGer) & Node.DOCUMENT_POSITION_FOLLOWING));
  return {
    nivel: document.querySelector("#gen-nivel")?.value,
    formato: document.querySelector("#gen-formato")?.value,
    linhas: selLinhas?.value,
    matInfo: document.querySelector("#cor-gen-mat-info")?.textContent.trim() || "",
    temLegada: document.body.innerText.includes("Questão antiga sem espelho"),
    botaoDepoisDasOpcoes,
  };
});
ok("Padrões iniciais sem preferência salva: Médio, Dissertativa, 30 linhas estimadas, botão Gerar tema após opções e histórico legado intacto",
  ini.nivel === "medio" && ini.formato === "dissertativa" && ini.linhas === "30" && /1 material vinculado/.test(ini.matInfo) && ini.temLegada && ini.botaoDepoisDasOpcoes,
  JSON.stringify(ini));

// 2. Geração em tópico com material contendo questão real e banca -> D5 + espelho oculto
await p.selectOption("#gen-formato", "caso");
await p.click('[data-action="gerar-pergunta"]');
await p.waitForSelector("#cor-espelho-faixa");
const aposGerar = await p.evaluate(() => ({
  enun: document.querySelector("#cor-enun")?.value || "",
  faixa: document.querySelector("#cor-espelho-faixa")?.textContent.trim() || "",
  vazouEspelhoNoDOM: /SEGREDO_ESPELHO_ITEM1|SEGREDO_ESPELHO_ITEM2|SEGREDO_CRITERIO_GERAL|SEGREDO_OBS_ESPELHO/.test(document.body.innerText),
}));
const payloadGerar = corpos[corpos.length - 1] || "";
ok("Tópico com material envia teoria sanitizada (Lei 8.078/1990 + Súmula 479 STJ) e remove questão real e banca (D5)",
  /Lei 8\.078\/1990/.test(payloadGerar) && /Súmula 479 do STJ/.test(payloadGerar) && !/Questão 12|Gabarito: B|FGV|TJSP|VUNESP|CEBRASPE/i.test(payloadGerar));
ok("Espelho prévio fica oculto no DOM antes da correção e faixa discreta resume itens/nível/formato/linhas",
  /Lucas adquiriu/.test(aposGerar.enun) && /Espelho oculto/.test(aposGerar.faixa) && /2 itens/.test(aposGerar.faixa) && !aposGerar.vazouEspelhoNoDOM,
  JSON.stringify({ faixa: aposGerar.faixa, vazou: aposGerar.vazouEspelhoNoDOM }));

// 3. Contador com estimativa de linhas + edição do enunciado -> aviso + confirmação explícita ao corrigir
const respostaTxt = "Os fornecedores respondem de forma solidária pelos vícios de qualidade do produto durável segundo o Código de Defesa do Consumidor, podendo o consumidor exigir a troca após trinta dias sem reparo.";
await p.fill("#cor-texto", respostaTxt);
const cntTxt = await p.textContent("#cor-contador");
ok("Contador exibe palavras e estimativa aproximada de linhas (/ 30 linhas estimadas)",
  /palavras.*linhas estimadas/.test(cntTxt || ""), cntTxt);

// Edita o enunciado -> exibe aviso + confirmação explícita ao clicar Corrigir
await p.fill("#cor-enun", aposGerar.enun + " Responda em dois parágrafos.");
await p.waitForSelector('[data-action="desvincular-espelho"]');
await p.click('[data-action="corrigir"]');
await p.waitForSelector('.modal [data-c="cancel"]');
await p.click('.modal [data-c="cancel"]'); // cancelar NÃO dispara correção
await p.waitForTimeout(150);
const qtdAposCanc = await p.evaluate(() => window.app.store.get().redacoes.length);
ok("Editar enunciado mostra aviso e cancelar confirmação não dispara correção", qtdAposCanc === 1);

// Agora confirma uso do espelho original -> corrige contra o espelho prévio
await p.click('[data-action="corrigir"]');
await p.waitForSelector('.modal [data-c="ok"]');
await p.click('.modal [data-c="ok"]');
await p.waitForFunction(() => window.app.store.get().redacoes.length === 2, { timeout: 10000 });
await p.waitForTimeout(200);
const hist1 = await p.evaluate(() => {
  const item = document.querySelector(".correcao-item");
  const det = item?.querySelector(".cor-espelho");
  if (det) det.open = true;
  // Frente 66 (D-66a): o espelho estruturado aparece item a item em .cor-mentor (.cor-itens), não mais como
  // markdown em .cor-feedback-txt; e o % dos itens fica no placar (.cor-kpi-itens). Mesmo conteúdo exigido.
  const fbTxt = item?.querySelector(".cor-mentor")?.textContent || "";
  const fbLis = item?.querySelectorAll(".cor-mentor .cor-itens li").length || 0;
  const notaTxt = item?.querySelector(".cor-nota-tag")?.textContent || "";
  return {
    pct: item?.querySelector(".cor-kpi-itens")?.textContent.trim() || "",
    espelhoVisivelAposAbrir: /SEGREDO_ESPELHO_ITEM1/.test(det?.textContent || ""),
    temNotaHeuristica: /não substitui conferência jurídica/.test(det?.textContent || ""),
    temTabelaCrua: /\| --- \||\| Item \|/.test(fbTxt),
    fbLis,
    notaQuebrada: /\(,\s*confira/.test(notaTxt),
    notaTxt: notaTxt.trim(),
  };
});
ok("Correção guiada pelo espelho prévio exibe 75% dos itens, lista renderizada sem tabela crua, nota limpa e revela «Ver espelho esperado»",
  hist1.pct.includes("75%") && hist1.espelhoVisivelAposAbrir && hist1.temNotaHeuristica && !hist1.temTabelaCrua && hist1.fbLis >= 2 && !hist1.notaQuebrada, JSON.stringify(hist1));

// 4. Briefing curto legítimo em fonte === "escrito" é preservado (não exige temTeoria)
await p.fill("#cor-enun", "vício oculto no CDC");
await p.click('[data-action="toggle-gen"]');
await p.waitForSelector("#ia-gen-box:not([hidden])");
await p.selectOption("#gen-fonte", "escrito");
const c4 = corpos.length;
await p.click('[data-action="gerar-pergunta"]');
await p.waitForSelector("#cor-espelho-faixa");
// Onda 4: depois da geração vem a segunda leitura (revisor); o briefing tem de estar no pedido de GERAÇÃO.
const pedGer4 = corpos.slice(c4).find((c) => /ESPELHO DE CORREÇÃO PRÉVIO/.test(c)) || "";
ok("Briefing curto legítimo em «O que eu escrevi acima» é aceito e gera enunciado com espelho",
  /vício oculto no CDC/i.test(pedGer4));

// 5. Fallback para texto livre na correção com espelho prévio -> sem %, mas preserva «Ver espelho esperado»
modoMock = "fallback_texto";
await p.fill("#cor-texto", respostaTxt);
await p.click('[data-action="corrigir"]');
await p.waitForFunction(() => window.app.store.get().redacoes.length === 3, { timeout: 10000 });
await p.waitForTimeout(200);
const histFall = await p.evaluate(() => {
  const item = document.querySelector(".correcao-item");
  return {
    temPct: !!item?.querySelector(".cor-kpi-itens"),
    temEspelhoPrevio: !!item?.querySelector(".cor-espelho"),
    temTextoLivre: /Correção textual recebida/.test(item?.textContent || ""),
  };
});
ok("Fallback texto livre na correção não inventa percentual e preserva «Ver espelho esperado» no histórico",
  !histFall.temPct && histFall.temEspelhoPrevio && histFall.temTextoLivre, JSON.stringify(histFall));

// 6. Falha técnica na geração preserva o rascunho atual
modoMock = "erro503";
await p.fill("#cor-enun", "Rascunho importante do aluno");
await p.fill("#cor-texto", "Texto em andamento que não pode sumir em falha técnica.");
await p.click('[data-action="toggle-gen"]');
await p.waitForSelector("#ia-gen-box:not([hidden])");
await p.selectOption("#gen-fonte", "livre");
await p.fill("#gen-alvo", "prescrição civil");
await p.click('[data-action="gerar-pergunta"]');
await p.waitForTimeout(500);
const aposErro = await p.evaluate(() => ({
  enun: document.querySelector("#cor-enun")?.value || "",
  texto: document.querySelector("#cor-texto")?.value || "",
}));
ok("Falha técnica na geração preserva enunciado e resposta já digitados",
  aposErro.enun === "Rascunho importante do aluno" && /não pode sumir/.test(aposErro.texto));

// 7. Regressão: Sentença cível preserva cronômetro 4 h, oculta Formato/Linhas e respeita D5
modoMock = "normal";
await p.selectOption("#gen-tipo", "sentenca-civel");
await p.waitForSelector('[data-action="cronometrar-prova"]');
const sentUI = await p.evaluate(() => ({
  temCrono4h: !!document.querySelector('[data-action="cronometrar-prova"]'),
  temFormato: !!document.querySelector("#gen-formato"),
  temLinhas: !!document.querySelector("#gen-linhas"),
}));
await p.click('[data-action="toggle-gen"]');
await p.selectOption("#gen-fonte", "livre");
await p.fill("#gen-alvo", "responsabilidade civil");
await p.click('[data-action="gerar-pergunta"]');
await p.waitForFunction(() => /PETIÇÃO INICIAL/.test(document.querySelector("#cor-enun")?.value || ""), { timeout: 10000 });
ok("Sentença cível preservada (cronômetro 4 h, sem Formato/Linhas, prompt sem TJSP/VUNESP)",
  sentUI.temCrono4h && !sentUI.temFormato && !sentUI.temLinhas && !/TJSP|VUNESP/i.test(corpos[corpos.length - 1] || ""),
  JSON.stringify(sentUI));

ok("sem erro de JavaScript", erros.length === 0, erros.join(" | "));
await ctx.close();
const falhas = res.filter((x) => x.startsWith("FALHA"));
console.log(`\n${res.length - falhas.length} OK, ${falhas.length} FALHA`);
if (falhas.length) process.exit(1);

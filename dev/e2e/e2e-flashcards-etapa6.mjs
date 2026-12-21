// Ponta a ponta da Etapa 6 (Flashcards: ressalvas da 2B, 4 níveis, qualidade, reposição limitada,
// falha parcial com «Tentar de novo» sem duplicar e textos neutros/precisos para níveis mistos).
import { abrirPerfil } from "./perfil.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { popular } from "./popular.mjs";

const CANAL = process.env.E2E_CANAL || "msedge";
const OUT = process.argv[2] || path.join(os.tmpdir(), "mentor-e2e-fc6");
const APP = process.argv[3] || process.env.E2E_APP || "http://localhost:1420";
fs.mkdirSync(OUT, { recursive: true });
const res = [];
const ok = (n, c, x = "") => { const l = `${c ? "OK   " : "FALHA"} ${n}${x ? " · " + x : ""}`; res.push(l); console.log(l); };

const PARTE_1 = "PARTE_UM_CIVIL. Na responsabilidade civil, a pretensão de reparação civil prescreve em três anos contados da ciência do dano e de sua autoria. A renúncia da prescrição só vale depois que ela se consumar e sem prejuízo de terceiro. A evicção nos contratos onerosos garante ao adquirente a perda da coisa por sentença judicial. O vício redibitório é o defeito oculto que torna a coisa imprópria ao uso ou diminui o valor. ".repeat(48); // Onda 4: ~20 mil, para dar duas partes com o pedido de 24 mil (eram 12 × com partes de 6 mil)
const PARTE_2 = "PARTE_DOIS_OBJETIVA. A responsabilidade civil objetiva dispensa a demonstração de culpa nos casos previstos em lei ou quando a atividade implicar risco. A interrupção da prescrição somente poderá ocorrer uma vez pelo despacho que ordenar a citação. ".repeat(80);
const DOC_CURTO = "A pretensão de reparação civil prescreve em três anos contados da ciência do dano e de sua autoria. A renúncia da prescrição só vale depois que ela se consumar e sem prejuízo de terceiro.";
const DOC_GRANDE = `${PARTE_1}\n\n${PARTE_2}`;
const DOC_OUTRO = "PARTE_UM_CIVIL. A pretensão de reparação civil prescreve em três anos contados da ciência do dano e de sua autoria. Conteúdo de outro documento.";

const ctx = await abrirPerfil("fc6-", { ...(CANAL === "chromium" ? {} : { channel: CANAL }), headless: true, serviceWorkers: "block", viewport: { width: 1366, height: 860 } });
let cenario = "reposicao";
let chamadas = 0;
const corpos = [];

await ctx.route("**/*", async (r) => {
  const u = r.request().url();
  if (u.includes("generativelanguage.googleapis.com")) {
    const corpo = r.request().postData() || "";
    // Onda 2: a revisão da IA (pedido à parte) confirma tudo e fica fora da contagem do roteiro deste teste.
    if (/professor revisor/.test(corpo)) {
      let lista = [];
      try { const b = JSON.parse(corpo), t = b.contents.flatMap((c) => c.parts.map((x) => x.text || "")).join(""); lista = JSON.parse(t.slice(t.indexOf("A REVISAR (JSON):") + 17).trim()); } catch (_) {}
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ pareceres: lista.map((x) => ({ idx: x.idx, veredito: "ok", motivo: "confere (simulado)" })) }) }] } }] }) });
    }
    corpos.push(corpo);
    chamadas++;
    const naParte2 = /PARTE_DOIS_OBJETIVA/.test(corpo);

    if (cenario === "reposicao") {
      // Chamada 1: 1 bom + 1 ruim (sim/não seco -> descartado por qualidade) -> dispara 1 reposição automática!
      if (chamadas === 1) {
        return r.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            candidates: [{
              content: {
                parts: [{
                  text: JSON.stringify({
                    cards: [
                      { conceito: "Prescrição civil", tipo: "lembranca", regras: ["A pretensão de reparação civil prescreve em três anos contados da ciência do dano"], frente: "Qual o prazo prescricional da reparação civil?", verso: "Três anos contados da ciência do dano e de sua autoria.", trecho: "A pretensão de reparação civil prescreve em três anos contados da ciência do dano e de sua autoria." },
                      { conceito: "Renúncia inválida", tipo: "lembranca", regras: ["A renúncia da prescrição só vale depois que ela se consumar"], frente: "Vale renunciar à prescrição antes da consumação?", verso: "Não.", trecho: "A renúncia da prescrição só vale depois que ela se consumar e sem prejuízo de terceiro." },
                    ],
                    suportados: 2,
                    motivo: "",
                  }),
                }],
              },
            }],
          }),
        });
      }
      // Chamada 2 (reposição automática): devolve cartão válido que completa n=2!
      return r.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          candidates: [{
            content: {
              parts: [{
                text: JSON.stringify({
                  cards: [
                    { conceito: "Renúncia da prescrição", tipo: "lembranca", regras: ["A renúncia da prescrição só vale depois que ela se consumar e sem prejuízo de terceiro"], frente: "Quando a renúncia da prescrição tem validade?", verso: "Somente depois que ela se consumar e sem prejuízo de terceiro.", trecho: "A renúncia da prescrição só vale depois que ela se consumar e sem prejuízo de terceiro." },
                  ],
                  suportados: 1,
                  motivo: "",
                }),
              }],
            },
          }],
        }),
      });
    }

    if (cenario === "falha_parcial") {
      // Na rodada 1: 1ª parte entrega 1 cartão válido; 2ª parte falha (429 cota) em todas as tentativas.
      if (chamadas >= 2) {
        return r.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: { code: 429, message: "RESOURCE_EXHAUSTED quota limit" } }) });
      }
      return r.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          candidates: [{
            content: {
              parts: [{
                text: JSON.stringify({
                  cards: [
                    naParte2
                      ? { conceito: "Responsabilidade objetiva", tipo: "lembranca", regras: [], frente: "Quando a responsabilidade civil objetiva dispensa culpa?", verso: "Nos casos previstos em lei ou quando a atividade implicar risco.", trecho: "A responsabilidade civil objetiva dispensa a demonstração de culpa nos casos previstos em lei ou quando a atividade implicar risco." }
                      : { conceito: "Prazo reparação", tipo: "lembranca", regras: [], frente: "Qual o prazo da pretensão de reparação civil?", verso: "Três anos contados da ciência do dano e de sua autoria.", trecho: "A pretensão de reparação civil prescreve em três anos contados da ciência do dano e de sua autoria." },
                  ],
                  suportados: 1,
                  motivo: "",
                }),
              }],
            },
          }],
        }),
      });
    }

    if (cenario === "falha_parcial_ok") {
      return r.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          candidates: [{
            content: {
              parts: [{
                text: JSON.stringify({
                  cards: [
                    naParte2
                      ? { conceito: "Responsabilidade objetiva", tipo: "lembranca", regras: [], frente: "Quando a responsabilidade civil objetiva dispensa culpa?", verso: "Nos casos previstos em lei ou quando a atividade implicar risco.", trecho: "A responsabilidade civil objetiva dispensa a demonstração de culpa nos casos previstos em lei ou quando a atividade implicar risco." }
                      : { conceito: "Prazo reparação", tipo: "lembranca", regras: [], frente: "Qual o prazo da pretensão de reparação civil?", verso: "Três anos contados da ciência do dano e de sua autoria.", trecho: "A pretensão de reparação civil prescreve em três anos contados da ciência do dano e de sua autoria." },
                  ],
                  suportados: 1,
                  motivo: "",
                }),
              }],
            },
          }],
        }),
      });
    }

    if (cenario === "muito_dificil_misto") {
      // Devolve 1 Faixa 4 (muito difícil), 1 Faixa 3 (difícil) e 1 Faixa 2 (médio) para pedido de 3 muito difíceis -> abre janela com composição precisa!
      return r.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          candidates: [{
            content: {
              parts: [{
                text: JSON.stringify({
                  cards: [
                    {
                      conceito: "Encadeamento prescrição e renúncia",
                      tipo: "aplicacao",
                      regras: [
                        "A pretensão de reparação civil prescreve em três anos contados da ciência do dano e de sua autoria",
                        "A renúncia da prescrição só vale depois que ela se consumar e sem prejuízo de terceiro",
                      ],
                      frente: "João sofreu dano e renunciou à prescrição dois anos após a ciência do dano. A renúncia vale?",
                      verso: "Não: o prazo prescricional é de três anos da ciência do dano, e a renúncia só vale depois que a prescrição se consumar.",
                      trecho: "A renúncia da prescrição só vale depois que ela se consumar e sem prejuízo de terceiro.",
                    },
                    {
                      conceito: "Caso de responsabilidade objetiva",
                      tipo: "aplicacao",
                      regras: ["A responsabilidade civil objetiva dispensa a demonstração de culpa nos casos previstos em lei"],
                      frente: "Maria exerce atividade de risco e causou dano sem culpa. Precisa provar culpa para indenizar?",
                      verso: "Não: a responsabilidade civil objetiva dispensa a demonstração de culpa quando a atividade implicar risco.",
                      trecho: "A responsabilidade civil objetiva dispensa a demonstração de culpa nos casos previstos em lei ou quando a atividade implicar risco.",
                    },
                    {
                      conceito: "Efeito do despacho",
                      tipo: "lembranca",
                      regras: ["A interrupção da prescrição somente poderá ocorrer uma vez pelo despacho que ordenar a citação"],
                      frente: "Qual o efeito do despacho que ordenar a citação sobre a prescrição?",
                      verso: "Interrompe a prescrição, o que somente poderá ocorrer uma vez.",
                      trecho: "A interrupção da prescrição somente poderá ocorrer uma vez pelo despacho que ordenar a citação.",
                    },
                  ],
                  suportados: 3,
                  motivo: "Apenas um cartão combinou duas regras.",
                }),
              }],
            },
          }],
        }),
      });
    }

    if (cenario === "multi_falha" || cenario === "multi_ok") {
      const ehFonteB = /FONTE_B_PENAL/.test(corpo);
      if (ehFonteB && cenario === "multi_falha") {
        return r.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: { code: 429, message: "RESOURCE_EXHAUSTED quota limit" } }) });
      }
      const cards = ehFonteB
        ? [
            { conceito: "Furto simples", tipo: "lembranca", regras: [], frente: "O que caracteriza o furto simples na Fonte B?", verso: "Subtrair coisa alheia móvel para si ou para outrem sem violência.", trecho: "O furto simples consiste em subtrair coisa alheia móvel para si ou para outrem sem violência." },
            { conceito: "Roubo próprio", tipo: "lembranca", regras: [], frente: "O que distingue o roubo próprio na Fonte B?", verso: "Subtração de coisa móvel mediante grave ameaça ou violência à pessoa.", trecho: "O roubo próprio ocorre mediante grave ameaça ou violência à pessoa na subtração." },
          ]
        : [
            { conceito: "Prescrição Fonte A", tipo: "lembranca", regras: [], frente: "Qual o prazo de reparação civil na Fonte A?", verso: "Três anos contados da ciência do dano e de sua autoria.", trecho: "A pretensão de reparação civil prescreve em três anos contados da ciência do dano e de sua autoria." },
            { conceito: "Renúncia Fonte A", tipo: "lembranca", regras: [], frente: "Quando vale a renúncia da prescrição na Fonte A?", verso: "Somente depois de consumada e sem prejuízo de terceiro.", trecho: "A renúncia da prescrição só vale depois que ela se consumar e sem prejuízo de terceiro." },
          ];
      return r.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ cards, suportados: cards.length, motivo: "" }) }] } }] }),
      });
    }

    if (cenario === "sempre_falha") {
      return r.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: { code: 429, message: "RESOURCE_EXHAUSTED quota limit" } }) });
    }

    if (cenario === "mat_multi_falha" || cenario === "mat_multi_ok") {
      const ehBloco2 = /BLOCO_DOIS_CONTRATOS/.test(corpo);
      if (ehBloco2 && cenario === "mat_multi_falha") {
        return r.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: { code: 429, message: "RESOURCE_EXHAUSTED quota limit" } }) });
      }
      const cards = ehBloco2
        ? [
            { conceito: "Evicção bloco 2", tipo: "lembranca", regras: [], frente: "O que garante a evicção nos contratos onerosos (Bloco 2)?", verso: "Garante ao adquirente a perda da coisa por sentença judicial.", trecho: "A evicção nos contratos onerosos garante ao adquirente a perda da coisa por sentença judicial." },
            { conceito: "Vício redibitório bloco 2", tipo: "lembranca", regras: [], frente: "O que é vício redibitório no Bloco 2?", verso: "Defeito oculto que torna a coisa imprópria ao uso ou diminui o valor.", trecho: "O vício redibitório é o defeito oculto que torna a coisa imprópria ao uso ou diminui o valor." },
          ]
        : [
            { conceito: "Prescrição bloco 1", tipo: "lembranca", regras: [], frente: "Qual o prazo da reparação civil no Bloco 1?", verso: "Três anos contados da ciência do dano e de sua autoria.", trecho: "A pretensão de reparação civil prescreve em três anos contados da ciência do dano e de sua autoria." },
            { conceito: "Renúncia bloco 1", tipo: "lembranca", regras: [], frente: "Quando vale a renúncia no Bloco 1?", verso: "Somente depois de consumada e sem prejuízo de terceiro.", trecho: "A renúncia da prescrição só vale depois que ela se consumar e sem prejuízo de terceiro." },
          ];
      return r.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ cards, suportados: cards.length, motivo: "" }) }] } }] }),
      });
    }

    if (cenario === "doc_longo_partes") {
      const cards = naParte2
        ? [
            { conceito: "P2_1", tipo: "lembranca", regras: [], frente: "Quando a responsabilidade objetiva dispensa culpa (Parte 2)?", verso: "Nos casos previstos em lei ou quando a atividade implicar risco.", trecho: "A responsabilidade civil objetiva dispensa a demonstração de culpa nos casos previstos em lei ou quando a atividade implicar risco." },
            { conceito: "P2_2", tipo: "lembranca", regras: [], frente: "Quantas vezes ocorre a interrupção da prescrição (Parte 2)?", verso: "Somente uma vez pelo despacho que ordenar a citação.", trecho: "A interrupção da prescrição somente poderá ocorrer uma vez pelo despacho que ordenar a citação." },
          ]
        : [
            { conceito: "P1_1", tipo: "lembranca", regras: [], frente: "Qual o prazo prescricional da reparação civil (Parte 1)?", verso: "Três anos contados da ciência do dano e de sua autoria.", trecho: "A pretensão de reparação civil prescreve em três anos contados da ciência do dano e de sua autoria." },
            { conceito: "P1_2", tipo: "lembranca", regras: [], frente: "Quando vale a renúncia da prescrição (Parte 1)?", verso: "Somente depois que ela se consumar e sem prejuízo de terceiro.", trecho: "A renúncia da prescrição só vale depois que ela se consumar e sem prejuízo de terceiro." },
            { conceito: "P1_3", tipo: "lembranca", regras: [], frente: "O que garante a evicção em contratos onerosos (Parte 1 sobra A)?", verso: "Garante ao adquirente a perda da coisa por sentença judicial.", trecho: "A evicção nos contratos onerosos garante ao adquirente a perda da coisa por sentença judicial." },
            { conceito: "P1_4", tipo: "lembranca", regras: [], frente: "O que é vício redibitório (Parte 1 sobra B)?", verso: "Defeito oculto que torna a coisa imprópria ao uso ou diminui o valor.", trecho: "O vício redibitório é o defeito oculto que torna a coisa imprópria ao uso ou diminui o valor." },
          ];
      return r.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ cards, suportados: cards.length, motivo: "" }) }] } }] }),
      });
    }

    if (cenario === "fonte_a_excede") {
      const ehFonteB = /FONTE_B_EXCEDE/.test(corpo);
      const cards = ehFonteB
        ? [
            { conceito: "FB1", tipo: "lembranca", regras: [], frente: "Qual o conceito de furto na Fonte B?", verso: "Subtrair coisa alheia móvel sem violência.", trecho: "O furto simples consiste em subtrair coisa alheia móvel sem violência." },
            { conceito: "FB2", tipo: "lembranca", regras: [], frente: "Qual o conceito de roubo na Fonte B?", verso: "Subtração mediante grave ameaça ou violência à pessoa.", trecho: "O roubo próprio ocorre mediante grave ameaça ou violência à pessoa." },
          ]
        : [
            { conceito: "FA1", tipo: "lembranca", regras: [], frente: "Qual o prazo da reparação civil na Fonte A?", verso: "Três anos contados da ciência do dano.", trecho: "A pretensão de reparação civil prescreve em três anos contados da ciência do dano." },
            { conceito: "FA2", tipo: "lembranca", regras: [], frente: "Quando vale a renúncia da prescrição na Fonte A?", verso: "Somente depois de consumada e sem prejuízo de terceiro.", trecho: "A renúncia da prescrição só vale depois que ela se consumar e sem prejuízo de terceiro." },
            { conceito: "FA3", tipo: "lembranca", regras: [], frente: "O que garante a evicção na Fonte A?", verso: "Protege o adquirente contra a perda da coisa por sentença.", trecho: "A evicção garante ao adquirente a perda da coisa por sentença judicial." },
            { conceito: "FA4", tipo: "lembranca", regras: [], frente: "O que é vício redibitório na Fonte A?", verso: "Defeito oculto que torna a coisa imprópria ao uso.", trecho: "O vício redibitório é o defeito oculto que torna a coisa imprópria ao uso." },
          ];
      return r.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ cards, suportados: cards.length, motivo: "" }) }] } }] }),
      });
    }

    if (cenario === "extras_7") {
      const cards = [
        { conceito: "C1", tipo: "lembranca", regras: [], frente: "Qual o prazo prescricional da reparação civil (1)?", verso: "Três anos contados da ciência do dano.", trecho: "A pretensão de reparação civil prescreve em três anos contados da ciência do dano e de sua autoria." },
        { conceito: "C2", tipo: "lembranca", regras: [], frente: "Quando vale a renúncia da prescrição (2)?", verso: "Depois de consumada e sem prejuízo de terceiro.", trecho: "A renúncia da prescrição só vale depois que ela se consumar e sem prejuízo de terceiro." },
        { conceito: "C3", tipo: "lembranca", regras: [], frente: "Qual o fundamento da responsabilidade objetiva por risco (3)?", verso: "Dispensa culpa quando a atividade implicar risco.", trecho: "A responsabilidade civil objetiva dispensa a demonstração de culpa nos casos previstos em lei ou quando a atividade implicar risco." },
        { conceito: "C4", tipo: "lembranca", regras: [], frente: "Quantas vezes a prescrição pode ser interrompida (4)?", verso: "Somente uma vez pelo despacho que ordenar a citação.", trecho: "A interrupção da prescrição somente poderá ocorrer uma vez pelo despacho que ordenar a citação." },
        { conceito: "C5", tipo: "lembranca", regras: [], frente: "O que garante a evicção em contratos onerosos (5)?", verso: "Protege o adquirente contra perda da coisa por sentença.", trecho: "A evicção nos contratos onerosos garante ao adquirente a perda da coisa por sentença judicial." },
        { conceito: "C6", tipo: "lembranca", regras: [], frente: "Como se caracteriza o vício redibitório (6)?", verso: "Defeito oculto que torna a coisa imprópria ao uso.", trecho: "O vício redibitório é o defeito oculto que torna a coisa imprópria ao uso ou diminui o valor." },
        { conceito: "C7", tipo: "lembranca", regras: [], frente: "Qual o efeito do inadimplemento absoluto (7)?", verso: "Autoriza a resolução contratual por inutilidade ao credor.", trecho: "O inadimplemento absoluto torna a prestação inútil ao credor e autoriza resolução contratual." },
      ];
      return r.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ cards, suportados: 7, motivo: "" }) }] } }] }),
      });
    }

    // cenario === "segunda_parte": devolve cartão da parte 2
    return r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                cards: [
                  {
                    conceito: naParte2 ? "Interrupção única" : "Prazo repetido",
                    tipo: "lembranca",
                    regras: [],
                    frente: naParte2 ? "Quantas vezes a prescrição pode ser interrompida?" : "Qual o prazo de reparação?",
                    verso: naParte2 ? "Somente uma vez, pelo despacho que ordenar a citação." : "Três anos.",
                    trecho: naParte2
                      ? "A interrupção da prescrição somente poderá ocorrer uma vez pelo despacho que ordenar a citação."
                      : "A pretensão de reparação civil prescreve em três anos contados da ciência do dano e de sua autoria.",
                  },
                ],
                suportados: 1,
                motivo: "",
              }),
            }],
          },
        }],
      }),
    });
  }
  return r.continue();
});

const p = ctx.pages()[0] || await ctx.newPage();
const erros = [];
p.on("pageerror", (e) => erros.push(e.message));
await p.goto(APP, { waitUntil: "networkidle" });
await popular(p);

const ids = await p.evaluate(({ DOC_CURTO, DOC_GRANDE, DOC_OUTRO }) => {
  const s = window.app.store;
  const st = s.get();
  st.config = { ...(st.config || {}), iaProvider: "gemini", iaKey: "chave-sintetica", iaModelo: "gemini-3.1-flash-lite" };
  st.flashcards = [];
  const t1 = st.topicos[0];
  const docCurto = s.addDocumento({ titulo: "Apostila Curta", texto: DOC_CURTO, topicoId: t1.id });
  const docGrande = s.addDocumento({ titulo: "Apostila Grande", texto: DOC_GRANDE, topicoId: t1.id });
  const docOutro = s.addDocumento({ titulo: "Outro Documento", texto: DOC_OUTRO, topicoId: t1.id });
  // Cartão manual (não pode receber geracao/trecho) + cartão de OUTRO documento com trecho coincidente da Parte 1
  const manual = s.addFlashcard({ frente: "Manual puro?", verso: "Resposta manual.", topicoId: t1.id });
  const outro = s.addFlashcard({
    frente: "Do outro doc?",
    verso: "Três anos.",
    topicoId: t1.id,
    fonte: { tipo: "documento", id: docOutro.id, titulo: "Outro Documento" },
    trecho: "A pretensão de reparação civil prescreve em três anos contados da ciência do dano e de sua autoria.",
  });
  return s.gravarAgora().then(() => ({ docCurto: docCurto.id, docGrande: docGrande.id, docOutro: docOutro.id, t1: t1.id, manualId: manual.id, outroId: outro.id }));
}, { DOC_CURTO, DOC_GRANDE, DOC_OUTRO });

// 1. Reposição automática (1 chamada extra em doc de 1 parte = 2 chamadas totais) completa n=2 sem abrir janela + salva trecho e geracao.nivelPedido explicitamente + não contamina cartão manual
cenario = "reposicao";
chamadas = 0;
corpos.length = 0;
const r1 = await p.evaluate(async ({ docCurto }) => {
  const s = window.app.store;
  const criados = await s.gerarFlashcardsDeDoc(docCurto, 2, "facil");
  const manual = s.get().flashcards.find((x) => x.frente === "Manual puro?");
  return {
    qtd: criados.length,
    temTrecho: criados.every((c) => typeof c.trecho === "string" && c.trecho.length > 20),
    temGer: criados.every((c) => c.geracao && c.geracao.nivelPedido === "facil"),
    manualLimpo: !("trecho" in manual) && !("geracao" in manual),
  };
}, ids);
ok("Reposição automática completa lote após descarte de sim/não seco, grava trecho/geracao.nivelPedido e preserva cartão manual",
  chamadas === 2 && r1.qtd === 2 && r1.temTrecho && r1.temGer && r1.manualLimpo && /AJUSTE DE REPOSIÇÃO/.test(corpos[1]),
  JSON.stringify({ chamadas, ...r1 }));

// 2. Documento grande com cartão salvo na Parte 1: próximo lote no mesmo documento avança para a Parte 2 (e cartão do outro documento não interfere)
await p.evaluate(({ docGrande, t1 }) => {
  window.app.store.addFlashcard({
    frente: "Já salvo na parte 1?",
    verso: "Três anos.",
    topicoId: t1,
    fonte: { tipo: "documento", id: docGrande, titulo: "Apostila Grande" },
    trecho: "A pretensão de reparação civil prescreve em três anos contados da ciência do dano e de sua autoria.",
    geracao: { nivelPedido: "facil" },
  });
}, ids);
cenario = "segunda_parte";
chamadas = 0;
corpos.length = 0;
const r2 = await p.evaluate(async ({ docGrande }) => {
  const criados = await window.app.store.gerarFlashcardsDeDoc(docGrande, 1, "medio");
  return { qtd: criados.length, frente: criados[0]?.frente || "" };
}, ids);
ok("Segundo lote no mesmo documento prioriza Parte 2 ainda não coberta",
  r2.qtd === 1 && /PARTE_DOIS_OBJETIVA/.test(corpos[0]) && /interrompida/.test(r2.frente),
  JSON.stringify({ chamadas, r2 }));

// 3. Falha parcial na 2ª parte: abre janela SEM culpar a fonte, preserva prontos, e «Tentar de novo» completa sem duplicação!
await p.evaluate(() => { window.app.store.get().flashcards = []; window.app.store.get().config._esperasInsistir = [100, 100]; }); // Onda 5: o sistema insiste sozinho; aqui, esperas curtas
cenario = "falha_parcial";
chamadas = 0;
corpos.length = 0;
const promFalha = p.evaluate(async ({ docGrande }) => {
  const criados = await window.app.store.gerarFlashcardsDeDoc(docGrande, 2, "facil");
  return { qtd: criados.length, frentes: criados.map((c) => c.frente) };
}, ids);
await p.waitForSelector(".fc-decisao");
const modalFalha = await p.evaluate(() => ({
  titulo: document.querySelector("#fc-dec-t")?.textContent.trim() || "",
  texto: document.querySelector(".fc-decisao-tx")?.textContent.trim() || "",
  botoes: [...document.querySelectorAll(".fc-decisao [data-v]")].map((b) => b.dataset.v),
  gravadosAntes: window.app.store.get().flashcards.length,
}));
ok("Falha parcial preserva cartão pronto, não grava antes da escolha, não culpa a fonte e oferece Tentar de novo",
  /1 flashcard ficou pronto/.test(modalFalha.titulo) && !/A fonte sustenta/.test(modalFalha.titulo)
  && /falhou antes de terminar/i.test(modalFalha.texto) && modalFalha.botoes.includes("repetir") && modalFalha.gravadosAntes === 0,
  JSON.stringify(modalFalha));

cenario = "falha_parcial_ok";
await p.click('.fc-decisao [data-v="repetir"]');
const rFalha = await promFalha;
ok("«Tentar de novo» após falha parcial completa o lote somando aos prontos sem duplicar",
  rFalha.qtd === 2 && new Set(rFalha.frentes).size === 2, JSON.stringify(rFalha));

// 4. Muito difícil insuficiente: janela lista composição precisa (difícil e médio, SEM chamar de «lembrança direta») e «Criar misto» grava os 3
await p.evaluate(() => { window.app.store.get().flashcards = []; });
cenario = "muito_dificil_misto";
chamadas = 0;
const promMD = p.evaluate(async ({ docGrande }) => {
  const criados = await window.app.store.gerarFlashcardsDeDoc(docGrande, 3, "muito_dificil");
  return { qtd: criados.length, nivelPedido: criados[0]?.geracao?.nivelPedido };
}, ids);
await p.waitForSelector(".fc-decisao");
const modalMD = await p.evaluate(() => ({
  titulo: document.querySelector("#fc-dec-t")?.textContent.trim() || "",
  texto: document.querySelector(".fc-decisao-tx")?.textContent.trim() || "",
  mistoTxt: document.querySelector('.fc-decisao [data-v="misto"]')?.textContent.trim() || "",
  gravadosAntes: window.app.store.get().flashcards.length,
}));
ok("Muito difícil insuficiente mostra composição real (difícil e médio, sem chamar de lembrança direta) e não grava antes da escolha",
  /muito difícil/.test(modalMD.titulo) && /1 difícil e 1 médio/.test(modalMD.texto) && !/lembrança direta/.test(modalMD.texto)
  && /Criar 3 mistos/.test(modalMD.mistoTxt) && modalMD.gravadosAntes === 0,
  JSON.stringify(modalMD));

await p.click('.fc-decisao [data-v="misto"]');
const rMD = await promMD;
ok("«Criar 3 mistos» grava os 3 cartões com geracao.nivelPedido='muito_dificil'",
  rMD.qtd === 3 && rMD.nivelPedido === "muito_dificil", JSON.stringify(rMD));

// 5. Geração multi-fonte (2 fontes, n=4 -> fatia 2 + 2): Fonte A conclui parte 0, Fonte B falha na parte 0;
// «Tentar de novo» NÃO rechama Fonte A nem faz Fonte B pular sua parte 0, e completa exatamente 4 cartões!
await p.evaluate(() => { window.app.store.get().flashcards = []; });
cenario = "multi_falha";
chamadas = 0;
corpos.length = 0;
const promMulti = p.evaluate(async ({ t1 }) => {
  const s = window.app.store;
  const txtA = "FONTE_A_CIVIL. A pretensão de reparação civil prescreve em três anos contados da ciência do dano e de sua autoria. A renúncia da prescrição só vale depois que ela se consumar e sem prejuízo de terceiro.";
  const txtB = "FONTE_B_PENAL. O furto simples consiste em subtrair coisa alheia móvel para si ou para outrem sem violência. O roubo próprio ocorre mediante grave ameaça ou violência à pessoa na subtração.";
  const dA = s.addDocumento({ titulo: "Fonte A Civil", texto: txtA, topicoId: t1 });
  const dB = s.addDocumento({ titulo: "Fonte B Penal", texto: txtB, topicoId: t1 });
  const escopo = {
    modo: "multi",
    texto: `${txtA}\n\n${txtB}`,
    partes: [txtA, txtB],
    docIds: [dA.id, dB.id],
    topicoId: t1,
    contexto: "Civil e Penal",
    fonte: { tipo: "varios", titulo: "Fonte A + Fonte B" },
  };
  const criados = await s.gerarFlashcardsDeEscopo(escopo, 4, "facil");
  return { qtd: criados.length, frentes: criados.map((c) => c.frente) };
}, ids);
await p.waitForSelector(".fc-decisao");
const chamadasAntesMulti = corpos.length;
const corposRodada1 = corpos.slice();
cenario = "multi_ok";
await p.click('.fc-decisao [data-v="repetir"]');
const rMulti = await promMulti;
const corposRodada2 = corpos.slice(chamadasAntesMulti);
const rodada2SoFonteB = corposRodada2.length === 1 && /FONTE_B_PENAL/.test(corposRodada2[0]) && !/FONTE_A_CIVIL/.test(corposRodada2[0]);
ok("Multi-fonte com falha + «Tentar de novo»: Fonte A não é rechamada, Fonte B não pula parte 0 e cota 2+2 fecha em 4",
  rMulti.qtd === 4 && new Set(rMulti.frentes).size === 4 && rodada2SoFonteB && corposRodada1.some((c) => /FONTE_A_CIVIL/.test(c)),
  JSON.stringify({ r1Calls: corposRodada1.length, r2Calls: corposRodada2.length, rodada2SoFonteB, qtd: rMulti.qtd }));

// 6. Limite de tentativas manuais (MAX_TENTATIVAS_FC = 3): na 3ª rodada «Tentar de novo» desaparece e exibe aviso de limite
await p.evaluate(() => { window.app.store.get().flashcards = []; });
cenario = "sempre_falha";
chamadas = 0;
const promLim = p.evaluate(({ docCurto }) => window.app.store.gerarFlashcardsDeDoc(docCurto, 2, "facil").catch((e) => ({ err: e.code || e.message })), ids);
await p.waitForSelector('.fc-decisao [data-v="repetir"]');
await p.click('.fc-decisao [data-v="repetir"]'); // rodada 2
await p.waitForSelector('.fc-decisao [data-v="repetir"]');
await p.click('.fc-decisao [data-v="repetir"]'); // rodada 3 (atinge limite)
await p.waitForSelector(".fc-decisao");
const modalLim = await p.evaluate(() => ({
  botoes: [...document.querySelectorAll(".fc-decisao [data-v]")].map((b) => b.dataset.v),
  det: document.querySelector(".fc-decisao-det")?.textContent.trim() || "",
}));
await p.click('.fc-decisao [data-v="cancelar"]');
await promLim;
ok("Limite de tentativas manuais (3 rodadas) remove «Tentar de novo» e informa o limite atingido",
  !modalLim.botoes.includes("repetir") && /Limite de tentativas/i.test(modalLim.det),
  JSON.stringify(modalLim));

// 7. material-multi (2 blocos do MESMO documento e MESMO tópico) com falha no Bloco 2 + «Tentar de novo»:
// Bloco 1 não é rechamado, Bloco 2 não pula parte 0 e a fatia 2+2 fecha em 4 sem estouro!
await p.evaluate(() => { window.app.store.get().flashcards = []; });
cenario = "mat_multi_falha";
corpos.length = 0;
const promMatMulti = p.evaluate(async ({ t1 }) => {
  const s = window.app.store;
  const b1 = "BLOCO_UM_CIVIL. A pretensão de reparação civil prescreve em três anos contados da ciência do dano e de sua autoria. A renúncia da prescrição só vale depois que ela se consumar e sem prejuízo de terceiro.";
  const b2 = "BLOCO_DOIS_CONTRATOS. A evicção nos contratos onerosos garante ao adquirente a perda da coisa por sentença judicial. O vício redibitório é o defeito oculto que torna a coisa imprópria ao uso ou diminui o valor.";
  const doc = s.addDocumento({
    titulo: "Apostila Blocos Mesmo Doc",
    texto: `${b1}\n\n${b2}`,
    paginas: [{ n: 1, texto: b1 }, { n: 2, texto: b2 }],
    topicoId: t1,
  });
  const escopo = {
    modo: "material-multi",
    texto: `${b1}\n\n${b2}`,
    docIds: [doc.id],
    blocos: [
      { titulo: "Bloco 1", pIni: 1, pFim: 1, topicoId: t1 },
      { titulo: "Bloco 2", pIni: 2, pFim: 2, topicoId: t1 },
    ],
    topicoId: t1,
    contexto: "Civil",
    fonte: { tipo: "documento", id: doc.id, titulo: "Apostila Blocos Mesmo Doc" },
  };
  const criados = await s.gerarFlashcardsDeEscopo(escopo, 4, "facil");
  return { qtd: criados.length, frentes: criados.map((c) => c.frente) };
}, ids);
await p.waitForSelector(".fc-decisao");
const lenAntesMat = corpos.length;
cenario = "mat_multi_ok";
await p.click('.fc-decisao [data-v="repetir"]');
const rMatMulti = await promMatMulti;
const r2Mat = corpos.slice(lenAntesMat);
const soBloco2 = r2Mat.length === 1 && /BLOCO_DOIS_CONTRATOS/.test(r2Mat[0]) && !/BLOCO_UM_CIVIL/.test(r2Mat[0]);
ok("material-multi (mesmo doc e tópico) com falha + «Tentar de novo»: Bloco 1 não é rechamado, Bloco 2 não pula e fecha em 4",
  rMatMulti.qtd === 4 && new Set(rMatMulti.frentes).size === 4 && soBloco2,
  JSON.stringify({ r2Calls: r2Mat.length, soBloco2, qtd: rMatMulti.qtd }));

// 8. Pedido 5, obtidos 7 válidos: grava 5, preserva 2 extras em memória, exibe faixa condicional discreta,
// testa falha de persistência com rollback + inclusão idempotente (7 gravados) e descarte em outro lote!
await p.evaluate(() => { window.app.store.get().flashcards = []; });
cenario = "extras_7";
const loteEx1 = await p.evaluate(async ({ t1 }) => {
  const s = window.app.store;
  const txt7 = [
    "A pretensão de reparação civil prescreve em três anos contados da ciência do dano e de sua autoria.",
    "A renúncia da prescrição só vale depois que ela se consumar e sem prejuízo de terceiro.",
    "A responsabilidade civil objetiva dispensa a demonstração de culpa nos casos previstos em lei ou quando a atividade implicar risco.",
    "A interrupção da prescrição somente poderá ocorrer uma vez pelo despacho que ordenar a citação.",
    "A evicção nos contratos onerosos garante ao adquirente a perda da coisa por sentença judicial.",
    "O vício redibitório é o defeito oculto que torna a coisa imprópria ao uso ou diminui o valor.",
    "O inadimplemento absoluto torna a prestação inútil ao credor e autoriza resolução contratual.",
  ].join(" ");
  const doc7 = s.addDocumento({ titulo: "Apostila 7 Fatos", texto: txt7, topicoId: t1 });
  const lote = s.iniciarLoteGeracao("do material «Apostila 7 Fatos»");
  let criados;
  try {
    criados = await s.gerarFlashcardsDeDoc(doc7.id, 5, "facil");
  } finally {
    s.encerrarLoteGeracao();
  }
  window.app.navigate("flashcards", { lote, loteRotulo: "do material «Apostila 7 Fatos»" });
  return { doc7Id: doc7.id, lote, gravados: criados.length, extras: s.extrasFlashcardsDoLote(lote).length };
}, ids);
await p.waitForSelector('[data-action="fc-incluir-extras"]');
const bannerAntes = await p.evaluate(() => ({
  inc: document.querySelector('[data-action="fc-incluir-extras"]')?.textContent.trim() || "",
  desc: document.querySelector('[data-action="fc-descartar-extras"]')?.textContent.trim() || "",
}));

// Falha de persistência ao incluir extras -> rollback preserva os 2 extras e mantém botões!
await p.evaluate(() => {
  window.__origGravarFC = window.app.store.gravarAgora.bind(window.app.store);
  window.app.store.gravarAgora = async () => false;
});
await p.click('[data-action="fc-incluir-extras"]');
await p.waitForTimeout(200);
const aposFalhaEx = await p.evaluate((lote) => ({
  qtdBanco: window.app.store.get().flashcards.length,
  extrasAinda: window.app.store.extrasFlashcardsDoLote(lote).length,
  temBtn: !!document.querySelector('[data-action="fc-incluir-extras"]'),
}), loteEx1.lote);
await p.evaluate(() => { window.app.store.gravarAgora = window.__origGravarFC; });
await p.click('[data-action="fc-incluir-extras"]');
await p.waitForFunction(() => !document.querySelector('[data-action="fc-incluir-extras"]'));
const aposIncEx = await p.evaluate((lote) => ({
  qtdBanco: window.app.store.get().flashcards.length,
  extrasRest: window.app.store.extrasFlashcardsDoLote(lote).length,
  temDesc: !!document.querySelector('[data-action="fc-descartar-extras"]'),
}), loteEx1.lote);
ok("Pedido 5 / obtidos 7: grava 5, oferece +2 extras, faz rollback em falha e inclui para 7 removendo botões",
  loteEx1.gravados === 5 && loteEx1.extras === 2 && /Incluir \+2 extras/.test(bannerAntes.inc)
  && aposFalhaEx.qtdBanco === 5 && aposFalhaEx.extrasAinda === 2 && aposFalhaEx.temBtn
  && aposIncEx.qtdBanco === 7 && aposIncEx.extrasRest === 0 && !aposIncEx.temDesc,
  JSON.stringify({ loteEx1, bannerAntes, aposFalhaEx, aposIncEx }));

// 8b. Sair do filtro («Ver todos») e iniciar outro lote NÃO descarta extras pendentes; só somem ao descartar explicitamente
await p.evaluate(() => { window.app.store.get().flashcards = []; });
const loteEx2 = await p.evaluate(async (doc7Id) => {
  const s = window.app.store;
  const lote = s.iniciarLoteGeracao("do material «Apostila 7 Fatos»");
  try {
    await s.gerarFlashcardsDeDoc(doc7Id, 5, "facil");
  } finally {
    s.encerrarLoteGeracao();
  }
  window.app.navigate("flashcards", { lote, loteRotulo: "do material «Apostila 7 Fatos»" });
  return lote;
}, loteEx1.doc7Id);
await p.waitForSelector('[data-action="lote-ver-todos"]');
await p.click('[data-action="lote-ver-todos"]');
await p.waitForSelector('[data-action="fc-descartar-extras"]');
const aposVerTodos = await p.evaluate((lote) => ({
  extrasAinda: window.app.store.extrasFlashcardsDoLote(lote).length,
  temInc: !!document.querySelector('[data-action="fc-incluir-extras"]'),
  temDesc: !!document.querySelector('[data-action="fc-descartar-extras"]'),
}), loteEx2);
// Iniciar outro lote também preserva os extras pendentes do lote anterior!
const outroLotePreservou = await p.evaluate((loteAnt) => {
  const s = window.app.store;
  const l2 = s.iniciarLoteGeracao("outro lote qualquer");
  s.encerrarLoteGeracao();
  return { l2, extrasAnt: s.extrasFlashcardsDoLote(loteAnt).length };
}, loteEx2);
await p.click('[data-action="fc-descartar-extras"]');
await p.waitForFunction(() => !document.querySelector('[data-action="fc-descartar-extras"]'));
const aposDescEx = await p.evaluate((lote) => ({
  qtdBanco: window.app.store.get().flashcards.length,
  extrasRest: window.app.store.extrasFlashcardsDoLote(lote).length,
  temInc: !!document.querySelector('[data-action="fc-incluir-extras"]'),
}), loteEx2);
ok("Extras sobrevivem a «Ver todos» e a novo lote, e só somem ao clicar em «Descartar extras»",
  aposVerTodos.extrasAinda === 2 && aposVerTodos.temInc && aposVerTodos.temDesc
  && outroLotePreservou.extrasAnt === 2
  && aposDescEx.qtdBanco === 5 && aposDescEx.extrasRest === 0 && !aposDescEx.temInc,
  JSON.stringify({ aposVerTodos, outroLotePreservou, aposDescEx }));

// 9. Distribuição entre fontes: Fonte A excede sua fatia (devolve 4 para fatia 2), mas Fonte B AINDA é chamada e representada (2 A + 2 B gravados + 2 sobras de A em extras!)
await p.evaluate(() => { window.app.store.get().flashcards = []; });
cenario = "fonte_a_excede";
corpos.length = 0;
const rDist = await p.evaluate(async ({ t1 }) => {
  const s = window.app.store;
  const txtA = "FONTE_A_EXCEDE. A pretensão de reparação civil prescreve em três anos contados da ciência do dano. A renúncia da prescrição só vale depois que ela se consumar e sem prejuízo de terceiro. A evicção garante ao adquirente a perda da coisa por sentença judicial. O vício redibitório é o defeito oculto que torna a coisa imprópria ao uso.";
  const txtB = "FONTE_B_EXCEDE. O furto simples consiste em subtrair coisa alheia móvel sem violência ou grave ameaça à pessoa. O roubo próprio ocorre mediante grave ameaça ou violência à pessoa, ou depois de havê-la reduzido à impossibilidade de resistência para assegurar a subtração patrimonial.";
  const dA = s.addDocumento({ titulo: "Fonte A Excede", texto: txtA, topicoId: t1 });
  const dB = s.addDocumento({ titulo: "Fonte B Garantida", texto: txtB, topicoId: t1 });
  const escopo = {
    modo: "multi",
    texto: `${txtA}\n\n${txtB}`,
    partes: [txtA, txtB],
    docIds: [dA.id, dB.id],
    topicoId: t1,
    contexto: "Civil e Penal",
    fonte: { tipo: "varios", titulo: "Fonte A + Fonte B" },
  };
  const lote = s.iniciarLoteGeracao("multi distribuído");
  let criados;
  try {
    criados = await s.gerarFlashcardsDeEscopo(escopo, 4, "facil");
  } finally {
    s.encerrarLoteGeracao();
  }
  return {
    qtd: criados.length,
    frentes: criados.map((c) => c.frente),
    daA: criados.filter((c) => /Fonte A/.test(c.frente)).length,
    daB: criados.filter((c) => /Fonte B/.test(c.frente)).length,
    extras: s.extrasFlashcardsDoLote(lote).length,
  };
}, ids);
ok("Fonte A excedendo sua fatia não pula Fonte B: grava 2 da A + 2 da B e expõe as 2 sobras em extras",
  corpos.some((c) => /FONTE_B_EXCEDE/.test(c)) && rDist.qtd === 4 && rDist.daA === 2 && rDist.daB === 2 && rDist.extras === 2,
  JSON.stringify({ chamadas: corpos.length, ...rDist }));

// 10. Documento longo único dividido em partes: Parte 1 devolve 4 (> fatia 2) e Parte 2 devolve 2 ->
// grava 2 titulares da Parte 1 + 2 titulares da Parte 2, sobras da Parte 1 ficam em extras, respeitando n=4 e teto!
await p.evaluate(() => { window.app.store.get().flashcards = []; });
cenario = "doc_longo_partes";
corpos.length = 0;
const rLongo = await p.evaluate(async ({ docGrande }) => {
  const s = window.app.store;
  const lote = s.iniciarLoteGeracao("doc longo em partes");
  let criados;
  try {
    criados = await s.gerarFlashcardsDeDoc(docGrande, 4, "facil");
  } finally {
    s.encerrarLoteGeracao();
  }
  return {
    qtd: criados.length,
    daP1: criados.filter((c) => /Parte 1/.test(c.frente)).length,
    daP2: criados.filter((c) => /Parte 2/.test(c.frente)).length,
    extras: s.extrasFlashcardsDoLote(lote).length,
  };
}, ids);
ok("Documento longo em partes: Parte 1 excedendo fatia não toma vagas da Parte 2 (2 P1 + 2 P2 gravados e sobras em extras)",
  corpos.length === 2 && corpos.length <= 10 && rLongo.qtd === 4 && rLongo.daP1 === 2 && rLongo.daP2 === 2 && rLongo.extras >= 1,
  JSON.stringify({ chamadas: corpos.length, ...rLongo }));

ok("sem erro de JavaScript", erros.length === 0, erros.join(" | "));
await ctx.close();

const falhas = res.filter((x) => x.startsWith("FALHA"));
console.log(`\n${res.length - falhas.length} OK, ${falhas.length} FALHA`);
if (falhas.length) process.exit(1);

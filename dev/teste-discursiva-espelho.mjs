// Testes unitários da Etapa 7 — Discursivas com espelho, sanitização D5, conferência heurística
// de vazamento (itens[].esperado, criteriosGerais, observacoes e solução antecipada),
// itensEnfrentadosPct não ponderado, retry limitado e regressões de redação/sentença.
import * as D from "../src/discursiva-espelho.js";
import * as IA from "../src/ia-provider.js";

const falhas = [];
const ok = (cond, msg) => { if (!cond) falhas.push(msg); };

// 1. Padrões iniciais
ok(D.PADRAO_DISCURSIVA.nivel === "medio" && D.PADRAO_DISCURSIVA.formato === "dissertativa" && D.PADRAO_DISCURSIVA.limiteLinhas === 30,
  "padrões iniciais da discursiva são médio, dissertativa e 30 linhas estimadas");
ok(D.estimarLinhas(0) === 0 && D.estimarLinhas(110) === 10 && D.estimarLinhas(330) === 30, "estimarLinhas calcula estimativa aproximada (~11 palavras/linha)");

// 2. Sanitização D5: remove identificadores de prova/banca/órgão/ano preservando datas legais e jurisprudência legítima
const textoMisto = [
  "Banca: CEBRASPE",
  "Concurso TRT-2 2025 — Prova objetiva",
  "A Lei 8.078/1990 (CDC) e a CF/1988 protegem o consumidor (FGV - 2024 - TJSP).",
  "Conforme a Súmula 479 do STJ e jurisprudência do STF, as instituições financeiras respondem objetivamente pelos danos gerados por fortuito interno.",
  "Observação no padrão VUNESP sobre a EC 45/2004.",
].join("\n");
const limpoD5 = D.sanitizarTextoD5(textoMisto, ["TRT 2025", "FCC"]);
ok(!/CEBRASPE|FGV|TJSP|VUNESP|TRT-2|Banca:/i.test(limpoD5), "sanitizarTextoD5 remove bancas, órgãos e cabeçalhos de prova: " + limpoD5);
ok(/Lei 8\.078\/1990/.test(limpoD5) && /CF\/1988/.test(limpoD5) && /EC 45\/2004/.test(limpoD5), "sanitizarTextoD5 preserva datas legais (Lei 8.078/1990, CF/1988, EC 45/2004)");
ok(/Súmula 479 do STJ/.test(limpoD5) && /\bSTF\b/.test(limpoD5), "sanitizarTextoD5 preserva siglas de tribunais em jurisprudência (STJ, STF, Súmula)");

// 3. Proteção heurística contra vazamento (todos os 3 campos do espelho + rótulos + solução antecipada + controle legítimo)
const espBase = {
  itens: [
    {
      titulo: "Responsabilidade solidária e prazo",
      esperado: "Os fornecedores respondem solidariamente pelos vícios de qualidade e o prazo máximo para saneamento é de trinta dias.",
      trecho: "Os fornecedores de produtos de consumo duráveis ou não duráveis respondem solidariamente pelos vícios de qualidade.",
    },
    {
      titulo: "Alternativas do consumidor",
      esperado: "Não sanado o vício no prazo, o consumidor pode exigir substituição do produto, restituição da quantia paga ou abatimento proporcional.",
      trecho: "Não sendo o vício sanado no prazo máximo de trinta dias, pode o consumidor exigir substituição, restituição ou abatimento.",
    },
  ],
  criteriosGerais: [
    "Fundamentar a distinção entre vício aparente e vício oculto destacando o termo inicial da contagem do prazo decadencial.",
  ],
  observacoes: "Aceitar menção equivalente à reclamação administrativa comprovada como causa obstativa da decadência.",
};

// Caso legítimo: compartilha vocabulário jurídico (fornecedores, vício, prazo, consumidor) sem vazar resposta
const enunLegitimo = "João adquiriu um produto durável que apresentou vício de qualidade na primeira semana de uso. Considerando o regime jurídico de proteção ao consumidor, responda de forma fundamentada: a) qual a natureza da responsabilidade dos fornecedores? b) quais medidas o consumidor pode exigir se o problema não for resolvido no prazo legal?";
ok(D.enunciadoVazaEspelho(enunLegitimo, espBase) === "", "caso legítimo com termos comuns do tema NÃO é barrado por enunciadoVazaEspelho");

// Vazamento via rótulo explícito
ok(/rótulo explícito/.test(D.enunciadoVazaEspelho(enunLegitimo + " Resposta esperada: responsabilidade solidária.", espBase)),
  "enunciadoVazaEspelho barra rótulo explícito de resposta esperada");

// Vazamento via solução explicitamente antecipada
ok(/antecipa explicitamente/.test(D.enunciadoVazaEspelho("Em decisão saneadora, o juiz já reconheceu a prescrição e determinou a análise do mérito. Elabore a resposta.", espBase)),
  "enunciadoVazaEspelho barra solução explicitamente antecipada no enunciado");

// Vazamento literal em itens[].esperado (>= 8 palavras / 50 chars)
ok(/resposta esperada/.test(D.enunciadoVazaEspelho("Sabendo que os fornecedores respondem solidariamente pelos vícios de qualidade e o prazo máximo para saneamento é legal, responda ao caso.", espBase)),
  "enunciadoVazaEspelho barra vazamento literal de itens[].esperado");

// Vazamento literal em criteriosGerais[]
ok(/critério geral/.test(D.enunciadoVazaEspelho("Responda ao problema. Ao escrever, deve fundamentar a distinção entre vício aparente e vício oculto destacando o termo inicial da contagem.", espBase)),
  "enunciadoVazaEspelho barra vazamento literal de criteriosGerais");

// Vazamento literal em observacoes
ok(/observações/.test(D.enunciadoVazaEspelho("Analise o caso, lembrando de aceitar menção equivalente à reclamação administrativa comprovada como causa obstativa da decadência.", espBase)),
  "enunciadoVazaEspelho barra vazamento literal de observacoes");

// 4. conferirDiscursiva (4 níveis, com e sem fonte)
const FONTE_CDC = "Os fornecedores de produtos de consumo duráveis ou não duráveis respondem solidariamente pelos vícios de qualidade ou quantidade. Não sendo o vício sanado no prazo máximo de trinta dias, pode o consumidor exigir substituição, restituição ou abatimento proporcional do preço (art. 18, § 1º). O direito de reclamar pelos vícios aparentes caduca em noventa dias para produtos duráveis (art. 26, II).";
ok(D.conferirDiscursiva({ enunciado: enunLegitimo, espelho: espBase }, { fonte: FONTE_CDC, nivel: "medio" }).ok,
  "conferirDiscursiva aprova discursiva válida no nível médio com fonte");
ok(!D.conferirDiscursiva({ enunciado: enunLegitimo, espelho: { ...espBase, itens: [espBase.itens[0]] } }, { fonte: FONTE_CDC, nivel: "medio" }).ok,
  "conferirDiscursiva barra espelho com menos itens que o mínimo do nível médio (2)");
ok(D.conferirDiscursiva({ enunciado: enunLegitimo, espelho: { ...espBase, itens: [espBase.itens[0]] } }, { fonte: FONTE_CDC, nivel: "facil" }).ok,
  "conferirDiscursiva aceita 1 item no nível fácil");
ok(!D.conferirDiscursiva({ enunciado: enunLegitimo, espelho: espBase }, { fonte: FONTE_CDC, nivel: "muito_dificil" }).ok,
  "conferirDiscursiva exige ao menos 3 itens no nível muito difícil");
(() => { const r = D.conferirDiscursiva({
  enunciado: enunLegitimo,
  espelho: { ...espBase, itens: [{ titulo: "T1", esperado: "Resposta válida.", trecho: "Frase completamente inventada que não existe na fonte." }, espBase.itens[1]] },
}, { fonte: FONTE_CDC, nivel: "medio" }); ok(r.ok && r.espelho.itens[0].alemDoMaterial && r.espelho.itens[0].trecho === "" && !r.espelho.itens[1].alemDoMaterial, "Onda 4 (princípio 3): trecho que não está na fonte não derruba; o item fica «além do material» e a citação falsa sai"); })();
ok(D.conferirDiscursiva({
  enunciado: enunLegitimo,
  espelho: { ...espBase, itens: [{ titulo: "T1", esperado: "Explicar responsabilidade solidária.", trecho: "" }, { titulo: "T2", esperado: "Indicar as alternativas do consumidor.", trecho: "" }] },
}, { fonte: "", nivel: "medio" }).ok, "conferirDiscursiva aceita trecho vazio quando gerado sem fonte");

// 5. enunciadoDiverge (fluxo único)
ok(!D.enunciadoDiverge("  Texto   igual  ", "Texto igual"), "enunciadoDiverge ignora apenas diferenças triviais de espaço/trim");
ok(D.enunciadoDiverge("Texto editado pelo aluno", "Texto igual"), "enunciadoDiverge detecta qualquer alteração real no enunciado");

// 6. itensEnfrentadosPct permanece fração não ponderada e retrocompatível
ok(IA.itensEnfrentadosPct({ itens: [{ situacao: "ENFRENTADO" }, { situacao: "PARCIAL" }, { situacao: "AUSENTE" }] }) === 50,
  "itensEnfrentadosPct mantém cálculo não ponderado (1 + 0.5 + 0) / 3 = 50%");
ok(IA.itensEnfrentadosPct({ itens: [] }) === null && IA.itensEnfrentadosPct(null) === null,
  "itensEnfrentadosPct retorna null sem itens");

// 7. Integração ia-provider.js com fetch simulado (D5, retry limitado, espelho prévio na correção, fallback texto livre, regressões)
const cfg = { iaProvider: "gemini", iaKey: "chave-teste", iaModelo: "gemini-3.1-flash-lite" };
const corpos = [];
let seq = 0, revisoes = 0;
globalThis.fetch = async (url, o) => {
  const body = String(o && o.body || "");
  // Onda 4: a segunda leitura jurídica do espelho (revisor) responde «sem erros» e não entra na sequência.
  if (/revisor jurídico/.test(body)) { revisoes++; return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ erros: [] }) }] } }] }), { status: 200 }); }
  corpos.push(body);
  seq++;
  // 1ª chamada: devolve enunciado vazando o espelho -> deve acionar retry (2ª chamada)
  if (seq === 1) {
    return new Response(JSON.stringify({
      candidates: [{
        content: {
          parts: [{
            text: JSON.stringify({
              enunciado: "Responda ao caso. Resposta esperada: responsabilidade solidária.",
              espelho: espBase,
            }),
          }],
        },
      }],
    }), { status: 200 });
  }
  // 2ª chamada (retry): devolve discursiva válida com espelho
  if (seq === 2) {
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify({ enunciado: enunLegitimo, espelho: espBase }) }] } }],
      usageMetadata: { promptTokenCount: 600, candidatesTokenCount: 300 },
    }), { status: 200 });
  }
  // 3ª chamada: redação (fluxo preservado, texto livre)
  if (seq === 3) {
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: "Os desafios da proteção de dados no serviço público brasileiro." }] } }],
    }), { status: 200 });
  }
  // 4ª chamada: sentença cível (fluxo preservado, texto livre)
  if (seq === 4) {
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: "PETIÇÃO INICIAL: autor pede indenização. CONTESTAÇÃO: réu alega culpa exclusiva. Proferir sentença." }] } }],
    }), { status: 200 });
  }
  // 5ª chamada: correção estruturada com espelho prévio
  if (seq === 5) {
    return new Response(JSON.stringify({
      candidates: [{
        content: {
          parts: [{
            text: JSON.stringify({
              itens: [
                { titulo: "Responsabilidade solidária e prazo", situacao: "ENFRENTADO", observacao: "Citou corretamente." },
                { titulo: "Alternativas do consumidor", situacao: "PARCIAL", observacao: "Faltou abatimento proporcional." },
              ],
              mesoestrutura: "Estrutura clara.",
              microestrutura: "Sem erros relevantes.",
              nota: 8,
              veredito: "Bom",
              memoriaCalculo: "Bom domínio do conteúdo.",
              pontosFortes: ["Objetividade"],
              comoMelhorar: ["Completar todas as alternativas do § 1º."],
            }),
          }],
        },
      }],
    }), { status: 200 });
  }
  // 6ª chamada: correção estruturada retorna JSON quebrado -> 7ª chamada fallback texto livre
  if (seq === 6) {
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "{json quebrado" }] } }] }), { status: 200 });
  }
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "**1. Macroestrutura**\nCorreção em texto livre." }] } }] }), { status: 200 });
};

const rDisc = await IA.gerarPerguntaDiscursiva(cfg, {
  contexto: "Direito do Consumidor (FGV - 2024 - TJSP)",
  texto: FONTE_CDC,
  tipo: "discursiva",
  nivel: "medio",
  formato: "caso",
  limiteLinhas: 30,
});
ok(rDisc.enunciado === enunLegitimo && rDisc.espelho.itens.length === 2 && rDisc.geracao.tentativas === 2,
  "gerarPerguntaDiscursiva faz 1 retry após vazamento e retorna enunciado + espelho validado");
ok(revisoes === 1 && rDisc.checagem && /segunda leitura/.test(rDisc.checagem.merito), "Onda 4: o espelho aprovado passa por uma segunda leitura jurídica e a checagem diz isso");
ok(!/FGV|TJSP|VUNESP|CEBRASPE|FCC/i.test(corpos[0]), "prompt de discursiva não contém nomes de bancas (D5)");

const rRed = await IA.gerarPerguntaDiscursiva(cfg, { contexto: "Administração Pública", texto: "", tipo: "redacao" });
ok(/proteção de dados/.test(rRed.enunciado) && !/FGV|TJSP|VUNESP|CEBRASPE|FCC/i.test(corpos[2]),
  "redação preservada com prompt limpo D5");

const rSent = await IA.gerarPerguntaDiscursiva(cfg, { contexto: "Responsabilidade Civil", texto: "", tipo: "sentenca-civel" });
ok(/PETIÇÃO INICIAL/.test(rSent.enunciado) && !/TJSP|VUNESP|FGV|CEBRASPE|FCC/i.test(corpos[3]),
  "sentença cível preservada sem menção a TJSP/VUNESP no prompt (D5)");

const cEst = await IA.corrigirDiscursiva(cfg, {
  enunciado: enunLegitimo,
  texto: "Os fornecedores respondem solidariamente pelos vícios e o consumidor pode pedir troca ou restituição do valor.",
  tipo: "discursiva",
  palavras: 18,
  espelhoPrevio: espBase,
  limiteLinhas: 30,
  nivel: "medio",
});
ok(cEst.espelho && IA.itensEnfrentadosPct(cEst.espelho) === 75 && /75%/.test(cEst.texto),
  "corrigirDiscursiva com espelho prévio retorna espelho estruturado e 75% dos itens enfrentados");
ok(!/\| --- \|/.test(cEst.texto) && /- \*\*Responsabilidade solidária/.test(cEst.texto),
  "correção estruturada formata itens do espelho em lista legível (sem tabela Markdown crua)");
ok(/ESPELHO PRÉVIO/.test(corpos[4]) && !/Cebraspe|FGV|FCC|VUNESP/i.test(corpos[4]),
  "prompt de correção leva o espelho prévio e respeita D5 (sem nomes de bancas)");

const cFall = await IA.corrigirDiscursiva(cfg, {
  enunciado: enunLegitimo,
  texto: "Os fornecedores respondem solidariamente pelos vícios e o consumidor pode pedir troca ou restituição do valor.",
  tipo: "discursiva",
  palavras: 18,
  espelhoPrevio: espBase,
});
ok(!cFall.espelho && /Correção em texto livre/.test(cFall.texto),
  "fallback para texto livre quando JSON quebra não devolve espelho/percentual inventado");

if (falhas.length) {
  console.error("FALHAS:\n" + falhas.map((f) => "  - " + f).join("\n"));
  process.exit(1);
}
console.log("OK: discursiva-espelho");

// Frente 67 — pendências antes da v0.36.0 (Etapa A, sem IA real).
// A1 (D-66f b, D-67a/b/c): o espelho da banca colado pelo candidato vai ao pedido de correção e SUBSTITUI o
//   espelho prévio; passa por sanitizarTextoD5 e corte em 6000; vazio depois da limpeza não conta; as instruções
//   de system e do JSON nomeiam o ESPELHO DA BANCA; o retorno diz a base (espelhoBase).
// A5 (D-67g): marcarArtigosDaFonte grava data-artigos-fonte (singular/plural) e o sanitizador do resumo o aceita.
// A6 (D-67h): limiar do aviso das formas = 4.
// A3 (D-67e): fora de pergunta sobre o app, o guia vem DEPOIS do material (limite documentado do caso residual).
// A4 (D-67d, G1): perguntas de app dos conjuntos antigos (já vistos) que o G1 passou a cobrir.
// Uso: node dev/teste-pendencias-67.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import * as D from "../src/discursiva-espelho.js";
import * as IA from "../src/ia-provider.js";
import { marcarArtigosDaFonte, RE_ARTIGOS_FONTE, listaArtigos } from "../src/complementos.js";
import { trechosDoChat } from "../src/chat-orcamento.js";
import { buscarNoGuia, perguntaSobreApp } from "../src/guia.js";

const aqui = dirname(fileURLToPath(import.meta.url));
const ler = (f) => readFileSync(resolve(aqui, "../src", f), "utf8");
const falhas = [];
const ok = (c, m) => { if (!c) falhas.push(m); };

// ---------------- A1: espelho da banca no pedido ----------------
ok(D.MAX_ESPELHO_BANCA === 24000, "A1 (Onda 4): teto do espelho da banca é 24000");
ok(D.espelhoBancaParaPrompt("") === "" && D.espelhoBancaParaPrompt("   \n ") === "", "A1: espelho vazio não gera bloco");
ok(D.espelhoBancaParaPrompt("Banca: CEBRASPE\nFGV 2024") === "", "A1: espelho que fica vazio depois de sanitizarTextoD5 não conta");
const longo = "Item 1: o candidato deve citar a responsabilidade solidária. ".repeat(600);
const bl = D.espelhoBancaParaPrompt(longo);
ok(bl.startsWith("ESPELHO DA BANCA") && bl.endsWith("\n[...]") && bl.length < D.MAX_ESPELHO_BANCA + 200, "A1: corte no teto com marca [...]");
ok(!/CEBRASPE/i.test(D.espelhoBancaParaPrompt("Espelho (CEBRASPE 2024): item 1 — conceito de vício do produto.")), "A1: nome de banca removido do espelho (D5)");

const cfg = { iaProvider: "gemini", iaKey: "chave-teste", iaModelo: "gemini-3.1-flash-lite" };
const corpos = [];
globalThis.fetch = async (url, o) => {
  corpos.push(String((o && o.body) || ""));
  const esp = { itens: [{ titulo: "Responsabilidade solidária", situacao: "ENFRENTADO", observacao: "ok" }], mesoestrutura: "ok", microestrutura: "ok", nota: 7, veredito: "Bom", memoriaCalculo: "-", pontosFortes: [], comoMelhorar: [] };
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(esp) }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } }), { status: 200 });
};
const prev = { itens: [{ titulo: "Item do PRÉVIO exclusivo", esperado: "x", peso: 1 }] };
const BANCA = "Item 1 (0,50): solidariedade entre fornecedores (art. 18 do CDC). Item 2 (0,50): opções do consumidor.";
const base = { enunciado: "Explique os vícios do produto no CDC.", texto: "Os fornecedores respondem solidariamente.", tipo: "discursiva", palavras: 6 };
const corpoDe = (i) => { const b = JSON.parse(corpos[i]); return JSON.stringify(b); };

const r1 = await IA.corrigirDiscursiva(cfg, { ...base, espelhoUsuario: BANCA });
const c1 = corpoDe(corpos.length - 1);
ok(r1.espelhoBase === "banca", "A1: só banca → espelhoBase = banca");
ok(/ESPELHO DA BANCA \(fornecido pelo candidato/.test(c1) && /solidariedade entre fornecedores/.test(c1), "A1: só banca → bloco da banca no pedido");
ok(/contra o ESPELHO DA BANCA fornecido/.test(c1) && /avaliando CADA item do ESPELHO DA BANCA/.test(c1), "A1: instruções de system e do JSON nomeiam o ESPELHO DA BANCA");
ok(!/ESPELHO PRÉVIO/.test(c1), "A1: só banca → nada de ESPELHO PRÉVIO");

const r2 = await IA.corrigirDiscursiva(cfg, { ...base, espelhoPrevio: prev });
const c2 = corpoDe(corpos.length - 1);
ok(r2.espelhoBase === "previo" && /ESPELHO PRÉVIO/.test(c2) && /Item do PRÉVIO exclusivo/.test(c2) && !/ESPELHO DA BANCA/.test(c2), "A1: só prévio → comportamento anterior (espelhoBase = previo)");

const r3 = await IA.corrigirDiscursiva(cfg, { ...base, espelhoPrevio: prev, espelhoUsuario: BANCA });
const c3 = corpoDe(corpos.length - 1);
ok(r3.espelhoBase === "banca" && /ESPELHO DA BANCA/.test(c3) && !/Item do PRÉVIO exclusivo/.test(c3) && !/ESPELHO PRÉVIO/.test(c3), "A1: banca + prévio → a banca SUBSTITUI o prévio");

const r4 = await IA.corrigirDiscursiva(cfg, { ...base, espelhoPrevio: prev, espelhoUsuario: "Banca: CEBRASPE" });
const c4 = corpoDe(corpos.length - 1);
ok(r4.espelhoBase === "previo" && /ESPELHO PRÉVIO/.test(c4) && !/ESPELHO DA BANCA/.test(c4), "A1: banca vazia depois da limpeza não conta → fica o prévio");

const r5 = await IA.corrigirDiscursiva(cfg, { ...base, tipo: "redacao", espelhoUsuario: BANCA });
const c5 = corpoDe(corpos.length - 1);
ok(r5.espelhoBase == null && !/ESPELHO DA BANCA/.test(c5), "A1: redação não usa espelho da banca");

const r6 = await IA.corrigirDiscursiva(cfg, { ...base });
ok(r6.espelhoBase == null, "A1: sem espelho nenhum → espelhoBase nulo");

const store = ler("store.js");
ok(/espelhoUsuario,?[\s\S]{0,80}\}\)/.test((store.match(/iaProv\.corrigirDiscursiva\([\s\S]*?\}\)/) || [""])[0]), "A1: store passa espelhoUsuario à IA");
ok(/if \(m\.espelhoBase\) correcao\.espelhoBase = m\.espelhoBase;/.test(store), "A1: store grava espelhoBase na correção");
const corr = ler("screens/correcao.js");
ok(/c\.espelhoBase === "banca"/.test(corr) && /Corrigida pelo espelho da banca/.test(corr), "A1: etiqueta só quando espelhoBase = banca");

// ---------------- P-67c: limpeza de exibição dos campos do JSON da correção ----------------
{
  const L = D.limparCampoIA;
  // Estilo da C1 (\\n literal) e da C2 (quebra real) da Etapa B, com o título repetido no início e no meio.
  const c1 = "**2. Mesoestrutura (arquitetura textual)**\\n• Introdução, desenvolvimento e conclusão: Conforme.\\n• Encadeamento por conectivos: Conforme.\\n**3. Microestrutura (rigor gramatical)**\\nSem erros relevantes.";
  const c2 = "**4. Nota e memória de cálculo**\n• Item 1 (Natureza acessória): 3,0 / 3,0 pontos.\n• Item 2 (Limite do valor): 2,0 / 3,0 pontos.";
  const c3 = "**1. Macroestrutura (conteúdo técnico)**: Aderência ao comando regular (5.5/10).";
  ok(L(c1) === "• Introdução, desenvolvimento e conclusão: Conforme.\n• Encadeamento por conectivos: Conforme.\nSem erros relevantes.", "P-67c: título repetido (início e meio) e \\n literal: " + JSON.stringify(L(c1)));
  ok(L(c2) === "• Item 1 (Natureza acessória): 3,0 / 3,0 pontos.\n• Item 2 (Limite do valor): 2,0 / 3,0 pontos.", "P-67c: título com quebra real: " + JSON.stringify(L(c2)));
  ok(L(c3) === "Aderência ao comando regular (5.5/10).", "P-67c: título com «:» depois do negrito: " + JSON.stringify(L(c3)));
  ok(!/\*\*|\\n/.test(L(c1) + L(c2) + L(c3)), "P-67c: nenhum ** nem \\n literal sobra");
  ok(L("Ver o art. 2. Mesoestrutura não é título aqui.") === "Ver o art. 2. Mesoestrutura não é título aqui.", "P-67c: no meio da frase, sem negrito, nada sai");
  ok(L("Trecho: «pacto» | Tipo: Ortografia") === "Trecho: «pacto» | Tipo: Ortografia" && L("") === "" && L(null) === "", "P-67c: texto comum fica igual");
  ok(L("**Mesoestrutura (arquitetura textual)**\n**2. Mesoestrutura (arquitetura textual)**: Conforme.") === "Mesoestrutura (arquitetura textual)\nConforme.", "P-67c: o título do app (sem número) fica, sem os **");
  const corr = ler("screens/correcao.js");
  ok(/<p>\$\{axCampo\(e\.mesoestrutura\)\}<\/p>/.test(corr) && /<p>\$\{axCampo\(e\.microestrutura\)\}<\/p>/.test(corr) && /Cálculo da nota: \$\{axCampo\(e\.memoriaCalculo\)\}/.test(corr), "P-67c: o cartão usa a limpeza nos 3 campos");
  ok(/aspasDeExibicao\(limparCampoIA\(fb\)\)/.test(corr), "P-67c: a impressão usa a limpeza");
}

// ---------------- A5: nota «também está no seu material» ----------------
const FONTE = "Art. 399. O devedor em mora responde. Art. 413. A penalidade deve ser reduzida. Art. 412. O valor da cominação.";
const um = marcarArtigosDaFonte('<p>Mora (art. 399).</p><blockquote class="rt-complemento"><p>Por quê: ver o art. 413.</p></blockquote>', FONTE);
ok(/<blockquote class="rt-complemento" data-artigos-fonte="413">/.test(um), "A5: um artigo → atributo simples, sem classe de plural");
const varios = marcarArtigosDaFonte('<p>Texto.</p><blockquote class="rt-complemento"><p>Contexto: art. 413 e art. 399.</p></blockquote>', FONTE);
ok(/class="rt-complemento rt-compl-fonte-varios" data-artigos-fonte="399 e 413"/.test(varios), "A5: vários → classe de plural e lista «399 e 413»");
const jaNoMat = marcarArtigosDaFonte('<p>Ver art. 413.</p><blockquote class="rt-complemento"><p>Por quê: art. 413.</p></blockquote>', FONTE);
ok(!/data-artigos-fonte/.test(jaNoMat), "A5: artigo já citado no material → sem nota");
const foraFonte = marcarArtigosDaFonte('<p>X.</p><blockquote class="rt-complemento"><p>Por quê: art. 927.</p></blockquote>', FONTE);
ok(!/data-artigos-fonte/.test(foraFonte), "A5: artigo fora da fonte → sem nota");
ok(marcarArtigosDaFonte(um, FONTE) === um, "A5: não duplica o atributo");
ok(listaArtigos([1, 2, 3]) === "1, 2 e 3" && RE_ARTIGOS_FONTE.test("1, 2, 3, 4, 5 e 6") && !RE_ARTIGOS_FONTE.test("1, 2, 3, 4, 5, 6 e 7") && !RE_ARTIGOS_FONTE.test('1" onclick="x'), "A5: formato do atributo validado (máx. 6, só números)");
const res = ler("screens/resumos.js");
ok(/nome === "data-artigos-fonte" && tag === "blockquote" && n\.classList\.contains\("rt-complemento"\) && RE_ARTIGOS_FONTE\.test\(a\.value\)/.test(res), "A5: sanitizador aceita o atributo só no complemento e só no formato");
ok(/marcarArtigosDaFonte\(/.test(ler("ia-provider.js")), "A5: geração do resumo marca os complementos");
{ // Geração real do resumo (IA simulada) com a fixture da Frente 63: complemento cita o art. 412, que só a fonte tem.
  const FIX = resolve(aqui, "fixtures-office", "complementos");
  const fonteCP = readFileSync(resolve(FIX, "fonte-clausula-penal.txt"), "utf8");
  const resposta = readFileSync(resolve(FIX, "artigo-so-no-complemento.html"), "utf8");
  globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: resposta }], role: "model" }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10 } }), { status: 200 });
  const r = await IA.sintetizarResumo(cfg, { texto: fonteCP, contexto: "teste", profundidade: "equilibrado", forma: ["pegadinhas"] });
  ok(/<blockquote class="rt-complemento" data-artigos-fonte="412">/.test(r.html), "A5: o resumo gerado sai com a nota no complemento (art. 412)");
}
const css = ler("styles.css");
ok(/blockquote\.rt-complemento\[data-artigos-fonte\]::after\s*\{[^}]*content:\s*"O art\. " attr\(data-artigos-fonte\) " também está no seu material\."/.test(css), "A5: CSS singular");
ok(/blockquote\.rt-complemento\.rt-compl-fonte-varios\[data-artigos-fonte\]::after\s*\{[^}]*content:\s*"Os arts\. " attr\(data-artigos-fonte\) " também estão no seu material\."/.test(css), "A5: CSS plural");
ok(/#print-area blockquote\.rt-complemento::after\s*\{[^}]*content:\s*none/.test(css), "A5: nota fora da impressão");
ok(!/blockquote\.rt-complemento\[data-artigos-fonte\]::before/.test(css), "A5: a nota não usa ::before (o rótulo fica intacto)");

// ---------------- A6: aviso das formas ----------------
const sel = ler("screens/seletor-escopo.js");
ok(/export const LIMIAR_AVISO_FORMAS = 4;/.test(sel) && /estado\.forma\.size >= LIMIAR_AVISO_FORMAS/.test(sel), "A6: aviso a partir de 4 formas");

// ---------------- A3: guia depois do material fora de pergunta sobre o app ----------------
const RES = "A banca examinadora responde por erro no gabarito do concurso?";
const guiaRes = buscarNoGuia(RES).map((g) => ({ ...g, tipo: "guia" }));
const mat = [{ origem: "Material: X", trecho: "Responsabilidade civil do Estado por erro em concurso.", tipo: "material" }];
ok(!perguntaSobreApp(RES), "A3: caso residual não é pergunta sobre o app");
const ord = trechosDoChat(mat, guiaRes, perguntaSobreApp(RES));
ok(ord[0].tipo === "material" && (guiaRes.length === 0 || ord[ord.length - 1].tipo === "guia"), "A3: no caso residual o guia vem depois do material (limite documentado, D-67e)");

// ---------------- A4 (G1): perguntas antigas que o G1 passou a cobrir ----------------
const G1 = {
  "Como gravar o áudio de uma aula?": "Materiais",
  "Onde vejo as novidades da última versão?": "Novidades da versão",
  "Onde altero o tamanho da letra?": "Aparência e leitura",
  "Como anexar um arquivo no chat?": "Mentor em conversa",
  "Como zerar o cronômetro?": "Hoje",
  "Onde ficam as novidades do aplicativo?": "Novidades da versão",
  "Onde coloco minha chave de API do Gemini?": "O que usa IA",
  "Como mudar o tema para claro?": "Aparência e leitura",
  "Como mudar a cor do grifo no caderno?": "Aparência e leitura",
  "Como exportar meu caderno?": "Impressão",
};
for (const [q, sec] of Object.entries(G1)) ok(buscarNoGuia(q).some((g) => g.origem.includes(sec)), `G1: «${q}» → ${sec}`);

if (falhas.length) { console.error("FALHAS:\n" + falhas.map((f) => "  - " + f).join("\n")); process.exit(1); }
console.log("OK: pendencias-67");

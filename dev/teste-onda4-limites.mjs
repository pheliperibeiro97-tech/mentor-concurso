// Frente 70, Onda 4: limites de leitura e geração sem material. IA simulada, textos sintéticos.
// Uso: node dev/teste-onda4-limites.mjs
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
const aqui = dirname(fileURLToPath(import.meta.url));
const mod = (x) => import(pathToFileURL(resolve(aqui, "..", "src", x)).href);
const IA = await mod("ia-provider.js"), Q = await mod("questoes-conferencia.js"), C = await mod("complementos.js");
const erros = []; const ok = (c, m) => { if (!c) erros.push(m); };
const resp = (o) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }] }), { status: 200 });
const cfg = { iaProvider: "gemini", iaKey: "chave-falsa", iaModelo: "" };

// A14: informativo longo em partes, sem perder texto, sem repetir tese, com o nº herdado.
{
  const par = (i) => `Tema ${i}. O STJ decidiu que a regra ${i} se aplica ao caso, conforme REsp ${1000 + i}/SP. `.repeat(6);
  const texto = "INFORMATIVO 900 - STJ\n\n" + Array.from({ length: 60 }, (_, i) => par(i)).join("\n\n");
  const partes = IA.partesDoInformativo(texto);
  ok(partes.length >= 3 && partes.join("") === texto && partes.every((p) => p.length <= IA.TAM_PARTE_INFORMATIVO), "A14: partes cobrem o informativo inteiro: " + partes.map((p) => p.length));
  let k = 0;
  globalThis.fetch = async (u, o) => {
    k++;
    const doc = (JSON.parse(o.body).contents[0].parts[0].text.split('"""')[1] || "");
    const refs = [...new Set(doc.match(/REsp \d{4}/g) || [])];
    if (k === 2) refs.push("REsp 1000"); // a mesma tese aparece de novo noutra parte
    return resp({ nInformativo: k === 1 ? "900" : "", itens: refs.map((r) => ({ referencia: r, texto: "Tese do " + r })) });
  };
  const teses = await IA.extrairTesesInformativo(cfg, { texto });
  ok(k === partes.length && teses.length === 60 && teses.every((x) => x.nInformativo === "900"), `A14: ${k} chamadas, ${teses.length} teses (60 esperadas), nº herdado`);
}

const TEMAS = [["usucapião extraordinária", "quinze anos de posse mansa", "dez anos com boa-fé", "cinco anos urbanos", "vinte anos sem título"],
  ["reparação civil", "três anos da ciência", "dez anos gerais", "cinco anos consumeristas", "um ano securitário"],
  ["cobrança de aluguéis", "três anos do vencimento", "cinco anos do contrato", "dez anos residuais", "dois anos alimentares"],
  ["ação rescisória", "dois anos do trânsito", "cinco anos do acórdão", "um ano da sentença", "quatro anos anuláveis"],
  ["vício redibitório móvel", "trinta dias da tradição", "noventa dias duráveis", "um ano imóvel", "seis meses ocultos"]];
const TQ = (i) => { const [t, ...a] = TEMAS[(i - 1) % 5]; return { enunciado: `Conforme o art. ${180 + i} do Código Civil, qual o prazo aplicável à ${t}?`, alternativas: a.map((x) => x.charAt(0).toUpperCase() + x.slice(1)), correta: 0, justificativa: `Art. ${180 + i}.` }; };
// 2.8/2.9: sem material, o prompt cobra letra da lei e súmula; número não derruba questão; há revisão da IA.
{
  const corpos = []; let revisoes = 0;
  const q = TQ;
  globalThis.fetch = async (u, o) => {
    const b = String(o.body);
    if (/professor revisor/.test(b)) { revisoes++; return resp({ pareceres: [{ idx: 0, veredito: "ok", motivo: "conferido" }] }); }
    corpos.push(b);
    return resp({ questoes: [q(1), q(2), q(3), q(4), q(5)] });
  };
  const { fechar } = Q.abrirLote();
  const r = await IA.gerarQuestoesSemFonte(cfg, { assunto: "Prescrição", n: 2, formato: "mc" });
  fechar();
  ok(r.questoes.length === 2 && r.descartadas === 0, "2.9: questão com artigo e prazo não é mais descartada: " + JSON.stringify({ n: r.questoes.length, d: r.descartadas }));
  ok(!/SOMENTE questões CONCEITUAIS|É PROIBIDO afirmar número/.test(corpos[0]) && /súmulas e jurisprudência consolidada/.test(corpos[0]) && /em VIGOR/.test(corpos[0]), "2.8: o prompt cobra como a banca, com número certo e vigente");
  ok(revisoes === 1 && r.questoes.some((x) => x.geracao && x.geracao.revisaoIA && x.geracao.revisaoIA.status === "confirmada"), "2.9: o lote passa pela revisão da IA que corrige");
}

// 4.2: sem material, repõe em rodadas até completar.
{
  const boa = TQ;
  let k = 0;
  globalThis.fetch = async (u, o) => {
    if (/professor revisor/.test(String(o.body))) return resp({ pareceres: [] });
    k++;
    return resp({ questoes: k <= 3 ? [boa(k)] : [] });
  };
  const { fechar } = Q.abrirLote();
  const r = await IA.gerarQuestoesSemFonte(cfg, { assunto: "Posse", n: 3, formato: "mc" });
  fechar();
  ok(r.questoes.length === 3 && k === 3, `4.2: pediu 3, recebe 3, em ${k} chamadas`);
}

// Flashcards sem material (fonte só com questões de prova): prompt pelo tema, trecho vazio, cartão não cai por isso.
{
  let corpo = "";
  globalThis.fetch = async (u, o) => {
    const b = String(o.body);
    if (/professor revisor/.test(b)) return resp({ pareceres: [] });
    corpo = b;
    return resp({ cards: [
      { conceito: "Prazo", tipo: "lembranca", regras: ["art. 445"], frente: "Qual o prazo para redibir bem móvel com vício oculto?", verso: "Trinta dias, contados da entrega efetiva (art. 445 do Código Civil).", trecho: "" },
      { conceito: "Má-fé", tipo: "aplicacao", regras: ["art. 443"], frente: "O vendedor que sabia do vício responde por quê, além da restituição?", verso: "Por perdas e danos (art. 443 do Código Civil).", trecho: "" },
    ] });
  };
  const { fechar } = Q.abrirLote();
  const cards = await IA.gerarFlashcards(cfg, { texto: "", semMaterial: true, contexto: "Vícios redibitórios", topico: "Vícios redibitórios", n: 2 });
  fechar();
  ok(cards.length === 2 && /Não há material de apoio/.test(corpo) && /Tema: Vícios redibitórios/.test(corpo) && !/CONTEÚDO:/.test(corpo), "flashcards sem material: pelo tema, sem cair por falta de trecho: " + cards.length);
}

// A10: o complemento da IA pode sustentar item, sem virar trecho citado.
ok(/podem sustentar um item/.test(C.REGRA_COMPLEMENTO) && /deixe o trecho vazio/.test(C.REGRA_COMPLEMENTO) && !/não crie item que dependa/.test(C.REGRA_COMPLEMENTO), "A10: regra do complemento como conhecimento");

if (erros.length) { console.error("FALHAS:\n- " + erros.join("\n- ")); process.exit(1); }
console.log("onda4-limites: tudo certo.");
